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

const POLICY_REQUEST_HEADERS: readonly string[] = [
  NONCE_HEADER,
  "content-security-policy",
  "content-security-policy-report-only",
];
const MIDDLEWARE_CONTINUE_HEADERS: readonly string[] = [
  "x-middleware-next",
  "x-middleware-rewrite",
];
const OVERRIDE_HEADERS = "x-middleware-override-headers";
const FORWARDED_REQUEST_HEADER_PREFIX = "x-middleware-request-";

function policyRequestHeaders(
  nonce: string,
  policy: ContentSecurityPolicy | null,
): [string, string][] {
  if (policy === null) {
    return [];
  }
  return [
    [NONCE_HEADER, nonce],
    [policy.header.toLowerCase(), policy.value],
  ];
}

function withoutPolicyHeaders(source: Headers): Headers {
  const headers = new Headers(source);
  for (const name of POLICY_REQUEST_HEADERS) {
    headers.delete(name);
  }
  return headers;
}

function requestForIntl(
  request: NextRequest,
  forwarded: [string, string][],
): NextRequest {
  const headers = withoutPolicyHeaders(request.headers);
  for (const [name, value] of forwarded) {
    headers.set(name, value);
  }
  return new NextRequest(request.url, {
    method: request.method,
    headers,
    nextConfig: { basePath: request.nextUrl.basePath },
  });
}

function overriddenNames(response: Response, request: NextRequest): string[] {
  const listed = response.headers.get(OVERRIDE_HEADERS);
  if (listed === null) {
    const original = withoutPolicyHeaders(request.headers);
    for (const [name, value] of original) {
      response.headers.set(`${FORWARDED_REQUEST_HEADER_PREFIX}${name}`, value);
    }
    return [...original.keys()];
  }
  return listed
    .split(",")
    .map((name) => name.trim())
    .filter((name) => !POLICY_REQUEST_HEADERS.includes(name));
}

function forwardToPage(
  response: Response,
  request: NextRequest,
  forwarded: [string, string][],
): void {
  const continues = MIDDLEWARE_CONTINUE_HEADERS.some((name) =>
    response.headers.has(name),
  );
  if (!continues || forwarded.length === 0) {
    return;
  }
  const names = overriddenNames(response, request);
  for (const [name, value] of forwarded) {
    response.headers.set(`${FORWARDED_REQUEST_HEADER_PREFIX}${name}`, value);
    names.push(name);
  }
  response.headers.set(OVERRIDE_HEADERS, names.join(","));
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
    forwarded: [string, string][],
  ): Promise<Response> {
    const shortCircuit = await deps.hooks.before?.(request);
    if (shortCircuit !== undefined) {
      const response = withMutableHeaders(shortCircuit);
      forwardToPage(response, request, forwarded);
      return response;
    }
    return deps.intl(requestForIntl(request, forwarded));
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
    const response = await respond(
      request,
      policyRequestHeaders(nonce, policy),
    );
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
