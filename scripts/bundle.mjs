// Bundles the page with esbuild after tsc: dist/renderer/index.js with the packages that
// it imports, such as CanvasKit, which a page can't load from node_modules, and the
// WebAssembly of CanvasKit beside it, which app://bundle/ serves.
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { build as bundle } from "esbuild";
import { licenseTexts, packagesOf } from "./licenses.ts";
import { outside } from "./outside.ts";
import { phoneTexts } from "./phone-texts.ts";

/** The packages of which a bundle or a copy holds a part, whose licenses go along. */
const packages = new Set([
  "@fontsource/inter",
  "lucide-static",
  "onnxruntime-web",
  "tesseract.js",
  "tesseract.js-core",
]);
/** Bundles as esbuild does, and keeps in mind the packages that went in. */
const build = async (options) => {
  const { metafile } = await bundle({ metafile: true, ...options });
  for (const name of packagesOf(metafile)) {
    packages.add(name);
  }
};

// What the page imports only once it needs it, such as the sheets that the user opens
// rarely (src/renderer/later.ts), comes in chunks of its own beside it, which the page
// fetches the first time; the chunks of an earlier build go first.
rmSync("dist/renderer/chunks", { recursive: true, force: true });
await build({
  entryPoints: { index: "src/renderer/index.ts" },
  outdir: "dist/renderer",
  splitting: true,
  chunkNames: "chunks/[name]-[hash]",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "chrome140",
  // CanvasKit and planegcs name these for Node only, where the page never runs them.
  external: ["fs", "path", "node:module"],
  // The name under which the page imports CanvasKit, whose interface
  // src/renderer/canvas/kit.ts describes, so that tsc never reads the types of
  // canvaskit-wasm, which clash with those of the DOM.
  alias: { canvaskit: "canvaskit-wasm" },
  logLevel: "warning",
});
// The page of the window that asks before the X1 moves its head, a module of its own.
await build({
  entryPoints: ["src/renderer/confirm/index.ts"],
  outfile: "dist/renderer/confirm.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "chrome140",
  logLevel: "warning",
});
// The page of the phone, which the app serves in the home network, with the texts that it
// names alone, of all texts of Promptline: docs/phone.md.
await build({
  plugins: [await phoneTexts()],
  entryPoints: ["src/renderer/phone/index.ts"],
  outfile: "dist/renderer/phone/phone.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  // The browsers of phones of a few years ago: Safari 16 and Chrome 110.
  target: ["safari16", "chrome110"],
  minify: true,
  logLevel: "warning",
});
// The 3D view of the phone, three.js with it, a module of its own beside phone.js,
// which the page loads only when it opens; the window takes the same code as a chunk.
await build({
  entryPoints: ["src/renderer/model3d/index.ts"],
  outfile: "dist/renderer/phone/model3d.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: ["safari16", "chrome110"],
  minify: true,
  logLevel: "warning",
});
// The worker that makes the meshes of the parts of the 3D view off the page, a script of
// its own for the window, and for the phone beside model3d.js: with the core of three.js
// alone, as it draws nothing.
await build({
  entryPoints: ["src/renderer/mesher/index.ts"],
  outfile: "dist/renderer/mesher.js",
  alias: { three: "three/src/Three.Core.js" },
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome140",
  logLevel: "warning",
});
await build({
  entryPoints: ["src/renderer/mesher/index.ts"],
  outfile: "dist/renderer/phone/mesher.js",
  alias: { three: "three/src/Three.Core.js" },
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["safari16", "chrome110"],
  minify: true,
  logLevel: "warning",
});
// The worker that engraves the dots of a picture off the page, a script of its own.
await build({
  entryPoints: ["src/renderer/dither/index.ts"],
  outfile: "dist/renderer/dither.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome140",
  logLevel: "warning",
});
// The worker that checks a design for the machine off the page, a script of its own.
await build({
  entryPoints: ["src/renderer/check/index.ts"],
  outfile: "dist/renderer/check.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome140",
  logLevel: "warning",
});
// The worker that counts how many more of the selected part fit, off the page.
await build({
  entryPoints: ["src/renderer/fits/index.ts"],
  outfile: "dist/renderer/fits.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome140",
  logLevel: "warning",
});
// The worker that makes paths smooth off the page.
await build({
  entryPoints: ["src/renderer/smooth/index.ts"],
  outfile: "dist/renderer/smooth.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome140",
  logLevel: "warning",
});
// The workers that combine shapes off the page, a script of their own with CanvasKit,
// which loads its WebAssembly from beside it, as the page does.
await build({
  entryPoints: ["src/renderer/combine/index.ts"],
  outfile: "dist/renderer/combine.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome140",
  external: ["fs", "path", "node:module"],
  alias: { canvaskit: "canvaskit-wasm" },
  logLevel: "warning",
});
// The worker that draws the picture of the artboard for an export off the page, a
// script of its own with CanvasKit, the build that the page has, which loads its
// WebAssembly from beside it, as the page does.
await build({
  entryPoints: ["src/renderer/raster/index.ts"],
  outfile: "dist/renderer/raster.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome140",
  external: ["fs", "path", "node:module"],
  alias: { canvaskit: "canvaskit-wasm" },
  logLevel: "warning",
});
// The worker that decodes the live video of the X1 and draws it, a script of its own.
await build({
  entryPoints: ["src/renderer/live/index.ts"],
  outfile: "dist/renderer/live.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome140",
  logLevel: "warning",
});
// The worker that estimates depth maps off the page with ONNX Runtime Web, a script of
// its own; the glue of its WebAssembly comes in the bundle, which looks for the
// WebAssembly itself beside the script, so import.meta.url is the script's address.
await build({
  entryPoints: ["src/renderer/depth/index.ts"],
  outfile: "dist/renderer/depth-worker.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome140",
  define: { "import.meta.url": "self.location.href" },
  minify: true,
  logLevel: "warning",
});
// The worker that makes pictures another size and encodes them off the page, for the
// pictures kept at 500 pixels per inch.
await build({
  entryPoints: ["src/renderer/resize/index.ts"],
  outfile: "dist/renderer/resize-worker.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome140",
  minify: true,
  logLevel: "warning",
});
// The worker of the work on pictures, off the page: CanvasKit of its own, which loads
// its WebAssembly from beside it, as the page does.
await build({
  entryPoints: ["src/renderer/pictures/index.ts"],
  outfile: "dist/renderer/picture-worker.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome140",
  external: ["fs", "path", "node:module"],
  alias: { canvaskit: "canvaskit-wasm" },
  define: { "import.meta.url": "self.location.href" },
  minify: true,
  logLevel: "warning",
});
// The workers of tiles that the worker of the pictures starts, each with ONNX Runtime
// Web and the model that makes pictures sharp, as the worker of depth maps has it.
await build({
  entryPoints: ["src/renderer/tiles/index.ts"],
  outfile: "dist/renderer/tile-worker.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome140",
  define: { "import.meta.url": "self.location.href" },
  minify: true,
  logLevel: "warning",
});
// The worker that makes models of 3D of pictures with TripoSR, with ONNX Runtime Web in
// its build with JSPI, which runs on the GPU through WebGPU as well as in WebAssembly;
// it loads the glue and the WebAssembly of that build from beside it.
await build({
  entryPoints: ["src/renderer/image3d/index.ts"],
  outfile: "dist/renderer/image3d-worker.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome140",
  define: { "import.meta.url": "self.location.href" },
  minify: true,
  logLevel: "warning",
});
// What the microphone hears for the dictation of the chat, in the audio thread.
await build({
  entryPoints: ["src/renderer/hearing/index.ts"],
  outfile: "dist/renderer/hearing-worklet.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome140",
  minify: true,
  logLevel: "warning",
});
for (const file of [
  "ort-wasm-simd-threaded.jspi.wasm",
  "ort-wasm-simd-threaded.jspi.mjs",
]) {
  copyFileSync(
    `node_modules/onnxruntime-web/dist/${file}`,
    `dist/renderer/${file}`,
  );
}
// The WebAssembly of ONNX Runtime Web, on one thread with SIMD, which the workers load.
copyFileSync(
  "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm",
  "dist/renderer/ort-wasm-simd-threaded.wasm",
);
// Tesseract.js, which reads the text of a picture, from the app's own files: the script
// of its worker, and its core with SIMD and the LSTM alone, its glue and the WebAssembly
// that the glue finds beside the worker, under the Apache License 2.0, whose text goes
// with them; the page imports the rest at the first text read, and the language data
// come from the folder of models.
mkdirSync("dist/renderer/tesseract", { recursive: true });
for (const [from, to] of [
  ["tesseract.js/dist/worker.min.js", "worker.min.js"],
  [
    "tesseract.js-core/tesseract-core-simd-lstm.js",
    "tesseract-core-simd-lstm.js",
  ],
  [
    "tesseract.js-core/tesseract-core-simd-lstm.wasm",
    "tesseract-core-simd-lstm.wasm",
  ],
  ["tesseract.js/LICENSE.md", "LICENSE.md"],
]) {
  copyFileSync(`node_modules/${from}`, `dist/renderer/tesseract/${to}`);
}
// The worker that nests off the main process, a script of its own, which the main
// process reads and runs as text (src/main/nesting.ts), from the app's archive too.
await build({
  entryPoints: ["src/main/nest-worker/index.ts"],
  outfile: "dist/main/nest-worker.cjs",
  bundle: true,
  format: "cjs",
  platform: "node",
  target: "node22",
  logLevel: "warning",
});
// The main process in one file, over the hundreds of modules that tsc writes, which it
// would read, resolve and link one by one before the window opens: a start a second
// sooner. Outside it stay Electron and the packages of scripts/outside.ts, which the
// installers carry.
// What the main process imports only once the window opens, such as the MCP server
// with its tools, zod and the MCP SDK (src/main/mcp/later.ts), comes in chunks of its
// own beside it; the chunks of an earlier build go first.
// The packages of CommonJS in it ask for those of Node by require, in each chunk.
const REQUIRE = {
  js: 'import { createRequire as bundleRequire } from "node:module";\nconst require = bundleRequire(import.meta.url);',
};
rmSync("dist/main/chunks", { recursive: true, force: true });
await build({
  entryPoints: { index: "src/main/index.ts" },
  outdir: "dist/main",
  splitting: true,
  chunkNames: "chunks/[name]-[hash]",
  allowOverwrite: true,
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  banner: REQUIRE,
  plugins: [outside],
  logLevel: "warning",
});
// The thread of its long work in one file too, in place of the one that tsc wrote: it
// starts without reading some 160 modules, and the installers need none of them.
await build({
  entryPoints: ["src/main/work/index.ts"],
  outfile: "dist/main/work/index.js",
  allowOverwrite: true,
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  banner: REQUIRE,
  logLevel: "warning",
});
copyFileSync(
  "node_modules/canvaskit-wasm/bin/canvaskit.wasm",
  "dist/renderer/canvaskit.wasm",
);
// The WebAssembly of planegcs, the solver of constraints, which the page loads too.
copyFileSync(
  "node_modules/@salusoft89/planegcs/dist/planegcs_dist/planegcs.wasm",
  "dist/renderer/planegcs.wasm",
);
// The font that Promptline brings, Inter, and its license, the SIL Open Font License.
mkdirSync("dist/renderer/fonts", { recursive: true });
copyFileSync(
  "node_modules/@fontsource/inter/files/inter-latin-400-normal.woff",
  "dist/renderer/fonts/Inter-Regular.woff",
);
copyFileSync(
  "node_modules/@fontsource/inter/LICENSE",
  "dist/renderer/fonts/LICENSE.txt",
);
// The icons of Lucide, which the sheet of the icons and the chat search: one file of
// [name, tags, elements] each, which the page and the main process read only once
// they first look for an icon, and the license of Lucide, ISC, beside it.
const lucide = (file) =>
  JSON.parse(readFileSync(`node_modules/lucide-static/${file}`, "utf8"));
const tags = lucide("tags.json");
writeFileSync(
  "dist/renderer/icons.json",
  JSON.stringify(
    Object.entries(lucide("icon-nodes.json")).map(([name, nodes]) => [
      name,
      tags[name] ?? [],
      nodes,
    ]),
  ),
);
copyFileSync(
  "node_modules/lucide-static/LICENSE",
  "dist/renderer/icons-LICENSE.txt",
);
// The licenses of the packages of which the app holds a part, whose folders the
// installers leave out.
writeFileSync("dist/THIRD-PARTY-LICENSES.txt", licenseTexts([...packages]));
