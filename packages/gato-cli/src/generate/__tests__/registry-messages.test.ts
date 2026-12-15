import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { renderMessagesType, renderRegistry } from "../registry.js";

const base = {
  hasModuleTs: false,
  hasEnv: false,
  hasAuth: false,
  hasAuthClient: false,
  hasAuditSink: false,
  hasLogSink: false,
  hasEvents: false,
  hasSubscribers: false,
  hasCommandHooks: false,
  hasSlots: false,
  hasClientSlots: false,
  hasSetup: false,
  hasJobs: false,
  hasJobRuntime: false,
  hasDevtoolsTabs: false,
  hasMailAttachments: false,
  hasComponents: false,
  version: "1.0.0",
  locales: ["pl", "en"],
};

const BOTH = ["pl", "en"] as ("pl" | "en")[];
const IMPORT_LINE =
  'export const projectMessageOverrides = () => import("@/gato.messages");';
const NULL_LINE = "export const projectMessageOverrides = null;";

describe("renderRegistry: project message overrides", () => {
  it("with hasGatoMessages the server registry imports src/gato.messages lazily", () => {
    const { serverRegistry } = renderRegistry([], BOTH, {
      hasGatoConfig: false,
      hasGatoMessages: true,
    });
    const lines = serverRegistry.split("\n");

    expect(lines).toContain(IMPORT_LINE);
    expect(lines).not.toContain(NULL_LINE);
  });

  it("without hasGatoMessages the server registry exports null", () => {
    const { serverRegistry } = renderRegistry([], BOTH, {
      hasGatoConfig: false,
    });
    const lines = serverRegistry.split("\n");

    expect(lines).toContain(NULL_LINE);
    expect(lines).not.toContain(IMPORT_LINE);
  });

  it("hasGatoMessages false behaves like the option being absent", () => {
    expect(
      renderRegistry([], BOTH, { hasGatoConfig: false, hasGatoMessages: false })
        .serverRegistry,
    ).toBe(renderRegistry([], BOTH, { hasGatoConfig: false }).serverRegistry);
  });

  it("no other generated file mentions the project messages file", () => {
    const files = renderRegistry([], BOTH, {
      hasGatoConfig: false,
      hasGatoMessages: true,
    });

    expect(files.data).not.toContain("gato.messages");
    expect(files.server).not.toContain("gato.messages");
    expect(files.client).not.toContain("gato.messages");
    expect(files.devtools).not.toContain("gato.messages");
  });
});

describe("renderRegistry: message loaders", () => {
  const demo = { name: "demo", ...base };

  it("the server registry loads core messages per locale", () => {
    const { serverRegistry } = renderRegistry([], BOTH);

    expect(serverRegistry).toContain("export const coreMessages");
    expect(serverRegistry).toContain(
      'pl: () => import("@/app/messages/pl.json").then((m) => m.default),',
    );
    expect(serverRegistry).toContain(
      'en: () => import("@/app/messages/en.json").then((m) => m.default),',
    );
  });

  it("a single locale produces a single core loader", () => {
    const { serverRegistry } = renderRegistry([], ["pl"]);

    expect(serverRegistry).toContain("@/app/messages/pl.json");
    expect(serverRegistry).not.toContain("@/app/messages/en.json");
  });

  it("moduleMessages moves from modules.generated to the server registry", () => {
    const { server, serverRegistry } = renderRegistry([demo], BOTH);

    expect(server).not.toContain("moduleMessages");
    expect(server).not.toContain("MessageLoader");
    expect(serverRegistry).toContain(
      "export const moduleMessages: Record<Locale, MessageLoader[]> = {",
    );
    expect(serverRegistry).toContain("export type MessageLoader");
  });

  it("the moved module loaders still go through enabledEntries and the project config", () => {
    const { serverRegistry } = renderRegistry([demo], BOTH, {
      hasGatoConfig: true,
    });

    expect(serverRegistry).toContain("pl: enabledEntries<MessageLoader>([");
    expect(serverRegistry).toContain(
      '{ module: "demo", value: { key: "demo", load: () => import("@/features/demo/i18n/pl.json").then((m) => m.default) } },',
    );
    expect(serverRegistry).toContain("], gatoConfig),");
    expect(serverRegistry).toContain("import { enabledEntries");
  });

  it("a module without translations has no loader and no namespace", () => {
    const { serverRegistry } = renderRegistry([{ ...demo, locales: [] }], BOTH);

    expect(serverRegistry).not.toContain("@/features/demo/i18n");
    expect(serverRegistry).not.toContain('"demo"');
  });

  it("messageNamespaces lists the modules with translations in order", () => {
    const { serverRegistry } = renderRegistry(
      [
        { ...base, name: "auth" },
        { ...base, name: "billing", locales: [] },
        { ...base, name: "uploads" },
      ],
      BOTH,
    );

    expect(serverRegistry.split("\n")).toContain(
      'export const messageNamespaces = ["auth", "uploads"] as const;',
    );
  });

  it("messageNamespaces is not filtered by the project config", () => {
    const { serverRegistry } = renderRegistry([demo], BOTH, {
      hasGatoConfig: true,
    });

    expect(serverRegistry.split("\n")).toContain(
      'export const messageNamespaces = ["demo"] as const;',
    );
  });
});

describe("renderMessagesType", () => {
  const auth = { ...base, name: "auth" };
  const uploads = { ...base, name: "uploads" };

  it("types the messages from the first locale's core and feature files", () => {
    expect(renderMessagesType([auth, uploads], ["pl", "en"])).toBe(
      [
        "// generated by GatoJS — do not edit. Run: npm run gato -- generate",
        'import type core from "@/app/messages/pl.json";',
        'import type auth from "@/features/auth/i18n/pl.json";',
        'import type uploads from "@/features/uploads/i18n/pl.json";',
        "",
        "export type GatoMessages = typeof core & {",
        "  auth: typeof auth;",
        "  uploads: typeof uploads;",
        "};",
        "",
      ].join("\n"),
    );
  });

  it("uses the first locale of the list, whichever it is", () => {
    const text = renderMessagesType([auth], ["en", "pl"]);

    expect(text).toContain('from "@/app/messages/en.json";');
    expect(text).toContain('from "@/features/auth/i18n/en.json";');
    expect(text).not.toContain("pl.json");
  });

  it("leaves out a feature without translations", () => {
    const text = renderMessagesType(
      [auth, { ...base, name: "billing", locales: [] }],
      ["pl", "en"],
    );

    expect(text).not.toContain("billing");
  });

  test.prop([
    fc.uniqueArray(fc.stringMatching(/^[a-z0-9]{1,6}$/), {
      minLength: 1,
      maxLength: 4,
    }),
  ])("names every feature once as an import and as a property", (suffixes) => {
    const features = suffixes.map((suffix) => ({
      ...base,
      name: `f${suffix}`,
    }));

    const lines = renderMessagesType(features, ["pl", "en"]).split("\n");

    for (const { name } of features) {
      expect(lines).toContain(
        `import type ${name} from "@/features/${name}/i18n/pl.json";`,
      );
      expect(lines).toContain(`  ${name}: typeof ${name};`);
    }
  });
});
