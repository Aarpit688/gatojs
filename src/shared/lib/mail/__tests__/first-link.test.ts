import { describe, expect, it } from "vitest";
import { firstLink } from "@/shared/lib/mail/first-link";

describe("firstLink", () => {
  it("returns the href of the first anchor with entities decoded", () => {
    expect(firstLink('<a href="https://a.example/x?y=1&amp;z=2">go</a>')).toBe(
      "https://a.example/x?y=1&z=2",
    );
  });

  it("returns null for a mailto link", () => {
    expect(firstLink('<a href="mailto:a@b.c">m</a>')).toBeNull();
  });

  it("returns null when there is no anchor", () => {
    expect(firstLink("<p>no link</p>")).toBeNull();
  });

  it("returns the first of two links", () => {
    expect(
      firstLink(
        '<a href="https://first.example/a">1</a><a href="http://second.example/b">2</a>',
      ),
    ).toBe("https://first.example/a");
  });

  it("returns an http link", () => {
    expect(firstLink('<a href="http://plain.example/p">1</a>')).toBe(
      "http://plain.example/p",
    );
  });

  it.each([
    [
      '<a href="https://a.example/?q=1&quot;2">x</a>',
      'https://a.example/?q=1"2',
    ],
    [
      '<a href="https://a.example/?q=1&#39;2">x</a>',
      "https://a.example/?q=1'2",
    ],
    [
      '<a href="https://a.example/?q=1&#x27;2">x</a>',
      "https://a.example/?q=1'2",
    ],
    ['<a href="https://a.example/?q=1&lt;2">x</a>', "https://a.example/?q=1<2"],
    ['<a href="https://a.example/?q=1&gt;2">x</a>', "https://a.example/?q=1>2"],
  ])("decodes the entity in %s", (html, expected) => {
    expect(firstLink(html)).toBe(expected);
  });
});
