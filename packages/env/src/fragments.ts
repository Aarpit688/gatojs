import { z } from "zod";

export function httpUrl() {
  return z.url({ protocol: /^https?$/ });
}

export function redisUrl() {
  return z.url({ protocol: /^rediss?$/, hostname: /^.+$/ });
}

export function blankAsUndefined<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    schema,
  );
}

export function boundedInteger(options: {
  min: number;
  max: number;
  fallback: number;
}) {
  return blankAsUndefined(
    z.coerce
      .number()
      .int()
      .min(options.min)
      .max(options.max)
      .default(options.fallback),
  );
}

export function flag() {
  return z
    .string()
    .optional()
    .transform((value) => value?.trim().toLowerCase() ?? "")
    .pipe(z.enum(["", "true", "false"]))
    .transform((value) => value === "true");
}

export function flagDefaultingTo(fallback: boolean) {
  return blankAsUndefined(
    z
      .string()
      .transform((value) => value.trim().toLowerCase())
      .pipe(z.enum(["true", "false"]))
      .transform((value) => value === "true")
      .default(fallback),
  );
}
