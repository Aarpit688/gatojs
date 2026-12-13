import type { MailErrorCode } from "./errors";
import { getMailTap, setMailTap, type CapturedMail } from "./tap";

export type { CapturedMail } from "./tap";

export type MailCapture = {
  readonly sent: readonly CapturedMail[];
  clear(): void;
  restore(): void;
};

export function captureMail(
  options: { fail?: MailErrorCode } = {},
): MailCapture {
  if (getMailTap() !== null) {
    throw new Error("captureMail is already active");
  }
  const entries: CapturedMail[] = [];
  const tap = {
    record: (entry: CapturedMail) => {
      entries.push(entry);
    },
    suppressDelivery: true,
    failWith: options.fail ?? null,
  };
  setMailTap(tap);
  return {
    get sent() {
      return entries;
    },
    clear: () => {
      entries.length = 0;
    },
    restore: () => {
      if (getMailTap() === tap) {
        setMailTap(null);
      }
    },
  };
}
