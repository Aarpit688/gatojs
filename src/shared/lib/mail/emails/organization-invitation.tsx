import { Button, Hr, Text } from "@react-email/components";
import { z } from "zod";
import type { Locale } from "@/i18n/config";
import { defineEmail, pickMessages } from "../define-email";
import { EmailLayout } from "./components/email-layout";

type Messages = {
  subject: (organizationName: string) => string;
  greeting: string;
  body: (organizationName: string, inviterName: string | undefined) => string;
  button: string;
  footer: string;
};

const messages: Record<"pl" | "en", Messages> &
  Partial<Record<Locale, Messages>> = {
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
  subject: ({ locale, props }) =>
    pickMessages(messages, locale).subject(
      props.organizationName.replace(/[\r\n]+/g, " "),
    ),
  render: ({ locale, props }) => {
    const text = pickMessages(messages, locale);
    return (
      <EmailLayout
        preview={text.subject(props.organizationName)}
        locale={locale}
      >
        <Text className="text-base leading-6 text-[#525f7f]">
          {text.greeting}
        </Text>
        <Text className="text-base leading-6 text-[#525f7f]">
          {text.body(props.organizationName, props.inviterName)}
        </Text>
        <Button
          className="block w-full rounded-[5px] bg-[#1a1a2e] px-2.5 py-2.5 text-center text-base font-bold text-white no-underline"
          href={props.acceptUrl}
        >
          {text.button}
        </Button>
        <Hr className="my-5 border-[#e6ebf1]" />
        <Text className="text-sm leading-5 text-[#8898aa]">{text.footer}</Text>
      </EmailLayout>
    );
  },
});
