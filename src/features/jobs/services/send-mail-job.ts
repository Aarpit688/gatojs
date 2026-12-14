import { deliverQueuedMail } from "@/shared/lib/mail";
import { JobFailure, type JobContext } from "@/shared/lib/jobs";
import type { SendMailPayload } from "../contracts/send-mail.schemas";

export async function runSendMail(
  payload: SendMailPayload,
  ctx?: Pick<JobContext<"organization" | "system">, "organizationId">,
): Promise<void> {
  const outcome = await deliverQueuedMail(payload, {
    organizationId: ctx?.organizationId ?? null,
  });
  if (!outcome.ok) {
    throw new JobFailure(`queued mail refused: ${outcome.code}`, {
      retryable: false,
    });
  }
}
