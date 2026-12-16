export function isHttpsUrlOrRootPath(value: string): boolean {
  const isHttps = value.startsWith("https://");
  const isRootPath = value.startsWith("/") && !value.startsWith("//");
  return isHttps || isRootPath;
}
