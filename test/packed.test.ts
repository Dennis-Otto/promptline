// What the installers carry, by the list of electron-builder.yml as electron-builder
// itself reads it: each package that the app loads from its archive, with what it needs,
// and none of those whose parts the bundles hold.
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { builtinModules, createRequire } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { build } from "esbuild";
import { licenseTexts, packageOf, packagesOf } from "../scripts/licenses.ts";
import { OUTSIDE, outside } from "../scripts/outside.ts";
import { FONT_FILE } from "../src/main/font.ts";
import { tempFolder } from "./temp.ts";

const ROOT = path.join(import.meta.dirname, "..");
const MODULES = path.join(ROOT, "node_modules");
const json = (...file: string[]) =>
  JSON.parse(readFileSync(path.join(ROOT, ...file), "utf8"));

/** Whether electron-builder takes a file of the project or of a package into the archive. */
function taken(): (file: string) => boolean {
  const builder = createRequire(
    createRequire(path.join(ROOT, "package.json")).resolve(
      "electron-builder/package.json",
    ),
  );
  const matchers = builder("app-builder-lib/out/fileMatcher.js");
  const yaml = createRequire(builder.resolve("app-builder-lib/package.json"))(
    "js-yaml",
  );
  const packager = {
    config: yaml.load(
      readFileSync(path.join(ROOT, "electron-builder.yml"), "utf8"),
    ),
    debugLogger: { isEnabled: false },
    projectDir: ROOT,
    buildResourcesDir: "build",
  };
  const same = (name: string) => name;
  const packages = matchers
    .getNodeModuleFileMatcher(ROOT, ROOT, same, {}, packager)
    .createFilter();
  const own = matchers
    .getMainFileMatchers(
      ROOT,
      ROOT,
      same,
      {},
      { info: packager },
      path.join(ROOT, "release"),
      false,
    )[0]
    .createFilter();
  return (file) =>
    (file.startsWith("node_modules/") ? packages : own)(path.join(ROOT, file), {
      isDirectory: () => false,
    });
}

describe("the installer for macOS", () => {
  it("says what the microphone is for, and lets the app and its helpers hear it", () => {
    const config = readFileSync(
      path.join(ROOT, "electron-builder.yml"),
      "utf8",
    );
    assert.match(config, /NSMicrophoneUsageDescription: \S/);
    const files = [
      ...config.matchAll(/^ {2}(entitlements|entitlementsInherit): (\S+)$/gm),
    ];
    assert.deepEqual(
      files.map((each) => each[1]),
      ["entitlements", "entitlementsInherit"],
    );
    for (const [, , file] of files) {
      const allowed = readFileSync(path.join(ROOT, file as string), "utf8");
      for (const each of [
        "cs.allow-jit",
        "cs.allow-unsigned-executable-memory",
        "cs.disable-library-validation",
        "device.audio-input",
      ]) {
        assert.ok(
          allowed.includes(
            `<key>com.apple.security.${each}</key>\n    <true/>`,
          ),
          each,
        );
      }
      assert.ok(!allowed.includes("device.camera"));
    }
  });
});

/** What the main process and its threads load besides their own code, by package. */
async function loaded(): Promise<Set<string>> {
  const names = new Set<string>();
  for (const [entry, plugins] of [
    ["src/main/index.ts", [outside]],
    ["src/main/work/index.ts", []],
    ["src/main/nest-worker/index.ts", []],
  ] as const) {
    const { metafile } = await build({
      absWorkingDir: ROOT,
      entryPoints: [entry],
      plugins: [...plugins],
      write: false,
      bundle: true,
      metafile: true,
      format: "esm",
      platform: "node",
      logLevel: "silent",
    });
    for (const { imports } of Object.values(metafile.inputs)) {
      for (const { path: asked, external } of imports) {
        if (external && !builtinModules.includes(asked.replace("node:", ""))) {
          names.add(packageOf(`node_modules/${asked}/`) as string);
        }
      }
    }
  }
  // A file of its package that the main process reads by its path.
  names.add(packageOf(`node_modules/${FONT_FILE}`) as string);
  names.delete("electron");
  // Each with the packages that it needs itself.
  for (const name of names) {
    for (const needed of Object.keys(
      json("node_modules", name, "package.json").dependencies ?? {},
    )) {
      names.add(needed);
    }
  }
  return names;
}

describe("the installers", () => {
  it("carry the packages that the app loads, with what they need, and no other", async () => {
    const takes = taken();
    const wanted = await loaded();
    assert.ok(
      [...OUTSIDE].every((name) => name === "electron" || wanted.has(name)),
    );
    const packages = Object.entries(json("package-lock.json").packages)
      .filter(([, each]) => !(each as { dev?: boolean }).dev)
      .map(([folder]) => folder)
      .filter((folder) => /^node_modules\/(@[^/]+\/)?[^/]+$/.test(folder));
    assert.ok(packages.length > 50);
    for (const folder of packages) {
      const name = folder.slice("node_modules/".length);
      if (wanted.has(name)) {
        const { main } = json(folder, "package.json");
        // Of these two only the parts of the next test go along.
        const parts = ["pdfjs-dist", "@fontsource/inter"].includes(name);
        for (const file of ["package.json", parts ? null : main]) {
          assert.ok(
            !file || takes(path.posix.join(folder, file)),
            `${folder}/${file} stays out, which the app loads.`,
          );
        }
      } else {
        for (const file of ["package.json", "index.js", "dist/index.js"]) {
          assert.ok(
            !takes(`${folder}/${file}`),
            `${folder} goes along, which nothing loads.`,
          );
        }
      }
    }
  });

  it("carry the parts of pdf.js and of the font that the app reads by their paths", () => {
    const takes = taken();
    for (const file of [
      FONT_FILE,
      "@fontsource/inter/LICENSE",
      "pdfjs-dist/package.json",
      "pdfjs-dist/legacy/build/pdf.mjs",
      "pdfjs-dist/legacy/build/pdf.worker.mjs",
      "pdfjs-dist/cmaps/78-H.bcmap",
      ...readdirSync(path.join(MODULES, "pdfjs-dist", "wasm")).map(
        (each) => `pdfjs-dist/wasm/${each}`,
      ),
      "@salusoft89/planegcs/dist/planegcs_dist/planegcs.wasm",
    ]) {
      assert.ok(takes(`node_modules/${file}`), file);
    }
    assert.ok(
      !takes(
        "node_modules/@fontsource/inter/files/inter-latin-700-normal.woff",
      ),
    );
    assert.ok(!takes("node_modules/@fontsource/inter/index.css"));
  });

  it("carry the bundles of the app, not the files that they were made of", () => {
    const takes = taken();
    for (const [file, goes] of [
      ["dist/main/index.js", true],
      ["dist/main/chunks/later-ABC.js", true],
      ["dist/main/nest-worker.cjs", true],
      ["dist/main/work/index.js", true],
      ["dist/preload/index.cjs", true],
      ["dist/renderer/index.js", true],
      ["dist/renderer/tesseract/worker.min.js", true],
      ["dist/renderer/phone/phone.js", true],
      ["dist/examples/Promptline.promptline", true],
      ["dist/THIRD-PARTY-LICENSES.txt", true],
      ["package.json", true],
      ["dist/main/app.js", false],
      ["dist/main/mcp/tools.js", false],
      ["dist/main/work/thread.js", false],
      ["dist/shared/i18n.js", false],
    ] as const) {
      assert.equal(takes(file), goes, file);
    }
  });
});

describe("the licenses of what the app is bundled from", () => {
  it("name each package of which a bundle holds a part", async () => {
    assert.equal(packageOf("src/main/app.ts"), null);
    assert.equal(packageOf("..\\x\\node_modules\\three\\build\\a.js"), "three");
    assert.equal(packageOf("node_modules/a/node_modules/@b/c/d.js"), "@b/c");
    assert.deepEqual(
      packagesOf({
        outputs: {
          "a.js": {
            inputs: {
              "node_modules/three/a.js": { bytesInOutput: 5 },
              "node_modules/zod/b.js": { bytesInOutput: 0 },
              "src/main/app.ts": { bytesInOutput: 9 },
            },
          } as never,
        },
      }),
      ["three"],
    );
    const { metafile } = await build({
      absWorkingDir: ROOT,
      entryPoints: ["src/main/work/index.ts"],
      write: false,
      bundle: true,
      metafile: true,
      platform: "node",
    });
    assert.deepEqual(packagesOf(metafile), ["fflate", "gifenc", "opentype.js"]);
  });

  it("give the text of each, or who made it and where", () => {
    const texts = licenseTexts(["qrcode-generator", "fflate"]);
    assert.match(
      texts,
      /^fflate \S+ \(MIT\)\n\nMIT License\n\nCopyright \(c\)/,
    );
    assert.match(
      texts,
      /-{80}\n\nqrcode-generator \S+ \(MIT\)\n\nKazuhiko Arase\n/,
    );
    const modules = tempFolder("promptline-licenses-");
    const folder = path.join(modules, "bare");
    mkdirSync(folder);
    writeFileSync(path.join(folder, "package.json"), '{"version":"1.0.0"}');
    assert.throws(() => licenseTexts(["bare"], modules), /names no license/);
  });
});
