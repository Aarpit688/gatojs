import type { MailConfig } from "@gatojs/env";
import { getResend, getSmtpTransport } from "./providers";
import { formatSender, type SenderAddress } from "./sender";

export type OutgoingMessage = {
  from: string | SenderAddress;
  to: string;
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
  replyTo?: string;
};

export async function deliverMessage(
  config: Exclude<MailConfig, { provider: "console" }>,
  message: OutgoingMessage,
): Promise<{ id: string | null }> {
  if (config.provider === "smtp") {
    const info = await getSmtpTransport(config.transport).sendMail(message);
    return { id: info.messageId ?? null };
  }
  const response = await getResend(config.apiKey).emails.send({
    ...message,
    from: formatSender(message.from),
    to: [message.to],
  });
  if (response.error) {
    throw new Error(response.error.message);
  }
  return { id: response.data?.id ?? null };
}
