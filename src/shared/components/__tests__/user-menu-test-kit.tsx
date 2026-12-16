import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { Link } from "@/i18n/routing";
import { TestIntlProvider } from "@/test/intl";
import coreEn from "@/app/messages/en.json";
import corePl from "@/app/messages/pl.json";
import accountEn from "@/features/account/i18n/en.json";
import accountPl from "@/features/account/i18n/pl.json";
import dashboardEn from "@/features/dashboard/i18n/en.json";
import dashboardPl from "@/features/dashboard/i18n/pl.json";
import organizationsEn from "@/features/organizations/i18n/en.json";
import organizationsPl from "@/features/organizations/i18n/pl.json";
import usersEn from "@/features/users/i18n/en.json";
import usersPl from "@/features/users/i18n/pl.json";
import type { AccessContext } from "@/shared/lib/auth/permissions";
import type { ModuleDef } from "@/shared/lib/modules/define-module";
import type {
  RegisteredContribution,
  SlotComponentProps,
} from "@/shared/lib/modules/slots";

export const CORE_KEYS = [
  "account",
  "auth",
  "dashboard",
  "organizations",
  "users",
];

export const BILLING_MODULE: ModuleDef = {
  key: "billing",
  nav: [],
  routePrefixes: ["/billing"],
};

function BillingLink(props: SlotComponentProps): ReactNode {
  const closeMenu = props.closeMenu as () => void;
  return (
    <Link href="/billing" onClick={closeMenu}>
      Billing
    </Link>
  );
}

function OwnerToolsLink(): ReactNode {
  return <Link href="/owner-tools">Owner tools</Link>;
}

export const BILLING_CONTRIBUTIONS: RegisteredContribution[] = [
  {
    slot: "app.user-menu",
    id: "billing.user-menu-link",
    priority: 5,
    roles: undefined,
    component: () => Promise.resolve({ default: BillingLink }),
    module: "billing",
    kind: "client",
  },
  {
    slot: "app.user-menu",
    id: "billing.owner-tools-link",
    priority: 6,
    roles: ["owner"],
    component: () => Promise.resolve({ default: OwnerToolsLink }),
    module: "billing",
    kind: "client",
  },
];

export function coreModulesWithBilling(
  modules: readonly ModuleDef[],
): ModuleDef[] {
  return [
    ...modules.filter((moduleDef) => CORE_KEYS.includes(moduleDef.key)),
    BILLING_MODULE,
  ];
}

export function userMenuSlotsWithBilling(
  contributions: readonly RegisteredContribution[],
): RegisteredContribution[] {
  return [
    ...BILLING_CONTRIBUTIONS,
    ...contributions.filter(
      (contribution) =>
        contribution.slot === "app.user-menu" &&
        CORE_KEYS.includes(contribution.module),
    ),
  ];
}

const MESSAGES = {
  en: {
    ...coreEn,
    account: accountEn,
    dashboard: dashboardEn,
    organizations: organizationsEn,
    users: usersEn,
  },
  pl: {
    ...corePl,
    account: accountPl,
    dashboard: dashboardPl,
    organizations: organizationsPl,
    users: usersPl,
  },
};

export const MEMBER: AccessContext = {
  userRole: "user",
  orgRole: "member",
  multiOrg: false,
};

export const OWNER: AccessContext = { ...MEMBER, orgRole: "owner" };

export async function openUserMenu(
  locale: "en" | "pl" = "en",
  accessContext: AccessContext = MEMBER,
) {
  const { AppSidebar, SidebarProvider } = await import("../app-sidebar");
  const user = userEvent.setup();
  render(
    <TestIntlProvider locale={locale} messages={MESSAGES[locale]}>
      <SidebarProvider>
        <AppSidebar
          accessContext={accessContext}
          userName="Jan Kowalski"
          userEmail="jan@example.com"
        />
      </SidebarProvider>
    </TestIntlProvider>,
  );
  await user.click(screen.getByRole("button", { name: /Jan Kowalski/ }));
  const signOutName = locale === "en" ? "Sign out" : "Wyloguj";
  const signOut = await screen.findByRole("button", { name: signOutName });
  const menu = menuOf(signOut);
  return { user, menu, signOut };
}

export async function openUserMenuInMobileDrawer() {
  const { AppSidebar, MobileHeader, SidebarProvider } =
    await import("../app-sidebar");
  const user = userEvent.setup();
  const view = render(
    <TestIntlProvider locale="en" messages={MESSAGES.en}>
      <SidebarProvider>
        <MobileHeader />
        <AppSidebar
          accessContext={MEMBER}
          userName="Jan Kowalski"
          userEmail="jan@example.com"
        />
      </SidebarProvider>
    </TestIntlProvider>,
  );
  await user.click(screen.getByRole("button", { name: "Open menu" }));
  const drawer = mobileDrawerOf(view.container);
  if (drawer === null) {
    throw new Error("mobile drawer not found");
  }
  const trigger = within(drawer).getByRole("button", { name: /Jan Kowalski/ });
  await user.click(trigger);
  const popupId = trigger.getAttribute("aria-controls");
  const popup = popupId === null ? null : document.getElementById(popupId);
  if (popup === null) {
    throw new Error("user menu of the mobile drawer not found");
  }
  await within(popup).findByRole("button", { name: "Sign out" });
  return { user, container: view.container, menu: popup };
}

export function mobileDrawerOf(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>("div.fixed.inset-0");
}

export function menuOf(signOut: HTMLElement): HTMLElement {
  const email = screen.getByText("jan@example.com");
  let node: HTMLElement | null = signOut.parentElement;
  while (node !== null && !node.contains(email)) {
    node = node.parentElement;
  }
  if (node === null) {
    throw new Error("user menu not found");
  }
  return node;
}

export function menuEntries(menu: HTMLElement): string[] {
  return Array.from(menu.querySelectorAll("a, button")).map(
    (element) => element.textContent ?? "",
  );
}
