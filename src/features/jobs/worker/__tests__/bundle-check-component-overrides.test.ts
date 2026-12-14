// @vitest-environment node
import type { Metafile } from "esbuild";
import { describe, expect, it } from "vitest";
import { checkWorkerMetafile } from "../bundle-check";

const ENTRY = "src/features/jobs/worker/main.ts";
const REGISTRY = "src/server-registry.generated.ts";
const CONFIG = "src/gato.config.ts";
const WRAPPER = "src/components/project/wrapper.tsx";
const REACT = {
  original: "react",
  path: "node_modules/react/index.js",
};

function metafile(graph: Record<string, readonly string[]>): Metafile {
  const inputs: Metafile["inputs"] = {};
  const ensure = (path: string) => {
    inputs[path] ??= { bytes: 1, imports: [] };
  };
  for (const [importer, targets] of Object.entries(graph)) {
    ensure(importer);
    for (const target of targets) {
      ensure(target);
      inputs[importer].imports.push({
        path: target,
        kind: target === WRAPPER ? "dynamic-import" : "import-statement",
      });
    }
  }
  inputs[WRAPPER] ??= { bytes: 1, imports: [] };
  ensure(REACT.path);
  inputs[WRAPPER].imports.push({
    path: REACT.path,
    kind: "import-statement",
    original: REACT.original,
  });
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

describe("checkWorkerMetafile and component overrides", () => {
  it("passes a bundle that never reaches the client wrapper because the loader sits in src/gato.components.ts", () => {
    const graph = metafile({
      [ENTRY]: [REGISTRY],
      [REGISTRY]: [CONFIG],
      [CONFIG]: [],
    });

    expect(checkWorkerMetafile(graph)).toStrictEqual([]);
  });

  it("reports a bundle that reaches the client wrapper through src/gato.config.ts", () => {
    const graph = metafile({
      [ENTRY]: [REGISTRY],
      [REGISTRY]: [CONFIG],
      [CONFIG]: [WRAPPER],
    });

    expect(checkWorkerMetafile(graph).length).toBeGreaterThan(0);
  });

  it("does not report src/gato.components.ts when it is absent from the bundle inputs", () => {
    const graph = metafile({
      [ENTRY]: [REGISTRY],
      [REGISTRY]: [CONFIG],
      [CONFIG]: [],
    });

    expect(Object.keys(graph.inputs)).not.toContain("src/gato.components.ts");
    expect(checkWorkerMetafile(graph)).toStrictEqual([]);
  });
});
