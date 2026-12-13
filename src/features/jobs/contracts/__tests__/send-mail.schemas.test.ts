// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.REDIS_URL = "redis://redis.example:6390";
  process.env.JOBS_PREFIX = "jobs_unit_prefix";
});

vi.mock("@/shared/lib/prisma", () => ({ prisma: {} }));

import { jobs } from "../../jobs";

const FULL = {
  to: "ann@example.com",
  subject: "Hello Ann",
  html: "<p>Hello Ann</p>",
  text: "Hello Ann",
  templateId: "test.greeting",
};

describe.each(["jobs.send-mail", "jobs.send-system-mail"] as const)(
  "%s payload",
  (name) => {
    const schema = () => jobs[name].payload;

    it("accepts the full payload", () => {
      expect(schema().safeParse(FULL)).toEqual({ success: true, data: FULL });
    });

    it("accepts a payload without the template id", () => {
      const rest: Record<string, unknown> = { ...FULL };
      delete rest.templateId;

      expect(schema().safeParse(rest).success).toBe(true);
    });

    it.each(["to", "subject", "html", "text"])(
      "rejects a payload without %s",
      (field) => {
        const payload: Record<string, unknown> = { ...FULL };
        delete payload[field];

        expect(schema().safeParse(payload).success).toBe(false);
      },
    );

    it("rejects a non-string html", () => {
      expect(schema().safeParse({ ...FULL, html: 42 }).success).toBe(false);
    });

    it("rejects a non-string recipient", () => {
      expect(
        schema().safeParse({ ...FULL, to: ["ann@example.com"] }).success,
      ).toBe(false);
    });

    it("drops unknown keys instead of keeping them", () => {
      const parsed = schema().safeParse({ ...FULL, password: "x" });

      expect(parsed.success).toBe(true);
      expect(parsed.success && "password" in parsed.data).toBe(false);
    });
  },
);
