import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { generate } from "../index.js";

const failing = vi.hoisted(() => ({ schemaDirError: null as string | null }));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...actual,
    readdir: ((path: string, ...rest: unknown[]) => {
      if (
        failing.schemaDirError !== null &&
        String(path).endsWith(`prisma${sep}schema`)
      ) {
        return Promise.reject(
          Object.assign(new Error(`${failing.schemaDirError}: ${path}`), {
            code: failing.schemaDirError,
          }),
        );
      }
      return (actual.readdir as (...args: unknown[]) => unknown)(path, ...rest);
    }) as typeof actual.readdir,
  };
});

const tmpDirs: string[] = [];
const EMPTY_REGION = "// gato:relations:start\n// gato:relations:end\n";

async function put(dir: string, path: string, content: string): Promise<void> {
  await mkdir(dirname(join(dir, path)), { recursive: true });
  await writeFile(join(dir, path), content);
}

async function makeProject(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "gato-schema-relations-io-"));
  tmpDirs.push(dir);
  await put(
    dir,
    ".gato/state.json",
    JSON.stringify({
      gatoVersion: "0.0.0",
      gatoFormat: 13,
      locales: ["pl"],
      modules: {},
      projectModules: {
        billing: {
          manifest: {
            name: "billing",
            version: "1.0.0",
            description: "billing",
            files: ["src/features/billing/**"],
            schemaRelations: [{ model: "User", field: "plan Plan?" }],
          },
        },
      },
    }),
  );
  await put(dir, "prisma/schema/auth.prisma", EMPTY_REGION);
  await put(dir, "prisma/schema/organizations.prisma", EMPTY_REGION);
  return dir;
}

afterEach(async () => {
  failing.schemaDirError = null;
  await Promise.all(
    tmpDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("generate: reading prisma/schema for enum declarations", () => {
  it("propagates a permission error on prisma/schema and writes nothing", async () => {
    const dir = await makeProject();
    failing.schemaDirError = "EACCES";
    await expect(generate(dir)).rejects.toMatchObject({ code: "EACCES" });
    expect(existsSync(join(dir, "src/modules.generated.ts"))).toBe(false);
  });

  it("treats a missing prisma/schema directory as no enums and generates", async () => {
    const dir = await makeProject();
    failing.schemaDirError = "ENOENT";
    await generate(dir);
    expect(existsSync(join(dir, "src/modules.generated.ts"))).toBe(true);
  });
});
