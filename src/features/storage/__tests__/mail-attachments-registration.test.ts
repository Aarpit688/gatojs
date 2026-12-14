// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/shared/lib/modules/require-module-enabled", () => ({
  isModuleEnabled: () => true,
}));
vi.mock("@/env", () => ({ env: {} }));

describe("storage module registration of the mail attachment source", () => {
  it("exports mailAttachmentSources with a read function", async () => {
    const { mailAttachmentSources } = await import("../mail-attachments");

    expect(typeof mailAttachmentSources.read).toBe("function");
  });

  it("is listed in the generated server registry as the storage source", () => {
    const registry = readFileSync(
      join(process.cwd(), "src/server-registry.generated.ts"),
      "utf8",
    );

    expect(registry).toContain(
      'import { mailAttachmentSources as storageMailAttachmentSources } from "@/features/storage/mail-attachments";',
    );
    expect(registry).toContain(
      'export const moduleMailAttachmentSources = enabledModuleEntries([{ module: "storage", value: storageMailAttachmentSources }], gatoConfig);',
    );
  });
});
