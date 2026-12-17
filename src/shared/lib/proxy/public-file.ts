function decodePathname(pathname: string): string | undefined {
  try {
    return decodeURIComponent(pathname);
  } catch (error) {
    if (error instanceof URIError) {
      return undefined;
    }
    throw error;
  }
}

export function isPublicFile(
  pathname: string,
  files: ReadonlySet<string>,
  onDisk?: (path: string) => boolean,
): boolean {
  const decoded = decodePathname(pathname);
  if (decoded === undefined) {
    return false;
  }
  if (files.has(decoded)) {
    return true;
  }
  return onDisk?.(decoded) ?? false;
}
