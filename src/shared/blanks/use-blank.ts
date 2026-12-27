/**
 * A blank taken for a drawing, and a drawing kept as a blank: the step that lays the
 * artboard onto a blank of the shelf, with its machine, its material and its price, and the
 * other way round, what the drawing is set to now as a blank to keep. Plain functions, so
 * that the window and the chat do the same.
 */
import { zoneArea } from "../document/bed.ts";
import { cupOf } from "../document/cup.ts";
import {
  type BlankKind,
  type BlankShape,
  blankOn,
  type DocumentBlank,
} from "../document/document-blank.ts";
import { machineOf } from "../document/machines.ts";
import {
  chooseMaterialEdit,
  type Material,
  materialOf,
  type ProcessModules,
} from "../document/materials.ts";
import {
  type Artboard,
  type Document,
  DocumentError,
  type Id,
  objectOf,
  plateAt,
  plateCornerOf,
} from "../document/model.ts";
import type { Operation } from "../document/operations.ts";
import { designOf } from "../document/pieces.ts";
import { artboardOperations } from "../document/plates.ts";
import { simplified } from "../document/trace.ts";
import { modulesOn } from "../document/x1-rotary.ts";
import type { Locale } from "../i18n.ts";
import {
  type BlankRecord,
  blankArtboard,
  documentBlank,
  liesFlat,
  shapeFrom,
  takesBlank,
} from "./blank-record.ts";

/** What taking a blank goes by: the library of materials, its language, and the modules that the layers run on. */
export interface TakingBlank {
  readonly library: readonly Material[];
  readonly locale: Locale;
  readonly modules?: ProcessModules | undefined;
  /** The machine to make it on, one of the blank's; else the drawing's where it takes it, or the usual one. */
  readonly machine?: string | undefined;
}

/** The machine that a blank is made on: the one asked for, else that of the drawing, else its usual one. */
export function blankMachine(
  blank: BlankRecord,
  artboard: Artboard,
  asked?: string,
): string {
  const { machines } = blank;
  const [usual] = machines as readonly [string, ...string[]];
  return (
    [asked, artboard.machine].find(
      (each) => each !== undefined && machines.includes(each),
    ) ?? usual
  );
}

/**
 * The step that lays the drawing onto a blank: the artboard of its size on its machine,
 * its material with the values of the layers where the library has it, and the blank itself,
 * which the drawing keeps. What lay on a flat bed goes where the blank doesn't lie flat.
 */
export function takeBlankEdit(
  document: Document,
  blank: BlankRecord,
  { library, locale, modules, machine }: TakingBlank,
): { label: string; operations: Operation[]; machine: string } {
  const on = blankMachine(blank, document.artboard, machine);
  const artboard = blankArtboard(blank, on);
  const material = blank.material
    ? materialOf(blank.material.id, library)
    : null;
  return {
    label: `Take the blank ${blank.name}`,
    machine: on,
    operations: [
      ...artboardOperations(document, artboard),
      ...(document.bed && !liesFlat(blank.kind)
        ? [{ type: "set-bed", bed: null } as const]
        : []),
      // The name of a material that this library lacks still says what the blank is of.
      ...(material
        ? chooseMaterialEdit(
            document,
            material,
            locale,
            modules && modulesOn(artboard, modules),
          ).operations
        : blank.material
          ? [{ type: "set-material", material: blank.material } as const]
          : []),
      { type: "set-blank", blank: documentBlank(blank) },
    ],
  };
}

/** The step after which the drawing is for no blank; its artboard and its material stay. Null where it is for none. */
export function leaveBlankEdit(
  document: Document,
): { label: string; operations: Operation[] } | null {
  return document.blank
    ? {
        label: `Leave the blank ${document.blank.name}`,
        operations: [{ type: "set-blank", blank: null }],
      }
    : null;
}

/** The kind of blank that an artboard is, by its machine; a flat piece unless it goes round or inside. */
function kindOf(artboard: Artboard, before: DocumentBlank | null): BlankKind {
  return artboard.crystal
    ? "crystal"
    : machineOf(artboard)?.rotary
      ? "cup"
      : (before?.kind ?? "flat");
}

/**
 * What the drawing is set to now, as a blank to keep: its size, its cup or its block, its
 * machine, its material with a price by the piece, and what the blank that it lies on says
 * already. Without a name of its own; the id is the caller's to give.
 */
export function blankOfDocument(
  document: Document,
  library: readonly Material[],
): Partial<BlankRecord> {
  const { artboard, material } = document;
  const before = blankOn(document);
  const kind = kindOf(artboard, before);
  const known = material ? materialOf(material.id, library) : null;
  const machine = machineOf(artboard)?.id;
  const price =
    before?.price ??
    (known?.price?.per === "piece" ? known.price.amount : undefined);
  const thickness = before?.thickness ?? known?.thickness;
  return {
    kind,
    width: artboard.width,
    height: artboard.height,
    ...(kind === "cup" ? { cup: cupOf(artboard) } : {}),
    ...(artboard.crystal ? { crystal: artboard.crystal } : {}),
    ...(liesFlat(kind) && thickness ? { thickness } : {}),
    ...(before?.outline ? { outline: before.outline } : {}),
    ...(before?.area ? { area: before.area } : {}),
    ...(machine && takesBlank(machine, kind) ? { machines: [machine] } : {}),
    ...(material ? { material } : {}),
    ...(price ? { price } : {}),
  };
}

/** How far an outline may stray from what it was drawn as, in mm. */
const FINE = 0.03;

/**
 * The outline of objects of the drawing, as the outline of a blank or of where it takes
 * print: their closed loops, moved so that their box starts at a corner; where they lie on
 * the artboard for an area inside a blank. A DocumentError where they close nothing.
 */
export function shapeOfObjects(
  document: Document,
  ids: readonly Id[],
  from: "corner" | "artboard",
): { shape: BlankShape; width: number; height: number } {
  const { box, design } = designOf(ids.map((id) => objectOf(document, id)));
  // With no more points than its curves need, as each drawing for the blank keeps it.
  const loops = design.loops
    .map((loop) => simplified(loop, FINE))
    .filter((loop) => loop.length > 2);
  if (!box || loops.length === 0 || zoneArea(loops) < 1) {
    throw new DocumentError(
      "None of the objects has a closed outline: draw or select a shape that closes.",
    );
  }
  const [left, top] =
    from === "corner"
      ? [box.x, box.y]
      : plateCornerOf(
          document,
          plateAt(document, box.x + box.width / 2, box.y + box.height / 2),
        );
  return {
    shape: shapeFrom(
      loops.map((loop) => loop.map(([x, y]) => [x - left, y - top])),
    ) as BlankShape,
    width: Math.round(box.width * 100) / 100,
    height: Math.round(box.height * 100) / 100,
  };
}
