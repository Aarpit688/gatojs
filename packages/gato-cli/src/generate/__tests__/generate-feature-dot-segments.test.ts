import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { generate } from "../index.js";

const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const tmpDirs: string[] = [];

const REGISTRY_FILES = [
  "src/modules.generated.ts",
  "src/modules.data.generated.ts",
  "src/modules.client.generated.ts",
  "src/server-registry.generated.ts",
];

async function projectWithDotGlob(glob: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "gato-generate-dot-"));
  tmpDirs.push(dir);
  await cp(join(fixturesDir, "minimal"), dir, { recursive: true });
  const statePath = join(dir, ".gato/state.json");
  const state = JSON.parse(await readFile(statePath, "utf8"));
  state.projectModules = {
    crm: {
      manifest: {
        name: "crm",
        version: "0.1.0",
        description: "CRM",
        files: ["src/features/crm/**", glob],
      },
    },
  };
  await writeFile(statePath, JSON.stringify(state, null, 2));
  await mkdir(join(dir, "src/features/crm"), { recursive: true });
  await writeFile(
    join(dir, "src/features/crm/module.ts"),
    'export default { key: "crm" };\n',
  );
  await writeFile(
    join(dir, "src/module.ts"),
    'export default { key: "escaped-src" };\n',
  );
  await writeFile(
    join(dir, "src/features/module.ts"),
    'export default { key: "escaped-features" };\n',
  );
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tmpDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("generate: manifest globs with a dot segment", () => {
  it.each(["src/features/../**", "src/features/./**"])(
    "a %s glob adds no registry entry and the real feature stays registered",
    async (glob) => {
      const dir = await projectWithDotGlob(glob);

      await generate(dir);

      for (const file of REGISTRY_FILES) {
        const content = await readFile(join(dir, file), "utf8");
        expect(content).not.toContain('"."');
        expect(content).not.toContain('".."');
        expect(content).not.toContain("@/features/../");
        expect(content).not.toContain("@/features/./");
        expect(content).not.toMatch(/@\/features\/module/);
      }
      const data = await readFile(
        join(dir, "src/modules.data.generated.ts"),
        "utf8",
      );
      expect(data).toContain("@/features/crm/module");
      expect(data).toContain("@/features/demo/module");
    },
  );
});
