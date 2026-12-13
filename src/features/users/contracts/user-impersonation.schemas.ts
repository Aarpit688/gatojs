import { z } from "zod";
import { reasonSchema } from "./user-suspension.schemas";

export const startImpersonationSchema = z.object({
  userId: z.string().min(1),
  reason: reasonSchema,
});

export type StartImpersonationValues = z.infer<typeof startImpersonationSchema>;
