// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(import.meta.dirname, "../../..");

const THIS_FILE = "src/__tests__/architecture/date-fns-locale-barrel.test.ts";

const SOURCE_FILE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;

const SKIPPED_DIRECTORIES = new Set(["node_modules", ".next", "dist"]);

const STRINGS_AND_COMMENTS =
  /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;

const BARREL_IMPORT =
  /\b(?:import|export)\b[^;"'`]*?\bfrom\s*["']date-fns\/locale["']|\bimport\s*["']date-fns\/locale["']|\bimport\s*\(\s*["']date-fns\/locale["']\s*\)|\brequire\s*\(\s*["']date-fns\/locale["']\s*\)/g;

function blankOut(text: string): string {
  return text.replace(/[^\n]/g, " ");
}

function withoutComments(source: string): string {
  return source.replace(STRINGS_AND_COMMENTS, (match, quoted) =>
    quoted ? match : blankOut(match),
  );
}

function findBarrelImportLines(source: string): number[] {
  const code = withoutComments(source);
  const lines: number[] = [];
  for (const match of code.matchAll(BARREL_IMPORT)) {
    const specifierIndex = match.index + match[0].lastIndexOf("date-fns");
    lines.push(code.slice(0, specifierIndex).split("\n").length);
  }
  return lines;
}

function collectSourceFiles(directory: string): string[] {
  if (!fs.existsSync(directory)) {
    return [];
  }
  const files: string[] = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name)) {
        files.push(...collectSourceFiles(full));
      }
    } else if (SOURCE_FILE.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

function scannedRoots(): string[] {
  const packagesDir = path.join(repoRoot, "packages");
  const packageSources = fs.existsSync(packagesDir)
    ? fs
        .readdirSync(packagesDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => path.join(packagesDir, entry.name, "src"))
    : [];
  return [
    path.join(repoRoot, "src"),
    path.join(repoRoot, "scripts"),
    ...packageSources,
  ];
}

describe("findBarrelImportLines", () => {
  it("flags a named import from the locale barrel", () => {
    expect(
      findBarrelImportLines(`import { pl } from "date-fns/locale";`),
    ).toEqual([1]);
  });

  it("flags a single-quoted import, a type import and a side-effect import", () => {
    const source = [
      `import type { Locale } from 'date-fns/locale';`,
      `import "date-fns/locale";`,
    ].join("\n");
    expect(findBarrelImportLines(source)).toEqual([1, 2]);
  });

  it("flags a re-export from the locale barrel", () => {
    expect(
      findBarrelImportLines(`export { pl } from "date-fns/locale";`),
    ).toEqual([1]);
    expect(findBarrelImportLines(`export * from "date-fns/locale";`)).toEqual([
      1,
    ]);
  });

  it("flags a dynamic import and a require of the locale barrel", () => {
    const source = [
      `const a = await import("date-fns/locale");`,
      `const b = require("date-fns/locale");`,
    ].join("\n");
    expect(findBarrelImportLines(source)).toEqual([1, 2]);
  });

  it("reports the line of the specifier in a multi-line import", () => {
    const source = [
      `const x = 1;`,
      `import {`,
      `  pl,`,
      `  enUS,`,
      `} from "date-fns/locale";`,
    ].join("\n");
    expect(findBarrelImportLines(source)).toEqual([5]);
  });

  it("allows a locale subpath import", () => {
    expect(
      findBarrelImportLines(`import { pl } from "date-fns/locale/pl";`),
    ).toEqual([]);
    expect(
      findBarrelImportLines(`import { enUS } from "date-fns/locale/en-US";`),
    ).toEqual([]);
  });

  it("allows the date-fns root import", () => {
    expect(findBarrelImportLines(`import { format } from "date-fns";`)).toEqual(
      [],
    );
  });

  it("ignores the barrel specifier inside a line comment", () => {
    expect(
      findBarrelImportLines(`// import { pl } from "date-fns/locale";`),
    ).toEqual([]);
  });

  it("ignores the barrel specifier inside a block comment", () => {
    const source = `/*\n import { pl } from "date-fns/locale";\n*/\nconst a = 1;`;
    expect(findBarrelImportLines(source)).toEqual([]);
  });

  it("ignores the barrel specifier inside a plain string", () => {
    expect(
      findBarrelImportLines(`const text = 'from "date-fns/locale"';`),
    ).toEqual([]);
  });
});

describe("date-fns locale imports", () => {
  it("never import the date-fns/locale barrel", () => {
    const violations: string[] = [];
    for (const root of scannedRoots()) {
      for (const file of collectSourceFiles(root)) {
        const relative = path
          .relative(repoRoot, file)
          .split(path.sep)
          .join("/");
        if (relative === THIS_FILE) {
          continue;
        }
        for (const line of findBarrelImportLines(
          fs.readFileSync(file, "utf8"),
        )) {
          violations.push(`${relative}:${line}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
