import type {
  CspDirective,
  GatoCsp,
} from "@/shared/lib/modules/gato-config-security";

export type CspHeaderName =
  "Content-Security-Policy" | "Content-Security-Policy-Report-Only";

export interface ContentSecurityPolicy {
  header: CspHeaderName;
  value: string;
}

const NONE = "'none'";
const DEFAULT_SRC_FALLBACK: readonly string[] = ["'self'"];

function defaultDirectives(
  nonce: string,
  development: boolean,
): Map<string, string[]> {
  const scriptSources = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"];
  if (development) {
    scriptSources.push("'unsafe-eval'");
  }
  return new Map<string, string[]>([
    ["default-src", ["'self'"]],
    ["script-src", scriptSources],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:"]],
    ["font-src", ["'self'"]],
    ["connect-src", ["'self'"]],
    ["object-src", [NONE]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", [NONE]],
  ]);
}

function addProjectSources(
  directives: Map<string, string[]>,
  additions: Partial<Record<CspDirective, readonly string[]>>,
): void {
  for (const [directive, sources] of Object.entries(additions)) {
    if (sources === undefined) {
      continue;
    }
    const seeded = directives.get(directive) ?? [...DEFAULT_SRC_FALLBACK];
    const current =
      sources.length > 0 ? seeded.filter((source) => source !== NONE) : seeded;
    for (const source of sources) {
      if (!current.includes(source)) {
        current.push(source);
      }
    }
    directives.set(directive, current);
  }
}

export function buildContentSecurityPolicy(input: {
  nonce: string;
  development: boolean;
  csp: GatoCsp | undefined;
}): ContentSecurityPolicy | null {
  const csp = input.csp ?? {};
  if (csp.mode === "off") {
    return null;
  }
  const directives = defaultDirectives(input.nonce, input.development);
  addProjectSources(directives, csp.directives ?? {});
  const parts = [...directives].map(
    ([directive, sources]) => `${directive} ${sources.join(" ")}`,
  );
  if (csp.reportUri !== undefined) {
    parts.push(`report-uri ${csp.reportUri}`);
  }
  return {
    header:
      csp.mode === "report-only"
        ? "Content-Security-Policy-Report-Only"
        : "Content-Security-Policy",
    value: parts.join("; "),
  };
}
