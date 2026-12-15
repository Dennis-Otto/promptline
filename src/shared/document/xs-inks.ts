/**
 * The inks of a print pass in a project of xTool Studio for the O1, as xTool Studio
 * keeps them in the values of a profile, so that the user changes nothing there: its
 * `inkMode`, the letters in the order they print (C colour, W white, V varnish); raised
 * white or varnish by `isRaised` and how high (`printThickness`, mm); the finish of the
 * varnish (`glossType`); the white made smaller (`whiteEdgeReduction`, mm); and a
 * relief by its own processing, from a depth map that lies on its picture (`depthImg`),
 * white high. xTool doesn't document the format; this is what its O1 extension reads.
 */
import type { Finish, PrintPass } from "./print-passes.ts";
import { RAISED_THICKNESS, RELIEF_THICKNESS } from "./print-passes.ts";

/** How xTool Studio names the finish of varnish. */
export const GLOSS_TYPES: Readonly<Record<Finish, string>> = {
  gloss: "mirrorSurface",
  matte: "sandBlasting",
  gold: "goldStamping",
};

/** How xTool Studio processes a picture of a relief, which a depth map makes high. */
export const RELIEF_PRINT = "BITMAP_RELIEF_PRINT";

/** The processing of a picture of a pass: a relief, or a print as any. */
export function inkProcessing(pass: PrintPass): string {
  return pass.ink === "relief" ? RELIEF_PRINT : "BITMAP_PRINT";
}

/** The white of a pass made smaller, where it chokes it. */
function choked(pass: PrintPass): Record<string, unknown> {
  return pass.choke === undefined ? {} : { whiteEdgeReduction: pass.choke };
}

/** The finish of its varnish, matte unless set; gold foil's varnish grows a little, as xTool Studio offers. */
function finished(pass: PrintPass): Record<string, unknown> {
  const finish = pass.finish ?? "matte";
  return {
    glossType: GLOSS_TYPES[finish],
    ...(finish === "gold" ? { isDilateGoldStampingEdge: true } : {}),
  };
}

/**
 * The values of a profile of xTool Studio that print a pass, over those that a print of
 * the O1 starts with.
 */
export function inkValues(
  pass: PrintPass,
  invertedDepth = false,
): Record<string, unknown> {
  const raised = (fallback: number) => ({
    isRaised: true,
    printThickness: pass.thickness ?? fallback,
  });
  switch (pass.ink) {
    case "color":
      return { inkMode: "C" };
    case "color-white":
      return { inkMode: "WC", ...choked(pass) };
    case "white":
      return { inkMode: "W", ...choked(pass) };
    case "varnish":
      return { inkMode: "V", ...finished(pass) };
    case "raised-white":
      return { inkMode: "W", ...raised(RAISED_THICKNESS), ...choked(pass) };
    case "raised-varnish":
      return { inkMode: "V", ...raised(RAISED_THICKNESS), ...finished(pass) };
    case "relief":
      return {
        inkMode: "WC",
        printThickness: pass.thickness ?? RELIEF_THICKNESS,
        smoothness: 1,
        inverted: invertedDepth,
        ...choked(pass),
      };
  }
}

/** What tells two passes apart for xTool Studio, which a profile of their own each takes. */
export function inkKey(pass: PrintPass | undefined): string {
  return pass ? JSON.stringify(inkValues(pass)) : "";
}
