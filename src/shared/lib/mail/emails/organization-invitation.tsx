import { z } from "zod";
import { defineEmail, type EmailMessages } from "../define-email";
import { EmailButton, EmailDivider, EmailLayout, EmailText } from "../layout";

type Messages = {
  subject: (organizationName: string) => string;
  greeting: string;
  body: (organizationName: string, inviterName: string | undefined) => string;
  button: string;
  footer: string;
};

const messages: EmailMessages<Messages> & Record<"pl" | "en", Messages> = {
  pl: {
    subject: (organizationName) => `Zaproszenie do ${organizationName}`,
    greeting: "Cześć,",
    body: (organizationName, inviterName) =>
      inviterName
        ? `${inviterName} zaprasza Cię do organizacji ${organizationName}.`
        : `Zaproszono Cię do organizacji ${organizationName}.`,
    button: "Przyjmij zaproszenie",
    footer: "Jeśli nie spodziewałeś się tej wiadomości, zignoruj ją.",
  },
  en: {
    subject: (organizationName) => `Invitation to ${organizationName}`,
    greeting: "Hi,",
    body: (organizationName, inviterName) =>
      inviterName
        ? `${inviterName} invites you to the organization ${organizationName}.`
        : `You have been invited to the organization ${organizationName}.`,
    button: "Accept invitation",
    footer: "If you did not expect this message, ignore it.",
  },
};

export const organizationInvitationEmail = defineEmail({
  id: "organizations.invitation",
  props: z.object({
    organizationName: z.string(),
    inviterName: z.string().optional(),
    acceptUrl: z.string().url(),
  }),
  sensitive: true,
  messages,
  subject: ({ props, messages: text }) =>
    text.subject(props.organizationName.replace(/[\r\n]+/g, " ")),
  render: ({ locale, props, messages: text }) => (
    <EmailLayout preview={text.subject(props.organizationName)} locale={locale}>
      <EmailText>{text.greeting}</EmailText>
      <EmailText>
        {text.body(props.organizationName, props.inviterName)}
      </EmailText>
      <EmailButton href={props.acceptUrl}>{text.button}</EmailButton>
      <EmailDivider />
      <EmailText tone="muted">{text.footer}</EmailText>
    </EmailLayout>
  ),
});
