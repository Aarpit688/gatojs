import { z } from "zod";
import { idSchema } from "@/shared/lib/ids";

export const acceptInvitationSchema = z.object({
  invitationId: idSchema,
});

export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
