// @vitest-environment node
import type { NextConfig } from "next";
import { describe, expect, it } from "vitest";
import {
  applyProjectNextConfig,
  ProjectNextConfigError,
  type ProjectNextConfig,
} from "../apply-project-next-config";

const GATO_HEADER_ENTRY = {
  source: "/(.*)",
  headers: [{ key: "X-Frame-Options", value: "DENY" }],
};

const API_HEADER_ENTRY = {
  source: "/api/(.*)",
  headers: [{ key: "X-Api", value: "1" }],
};

function gatoConfig(): NextConfig {
  return {
    output: "standalone",
    serverExternalPackages: ["bullmq", "ioredis"],
    transpilePackages: ["@gatojs/env"],
    async headers() {
      return [
        {
          source: "/(.*)",
          headers: [{ key: "X-Frame-Options", value: "DENY" }],
        },
      ];
    },
  };
}

const identity: ProjectNextConfig = (config) => config;

function thrownBy(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("applyProjectNextConfig", () => {
  it("returns the GatoJS options unchanged for an identity hook", async () => {
    const result = applyProjectNextConfig(
      gatoConfig(),
      identity,
      "phase-development-server",
    );

    expect(result.output).toBe("standalone");
    expect(result.serverExternalPackages).toEqual(["bullmq", "ioredis"]);
    expect(result.transpilePackages).toEqual(["@gatojs/env"]);
    expect(await result.headers?.()).toEqual([GATO_HEADER_ENTRY]);
  });

  it("passes the GatoJS config and the phase to the hook", () => {
    const seen: { output?: unknown; packages?: unknown; phase?: string } = {};

    applyProjectNextConfig(
      gatoConfig(),
      (config, context) => {
        seen.output = config.output;
        seen.packages = config.serverExternalPackages;
        seen.phase = context.phase;
        return config;
      },
      "phase-production-build",
    );

    expect(seen).toEqual({
      output: "standalone",
      packages: ["bullmq", "ioredis"],
      phase: "phase-production-build",
    });
  });

  it("keeps the images option a hook adds", () => {
    const result = applyProjectNextConfig(
      gatoConfig(),
      (config) => ({
        ...config,
        images: {
          remotePatterns: [{ protocol: "https", hostname: "cdn.example.com" }],
        },
      }),
      "phase-development-server",
    );

    expect(result.images).toEqual({
      remotePatterns: [{ protocol: "https", hostname: "cdn.example.com" }],
    });
  });

  it('throws ProjectNextConfigError when the hook sets output to "export"', () => {
    const error = thrownBy(() =>
      applyProjectNextConfig(
        gatoConfig(),
        (config) => ({ ...config, output: "export" }),
        "phase-development-server",
      ),
    );

    expect(error).toBeInstanceOf(ProjectNextConfigError);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe(
      'src/gato.next.ts: output must stay "standalone"',
    );
    expect((error as Error).name).toBe("ProjectNextConfigError");
  });

  it("throws when the hook removes output", () => {
    expect(() =>
      applyProjectNextConfig(
        gatoConfig(),
        (config) => ({ ...config, output: undefined }),
        "phase-development-server",
      ),
    ).toThrow('src/gato.next.ts: output must stay "standalone"');
  });

  it("throws ProjectNextConfigError when the hook replaces serverExternalPackages with sharp", () => {
    const error = thrownBy(() =>
      applyProjectNextConfig(
        gatoConfig(),
        (config) => ({ ...config, serverExternalPackages: ["sharp"] }),
        "phase-development-server",
      ),
    );

    expect(error).toBeInstanceOf(ProjectNextConfigError);
    expect((error as Error).message).toBe(
      "src/gato.next.ts: serverExternalPackages must keep bullmq, ioredis",
    );
  });

  it.each([
    ["only bullmq", ["bullmq"]],
    ["only ioredis", ["ioredis"]],
  ])(
    "throws when the hook keeps %s in serverExternalPackages",
    (_label, packages) => {
      expect(() =>
        applyProjectNextConfig(
          gatoConfig(),
          (config) => ({ ...config, serverExternalPackages: packages }),
          "phase-development-server",
        ),
      ).toThrow(
        "src/gato.next.ts: serverExternalPackages must keep bullmq, ioredis",
      );
    },
  );

  it("throws when the hook removes serverExternalPackages", () => {
    expect(() =>
      applyProjectNextConfig(
        gatoConfig(),
        (config) => ({ ...config, serverExternalPackages: undefined }),
        "phase-development-server",
      ),
    ).toThrow(
      "src/gato.next.ts: serverExternalPackages must keep bullmq, ioredis",
    );
  });

  it("accepts a hook that adds its own server external packages to GatoJS's", () => {
    const result = applyProjectNextConfig(
      gatoConfig(),
      (config) => ({
        ...config,
        serverExternalPackages: ["sharp", "ioredis", "bullmq"],
      }),
      "phase-development-server",
    );

    expect(result.serverExternalPackages).toEqual([
      "sharp",
      "ioredis",
      "bullmq",
    ]);
  });

  it("puts the GatoJS header entry before the headers a hook adds", async () => {
    const result = applyProjectNextConfig(
      gatoConfig(),
      (config) => ({
        ...config,
        headers: async () => [
          { source: "/api/(.*)", headers: [{ key: "X-Api", value: "1" }] },
        ],
      }),
      "phase-development-server",
    );

    expect(await result.headers?.()).toEqual([
      GATO_HEADER_ENTRY,
      API_HEADER_ENTRY,
    ]);
  });

  it("keeps the GatoJS header entry when the hook deletes headers", async () => {
    const result = applyProjectNextConfig(
      gatoConfig(),
      (config) => {
        const copy = { ...config };
        delete copy.headers;
        return copy;
      },
      "phase-development-server",
    );

    expect(await result.headers?.()).toEqual([GATO_HEADER_ENTRY]);
  });

  it("lists the GatoJS header entry once when the hook wraps the GatoJS headers", async () => {
    const result = applyProjectNextConfig(
      gatoConfig(),
      (config) => ({
        ...config,
        headers: async () => [
          ...((await config.headers?.()) ?? []),
          { source: "/api/(.*)", headers: [{ key: "X-Api", value: "1" }] },
        ],
      }),
      "phase-development-server",
    );

    expect(await result.headers?.()).toEqual([
      GATO_HEADER_ENTRY,
      API_HEADER_ENTRY,
    ]);
  });

  it("gives the same headers when applied twice to the same GatoJS config", async () => {
    const gato = gatoConfig();
    applyProjectNextConfig(gato, identity, "phase-development-server");
    const second = applyProjectNextConfig(
      gato,
      identity,
      "phase-development-server",
    );

    expect(await second.headers?.()).toEqual([GATO_HEADER_ENTRY]);
    expect(await gato.headers?.()).toEqual([GATO_HEADER_ENTRY]);
  });

  it("lets an error thrown by the hook propagate", () => {
    expect(() =>
      applyProjectNextConfig(
        gatoConfig(),
        () => {
          throw new Error("hook failed");
        },
        "phase-development-server",
      ),
    ).toThrow("hook failed");
  });
});
