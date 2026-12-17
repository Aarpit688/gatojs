import { defaultLocale, type Locale } from "@/i18n/config";
import type {
  EmailColor,
  GatoBranding,
} from "@/shared/lib/modules/gato-config";
import {
  resolveEmailBranding,
  type ResolvedEmailBranding,
} from "@/shared/lib/modules/email-branding";

export type MailLayoutContext = {
  projectName: string;
  organizationName: string | null;
  logo: ResolvedEmailBranding["logo"];
  colors: Record<EmailColor, string>;
  footer: string;
};

export function resolveLayoutContext(input: {
  locale: Locale;
  organizationName: string | null;
  branding: GatoBranding;
  appUrl: string;
  projectName: string;
}): MailLayoutContext {
  const resolved = resolveEmailBranding(input.branding, input.appUrl);
  return {
    projectName: input.projectName,
    organizationName: input.organizationName,
    logo: resolved.logo,
    colors: resolved.colors,
    footer:
      resolved.footer[input.locale] ??
      resolved.footer[defaultLocale] ??
      input.projectName,
  };
}
