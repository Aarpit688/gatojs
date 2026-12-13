const HTTP_HREF = /href="(https?:\/\/[^"]+)"/i;
const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
  "&lt;": "<",
  "&gt;": ">",
};

export function firstLink(html: string): string | null {
  const href = HTTP_HREF.exec(html)?.[1];
  if (href === undefined) {
    return null;
  }
  return href.replace(/&(amp|quot|lt|gt|#39|#x27);/g, (entity) => {
    return ENTITIES[entity] ?? entity;
  });
}
