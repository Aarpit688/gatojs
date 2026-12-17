// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/fonts/fonts", () => ({ fontVariables: "font-core-inter" }));

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const hasGato = fs.existsSync(path.join(repoRoot, "gato/gato.json"));

const readText = (relative: string) =>
  fs.readFileSync(path.join(repoRoot, relative), "utf8");

const IMPORT_SPECIFIER_PATTERNS = [
  /\b(?:import|export)\s+(?:type\s+)?[^'";]*?\bfrom\s*["']([^"']+)["']/g,
  /\bimport\s*["']([^"']+)["']/g,
  /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
];

function aliasSpecifiers(relative: string): string[] {
  const source = readText(relative);
  return IMPORT_SPECIFIER_PATTERNS.flatMap((pattern) =>
    [...source.matchAll(pattern)].map((match) => match[1] as string),
  ).filter((specifier) => specifier.startsWith("@/"));
}

function filesUnder(relative: string): string[] {
  return fs
    .readdirSync(path.join(repoRoot, relative), {
      recursive: true,
      withFileTypes: true,
    })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) =>
      path.relative(repoRoot, path.join(entry.parentPath, entry.name)),
    )
    .map((file) => file.split(path.sep).join("/"))
    .filter((file) => !file.includes("/__tests__/"));
}

describe("src/gato.next.ts seed", () => {
  it("exists in the repository", () => {
    expect(fs.existsSync(path.join(repoRoot, "src/gato.next.ts"))).toBe(true);
  });

  it.runIf(hasGato)("returns the config it receives by default", async () => {
    const seed = (await import("@/gato.next")) as {
      default: (config: unknown, context: { phase: string }) => unknown;
    };
    const config = {
      output: "standalone",
      serverExternalPackages: ["bullmq", "ioredis"],
    };

    expect(seed.default(config, { phase: "phase-development-server" })).toEqual(
      {
        output: "standalone",
        serverExternalPackages: ["bullmq", "ioredis"],
      },
    );
  });

  it.runIf(hasGato)("gato/modules/core.json owns src/gato.next.ts", () => {
    const core = JSON.parse(readText("gato/modules/core.json")) as {
      files: string[];
    };

    expect(core.files).toContain("src/gato.next.ts");
  });
});

describe("src/gato.fonts.ts seed", () => {
  it("exists in the repository", () => {
    expect(fs.existsSync(path.join(repoRoot, "src/gato.fonts.ts"))).toBe(true);
  });

  it.runIf(hasGato)(
    "re-exports the core Inter font variables by default",
    async () => {
      const seed = (await import("@/gato.fonts")) as { fontVariables: unknown };

      expect(seed.fontVariables).toBe("font-core-inter");
    },
  );

  it.runIf(hasGato)("is the one-line re-export of @/app/fonts/fonts", () => {
    expect(readText("src/gato.fonts.ts")).toBe(
      'export { fontVariables } from "@/app/fonts/fonts";\n',
    );
  });

  it.runIf(hasGato)("gato/modules/core.json owns src/gato.fonts.ts", () => {
    const core = JSON.parse(readText("gato/modules/core.json")) as {
      files: string[];
    };

    expect(core.files).toContain("src/gato.fonts.ts");
  });
});

describe("files next.config.ts loads", () => {
  it("next.config.ts imports the src/gato.next.ts hook", () => {
    expect(readText("next.config.ts")).toMatch(
      /from\s+["']\.\/src\/gato\.next["']/,
    );
  });

  it("src/shared/lib/next-config holds the hook composition", () => {
    expect(filesUnder("src/shared/lib/next-config")).toContain(
      "src/shared/lib/next-config/apply-project-next-config.ts",
    );
  });

  it.each([
    "next.config.ts",
    "src/gato.next.ts",
    "src/shared/lib/next-config/apply-project-next-config.ts",
  ])("%s imports nothing through the @/ alias", (file) => {
    expect(aliasSpecifiers(file)).toEqual([]);
  });

  it("no source file under src/shared/lib/next-config imports through the @/ alias", () => {
    const offenders = filesUnder("src/shared/lib/next-config").filter(
      (file) => aliasSpecifiers(file).length > 0,
    );

    expect(offenders).toEqual([]);
  });
});

describe("src/app/globals.css monospace font", () => {
  it("maps --font-mono to a system monospace stack", () => {
    expect(readText("src/app/globals.css")).toContain(
      "--font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;",
    );
  });

  it("no longer refers to the undefined --font-geist-mono", () => {
    expect(readText("src/app/globals.css")).not.toContain("--font-geist-mono");
  });
});
