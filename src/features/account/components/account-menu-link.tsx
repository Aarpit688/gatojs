"use client";

import type { ReactNode } from "react";
import { Settings } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";

export default function AccountMenuLink({
  closeMenu,
}: {
  closeMenu: () => void;
}): ReactNode {
  const t = useTranslations("sidebar");
  return (
    <Link
      href="/account"
      onClick={closeMenu}
      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <Settings className="h-4 w-4" />
      {t("account")}
    </Link>
  );
}
