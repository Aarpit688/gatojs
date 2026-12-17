import { test } from "@fast-check/vitest";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { featureNameFromGlob } from "../feature-glob.js";

describe("featureNameFromGlob", () => {
  it.each([
    ["src/features/crm/**", "crm"],
    ["src/features/a/b/**", "a"],
    ["src/features/crm-2/module.ts", "crm-2"],
  ])("%s names the feature %s", (glob, expected) => {
    expect(featureNameFromGlob(glob)).toBe(expected);
  });

  it.each([
    "x/src/features/crm/**",
    "src/features/*/**",
    "src/features/./**",
    "src/features/../**",
    "src/features//**",
    "src/features/crm",
    "src/lib/**",
  ])("%s names no feature", (glob) => {
    expect(featureNameFromGlob(glob)).toBeUndefined();
  });

  test.prop([
    fc.stringMatching(/^[a-z][a-z0-9-]*$/),
    fc.constantFrom("**", "module.ts", "i18n/en.json"),
  ])("a feature folder name round-trips through its glob", (name, rest) => {
    expect(featureNameFromGlob(`src/features/${name}/${rest}`)).toBe(name);
  });
});
