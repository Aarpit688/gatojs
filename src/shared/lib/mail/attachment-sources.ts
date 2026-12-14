export type MailAttachmentReference = {
  filename: string;
  contentType: string;
  source: string;
  key: string;
  organizationId: string | null;
};

export type MailAttachmentReadBudget = { maxBytes: number };

export type MailAttachmentSource = {
  read(
    reference: MailAttachmentReference,
    organizationId: string | null,
    budget: MailAttachmentReadBudget,
  ): Promise<Uint8Array | null>;
};

export type MailAttachmentSources = Readonly<
  Record<string, MailAttachmentSource>
>;

export class MailAttachmentForbiddenError extends Error {
  name = "MailAttachmentForbiddenError";

  constructor() {
    super("The attachment is outside the message organization");
  }
}

export class MailAttachmentTooLargeError extends Error {
  name = "MailAttachmentTooLargeError";

  constructor() {
    super("The attachment exceeds the message size budget");
  }
}

export function defineMailAttachmentSource<S extends MailAttachmentSource>(
  source: S,
): S {
  return source;
}

export async function loadMailAttachmentSources(): Promise<MailAttachmentSources> {
  // WHY: the server registry loads subscribers and job handlers that import the mail API.
  const { moduleMailAttachmentSources } =
    await import("@/server-registry.generated");
  const entries: readonly { module: string; value: MailAttachmentSource }[] =
    moduleMailAttachmentSources;
  return Object.fromEntries(
    entries.map(({ module, value }) => [module, value]),
  );
}
