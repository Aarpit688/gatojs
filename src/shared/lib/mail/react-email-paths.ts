const REACT_EMAIL_PATH =
  /^src\/(app\/emails\/|features\/[^/]+\/emails\/|shared\/lib\/mail\/)/;

export function isReactEmailPath(file: string): boolean {
  return REACT_EMAIL_PATH.test(file);
}
