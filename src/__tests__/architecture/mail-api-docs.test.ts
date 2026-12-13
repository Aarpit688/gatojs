// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findMissingCitedPaths } from "../../../scripts/lib/architecture/cited-paths";

const repoRoot = path.resolve(import.meta.dirname, "../../..");

const read = (relative: string): string => {
  const file = path.join(repoRoot, relative);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
};

const sectionOf = (content: string, headingPattern: RegExp): string => {
  const lines = content.split(/\r?\n/);
  const start = lines.findIndex((line) => headingPattern.test(line));
  if (start === -1) {
    return "";
  }
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^## /.test(line));
  return (end === -1 ? rest : rest.slice(0, end)).join("\n");
};

const mailRow = (content: string): string =>
  content.split(/\r?\n/).find((line) => line.startsWith("| Mail |")) ?? "";

const json = (relative: string): Record<string, unknown> =>
  JSON.parse(read(relative)) as Record<string, unknown>;

describe("the Send an email section of the gato-new-module skill", () => {
  const skill = read(".agents/skills/gato-new-module/SKILL.md");
  const section = sectionOf(skill, /^## (\d+\. )?Send an email\s*$/);

  it("has a Send an email heading with a body", () => {
    expect(section.trim().length).toBeGreaterThan(0);
  });

  it.each([
    "defineEmail",
    "sendEmail",
    "captureMail",
    "src/features/<x>/emails/",
    "sensitive",
    "LocalizedMessages",
    "organizationId",
    "locale",
  ])("names %s", (literal) => {
    expect(section).toContain(literal);
  });

  it("mentions nodemailer only in a sentence that says never", () => {
    const offending = skill
      .split(/\r?\n/)
      .filter((line) => /nodemailer/i.test(line))
      .filter((line) => !/never/i.test(line));
    expect(offending).toEqual([]);
  });

  it("tells the reader never to import nodemailer", () => {
    expect(section).toMatch(/never[^\n]*nodemailer/i);
  });

  it("has a pitfall line saying a project template under src/app/emails/ is not required any more", () => {
    expect(skill).toMatch(/src\/app\/emails\/[^\n]*not required/i);
  });
});

describe("the Mail row of the agent instructions", () => {
  it("cites src/shared/lib/mail and not mailer.ts in the AGENTS.md row", () => {
    const row = mailRow(read("AGENTS.md"));
    expect(row).toContain("src/shared/lib/mail");
    expect(row).not.toContain("mailer.ts");
  });

  it("links the email guide in the AGENTS.md row", () => {
    expect(mailRow(read("AGENTS.md"))).toContain(
      "https://docs.gatojs.com/guides/email",
    );
  });

  it("cites only paths that exist in the skill and AGENTS.md", () => {
    const files = [
      ".agents/skills/gato-new-module/SKILL.md",
      "AGENTS.md",
      "CLAUDE.md",
    ];
    for (const file of files) {
      expect(
        findMissingCitedPaths(read(file), (cited) =>
          fs.existsSync(path.join(repoRoot, cited)),
        ),
      ).toEqual([]);
    }
  });
});

describe("ADR-93", () => {
  const adrFile =
    "docs/adrs/93-modules-send-mail-through-one-core-api-that-runs-in-the-worker.md";
  const adr = read(adrFile);

  it("exists with the title and the Accepted status", () => {
    expect(adr).toMatch(
      /^# ADR-93: Modules send mail through one core API that runs in the worker/,
    );
    expect(adr).toContain("**Status:** Accepted");
  });

  it.each(["ADR-18", "ADR-64", "ADR-73"])("names %s as amended", (id) => {
    expect(adr).toMatch(new RegExp(`Amends[^\\n]*${id}`));
  });

  it("has a row in the ADR index linking the file with the status Accepted", () => {
    const row = read("docs/adrs/README.md")
      .split(/\r?\n/)
      .find((line) => line.includes("(93-modules-send-mail"));
    expect(row).toBeDefined();
    expect(row).toContain(`[93](${path.basename(adrFile)})`);
    expect(row).toContain("Accepted");
  });
});

describe("the mail API release note", () => {
  const note = read("docs/notes/2026-12-13-mail-api-release-note.md");

  it.each([
    "src/shared/lib/mailer.ts removed",
    "src/app/emails/ removed",
    "sendPasswordResetEmail",
    "sendWelcomeSetPasswordEmail",
    "sendOrganizationInvitationEmail",
    "gatoFormat 16",
    "0.64.0",
    "0.28.0",
  ])("states %s", (literal) => {
    expect(note).toContain(literal);
  });
});

describe("the versions of the mail API release", () => {
  it("bumps core to 0.64.0", () => {
    expect(json("gato/modules/core.json").version).toBe("0.64.0");
  });

  it("bumps gato-cli to 0.28.0", () => {
    expect(json("packages/gato-cli/package.json").version).toBe("0.28.0");
  });

  it("declares gatoFormat 16 in gato/gato.json", () => {
    expect(json("gato/gato.json").gatoFormat).toBe(16);
  });

  it("leaves the jobs module at 0.10.0 requiring core 0.61.0 or newer", () => {
    expect(json("gato/modules/jobs.json").version).toBe("0.10.0");
    expect(json("gato/modules/jobs.json").requiresCore).toBe(">=0.61.0");
  });
});
