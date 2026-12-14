import { z } from "zod";
import { defineEmail, type EmailMessages } from "../define-email";
import { EmailButton, EmailDivider, EmailLayout, EmailText } from "../layout";

type Messages = {
  subject: string;
  intro: string;
  instruction: string;
  button: string;
  footer: string;
};

const messages: EmailMessages<Messages> & Record<"pl" | "en", Messages> = {
  pl: {
    subject: "Zresetuj hasło",
    intro: "Otrzymaliśmy prośbę o zresetowanie hasła do Twojego konta.",
    instruction: "Kliknij poniższy przycisk, aby ustawić nowe hasło:",
    button: "Zresetuj hasło",
    footer:
      "Jeśli nie prosiłeś o reset hasła, zignoruj tę wiadomość. Link wygaśnie za 48 godzin.",
  },
  en: {
    subject: "Reset your password",
    intro: "We received a request to reset the password for your account.",
    instruction: "Click the button below to set a new password:",
    button: "Reset password",
    footer:
      "If you did not ask for a password reset, ignore this message. The link expires in 48 hours.",
  },
};

export const passwordResetEmail = defineEmail({
  id: "auth.password-reset",
  props: z.object({ resetUrl: z.string().url() }),
  sensitive: true,
  messages,
  subject: ({ messages: text }) => text.subject,
  render: ({ locale, props, messages: text }) => (
    <EmailLayout preview={text.subject} locale={locale}>
      <EmailText>{text.intro}</EmailText>
      <EmailText>{text.instruction}</EmailText>
      <EmailButton href={props.resetUrl}>{text.button}</EmailButton>
      <EmailDivider />
      <EmailText tone="muted">{text.footer}</EmailText>
    </EmailLayout>
  ),
});
