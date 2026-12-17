import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(import.meta.dirname, "../../..");

const MAILPIT_PIN =
  "axllent/mailpit:v1.35.0@sha256:e8e223dffcee725fc0e54371980e4c640a8994bcc38426a381f71988ef0749ec";

const MAILPIT_FILES = [
  "docker-compose.yml",
  ".github/workflows/e2e.yml",
  ".github/workflows/e2e-dev-console.yml",
  ".github/workflows/gatojs.yml",
];

const COMPOSE_IMAGES = [
  "postgres:16@sha256:a58e0deb74f7f4e9241cabc21dc18b9ba9d1e6d311fe099edbfd52fc8692c811",
  MAILPIT_PIN,
  "redis:7-alpine@sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe",
  "cgr.dev/chainguard/minio:latest@sha256:3b6e40c30ecd5cea627e382ff0b82ca841f58c52294578787043ee80c8ef7c82",
  "amazon/aws-cli:2.39.2@sha256:ed0f6b551cd77b6f34e240488739e4cb90b7534409d404a0c9a2be05c4690ca1",
];

function read(file: string): string {
  return fs.readFileSync(path.join(repoRoot, file), "utf8");
}

function mailpitReferences(text: string): string[] {
  return text.match(/axllent\/mailpit\S*/g) ?? [];
}

describe("mailpit image is pinned by digest", () => {
  it.each(MAILPIT_FILES)("%s references the pinned mailpit image", (file) => {
    const references = mailpitReferences(read(file));
    expect(references.length).toBeGreaterThan(0);
    expect(references.every((reference) => reference === MAILPIT_PIN)).toBe(
      true,
    );
  });
});

describe("docker-compose.yml images", () => {
  const images = [
    ...read("docker-compose.yml").matchAll(/^\s+image:\s*(\S+)/gm),
  ]
    .map((match) => match[1])
    .filter((image) => !image.endsWith(":local") && !image.includes(":-"));

  it("lists exactly the expected pinned images", () => {
    expect([...images].sort()).toEqual([...COMPOSE_IMAGES].sort());
  });

  it.each(COMPOSE_IMAGES)("%s is pinned by digest", (image) => {
    expect(image).toMatch(/@sha256:[0-9a-f]{64}$/);
    expect(images).toContain(image);
  });
});
