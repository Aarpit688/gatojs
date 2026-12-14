import {
  MailAttachmentForbiddenError,
  MailAttachmentTooLargeError,
  defineMailAttachmentSource,
} from "@/shared/lib/mail/attachment-sources";
import { getStorageProvider } from "./services/storage";
import {
  InvalidStorageKeyError,
  StorageScopeError,
} from "./services/storage-errors";
import {
  assertKeyInScope,
  globalScope,
  organizationScope,
} from "./services/storage-key";

function scopeFor(organizationId: string | null) {
  return organizationId === null
    ? globalScope()
    : organizationScope({ organizationId });
}

function assertReadableKey(key: string, organizationId: string | null): void {
  try {
    assertKeyInScope(scopeFor(organizationId), key);
  } catch (error) {
    if (
      error instanceof InvalidStorageKeyError ||
      error instanceof StorageScopeError
    ) {
      throw new MailAttachmentForbiddenError();
    }
    throw error;
  }
}

export const mailAttachmentSources = defineMailAttachmentSource({
  async read(reference, organizationId, { maxBytes }) {
    assertReadableKey(reference.key, organizationId);
    const provider = getStorageProvider();
    const size = await provider.size(reference.key);
    if (size === null) {
      return null;
    }
    if (size === undefined || size > maxBytes) {
      throw new MailAttachmentTooLargeError();
    }
    const stored = await provider.get(reference.key);
    if (stored === null) {
      return null;
    }
    if (stored.body.byteLength > maxBytes) {
      throw new MailAttachmentTooLargeError();
    }
    return stored.body;
  },
});
