// @vitest-environment node
import type { Metafile } from "esbuild";
import { describe, expect, it } from "vitest";
import { checkWorkerMetafile } from "../bundle-check";

type Edge = string | { path: string; original: string };

const ENTRY = "src/features/jobs/worker/main.ts";
const REGISTRY = "src/server-registry.generated.ts";
const SUBSCRIBERS = "src/features/fixture/subscribers.ts";

const pkg = (original: string, path: string) => ({ original, path });
const REACT = pkg("react", "node_modules/react/index.js");
const RENDERER = pkg(
  "@react-email/render",
  "node_modules/@react-email/render/dist/node/index.mjs",
);

function metafile(graph: Record<string, readonly Edge[]>): Metafile {
  const inputs: Metafile["inputs"] = {};
  const ensure = (path: string) => {
    inputs[path] ??= { bytes: 1, imports: [] };
  };
  for (const [importer, edges] of Object.entries(graph)) {
    ensure(importer);
    for (const edge of edges) {
      const target = typeof edge === "string" ? { path: edge } : edge;
      ensure(target.path);
      inputs[importer].imports.push({
        path: target.path,
        kind: "import-statement",
        ...("original" in target ? { original: target.original } : {}),
      });
    }
  }
  return {
    inputs,
    outputs: {
      ".worker/worker.mjs": {
        bytes: 1,
        inputs: {},
        imports: [],
        exports: [],
        entryPoint: ENTRY,
      },
    },
  };
}

const throughSubscribers = (
  edges: readonly Edge[],
  more: Record<string, readonly Edge[]> = {},
) =>
  metafile({
    [ENTRY]: [REGISTRY],
    [REGISTRY]: [SUBSCRIBERS],
    [SUBSCRIBERS]: edges,
    ...more,
  });

describe("checkWorkerMetafile and the mail directories", () => {
  it("passes React reached through src/features/<module>/emails", () => {
    const graph = throughSubscribers(["src/features/fixture/emails/t.tsx"], {
      "src/features/fixture/emails/t.tsx": [REACT, RENDERER],
    });

    expect(checkWorkerMetafile(graph)).toStrictEqual([]);
  });

  it("passes React reached through a nested src/features/<module>/emails component", () => {
    const graph = throughSubscribers(["src/features/fixture/emails/t.tsx"], {
      "src/features/fixture/emails/t.tsx": [
        "src/features/fixture/emails/components/layout.tsx",
      ],
      "src/features/fixture/emails/components/layout.tsx": [REACT],
    });

    expect(checkWorkerMetafile(graph)).toStrictEqual([]);
  });

  it("passes React Email reached through src/shared/lib/mail", () => {
    const graph = throughSubscribers(["src/shared/lib/mail/index.ts"], {
      "src/shared/lib/mail/index.ts": [
        "src/shared/lib/mail/render.ts",
        "src/shared/lib/mail/emails/layout.tsx",
      ],
      "src/shared/lib/mail/render.ts": [RENDERER],
      "src/shared/lib/mail/emails/layout.tsx": [REACT],
    });

    expect(checkWorkerMetafile(graph)).toStrictEqual([]);
  });

  it("reports one violation for a .tsx outside the email directories and names the three directories", () => {
    const graph = throughSubscribers(["src/features/fixture/components/b.tsx"]);

    const violations = checkWorkerMetafile(graph);

    expect(violations).toHaveLength(1);
    expect(violations[0]?.moduleFile).toBe(SUBSCRIBERS);
    expect(violations[0]?.what).toContain("a .tsx file outside");
    expect(violations[0]?.what).toContain("src/app/emails/");
    expect(violations[0]?.what).toContain("src/features/<module>/emails/");
    expect(violations[0]?.what).toContain("src/shared/lib/mail/");
  });

  it.each([
    "src/features/fixture/emails-extra/t.tsx",
    "src/features/fixture/sub/emails/t.tsx",
    "src/shared/lib/mail-sender/t.tsx",
    "src/features/emails/t.tsx",
  ])("reports a .tsx at the look-alike path %s", (file) => {
    const violations = checkWorkerMetafile(throughSubscribers([file]));

    expect(violations).toHaveLength(1);
    expect(violations[0]?.what).toContain("a .tsx file outside");
  });

  it("reports React imported by a plain .ts file in a feature", () => {
    const graph = throughSubscribers(["src/features/fixture/lib/x.ts"], {
      "src/features/fixture/lib/x.ts": [REACT],
    });

    const violations = checkWorkerMetafile(graph);

    expect(violations.length).toBeGreaterThan(0);
    expect(violations[0]?.what).toBe("React");
  });

  it("reports React imported by src/shared/lib/mail-sender.ts, a look-alike of the mail directory", () => {
    const graph = throughSubscribers(["src/shared/lib/mail-sender.ts"], {
      "src/shared/lib/mail-sender.ts": [REACT],
    });

    expect(checkWorkerMetafile(graph)[0]?.what).toBe("React");
  });

  it.each([
    ["next-intl", pkg("next-intl", "node_modules/next-intl/dist/index.js")],
    ["next/headers", pkg("next/headers", "node_modules/next/headers.js")],
  ])("reports %s imported inside src/shared/lib/mail", (_label, edge) => {
    const graph = throughSubscribers(["src/shared/lib/mail/send-email.ts"], {
      "src/shared/lib/mail/send-email.ts": [edge],
    });

    expect(checkWorkerMetafile(graph).length).toBeGreaterThan(0);
  });

  it("reports next-intl imported inside src/features/<module>/emails", () => {
    const graph = throughSubscribers(["src/features/fixture/emails/t.tsx"], {
      "src/features/fixture/emails/t.tsx": [
        pkg("next-intl", "node_modules/next-intl/dist/index.js"),
      ],
    });

    expect(checkWorkerMetafile(graph).length).toBeGreaterThan(0);
  });
});
