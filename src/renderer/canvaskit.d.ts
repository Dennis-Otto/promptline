// CanvasKit, which scripts/bundle.mjs bundles under this name from canvaskit-wasm, with
// the part of its interface that canvas/kit.ts describes.
declare module "canvaskit" {
  export default function CanvasKitInit(options: {
    locateFile(file: string): string;
  }): Promise<import("./canvas/kit.ts").CanvasKit>;
}
