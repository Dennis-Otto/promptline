/**
 * The licenses of the packages of which the bundles hold a part: scripts/bundle.mjs
 * writes them into dist/THIRD-PARTY-LICENSES.txt, which the installers carry, as they
 * leave out the folders of these packages, in which their licenses lie.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Metafile } from "esbuild";

const MODULES = path.join(import.meta.dirname, "..", "node_modules");

/** The package that a file of node_modules belongs to; null for a file of the project. */
export function packageOf(file: string): string | null {
  return (
    /.*node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(
      file.replaceAll("\\", "/"),
    )?.[1] ?? null
  );
}

/** The packages whose code a bundle holds, once what it doesn't run is gone from it. */
export function packagesOf({ outputs }: Pick<Metafile, "outputs">): string[] {
  const names = Object.values(outputs)
    .flatMap(({ inputs }) => Object.entries(inputs))
    .filter(([, { bytesInOutput }]) => bytesInOutput > 0)
    .map(([file]) => packageOf(file));
  return [...new Set(names)].filter((name) => name !== null).sort();
}

/** The name, the version and the license of each package, with the text of its license. */
export function licenseTexts(
  names: readonly string[],
  modules = MODULES,
): string {
  return [...names]
    .sort()
    .map((name) => {
      const folder = path.join(modules, name);
      const { version, license, author, homepage, repository } = JSON.parse(
        readFileSync(path.join(folder, "package.json"), "utf8"),
      ) as {
        version: string;
        license?: string;
        author?: string | { name: string };
        homepage?: string;
        repository?: string | { url: string };
      };
      const texts = readdirSync(folder)
        .filter((file) => /^(licen[cs]e|notice|copying)/i.test(file))
        .sort()
        .map((file) => readFileSync(path.join(folder, file), "utf8").trim());
      if (!license) {
        throw new Error(`The package ${name} names no license.`);
      }
      // A package that brings no text of its license: who made it, and where it is.
      const made = [
        typeof author === "string" ? author : author?.name,
        homepage ??
          (typeof repository === "string" ? repository : repository?.url),
      ].filter((line) => line !== undefined);
      return [
        `${name} ${version} (${license})`,
        ...(texts.length > 0 ? texts : [made.join("\n")]),
      ].join("\n\n");
    })
    .join(`\n\n${"-".repeat(80)}\n\n`)
    .concat("\n");
}
