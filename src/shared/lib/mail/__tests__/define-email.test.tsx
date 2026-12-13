// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/shared/lib/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

import {
  MailOptionsError,
  defineEmail,
  pickMessages,
  resolveMailLocale,
} from "@/shared/lib/mail";

const definitionWith = (id: string) => ({
  id,
  props: z.object({}),
  subject: () => "Subject",
  render: () => <p>Body</p>,
});

describe("defineEmail", () => {
  it("accepts an id of the form module.name", () => {
    expect(defineEmail(definitionWith("invoices.issued")).id).toBe(
      "invoices.issued",
    );
  });

  it.each([
    "Bad Id",
    "nodot",
    "",
    "Upper.case",
    "two.dots.here",
    "trailing.",
    ".leading",
    "sp ace.x",
    "ok.ok\n",
  ])("throws MailOptionsError for the id %j", (id) => {
    expect(() => defineEmail(definitionWith(id))).toThrow(MailOptionsError);
  });
});

describe("MailOptionsError", () => {
  it("has the name MailOptionsError", () => {
    expect(new MailOptionsError("m").name).toBe("MailOptionsError");
  });
});

describe("resolveMailLocale", () => {
  it.each([
    ["en", "en"],
    ["pl", "pl"],
    ["de", "pl"],
    ["EN", "pl"],
    [undefined, "pl"],
    ["", "pl"],
  ] as const)("%j -> %s", (value, expected) => {
    expect(resolveMailLocale(value)).toBe(expected);
  });
});

describe("pickMessages", () => {
  it("returns the messages of the requested locale", () => {
    expect(pickMessages({ en: "E", pl: "P" }, "pl")).toBe("P");
    expect(pickMessages({ en: "E", pl: "P" }, "en")).toBe("E");
  });

  it("falls back to en when the locale is missing", () => {
    expect(pickMessages({ en: "E" }, "pl")).toBe("E");
  });
});
