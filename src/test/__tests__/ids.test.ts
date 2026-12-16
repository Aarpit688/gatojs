import { describe, expect, it } from "vitest";
import { fc, test } from "@fast-check/vitest";
import { testId } from "../ids";

const UUID_V8 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("testId", () => {
  it("derives a fixed UUIDv8 from the label", () => {
    expect(testId("org-a")).toBe("87590a0b-b019-8fe3-a98a-a0a463001a0d");
    expect(testId("org-b")).toBe("719a194e-52a8-8262-83d5-f2cd1349ae54");
  });

  test.prop([fc.string()])(
    "any label gives the same lower-case UUIDv8 on every call",
    (label) => {
      const first = testId(label);
      expect(first).toMatch(UUID_V8);
      expect(testId(label)).toBe(first);
    },
  );
});
