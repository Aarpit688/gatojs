import { z } from "zod";
import { reasonSchema, userIdSchema } from "./user-suspension.schemas";

export const startImpersonationSchema = z.object({
  userId: userIdSchema,
  reason: reasonSchema,
});

export type StartImpersonationValues = z.infer<typeof startImpersonationSchema>;
