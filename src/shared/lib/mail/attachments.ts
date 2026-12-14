import {
  MailAttachmentForbiddenError,
  type MailAttachmentReference,
  type MailAttachmentSources,
} from "./attachment-sources";
import type { OutgoingAttachment } from "./deliver";
import type { MailErrorCode } from "./errors";

export type InMemoryMailAttachment = {
  filename: string;
  contentType: string;
  content: Uint8Array;
};

export type MailAttachment = InMemoryMailAttachment | MailAttachmentReference;

export type ResolvedAttachment = InMemoryMailAttachment;

export type AttachmentSummary = { filename: string; contentType: string };

const DOCX_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const MAIL_ATTACHMENT_TYPES: Readonly<
  Record<string, readonly string[]>
> = {
  "application/pdf": ["pdf"],
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/gif": ["gif"],
  "image/webp": ["webp"],
  "text/plain": ["txt"],
  "text/csv": ["csv"],
  "text/calendar": ["ics"],
  [DOCX_TYPE]: ["docx"],
  [XLSX_TYPE]: ["xlsx"],
};

const MAX_ATTACHMENTS = 10;
const MAX_FILENAME_LENGTH = 255;
const PATH_SEPARATORS = ["/", "\\"];
const FIRST_PRINTABLE_CODE = 0x20;
const DELETE_CODE = 0x7f;

function isForbiddenFilenameCharacter(character: string): boolean {
  const code = character.charCodeAt(0);
  return (
    PATH_SEPARATORS.includes(character) ||
    code < FIRST_PRINTABLE_CODE ||
    code === DELETE_CODE
  );
}

export function isInMemoryAttachment(
  attachment: MailAttachment,
): attachment is InMemoryMailAttachment {
  return "content" in attachment;
}

export function isAttachmentShape(value: unknown): value is MailAttachment {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.filename !== "string" ||
    typeof candidate.contentType !== "string"
  ) {
    return false;
  }
  if ("content" in candidate) {
    return candidate.content instanceof Uint8Array;
  }
  return (
    typeof candidate.source === "string" &&
    typeof candidate.key === "string" &&
    (typeof candidate.organizationId === "string" ||
      candidate.organizationId === null)
  );
}

function hasValidFilename(filename: string): boolean {
  return (
    filename.length > 0 &&
    filename.length <= MAX_FILENAME_LENGTH &&
    ![...filename].some(isForbiddenFilenameCharacter)
  );
}

function extensionOf(filename: string): string | null {
  const dot = filename.lastIndexOf(".");
  return dot === -1 ? null : filename.slice(dot + 1).toLowerCase();
}

function hasAllowedType(attachment: MailAttachment): boolean {
  if (!Object.hasOwn(MAIL_ATTACHMENT_TYPES, attachment.contentType)) {
    return false;
  }
  const extension = extensionOf(attachment.filename);
  return (
    extension !== null &&
    MAIL_ATTACHMENT_TYPES[attachment.contentType]!.includes(extension)
  );
}

function attachmentFailure(attachment: MailAttachment): MailErrorCode | null {
  if (!hasValidFilename(attachment.filename)) {
    return "mail.invalid-header";
  }
  return hasAllowedType(attachment) ? null : "mail.attachment-type";
}

export function validateAttachments(
  list: readonly MailAttachment[],
): MailErrorCode | null {
  if (list.length > MAX_ATTACHMENTS) {
    return "mail.too-large";
  }
  for (const attachment of list) {
    const failure = attachmentFailure(attachment);
    if (failure !== null) {
      return failure;
    }
  }
  return null;
}

export function checkAttachmentReferences(
  list: readonly MailAttachment[],
  organizationId: string | null,
  sources: MailAttachmentSources,
): MailErrorCode | null {
  for (const attachment of list) {
    if (isInMemoryAttachment(attachment)) {
      continue;
    }
    if (attachment.organizationId !== organizationId) {
      return "mail.attachment-forbidden";
    }
    if (!Object.hasOwn(sources, attachment.source)) {
      return "mail.attachments-unsupported";
    }
  }
  return null;
}

async function readReference(
  reference: MailAttachmentReference,
  organizationId: string | null,
  sources: MailAttachmentSources,
): Promise<ResolvedAttachment | MailErrorCode> {
  try {
    const content = await sources[reference.source]!.read(
      reference,
      organizationId,
    );
    return content === null
      ? "mail.attachment-not-found"
      : {
          filename: reference.filename,
          contentType: reference.contentType,
          content,
        };
  } catch (error) {
    if (error instanceof MailAttachmentForbiddenError) {
      return "mail.attachment-forbidden";
    }
    throw error;
  }
}

export async function resolveAttachments(
  list: readonly MailAttachment[],
  organizationId: string | null,
  sources: MailAttachmentSources,
): Promise<ResolvedAttachment[] | MailErrorCode> {
  const refused = checkAttachmentReferences(list, organizationId, sources);
  if (refused !== null) {
    return refused;
  }
  const resolved: ResolvedAttachment[] = [];
  for (const attachment of list) {
    if (isInMemoryAttachment(attachment)) {
      resolved.push({
        filename: attachment.filename,
        contentType: attachment.contentType,
        content: attachment.content,
      });
      continue;
    }
    const outcome = await readReference(attachment, organizationId, sources);
    if (typeof outcome === "string") {
      return outcome;
    }
    resolved.push(outcome);
  }
  return resolved;
}

export function exceedsMessageLimit(
  message: { html: string; text: string },
  attachments: readonly ResolvedAttachment[],
  limit: number,
): boolean {
  const bytes = attachments.reduce(
    (total, attachment) => total + attachment.content.byteLength,
    Buffer.byteLength(message.html, "utf8") +
      Buffer.byteLength(message.text, "utf8"),
  );
  return bytes > limit;
}

export function summarizeAttachments(
  list: readonly MailAttachment[],
): AttachmentSummary[] {
  return list.map(({ filename, contentType }) => ({ filename, contentType }));
}

export function toAttachmentReferences(
  list: readonly MailAttachment[],
): MailAttachmentReference[] {
  return list
    .filter(
      (attachment): attachment is MailAttachmentReference =>
        !isInMemoryAttachment(attachment),
    )
    .map(({ filename, contentType, source, key, organizationId }) => ({
      filename,
      contentType,
      source,
      key,
      organizationId,
    }));
}

export function toOutgoingAttachments(list: readonly ResolvedAttachment[]): {
  attachments?: OutgoingAttachment[];
} {
  return list.length === 0
    ? {}
    : {
        attachments: list.map(({ filename, contentType, content }) => ({
          filename,
          content: Buffer.from(
            content.buffer,
            content.byteOffset,
            content.byteLength,
          ),
          contentType,
        })),
      };
}
