import { existsSync } from "node:fs";
import path from "node:path";
import { expect, test, type ConsoleMessage, type Page } from "@playwright/test";
import { E2E_ADMIN } from "./env";
import { signIn, t } from "./helpers";

const legalInstalled = existsSync(
  path.resolve(process.cwd(), "src/features/legal"),
);

const SIGNED_IN_PAGES = [
  "/dashboard",
  "/users",
  "/account",
  ...(legalInstalled ? ["/terms"] : []),
];

function collectCspViolations(page: Page): string[] {
  const violations: string[] = [];
  page.on("console", (message: ConsoleMessage) => {
    if (message.text().includes("Content Security Policy")) {
      violations.push(`${message.type()}: ${message.text()}`);
    }
  });
  return violations;
}

async function signOut(page: Page): Promise<void> {
  await page
    .locator('aside [data-slot="popover-trigger"]')
    .filter({ has: page.getByText("Admin", { exact: true }) })
    .click();
  await page.getByRole("button", { name: t("sidebar.logout") }).click();
  await page.waitForURL("**/sign-in");
}

test.describe.configure({ mode: "serial" });

test.describe("content security policy on pages", () => {
  test("the sign-in page carries an enforced policy with a nonce and strict-dynamic", async ({
    page,
  }) => {
    const response = await page.goto("/sign-in");
    const policy = response?.headers()["content-security-policy"] ?? "";

    expect(policy).toContain("'strict-dynamic'");
    expect(policy).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/]{22}=='/);
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain("'unsafe-eval'");
  });

  test("every page load gets a fresh nonce", async ({ page }) => {
    const first = await page.request.get("/sign-in");
    const second = await page.request.get("/sign-in");
    const nonceOf = (policy: string | undefined) =>
      /'nonce-([^']+)'/.exec(policy ?? "")?.[1];

    const firstNonce = nonceOf(first.headers()["content-security-policy"]);
    const secondNonce = nonceOf(second.headers()["content-security-policy"]);

    expect(firstNonce).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(secondNonce).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(secondNonce).not.toBe(firstNonce);
  });

  test("signing in, opening the main pages and signing out log no policy violation", async ({
    page,
  }) => {
    const violations = collectCspViolations(page);

    await signIn(page, E2E_ADMIN.email, E2E_ADMIN.password);

    for (const pagePath of SIGNED_IN_PAGES) {
      const response = await page.goto(pagePath);
      await page.waitForLoadState("networkidle");

      expect(response?.status(), pagePath).toBe(200);
      expect(
        response?.headers()["content-security-policy"],
        pagePath,
      ).toContain("'strict-dynamic'");
    }

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
    await signOut(page);

    await page.goto("/dashboard");
    await page.waitForURL("**/sign-in");

    expect(violations).toEqual([]);
  });
});
