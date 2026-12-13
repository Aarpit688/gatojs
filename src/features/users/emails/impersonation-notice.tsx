import { Body, Container, Html, Preview, Text } from "@react-email/components";
import { z } from "zod";
import type { Locale } from "@/i18n/config";
import { defineEmail, pickMessages } from "@/shared/lib/mail/define-email";

type Messages = {
  serviceTeamSubject: string;
  administratorSubject: string;
  serviceTeamActor: string;
  administratorActor: string;
  signedIn: (actor: string, startedAt: string, organization: string) => string;
  sessionEnd: (latestEndAt: string) => string;
  contact: (contact: string) => string;
};

const messages: Record<"pl" | "en", Messages> &
  Partial<Record<Locale, Messages>> = {
  pl: {
    serviceTeamSubject: "Ktoś z zespołu wsparcia otworzył Twoje konto",
    administratorSubject:
      "Administrator Twojej organizacji otworzył Twoje konto",
    serviceTeamActor: "Zespół wsparcia",
    administratorActor: "Administrator Twojej organizacji",
    signedIn: (actor, startedAt, organization) =>
      `${actor} zalogował się na Twoje konto ${startedAt} w organizacji ${organization}.`,
    sessionEnd: (latestEndAt) => `Sesja potrwa najdłużej do ${latestEndAt}.`,
    contact: (contact) =>
      `Jeśli się tego nie spodziewałeś, skontaktuj się z ${contact}.`,
  },
  en: {
    serviceTeamSubject: "The support team signed in to your account",
    administratorSubject:
      "An administrator of your organization signed in to your account",
    serviceTeamActor: "The support team",
    administratorActor: "An administrator of your organization",
    signedIn: (actor, startedAt, organization) =>
      `${actor} signed in to your account ${startedAt} in ${organization}.`,
    sessionEnd: (latestEndAt) =>
      `The session lasts until ${latestEndAt} at the latest.`,
    contact: (contact) => `If you did not expect this, contact ${contact}.`,
  },
};

export const impersonationNoticeEmail = defineEmail({
  id: "users.impersonation-notice",
  props: z.object({
    organizationName: z.string(),
    startedAt: z.string(),
    latestEndAt: z.string(),
    actor: z.enum(["service-team", "administrator"]),
    contact: z.string().optional(),
  }),
  subject: ({ locale, props }) => {
    const text = pickMessages(messages, locale);
    return props.actor === "service-team"
      ? text.serviceTeamSubject
      : text.administratorSubject;
  },
  render: ({ locale, props }) => {
    const text = pickMessages(messages, locale);
    const isServiceTeam = props.actor === "service-team";
    const actorLabel = isServiceTeam
      ? text.serviceTeamActor
      : text.administratorActor;
    const subject = isServiceTeam
      ? text.serviceTeamSubject
      : text.administratorSubject;
    return (
      <Html lang={locale}>
        <Preview>{subject}</Preview>
        <Body>
          <Container>
            <Text>
              {text.signedIn(
                actorLabel,
                props.startedAt,
                props.organizationName,
              )}
            </Text>
            <Text>{text.sessionEnd(props.latestEndAt)}</Text>
            {props.contact ? <Text>{text.contact(props.contact)}</Text> : null}
          </Container>
        </Body>
      </Html>
    );
  },
});
