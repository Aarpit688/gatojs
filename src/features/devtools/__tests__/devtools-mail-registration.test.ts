// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createDevtoolsTabRegistry } from "@/features/devtools/contracts/devtools-tabs";
import { devtoolsTabs } from "../devtools";

const repoRoot = path.resolve(import.meta.dirname, "../../../..");

function readRepoFile(relativePath: string): string {
  return readFileSync(path.join(repoRoot, relativePath), "utf8");
}

describe("devtools module Mail tab definition", () => {
  it("declares one tab, devtools.mail, at priority 60 labelled Mail for the devtools.mail kind", () => {
    expect(devtoolsTabs).toStrictEqual([
      {
        id: "devtools.mail",
        priority: 60,
        label: "Mail",
        kinds: ["devtools.mail"],
        component: expect.any(Function),
      },
    ]);
  });

  it("passes the dev console tab registry as the devtools module's tab", () => {
    const registry = createDevtoolsTabRegistry([
      { module: "devtools", value: devtoolsTabs },
    ]);

    expect(registry.map(({ module, id }) => [module, id])).toStrictEqual([
      ["devtools", "devtools.mail"],
    ]);
  });

  it("is rejected when the same tab declares a kind outside the devtools prefix", () => {
    expect(() =>
      createDevtoolsTabRegistry([
        {
          module: "devtools",
          value: [{ ...devtoolsTabs[0], kinds: ["mail.sent"] }],
        },
      ]),
    ).toThrow(
      'devtools tab devtools.mail has a kind outside "devtools.": mail.sent',
    );
  });

  it("loads a component as the default export of the mail tab", async () => {
    const loaded = await devtoolsTabs[0].component();

    expect(typeof loaded.default).toBe("function");
  });

  it("keeps the tab component a client component", () => {
    expect(
      readRepoFile("src/features/devtools/components/mail-tab.tsx"),
    ).toMatch(/^(?:\/\/[^\n]*\n)*\s*["']use client["']/);
  });
});

describe("devtools extension points", () => {
  it("lists the devtools.mail tab as experimental", () => {
    const points = JSON.parse(
      readRepoFile("src/features/devtools/extension-points.json"),
    );

    expect(Object.keys(points.devtoolsTabs)).toStrictEqual(["devtools.mail"]);
    expect(points.devtoolsTabs["devtools.mail"].stability).toBe("experimental");
  });
});

describe("src/devtools.generated.ts", () => {
  it("registers the devtools module's tabs from its devtools file", () => {
    const generated = readRepoFile("src/devtools.generated.ts");

    expect(generated).toContain('from "@/features/devtools/devtools"');
    expect(generated).toContain('module: "devtools"');
  });
});

describe("devtools i18n for the Mail tab", () => {
  it("has the English texts", () => {
    const en = JSON.parse(readRepoFile("src/features/devtools/i18n/en.json"));

    expect(en.mail.empty).toBe("No mail sent in this request");
    expect(en.mail["content-hidden"]).toBe(
      "Content hidden: the message carries a secret link",
    );
    expect(en.mail.title).toBe("Mail");
  });

  it("has the Polish texts", () => {
    const pl = JSON.parse(readRepoFile("src/features/devtools/i18n/pl.json"));

    expect(pl.mail.empty).toBe("Brak wiadomości w tym żądaniu");
    expect(pl.mail["content-hidden"]).toBe(
      "Treść ukryta: wiadomość zawiera tajny link",
    );
    expect(pl.mail.title).toBe("Poczta");
  });
});
