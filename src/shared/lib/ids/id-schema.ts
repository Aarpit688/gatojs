import { z } from "zod";

export const idSchema: z.ZodType<string, string> = z
  .uuid()
  .transform((value) => value.toLowerCase());

export function isId(value: unknown): value is string {
  return idSchema.safeParse(value).success;
}
