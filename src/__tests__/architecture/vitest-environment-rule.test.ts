import { fc, test as propTest } from "@fast-check/vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import vitestConfig from "../../../vitest.config";

type TestSource = { path: string; source: string };

const DOM_REFERENCE =
  /@testing-library\/(react|user-event|dom)|\brenderHook\(|\bdocument\.(body|head|documentElement|cookie|title|activeElement|querySelector|querySelectorAll|getElementById|getElementsBy\w+|createElement|addEventListener|removeEventListener|dispatchEvent)\b|\bwindow\./;
const RENDERS_WITH_TESTING_LIBRARY = /from ["']@testing-library\/react["']/;
const DIRECTIVE = /^\s*\/\/ @vitest-environment (\w+)/m;

const environmentDirective = (source: string) =>
  DIRECTIVE.exec(source)?.[1] ?? null;

const findEnvironmentViolations = (files: TestSource[]) =>
  files.flatMap(({ path: file, source }) => {
    const directive = environmentDirective(source);
    if (file.endsWith(".test.tsx")) {
      return directive === "node" && RENDERS_WITH_TESTING_LIBRARY.test(source)
        ? [`${file}: renders but declares @vitest-environment node`]
        : [];
    }
    if (directive === "jsdom") {
      return [];
    }
    return DOM_REFERENCE.test(source)
      ? [`${file}: references the DOM without @vitest-environment jsdom`]
      : [];
  });

describe("findEnvironmentViolations", () => {
  it("flags a .test.ts that uses window without the jsdom directive", () => {
    expect(
      findEnvironmentViolations([
        {
          path: "src/a/__tests__/a.test.ts",
          source: 'expect(window.location.href).toBe("x");',
        },
      ]),
    ).toEqual([
      "src/a/__tests__/a.test.ts: references the DOM without @vitest-environment jsdom",
    ]);
  });

  it.each([
    'import { render } from "@testing-library/react";',
    "const { result } = renderHook(() => 1);",
    'document.body.innerHTML = "";',
    'import userEvent from "@testing-library/user-event";',
  ])("flags a .test.ts containing %s", (source) => {
    expect(
      findEnvironmentViolations([{ path: "src/b.test.ts", source }]),
    ).toHaveLength(1);
  });

  it("accepts a .test.ts that uses document with the jsdom directive", () => {
    expect(
      findEnvironmentViolations([
        {
          path: "src/a.test.ts",
          source: '// @vitest-environment jsdom\ndocument.body.innerHTML = "";',
        },
      ]),
    ).toEqual([]);
  });

  it("flags a .test.ts that uses window and declares node", () => {
    expect(
      findEnvironmentViolations([
        {
          path: "src/a.test.ts",
          source: "// @vitest-environment node\nwindow.x = 1;",
        },
      ]),
    ).toHaveLength(1);
  });

  it("accepts a .test.ts without any DOM reference and without a directive", () => {
    expect(
      findEnvironmentViolations([
        { path: "src/a.test.ts", source: "expect(1 + 1).toBe(2);" },
      ]),
    ).toEqual([]);
  });

  it("flags a .test.tsx that renders and declares node", () => {
    expect(
      findEnvironmentViolations([
        {
          path: "src/c/a.test.tsx",
          source:
            '// @vitest-environment node\nimport { render } from "@testing-library/react";\nrender(<A />);',
        },
      ]),
    ).toEqual([
      "src/c/a.test.tsx: renders but declares @vitest-environment node",
    ]);
  });

  it("accepts a .test.tsx that uses renderToStaticMarkup under node", () => {
    expect(
      findEnvironmentViolations([
        {
          path: "src/c/a.test.tsx",
          source:
            '// @vitest-environment node\nimport { renderToStaticMarkup } from "react-dom/server";\nrenderToStaticMarkup(<A />);',
        },
      ]),
    ).toEqual([]);
  });

  it("accepts a .test.tsx that renders on the default jsdom project", () => {
    expect(
      findEnvironmentViolations([
        {
          path: "src/c/a.test.tsx",
          source:
            'import { render } from "@testing-library/react";\nrender(<A />);\ndocument.title;',
        },
      ]),
    ).toEqual([]);
  });

  propTest.prop([
    fc.constantFrom(
      "window.",
      "document.body",
      "renderHook(",
      "@testing-library/react",
    ),
    fc.string(),
  ])(
    "never flags a .test.ts whose first line is the jsdom directive",
    (token, noise) => {
      expect(
        findEnvironmentViolations([
          {
            path: "src/x.test.ts",
            source: `// @vitest-environment jsdom\n${noise}${token}${noise}`,
          },
        ]),
      ).toEqual([]);
    },
  );

  propTest.prop([
    fc.constantFrom(
      "window.",
      "document.body",
      "renderHook(",
      "@testing-library/dom",
    ),
    fc.string().filter((value) => !value.includes("@vitest-environment")),
  ])(
    "always flags a .test.ts with a DOM token and no directive",
    (token, noise) => {
      expect(
        findEnvironmentViolations([
          { path: "src/x.test.ts", source: `${noise}\n${token}` },
        ]),
      ).toHaveLength(1);
    },
  );
});

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const THIS_FILE = "src/__tests__/architecture/vitest-environment-rule.test.ts";

const listTestFiles = (directory: string): string[] =>
  readdirSync(path.join(repoRoot, directory), { withFileTypes: true }).flatMap(
    (entry) => {
      const relative = path.posix.join(directory, entry.name);
      if (entry.isDirectory()) {
        return entry.name === "node_modules" ? [] : listTestFiles(relative);
      }
      return /\.test\.tsx?$/.test(entry.name) ? [relative] : [];
    },
  );

const existingRoots = ["src", "scripts", "e2e"].filter((root) => {
  try {
    readdirSync(path.join(repoRoot, root));
    return true;
  } catch {
    return false;
  }
});

type ProjectConfig = { test?: { environment?: string; include?: string[] } };

const environmentOf = (file: string) =>
  ((vitestConfig.test?.projects ?? []) as ProjectConfig[]).find((project) =>
    (project.test?.include ?? []).some((pattern) =>
      path.posix.matchesGlob(file, pattern),
    ),
  )?.test?.environment;

describe("vitest environment rule on the repository", () => {
  it("has no test file whose environment contradicts what it uses", () => {
    const files = existingRoots
      .flatMap(listTestFiles)
      .filter((file) => file !== THIS_FILE)
      .map((file) => ({
        path: file,
        source: readFileSync(path.join(repoRoot, file), "utf8"),
      }));

    expect(files.length).toBeGreaterThan(0);
    expect(findEnvironmentViolations(files)).toEqual([]);
  });

  it.each([
    ["src/features/x/__tests__/a.test.tsx", "jsdom"],
    ["src/features/x/__tests__/a.test.ts", "node"],
    ["scripts/__tests__/a.test.ts", "node"],
    ["e2e/a.test.ts", "node"],
  ])(
    "the vitest config in the project runs %s on %s",
    (file, expectedEnvironment) => {
      expect(environmentOf(file)).toBe(expectedEnvironment);
    },
  );
});
