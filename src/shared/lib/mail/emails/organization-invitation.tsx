import { z } from "zod";
import { defineEmail } from "../define-email";
import { EmailButton, EmailDivider, EmailLayout, EmailText } from "../layout";

export const organizationInvitationEmail = defineEmail({
  id: "organizations.invitation",
  props: z.object({
    organizationName: z.string(),
    inviterName: z.string().optional(),
    acceptUrl: z.string().url(),
  }),
  sensitive: true,
  subject: ({ props, t }) =>
    t("subject", {
      organizationName: props.organizationName.replace(/[\r\n]+/g, " "),
    }),
  render: ({ locale, props, t }) => {
    const { organizationName, inviterName } = props;
    return (
      <EmailLayout preview={t("subject", { organizationName })} locale={locale}>
        <EmailText>{t("greeting")}</EmailText>
        <EmailText>
          {inviterName
            ? t("body-with-inviter", { organizationName, inviterName })
            : t("body", { organizationName })}
        </EmailText>
        <EmailButton href={props.acceptUrl}>{t("button")}</EmailButton>
        <EmailDivider />
        <EmailText tone="muted">{t("footer")}</EmailText>
      </EmailLayout>
    );
  },
});
