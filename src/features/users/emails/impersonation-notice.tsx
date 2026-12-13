import { z } from "zod";
import {
  defineEmail,
  type EmailMessages,
} from "@/shared/lib/mail/define-email";
import { EmailLayout, EmailText } from "@/shared/lib/mail/layout";

type Messages = {
  serviceTeamSubject: string;
  administratorSubject: string;
  serviceTeamActor: string;
  administratorActor: string;
  signedIn: (actor: string, startedAt: string, organization: string) => string;
  sessionEnd: (latestEndAt: string) => string;
  contact: (contact: string) => string;
};

const messages: EmailMessages<Messages> & Record<"pl" | "en", Messages> = {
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

function subjectOf(text: Messages, actor: "service-team" | "administrator") {
  return actor === "service-team"
    ? text.serviceTeamSubject
    : text.administratorSubject;
}

export const impersonationNoticeEmail = defineEmail({
  id: "users.impersonation-notice",
  props: z.object({
    organizationName: z.string(),
    startedAt: z.string(),
    latestEndAt: z.string(),
    actor: z.enum(["service-team", "administrator"]),
    contact: z.string().optional(),
  }),
  messages,
  subject: ({ props, messages: text }) => subjectOf(text, props.actor),
  render: ({ locale, props, messages: text }) => {
    const actorLabel =
      props.actor === "service-team"
        ? text.serviceTeamActor
        : text.administratorActor;
    return (
      <EmailLayout preview={subjectOf(text, props.actor)} locale={locale}>
        <EmailText>
          {text.signedIn(actorLabel, props.startedAt, props.organizationName)}
        </EmailText>
        <EmailText>{text.sessionEnd(props.latestEndAt)}</EmailText>
        {props.contact ? (
          <EmailText>{text.contact(props.contact)}</EmailText>
        ) : null}
      </EmailLayout>
    );
  },
});
