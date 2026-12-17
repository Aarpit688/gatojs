import { fc, test } from "@fast-check/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { moduleMessages } from "@/server-registry.generated";

type Labels = typeof import("../labels");

async function loadLabels(overrides?: unknown): Promise<Labels> {
  vi.resetModules();
  if (overrides !== undefined) {
    // WHY: the overrides file src/gato.messages.ts reaches the app only through the
    // generated registry loader; replacing that loader stands in for the project file.
    vi.doMock("@/server-registry.generated", async (importOriginal) => ({
      ...(await importOriginal<Record<string, unknown>>()),
      projectMessageOverrides: async () => ({ default: overrides }),
    }));
  }
  return import("../labels");
}

afterEach(() => {
  vi.doUnmock("@/server-registry.generated");
  vi.resetModules();
});

const registersApiKeys = Object.values(moduleMessages).some((loaders) =>
  loaders.some(({ key }) => key === "api-keys"),
);

const LOG_IN_OVERRIDES = { en: { auth: { "sign-in-submit": "Log in" } } };

describe("messagesFor", () => {
  it("gives the Polish sign-in button label for pl", async () => {
    const { label, messagesFor } = await loadLabels();

    expect(label(await messagesFor("pl"), "auth.sign-in-submit")).toBe(
      "Zaloguj się",
    );
  });

  it("gives the English sign-in button label for en", async () => {
    const { label, messagesFor } = await loadLabels();

    expect(label(await messagesFor("en"), "auth.sign-in-submit")).toBe(
      "Sign in",
    );
  });

  it("includes core messages next to module messages", async () => {
    const { label, messagesFor } = await loadLabels();
    const pl = await messagesFor("pl");

    expect(label(pl, "common.notFound.title")).toBe("Nie znaleziono strony");
    expect(label(pl, "common.notFound.backHome")).toBe("Wróć na stronę główną");
  });

  it.skipIf(!registersApiKeys)(
    "includes the messages of registered optional modules",
    async () => {
      const { label, messagesFor } = await loadLabels();

      expect(label(await messagesFor("pl"), "api-keys.create")).toBe(
        "Nowy klucz",
      );
      expect(label(await messagesFor("en"), "api-keys.create")).toBe("New key");
    },
  );

  it("applies the project's message overrides for the locale", async () => {
    const { label, messagesFor } = await loadLabels(LOG_IN_OVERRIDES);

    expect(label(await messagesFor("en"), "auth.sign-in-submit")).toBe(
      "Log in",
    );
  });

  it("keeps messages the overrides do not name", async () => {
    const { label, messagesFor } = await loadLabels(LOG_IN_OVERRIDES);
    const en = await messagesFor("en");

    expect(label(en, "auth.sign-up-submit")).toBe("Sign up");
    expect(label(en, "common.notFound.title")).toBe("Page not found");
  });

  it.skipIf(!registersApiKeys)(
    "keeps optional module messages the overrides do not name",
    async () => {
      const { label, messagesFor } = await loadLabels(LOG_IN_OVERRIDES);

      expect(label(await messagesFor("en"), "api-keys.create")).toBe("New key");
    },
  );

  it("does not apply another locale's overrides", async () => {
    const { label, messagesFor } = await loadLabels(LOG_IN_OVERRIDES);

    expect(label(await messagesFor("pl"), "auth.sign-in-submit")).toBe(
      "Zaloguj się",
    );
  });

  it("applies overrides of nested core messages", async () => {
    const { label, messagesFor } = await loadLabels({
      pl: { common: { notFound: { title: "Brak strony" } } },
    });

    expect(label(await messagesFor("pl"), "common.notFound.title")).toBe(
      "Brak strony",
    );
  });
});

describe("label", () => {
  const messages = {
    auth: { "sign-in-submit": "Zaloguj się", nested: { deep: "Głęboko" } },
    "api-keys": { create: "Nowy klucz" },
  };

  it("reads a message by its dotted key", async () => {
    const { label } = await loadLabels();

    expect(label(messages, "auth.sign-in-submit")).toBe("Zaloguj się");
    expect(label(messages, "auth.nested.deep")).toBe("Głęboko");
    expect(label(messages, "api-keys.create")).toBe("Nowy klucz");
  });

  it("throws for a key missing from the messages", async () => {
    const { label, messagesFor } = await loadLabels();
    const pl = await messagesFor("pl");

    expect(() => label(pl, "auth.no-such-key")).toThrow(
      new Error('e2e label: missing message "auth.no-such-key"'),
    );
  });

  it("throws for a key in a namespace that does not exist", async () => {
    const { label } = await loadLabels();

    expect(() => label(messages, "nope.sign-in-submit")).toThrow(
      new Error('e2e label: missing message "nope.sign-in-submit"'),
    );
  });

  it("throws when the key names a namespace, not a message", async () => {
    const { label } = await loadLabels();

    expect(() => label(messages, "auth")).toThrow(
      new Error('e2e label: missing message "auth"'),
    );
    expect(() => label(messages, "auth.nested")).toThrow(
      new Error('e2e label: missing message "auth.nested"'),
    );
  });

  it("throws when the key goes past a message into its characters", async () => {
    const { label } = await loadLabels();

    expect(() => label(messages, "auth.sign-in-submit.0")).toThrow(
      new Error('e2e label: missing message "auth.sign-in-submit.0"'),
    );
  });

  it("throws when a namespace on the key path is null", async () => {
    const { label } = await loadLabels();

    expect(() => label({ auth: null }, "auth.x")).toThrow(
      new Error('e2e label: missing message "auth.x"'),
    );
  });

  it("does not treat inherited object properties as messages", async () => {
    const { label } = await loadLabels();

    expect(() => label(messages, "constructor.name")).toThrow(
      new Error('e2e label: missing message "constructor.name"'),
    );
    expect(() => label(messages, "auth.toString")).toThrow(
      new Error('e2e label: missing message "auth.toString"'),
    );
  });

  const segment = fc.stringMatching(/^[a-z][a-z-]{0,8}$/);
  const keyPath = fc.array(segment, { minLength: 1, maxLength: 4 });

  test.prop([keyPath, fc.string()])(
    "returns the string stored under any dotted key path",
    async (segments, value) => {
      const { label } = await import("../labels");
      const nested = segments.reduceRight<unknown>(
        (inner, name) => ({ [name]: inner }),
        value,
      );

      expect(label(nested as Record<string, unknown>, segments.join("."))).toBe(
        value,
      );
    },
  );

  test.prop([keyPath])(
    "throws for any key in empty messages, naming the key",
    async (segments) => {
      const { label } = await import("../labels");
      const key = segments.join(".");

      expect(() => label({}, key)).toThrow(
        new Error(`e2e label: missing message "${key}"`),
      );
    },
  );
});
