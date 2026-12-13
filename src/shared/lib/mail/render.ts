import type { ReactElement } from "react";
import { render, toPlainText } from "@react-email/render";
import type { MailLayoutContext } from "./layout-context";
import { runWithMailLayout } from "./layout-store";

const REACT_MARKER_COMMENTS = /<!-- -->|<!--\$-->|<!--\/\$-->/g;

export async function renderEmail(
  element: ReactElement,
  layout: MailLayoutContext,
): Promise<{ html: string; text: string }> {
  const [html, text] = await runWithMailLayout(layout, () =>
    Promise.all([render(element), render(element, { plainText: true })]),
  );
  return { html: html.replace(REACT_MARKER_COMMENTS, ""), text };
}

export async function htmlToText(html: string): Promise<string> {
  return toPlainText(html);
}
