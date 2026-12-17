import { existsSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { E2E_ADMIN } from "./env";
import {
  en,
  ENGLISH_CONFIGURED,
  escapeRegExp,
  localePrefix,
  signInThroughApi,
} from "./helpers";

const sourceRoot = path.resolve(process.cwd(), "src/features");
const jobsInstalled = existsSync(path.join(sourceRoot, "jobs"));
const auditLogsInstalled = existsSync(path.join(sourceRoot, "audit-logs"));

const COMPLETION_TIMEOUT_MS = 30_000;
const COMPLETED_COLUMN_INDEX = 5;

const ORPHANS = {
  scheduleId: "uploads.orphans-daily",
  job: "uploads.orphans-dispatch",
};
const PRUNE = {
  scheduleId: "jobs.outbox-prune-daily",
  job: "jobs.outbox-prune",
};

async function completedCount(page: Page, job: string): Promise<number> {
  const text = await page
    .getByRole("table")
    .first()
    .getByRole("row")
    .filter({ has: page.getByRole("cell", { name: job, exact: true }) })
    .getByRole("cell")
    .nth(COMPLETED_COLUMN_INDEX)
    .textContent();
  return Number(text);
}

test.describe("jobs admin page: AUTH_PUBLIC_SIGNUP=false, MULTI_ORG=false", () => {
  test.skip(!jobsInstalled, "the jobs module is not installed");
  test.skip(!ENGLISH_CONFIGURED, "en is not configured");

  test("the admin runs a schedule now and the worker completes the job", async ({
    page,
    baseURL,
  }) => {
    await signInThroughApi(page, baseURL!, E2E_ADMIN.email, E2E_ADMIN.password);

    const enPrefix = localePrefix("en");
    await page.goto(`${enPrefix}/admin/jobs`);
    const noWorkerAlertStart = en("jobs.alert-no-worker").split(":")[0];
    await expect(
      page.getByText(new RegExp(escapeRegExp(noWorkerAlertStart))),
    ).toHaveCount(0, {
      timeout: 20_000,
    });

    const orphansListed =
      (await page.getByText(ORPHANS.scheduleId).count()) > 0;
    const target = orphansListed ? ORPHANS : PRUNE;
    const before = await completedCount(page, target.job);

    await page
      .getByRole("row")
      .filter({ hasText: target.scheduleId })
      .getByRole("button", { name: en("jobs.run-now") })
      .click();

    await expect
      .poll(() => completedCount(page, target.job), {
        timeout: COMPLETION_TIMEOUT_MS,
      })
      .toBeGreaterThanOrEqual(before + 1);

    if (auditLogsInstalled) {
      await page.goto(`${enPrefix}/audit-log`);
      await expect(
        page
          .getByRole("table")
          .getByRole("row")
          .filter({ hasText: en("jobs.action-job-triggered") })
          .filter({ hasText: target.scheduleId }),
      ).toHaveCount(1);
    }
  });
});
