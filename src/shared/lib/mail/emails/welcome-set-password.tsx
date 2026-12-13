import { Button, Hr, Text } from "@react-email/components";
import { z } from "zod";
import type { Locale } from "@/i18n/config";
import { project } from "@/shared/config/project";
import { defineEmail, pickMessages } from "../define-email";
import { EmailLayout } from "./components/email-layout";

type Messages = {
  subject: (projectName: string) => string;
  greeting: (name: string | undefined) => string;
  body: (projectName: string) => string;
  button: string;
  footer: string;
};

const messages: Record<"pl" | "en", Messages> &
  Partial<Record<Locale, Messages>> = {
  pl: {
    subject: (projectName) => `Witamy w ${projectName}`,
    greeting: (name) => (name ? `Cześć ${name},` : "Cześć,"),
    body: (projectName) =>
      `Utworzono dla Ciebie konto w ${projectName}. Aby dokończyć zakładanie konta, ustaw swoje hasło:`,
    button: "Ustaw hasło",
    footer:
      "Jeśli nie spodziewałeś się tej wiadomości, zignoruj ją. Link jest ważny przez 48 godzin.",
  },
  en: {
    subject: (projectName) => `Welcome to ${projectName}`,
    greeting: (name) => (name ? `Hi ${name},` : "Hi,"),
    body: (projectName) =>
      `An account has been created for you in ${projectName}. To finish setting it up, set your password:`,
    button: "Set password",
    footer:
      "If you did not expect this message, ignore it. The link is valid for 48 hours.",
  },
};

export const welcomeSetPasswordEmail = defineEmail({
  id: "users.welcome",
  props: z.object({
    name: z.string().optional(),
    resetUrl: z.string().url(),
  }),
  sensitive: true,
  subject: ({ locale }) => pickMessages(messages, locale).subject(project.name),
  render: ({ locale, props }) => {
    const text = pickMessages(messages, locale);
    return (
      <EmailLayout preview={text.subject(project.name)} locale={locale}>
        <Text className="text-base leading-6 text-[#525f7f]">
          {text.greeting(props.name)}
        </Text>
        <Text className="text-base leading-6 text-[#525f7f]">
          {text.body(project.name)}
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
