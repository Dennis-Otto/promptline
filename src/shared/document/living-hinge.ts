/**
 * A living hinge cut into a part where it bends, by its bend, as decision 0481 says:
 * the slits of the "hinge" generator, as long as the middle of the material round the
 * bend and across the whole part, out over both of its edges, laid over the part on its
 * layer. A part narrower where it bends, as at its neck, takes slits as long as it is
 * there. The numbers come from livingHinge, which refuses a bend tighter than the
 * material and webs thinner than it keeps. Plain functions, so that the window and the
 * chat cut the same slits.
 */
import { generatorPath } from "./generator.ts";
import { boxOfIds, outlinesOfObject } from "./measure.ts";
import { type LivingHinge, livingHinge, livingLength } from "./mechanism.ts";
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
import { segmentsOf } from "./region.ts";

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
  // Where the part lies along the bend, and how wide it is along its line there.
  const [start, length] = down ? [box.x, box.width] : [box.y, box.height];
  const middle = bend.at ?? start + length / 2;
  const reach = livingLength(bend) / 2;
  const [low, high] = widthWithin(
    object,
    down,
    middle - reach,
    middle + reach,
  ) ?? [down ? box.y : box.x, down ? box.y + box.height : box.x + box.width];
  let hinge: LivingHinge;
  try {
    hinge = livingHinge({
      thickness: bend.thickness,
      radius: bend.radius,
      angle: bend.angle,
      across: high - low,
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
  // The columns run down the generator: turned a quarter for a line across the part.
  const transform: Matrix = down
    ? [1, 0, 0, 1, from, low]
    : [0, 1, -1, 0, high, from];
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

/**
 * Between where and where a part reaches along the line of a bend, from one place along
 * the bend to another: the least and the greatest place of its outlines there; null where
 * it has none there.
 */
function widthWithin(
  object: DrawObject,
  down: boolean,
  from: number,
  to: number,
): [number, number] | null {
  const [along, across] = down ? ([0, 1] as const) : ([1, 0] as const);
  let [low, high] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const [one, two] of segmentsOf(outlinesOfObject(object))) {
    const run = two[along] - one[along];
    // The shares of the segment at which it enters the bend and leaves it.
    const [enters, leaves] =
      run === 0
        ? one[along] >= from && one[along] <= to
          ? [0, 1]
          : [1, 0]
        : [(from - one[along]) / run, (to - one[along]) / run].sort(
            (a, b) => a - b,
          );
    const [first, last] = [
      Math.max(0, enters as number),
      Math.min(1, leaves as number),
    ];
    if (first <= last) {
      for (const share of [first, last]) {
        const at = one[across] + (two[across] - one[across]) * share;
        low = Math.min(low, at);
        high = Math.max(high, at);
      }
    }
  }
  return low < high ? [low, high] : null;
}
