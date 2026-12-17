import { afterEach, describe, expect, it } from "vitest";
import { readState } from "../../manifest/state.js";
import { fillLocale, localeMessageFiles } from "../files.js";
import {
  STATE_PATH,
  makeLocaleProject,
  put,
  read,
  readJson,
  removeLocaleProjects,
} from "./locale-project.js";

afterEach(async () => {
  await removeLocaleProjects();
});

async function addProjectModule(
  dir: string,
  name: string,
  glob: string,
): Promise<void> {
  const state = (await readJson(dir, STATE_PATH)) as {
    projectModules: Record<string, unknown>;
  };
  state.projectModules[name] = {
    manifest: {
      name,
      version: "1.0.0",
      description: name,
      files: [`src/features/${name}/**`, glob],
    },
  };
  await put(dir, STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
}

describe("feature names from manifest globs with a dot segment", () => {
  it.each([
    ["src/features/../**", "src/i18n/en.json", "src/i18n/de.json"],
    [
      "src/features/./**",
      "src/features/i18n/en.json",
      "src/features/i18n/de.json",
    ],
  ])(
    "a glob %s gives no fill target next to %s",
    async (glob, escapedSource, escapedTarget) => {
      const dir = await makeLocaleProject({ locales: ["pl", "en", "de"] });
      await addProjectModule(dir, "escape", glob);
      await put(dir, escapedSource, '{ "title": "Escaped" }\n');

      await fillLocale(dir, await readState(dir), "de");

      await expect(read(dir, escapedTarget)).rejects.toThrow(/ENOENT/);
      expect(await read(dir, "src/features/notes/i18n/de.json")).toBe(
        '{\n  "title": "Notes"\n}\n',
      );
    },
  );

  it.each(["src/features/../**", "src/features/./**"])(
    "localeMessageFiles ignores the %s glob and lists only feature folders",
    async (glob) => {
      const dir = await makeLocaleProject({ locales: ["pl", "en", "de"] });
      await addProjectModule(dir, "escape", glob);
      await put(dir, "src/i18n/en.json", '{ "title": "Escaped" }\n');
      await put(dir, "src/features/i18n/en.json", '{ "title": "Escaped" }\n');

      const files = await localeMessageFiles(dir, await readState(dir), "de");

      expect(files.map((file) => file.path).sort()).toEqual([
        "src/app/messages/de.json",
        "src/features/auth/i18n/de.json",
        "src/features/demo/i18n/de.json",
        "src/features/notes/i18n/de.json",
      ]);
    },
  );

  it("a glob outside src/features names no feature folder", async () => {
    const dir = await makeLocaleProject({ locales: ["pl", "en", "de"] });
    await addProjectModule(dir, "libonly", "src/lib/**");
    await put(
      dir,
      "src/features/undefined/i18n/en.json",
      '{ "title": "Undefined" }\n',
    );

    await fillLocale(dir, await readState(dir), "de");
    const files = await localeMessageFiles(dir, await readState(dir), "de");

    await expect(
      read(dir, "src/features/undefined/i18n/de.json"),
    ).rejects.toThrow(/ENOENT/);
    expect(files.map((file) => file.path).sort()).toEqual([
      "src/app/messages/de.json",
      "src/features/auth/i18n/de.json",
      "src/features/demo/i18n/de.json",
      "src/features/notes/i18n/de.json",
    ]);
  });
});
