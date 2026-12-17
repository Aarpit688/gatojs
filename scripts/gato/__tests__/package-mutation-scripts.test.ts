import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(import.meta.dirname, "../../..");

function scriptsOf(packageJson: string): Record<string, string> {
  return JSON.parse(readFileSync(path.join(repoRoot, packageJson), "utf8"))
    .scripts;
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(path.join(repoRoot, file), "utf8"));
}

describe.runIf(existsSync(path.join(repoRoot, "gato/gato.json")))(
  "package mutation scripts in the GatoJS repository",
  () => {
    it("create-gato-app runs task mutations through the shared changed-lines script", () => {
      expect(
        scriptsOf("packages/create-gato-app/package.json")[
          "test:mutation:task"
        ],
      ).toBe("tsx ../../scripts/mutation-task.ts --config stryker.config.json");
    });

    it("create-gato-app runs its gate through the shared gate script", () => {
      expect(
        scriptsOf("packages/create-gato-app/package.json")[
          "test:mutation:gate"
        ],
      ).toBe("tsx ../../scripts/mutation-gate.ts");
    });

    it("create-gato-app has a gate file listing its argument, delegation and validation files as critical", () => {
      expect(readJson("packages/create-gato-app/mutation-gate.json")).toEqual({
        critical: [
          "src/args.ts",
          "src/delegate.ts",
          "src/project-name.ts",
          "src/validate.ts",
        ],
        allowed: [],
      });
    });

    it("every critical create-gato-app file exists", () => {
      for (const file of [
        "src/args.ts",
        "src/delegate.ts",
        "src/project-name.ts",
        "src/validate.ts",
      ]) {
        expect(
          existsSync(path.join(repoRoot, "packages/create-gato-app", file)),
        ).toBe(true);
      }
    });

    it("gato-cli keeps its task and gate scripts", () => {
      const scripts = scriptsOf("packages/gato-cli/package.json");
      expect(scripts["test:mutation:task"]).toBe(
        "tsx ../../scripts/mutation-task.ts --config stryker.config.json --exclude-tests 'src/commands/__tests__/*.ts'",
      );
      expect(scripts["test:mutation:gate"]).toBe(
        "tsx ../../scripts/mutation-gate.ts",
      );
    });

    it("the root keeps its task and gate scripts", () => {
      const scripts = scriptsOf("package.json");
      expect(scripts["test:mutation:task"]).toBe(
        "tsx scripts/mutation-task.ts --exclude-tests src/__tests__/architecture/dotenv-quiet.test.ts",
      );
      expect(scripts["test:mutation:gate"]).toBe(
        "tsx scripts/mutation-gate.ts",
      );
    });
  },
);
