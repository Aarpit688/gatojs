// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CORE_MODULE_KEYS } from "@/test/core-modules";

const repoRoot = path.resolve(import.meta.dirname, "../../..");

const POLISH_LETTER = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/u;
const POLISH_PROBLEM = "Polish text in a server error";
const MISSING_CODE_PROBLEM = "APIError without a code";

function typescriptFilesUnder(directory: string): string[] {
  if (!fs.existsSync(directory)) {
    return [];
  }
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "__tests__" ? [] : typescriptFilesUnder(full);
    }
    return entry.name.endsWith(".ts") && !/\.(test|spec)\.ts$/.test(entry.name)
      ? [full]
      : [];
  });
}

function guardedFiles(root: string): string[] {
  const featureFiles = CORE_MODULE_KEYS.flatMap((key) => {
    const feature = path.join(root, "src/features", key);
    const authPlugin = path.join(feature, "auth.ts");
    return [
      ...typescriptFilesUnder(path.join(feature, "services")),
      ...(fs.existsSync(authPlugin) ? [authPlugin] : []),
    ];
  });
  return [
    ...typescriptFilesUnder(path.join(root, "src/shared/lib/auth")),
    ...featureFiles,
  ];
}

function hasCodeProperty(objectLiteral: ts.ObjectLiteralExpression): boolean {
  return objectLiteral.properties.some((property) => {
    if (ts.isShorthandPropertyAssignment(property)) {
      return property.name.text === "code";
    }
    if (ts.isPropertyAssignment(property)) {
      return (
        (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) &&
        property.name.text === "code"
      );
    }
    return false;
  });
}

function bodyHasCode(sourceFile: ts.SourceFile, body: ts.Expression): boolean {
  if (ts.isObjectLiteralExpression(body)) {
    return hasCodeProperty(body);
  }
  if (!ts.isIdentifier(body)) {
    return false;
  }
  const bodyName = body.text;
  let bound = false;
  function search(node: ts.Node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === bodyName &&
      node.initializer !== undefined &&
      ts.isObjectLiteralExpression(node.initializer) &&
      hasCodeProperty(node.initializer)
    ) {
      bound = true;
    }
    ts.forEachChild(node, search);
  }
  search(sourceFile);
  return bound;
}

function problemsInSource(relativePath: string, source: string): string[] {
  const sourceFile = ts.createSourceFile(
    relativePath,
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  const problems: string[] = [];

  function lineOf(node: ts.Node): number {
    return (
      sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line +
      1
    );
  }

  function visit(node: ts.Node) {
    const isText =
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node);
    if (isText && POLISH_LETTER.test(node.text)) {
      problems.push(`${relativePath}:${lineOf(node)}: ${POLISH_PROBLEM}`);
    }
    if (
      ts.isNewExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "APIError"
    ) {
      const body = node.arguments?.[1];
      if (body === undefined || !bodyHasCode(sourceFile, body)) {
        problems.push(
          `${relativePath}:${lineOf(node)}: ${MISSING_CODE_PROBLEM}`,
        );
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return problems;
}

function findAuthErrorProblems(root: string): string[] {
  return guardedFiles(root)
    .flatMap((file) =>
      problemsInSource(
        path.relative(root, file).split(path.sep).join("/"),
        fs.readFileSync(file, "utf8"),
      ),
    )
    .sort();
}

describe("auth errors are coded on the repository", () => {
  it("finds no Polish server error text and no APIError without a code", () => {
    expect(findAuthErrorProblems(repoRoot)).toEqual([]);
  });
});

describe("auth errors guard on fixture files", () => {
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "auth-errors-"));
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  function write(relative: string, content: string) {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }

  const POLISH_APIERROR = `throw new APIError("FORBIDDEN", { message: "Brak dostępu" });`;

  it("flags Polish text and a missing code in the shared auth directory", () => {
    write("src/shared/lib/auth/x.ts", POLISH_APIERROR);

    expect(findAuthErrorProblems(root).sort()).toEqual([
      "src/shared/lib/auth/x.ts:1: APIError without a code",
      "src/shared/lib/auth/x.ts:1: Polish text in a server error",
    ]);
  });

  it("flags the same fixture in a core feature services directory", () => {
    write("src/features/auth/services/x.ts", POLISH_APIERROR);

    expect(findAuthErrorProblems(root)).toHaveLength(2);
  });

  it("flags the same fixture in a core feature auth plugin file", () => {
    write("src/features/organizations/auth.ts", POLISH_APIERROR);

    expect(findAuthErrorProblems(root)).toHaveLength(2);
  });

  it("reports the line of the offending node", () => {
    write(
      "src/shared/lib/auth/x.ts",
      `const ok = 1;\n\nexport const bad = "Błąd";\n`,
    );

    expect(findAuthErrorProblems(root)).toEqual([
      "src/shared/lib/auth/x.ts:3: Polish text in a server error",
    ]);
  });

  it("flags a Polish letter in a template literal", () => {
    write("src/shared/lib/auth/x.ts", "export const bad = `Błąd ${1}`;");

    expect(findAuthErrorProblems(root)).toEqual([
      "src/shared/lib/auth/x.ts:1: Polish text in a server error",
    ]);
  });

  it("flags every Polish letter of the alphabet", () => {
    write(
      "src/shared/lib/auth/x.ts",
      "export const all = [...'ąćęłńóśźżĄĆĘŁŃÓŚŹŻ'].length;",
    );

    expect(findAuthErrorProblems(root)).toHaveLength(1);
  });

  it("allows an APIError with an object literal that has a code", () => {
    write(
      "src/shared/lib/auth/x.ts",
      `throw new APIError("FORBIDDEN", { code: "NOPE", message: "Nope" });`,
    );

    expect(findAuthErrorProblems(root)).toEqual([]);
  });

  it("allows an APIError with a shorthand code property", () => {
    write(
      "src/shared/lib/auth/x.ts",
      `export function refuse(code: string, message: string): never { throw new APIError("FORBIDDEN", { code, message }); }`,
    );

    expect(findAuthErrorProblems(root)).toEqual([]);
  });

  it("allows an APIError whose body is an identifier bound to an object literal with a code", () => {
    write(
      "src/shared/lib/auth/x.ts",
      `const BODY = { code: "NOPE", message: "Nope" };\nthrow new APIError("FORBIDDEN", BODY);`,
    );

    expect(findAuthErrorProblems(root)).toEqual([]);
  });

  it("flags an APIError whose body identifier is bound to an object literal without a code", () => {
    write(
      "src/shared/lib/auth/x.ts",
      `const BODY = { message: "Nope" };\nthrow new APIError("FORBIDDEN", BODY);`,
    );

    expect(findAuthErrorProblems(root)).toEqual([
      "src/shared/lib/auth/x.ts:2: APIError without a code",
    ]);
  });

  it("flags an APIError with no body", () => {
    write("src/shared/lib/auth/x.ts", `throw new APIError("FORBIDDEN");`);

    expect(findAuthErrorProblems(root)).toEqual([
      "src/shared/lib/auth/x.ts:1: APIError without a code",
    ]);
  });

  it("flags an APIError whose body is a call result", () => {
    write(
      "src/shared/lib/auth/x.ts",
      `throw new APIError("FORBIDDEN", buildBody());`,
    );

    expect(findAuthErrorProblems(root)).toEqual([
      "src/shared/lib/auth/x.ts:1: APIError without a code",
    ]);
  });

  it("ignores test files and __tests__ directories", () => {
    write("src/shared/lib/auth/__tests__/x.ts", POLISH_APIERROR);
    write("src/shared/lib/auth/x.test.ts", POLISH_APIERROR);
    write("src/features/auth/services/y.spec.ts", POLISH_APIERROR);

    expect(findAuthErrorProblems(root)).toEqual([]);
  });

  it("ignores Polish text outside the guarded directories", () => {
    write("src/shared/lib/other/x.ts", POLISH_APIERROR);
    write("src/features/auth/components/x.ts", POLISH_APIERROR);
    write("src/features/my-project-feature/services/x.ts", POLISH_APIERROR);

    expect(findAuthErrorProblems(root)).toEqual([]);
  });

  it("ignores English text", () => {
    write(
      "src/shared/lib/auth/x.ts",
      `export const ok = "Sign-up is disabled";`,
    );

    expect(findAuthErrorProblems(root)).toEqual([]);
  });
});
