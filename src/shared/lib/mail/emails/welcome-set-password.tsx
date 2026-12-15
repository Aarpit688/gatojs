import { z } from "zod";
import { project } from "@/shared/config/project";
import { defineEmail } from "../define-email";
import { EmailButton, EmailDivider, EmailLayout, EmailText } from "../layout";

export const welcomeSetPasswordEmail = defineEmail({
  id: "users.welcome",
  props: z.object({
    name: z.string().optional(),
    resetUrl: z.string().url(),
  }),
  sensitive: true,
  subject: ({ t }) => t("subject", { projectName: project.name }),
  render: ({ locale, props, t }) => (
    <EmailLayout
      preview={t("subject", { projectName: project.name })}
      locale={locale}
    >
      <EmailText>
        {props.name
          ? t("greeting-with-name", { name: props.name })
          : t("greeting")}
      </EmailText>
      <EmailText>{t("body", { projectName: project.name })}</EmailText>
      <EmailButton href={props.resetUrl}>{t("button")}</EmailButton>
      <EmailDivider />
      <EmailText tone="muted">{t("footer")}</EmailText>
    </EmailLayout>
  ),
});
