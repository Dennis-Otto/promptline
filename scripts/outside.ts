/**
 * What the bundles of the main process leave outside: Electron, and the packages that
 * the app loads from its archive, as they find files of their own beside them. The
 * installers carry these, with what they need, and no other package
 * (electron-builder.yml), which test/packed.test.ts holds.
 */
import type { Plugin } from "esbuild";

/**
 * Electron, the updater, which loads only once the app looks for an update, and the
 * packages that find files of their own beside them, such as WebAssembly.
 */
export const OUTSIDE = [
  "electron",
  "electron-updater",
  "@salusoft89/planegcs",
  "pdfjs-dist",
];

/** The plugin that leaves them outside of a bundle. */
export const outside: Plugin = {
  name: "outside",
  setup(bundler) {
    bundler.onResolve({ filter: /^[^./]/ }, ({ path }) =>
      OUTSIDE.some((name) => path === name || path.startsWith(`${name}/`))
        ? { path, external: true }
        : undefined,
    );
  },
};
