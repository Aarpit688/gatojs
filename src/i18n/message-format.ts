import IntlMessageFormat from "intl-messageformat";

type MessageElement = ReturnType<IntlMessageFormat["getAst"]>[number];

const LITERAL_TYPE = 0;
const POUND_TYPE = 7;
const TAG_TYPE = 8;

type MessagePlaceholders = {
  arguments: Set<string>;
  tags: Set<string>;
};

function collectPlaceholders(
  elements: readonly MessageElement[],
  found: MessagePlaceholders,
): void {
  for (const element of elements) {
    if (element.type === TAG_TYPE) {
      found.tags.add(element.value);
    } else if (
      element.type !== LITERAL_TYPE &&
      element.type !== POUND_TYPE &&
      "value" in element
    ) {
      found.arguments.add(element.value);
    }
    if ("options" in element) {
      for (const option of Object.values(element.options)) {
        collectPlaceholders(option.value, found);
      }
    }
    if ("children" in element) {
      collectPlaceholders(element.children, found);
    }
  }
}

function parse(message: string): MessageElement[] | null {
  try {
    return new IntlMessageFormat(message, "en").getAst();
  } catch (error) {
    if (error instanceof Error) {
      return null;
    }
    throw error;
  }
}

function placeholdersOf(message: string): MessagePlaceholders | null {
  const ast = parse(message);
  if (ast === null) {
    return null;
  }
  const found: MessagePlaceholders = { arguments: new Set(), tags: new Set() };
  collectPlaceholders(ast, found);
  return found;
}

export function messageArguments(message: string): string[] | null {
  const found = placeholdersOf(message);
  return found === null ? null : [...found.arguments].sort();
}

export function messagePlaceholders(message: string): string[] | null {
  const found = placeholdersOf(message);
  if (found === null) {
    return null;
  }
  return [
    ...[...found.arguments].sort().map((name) => `{${name}}`),
    ...[...found.tags].sort().map((name) => `<${name}>`),
  ];
}
