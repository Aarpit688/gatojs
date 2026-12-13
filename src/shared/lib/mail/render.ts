import type { ReactElement } from "react";
import { render, toPlainText } from "@react-email/render";

const REACT_MARKER_COMMENTS = /<!-- -->|<!--\$-->|<!--\/\$-->/g;

export async function renderEmail(
  element: ReactElement,
): Promise<{ html: string; text: string }> {
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);
  return { html: html.replace(REACT_MARKER_COMMENTS, ""), text };
}

export async function htmlToText(html: string): Promise<string> {
  return toPlainText(html);
}
