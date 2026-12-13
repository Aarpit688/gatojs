import { deliverQueuedMail } from "@/shared/lib/mail";
import { JobFailure } from "@/shared/lib/jobs";
import type { SendMailPayload } from "../contracts/send-mail.schemas";

export async function runSendMail(payload: SendMailPayload): Promise<void> {
  const outcome = await deliverQueuedMail(payload);
  if (!outcome.ok) {
    throw new JobFailure(`queued mail refused: ${outcome.code}`, {
      retryable: false,
    });
  }
}
