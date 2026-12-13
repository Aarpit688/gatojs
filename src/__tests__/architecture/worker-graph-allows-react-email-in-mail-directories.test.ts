// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findWorkerGraphViolations } from "../../../scripts/lib/architecture/worker-graph";

describe("findWorkerGraphViolations and the mail directories", () => {
  let root: string;

  const write = (relative: string, content: string) => {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "worker-graph-mail-"));
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("passes a subscriber that reaches React Email through src/shared/lib/mail", () => {
    write(
      "src/features/x/subscribers.ts",
      'import { sendEmail } from "@/shared/lib/mail";\nexport const subscribers = { sendEmail };\n',
    );
    write(
      "src/shared/lib/mail/index.ts",
      'import { renderEmail } from "./render";\nimport { Template } from "./emails/t";\nexport const sendEmail = [renderEmail, Template];\n',
    );
    write(
      "src/shared/lib/mail/render.ts",
      'import { render } from "@react-email/render";\nexport const renderEmail = render;\n',
    );
    write(
      "src/shared/lib/mail/emails/t.tsx",
      'import { jsx } from "react/jsx-runtime";\nexport const Template = jsx;\n',
    );

    expect(findWorkerGraphViolations(root)).toEqual([]);
  });

  it("passes a template under src/features/<module>/emails reached from the module's subscriber", () => {
    write(
      "src/features/y/subscribers.ts",
      'import { Template } from "./emails/t";\nexport const subscribers = { Template };\n',
    );
    write(
      "src/features/y/emails/t.tsx",
      'import { jsx } from "react/jsx-runtime";\nimport { Html } from "@react-email/components";\nimport { Layout } from "./components/layout";\nexport const Template = [jsx, Html, Layout];\n',
    );
    write(
      "src/features/y/emails/components/layout.tsx",
      'import { Fragment } from "react";\nexport const Layout = Fragment;\n',
    );

    expect(findWorkerGraphViolations(root)).toEqual([]);
  });

  it("passes a template under src/app/emails", () => {
    write(
      "src/features/y/subscribers.ts",
      'import { Template } from "@/app/emails/t";\nexport const subscribers = { Template };\n',
    );
    write(
      "src/app/emails/t.tsx",
      'import { jsx } from "react/jsx-runtime";\nexport const Template = jsx;\n',
    );

    expect(findWorkerGraphViolations(root)).toEqual([]);
  });

  it("flags a component outside the email directories with one line naming the subscriber and the component", () => {
    write(
      "src/features/y/subscribers.ts",
      'import { B } from "./components/b";\nexport const subscribers = { B };\n',
    );
    write("src/features/y/components/b.tsx", "export const B = 1;\n");

    const violations = findWorkerGraphViolations(root);

    expect(violations).toHaveLength(1);
    expect(
      violations[0]?.startsWith("src/features/y/subscribers.ts reaches "),
    ).toBe(true);
    expect(violations[0]).toContain("src/features/y/components/b.tsx");
  });

  it("flags @react-email/render imported by a non-email file", () => {
    write(
      "src/features/y/subscribers.ts",
      'import { r } from "./lib/render";\nexport const subscribers = { r };\n',
    );
    write(
      "src/features/y/lib/render.ts",
      'import { render } from "@react-email/render";\nexport const r = render;\n',
    );

    expect(findWorkerGraphViolations(root)).toEqual([
      "src/features/y/subscribers.ts reaches @react-email/render via src/features/y/subscribers.ts → src/features/y/lib/render.ts",
    ]);
  });

  it.each(["next-intl", "next/headers"])(
    "flags %s imported inside src/shared/lib/mail",
    (specifier) => {
      write(
        "src/features/x/subscribers.ts",
        'import { sendEmail } from "@/shared/lib/mail/send-email";\nexport const subscribers = { sendEmail };\n',
      );
      write(
        "src/shared/lib/mail/send-email.ts",
        `import * as nextModule from "${specifier}";\nexport const sendEmail = nextModule;\n`,
      );

      const violations = findWorkerGraphViolations(root);

      expect(violations).toHaveLength(1);
      expect(
        violations[0]?.startsWith(
          `src/features/x/subscribers.ts reaches ${specifier} via `,
        ),
      ).toBe(true);
    },
  );

  it.each([
    ["src/features/y/emails-extra/t.tsx", "./emails-extra/t"],
    ["src/features/y/sub/emails/t.tsx", "./sub/emails/t"],
    ["src/shared/lib/mail-sender/t.tsx", "@/shared/lib/mail-sender/t"],
  ])("flags the look-alike path %s", (file, specifier) => {
    write(
      "src/features/y/subscribers.ts",
      `import { T } from "${specifier}";\nexport const subscribers = { T };\n`,
    );
    write(file, "export const T = 1;\n");

    const violations = findWorkerGraphViolations(root);

    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain(file);
  });
});
