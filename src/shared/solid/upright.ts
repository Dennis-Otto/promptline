/**
 * Which way the marks of an assembled part stand: the top of a text or a picture, the
 * walls whose texts stand on their heads or lie on their sides, the marks that go round
 * a dial by design, and the side of a piece that a plate's name says. Shared by the
 * check of a build in SolidCraft and the check of the marks on Promptline's own model,
 * with no more than they need, so that the check of the drawing takes it in too.
 */
import { frameOf } from "../document/assembly.ts";
import { boxOf } from "../document/check.ts";
import type { Document, DrawObject, Id, Layer } from "../document/model.ts";
import type { ChosenPart } from "./build.ts";
import { backArea, faceObjects, frontArea, layerOfObjects } from "./marks.ts";

/**
 * The words of a layer or a mark that say it is there to glue or to place parts by, or
 * to tell parts apart while building, as the letters of label_parts do: it hides once
 * the piece is put together.
 */
const HELPING =
  /montage|assembly|kleb|leim|glue|ausricht|align|hilfslini|guide line|teilenummer|bauteilnummer|part number|part letter|teilebuchstab|positionsmark|placement mark/i;

/**
 * Whether a mark of a plate helps to build, by its own name or by its layer's, such as a
 * glue line, a part number or a letter of label_parts: it hides once the piece is put
 * together, so that no check of the assembled piece asks it to show.
 */
export function helpsToBuild(document: Document, object: DrawObject): boolean {
  return (
    HELPING.test(object.name) ||
    // Every mark of a plate lies on a layer, as plateMarks takes them from the layers.
    HELPING.test((layerOfObjects(document).get(object.id) as Layer).name)
  );
}

/**
 * The words that say which face a plate holds, each at the start of a word, so that a
 * dinner tray says no inside, or at the end of a German one, such as Deckelinnenseite.
 */
const OUT_SIDE =
  /(?<!\p{L})(?:au(?:ß|ss)en|outside|outer|exterior)|au(?:ß|ss)enseite/iu;
const IN_SIDE = /(?<!\p{L})(?:innen|inside|inner|interior)|innenseite/iu;

/** What a plate's name says of the face it holds: inside, outside, or nothing. */
export function namedSide(name: string): "in" | "out" | null {
  return OUT_SIDE.test(name) ? "out" : IN_SIDE.test(name) ? "in" : null;
}

/** The middle value of numbers, the mean of the two middle ones for an even count. */
export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[half] as number)
    : ((sorted[half - 1] as number) + (sorted[half] as number)) / 2;
}

/** How far a face may lean from upright and still count as a wall, as the z of its normal. */
export const WALL_LEAN = 0.5;

/**
 * Where the top of a text or a picture points on its plate, x to the right and y down;
 * null for other marks, whose top means nothing.
 */
export function markTop(object: DrawObject): readonly [number, number] | null {
  if (object.kind !== "text" && object.kind !== "image") {
    return null;
  }
  const [, , c, d] = object.transform;
  return [-c, -d];
}

/** How close to the way from the middle of a face a mark's top points, to read as a dial's: within 30°. */
const DIAL_ALIGN = Math.cos(Math.PI / 6);

/**
 * The marks of a face that go round its middle as on a dial, such as the digits of a
 * number wheel: three or more on a ring about the middle whose tops point away from
 * it, or towards it, and not all the same way. Those stand on their heads or on their sides
 * by design, as the wheel turns.
 */
export function dialMarks(
  document: Document,
  ids: readonly string[],
  box: { x: number; y: number; width: number; height: number },
): ReadonlySet<string> {
  const middle = [box.x + box.width / 2, box.y + box.height / 2];
  const near = Math.min(box.width, box.height) / 10;
  const round: {
    id: string;
    top: readonly [number, number];
    far: number;
  }[] = [];
  for (const id of ids) {
    const object = document.objects[id] as DrawObject;
    const top = markTop(object);
    const at = boxOf(object);
    if (!top || !at) {
      continue;
    }
    const out = [
      at.x + at.width / 2 - (middle[0] as number),
      at.y + at.height / 2 - (middle[1] as number),
    ] as const;
    const far = Math.hypot(out[0], out[1]);
    const along =
      (top[0] * out[0] + top[1] * out[1]) / (Math.hypot(...top) * far);
    if (far > near && Math.abs(along) >= DIAL_ALIGN) {
      round.push({ id, top, far });
    }
  }
  // On a ring: about as far from the middle as the middle one of them.
  const ring = median(round.map(({ far }) => far));
  const on = round.filter(({ far }) => Math.abs(far - ring) <= ring / 4);
  const apart = on.some(({ top: a }) =>
    on.some(({ top: b }) => a[0] * b[0] + a[1] * b[1] < 0),
  );
  return new Set(on.length >= 3 && apart ? on.map(({ id }) => id) : []);
}

/** A text or a picture on a wall that doesn't stand upright, as wallMarks finds it. */
export interface WallMark {
  /** The mark, by the id of its object. */
  readonly id: Id;
  readonly kind: "mark-upside-down" | "mark-sideways";
  /** How far to turn it on its plate to stand upright, in degrees, clockwise on the screen. */
  readonly turn: number;
}

/**
 * How far to turn a direction on a plate to another, in whole degrees, clockwise on
 * the screen, as transform_objects turns: the plate's y points down.
 */
export function clockwise(
  from: readonly [number, number],
  to: readonly [number, number],
): number {
  const turn = Math.round(
    (Math.atan2(
      from[0] * to[1] - from[1] * to[0],
      from[0] * to[0] + from[1] * to[1],
    ) *
      180) /
      Math.PI,
  );
  // Half round is 180, never -180, and no turn is 0, never -0.
  return turn === -180 ? 180 : turn + 0;
}

/**
 * The texts and pictures of a placed part, a wall, that don't stand upright: each one
 * whose top points down, or to the side, shows a wall turned or upside down, as the
 * plates have them upright. None of a part that lies, of marks round a dial, or of marks
 * that help to build, which hide once it is put together.
 */
export function wallMarks(
  document: Document,
  each: Pick<ChosenPart, "part" | "placement">,
): WallMark[] {
  const frame = frameOf(each.placement);
  if (Math.abs(frame.normal[2]) > WALL_LEAN) {
    return [];
  }
  const { back } = each.placement;
  // The way of a direction of the face's own plate on the laser side's: the same, or
  // mirrored as the part was turned over; each its own inverse.
  const faces = [
    {
      area: frontArea(each.part),
      turn: (x: number, y: number): [number, number] => [x, y],
    },
    ...(back
      ? [
          {
            area: backArea(document, each.part, back),
            turn: (x: number, y: number): [number, number] =>
              back.flip === "sideways" ? [-x, y] : [x, -y],
          },
        ]
      : []),
  ];
  const wrong: WallMark[] = [];
  for (const { area, turn } of faces) {
    const ids = faceObjects(document, area);
    const dial = dialMarks(document, ids, area.box);
    // Up in the world, on the face's plate.
    const upright = turn(frame.x[2], frame.down[2]);
    for (const id of ids) {
      const object = document.objects[id] as DrawObject;
      const top = markTop(object);
      if (!top || dial.has(id) || helpsToBuild(document, object)) {
        continue;
      }
      const [x, y] = turn(top[0], top[1]);
      // Up in the world, as the plate's right and down lie there.
      const up = (x * frame.x[2] + y * frame.down[2]) / Math.hypot(x, y);
      if (up < WALL_LEAN) {
        wrong.push({
          id,
          kind: up <= -WALL_LEAN ? "mark-upside-down" : "mark-sideways",
          turn: clockwise(top, upright),
        });
      }
    }
  }
  return wrong;
}
