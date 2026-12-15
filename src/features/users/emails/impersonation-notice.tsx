import { z } from "zod";
import { defineEmail } from "@/shared/lib/mail/define-email";
import { EmailLayout, EmailText } from "@/shared/lib/mail/layout";

export const impersonationNoticeEmail = defineEmail({
  id: "users.impersonation-notice",
  props: z.object({
    organizationName: z.string(),
    startedAt: z.string(),
    latestEndAt: z.string(),
    actor: z.enum(["service-team", "administrator"]),
    contact: z.string().optional(),
  }),
  subject: ({ props, t }) => t(`subject-${props.actor}`),
  render: ({ locale, props, t }) => (
    <EmailLayout preview={t(`subject-${props.actor}`)} locale={locale}>
      <EmailText>
        {t("signed-in", {
          actor: t(`actor-${props.actor}`),
          startedAt: props.startedAt,
          organization: props.organizationName,
        })}
      </EmailText>
      <EmailText>
        {t("session-end", { latestEndAt: props.latestEndAt })}
      </EmailText>
      {props.contact ? (
        <EmailText>{t("contact", { contact: props.contact })}</EmailText>
      ) : null}
    </EmailLayout>
  ),
});
