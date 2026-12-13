// @vitest-environment node
import { AsyncLocalStorage } from "node:async_hooks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const IMPERSONATION_START_STORE_KEY = Symbol.for(
  "gatojs.auth.impersonation-start",
);

async function loadModuleCopy() {
  vi.resetModules();
  const scope = await import("../impersonation-start-scope");
  return {
    withImpersonationStart: scope.withImpersonationStart,
    readImpersonationStart: scope.readImpersonationStart,
  };
}

type ModuleCopy = Awaited<ReturnType<typeof loadModuleCopy>>;

function clearSharedStore() {
  Reflect.deleteProperty(globalThis, IMPERSONATION_START_STORE_KEY);
}

let copyA: ModuleCopy;
let copyB: ModuleCopy;

beforeEach(async () => {
  clearSharedStore();
  copyA = await loadModuleCopy();
  copyB = await loadModuleCopy();
});

afterEach(() => {
  clearSharedStore();
  vi.resetModules();
});

describe("withImpersonationStart with several module copies in one process", () => {
  it("the copies are separate module instances", () => {
    expect(copyA.withImpersonationStart).not.toBe(copyB.withImpersonationStart);
    expect(copyA.readImpersonationStart).not.toBe(copyB.readImpersonationStart);
  });

  it("registers the store under the gatojs.auth.impersonation-start global key", async () => {
    await copyA.withImpersonationStart("A", async () => undefined);

    expect(
      Reflect.get(globalThis, IMPERSONATION_START_STORE_KEY),
    ).toBeInstanceOf(AsyncLocalStorage);
  });

  it("copy B reads the reason of a scope opened by copy A, also after an await", async () => {
    const seen = await copyA.withImpersonationStart("TICKET-7", async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      return copyB.readImpersonationStart();
    });

    expect(seen).toEqual({ reason: "TICKET-7" });
  });

  it("copy A reads the reason of a scope opened by copy B", async () => {
    const seen = await copyB.withImpersonationStart("TICKET-8", async () =>
      copyA.readImpersonationStart(),
    );

    expect(seen).toEqual({ reason: "TICKET-8" });
  });

  it("after copy A's scope resolves, copy B reads undefined", async () => {
    await copyA.withImpersonationStart("A", async () => "done");

    expect(copyB.readImpersonationStart()).toBeUndefined();
  });

  it("after copy A's scope rejects, copy B reads undefined", async () => {
    await expect(
      copyA.withImpersonationStart("A", async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");

    expect(copyB.readImpersonationStart()).toBeUndefined();
  });

  it("a copy uses the store already registered under the global key", async () => {
    clearSharedStore();
    const injected = new AsyncLocalStorage<{ reason: string }>();
    Reflect.set(globalThis, IMPERSONATION_START_STORE_KEY, injected);
    const copy = await loadModuleCopy();

    const inside = injected.run({ reason: "injected" }, () =>
      copy.readImpersonationStart(),
    );

    expect(inside).toEqual({ reason: "injected" });
    expect(copy.readImpersonationStart()).toBeUndefined();
    expect(Reflect.get(globalThis, IMPERSONATION_START_STORE_KEY)).toBe(
      injected,
    );
    const nested = await copy.withImpersonationStart("opened", async () =>
      injected.getStore(),
    );
    expect(nested).toMatchObject({ reason: "opened" });
  });
});
