import { headers } from "next/headers";
import { NONCE_HEADER } from "./nonce";

export async function getCspNonce(): Promise<string | undefined> {
  return (await headers()).get(NONCE_HEADER) ?? undefined;
}
