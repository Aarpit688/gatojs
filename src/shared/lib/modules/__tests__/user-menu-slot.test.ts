import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { extensionPoints } from "@/extension-points.generated";
import { slotConfigProblems, SlotError, slotRegistry } from "../slots";

const repoRoot = path.resolve(import.meta.dirname, "../../../../..");

const UserMenuItem = () => null;

describe("app.user-menu slot", () => {
  it("is listed in EXTENSION_POINTS.md as an experimental app slot between the email and Sign out", () => {
    const catalog = fs.readFileSync(
      path.join(repoRoot, "EXTENSION_POINTS.md"),
      "utf8",
    );
    expect(catalog).toContain(
      "| `app.user-menu` | app | experimental | Client items in the user menu of the app sidebar, between the email and Sign out |",
    );
  });

  it("is in the generated extension point catalog", () => {
    expect(
      extensionPoints.slots.filter((slot) => slot.key === "app.user-menu"),
    ).toEqual([
      {
        key: "app.user-menu",
        module: "app",
        stability: "experimental",
        description:
          "Client items in the user menu of the app sidebar, between the email and Sign out",
      },
    ]);
  });

  it("accepts a client contribution from a project module", () => {
    expect(
      slotRegistry(
        {
          slots: [],
          clientSlots: [
            {
              module: "billing",
              value: {
                clientSlots: [
                  {
                    slot: "app.user-menu",
                    id: "billing.user-menu-link",
                    priority: 5,
                    component: () => Promise.resolve({ default: UserMenuItem }),
                  },
                ],
              },
            },
          ],
        },
        {},
      ).map(({ slot, id, kind }) => ({ slot, id, kind })),
    ).toEqual([
      { slot: "app.user-menu", id: "billing.user-menu-link", kind: "client" },
    ]);
  });

  it("rejects a server contribution to the client slot", () => {
    expect(() =>
      slotRegistry(
        {
          slots: [
            {
              module: "billing",
              value: {
                slots: [
                  {
                    slot: "app.user-menu",
                    id: "billing.user-menu-link",
                    priority: 5,
                    component: () => Promise.resolve({ default: UserMenuItem }),
                  },
                ],
              },
            },
          ],
          clientSlots: [],
        },
        {},
      ),
    ).toThrow(
      new SlotError(
        "billing.user-menu-link is in slots.ts but app.user-menu is a client slot; move it to client-slots.ts",
      ),
    );
  });

  it("is configured under the reserved key app, not under a module key", () => {
    const input = {
      slots: [],
      clientSlots: [
        {
          module: "billing",
          value: {
            clientSlots: [
              {
                slot: "app.user-menu",
                id: "billing.user-menu-link",
                priority: 5,
                component: () => Promise.resolve({ default: UserMenuItem }),
              },
            ],
          },
        },
      ],
    };
    expect(
      slotConfigProblems(input, {
        modules: {
          app: {
            slots: { "app.user-menu": { "billing.user-menu-link": null } },
          },
        },
      }),
    ).toEqual([]);
    expect(
      slotConfigProblems(input, {
        modules: {
          billing: {
            slots: { "app.user-menu": { "billing.user-menu-link": null } },
          },
        },
      }),
    ).toEqual([
      "modules.billing.slots.app.user-menu: unknown slot: app.user-menu",
    ]);
  });
});
