import type { BetterAuthPlugin } from "better-auth";
import {
  createAuthMiddleware,
  getAuthoritativeSessionFromCtx,
} from "better-auth/api";
import { logger } from "@/shared/lib/logger";
import { recordImpersonation } from "./impersonation-emit";

const STOP_IMPERSONATING_PATH = "/admin/stop-impersonating";

export const impersonationPlugin = {
  id: "gato-impersonation",
  hooks: {
    before: [
      {
        matcher: (context) => context.path === STOP_IMPERSONATING_PATH,
        handler: createAuthMiddleware(async (ctx) => {
          try {
            const found = await getAuthoritativeSessionFromCtx(ctx);
            const session = found?.session;
            if (!session?.impersonatedBy) {
              return;
            }
            await recordImpersonation("stopped", {
              ...session,
              impersonatedBy: session.impersonatedBy,
            });
          } catch (error) {
            logger.error("[AUTH] impersonation stop hook failed", { error });
          }
        }),
      },
    ],
  },
} satisfies BetterAuthPlugin;
