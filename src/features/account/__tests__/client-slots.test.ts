import { describe, expect, it, vi } from "vitest";
import {
  clientSlotRegistry,
  slotConfigProblems,
  slotRegistry,
  type SlotContribution,
} from "@/shared/lib/modules/slots";

vi.mock("@/gato.config", () => ({ default: {} }));

import * as accountClientSlots from "../client-slots";

const BillingLink = () => null;

const billingContribution: SlotContribution = {
  slot: "app.user-menu",
  id: "billing.user-menu-link",
  priority: 5,
  component: () => Promise.resolve({ default: BillingLink }),
};

const ACCOUNT = { module: "account", value: accountClientSlots };
const BILLING = {
  module: "billing",
  value: { clientSlots: [billingContribution] },
};

describe("account contribution to the user menu", () => {
  it("contributes account.user-menu-link to app.user-menu with priority 10 and no role limit", () => {
    expect(
      accountClientSlots.clientSlots.map(({ slot, id, priority, roles }) => ({
        slot,
        id,
        priority,
        roles,
      })),
    ).toEqual([
      {
        slot: "app.user-menu",
        id: "account.user-menu-link",
        priority: 10,
        roles: undefined,
      },
    ]);
  });

  it("loads AccountMenuLink as the default export of its component", async () => {
    const { default: AccountMenuLink } =
      await import("../components/account-menu-link");
    const loaded = await accountClientSlots.clientSlots[0].component();
    expect(loaded.default).toBe(AccountMenuLink);
  });

  it("is accepted by the slot registry as a client contribution", () => {
    expect(
      slotRegistry({ slots: [], clientSlots: [ACCOUNT] }, {}).map(
        ({ slot, id, module, kind }) => ({ slot, id, module, kind }),
      ),
    ).toEqual([
      {
        slot: "app.user-menu",
        id: "account.user-menu-link",
        module: "account",
        kind: "client",
      },
    ]);
  });

  it("orders a project contribution with priority 5 before the account link", () => {
    expect(
      clientSlotRegistry([ACCOUNT, BILLING], {}).map(({ id }) => id),
    ).toEqual(["billing.user-menu-link", "account.user-menu-link"]);
  });

  it("orders a project contribution with priority 20 after the account link", () => {
    const late = { ...billingContribution, priority: 20 };
    expect(
      clientSlotRegistry(
        [{ module: "billing", value: { clientSlots: [late] } }, ACCOUNT],
        {},
      ).map(({ id }) => id),
    ).toEqual(["account.user-menu-link", "billing.user-menu-link"]);
  });

  it("drops the account link when the account module is disabled", () => {
    expect(
      clientSlotRegistry([ACCOUNT, BILLING], {
        modules: { account: { enabled: false } },
      }).map(({ id }) => id),
    ).toEqual(["billing.user-menu-link"]);
  });

  it("drops the account link when the config removes it under modules.app.slots", () => {
    expect(
      clientSlotRegistry([ACCOUNT, BILLING], {
        modules: {
          app: {
            slots: { "app.user-menu": { "account.user-menu-link": null } },
          },
        },
      }).map(({ id }) => id),
    ).toEqual(["billing.user-menu-link"]);
  });

  it("moves the account link first when the config gives it priority 1", () => {
    expect(
      clientSlotRegistry([ACCOUNT, BILLING], {
        modules: {
          app: {
            slots: {
              "app.user-menu": { "account.user-menu-link": { priority: 1 } },
            },
          },
        },
      }).map(({ id }) => id),
    ).toEqual(["account.user-menu-link", "billing.user-menu-link"]);
  });

  it("reports no problem for removing the account link under modules.app.slots", () => {
    expect(
      slotConfigProblems(
        { slots: [], clientSlots: [ACCOUNT] },
        {
          modules: {
            app: {
              slots: { "app.user-menu": { "account.user-menu-link": null } },
            },
          },
        },
      ),
    ).toEqual([]);
  });

  it("is in the generated client slot registry", async () => {
    const { clientModuleSlots } = await import("@/modules.client.generated");
    expect(
      clientModuleSlots
        .filter((contribution) => contribution.slot === "app.user-menu")
        .filter((contribution) => contribution.module === "account")
        .map(({ id, priority, kind }) => ({ id, priority, kind })),
    ).toEqual([{ id: "account.user-menu-link", priority: 10, kind: "client" }]);
  });
});
