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
  replyTo: "help@acme.example",
  senderName: "Acme",
};

describe.each(["jobs.send-mail", "jobs.send-system-mail"] as const)(
  "%s payload with replyTo and senderName",
  (name) => {
    const schema = () => jobs[name].payload;

    it("keeps replyTo and senderName", () => {
      expect(schema().safeParse(FULL)).toEqual({ success: true, data: FULL });
    });

    it("accepts a payload without them", () => {
      const rest: Record<string, unknown> = { ...FULL };
      delete rest.replyTo;
      delete rest.senderName;

      expect(schema().safeParse(rest).success).toBe(true);
    });

    it.each(["replyTo", "senderName"])("rejects a non-string %s", (field) => {
      expect(schema().safeParse({ ...FULL, [field]: 42 }).success).toBe(false);
    });
  },
);
