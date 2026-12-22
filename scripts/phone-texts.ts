/**
 * The texts that the page of the phone brings: of all texts of Promptline, which are a
 * large part of its page, only those that its code names. scripts/bundle.mjs bundles the
 * page with them, and test/phone-texts.test.ts holds that none is missing.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { build, type Plugin } from "esbuild";
import { MESSAGES } from "../src/shared/i18n.ts";

const ROOT = path.join(import.meta.dirname, "..");
const TEXTS = /[\\/]i18n\.ts$/;

/** The page of the phone, and its view in 3D, which takes its texts from the page. */
const ENTRIES = [
  "src/renderer/phone/index.ts",
  "src/renderer/model3d/index.ts",
];

/**
 * The keys that code names: whole, or by their beginning, as in `guide.${kind}`, which
 * may be any that begin so.
 */
export function namedKeys(code: string, keys: readonly string[]): string[] {
  const begun = [
    ...code.matchAll(
      /`([a-zA-Z][\w-]*\.[\w.-]*)\$\{|["']([a-zA-Z][\w-]*\.(?:[\w-]+\.)*)["']/g,
    ),
  ].map(([, template, literal]) => (template ?? literal) as string);
  return keys.filter(
    (key) =>
      code.includes(`"${key}"`) || begun.some((each) => key.startsWith(each)),
  );
}

/** The keys that the code of the phone names, once what it doesn't run is gone from it. */
export async function phoneKeys(): Promise<string[]> {
  const { outputFiles } = await build({
    absWorkingDir: ROOT,
    entryPoints: ENTRIES,
    outdir: "phone",
    write: false,
    bundle: true,
    format: "esm",
    platform: "browser",
    plugins: [
      {
        name: "texts-outside",
        setup(bundler) {
          bundler.onResolve({ filter: TEXTS }, ({ path: asked }) => ({
            path: asked,
            external: true,
          }));
        },
      },
    ],
  });
  // What the module of the texts itself says with them, such as the name of a plate.
  return namedKeys(
    [...outputFiles.map((file) => file.text), textsWith([])].join("\n"),
    Object.keys(MESSAGES.en),
  );
}

/** The module of the texts with these keys alone, in both languages. */
export function textsWith(keys: readonly string[]): string {
  const source = readFileSync(
    path.join(ROOT, "src", "shared", "i18n.ts"),
    "utf8",
  );
  const table = (locale: "en" | "de") =>
    JSON.stringify(
      Object.fromEntries(
        keys.map((key) => [
          key,
          MESSAGES[locale][key as keyof typeof MESSAGES.en],
        ]),
      ),
    );
  const cut = source
    .replace(
      /^const EN = \{$[\s\S]*?^\} as const;$/m,
      () => `const EN = ${table("en")} as const;`,
    )
    .replace(
      /^const DE\b[^=]*= \{$[\s\S]*?^\};$/m,
      () => `const DE = ${table("de")};`,
    );
  if (cut.length > source.length / 2) {
    throw new Error(
      "The tables of src/shared/i18n.ts are not where they were.",
    );
  }
  return cut;
}

/** The plugin that bundles the page of the phone with its own texts alone. */
export async function phoneTexts(): Promise<Plugin> {
  const contents = textsWith(await phoneKeys());
  return {
    name: "phone-texts",
    setup(bundler) {
      bundler.onLoad({ filter: TEXTS }, () => ({ contents, loader: "ts" }));
    },
  };
}
