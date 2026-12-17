import { expect, test } from "@playwright/test";
import { expectDevtoolsAbsentFromBuild } from "./devtools-absence";
import { LABELS, signIn, signUp } from "./helpers";

const AMY = {
  name: "Amy",
  email: "amy@test.pl",
  password: "AmyPassword123!",
};
const BEN = {
  name: "Ben",
  email: "ben@test.pl",
  password: "BenPassword123!",
};

test.describe.configure({ mode: "serial" });

test.describe("MULTI_ORG=true, AUTH_PUBLIC_SIGNUP=true", () => {
  test("Amy's sign-up creates her organization and shows the OrgSwitcher", async ({
    page,
  }) => {
    await signUp(page, AMY);
    await signIn(page, AMY.email, AMY.password);

    const orgSwitcher = page.getByRole("group", {
      name: LABELS.orgSwitcher,
    });
    await expect(orgSwitcher).toBeVisible();
    await expect(
      orgSwitcher.getByRole("button", { name: LABELS.createOrganization }),
    ).toBeVisible();

    await page.goto("/users");
    // WHY: the server names a sign-up's organization in Polish whatever the locale
    // (signup-membership.ts); the name is data, not a message.
    await expect(
      page.getByRole("heading", { name: "Amy — organizacja" }),
    ).toBeVisible();
    await expect(page.getByText(AMY.email)).toBeVisible();
  });

  test("Ben's sign-up creates a separate organization without Amy", async ({
    page,
  }) => {
    await signUp(page, BEN);
    await signIn(page, BEN.email, BEN.password);

    await page.goto("/users");
    await expect(
      page.getByRole("heading", { name: "Ben — organizacja" }),
    ).toBeVisible();
    await expect(page.getByText(BEN.email)).toBeVisible();
    await expect(page.getByText(AMY.email)).toHaveCount(0);
    await expect(page.getByText(AMY.name, { exact: true })).toHaveCount(0);
  });

  test("the dev console is absent from the production build even with GATO_DEVTOOLS=true", async ({
    page,
    baseURL,
  }) => {
    await expectDevtoolsAbsentFromBuild(page, baseURL!);
  });
});
