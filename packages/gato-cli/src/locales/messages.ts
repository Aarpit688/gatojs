export type MessageTree = Record<string, unknown>;

export function isTree(value: unknown): value is MessageTree {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fillTree(
  source: MessageTree,
  target: MessageTree,
  prefix: string,
  filled: string[],
): MessageTree {
  const entries: [string, unknown][] = Object.entries(source).map(
    ([key, sourceValue]) => {
      const path = `${prefix}${key}`;
      if (!Object.hasOwn(target, key)) {
        if (isTree(sourceValue)) {
          return [key, fillTree(sourceValue, {}, `${path}.`, filled)];
        }
        filled.push(path);
        return [key, sourceValue];
      }
      const targetValue = target[key];
      if (isTree(sourceValue) && isTree(targetValue)) {
        return [key, fillTree(sourceValue, targetValue, `${path}.`, filled)];
      }
      return [key, targetValue];
    },
  );
  const targetOnly = Object.entries(target).filter(
    ([key]) => !Object.hasOwn(source, key),
  );
  return Object.fromEntries([...entries, ...targetOnly]);
}

export function fillMessages(
  source: unknown,
  target: unknown,
): { messages: Record<string, unknown>; filled: string[] } {
  const filled: string[] = [];
  const messages = fillTree(
    isTree(source) ? source : {},
    isTree(target) ? target : {},
    "",
    filled,
  );
  return { messages, filled };
}
