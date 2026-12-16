import { z } from "zod";
import { userIdSchema } from "./user-suspension.schemas";

export const removeUserSchema = z.object({ userId: userIdSchema });
