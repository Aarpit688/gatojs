import { APIError } from "better-auth/api";
import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements } from "better-auth/plugins/admin/access";
import { canImpersonate } from "./impersonation-policy";
import { USER_ROLES, type UserRole } from "./roles";

const UPDATE_USER_PATH = "/admin/update-user";

export const IMPERSONATE_PATH = "/admin/impersonate-user";

export const ADMIN_TARGET_PATHS: readonly string[] = [
  "/admin/set-role",
  "/admin/ban-user",
  "/admin/unban-user",
  "/admin/remove-user",
  "/admin/set-user-password",
  "/admin/update-user",
  IMPERSONATE_PATH,
  "/admin/revoke-user-session",
  "/admin/revoke-user-sessions",
  "/admin/list-user-sessions",
];

export const CLOSED_ADMIN_PATHS: readonly string[] = [
  "/admin/set-role",
  "/admin/remove-user",
  "/admin/ban-user",
  "/admin/unban-user",
  "/admin/revoke-user-sessions",
  "/admin/set-user-password",
];

const ADMIN_USER_ACTIONS = [
  "create",
  "list",
  "set-role",
  "ban",
  "delete",
  "set-password",
  "set-email",
  "get",
  "update",
] as const;

export function createAdminRoles(options: { adminImpersonation: boolean }) {
  const ac = createAccessControl(defaultStatements);
  const adminUserActions = options.adminImpersonation
    ? [...ADMIN_USER_ACTIONS, "impersonate" as const]
    : [...ADMIN_USER_ACTIONS];
  return {
    ac,
    roles: {
      [USER_ROLES.USER]: ac.newRole({ user: [], session: [] }),
      [USER_ROLES.ADMIN]: ac.newRole({
        user: adminUserActions,
        session: ["list", "revoke", "delete"],
      }),
      [USER_ROLES.SUPERADMIN]: ac.newRole({
        user: [...defaultStatements.user],
        session: [...defaultStatements.session],
      }),
    },
  };
}

function forbidden(code: string, message: string): never {
  throw new APIError("FORBIDDEN", { code, message });
}

export function assertAdminActionAllowed(input: {
  path: string;
  actorRole: UserRole;
  targetRole: UserRole | null;
  requestedRole: string | null;
  carriesRoleField?: boolean;
  adminImpersonation: boolean;
  impersonationStartOpen: boolean;
  sessionImpersonatedBy: string | null;
}): void {
  const actorIsSuperadmin = input.actorRole === USER_ROLES.SUPERADMIN;
  if (!actorIsSuperadmin && input.requestedRole === USER_ROLES.SUPERADMIN) {
    forbidden(
      "SUPERADMIN_GRANT_FORBIDDEN",
      "Only a superadmin can grant the superadmin role",
    );
  }
  const changesRoleThroughUpdate =
    input.path === UPDATE_USER_PATH &&
    (input.requestedRole !== null || input.carriesRoleField === true);
  if (CLOSED_ADMIN_PATHS.includes(input.path) || changesRoleThroughUpdate) {
    forbidden(
      "ADMIN_PANEL_ONLY",
      "This action is only available in the users panel",
    );
  }
  if (input.path === IMPERSONATE_PATH) {
    if (!input.impersonationStartOpen) {
      forbidden(
        "ADMIN_PANEL_ONLY",
        "This action is only available in the users panel",
      );
    }
    if (input.sessionImpersonatedBy !== null) {
      forbidden("IMPERSONATION_FORBIDDEN", "You cannot impersonate this user");
    }
    if (
      input.targetRole === null ||
      !canImpersonate({
        actorRole: input.actorRole,
        targetRole: input.targetRole,
        adminImpersonation: input.adminImpersonation,
      })
    ) {
      forbidden("IMPERSONATION_FORBIDDEN", "You cannot impersonate this user");
    }
    return;
  }
  if (actorIsSuperadmin) {
    return;
  }
  if (input.targetRole === USER_ROLES.SUPERADMIN) {
    forbidden(
      "SERVICE_ACCOUNT_PROTECTED",
      "Only a superadmin can change a service account",
    );
  }
  if (input.targetRole === null && ADMIN_TARGET_PATHS.includes(input.path)) {
    forbidden("ACCOUNT_FORBIDDEN", "You do not have access to this account");
  }
}
