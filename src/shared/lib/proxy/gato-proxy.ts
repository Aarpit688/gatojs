import { NextRequest, NextResponse } from "next/server";
import {
  GatoConfigError,
  type GatoConfig,
} from "@/shared/lib/modules/gato-config";
import { securityProblems } from "@/shared/lib/modules/gato-config-security";
import { buildContentSecurityPolicy, type ContentSecurityPolicy } from "./csp";
import { createNonce, NONCE_HEADER } from "./nonce";
import type { ProxyHooks } from "./proxy-hooks";
import { isPublicFile } from "./public-file";

export interface GatoProxyDeps {
  intl: (request: NextRequest) => Response | Promise<Response>;
  hooks: ProxyHooks;
  config: GatoConfig;
  development: boolean;
  nonce?: () => string;
  publicFiles: ReadonlySet<string>;
  onDisk?: (path: string) => boolean;
}

function requestWithPolicy(
  request: NextRequest,
  nonce: string,
  policy: ContentSecurityPolicy,
): NextRequest {
  const headers = new Headers(request.headers);
  headers.set(NONCE_HEADER, nonce);
  headers.set(policy.header, policy.value);
  return new NextRequest(request.url, {
    method: request.method,
    headers,
    nextConfig: { basePath: request.nextUrl.basePath },
  });
}

function withMutableHeaders(response: Response): Response {
  return new Response(response.body, response);
}

export function createGatoProxy(
  deps: GatoProxyDeps,
): (request: NextRequest) => Promise<Response> {
  const problems = securityProblems(deps.config);
  if (problems.length > 0) {
    throw new GatoConfigError(problems);
  }
  const security = deps.config.security ?? {};
  const headerOverrides = Object.entries(security.headers ?? {});
  const nextNonce = deps.nonce ?? createNonce;

  async function respond(
    request: NextRequest,
    policy: ContentSecurityPolicy | null,
    nonce: string,
  ): Promise<Response> {
    const shortCircuit = await deps.hooks.before?.(request);
    if (shortCircuit !== undefined) {
      return withMutableHeaders(shortCircuit);
    }
    return deps.intl(
      policy === null ? request : requestWithPolicy(request, nonce, policy),
    );
  }

  return async (request) => {
    if (isPublicFile(request.nextUrl.pathname, deps.publicFiles, deps.onDisk)) {
      return NextResponse.next();
    }
    const nonce = nextNonce();
    const policy = buildContentSecurityPolicy({
      nonce,
      development: deps.development,
      csp: security.csp,
    });
    const response = await respond(request, policy, nonce);
    if (policy !== null) {
      response.headers.set(policy.header, policy.value);
    }
    for (const [name, value] of headerOverrides) {
      response.headers.set(name, value);
    }
    await deps.hooks.after?.(request, response);
    return response;
  };
}
