import { getMailTap, type CapturedMail } from "./tap";

export function observeMail(entry: CapturedMail): void {
  getMailTap()?.record(entry);
}
