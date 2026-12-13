// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findMailSurfaceViolations } from "../../../scripts/lib/architecture/mail-public-surface";

const FEATURE_EMAIL = "src/features/x/emails/a.tsx";
const GUIDANCE = "import from @/shared/lib/mail";

describe("mail public layout entry", () => {
  let root: string;

  const write = (relative: string, content: string) => {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "mail-layout-"));
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("allows a feature template to import EmailLayout from the public layout entry", () => {
    write(
      FEATURE_EMAIL,
      'import { EmailLayout, EmailButton } from "@/shared/lib/mail/layout";\nexport const x = [EmailLayout, EmailButton];\n',
    );

    expect(findMailSurfaceViolations(root)).toEqual([]);
  });

  it("allows a relative import of the public layout entry", () => {
    write(
      FEATURE_EMAIL,
      'import { EmailLayout } from "../../../shared/lib/mail/layout";\nexport const x = EmailLayout;\n',
    );

    expect(findMailSurfaceViolations(root)).toEqual([]);
  });

  it("refuses the internal layout component from a feature", () => {
    write(
      FEATURE_EMAIL,
      'import { EmailLayout } from "@/shared/lib/mail/emails/components/email-layout";\nexport const x = EmailLayout;\n',
    );

    expect(findMailSurfaceViolations(root)).toEqual([
      `${FEATURE_EMAIL} imports @/shared/lib/mail/emails/components/email-layout; ${GUIDANCE}`,
    ]);
  });

  it("refuses the layout context internals from a feature", () => {
    write(
      FEATURE_EMAIL,
      'import { resolveLayoutContext } from "@/shared/lib/mail/layout-context";\nexport const x = resolveLayoutContext;\n',
    );

    expect(findMailSurfaceViolations(root)).toHaveLength(1);
  });

  it("refuses the override internals from a feature", () => {
    write(
      FEATURE_EMAIL,
      'import { resolveTemplate } from "@/shared/lib/mail/override";\nexport const x = resolveTemplate;\n',
    );

    expect(findMailSurfaceViolations(root)).toHaveLength(1);
  });
});
