// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findExtensionPointProblems } from "../../../scripts/lib/architecture/extension-points";

const repoRoot = path.resolve(import.meta.dirname, "../../..");

const MAIL_INDEX = "src/shared/lib/mail/index.ts";
const MISSING_EXPORT =
  "mail.send: no sendEmail export (expected in src/shared/lib/mail/index.ts)";

describe("the mail extension point", () => {
  let root: string;

  const write = (relative: string, content: string) => {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };

  const problems = () => findExtensionPointProblems(root);

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "extension-points-mail-"));
    write(
      "src/extension-points.generated.ts",
      `export const extensionPoints = ${JSON.stringify(
        {
          mail: [
            {
              key: "mail.send",
              module: "app",
              stability: "stable",
              description: "x",
            },
          ],
        },
        null,
        2,
      )};\n`,
    );
    write(MAIL_INDEX, 'export { sendEmail } from "./send-email";\n');
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("passes when sendEmail is re-exported from the mail index", async () => {
    await expect(problems()).resolves.toEqual([]);
  });

  it("passes when the mail index declares sendEmail itself", async () => {
    write(MAIL_INDEX, "export async function sendEmail() {}\n");
    await expect(problems()).resolves.toEqual([]);
  });

  it("reports mail.send when the mail index does not exist", async () => {
    fs.rmSync(path.join(root, MAIL_INDEX));
    await expect(problems()).resolves.toEqual([MISSING_EXPORT]);
  });

  it("reports mail.send when the mail index exports something else", async () => {
    write(MAIL_INDEX, 'export { defineEmail } from "./define-email";\n');
    await expect(problems()).resolves.toEqual([MISSING_EXPORT]);
  });

  it("does not count a commented-out sendEmail export", async () => {
    write(MAIL_INDEX, '// export { sendEmail } from "./send-email";\n');
    await expect(problems()).resolves.toEqual([MISSING_EXPORT]);
  });

  it("does not count an export whose name only starts with sendEmail", async () => {
    write(MAIL_INDEX, 'export { sendEmailLater } from "./later";\n');
    await expect(problems()).resolves.toEqual([MISSING_EXPORT]);
  });

  it("does not count sendEmail exported from another file than the mail index", async () => {
    write(MAIL_INDEX, "export {};\n");
    write(
      "src/shared/lib/mail/send-email.ts",
      "export async function sendEmail() {}\n",
    );
    await expect(problems()).resolves.toEqual([MISSING_EXPORT]);
  });

  it("passes on the real tree", { timeout: 20_000 }, async () => {
    await expect(findExtensionPointProblems(repoRoot)).resolves.toEqual([]);
  });
});
