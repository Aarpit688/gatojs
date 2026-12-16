// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const hasGato = fs.existsSync(path.join(repoRoot, "gato/gato.json"));

const SOURCE_FILE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const TEST_FILE = /\.(test|spec)\.[^.]+$/;

function sourceFiles(directory: string): string[] {
  return fs
    .readdirSync(path.join(repoRoot, directory), { withFileTypes: true })
    .flatMap((entry) => {
      const relative = `${directory}/${entry.name}`;
      if (entry.isDirectory()) {
        return entry.name === "__tests__" || entry.name === "node_modules"
          ? []
          : sourceFiles(relative);
      }
      return SOURCE_FILE.test(entry.name) && !TEST_FILE.test(entry.name)
        ? [relative]
        : [];
    });
}

function filesWithDashboardLiteral(): string[] {
  return sourceFiles("src")
    .filter((file) =>
      fs
        .readFileSync(path.join(repoRoot, file), "utf8")
        .includes('"/dashboard"'),
    )
    .sort();
}

describe("home path", () => {
  it.runIf(hasGato)(
    'only the dashboard module and the home path default spell "/dashboard"',
    () => {
      expect(filesWithDashboardLiteral()).toEqual([
        "src/features/dashboard/module.ts",
        "src/shared/lib/modules/gato-config-app.ts",
      ]);
    },
  );
});
