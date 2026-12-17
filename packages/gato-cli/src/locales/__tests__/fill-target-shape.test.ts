import { afterEach, describe, expect, it } from "vitest";
import { locales } from "../../commands/locales.js";
import { readState } from "../../manifest/state.js";
import { fillLocale, planLocaleFill } from "../files.js";
import {
  CORE_EN,
  STATE_PATH,
  makeLocaleProject,
  put,
  read,
  removeLocaleProjects,
} from "./locale-project.js";

function fillLocaleFiles(projectDir: string, code: string) {
  return locales({ projectDir, codes: null, defaultLocale: null, fill: code });
}

afterEach(async () => {
  await removeLocaleProjects();
});

describe("planning a fill into a target file whose JSON is not an object", () => {
  it.each(["[]\n", '"x"\n', "1\n", "null\n"])(
    "rejects the core de.json holding %j, naming the file",
    async (content) => {
      const dir = await makeLocaleProject({ locales: ["pl", "en", "de"] });
      await put(dir, "src/app/messages/de.json", content);
      const state = await readState(dir);

      await expect(planLocaleFill(dir, state, "de")).rejects.toThrow(
        "src/app/messages/de.json must be a JSON object",
      );
    },
  );

  it.each(["[]\n", '"x"\n', "1\n", "null\n"])(
    "rejects a feature de.json holding %j, naming the feature file",
    async (content) => {
      const dir = await makeLocaleProject({ locales: ["pl", "en", "de"] });
      await put(dir, "src/features/notes/i18n/de.json", content);
      const state = await readState(dir);

      await expect(planLocaleFill(dir, state, "de")).rejects.toThrow(
        "src/features/notes/i18n/de.json must be a JSON object",
      );
    },
  );

  it("leaves the array file as it was and creates no other de file when fillLocale fails", async () => {
    const dir = await makeLocaleProject({ locales: ["pl", "en", "de"] });
    await put(dir, "src/features/notes/i18n/de.json", "[]\n");
    const state = await readState(dir);

    await expect(fillLocale(dir, state, "de")).rejects.toThrow(
      "src/features/notes/i18n/de.json must be a JSON object",
    );

    expect(await read(dir, "src/features/notes/i18n/de.json")).toBe("[]\n");
    await expect(read(dir, "src/app/messages/de.json")).rejects.toThrow(
      /ENOENT/,
    );
    await expect(read(dir, "src/features/auth/i18n/de.json")).rejects.toThrow(
      /ENOENT/,
    );
  });

  it("gato locales fill de fails on a null target and writes nothing", async () => {
    const dir = await makeLocaleProject({ locales: ["pl", "en", "de"] });
    await put(dir, "src/app/messages/de.json", "null\n");
    const stateBefore = await read(dir, STATE_PATH);

    await expect(fillLocaleFiles(dir, "de")).rejects.toThrow(
      "src/app/messages/de.json must be a JSON object",
    );

    expect(await read(dir, "src/app/messages/de.json")).toBe("null\n");
    await expect(read(dir, "src/features/demo/i18n/de.json")).rejects.toThrow(
      /ENOENT/,
    );
    await expect(read(dir, "src/i18n/locales.generated.ts")).rejects.toThrow(
      /ENOENT/,
    );
    expect(await read(dir, STATE_PATH)).toBe(stateBefore);
  });

  it("gato locales pl,en,de fails on an array target and keeps the state and the file", async () => {
    const dir = await makeLocaleProject();
    await put(dir, "src/app/messages/de.json", "[]\n");
    const stateBefore = await read(dir, STATE_PATH);

    await expect(
      locales({
        projectDir: dir,
        codes: ["pl", "en", "de"],
        defaultLocale: null,
        fill: null,
      }),
    ).rejects.toThrow("src/app/messages/de.json must be a JSON object");

    expect(await read(dir, "src/app/messages/de.json")).toBe("[]\n");
    expect(await read(dir, STATE_PATH)).toBe(stateBefore);
  });

  it("still fills an empty object target with every English key", async () => {
    const dir = await makeLocaleProject({ locales: ["pl", "en", "de"] });
    await put(dir, "src/app/messages/de.json", "{}\n");
    const state = await readState(dir);

    await fillLocale(dir, state, "de");

    expect(await read(dir, "src/app/messages/de.json")).toBe(CORE_EN);
  });
});
