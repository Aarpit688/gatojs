import { statSync } from "node:fs";
import path from "node:path";
import createMiddleware from "next-intl/middleware";
import gatoConfig from "@/gato.config";
import projectProxyHooks from "@/gato.proxy";
import { publicFiles } from "@/public-files.generated";
import { createGatoProxy } from "@/shared/lib/proxy/gato-proxy";
import { routing } from "./i18n/routing";

const development = process.env.NODE_ENV === "development";
const publicDirectory = path.join(process.cwd(), "public");

function isFileInPublicDirectory(pathname: string): boolean {
  const file = path.join(publicDirectory, pathname);
  if (!file.startsWith(`${publicDirectory}${path.sep}`)) {
    return false;
  }
  try {
    return statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;
  } catch (error) {
    if (error instanceof Error && "code" in error) {
      return false;
    }
    throw error;
  }
}

export default createGatoProxy({
  intl: createMiddleware(routing),
  hooks: projectProxyHooks,
  config: gatoConfig,
  development,
  publicFiles,
  ...(development ? { onDisk: isFileInPublicDirectory } : {}),
});

export const config = {
  matcher: ["/((?!api(?:/|$)|_next/|_vercel).*)"],
};
