import { describe, expect, it } from "vitest";
import { buildFrom, parseSender } from "../sender";

describe("parseSender", () => {
  it("reads a quoted display name", () => {
    expect(parseSender('"Gato Project" <noreply@example.com>')).toEqual({
      name: "Gato Project",
      address: "noreply@example.com",
    });
  });

  it("reads an unquoted display name", () => {
    expect(parseSender("Gato Project <noreply@example.com>")).toEqual({
      name: "Gato Project",
      address: "noreply@example.com",
    });
  });

  it("reads a bare address", () => {
    expect(parseSender("noreply@example.com")).toEqual({
      name: null,
      address: "noreply@example.com",
    });
  });
});

describe("buildFrom", () => {
  it("keeps the configured name without a senderName", () => {
    expect(buildFrom("Gato Project <noreply@example.com>")).toEqual({
      name: "Gato Project",
      address: "noreply@example.com",
    });
  });

  it("returns only the address for a bare EMAIL_FROM without a senderName", () => {
    expect(buildFrom("noreply@example.com")).toEqual({
      address: "noreply@example.com",
    });
  });

  it("replaces the configured name with the senderName and keeps the address", () => {
    expect(buildFrom("Gato Project <noreply@example.com>", "Acme")).toEqual({
      name: "Acme",
      address: "noreply@example.com",
    });
  });

  it("never derives the address from the senderName", () => {
    expect(buildFrom("noreply@example.com", "evil@example.com").address).toBe(
      "noreply@example.com",
    );
  });
});
