import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { Client } from "pg";
import { E2E_ADMIN, E2E_DATABASE_URL } from "./env";
import {
  clearMailbox,
  extractLink,
  getLastMail,
  setNewPassword,
  signInThroughApi,
  signUp,
} from "./helpers";

const auditLogsInstalled = existsSync(
  path.resolve(process.cwd(), "src/features/audit-logs"),
);

const IVY = {
  name: "Ivy Impersonated",
  email: "ivy-imp@example.com",
  password: "IvyPassword123!",
};
const MIA = {
  name: "Mia Multi",
  email: "mia-imp@example.com",
  password: "MiaPassword123!",
};

const REASON = "TICKET-42";

const EN = {
  inviteUser: "Invite user",
  inviteSubmit: "Send invitation",
  invited:
    "Invitation sent. The user received an email with a link to set a password.",
  orgSwitcher: "Organization",
  changePassword: "Change password",
  blockedHint: "Not available while you act as another user",
  timezoneSave: "Save",
  timezoneSaved: "Timezone saved",
  timezoneAudit: "Organization timezone changed",
  attribution: "as Ivy Impersonated, by Admin",
};

test.describe.configure({ mode: "serial" });

function isProject(name: string): boolean {
  return test.info().project.name === name;
}

async function withDb<T>(run: (db: Client) => Promise<T>): Promise<T> {
  const db = new Client({ connectionString: E2E_DATABASE_URL });
  await db.connect();
  try {
    return await run(db);
  } finally {
    await db.end();
  }
}

async function setAdminRole(role: "admin" | "superadmin"): Promise<void> {
  await withDb((db) =>
    db.query(`update users set role = $1 where email = $2`, [
      role,
      E2E_ADMIN.email,
    ]),
  );
}

async function deleteUserAndOwnedOrganizations(email: string): Promise<void> {
  await withDb(async (db) => {
    await db.query(
      `delete from organizations where id in (
         select m.organization_id from members m join users u on u.id = m.user_id
         where u.email = $1 and m.role = 'owner')`,
      [email],
    );
    await db.query(`delete from users where email = $1`, [email]);
  });
}

async function superadminOpens(page: Page, baseURL: string, url: string) {
  await signInThroughApi(page, baseURL, E2E_ADMIN.email, E2E_ADMIN.password);
  await page.goto(url);
}

async function startImpersonation(page: Page, email: string) {
  const row = page.getByRole("row").filter({ hasText: email });
  await row.getByRole("button", { name: "Sign in as" }).click();
  const dialog = page.getByRole("dialog");
  const submit = dialog.getByRole("button", { name: "Sign in", exact: true });
  await expect(submit).toBeDisabled();
  await dialog.locator("#impersonate-reason").fill(REASON);
  await expect(submit).toBeEnabled();
  await submit.click();
  const confirm = page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Confirm" });
  if (await confirm.isVisible({ timeout: 1_000 }).catch(() => false)) {
    await confirm.click();
  }
}

test.describe("impersonation v2: MULTI_ORG=false", () => {
  test.beforeEach(() => {
    test.skip(!isProject("core-auth"), "core-auth project only");
    test.setTimeout(120_000);
  });

  test.beforeAll(async () => {
    if (isProject("core-auth")) {
      await setAdminRole("superadmin");
    }
  });

  test.afterAll(async () => {
    if (isProject("core-auth")) {
      await setAdminRole("admin");
      await deleteUserAndOwnedOrganizations(IVY.email);
    }
  });

  test("setup: the superadmin invites Ivy and she sets a password", async ({
    page,
    baseURL,
  }) => {
    await clearMailbox();
    await superadminOpens(page, baseURL!, "/en/users");
    await page.getByRole("button", { name: EN.inviteUser }).click();
    const dialog = page.getByRole("dialog");
    await dialog.locator("#invite-user-name").fill(IVY.name);
    await dialog.locator("#invite-user-email").fill(IVY.email);
    await dialog.getByRole("button", { name: EN.inviteSubmit }).click();
    await expect(page.getByText(EN.invited)).toBeVisible();

    const mail = await getLastMail(IVY.email);
    const link = extractLink(mail, "/api/auth/reset-password/");
    await page.context().clearCookies();
    await page.goto(link);
    await setNewPassword(page, page.url(), IVY.password);
    await clearMailbox();
  });

  test("1: the Sign in as dialog needs a reason, then the banner shows the reason and at most 30 minutes left", async ({
    page,
    baseURL,
  }) => {
    await superadminOpens(page, baseURL!, "/en/users");
    await startImpersonation(page, IVY.email);

    const banner = page.getByRole("status").filter({ hasText: "Reason" });
    await expect(banner).toContainText(`Signed in as ${IVY.name}`);
    await expect(banner).toContainText(`Reason: ${REASON}`);
    const remaining = banner.locator("span", { hasText: /^\d+ min left$/ });
    const text = (await remaining.textContent()) ?? "";
    const minutes = Number(/^(\d+) min left$/.exec(text)?.[1]);
    expect(minutes).toBeGreaterThan(0);
    expect(minutes).toBeLessThanOrEqual(30);
  });

  test("2: Ivy gets the notice mail without the reason and without the superadmin email", async () => {
    const mail = await getLastMail(IVY.email);
    expect(mail.Subject).toBe("Ktoś z zespołu wsparcia otworzył Twoje konto");
    expect(mail.HTML + mail.Text).not.toContain(REASON);
    expect(mail.HTML + mail.Text).not.toContain(E2E_ADMIN.email);
  });

  test("3: while impersonating, the change-password endpoint answers 403 IMPERSONATION_BLOCKED", async ({
    page,
    baseURL,
  }) => {
    await superadminOpens(page, baseURL!, "/en/users");
    await startImpersonation(page, IVY.email);
    await expect(page.getByRole("status")).toContainText(REASON);

    await page.goto("/en/account");
    await expect(
      page.getByRole("button", { name: EN.changePassword }),
    ).toBeDisabled();
    await expect(page.getByText(EN.blockedHint)).toBeVisible();

    const result = await page.evaluate(async () => {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          currentPassword: "x",
          newPassword: "NewPassword123!",
        }),
      });
      return { status: response.status, body: await response.json() };
    });
    expect(result.status).toBe(403);
    expect(result.body.code).toBe("IMPERSONATION_BLOCKED");
  });

  test("4: stopping returns to the superadmin and the audit log shows start with the reason and end", async ({
    page,
    baseURL,
  }) => {
    await withDb((db) =>
      db.query(
        `update members set role = 'admin' where user_id = (select id from users where email = $1)`,
        [IVY.email],
      ),
    );
    await superadminOpens(page, baseURL!, "/en/users");
    await startImpersonation(page, IVY.email);
    await expect(page.getByRole("status")).toContainText(REASON);
    await page.goto("/en/organization");
    await page.getByRole("combobox").first().click();
    await page.getByRole("option", { name: /Asia\/Tokyo$/ }).click();
    await page.getByRole("button", { name: EN.timezoneSave }).click();
    await expect(page.getByText(EN.timezoneSaved)).toBeVisible();
    await page.getByRole("button", { name: "Back to my account" }).click();
    await expect(page.getByRole("status")).toHaveCount(0);
    await page.goto("/en/users");
    await expect(
      page.getByRole("row").filter({ hasText: IVY.email }),
    ).toBeVisible();

    test.skip(!auditLogsInstalled, "the audit-logs module is not installed");
    await page.goto("/en/audit-log");
    const rows = page.getByRole("table").getByRole("row");
    const started = rows.filter({ hasText: "Impersonation started" }).first();
    await started.click();
    await expect(page.locator("pre").filter({ hasText: REASON })).toBeVisible();
    const ended = rows.filter({ hasText: "Impersonation ended" }).first();
    await expect(ended).toBeVisible();
    await ended.click();
    await expect(
      page.locator("pre").filter({ hasText: /"durationSeconds":\s*\d+/ }),
    ).toBeVisible();
    await expect(
      rows
        .filter({ hasText: EN.timezoneAudit })
        .filter({ hasText: EN.attribution }),
    ).toHaveCount(1);
  });

  test("5: the direct impersonate endpoint answers 403 with the panel-only message", async ({
    page,
    baseURL,
  }) => {
    await superadminOpens(page, baseURL!, "/en/users");
    const userId = await withDb(async (db) => {
      const result = await db.query<{ id: string }>(
        `select id from users where email = $1`,
        [IVY.email],
      );
      return result.rows[0].id;
    });
    const result = await page.evaluate(async (id) => {
      const response = await fetch("/api/auth/admin/impersonate-user", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: id }),
      });
      return { status: response.status, body: await response.json() };
    }, userId);
    expect(result.status).toBe(403);
    expect(result.body).toMatchObject({
      code: "ADMIN_PANEL_ONLY",
      message: "This action is only available in the users panel",
    });
  });

  test("6: an expired impersonation session lands on sign-in", async ({
    page,
    baseURL,
  }) => {
    await superadminOpens(page, baseURL!, "/en/users");
    await startImpersonation(page, IVY.email);
    await expect(page.getByRole("status")).toContainText(REASON);

    await withDb((db) =>
      db.query(
        `update sessions set expires_at = now() - interval '1 minute' where impersonated_by is not null`,
      ),
    );
    await page.goto("/en/dashboard");
    await expect(page).toHaveURL(/\/sign-in/);
  });
});

test.describe("impersonation v2: MULTI_ORG=true", () => {
  test.beforeEach(() => {
    test.skip(!isProject("multi-org"), "multi-org project only");
    test.setTimeout(120_000);
  });

  test.beforeAll(async () => {
    if (isProject("multi-org")) {
      await setAdminRole("superadmin");
    }
  });

  test.afterAll(async () => {
    if (isProject("multi-org")) {
      await setAdminRole("admin");
      await deleteUserAndOwnedOrganizations(MIA.email);
    }
  });

  test("7: the organization switcher while impersonating lists only the target's memberships", async ({
    page,
    baseURL,
  }) => {
    await signUp(page, MIA);
    await page.context().clearCookies();

    const names = await withDb(async (db) => {
      const miaId = await db.query<{ id: string }>(
        `select id from users where email = $1`,
        [MIA.email],
      );
      const secondOrganizationId = randomUUID();
      await db.query(
        `insert into organizations (id, name, slug, created_at) values ($1, 'Mia Second Org', 'mia-second-org', now())`,
        [secondOrganizationId],
      );
      await db.query(
        `insert into members (id, organization_id, user_id, role, created_at) values ($1, $2, $3, 'owner', now())`,
        [randomUUID(), secondOrganizationId, miaId.rows[0].id],
      );
      const own = await db.query<{ name: string }>(
        `select o.name from organizations o join members m on m.organization_id = o.id join users u on u.id = m.user_id where u.email = $1`,
        [MIA.email],
      );
      const others = await db.query<{ name: string }>(
        `select o.name from organizations o where o.id not in (select m.organization_id from members m join users u on u.id = m.user_id where u.email = $1)`,
        [MIA.email],
      );
      return {
        own: own.rows.map((row) => row.name),
        others: others.rows.map((row) => row.name),
      };
    });

    await superadminOpens(page, baseURL!, "/en/users");
    await startImpersonation(page, MIA.email);
    await expect(page.getByRole("status")).toContainText(REASON);
    await page.goto("/en/dashboard");

    const switcher = page.getByRole("group", { name: EN.orgSwitcher });
    await expect(switcher).toBeVisible();
    await switcher.getByRole("combobox", { name: EN.orgSwitcher }).click();
    const options = page.getByRole("option");
    await expect(options).toHaveCount(names.own.length);
    for (const name of names.own) {
      await expect(options.filter({ hasText: name })).toHaveCount(1);
    }
    for (const name of names.others) {
      await expect(options.filter({ hasText: name })).toHaveCount(0);
    }
  });
});
