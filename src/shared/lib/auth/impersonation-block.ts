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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function updatesEmail(body: unknown): boolean {
  return (
    isRecord(body) &&
    isRecord(body.data) &&
    Object.prototype.hasOwnProperty.call(body.data, "email")
  );
}

export function isImpersonationBlockedPath(
  path: string,
  body: unknown,
): boolean {
  if (IMPERSONATION_ALLOWED_PATHS.includes(path)) {
    return false;
  }
  if (path === UPDATE_USER_PATH) {
    return updatesEmail(body);
  }
  return (
    IMPERSONATION_BLOCKED_PATHS.includes(path) ||
    IMPERSONATION_BLOCKED_PREFIXES.some((prefix) => path.startsWith(prefix))
  );
}

export function assertNotImpersonating(
  path: string,
  body: unknown,
  session: { session: { impersonatedBy?: string | null } } | null,
): void {
  const impersonating = (session?.session.impersonatedBy ?? null) !== null;
  if (impersonating && isImpersonationBlockedPath(path, body)) {
    throw new APIError("FORBIDDEN", {
      code: "IMPERSONATION_BLOCKED",
      message:
        "Ta czynność jest niedostępna, gdy działasz jako inny użytkownik",
    });
  }
}
