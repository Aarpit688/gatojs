import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { fillMessages } from "../messages.js";

type Tree = { [key: string]: string | Tree };

const KEYS = ["a", "b", "c", "d"] as const;

const treeArbitrary: fc.Arbitrary<Tree> = fc.letrec<{ tree: Tree }>((tie) => ({
  tree: fc.dictionary(
    fc.constantFrom(...KEYS),
    fc.oneof(
      { depthSize: "small", withCrossShrink: true },
      fc.string(),
      tie("tree"),
    ),
    { maxKeys: 4 },
  ),
})).tree;

function leaves(tree: Tree, prefix: string[] = []): [string[], string][] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string"
      ? [[[...prefix, key], value] as [string[], string]]
      : leaves(value, [...prefix, key]),
  );
}

function at(tree: unknown, path: string[]): unknown {
  return path.reduce<unknown>(
    (node, key) =>
      typeof node === "object" && node !== null && Object.hasOwn(node, key)
        ? (node as Record<string, unknown>)[key]
        : undefined,
    tree,
  );
}

function presentOrUnderLeaf(tree: unknown, path: string[]): boolean {
  return (
    at(tree, path) !== undefined ||
    path.some(
      (_, index) => typeof at(tree, path.slice(0, index + 1)) === "string",
    )
  );
}

describe("fillMessages", () => {
  it("adds a key missing in the target and keeps the nested translated value", () => {
    expect(
      fillMessages({ a: "A", b: { c: "C" } }, { b: { c: "Cde" } }),
    ).toEqual({ messages: { a: "A", b: { c: "Cde" } }, filled: ["a"] });
  });

  it("keeps an existing target value and a target-only key, filling nothing", () => {
    expect(fillMessages({ a: "A" }, { a: "Ade", z: "Z" })).toEqual({
      messages: { a: "Ade", z: "Z" },
      filled: [],
    });
  });

  it("leaves a shape conflict as the target has it", () => {
    expect(fillMessages({ a: { b: "B" } }, { a: "flat" })).toEqual({
      messages: { a: "flat" },
      filled: [],
    });
  });

  it("orders keys as in the source and puts target-only keys at the end", () => {
    const { messages } = fillMessages(
      { a: "A", b: "B", c: "C" },
      { z: "Z", c: "Cde", a: "Ade" },
    );
    expect(Object.keys(messages)).toEqual(["a", "b", "c", "z"]);
  });

  it("fills every source key into an empty target", () => {
    expect(fillMessages({ a: "A", b: "B" }, {})).toEqual({
      messages: { a: "A", b: "B" },
      filled: ["a", "b"],
    });
  });

  it("returns the target unchanged when the source has no keys", () => {
    expect(fillMessages({}, { a: "Ade" })).toEqual({
      messages: { a: "Ade" },
      filled: [],
    });
  });

  it("does not change the target object it was given", () => {
    const target = { b: { c: "Cde" } };
    fillMessages({ a: "A", b: { c: "C", d: "D" } }, target);
    expect(target).toEqual({ b: { c: "Cde" } });
  });

  it("fills a nested key missing inside an existing namespace and reports its dotted path", () => {
    expect(
      fillMessages({ b: { c: "C", d: "D" } }, { b: { c: "Cde" } }),
    ).toEqual({ messages: { b: { c: "Cde", d: "D" } }, filled: ["b.d"] });
  });

  it("reports every leaf of a missing namespace by its dotted path", () => {
    expect(fillMessages({ b: { c: "C", d: "D" } }, {})).toEqual({
      messages: { b: { c: "C", d: "D" } },
      filled: ["b.c", "b.d"],
    });
  });

  it("copies a null source leaf as a missing key", () => {
    expect(fillMessages({ a: null, b: "B" }, { b: "Bde" })).toEqual({
      messages: { a: null, b: "Bde" },
      filled: ["a"],
    });
  });

  it("keeps a null target value over a source namespace", () => {
    expect(fillMessages({ a: { b: "B" } }, { a: null })).toEqual({
      messages: { a: null },
      filled: [],
    });
  });

  test.prop([treeArbitrary, treeArbitrary])(
    "every source leaf path is present or under a leaf in the result, and every target leaf keeps its value",
    (source, target) => {
      const { messages } = fillMessages(source, target);
      for (const [path] of leaves(source)) {
        expect(presentOrUnderLeaf(messages, path)).toBe(true);
      }
      for (const [path, value] of leaves(target)) {
        expect(at(messages, path)).toBe(value);
      }
    },
  );
});
