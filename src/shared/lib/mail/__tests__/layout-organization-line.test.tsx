// @vitest-environment node
import { describe, expect, it } from "vitest";
import { EmailDivider, EmailLayout } from "../layout";
import type { MailLayoutContext } from "../layout-context";
import { renderEmail } from "../render";

function layoutWith(organizationName: string | null): MailLayoutContext {
  return {
    projectName: "Gato Project",
    organizationName,
    logo: null,
    colors: {
      background: "#101010",
      surface: "#202020",
      text: "#303030",
      muted: "#404040",
      accent: "#505050",
      border: "#606060",
    },
    footer: "Footer line",
  };
}

describe("EmailLayout organization line", () => {
  it("renders the organization name in the muted color below the project name", async () => {
    const { html } = await renderEmail(
      <EmailLayout preview="P" locale="en">
        <p>Body</p>
      </EmailLayout>,
      layoutWith("Acme Ltd"),
    );

    expect(html).toContain("Acme Ltd");
    expect(html).toContain("font-size:14px");
    expect(html).toContain("color:#404040");
    expect(html.indexOf("Gato Project")).toBeLessThan(html.indexOf("Acme Ltd"));
    expect(html.indexOf("Acme Ltd")).toBeLessThan(html.indexOf("Body"));
  });

  it("renders no organization line without an organization name", async () => {
    const { html } = await renderEmail(
      <EmailLayout preview="P" locale="en">
        <p>Body</p>
      </EmailLayout>,
      layoutWith(null),
    );

    expect(html).toContain("Gato Project");
    expect(html).toContain("Footer line");
    expect(html).not.toContain("font-size:14px");
    expect(html).not.toContain("null");
  });
});

describe("EmailDivider", () => {
  it("renders a horizontal rule with the layout border color and spacing", async () => {
    const { html } = await renderEmail(<EmailDivider />, layoutWith(null));

    expect(html).toContain("<hr");
    expect(html).toContain("border-color:#606060");
    expect(html).toContain("margin:20px 0");
  });

  it("uses the default border color outside a layout context", async () => {
    const { html } = await renderEmail(<EmailDivider />, {
      ...layoutWith(null),
      colors: { ...layoutWith(null).colors, border: "#e6ebf1" },
    });

    expect(html).toContain("border-color:#e6ebf1");
    expect(html).not.toContain("#606060");
  });
});
