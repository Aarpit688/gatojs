const SINGLE_ADDRESS =
  /^[^\s@<>,;:"()\\]+@[^\s@<>,;:"()\\]+\.[^\s@<>,;:"()\\]+$/;
const LINE_BREAK = /[\r\n]/;

export function isSingleAddress(value: string): boolean {
  return !value.includes("\0") && SINGLE_ADDRESS.test(value);
}

export function hasHeaderBreak(value: string): boolean {
  return LINE_BREAK.test(value);
}
