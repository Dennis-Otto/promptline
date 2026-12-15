/**
 * The look of blanks found on a scan as the search goes: the drawing with the scan
 * under it and each blank's outline so far on a layer of its own, which neither prints
 * nor cuts, orange as found roughly, blue as its rim is followed, green once its shape
 * is fitted, so that the user watches them grow exact on the canvas.
 */
import type { BlankStage } from "./camera/blank.ts";
import { type BedPhoto, photographedBed } from "./document/bed.ts";
import {
  bedPlate,
  type Document,
  type DrawObject,
  plateCornerOf,
} from "./document/model.ts";
import type { NestLook } from "./nest-look.ts";

/** The layer of the look that shows the outlines found so far, above the drawing. */
export const TRACE_LOOK_LAYER = "trace-look";

/** The colour of the outlines of each stage. */
export const TRACE_LOOK_STROKES = {
  rough: "#f76b15",
  rim: "#0090ff",
  fitted: "#30a46c",
} as const;

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * The look of a stage of the search on a scan: the drawing with the scan under the
 * plate shown, where it isn't yet, and the outlines found so far over it.
 */
export function traceLook(
  document: Document,
  photo: BedPhoto,
  stage: BlankStage,
  plate: number,
  window = false,
): NestLook {
  const under =
    document.bed?.photo === photo
      ? document
      : {
          ...document,
          bed: photographedBed(
            document.bed,
            photo,
            [],
            undefined,
            undefined,
            plate,
          ),
        };
  const [by, down] = plateCornerOf(under, bedPlate(under));
  const [x0, y0] = [by + photo.x, down + photo.y];
  const paths = stage.loops.map(
    (loops, index): DrawObject => ({
      id: `${TRACE_LOOK_LAYER}-${index}`,
      kind: "path",
      name: "",
      transform: [1, 0, 0, 1, 0, 0],
      style: {
        fill: null,
        stroke: TRACE_LOOK_STROKES[stage.stage],
        strokeWidth: 0.4,
      },
      process: null,
      helper: true,
      d: loops
        .map(
          (loop) =>
            `${loop
              .map(
                ([x, y], at) =>
                  `${at === 0 ? "M" : "L"}${round(x + x0)} ${round(y + y0)}`,
              )
              .join(" ")} Z`,
        )
        .join(" "),
    }),
  );
  return {
    kind: "trace",
    document: {
      ...under,
      layers: [
        ...under.layers,
        {
          id: TRACE_LOOK_LAYER,
          name: "",
          visible: true,
          locked: true,
          process: "none",
          objects: paths.map(({ id }) => id),
        },
      ],
      objects: {
        ...under.objects,
        ...Object.fromEntries(paths.map((path) => [path.id, path])),
      },
    },
    stage: stage.stage,
    done: stage.done,
    of: stage.of,
    ...(window ? { window } : {}),
  };
}
