import { AsyncLocalStorage } from "node:async_hooks";
import { defaultLocale } from "@/i18n/config";
import { appName } from "@/shared/lib/app/identity";
import { resolveLayoutContext, type MailLayoutContext } from "./layout-context";

const LAYOUT_STORE_KEY = Symbol.for("gatojs.mail-layout");

type GlobalWithLayoutStore = typeof globalThis & { [key: symbol]: unknown };

function defaultLayout(): MailLayoutContext {
  return resolveLayoutContext({
    locale: defaultLocale,
    organizationName: null,
    branding: {},
    appUrl: "",
    projectName: appName(),
  });
}

// WHY: React context is unavailable in the server-component bundle that also loads the mail
// templates, so the layout travels in an async store shared across bundle chunks.
function sharedLayoutStorage(): AsyncLocalStorage<MailLayoutContext> {
  const globalStore = globalThis as GlobalWithLayoutStore;
  const existing = globalStore[LAYOUT_STORE_KEY];
  if (existing instanceof AsyncLocalStorage) {
    return existing as AsyncLocalStorage<MailLayoutContext>;
  }
  const created = new AsyncLocalStorage<MailLayoutContext>();
  globalStore[LAYOUT_STORE_KEY] = created;
  return created;
}

export function currentMailLayout(): MailLayoutContext {
  return sharedLayoutStorage().getStore() ?? defaultLayout();
}

export function runWithMailLayout<T>(
  layout: MailLayoutContext,
  render: () => Promise<T>,
): Promise<T> {
  return sharedLayoutStorage().run(layout, render);
}
