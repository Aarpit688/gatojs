import type { ReactElement } from "react";
import type { z } from "zod";
import type { GatoConfig } from "@/shared/lib/modules/gato-config";
import type { EmailContext, EmailDefinition } from "./define-email";
import { MailOptionsError } from "./errors";

type OverrideParts<S extends z.ZodType, M> = {
  subject(context: EmailContext<S, M>): string;
  render(context: EmailContext<S, M>): ReactElement;
  text?(context: EmailContext<S, M>): string;
};

export function overrideEmail<S extends z.ZodType, M>(
  original: EmailDefinition<S, M>,
  parts: OverrideParts<S, M>,
): EmailDefinition<S, M> {
  return {
    id: original.id,
    props: original.props,
    messages: original.messages,
    sensitive: original.sensitive,
    subject: parts.subject,
    render: parts.render,
    ...(parts.text === undefined ? {} : { text: parts.text }),
  };
}

function isEmailDefinition(value: unknown): value is EmailDefinition {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.subject === "function" &&
    typeof candidate.render === "function"
  );
}

export async function resolveTemplate<S extends z.ZodType, M>(
  definition: EmailDefinition<S, M>,
  config: GatoConfig,
): Promise<EmailDefinition<S, M>> {
  const owner = definition.id.split(".")[0] ?? "";
  const override = config.modules?.[owner]?.emails?.[definition.id];
  if (override === undefined || override === null) {
    return definition;
  }
  const { default: replacement } = await override.replace();
  if (!isEmailDefinition(replacement)) {
    throw new MailOptionsError(
      `Replacement for email ${definition.id} must default-export a defined email`,
    );
  }
  if (replacement.id !== definition.id) {
    throw new MailOptionsError(
      `Replacement for email ${definition.id} has id "${replacement.id}"`,
    );
  }
  return replacement as unknown as EmailDefinition<S, M>;
}
