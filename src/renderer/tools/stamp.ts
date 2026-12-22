/**
 * A design made into a rubber stamp: its areas, the fills and the strokes of the
 * selection, united and mirrored across, so that the stamp prints them the right way
 * round; everything around them inside a frame at a margin engraved away, so that the
 * design stands raised; and the frame cut out, with a small notch in the middle of its
 * top edge where wanted, which shows which way up the stamp goes onto its handle. The
 * design gives way to the stamp, a group on the layers that engrave and cut, and the
 * drawing takes the rubber as its material, all in one step. As plain functions, so
 * that the tests run them without a canvas; CanvasKit does the geometry.
 */

import { CUT_STYLE } from "../../shared/document/folding.ts";
import {
  chooseMaterialEdit,
  DEFAULT_MODULES,
  type Material,
  type ProcessModules,
} from "../../shared/document/materials.ts";
import { outlineBox } from "../../shared/document/measure.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  IDENTITY,
  type Id,
  type Layer,
  newId,
  processLayer,
  stacked,
} from "../../shared/document/model.ts";
import { apply, type Operation } from "../../shared/document/operations.ts";
import { transformedPath } from "../../shared/document/path-data.ts";
import { emptiedGroups } from "../../shared/document/refs.ts";
import {
  notchDepth,
  STAMP_NAMES,
  type Stamp,
  type StampNames,
  stampProblem,
} from "../../shared/document/stamp.ts";
import { combined, type Geometry } from "./boolean.ts";

const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;

/**
 * The area of an object that a stamp raises: its fill, and the area that its stroke
 * covers, as wide as the transform makes it; null for one without, such as a picture
 * or a helper.
 */
export function stampArea(
  object: DrawObject,
  geometry: Geometry,
): string | null {
  if (object.kind === "image" || object.helper) {
    return null;
  }
  const outline = geometry.outline(object);
  if (outline === null) {
    return null;
  }
  const { fill, stroke, strokeWidth } = object.style;
  const [a, b, c, d] = object.transform;
  const width = strokeWidth * Math.sqrt(Math.abs(a * d - b * c));
  const areas = [
    ...(fill !== null ? [outline] : []),
    ...(stroke !== null && width > 0
      ? [geometry.stroke(outline, width)].filter((each) => each !== null)
      : []),
  ];
  return combined(areas, "union", geometry);
}

/**
 * The outline that the laser cuts the stamp out along: the frame, clockwise on the
 * screen, with a notch of a right angle in the middle of its top edge where asked.
 */
export function stampOutline(
  frame: { x: number; y: number; width: number; height: number },
  notch: number,
): string {
  const [left, top, right, bottom] = [
    frame.x,
    frame.y,
    frame.x + frame.width,
    frame.y + frame.height,
  ].map(tidy) as [number, number, number, number];
  const middle = tidy(frame.x + frame.width / 2);
  const edge =
    notch > 0
      ? `H${tidy(middle - notch)} L${middle} ${tidy(top + notch)} L${tidy(middle + notch)} ${top} `
      : "";
  return `M${left} ${top} ${edge}H${right} V${bottom} H${left} Z`;
}

/**
 * The step that makes a stamp of these objects, as the file explains; null where none
 * of them has an area to raise. A DocumentError says why the values are wrong.
 */
export function stampEdit(
  document: Document,
  ids: readonly Id[],
  stamp: Stamp,
  geometry: Geometry,
  names: StampNames = STAMP_NAMES,
  material: Material | null = null,
  locale: "en" | "de" = "en",
  modules: ProcessModules = DEFAULT_MODULES,
): { label: string; operations: Operation[]; group: Id; ids: Id[] } | null {
  const problem = stampProblem(stamp);
  if (problem) {
    throw new DocumentError(`The stamp is wrong: ${problem}.`);
  }
  const raised = stacked(document, ids).flatMap((id) => {
    const area = stampArea(document.objects[id] as DrawObject, geometry);
    return area === null ? [] : [{ id, area }];
  });
  const design = combined(
    raised.map((each) => each.area),
    "union",
    geometry,
  );
  const box =
    design === null
      ? null
      : outlineBox({
          id: "stamp",
          kind: "path",
          name: "",
          transform: IDENTITY,
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d: design,
        });
  if (design === null || box === null) {
    return null;
  }
  // Mirrored across the middle of the design, which keeps its place.
  const middle = box.x + box.width / 2;
  const mirrored = transformedPath(design, [-1, 0, 0, 1, 2 * middle, 0]);
  const { margin } = stamp;
  const frame = {
    x: box.x - margin,
    y: box.y - margin,
    width: box.width + 2 * margin,
    height: box.height + 2 * margin,
  };
  const engraved = geometry.combine(
    stampOutline(frame, 0),
    mirrored as string,
    "subtract",
  );
  if (engraved === null) {
    return null;
  }
  let running = document;
  const operations: Operation[] = [];
  const run = (operation: Operation) => {
    running = apply(running, operation).document;
    operations.push(operation);
  };
  const gone = raised.map((each) => each.id);
  for (const id of gone) {
    run({ type: "remove-object", id });
  }
  // The groups that only the design was in go with it.
  for (const id of emptiedGroups(document, gone)) {
    run({ type: "remove-group", id });
  }
  const layerFor = (process: "engrave-vector" | "cut", name: string): Id => {
    const { layer, added } = processLayer(running, process, name);
    if (added) {
      run({ type: "add-layer", layer, index: running.layers.length });
    }
    return layer.id;
  };
  const engraveLayer = layerFor("engrave-vector", names.engraveLayer);
  const cutLayer = layerFor("cut", names.cutLayer);
  const group = newId(running, "group");
  run({ type: "add-group", group: { id: group, name: names.group } });
  const add = (
    layer: Id,
    name: string,
    d: string,
    style: DrawObject["style"],
  ): Id => {
    const id = newId(running, "path");
    run({
      type: "add-object",
      layer,
      index: (running.layers.find((each) => each.id === layer) as Layer).objects
        .length,
      object: {
        id,
        kind: "path",
        name,
        transform: IDENTITY,
        style,
        process: null,
        group,
        d,
      },
    });
    return id;
  };
  const made = [
    add(engraveLayer, names.engraving, engraved, {
      fill: "#000000",
      stroke: null,
      strokeWidth: 0,
    }),
    add(
      cutLayer,
      names.outline,
      stampOutline(frame, stamp.handle ? notchDepth(margin) : 0),
      CUT_STYLE,
    ),
  ];
  if (material) {
    for (const operation of chooseMaterialEdit(
      running,
      material,
      locale,
      modules,
    ).operations) {
      run(operation);
    }
  }
  return {
    label: `Make a stamp of ${raised.length} object(s)`,
    operations,
    group,
    ids: made,
  };
}
