import { z } from "zod";
import { USER_ROLES } from "@/shared/lib/auth/roles";
import { userIdSchema } from "./user-suspension.schemas";

export const setUserRoleSchema = z.object({
  userId: userIdSchema,
  role: z.enum([USER_ROLES.USER, USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN]),
});

export type SetUserRoleValues = z.infer<typeof setUserRoleSchema>;
