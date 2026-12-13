import { z } from "zod";
import { project } from "@/shared/config/project";
import { defineEmail, type EmailMessages } from "../define-email";
import { EmailButton, EmailDivider, EmailLayout, EmailText } from "../layout";

type Messages = {
  subject: (projectName: string) => string;
  greeting: (name: string | undefined) => string;
  body: (projectName: string) => string;
  button: string;
  footer: string;
};

const messages: EmailMessages<Messages> & Record<"pl" | "en", Messages> = {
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
  messages,
  subject: ({ messages: text }) => text.subject(project.name),
  render: ({ locale, props, messages: text }) => (
    <EmailLayout preview={text.subject(project.name)} locale={locale}>
      <EmailText>{text.greeting(props.name)}</EmailText>
      <EmailText>{text.body(project.name)}</EmailText>
      <EmailButton href={props.resetUrl}>{text.button}</EmailButton>
      <EmailDivider />
      <EmailText tone="muted">{text.footer}</EmailText>
    </EmailLayout>
  ),
});
