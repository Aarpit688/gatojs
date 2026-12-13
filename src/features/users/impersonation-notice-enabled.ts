// WHY: @/env re-exports the server registry, which loads the users subscribers.
const loadedEnv = () => import("@/env");
let pending: ReturnType<typeof loadedEnv> | undefined;

export async function isImpersonationNoticeEnabled(): Promise<boolean> {
  pending ??= loadedEnv();
  const { env } = await pending;
  return env.IMPERSONATION_NOTIFY;
}
