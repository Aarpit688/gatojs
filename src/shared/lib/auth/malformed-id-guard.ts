import { APIError } from "better-auth/api";
import { isId } from "@/shared/lib/ids";
import { logger } from "@/shared/lib/logger";

const INVALID_INPUT_CODE = "core.invalid-input";
const DEFAULT_INVALID_INPUT_MESSAGE = "Invalid data";

const ORGANIZATION_PREFIX = "/organization/";
const ADMIN_PREFIX = "/admin/";

const ORGANIZATION_BODY_ID_FIELDS = [
  "organizationId",
  "memberId",
  "invitationId",
] as const;
const ORGANIZATION_QUERY_ID_FIELDS = [
  "id",
  "organizationId",
  "userId",
] as const;
const ADMIN_BODY_ID_FIELDS = ["userId"] as const;
const ADMIN_QUERY_ID_FIELDS = ["id"] as const;

function fieldOf(source: unknown, field: string): unknown {
  if (typeof source !== "object" || source === null) {
    return undefined;
  }
  return (source as Record<string, unknown>)[field];
}

function isLowerCaseId(value: unknown): boolean {
  return isId(value) && value === value.toLowerCase();
}

function isMalformedId(value: unknown): boolean {
  return value !== undefined && value !== null && !isLowerCaseId(value);
}

function filtersById(query: unknown): boolean {
  const filterField = fieldOf(query, "filterField");
  return (
    typeof filterField === "string" &&
    (filterField === "id" || filterField.endsWith("Id"))
  );
}

function hasMalformedFilterId(query: unknown): boolean {
  return filtersById(query) && isMalformedId(fieldOf(query, "filterValue"));
}

function anyMalformed(source: unknown, fields: readonly string[]): boolean {
  return fields.some((field) => isMalformedId(fieldOf(source, field)));
}

function isMalformedMemberIdOrEmail(value: unknown): boolean {
  if (typeof value === "string" && value.includes("@")) {
    return false;
  }
  return isMalformedId(value);
}

function hasMalformedId(path: string, body: unknown, query: unknown): boolean {
  if (path.startsWith(ADMIN_PREFIX)) {
    return (
      anyMalformed(body, ADMIN_BODY_ID_FIELDS) ||
      anyMalformed(query, ADMIN_QUERY_ID_FIELDS) ||
      hasMalformedFilterId(query)
    );
  }
  if (!path.startsWith(ORGANIZATION_PREFIX)) {
    return false;
  }
  return (
    anyMalformed(body, ORGANIZATION_BODY_ID_FIELDS) ||
    anyMalformed(query, ORGANIZATION_QUERY_ID_FIELDS) ||
    hasMalformedFilterId(query) ||
    isMalformedMemberIdOrEmail(fieldOf(body, "memberIdOrEmail"))
  );
}

function invalidInputError(message: string): APIError {
  return new APIError("BAD_REQUEST", { code: INVALID_INPUT_CODE, message });
}

export function assertWellFormedIds(
  path: string,
  body: unknown,
  query: unknown,
): void {
  if (hasMalformedId(path, body, query)) {
    throw invalidInputError(DEFAULT_INVALID_INPUT_MESSAGE);
  }
}

async function localizedInvalidInputMessage(
  request: Request | undefined,
): Promise<string> {
  const [{ loadMessages }, { localeFromRequest }] = await Promise.all([
    import("@/i18n/load-messages"),
    import("@/shared/lib/mail"),
  ]);
  const messages = await loadMessages(localeFromRequest(request));
  const text = fieldOf(
    fieldOf(fieldOf(messages, "core"), "errors"),
    "invalid-input",
  );
  return typeof text === "string" ? text : DEFAULT_INVALID_INPUT_MESSAGE;
}

async function invalidInputMessage(
  request: Request | undefined,
): Promise<string> {
  try {
    return await localizedInvalidInputMessage(request);
  } catch (error) {
    logger.error("[AUTH] invalid-input message failed to load", { err: error });
    return DEFAULT_INVALID_INPUT_MESSAGE;
  }
}

export async function assertWellFormedIdsInRequestLocale(
  request: Request | undefined,
  path: string,
  body: unknown,
  query: unknown,
): Promise<void> {
  if (hasMalformedId(path, body, query)) {
    throw invalidInputError(await invalidInputMessage(request));
  }
}
