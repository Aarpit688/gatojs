import { defineContribution } from "@/shared/lib/modules/slots";

export const clientSlots = [
  defineContribution("app.user-menu", {
    id: "account.user-menu-link",
    priority: 10,
    component: () => import("./components/account-menu-link"),
  }),
];
