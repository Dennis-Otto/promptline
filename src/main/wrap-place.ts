/**
 * A picture that goes round a cup on the artboard: the artboard laid round that cup, and
 * the picture exactly as wide as it, so that its ends meet on the back without a gap and
 * without lying over each other; below whatever else lies there, in the place of the one
 * that went round before. Plain functions for the tool of the agent and for the sheet of
 * the window.
 */
import {
  bedAway,
  cupArtboard,
  ROTARY,
  type Rotary,
  X1_ROTARY,
} from "../shared/document/cup.ts";
import { isLaserMachine } from "../shared/document/machines.ts";
import { valuesOfProcess } from "../shared/document/material-library.ts";
import type { Material, ProcessModules } from "../shared/document/materials.ts";
import {
  type Artboard,
  type Cup,
  type Document,
  type Generated,
  type Id,
  newId,
  type Picture,
} from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";
import {
  artboardOperations,
  plateLeft,
  plateObjects,
  platesOf,
  plateTop,
} from "../shared/document/plates.ts";
import { modulesOn } from "../shared/document/x1-rotary.ts";

/** Where a picture goes, and what the layer of a new one takes. */
export interface WrapPlace {
  /** The plate, from 0, that the window shows. */
  readonly plate: number;
  /** The rotary attachment; the one that the artboard has, or that of its device, unless given. */
  readonly machine?: Rotary | undefined;
  /** The picture of the drawing whose ends were joined, which this one takes the place of. */
  readonly instead?: Id | undefined;
  readonly modules: ProcessModules;
  readonly library: readonly Material[];
}

/** The artboard round a cup: on the attachment of the device that it has, held as the cup was. */
export function wrapArtboard(
  { machine: was, cup: held }: Artboard,
  cup: Cup,
  length: number,
  machine: Rotary = isLaserMachine(was) ? X1_ROTARY : ROTARY,
): Artboard {
  return cupArtboard(
    { ...cup, grip: held?.grip, motorEnd: held?.motorEnd },
    length,
    machine,
  );
}

/** The picture that a new one takes the place of: the one named, else the one that goes round on the plate already; none on a locked layer. */
function before(
  document: Document,
  plate: number,
  instead: Id | undefined,
): Picture | undefined {
  const locked = new Set(
    document.layers.flatMap((layer) => (layer.locked ? layer.objects : [])),
  );
  return [...(instead ? [instead] : []), ...plateObjects(document, plate)]
    .map((id) => document.objects[id])
    .find(
      (object): object is Picture =>
        object?.kind === "image" &&
        !locked.has(object.id) &&
        (object.id === instead || object.wraps === true),
    );
}

/** The step that puts a picture round the cup of the artboard, with the id that it gets and its layer. */
export function wrapStep(
  document: Document,
  picture: {
    readonly name: string;
    readonly src: string;
    readonly generated: Generated;
    readonly cup: Cup;
    readonly length: number;
  },
  { plate, machine, instead, modules, library }: WrapPlace,
): {
  readonly label: string;
  readonly operations: Operation[];
  readonly id: Id;
  readonly layer: Id;
  readonly artboard: Artboard;
  /** The name of the picture that it took the place of. */
  readonly replaced?: string;
} {
  const artboard = wrapArtboard(
    document.artboard,
    picture.cup,
    picture.length,
    machine,
  );
  const after = { ...document, artboard };
  const at = Math.min(plate, platesOf(document) - 1);
  const old = before(document, at, instead);
  const under =
    old && document.layers.find((each) => each.objects.includes(old.id));
  const name = old?.name ?? picture.name;
  const layer = under?.id ?? newId(document, "layer");
  const id = newId(document, "image");
  return {
    label: `Lay ${name} round the cup`,
    id,
    layer,
    artboard,
    ...(old ? { replaced: old.name } : {}),
    operations: [
      ...artboardOperations(document, artboard),
      ...bedAway(document),
      ...(old ? [{ type: "remove-object" as const, id: old.id }] : []),
      // Below everything else, as names and motifs lie on what goes round.
      ...(under
        ? []
        : [
            {
              type: "add-layer" as const,
              layer: {
                id: layer,
                name,
                visible: true,
                locked: false,
                process: "engrave-raster" as const,
                objects: [],
                ...valuesOfProcess(
                  after,
                  null,
                  "engrave-raster",
                  modulesOn(artboard, modules),
                  library,
                ),
              },
              index: 0,
            },
          ]),
      {
        type: "add-object",
        layer,
        index: old && under ? under.objects.indexOf(old.id) : 0,
        object: {
          id,
          kind: "image",
          name,
          transform: [1, 0, 0, 1, plateLeft(after, at), plateTop(after, at)],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: artboard.width,
          height: artboard.height,
          src: picture.src,
          generated: picture.generated,
          // As sharp as the print and the engraving take it, made from this.
          unscaled: picture.src,
          ...(picture.generated.wraps ? { wraps: true as const } : {}),
          ...(old?.passes ? { passes: old.passes } : {}),
        },
      },
    ],
  };
}
