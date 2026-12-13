// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  readImpersonationStart,
  withImpersonationStart,
} from "../impersonation-start-scope";

function deferred() {
  let release: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

describe("withImpersonationStart", () => {
  it("returns the value of the wrapped function", async () => {
    await expect(
      withImpersonationStart("TICKET-1", async () => "session-created"),
    ).resolves.toBe("session-created");
  });

  it("readImpersonationStart is undefined outside a scope", () => {
    expect(readImpersonationStart()).toBeUndefined();
  });

  it("readImpersonationStart returns the reason inside the scope, also after an await", async () => {
    const seen = await withImpersonationStart("TICKET-42", async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      return readImpersonationStart();
    });

    expect(seen).toEqual({ reason: "TICKET-42" });
  });

  it("is closed again once the wrapped function resolves", async () => {
    await withImpersonationStart("TICKET-1", async () => undefined);

    expect(readImpersonationStart()).toBeUndefined();
  });

  it("is closed again once the wrapped function rejects, and the error propagates", async () => {
    await expect(
      withImpersonationStart("TICKET-1", async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");

    expect(readImpersonationStart()).toBeUndefined();
  });

  it("two concurrent scopes keep their own reasons", async () => {
    const gateA = deferred();
    const gateB = deferred();

    const a = withImpersonationStart("A", async () => {
      await gateA.promise;
      return readImpersonationStart()?.reason;
    });
    const b = withImpersonationStart("B", async () => {
      await gateB.promise;
      return readImpersonationStart()?.reason;
    });
    gateB.release();
    gateA.release();

    expect(await a).toBe("A");
    expect(await b).toBe("B");
  });

  it("a scope does not leak into a parallel chain started outside it", async () => {
    const gate = deferred();

    const scoped = withImpersonationStart("A", async () => {
      await gate.promise;
      return readImpersonationStart()?.reason;
    });
    const outside = await Promise.resolve().then(() =>
      readImpersonationStart(),
    );
    gate.release();

    expect(outside).toBeUndefined();
    expect(await scoped).toBe("A");
  });

  it("a nested scope shows its own reason and restores the outer one after it ends", async () => {
    const seen = await withImpersonationStart("outer", async () => {
      const inner = await withImpersonationStart(
        "inner",
        async () => readImpersonationStart()?.reason,
      );
      return { inner, after: readImpersonationStart()?.reason };
    });

    expect(seen).toEqual({ inner: "inner", after: "outer" });
  });
});
