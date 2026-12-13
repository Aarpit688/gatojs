export type SenderAddress = { name?: string; address: string };

type ParsedSender = { name: string | null; address: string };

const NAMED_SENDER = /^\s*"?([^"<>]*?)"?\s*<([^<>\s]+)>\s*$/;
const FORBIDDEN_NAME_CHARACTER = /[\r\n\0<>"]/;
const QUOTE_REQUIRED = /[,;:@()[\]\\]/;
const SENDER_NAME_MAX_LENGTH = 100;

export function parseSender(from: string): ParsedSender {
  const named = NAMED_SENDER.exec(from);
  if (named === null) {
    return { name: null, address: from.trim() };
  }
  const name = (named[1] ?? "").trim();
  return { name: name === "" ? null : name, address: named[2] ?? "" };
}

export function isValidSenderName(name: string): boolean {
  return (
    name.length > 0 &&
    name.length <= SENDER_NAME_MAX_LENGTH &&
    !FORBIDDEN_NAME_CHARACTER.test(name)
  );
}

export function buildFrom(from: string, senderName?: string): SenderAddress {
  const parsed = parseSender(from);
  const name = senderName ?? parsed.name;
  return name === null
    ? { address: parsed.address }
    : { name, address: parsed.address };
}

export function resolveFrom(
  from: string,
  senderName: string | undefined,
): string | SenderAddress {
  return senderName === undefined ? from : buildFrom(from, senderName);
}

export function formatSender(sender: string | SenderAddress): string {
  if (typeof sender === "string") {
    return sender;
  }
  if (sender.name === undefined) {
    return sender.address;
  }
  const name = QUOTE_REQUIRED.test(sender.name)
    ? `"${sender.name.replace(/\\/g, "\\\\")}"`
    : sender.name;
  return `${name} <${sender.address}>`;
}
