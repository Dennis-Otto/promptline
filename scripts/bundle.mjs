// Bundles the page with esbuild after tsc: dist/renderer/index.js with the packages that
// it imports, such as CanvasKit, which a page can't load from node_modules, and the
// WebAssembly of CanvasKit beside it, which app://bundle/ serves.
import { copyFileSync, mkdirSync } from "node:fs";
import { build } from "esbuild";

await build({
  entryPoints: ["src/renderer/index.ts"],
  outfile: "dist/renderer/index.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "chrome140",
  // CanvasKit names these for Node only, where the page never runs it.
  external: ["fs", "path"],
  // The name under which the page imports CanvasKit, whose interface
  // src/renderer/canvas/kit.ts describes, so that tsc never reads the types of
  // canvaskit-wasm, which clash with those of the DOM.
  alias: { canvaskit: "canvaskit-wasm" },
  logLevel: "warning",
});
copyFileSync(
  "node_modules/canvaskit-wasm/bin/canvaskit.wasm",
  "dist/renderer/canvaskit.wasm",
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
