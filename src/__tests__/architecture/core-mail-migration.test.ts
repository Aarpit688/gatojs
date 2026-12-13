// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const SELF = path.join(
  "src",
  "__tests__",
  "architecture",
  path.basename(import.meta.filename),
);

const read = (relative: string) =>
  fs.readFileSync(path.join(repoRoot, relative), "utf8");

function sourceFiles(directory: string): string[] {
  return fs
    .readdirSync(path.join(repoRoot, directory), { withFileTypes: true })
    .flatMap((entry) => {
      const relative = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        return entry.name === "node_modules" ? [] : sourceFiles(relative);
      }
      return /\.(ts|tsx|mjs|js)$/.test(entry.name) ? [relative] : [];
    });
}

const REMOVED = String.raw`@\/(shared\/lib\/mailer|app\/emails)(["'/])`;
const STATIC_IMPORT = new RegExp(
  String.raw`^\s*(import|export)\b[^;'"]*?(from\s*)?["']` + REMOVED,
  "m",
);
const SIDE_EFFECT_IMPORT = new RegExp(
  String.raw`^\s*import\s*["']` + REMOVED,
  "m",
);
const DYNAMIC_IMPORT = new RegExp(
  String.raw`(?<!["'\x60])\bimport\(\s*["']` + REMOVED,
);

function importsRemovedModule(source: string): boolean {
  return [STATIC_IMPORT, SIDE_EFFECT_IMPORT, DYNAMIC_IMPORT].some((pattern) =>
    pattern.test(source),
  );
}

describe("the three core emails live on the public mail api", () => {
  it.each([
    "src/shared/lib/mailer.ts",
    "src/shared/lib/__tests__/mailer.test.ts",
    "src/app/emails/password-reset-email.tsx",
    "src/app/emails/welcome-set-password-email.tsx",
    "src/app/emails/organization-invitation-email.tsx",
    "src/app/emails/components/email-layout.tsx",
  ])("%s no longer exists", (relative) => {
    expect(fs.existsSync(path.join(repoRoot, relative))).toBe(false);
  });

  it.each([
    "src/shared/lib/mail/emails/index.ts",
    "src/shared/lib/mail/emails/password-reset.tsx",
    "src/shared/lib/mail/emails/welcome-set-password.tsx",
    "src/shared/lib/mail/emails/organization-invitation.tsx",
    "src/shared/lib/mail/emails/components/email-layout.tsx",
    "src/shared/lib/mail/request-locale.ts",
  ])("%s exists", (relative) => {
    expect(fs.existsSync(path.join(repoRoot, relative))).toBe(true);
  });

  it("no source file imports the removed mailer module or the removed app emails directory", () => {
    const offenders = sourceFiles("src")
      .filter((file) => file !== SELF)
      .filter((file) => importsRemovedModule(read(file)));

    expect(offenders).toEqual([]);
  });

  it("the auth hooks keep a dynamic import of the mail library", () => {
    const auth = read("src/shared/lib/auth/index.ts");

    expect(auth).toContain('import("@/shared/lib/mail")');
    expect(auth).not.toMatch(/^import .* from "@\/shared\/lib\/mail"/m);
  });

  it("AGENTS.md routes mail to src/shared/lib/mail/ and no longer cites mailer.ts", () => {
    const agents = read("AGENTS.md");
    const row = agents.split("\n").find((line) => line.startsWith("| Mail |"));

    expect(row).toContain("`src/shared/lib/mail/`");
    expect(row).not.toContain("mailer.ts");
    expect(row).not.toContain("src/app/emails/");
  });

  it.skipIf(
    !fs.existsSync(
      path.join(repoRoot, ".agents/skills/gato-security-review/SKILL.md"),
    ),
  )(
    "the security review skill names the mail directory instead of mailer.ts and app emails",
    () => {
      const skill = read(".agents/skills/gato-security-review/SKILL.md");

      expect(skill).toContain("`src/shared/lib/mail/**`");
      expect(skill).not.toContain("src/shared/lib/mailer.ts");
      expect(skill).not.toContain("src/app/emails/");
    },
  );

  it.skipIf(
    !fs.existsSync(path.join(repoRoot, ".github/workflows/egress-check.yml")),
  )("the egress check watches the mail directory", () => {
    const workflow = read(".github/workflows/egress-check.yml");

    expect(workflow).toContain("src/shared/lib/mail/**");
    expect(workflow).not.toContain("src/shared/lib/mailer.ts");
  });

  it.each([
    'import { a } from "@/shared/lib/mailer";',
    'import {\n  a,\n} from "@/app/emails/welcome";',
    'export { a } from "@/app/emails/welcome";',
    'import "@/shared/lib/mailer";',
    'const m = await import("@/shared/lib/mailer");',
  ])("the scan flags the real import %j", (source) => {
    expect(importsRemovedModule(source)).toBe(true);
  });

  it.each([
    "const fixture = 'import { A } from \"@/app/emails/t\";';",
    'const fixture = `import("@/shared/lib/mailer")`;',
    'import { a } from "@/shared/lib/mail";',
  ])("the scan ignores %j", (source) => {
    expect(importsRemovedModule(source)).toBe(false);
  });
});
