import { describe, expect, it } from "vitest";
import { defineProxyHooks, type ProxyHooks } from "../proxy-hooks";
import projectProxyHooks from "@/gato.proxy";

describe("defineProxyHooks", () => {
  it("returns the hooks it was given", () => {
    const hooks: ProxyHooks = {
      before: () => undefined,
      after: () => undefined,
    };

    expect(defineProxyHooks(hooks)).toBe(hooks);
  });

  it("accepts an empty hook set", () => {
    expect(defineProxyHooks({})).toEqual({});
  });
});

describe("src/gato.proxy.ts seed", () => {
  it("exports an empty hook set, so the proxy behaves as GatoJS ships it", () => {
    expect(projectProxyHooks).toEqual({});
  });
});
