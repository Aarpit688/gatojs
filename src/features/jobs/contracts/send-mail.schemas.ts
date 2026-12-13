import { z } from "zod";

export const sendMailPayloadSchema = z.object({
  to: z.string(),
  subject: z.string(),
  html: z.string(),
  text: z.string(),
  templateId: z.string().optional(),
  replyTo: z.string().optional(),
  senderName: z.string().optional(),
});

export type SendMailPayload = z.infer<typeof sendMailPayloadSchema>;
