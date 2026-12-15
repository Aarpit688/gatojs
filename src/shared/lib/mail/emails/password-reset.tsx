import { z } from "zod";
import { defineEmail } from "../define-email";
import { EmailButton, EmailDivider, EmailLayout, EmailText } from "../layout";

export const passwordResetEmail = defineEmail({
  id: "auth.password-reset",
  props: z.object({ resetUrl: z.string().url() }),
  sensitive: true,
  subject: ({ t }) => t("subject"),
  render: ({ locale, props, t }) => (
    <EmailLayout preview={t("subject")} locale={locale}>
      <EmailText>{t("intro")}</EmailText>
      <EmailText>{t("instruction")}</EmailText>
      <EmailButton href={props.resetUrl}>{t("button")}</EmailButton>
      <EmailDivider />
      <EmailText tone="muted">{t("footer")}</EmailText>
    </EmailLayout>
  ),
});
