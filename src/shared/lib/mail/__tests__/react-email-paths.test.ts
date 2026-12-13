import { describe, expect, it } from "vitest";
import { isReactEmailPath } from "@/shared/lib/mail/react-email-paths";

describe("isReactEmailPath", () => {
  it.each([
    "src/features/invoices/emails/invoice.tsx",
    "src/features/invoices/emails/components/layout.tsx",
    "src/shared/lib/mail/render.ts",
    "src/shared/lib/mail/emails/layout.tsx",
    "src/app/emails/welcome.tsx",
    "src/app/emails/components/layout.tsx",
  ])("allows React Email in %s", (file) => {
    expect(isReactEmailPath(file)).toBe(true);
  });

  it.each([
    "src/features/invoices/components/x.tsx",
    "src/shared/lib/mail-sender.ts",
    "src/features/invoices/emails-extra/x.tsx",
    "src/shared/lib/mailing/x.ts",
    "src/shared/lib/mail-sender/t.tsx",
    "src/app/emails-old/x.tsx",
    "src/features/invoices/lib/emails/x.tsx",
    "src/features/emails/x.tsx",
    "packages/other/src/features/invoices/emails/a.tsx",
    "vendor/src/shared/lib/mail/a.ts",
    "vendor/src/app/emails/a.tsx",
    "src/app/[locale]/(app)/page.tsx",
    "",
  ])("does not allow React Email in %s", (file) => {
    expect(isReactEmailPath(file)).toBe(false);
  });
});
