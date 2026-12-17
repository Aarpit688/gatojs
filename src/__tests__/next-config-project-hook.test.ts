// @vitest-environment node
import type { NextConfig } from "next";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { hookState } = vi.hoisted(() => ({
  hookState: {
    hook: (config: unknown) => config,
  } as { hook: (config: unknown, context: { phase: string }) => unknown },
}));

vi.mock("next-intl/plugin", () => ({
  default: () => (config: Record<string, unknown>) => ({
    ...config,
    turbopack: {
      resolveAlias: { "next-intl/config": "./src/i18n/request.ts" },
    },
  }),
}));

vi.mock("../gato.next", () => {
  const projectNextConfig = (config: unknown, context: { phase: string }) =>
    hookState.hook(config, context);
  return { default: projectNextConfig, projectNextConfig };
});

const GATO_HEADER_ENTRY = {
  source: "/(.*)",
  headers: [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=()",
    },
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains",
    },
  ],
};

async function configFor(phase: string): Promise<NextConfig> {
  const { default: config } = await import("../../next.config");
  return config(phase);
}

describe("next.config.ts with the src/gato.next.ts hook", () => {
  beforeEach(() => {
    hookState.hook = (config) => config;
  });

  it("passes the production build phase to the hook", async () => {
    const phases: string[] = [];
    hookState.hook = (config, context) => {
      phases.push(context.phase);
      return config;
    };

    await configFor("phase-production-build");

    expect(phases).toEqual(["phase-production-build"]);
  });

  it("passes the development server phase to the hook", async () => {
    const phases: string[] = [];
    hookState.hook = (config, context) => {
      phases.push(context.phase);
      return config;
    };

    await configFor("phase-development-server");

    expect(phases).toEqual(["phase-development-server"]);
  });

  it("runs the hook after the next-intl and dev console wrappers", async () => {
    const seenAliases: Record<string, unknown>[] = [];
    hookState.hook = (config) => {
      seenAliases.push({
        ...((config as NextConfig).turbopack?.resolveAlias ?? {}),
      });
      return config;
    };

    await configFor("phase-production-build");

    expect(seenAliases).toHaveLength(1);
    expect(seenAliases[0]?.["next-intl/config"]).toBe("./src/i18n/request.ts");
    expect(seenAliases[0]?.["@/features/devtools/client"]).toBe(
      "./src/features/devtools/client/stub.tsx",
    );
  });

  it("keeps the turbopack alias a hook sets over the wrappers", async () => {
    hookState.hook = (config) => {
      const next = config as NextConfig;
      return {
        ...next,
        turbopack: {
          ...next.turbopack,
          resolveAlias: {
            ...next.turbopack?.resolveAlias,
            "next-intl/config": "./src/custom-request.ts",
          },
        },
      };
    };

    const config = await configFor("phase-production-build");

    expect(config.turbopack?.resolveAlias?.["next-intl/config"]).toBe(
      "./src/custom-request.ts",
    );
  });

  it("returns standalone output and the GatoJS server externals for an identity hook", async () => {
    const config = await configFor("phase-development-server");

    expect(config.output).toBe("standalone");
    expect(config.serverExternalPackages).toEqual(["bullmq", "ioredis"]);
  });

  it("keeps the images option a hook adds", async () => {
    hookState.hook = (config) => ({
      ...(config as NextConfig),
      images: {
        remotePatterns: [{ protocol: "https", hostname: "cdn.example.com" }],
      },
    });

    const config = await configFor("phase-development-server");

    expect(config.images).toEqual({
      remotePatterns: [{ protocol: "https", hostname: "cdn.example.com" }],
    });
  });

  it('throws when the hook sets output to "export"', async () => {
    hookState.hook = (config) => ({
      ...(config as NextConfig),
      output: "export",
    });

    await expect(configFor("phase-development-server")).rejects.toMatchObject({
      name: "ProjectNextConfigError",
      message: 'src/gato.next.ts: output must stay "standalone"',
    });
  });

  it("throws when the hook replaces the server externals with sharp", async () => {
    hookState.hook = (config) => ({
      ...(config as NextConfig),
      serverExternalPackages: ["sharp"],
    });

    await expect(configFor("phase-production-build")).rejects.toMatchObject({
      name: "ProjectNextConfigError",
      message:
        "src/gato.next.ts: serverExternalPackages must keep bullmq, ioredis",
    });
  });

  it("puts the five GatoJS security headers before the headers a hook adds", async () => {
    hookState.hook = (config) => ({
      ...(config as NextConfig),
      headers: async () => [
        { source: "/api/(.*)", headers: [{ key: "X-Api", value: "1" }] },
      ],
    });

    const config = await configFor("phase-development-server");

    expect(await config.headers?.()).toEqual([
      GATO_HEADER_ENTRY,
      { source: "/api/(.*)", headers: [{ key: "X-Api", value: "1" }] },
    ]);
  });

  it("keeps the five GatoJS security headers when the hook deletes headers", async () => {
    hookState.hook = (config) => {
      const copy = { ...(config as NextConfig) };
      delete copy.headers;
      return copy;
    };

    const config = await configFor("phase-development-server");

    expect(await config.headers?.()).toEqual([GATO_HEADER_ENTRY]);
  });
});
