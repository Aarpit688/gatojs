import { APIError } from "better-auth/api";

export const IMPERSONATION_BLOCKED_PATHS: readonly string[] = [
  "/change-password",
  "/set-password",
  "/change-email",
  "/delete-user",
  "/delete-user/callback",
  "/link-social",
  "/unlink-account",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
  "/list-sessions",
  "/get-access-token",
  "/refresh-token",
  "/organization/delete",
  "/organization/leave",
  "/organization/update-member-role",
  "/organization/invite-member",
  "/organization/create-role",
  "/organization/update-role",
  "/organization/delete-role",
  "/verify-password",
  "/organization/accept-invitation",
  "/organization/create",
];

export const IMPERSONATION_BLOCKED_PREFIXES: readonly string[] = [
  "/two-factor/",
  "/passkey/",
  "/admin/",
];

export const IMPERSONATION_ALLOWED_PATHS: readonly string[] = [
  "/admin/stop-impersonating",
];

const UPDATE_USER_PATH = "/update-user";

const PROFILE_FIELDS: readonly string[] = ["name", "image"];
const NESTED_FIELDS_KEY = "data";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && !Array.isArray(value);
}

function hasOnlyProfileFields(value: Record<string, unknown>): boolean {
  return Object.keys(value).every((key) => PROFILE_FIELDS.includes(key));
}

function updatesMoreThanProfile(body: unknown): boolean {
  if (!isRecord(body)) {
    return false;
  }
  return Object.keys(body).some((key) => {
    if (key === NESTED_FIELDS_KEY) {
      const nested = body[key];
      return !isPlainRecord(nested) || !hasOnlyProfileFields(nested);
    }
    return !PROFILE_FIELDS.includes(key);
  });
}

export function isImpersonationBlockedPath(
  path: string,
  body: unknown,
): boolean {
  if (IMPERSONATION_ALLOWED_PATHS.includes(path)) {
    return false;
  }
  if (path === UPDATE_USER_PATH) {
    return updatesMoreThanProfile(body);
  }
  return (
    IMPERSONATION_BLOCKED_PATHS.includes(path) ||
    IMPERSONATION_BLOCKED_PREFIXES.some((prefix) => path.startsWith(prefix))
  );
}

const IMPERSONATION_BLOCKED_ERROR_BODY = {
  code: "IMPERSONATION_BLOCKED",
  message: "This action is not available while you act as another user",
};

export async function assertNotImpersonating(
  path: string,
  body: unknown,
  loadSession: () => Promise<{
    session: { impersonatedBy?: string | null };
  } | null>,
): Promise<void> {
  if (!isImpersonationBlockedPath(path, body)) {
    return;
  }
  const session = await loadSession();
  const impersonating = (session?.session.impersonatedBy ?? null) !== null;
  if (impersonating) {
    throw new APIError("FORBIDDEN", IMPERSONATION_BLOCKED_ERROR_BODY);
  }
}
