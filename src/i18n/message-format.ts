import IntlMessageFormat from "intl-messageformat";

type MessageElement = ReturnType<IntlMessageFormat["getAst"]>[number];

const LITERAL_TYPE = 0;
const POUND_TYPE = 7;

function collectArguments(
  elements: readonly MessageElement[],
  names: Set<string>,
): void {
  for (const element of elements) {
    if (
      element.type !== LITERAL_TYPE &&
      element.type !== POUND_TYPE &&
      "value" in element
    ) {
      names.add(element.value);
    }
    if ("options" in element) {
      for (const option of Object.values(element.options)) {
        collectArguments(option.value, names);
      }
    }
    if ("children" in element) {
      collectArguments(element.children, names);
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

export function messageArguments(message: string): string[] | null {
  const ast = parse(message);
  if (ast === null) {
    return null;
  }
  const names = new Set<string>();
  collectArguments(ast, names);
  return [...names].sort();
}
