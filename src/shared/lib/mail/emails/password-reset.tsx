import { Button, Hr, Text } from "@react-email/components";
import { z } from "zod";
import type { Locale } from "@/i18n/config";
import { defineEmail, pickMessages } from "../define-email";
import { EmailLayout } from "./components/email-layout";

type Messages = {
  subject: string;
  intro: string;
  instruction: string;
  button: string;
  footer: string;
};

const messages: Record<"pl" | "en", Messages> &
  Partial<Record<Locale, Messages>> = {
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
  subject: ({ locale }) => pickMessages(messages, locale).subject,
  render: ({ locale, props }) => {
    const text = pickMessages(messages, locale);
    return (
      <EmailLayout preview={text.subject} locale={locale}>
        <Text className="text-base leading-6 text-[#525f7f]">{text.intro}</Text>
        <Text className="text-base leading-6 text-[#525f7f]">
          {text.instruction}
        </Text>
        <Button
          className="block w-full rounded-[5px] bg-[#1a1a2e] px-2.5 py-2.5 text-center text-base font-bold text-white no-underline"
          href={props.resetUrl}
        >
          {text.button}
        </Button>
        <Hr className="my-5 border-[#e6ebf1]" />
        <Text className="text-sm leading-5 text-[#8898aa]">{text.footer}</Text>
      </EmailLayout>
    );
  },
});
