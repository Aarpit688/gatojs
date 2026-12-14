import {
  MailAttachmentForbiddenError,
  defineMailAttachmentSource,
} from "@/shared/lib/mail/attachment-sources";
import { createScopedStorage } from "./services/scoped-storage";
import { getStorageProvider } from "./services/storage";
import {
  InvalidStorageKeyError,
  StorageScopeError,
} from "./services/storage-errors";
import { globalScope, organizationScope } from "./services/storage-key";

function scopeFor(organizationId: string | null) {
  return organizationId === null
    ? globalScope()
    : organizationScope({ organizationId });
}

export const mailAttachmentSources = defineMailAttachmentSource({
  async read(reference, organizationId) {
    try {
      const stored = await createScopedStorage(getStorageProvider()).getObject(
        scopeFor(organizationId),
        reference.key,
      );
      return stored === null ? null : stored.body;
    } catch (error) {
      if (
        error instanceof InvalidStorageKeyError ||
        error instanceof StorageScopeError
      ) {
        throw new MailAttachmentForbiddenError();
      }
      throw error;
    }
  },
});
