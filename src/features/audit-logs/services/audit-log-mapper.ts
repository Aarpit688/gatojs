import { prisma } from "@/shared/lib/prisma";
import type {
  AuditLogImpersonator,
  AuditLogRow,
} from "../contracts/audit-log.types";

export const AUDIT_LOG_ACTOR_SELECT = {
  id: true,
  name: true,
  email: true,
} as const;

interface AuditLogRecord {
  id: string;
  createdAt: Date;
  action: string;
  entityType: string;
  entityId: string | null;
  oldData: unknown;
  newData: unknown;
  channel: "WEB" | "API" | "SYSTEM";
  serviceMode: boolean;
  impersonatedBy: string | null;
  user: AuditLogRow["actor"];
}

export type ImpersonatorsById = ReadonlyMap<string, AuditLogImpersonator>;

export async function loadImpersonators(
  records: readonly { impersonatedBy: string | null }[],
): Promise<ImpersonatorsById> {
  const ids = [
    ...new Set(
      records.flatMap((record) =>
        record.impersonatedBy === null ? [] : [record.impersonatedBy],
      ),
    ),
  ];
  if (ids.length === 0) {
    return new Map();
  }
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  return new Map(users.map((user) => [user.id, user]));
}

export function toAuditLogRow(
  record: AuditLogRecord,
  impersonators: ImpersonatorsById,
): AuditLogRow {
  return {
    id: record.id,
    createdAt: record.createdAt,
    action: record.action,
    entityType: record.entityType,
    entityId: record.entityId,
    actor: record.user,
    oldData: record.oldData,
    newData: record.newData,
    channel: record.channel,
    serviceMode: record.serviceMode,
    impersonatedBy:
      record.impersonatedBy === null
        ? null
        : (impersonators.get(record.impersonatedBy) ?? null),
  };
}
