/**
 * What the check finds about the tools of the C1, apart from the check itself: a tool
 * that fills, which fills closed shapes only, given open lines; a text of an outline
 * font for the pen, the foil or the embossing tip to follow, which draws each letter
 * twice, round its edge; a tool that xTool Studio doesn't offer for the C1 yet; a note
 * of each layer of a material ironed onto fabric; and a picture on transfer paper for
 * light fabric that can't be mirrored by its pixels.
 */
import { C1_TOOL_INFO, type C1Tool, c1ToolOf } from "./c1-tools.ts";
import { polylines } from "./dxf.ts";
import { mirrorable } from "./mirror-pixels.ts";
import type { Document, DrawObject, Id, Process } from "./model.ts";
import { isSingleLine, SINGLE_LINE_FAMILIES } from "./single-line.ts";

/** The kinds of what the check finds about the tools of the C1. */
export type C1FindingKind =
  "fill-open" | "pen-outline" | "tool-unlisted" | "iron-on" | "iron-on-picture";

/** One thing that the check finds: its kind, its objects and the layer that it is about. */
export interface C1Item {
  readonly kind: C1FindingKind;
  readonly ids: readonly Id[];
  readonly layer: Id;
}

/**
 * The objects of a layer that its tool of the C1 runs: those of its process, which some
 * say themselves, as the panels of a box do, and no helper, which nothing makes.
 */
function runBy(
  document: Document,
  layer: { readonly process: Process; readonly objects: readonly Id[] },
): DrawObject[] {
  return layer.objects
    .map((id) => document.objects[id] as DrawObject)
    .filter(
      ({ process, helper }) =>
        !helper && (process === null || process === layer.process),
    );
}

/**
 * What the check finds about the tools of the C1 on the layers that show, among the
 * objects that `onC1` says the C1 makes, each of the process of its layer.
 */
export function c1Items(
  document: Document,
  onC1: (object: DrawObject) => boolean,
): C1Item[] {
  const items: C1Item[] = [];
  for (const layer of document.layers.filter((each) => each.visible)) {
    const tool = c1ToolOf(layer);
    const objects = runBy(document, layer).filter(onC1);
    if (!tool || objects.length === 0) {
      continue;
    }
    const info = C1_TOOL_INFO[tool];
    const add = (kind: C1FindingKind, ids: readonly Id[]) => {
      if (ids.length > 0) {
        items.push({ kind, ids, layer: layer.id });
      }
    };
    if (info.fills && tool !== "print") {
      add(
        "fill-open",
        objects
          .filter((object) =>
            (polylines(object) ?? []).some((line) => !line.closed),
          )
          .map((object) => object.id),
      );
    }
    if (!info.fills && ["emboss", "foil", "pen"].includes(info.family)) {
      add(
        "pen-outline",
        objects
          .filter(
            (object) =>
              object.kind === "text" && !isSingleLine(object.fontFamily),
          )
          .map((object) => object.id),
      );
    }
    if (!info.listed) {
      add(
        "tool-unlisted",
        objects.map((object) => object.id),
      );
    }
    if (layer.ironOn) {
      add(
        "iron-on",
        objects.map((object) => object.id),
      );
    }
    // A picture that isn't a PNG can't be turned by its pixels for paper laid face down.
    if (layer.ironOn === "light-paper") {
      add(
        "iron-on-picture",
        objects
          .filter(
            (object) => object.kind === "image" && !mirrorable(object.src),
          )
          .map((object) => object.id),
      );
    }
  }
  return items;
}

/**
 * Why a tool of the C1 doesn't take what a layer holds, as the chat is refused: a tool
 * that fills given open lines, which it can't fill, and a tool that follows lines given
 * a text of an outline font, which it draws twice, round the edge of each letter.
 * Null where it takes all of it.
 */
export function c1ToolRefusal(
  document: Document,
  layer: {
    readonly name: string;
    readonly process: Process;
    readonly objects: readonly Id[];
  },
  tool: C1Tool,
): string | null {
  const info = C1_TOOL_INFO[tool];
  const objects = runBy(document, layer);
  const names = (list: readonly DrawObject[]) =>
    list
      .slice(0, 5)
      .map((object) => object.name)
      .join(", ");
  if (info.fills && tool !== "print") {
    const open = objects.filter((object) =>
      (polylines(object) ?? []).some((line) => !line.closed),
    );
    if (open.length > 0) {
      return `The ${tool} fills closed shapes only, and ${layer.name} holds ${open.length} open path(s): ${names(open)}. Close them, move them to a layer whose tool follows lines, or take the tool that follows them.`;
    }
  }
  if (!info.fills && ["emboss", "foil", "pen"].includes(info.family)) {
    const outlined = objects.filter(
      (object) => object.kind === "text" && !isSingleLine(object.fontFamily),
    );
    if (outlined.length > 0) {
      return `The ${tool} follows lines, and ${layer.name} holds ${outlined.length} text(s) in an outline font: ${names(outlined)}. It would draw each letter twice, round its edge. Give them a single-line font (${SINGLE_LINE_FAMILIES.join(", ")}) with update_object, or take the tool that fills, ${tool.replace("-line", "-fill")}.`;
    }
  }
  return null;
}
