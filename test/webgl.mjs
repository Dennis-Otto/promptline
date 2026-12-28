/**
 * Whether the page draws in 3D: a system without WebGL, as a server of the CI without a
 * graphics card, shows none of it, and the steps of the end-to-end test check what the
 * app says there instead.
 */
export const hasWebgl = (page) =>
  page.evaluate(() =>
    Boolean(document.createElement("canvas").getContext("webgl2")),
  );
