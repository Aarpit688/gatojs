import { maskEmail } from "./mask-email";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function redactAddress(error: unknown, to: string): string {
  const message = error instanceof Error ? error.message : String(error);
  const localPart = to.slice(0, to.indexOf("@"));
  const pattern = new RegExp(
    `${escapeRegExp(to)}|${escapeRegExp(localPart)}`,
    "gi",
  );
  return message.replace(pattern, (match) =>
    match.toLowerCase() === to.toLowerCase() ? maskEmail(to) : "***",
  );
}
