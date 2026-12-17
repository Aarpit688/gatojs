const FEATURE_GLOB = /^src\/features\/([^/*]+)\//;

export function featureNameFromGlob(glob: string): string | undefined {
  const name = FEATURE_GLOB.exec(glob)?.[1];
  if (name === undefined || name === "." || name === "..") {
    return undefined;
  }
  return name;
}
