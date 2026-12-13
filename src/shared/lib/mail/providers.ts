import { Resend } from "resend";
import nodemailer, { type Transporter } from "nodemailer";
import type { SmtpOptions } from "@gatojs/env";

let resendClient: Resend | null = null;
let smtpTransport: Transporter | null = null;

export function getResend(apiKey: string): Resend {
  resendClient ??= new Resend(apiKey);
  return resendClient;
}

export function getSmtpTransport(settings: string | SmtpOptions): Transporter {
  smtpTransport ??= nodemailer.createTransport(settings);
  return smtpTransport;
}
