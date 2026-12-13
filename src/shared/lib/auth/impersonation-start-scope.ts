import { AsyncLocalStorage } from "node:async_hooks";

interface ImpersonationStartRecord {
  reason: string;
}

const IMPERSONATION_START_STORE_KEY = Symbol.for(
  "gatojs.auth.impersonation-start",
);

type GlobalWithImpersonationStartStore = typeof globalThis & {
  [key: symbol]: unknown;
};

// WHY: the production server bundles this module into several chunks (users command and auth hook),
// so every copy must share one store or the hook would not see the scope opened by the command.
function sharedImpersonationStartStorage(): AsyncLocalStorage<ImpersonationStartRecord> {
  const globalStore = globalThis as GlobalWithImpersonationStartStore;
  const existing = globalStore[IMPERSONATION_START_STORE_KEY];
  if (existing instanceof AsyncLocalStorage) {
    return existing as AsyncLocalStorage<ImpersonationStartRecord>;
  }
  const created = new AsyncLocalStorage<ImpersonationStartRecord>();
  globalStore[IMPERSONATION_START_STORE_KEY] = created;
  return created;
}

const impersonationStartStorage = sharedImpersonationStartStorage();

export function withImpersonationStart<T>(
  reason: string,
  run: () => Promise<T>,
): Promise<T> {
  return impersonationStartStorage.run({ reason }, run);
}

export function readImpersonationStart(): { reason: string } | undefined {
  return impersonationStartStorage.getStore();
}
