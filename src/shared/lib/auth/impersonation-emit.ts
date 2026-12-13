import { emitEvent } from "@/shared/lib/events/emit-event";
import { logger } from "@/shared/lib/logger";
import { prisma } from "@/shared/lib/prisma";
import {
  buildImpersonationStarted,
  buildImpersonationStopped,
  type ImpersonationEmit,
  type ImpersonationSession,
} from "./impersonation-events";

type ImpersonationPhase = "started" | "stopped";

async function actorHasMembership(
  organizationId: string,
  actorUserId: string,
): Promise<boolean> {
  const membership = await prisma.member.findFirst({
    where: { organizationId, userId: actorUserId },
    select: { id: true },
  });
  return membership !== null;
}

function logPhase(phase: ImpersonationPhase, emit: ImpersonationEmit): void {
  const { origin, payload } = emit;
  const common = {
    actorUserId: origin.actorUserId,
    targetUserId: payload.targetUserId,
    organizationId: origin.organizationId,
  };
  if ("durationSeconds" in payload) {
    logger.info("[AUTH] impersonation stopped", {
      ...common,
      durationSeconds: payload.durationSeconds,
    });
    return;
  }
  logger.info(`[AUTH] impersonation ${phase}`, {
    ...common,
    reason: "reason" in payload ? payload.reason : undefined,
  });
}

export async function recordImpersonation(
  phase: ImpersonationPhase,
  session: ImpersonationSession,
): Promise<void> {
  try {
    const organizationId = session.activeOrganizationId;
    if (!organizationId) {
      logger.error("[AUTH] impersonation event skipped", {
        phase,
        sessionId: session.id,
        reason: "no active organization",
      });
      return;
    }
    const membership = await actorHasMembership(
      organizationId,
      session.impersonatedBy,
    );
    const emit =
      phase === "started"
        ? buildImpersonationStarted(session, membership)
        : buildImpersonationStopped(session, new Date(), membership);
    if (emit === null) {
      return;
    }
    logPhase(phase, emit);
    await emitEvent(emit.origin, emit.name, emit.payload);
  } catch (error) {
    logger.error("[AUTH] impersonation event failed", {
      phase,
      sessionId: session.id,
      error,
    });
  }
}
