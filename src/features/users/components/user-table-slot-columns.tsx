"use client";

import type { ColumnDef } from "@/components/ui/data-table";
import { ClientSlotContribution } from "@/shared/components/client-slot";
import { isColumnContribution } from "@/shared/lib/modules/column-slots";
import type { RegisteredContribution } from "@/shared/lib/modules/slots";
import type { UserAccountListItem } from "../contracts/user-account.types";

export function buildContributedUserColumns(
  contributions: readonly RegisteredContribution[],
  translate: (key: string) => string,
  organizationId: string,
): ColumnDef<UserAccountListItem>[] {
  return contributions.filter(isColumnContribution).map((contribution) => {
    const label = translate(`${contribution.module}.${contribution.header}`);
    return {
      id: contribution.id,
      header: label,
      meta: { label },
      enableSorting: false,
      cell: ({ row }) => (
        <ClientSlotContribution
          contribution={contribution}
          props={{ row: row.original, organizationId }}
        />
      ),
    };
  });
}
