import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Vector3 } from "three";
import {
  controlsHtml,
  faceKey,
  facePixels,
  jointStep,
  jointValueText,
  MARK_DENSITY,
  type PictureLayer,
  pictureOnFace,
  sizedSvg,
  svgUrl,
} from "../src/renderer/model3d/controls.ts";
import {
  Gestures,
  keyGesture,
  WHEEL_RATE,
  wheelGesture,
} from "../src/renderer/model3d/gestures.ts";
import {
  BACK,
  cleanLoop,
  FRONT,
  type PartMesh,
  partMesh,
  signedArea,
  WALL,
} from "../src/renderer/model3d/mesh.ts";
import {
  APART,
  apartOffsets,
  clamp,
  FLY_IN_MS,
  flyInApart,
  jointMatrix,
  poseMatrices,
} from "../src/renderer/model3d/motion.ts";
import {
  depthRange,
  eyeOf,
  FOV,
  fitOrbit,
  lookOf,
  type Orbit,
  panned,
  TURN_RATE,
  turned,
  zoomed,
} from "../src/renderer/model3d/orbit.ts";
import { frameOf, type Vector } from "../src/shared/document/assembly.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import { textOf } from "../src/shared/i18n.ts";
import type {
  FaceLayer,
  ModelJoint,
  ModelPart,
  SolidModel,
} from "../src/shared/solid/model.ts";
import { ISO_PITCH } from "../src/shared/solid/views.ts";

/** A plate of 40 by 20 mm, lying flat with its laser side up at 3 mm, its corner at the origin. */
function plate(
  outline: Point[],
  holes: Point[][] = [],
  extra: Partial<ModelPart> = {},
): ModelPart {
  return {
    id: "plate",
    key: "1|3|{}",
    form: "plate",
    name: "Plate",
    width: 40,
    height: 20,
    outline,
    holes,
    frame: frameOf({ at: [0, 0, 3], facing: "up", turn: 0 }),
    facing: "up",
    front: null,
    back: null,
    on: null,
    ...extra,
  };
}

/** The outline of the plate, clockwise on the plate (y down) as the laser draws it. */
const BOX: Point[] = [
  [0, 0],
  [40, 0],
  [40, 20],
  [0, 20],
];
/** A square hole in the middle, the other way round. */
const HOLE: Point[] = [
  [15, 5],
  [15, 15],
  [25, 15],
  [25, 5],
];

/** A circle of 32 points about a middle. */
function circle(cx: number, cy: number, r: number): Point[] {
  return Array.from({ length: 32 }, (_, at) => {
    const angle = (at / 32) * Math.PI * 2;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  });
}

/** A point of the mesh by its number. */
function pointOf(mesh: PartMesh, index: number): Vector3 {
  return new Vector3(
    mesh.positions[index * 3],
    mesh.positions[index * 3 + 1],
    mesh.positions[index * 3 + 2],
  );
}

/** The triangles of a group of the mesh, each its three corners. */
function trianglesOf(mesh: PartMesh, material: number): Vector3[][] {
  const group = mesh.groups.find((each) => each.material === material);
  assert.ok(group);
  const corners: Vector3[][] = [];
  for (let at = group.start; at < group.start + group.count; at += 3) {
    corners.push(
      [0, 1, 2].map((step) => pointOf(mesh, mesh.indices[at + step] as number)),
    );
  }
  return corners;
}

/** The way that a triangle faces, by the order of its corners. */
function facingOf([a, b, c]: Vector3[]): Vector3 {
  return new Vector3()
    .subVectors(b as Vector3, a as Vector3)
    .cross(new Vector3().subVectors(c as Vector3, a as Vector3));
}

function middleOf(corners: Vector3[]): Vector3 {
  return corners
    .reduce((sum, corner) => sum.add(corner), new Vector3())
    .multiplyScalar(1 / corners.length);
}

/** The place on its picture of the point of a group that lies at a point of the world. */
function uvAt(mesh: PartMesh, material: number, at: Vector): number[] {
  const group = mesh.groups.find((each) => each.material === material);
  assert.ok(group);
  for (let i = group.start; i < group.start + group.count; i += 1) {
    const index = mesh.indices[i] as number;
    const point = pointOf(mesh, index);
    if (point.distanceTo(new Vector3(...at)) < 1e-6) {
      return [mesh.uvs[index * 2] as number, mesh.uvs[index * 2 + 1] as number];
    }
  }
  assert.fail(`no point at ${at.join(" ")}`);
}

function near(actual: number, expected: number, within = 1e-6): void {
  assert.ok(
    Math.abs(actual - expected) <= within,
    `${actual} is not ${expected}`,
  );
}

function nearVector(actual: Vector3 | Vector, expected: Vector): void {
  const [x, y, z] =
    actual instanceof Vector3 ? [actual.x, actual.y, actual.z] : actual;
  near(x as number, expected[0]);
  near(y as number, expected[1]);
  near(z as number, expected[2]);
}

describe("the triangles of a part in the 3D view", () => {
  it("drop the points that repeat, and the last that repeats the first", () => {
    assert.deepEqual(
      cleanLoop([
        [0, 0],
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
      ]),
      [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
    );
    assert.deepEqual(cleanLoop([[2, 3]]), [[2, 3]]);
    assert.deepEqual(cleanLoop([]), []);
    near(signedArea(BOX), 800);
    near(signedArea([...BOX].reverse()), -800);
  });

  it("make the laser side, the back and the walls, each part as thick as its material", () => {
    for (const outline of [BOX, [...BOX].reverse()]) {
      const mesh = partMesh(plate(outline, [HOLE, [[1, 1]]]), 3);
      assert.deepEqual(
        mesh.groups.map((group) => [group.material, group.count]),
        [
          [FRONT, 8 * 3],
          [BACK, 8 * 3],
          [WALL, 8 * 2 * 3],
        ],
      );
      assert.deepEqual([...mesh.min], [0, -20, 0]);
      assert.deepEqual([...mesh.max], [40, 0, 3]);
      assert.equal(mesh.positions.length, mesh.normals.length);
      assert.equal(mesh.uvs.length, (mesh.positions.length / 3) * 2);
      for (const corners of trianglesOf(mesh, FRONT)) {
        assert.ok(facingOf(corners).z > 0);
        assert.ok(corners.every((corner) => corner.z === 3));
      }
      for (const corners of trianglesOf(mesh, BACK)) {
        assert.ok(facingOf(corners).z < 0);
        assert.ok(corners.every((corner) => corner.z === 0));
      }
      // The walls face out of the material: away from the middle of the plate, into the hole.
      const centre = new Vector3(20, -10, 1.5);
      for (const corners of trianglesOf(mesh, WALL)) {
        const middle = middleOf(corners);
        const inHole =
          middle.x > 14 && middle.x < 26 && middle.y < -4 && middle.y > -16;
        const away = facingOf(corners).dot(middle.clone().sub(centre));
        assert.ok(inHole ? away < 0 : away > 0);
      }
    }
  });

  it("put the marks of each face on it, the right side outward, the back turned over", () => {
    const mesh = partMesh(plate(BOX), 3);
    assert.deepEqual(uvAt(mesh, FRONT, [0, 0, 3]), [0, 1]);
    assert.deepEqual(uvAt(mesh, FRONT, [40, -20, 3]), [1, 0]);
    // A back turned over sideways: its left is the front's right.
    assert.deepEqual(uvAt(mesh, BACK, [0, 0, 0]), [1, 1]);
    const upsideDown = partMesh(
      plate(BOX, [], {
        back: {
          layers: [{ kind: "svg", svg: "<svg/>" }],
          flip: "upside-down",
        },
      }),
      3,
    );
    assert.deepEqual(uvAt(upsideDown, BACK, [0, 0, 0]), [0, 0]);
  });

  it("lie where the part lies, turned and stood up", () => {
    const standing = partMesh(
      plate(BOX, [], {
        frame: frameOf({ at: [10, 0, 20], facing: "front", turn: 0 }),
        facing: "front",
      }),
      3,
    );
    assert.deepEqual([...standing.min], [10, 0, 0]);
    assert.deepEqual([...standing.max], [50, 3, 20]);
    for (const corners of trianglesOf(standing, FRONT)) {
      assert.ok(facingOf(corners).y < 0);
    }
  });

  it("look round on a curve, and sharp at a corner", () => {
    const round = partMesh(
      plate(circle(20, 10, 9), [], { width: 40, height: 20 }),
      3,
    );
    const wall = round.groups.find((group) => group.material === WALL);
    assert.ok(wall);
    const first = round.indices[wall.start] as number;
    const normal = new Vector3(
      round.normals[first * 3],
      round.normals[first * 3 + 1],
      round.normals[first * 3 + 2],
    );
    const face = facingOf(trianglesOf(round, WALL)[0] as Vector3[]).normalize();
    assert.ok(normal.dot(face) < 0.9999);
    assert.ok(normal.dot(face) > 0.95);
    const square = partMesh(plate(BOX), 3);
    const squareWall = square.groups.find((group) => group.material === WALL);
    assert.ok(squareWall);
    const corner = square.indices[squareWall.start] as number;
    const squareFace = facingOf(
      trianglesOf(square, WALL)[0] as Vector3[],
    ).normalize();
    near(
      new Vector3(
        square.normals[corner * 3],
        square.normals[corner * 3 + 1],
        square.normals[corner * 3 + 2],
      ).dot(squareFace),
      1,
    );
  });
});

/** A hinge about the x axis through a point, as the lid of a box turns. */
const LID: ModelJoint = {
  name: "Lid",
  kind: "hinge",
  part: "lid",
  base: "body",
  from: [0, 0, 5],
  to: [10, 0, 5],
  min: 0,
  max: 120,
};
/** A drawer that slides out to the front, along -y. */
const DRAWER: ModelJoint = {
  name: "Drawer",
  kind: "slide",
  part: "drawer",
  base: null,
  from: [0, 0, 0],
  to: [0, -10, 0],
  min: 0,
  max: 20,
};

/** A model of parts by their ids, each a plate laid flat. */
function modelOf(
  parts: { id: string; on?: string }[],
  joints: ModelJoint[] = [],
  bounds: [Vector, Vector] = [
    [0, 0, 0],
    [100, 100, 100],
  ],
): SolidModel {
  return {
    parts: parts.map(({ id, on }) =>
      plate(BOX, [], { id, name: id, on: on ?? null }),
    ),
    joints,
    thickness: 3,
    thicknessKnown: true,
    assembled: true,
    min: bounds[0],
    max: bounds[1],
  };
}

describe("how the parts of the 3D view move", () => {
  it("keep a value between the least and the most", () => {
    assert.equal(clamp(5, 0, 10), 5);
    assert.equal(clamp(-1, 0, 10), 0);
    assert.equal(clamp(11, 0, 10), 10);
  });

  it("turn a hinge anticlockwise about its axis, from where it starts, and slide a slide", () => {
    const turned90 = jointMatrix(LID, 90);
    nearVector(new Vector3(0, 1, 5).applyMatrix4(turned90), [0, 0, 6]);
    nearVector(new Vector3(3, 0, 5).applyMatrix4(turned90), [3, 0, 5]);
    // Beyond its most, a hinge stops there.
    nearVector(new Vector3(0, 1, 5).applyMatrix4(jointMatrix(LID, 200)), [
      0,
      -0.5,
      5 + Math.sqrt(3) / 2,
    ]);
    nearVector(
      new Vector3(1, 2, 3).applyMatrix4(jointMatrix(DRAWER, 5)),
      [1, -3, 3],
    );
    nearVector(
      new Vector3(0, 0, 0).applyMatrix4(jointMatrix(DRAWER, 50)),
      [0, -20, 0],
    );
  });

  it("move a part by its joint on its base, the parts glued on it with it", () => {
    const hook = { ...LID, name: "Hook", part: "hook", base: "lid" };
    const model = modelOf(
      [
        { id: "body" },
        { id: "lid" },
        { id: "knob", on: "lid" },
        { id: "hook" },
        { id: "drawer" },
        { id: "handle", on: "drawer" },
      ],
      [LID, hook, DRAWER],
    );
    const matrices = poseMatrices(model, { Lid: 90, Drawer: 10 });
    const at = (id: string, point: Vector) =>
      new Vector3(...point).applyMatrix4(matrices.get(id) ?? assert.fail(id));
    nearVector(at("body", [0, 1, 5]), [0, 1, 5]);
    nearVector(at("lid", [0, 1, 5]), [0, 0, 6]);
    nearVector(at("knob", [0, 1, 5]), [0, 0, 6]);
    // The hook stands at 0 on the lid, which turned it.
    nearVector(at("hook", [0, 1, 5]), [0, 0, 6]);
    nearVector(at("drawer", [0, 0, 0]), [0, -10, 0]);
    nearVector(at("handle", [0, 0, 0]), [0, -10, 0]);
  });

  it("give up on parts glued on each other in a ring, and leave them where they lie", () => {
    const model = modelOf([
      { id: "a", on: "b" },
      { id: "b", on: "a" },
    ]);
    const matrices = poseMatrices(model, {});
    nearVector(
      new Vector3(1, 2, 3).applyMatrix4(matrices.get("a") ?? assert.fail()),
      [1, 2, 3],
    );
  });

  it("take the parts apart each the way that it comes off, at most as far as the slider goes", () => {
    // A bottom with a wall standing on it, 100 mm long: half that, by the reach.
    const boxes = new Map([
      ["a", { min: [0, 0, 0] as Vector, max: [100, 60, 3] as Vector }],
      ["b", { min: [97, 0, 3] as Vector, max: [100, 60, 40] as Vector }],
    ]);
    // Once assembled, the parts come together from apart, slowing as they meet.
    assert.equal(flyInApart(0), 1);
    assert.equal(flyInApart(FLY_IN_MS / 2), 0.125);
    assert.equal(flyInApart(FLY_IN_MS), 0);
    assert.equal(flyInApart(5000, 1000), 0);
    assert.equal(flyInApart(-5), 1);
    nearVector(apartOffsets(boxes, 0.5).get("a") ?? assert.fail(), [
      0,
      0,
      -50 * APART * 0.5,
    ]);
    nearVector(apartOffsets(boxes, 3).get("b") ?? assert.fail(), [
      50 * APART,
      0,
      0,
    ]);
    nearVector(apartOffsets(boxes, -1).get("b") ?? assert.fail(), [0, 0, 0]);
    // Assembled, each part stays where it is.
    const assembled = apartOffsets(boxes, 0);
    assert.deepEqual([...assembled.keys()], ["a", "b"]);
    assert.ok([...assembled.values()].every((offset) => offset.length() === 0));
    // A part that the view adds to the boxes takes its way too: alone, up, by half its
    // own longest side.
    boxes.set("c", { min: [200, 0, 0] as Vector, max: [210, 10, 10] });
    nearVector(apartOffsets(boxes, 1).get("c") ?? assert.fail(), [
      0,
      0,
      5 * APART,
    ]);
  });
});

describe("the camera of the 3D view", () => {
  const orbit: Orbit = {
    target: [0, 0, 0],
    yaw: 0,
    pitch: 0,
    distance: 100,
    radius: 10,
  };

  it("looks from the front along +y, and stands behind where it looks", () => {
    nearVector(lookOf(orbit), [0, 1, 0]);
    nearVector(eyeOf(orbit), [0, -100, 0]);
    nearVector(lookOf({ ...orbit, yaw: Math.PI / 2 }), [1, 0, 0]);
    nearVector(lookOf({ ...orbit, pitch: Math.PI / 2 }), [0, 0, -1]);
  });

  it("fits a model from the front at the right and above, with room round it", () => {
    const fit = fitOrbit([0, 0, 0], [100, 60, 40], 1.5);
    assert.deepEqual(fit.target, [50, 30, 20]);
    near(fit.radius, Math.hypot(100, 60, 40) / 2);
    near(fit.yaw, -Math.PI / 4);
    near(fit.pitch, ISO_PITCH);
    const half = (FOV * Math.PI) / 360;
    near(fit.distance, (fit.radius * 1.15) / Math.sin(half));
    // A narrow view stands farther, so that the model fits across.
    const narrow = fitOrbit([0, 0, 0], [100, 60, 40], 0.5);
    assert.ok(narrow.distance > fit.distance);
    assert.ok(fitOrbit([0, 0, 0], [100, 60, 40], 0).distance > 0);
    // A tiny or empty model still shows.
    assert.equal(fitOrbit([0, 0, 0], [0, 0, 0], 1).radius, 5);
    // From each view it stands on that side of the middle, as far away.
    const looks = (from: "front" | "side" | "back" | "top") => {
      const orbit = fitOrbit([0, 0, 0], [100, 60, 40], 1.5, from);
      near(orbit.distance, fit.distance);
      return eyeOf(orbit).map(
        (at, axis) =>
          Math.round(
            ((at - (orbit.target[axis] as number)) / orbit.distance) * 10,
          ) /
            10 +
          0,
      );
    };
    assert.deepEqual(looks("front"), [0, -1, 0]);
    assert.deepEqual(looks("side"), [1, 0, 0]);
    assert.deepEqual(looks("back"), [0, 1, 0]);
    assert.deepEqual(looks("top"), [0, 0, 1]);
  });

  it("turns by a drag, never over the top", () => {
    const after = turned(orbit, 10, 20);
    near(after.yaw, 10 * TURN_RATE);
    near(after.pitch, 20 * TURN_RATE);
    near(turned(orbit, 0, 10_000).pitch, Math.PI / 2 - 0.01);
    near(turned(orbit, 0, -10_000).pitch, -(Math.PI / 2 - 0.01));
  });

  it("zooms within the radius of the model", () => {
    assert.equal(zoomed(orbit, 0.5).distance, 50);
    assert.equal(zoomed(orbit, 0.0001).distance, 2);
    assert.equal(zoomed(orbit, 1000).distance, 300);
  });

  it("moves the model with the finger, the point under it staying under it", () => {
    const mm = (2 * 100 * Math.tan((FOV * Math.PI) / 360)) / 500;
    const moved = panned(orbit, 10, 20, 500);
    nearVector(moved.target, [-10 * mm, 0, 20 * mm]);
    const side = panned({ ...orbit, yaw: Math.PI / 2 }, 10, 0, 0);
    assert.ok(side.target[1] > 0);
    near(side.target[0], 0);
  });

  it("draws from near the model to beyond it, as far apart as it goes", () => {
    const range = depthRange(orbit);
    near(range.far, 100 + 10 * (2 + 2 * APART));
    near(range.near, (100 - 10 * (2 + 2 * APART)) / 4);
    near(depthRange({ ...orbit, distance: 5 }).near, 0.1 / 4);
  });
});

describe("what the hands do to the 3D view", () => {
  it("zoom by the wheel, a line as 16 pixels", () => {
    assert.deepEqual(wheelGesture(100, false), {
      kind: "zoom",
      factor: Math.exp(100 * WHEEL_RATE),
    });
    assert.deepEqual(wheelGesture(-3, true), {
      kind: "zoom",
      factor: Math.exp(-3 * 16 * WHEEL_RATE),
    });
  });

  it("turn by a left drag and move by a right one, of the mouse", () => {
    const gestures = new Gestures();
    assert.deepEqual(gestures.move(1, 5, 5), []);
    gestures.down(1, 10, 10, 0, false);
    assert.deepEqual(gestures.move(1, 15, 7), [
      { kind: "turn", dx: 5, dy: -3 },
    ]);
    gestures.up(1);
    gestures.down(2, 0, 0, 2, false);
    assert.deepEqual(gestures.move(2, 4, 6), [{ kind: "pan", dx: 4, dy: 6 }]);
    assert.equal(gestures.count, 1);
  });

  it("turn by a finger, and zoom and move by two", () => {
    const gestures = new Gestures();
    gestures.down(1, 0, 0, 0, true);
    assert.deepEqual(gestures.move(1, 3, 4), [{ kind: "turn", dx: 3, dy: 4 }]);
    gestures.down(2, 103, 4, 0, true);
    // The fingers go apart to twice as far: the model comes twice as near.
    assert.deepEqual(gestures.move(2, 203, 4), [
      { kind: "zoom", factor: 0.5 },
      { kind: "pan", dx: 50, dy: 0 },
    ]);
    assert.deepEqual(gestures.move(1, 3, 14), [
      { kind: "zoom", factor: 200 / Math.hypot(200, 10) },
      { kind: "pan", dx: 0, dy: 5 },
    ]);
    // A third finger moves nothing.
    gestures.down(3, 50, 50, 0, true);
    assert.deepEqual(gestures.move(3, 60, 60), []);
    assert.equal(gestures.count, 3);
    gestures.up(3);
    gestures.up(2);
    assert.deepEqual(gestures.move(1, 3, 15), [{ kind: "turn", dx: 0, dy: 1 }]);
  });
});

describe("the keys on the 3D view", () => {
  const press = (
    key: string,
    held: Partial<Parameters<typeof keyGesture>[0]> = {},
  ) =>
    keyGesture({
      key,
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      ...held,
    });

  it("turn the model by 15°, move it with Shift, and zoom", () => {
    const right = press("ArrowRight");
    assert.ok(right?.kind === "turn");
    near(right.dx * TURN_RATE, (15 * Math.PI) / 180);
    assert.equal(right.dy, 0);
    const up = press("ArrowUp");
    assert.ok(up?.kind === "turn" && up.dy < 0);
    assert.deepEqual(press("ArrowDown", { shiftKey: true }), {
      kind: "pan",
      dx: 0,
      dy: 40,
    });
    const [nearer, farther] = [press("+"), press("-")];
    assert.ok(nearer?.kind === "zoom" && farther?.kind === "zoom");
    assert.ok(nearer.factor < 1);
    near(nearer.factor * farther.factor, 1);
    assert.deepEqual(press("="), nearer);
  });

  it("leave every other key, and those with a modifier, to the window", () => {
    assert.equal(press("a"), null);
    assert.equal(press("Tab"), null);
    for (const held of ["ctrlKey", "metaKey", "altKey"] as const) {
      assert.equal(press("+", { [held]: true }), null);
    }
  });
});

describe("the controls round the 3D view", () => {
  const en = textOf("en");
  const de = textOf("de");

  it("step a hinge by degrees and a slide by half a mm, and say where they stand", () => {
    assert.equal(jointStep(LID), 1);
    assert.equal(jointStep(DRAWER), 0.5);
    assert.equal(jointValueText(LID, 44.6, "en"), "45°");
    assert.equal(jointValueText(DRAWER, 12.54, "de"), "12,5 mm");
    assert.equal(jointValueText(DRAWER, 12.54, "en"), "12.5 mm");
  });

  it("say that there is nothing to show without parts", () => {
    assert.equal(
      controlsHtml(modelOf([]), en, "en", false),
      `<p class="model3d-note">${en("model3d.empty")}</p>`,
    );
  });

  it("note where the parts lie flat, and a thickness that stands in", () => {
    const flat = {
      ...modelOf([{ id: "a" }]),
      assembled: false,
      thicknessKnown: false,
    };
    const html = controlsHtml(flat, de, "de", true);
    assert.match(html, /Noch nicht zusammengebaut/);
    assert.match(html, /3 mm dick gezeigt/);
    assert.match(html, /Ein Finger dreht/);
    assert.match(html, /<input type="range" data-apart min="0" max="100"/);
    assert.doesNotMatch(html, /data-joint/);
    // The phone has no button to assemble; the window has one where the parts lie flat.
    assert.doesNotMatch(html, /data-assemble/);
    assert.match(
      controlsHtml(flat, en, "en", false),
      /<\/p><button type="button" class="model3d-assemble" data-assemble>Assemble by their joints<\/button><p class="model3d-hint">/,
    );
  });

  it("give each joint a slider of its own, and the button that brings the view back", () => {
    const model = modelOf(
      [{ id: "body" }, { id: "lid" }, { id: "drawer" }],
      [{ ...LID, name: "Lid <top>" }, DRAWER],
    );
    const html = controlsHtml(model, en, "en", false);
    assert.doesNotMatch(html, /model3d-note/);
    assert.match(html, /Drag or the arrow keys turn/);
    assert.match(
      html,
      /<span>Lid &lt;top&gt;<\/span><input type="range" data-joint="Lid &lt;top&gt;" min="0" max="120" step="1" value="0"><output>0°<\/output>/,
    );
    assert.match(
      html,
      /data-joint="Drawer" min="0" max="20" step="0.5" value="0"><output>0 mm<\/output>/,
    );
    assert.match(
      html,
      /<div class="model3d-views" role="group" aria-label="View from"><button type="button" class="model3d-view" data-view="front">Front<\/button><button type="button" class="model3d-view" data-view="side">Side<\/button><button type="button" class="model3d-view" data-view="back">Back<\/button><button type="button" class="model3d-view" data-view="top">Top<\/button><button type="button" class="model3d-reset" data-reset>Reset view<\/button><\/div><\/div>$/,
    );
  });

  it("draw the marks of a face sharp, at most so many pixels", () => {
    assert.deepEqual(facePixels(100, 50, 2048), [
      100 * MARK_DENSITY,
      50 * MARK_DENSITY,
    ]);
    assert.deepEqual(facePixels(1000, 10, 1024), [1024, 10]);
    assert.deepEqual(facePixels(0, 0, 1024), [1, 1]);
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="40mm" height="20mm" viewBox="0 0 40 20"><rect width="5" height="5"/></svg>';
    assert.equal(
      sizedSvg(svg, 320, 160),
      '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160" viewBox="0 0 40 20"><rect width="5" height="5"/></svg>',
    );
    const url = svgUrl(svg);
    assert.ok(url.startsWith("data:image/svg+xml;charset=utf-8,"));
    assert.equal(
      decodeURIComponent(url.slice("data:image/svg+xml;charset=utf-8,".length)),
      svg,
    );
  });

  it("draw a picture on a face where it lies, decoded only as large as it is drawn there", () => {
    const photo: PictureLayer = {
      kind: "picture",
      id: "photo",
      key: "k",
      width: 20,
      height: 10,
      transform: [1, 0, 0, 1, 5, 2],
    };
    // A face of 40 × 20 mm in 320 × 160 pixels: 8 pixels a mm both ways.
    assert.deepEqual(pictureOnFace(photo, 40, 20, [320, 160]), {
      matrix: [8, 0, 0, 8, 40, 16],
      pixels: [160, 80],
    });
    // Turned a quarter and half as large: its width runs down the face.
    const turned = pictureOnFace(
      { ...photo, transform: [0, 0.5, -0.5, 0, 30, 0] },
      40,
      20,
      [320, 160],
    );
    assert.deepEqual(turned.matrix, [0, 4, -4, 0, 240, 0]);
    assert.deepEqual(turned.pixels, [80, 40]);
    // A picture without size still gives at least a pixel.
    assert.deepEqual(
      pictureOnFace({ ...photo, width: 0, height: 0 }, 40, 20, [320, 160])
        .pixels,
      [1, 1],
    );
  });

  it("know a face's picture again by its marks and its size, never by its data", () => {
    const drawing: FaceLayer = { kind: "svg", svg: "<svg/>" };
    const photo: PictureLayer = {
      kind: "picture",
      id: "photo",
      key: "k",
      width: 20,
      height: 10,
      transform: [1, 0, 0, 1, 5, 2],
    };
    const layers = [drawing, photo];
    assert.equal(faceKey(layers, [320, 160]), faceKey([...layers], [320, 160]));
    assert.notEqual(faceKey(layers, [320, 160]), faceKey(layers, [160, 80]));
    assert.notEqual(
      faceKey(layers, [320, 160]),
      faceKey([drawing, { ...photo, key: "other" }], [320, 160]),
    );
  });
});
