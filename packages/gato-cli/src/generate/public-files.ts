import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { compareCodePoint } from "../compare.js";
import { generatedHeader } from "./registry.js";

function isOsJunkFile(name: string): boolean {
  return name === ".DS_Store" || name === "Thumbs.db";
}

async function walk(directory: string, urlPrefix: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true }).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") {
        return [];
      }
      throw error;
    },
  );
  const paths: string[] = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      paths.push(
        ...(await walk(
          join(directory, entry.name),
          `${urlPrefix}/${entry.name}`,
        )),
      );
    } else if (!isOsJunkFile(entry.name)) {
      paths.push(`${urlPrefix}/${entry.name}`);
    }
  }
  return paths;
}

export async function listPublicFiles(projectDir: string): Promise<string[]> {
  const paths = await walk(join(projectDir, "public"), "");
  return paths.sort(compareCodePoint);
}

export function renderPublicFiles(paths: readonly string[]): string {
  const entries = paths.map((path) => JSON.stringify(path)).join(", ");
  return `${generatedHeader()}\nexport const publicFiles: ReadonlySet<string> = new Set([${entries}]);\n`;
}
