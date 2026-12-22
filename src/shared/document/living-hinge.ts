/**
 * A living hinge cut into a part where it bends, by its bend, as decision 0481 says:
 * the slits of the "hinge" generator, as long as the middle of the material round the
 * bend and across the whole part but a margin at each edge, laid over the part on its
 * layer. The numbers come from livingHinge, which refuses a bend tighter than the
 * material and webs thinner than it keeps. Plain functions, so that the window and the
 * chat cut the same slits.
 */
import { generatorPath } from "./generator.ts";
import { boxOfIds } from "./measure.ts";
import { type LivingHinge, livingHinge } from "./mechanism.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  layerHolding,
  type Matrix,
  newId,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import type { Bounds } from "./region.ts";

/** Which way the line of the bend runs on the part: down it, the part bending side to side, or across it. */
export const BEND_LINES = ["down", "across"] as const;
export type BendLine = (typeof BEND_LINES)[number];

/** How a part bends: round a radius by an angle, along a line at a place, by default its middle. */
export interface Bend {
  readonly thickness: number;
  readonly radius: number;
  readonly angle: number;
  readonly line?: BendLine | undefined;
  /** Where the middle of the bend lies on the artboard, across for a line down, down for a line across, in mm. */
  readonly at?: number | undefined;
  readonly spacing?: number | undefined;
  readonly bridge?: number | undefined;
}

/** The step that cuts a living hinge into a part, with the numbers of its slits. */
export interface LivingHingeMade {
  readonly label: string;
  readonly operations: Operation[];
  readonly id: Id;
  readonly hinge: LivingHinge;
}

/**
 * The step that lays the slits of a living hinge over a part, on its layer and in its
 * group: a DocumentError for an object that the document lacks, a locked one, a
 * bend whose slits leave the part, and numbers that make no hinge.
 */
export function livingHingeEdit(
  document: Document,
  id: Id,
  bend: Bend,
): LivingHingeMade {
  const object = document.objects[id] as DrawObject | undefined;
  const box = object ? boxOfIds(document, [id]) : null;
  if (!(object && box)) {
    throw new DocumentError(`The document has no part ${id} to bend.`, {
      key: "refused.gone",
    });
  }
  const layer = layerHolding(document, id);
  if (object.locked === true || layer.locked) {
    throw new DocumentError(
      `${object.name} is locked or lies on a locked layer: unlock it first.`,
      { key: "refused.locked", values: { name: object.name } },
    );
  }
  const line = bend.line ?? "down";
  const down = line === "down";
  // How wide the part is along the line of the bend, and where along the bend it lies.
  const across = down ? box.height : box.width;
  const [start, length] = down ? [box.x, box.width] : [box.y, box.height];
  const middle = bend.at ?? start + length / 2;
  let hinge: LivingHinge;
  try {
    hinge = livingHinge({
      thickness: bend.thickness,
      radius: bend.radius,
      angle: bend.angle,
      across,
      spacing: bend.spacing,
      bridge: bend.bridge,
    });
  } catch (error) {
    throw new DocumentError((error as Error).message, {
      key: "refused.living",
    });
  }
  const from = middle - hinge.flex / 2;
  if (from < start - 1e-6 || from + hinge.flex > start + length + 1e-6) {
    throw new DocumentError(
      `The bend of ${round(hinge.flex)} mm about ${round(middle)} mm runs over the edge of ${object.name}, which reaches from ${round(start)} to ${round(start + length)} mm: bend it less, round a smaller radius, or nearer its middle.`,
      {
        key: "refused.livingEdge",
        values: {
          flex: round(hinge.flex),
          name: object.name,
          length: round(length),
        },
      },
    );
  }
  const transform = placeOf(box, down, from, hinge.margin);
  const slits = newId(document, "path");
  const cut: DrawObject = {
    id: slits,
    kind: "path",
    name: `${object.name} living hinge`,
    d: generatorPath(hinge.generator),
    generator: hinge.generator,
    transform,
    style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
    process: object.process,
    ...(object.group === undefined ? {} : { group: object.group }),
  };
  return {
    label: `Add a living hinge to ${object.name}`,
    operations: [
      {
        type: "add-object",
        layer: layer.id,
        index: layer.objects.indexOf(id) + 1,
        object: cut,
      },
    ],
    id: slits,
    hinge,
  };
}

const round = (value: number) => Math.round(value * 10) / 10 + 0;

/** Where the slits lie: from the start of the bend, inside the margin; turned a quarter for a line across. */
function placeOf(
  box: Bounds,
  down: boolean,
  from: number,
  margin: number,
): Matrix {
  return down
    ? [1, 0, 0, 1, from, box.y + margin]
    : // The columns run down the generator: turned, they run across the part.
      [0, 1, -1, 0, box.x + box.width - margin, from];
}
