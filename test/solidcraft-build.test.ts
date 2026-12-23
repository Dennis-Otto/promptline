import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import {
  type BuildOptions,
  buildInSolidcraft,
  buildSummary,
  buildThickness,
  designFile,
  MAX_FRAMES,
  type RecordedBuild,
  solidcraftHost,
  type ViewAsk,
  viewPoses,
} from "../src/main/solidcraft/build.ts";
import { Solidcraft } from "../src/main/solidcraft/link.ts";
import { gifOf } from "../src/main/solidcraft/views.ts";
import { memoryWritten } from "../src/main/written-files.ts";
import type { Assembly } from "../src/shared/document/assembly.ts";
import type {
  Document,
  DrawObject,
  Picture,
} from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";
import type { BuildProblem } from "../src/shared/solid/check.ts";
import { LOOK_ANGLES } from "../src/shared/solid/views.ts";
import {
  type Answer,
  type Asked,
  assembledBox,
  BOX_PARTS,
  boxDocument,
  designZip,
  type FakeTab,
  fakeCodec,
  fakeLink,
  JPEG,
  LID_JOINT,
  PNG,
  tabbedLink,
  windowShot,
} from "./solidcraft-fakes.ts";

/** The folder of the builds in the tests, which no test writes to: the files go into a map. */
const FOLDER = path.resolve("builds");

/** A picture as SolidCraft keeps it in its design file, on the floor, facing up. */
function canvas(
  name: string,
  center: [number, number],
  width: number,
  pixels: [number, number],
) {
  return {
    name,
    center,
    angle: 0,
    width,
    pixels,
    plane: { plane: { origin: [0, 0, 3], x_dir: [1, 0, 0], y_dir: [0, 1, 0] } },
  };
}

/** SolidCraft's window as the picture of a build takes it: a camera, and a model in it. */
const WINDOW: Readonly<Record<string, Answer>> = {
  "view.apply": (args) =>
    args.camera
      ? { camera: args.camera }
      : {
          camera: { target: [0, 0, 0], yaw: 0, pitch: 0, distance: 100 },
        },
  screenshot: () => ({
    pictures: [
      windowShot(
        32,
        24,
        // The model shows where the bodies do; none in the window without them.
        shotsTaken++ % 2 === 0 ? [{ x: 10, y: 8, width: 8, height: 6 }] : [],
      ),
    ],
  }),
};
let shotsTaken = 0;

/** The files of a build, written into a map, and the design file that SolidCraft saves, read in turn. */
function files(reads: readonly Uint8Array[] = [designZip()]) {
  const written = new Map<string, string | Uint8Array>();
  const read: string[] = [];
  return {
    written,
    read,
    write: (file: string, data: string | Uint8Array) => {
      written.set(file, data);
    },
    readFile: (file: string) => {
      read.push(file);
      return reads[Math.min(read.length - 1, reads.length - 1)] as Uint8Array;
    },
  };
}

/** The options of a build in the tests. */
function options(
  kept: ReturnType<typeof files>,
  more: Partial<BuildOptions> = {},
): BuildOptions {
  return {
    name: "Box",
    file: null,
    folder: FOLDER,
    library: [],
    write: kept.write,
    read: kept.readFile,
    ...more,
  };
}

/** The box with a lid 10 mm deeper, its holes where they were. */
function deeperLid(document: Document): Document {
  return {
    ...document,
    objects: {
      ...document.objects,
      lid: { ...document.objects.lid, height: 70 } as DrawObject,
    },
  };
}

/** The problems of a kind. */
function kinds(problems: readonly BuildProblem[], kind: string) {
  return problems.filter((problem) => problem.kind === kind);
}

describe("the thickness of a build", () => {
  it("is the assembly's, else that of the material, from the library or its name", () => {
    const box = boxDocument();
    assert.equal(buildThickness(box, []), 3);
    assert.equal(
      buildThickness(box, [{ id: "plywood-3", thickness: 3.2 }]),
      3.2,
    );
    assert.equal(
      buildThickness({ ...box, assembly: { parts: {}, thickness: 4 } }, []),
      4,
    );
    const { material: _material, ...bare } = box;
    assert.equal(buildThickness(bare, []), null);
    assert.equal(
      buildThickness({ ...bare, assembly: { parts: {} } }, []),
      null,
    );
  });
});

describe("a build in SolidCraft", () => {
  it("builds each part flat as on its plates, with its pictures, checks it and takes a picture", async () => {
    const name = ' Box <1/2>: "Lid" \\ a|b?c*\u0001 ';
    const design = path.join(FOLDER, "Box _1_2__ _Lid_ _ a_b_c__.sc");
    const kept = files([
      // SolidCraft puts the PNG's middle where it found the face; the check moves it.
      designZip([
        canvas("Front marks 1", [60, -120], 100, [1000, 400]),
        canvas("Front marks 2", [60, -120], 10, [100, 100]),
      ]),
      designZip([
        canvas("Front marks 1", [60, -120], 100, [1000, 400]),
        canvas("Front marks 2", [45, -115], 10, [100, 100]),
      ]),
    ]);
    const progress: string[] = [];
    const fake = fakeLink({
      ...WINDOW,
      "document.list": () => ({
        documents: [
          // The tab of the last build, which closes; one that the user changed stays.
          { document_id: "d1", path: design.toUpperCase(), dirty: false },
          { document_id: "d2", path: design, dirty: true },
          { document_id: "d3", path: path.join(FOLDER, "Other.sc") },
          { path: design },
          { document_id: "d5", path: 5 },
        ],
      }),
      batch: (args) => {
        const [first] = args.commands as { params: { name?: string } }[];
        if (first?.params.name === "Lid") {
          throw new Error("The sketch of Lid doesn't close.");
        }
        return null;
      },
      // The face of Front's body that its pictures lie on.
      "model.select": () => ({ count: 1, matches: [{ index: 7 }] }),
      "inspect.measure": () => ({
        bodies: [
          {
            name: "Bottom",
            bbox: { min: [10, -70, 0], max: [110, -10, 3] },
            volume_mm3: 18000,
          },
          {
            name: "Front",
            bbox: { min: [10, -140, 0], max: [110, -100, 3] },
            volume_mm3: 12000,
          },
        ],
      }),
      "inspect.interference": () => ({
        interferences: [{ a: "Bottom", b: "Front", volume_mm3: 12.4 }],
      }),
    });
    const built = await buildInSolidcraft(fake.link, boxDocument(), {
      ...options(kept, { name, codec: fakeCodec }),
      progress: (done, total, part) =>
        progress.push(`${done}/${total} ${part}`),
    });
    assert.equal(built.file, design);
    assert.equal(built.parts, 2);
    assert.equal(built.thickness, 3);
    assert.equal(built.assembled, false);
    assert.deepEqual(built.refused, [
      { part: "Lid", why: "The sketch of Lid doesn't close." },
    ]);
    assert.deepEqual(progress, ["1/3 Bottom", "2/3 Lid", "3/3 Front"]);
    assert.deepEqual(built.joints, []);
    // The parts that SolidCraft built go apart their own ways; the one that it
    // refused has none, as it has no placement there.
    assert.deepEqual(
      built.views.map((view) => view.apart !== undefined),
      [true, false, true],
    );
    assert.deepEqual(
      built.views.map(({ apart: _apart, ...view }) => view),
      [
        { body: "Bottom", canvases: [] },
        { body: "Lid", canvases: [] },
        {
          body: "Front",
          canvases: [
            "Front marks 1",
            "Front marks 2",
            "Front marks 3",
            "Front marks 4",
          ],
        },
      ],
    );
    // The outline of each part, and each picture that SolidCraft takes, as a file.
    assert.deepEqual(
      [...kept.written.keys()].map((file) => path.relative(FOLDER, file)),
      [
        "part-1.svg",
        "part-2.svg",
        "part-3.svg",
        "part-3-1.svg",
        "part-3-2.png",
        "part-3-3.jpg",
      ],
    );
    assert.match(
      kept.written.get(path.join(FOLDER, "part-3-1.svg")) as string,
      /^<svg/,
    );
    for (const [file, src] of [
      ["part-3-2.png", PNG],
      ["part-3-3.jpg", JPEG],
    ] as const) {
      const written = kept.written.get(path.join(FOLDER, file)) as Uint8Array;
      assert.equal(
        Buffer.from(written).toString("base64"),
        src.slice(src.indexOf("base64,") + "base64,".length),
        file,
      );
    }
    // The tab of the last build closes, then a new one takes the design.
    const steps = fake.names();
    assert.deepEqual(steps.slice(0, 4), [
      "document.list",
      "document.activate",
      "document.close",
      "file.new",
    ]);
    assert.deepEqual(fake.asked[1]?.args, { document_id: "d1" });
    assert.deepEqual(fake.asked[3]?.args, { name, new_tab: true });
    // Front's body first, then its pictures on the face that SolidCraft gave for its
    // laser side, by its index: a pick by its point alone is refused where the face of
    // another part lies on the same place.
    const batches = fake.asked.filter((each) => each.tool === "batch");
    assert.equal(batches.length, 5);
    assert.ok(batches.every((each) => each.args.verbose === false));
    assert.deepEqual(
      fake.asked.find((each) => each.tool === "inspect.interference")?.args,
      { budget_s: 60 },
    );
    assert.ok(
      ((batches[2] as Asked).args.commands as { command: string }[]).every(
        (step) => step.command !== "canvas.decal",
      ),
    );
    assert.deepEqual(
      fake.asked
        .filter((each) => each.tool === "model.select")
        .map((each) => each.args),
      [
        {
          kind: "face",
          body: "Front",
          type: "plane",
          normal: [0, 0, 1],
          mode: "one",
        },
      ],
    );
    const pictures = batches[3]?.args.commands as {
      command: string;
      params: { face?: unknown; component?: string };
    }[];
    assert.deepEqual(pictures[0]?.params, { component: "Front" });
    assert.deepEqual(pictures.at(-1)?.params, { component: "root" });
    assert.deepEqual(
      pictures.flatMap((step) =>
        step.command === "canvas.decal" ? [step.params.face] : [],
      ),
      [1, 2, 3].map(() => ({ face: [60, -120, 3], body: "Front", index: 7 })),
    );
    // The picture's middle moved where the plate has it, saved and read again.
    assert.deepEqual(batches[4]?.args, {
      commands: [
        {
          command: "canvas.edit",
          params: { canvas: "Front marks 2", center: [45, -115] },
        },
      ],
      verbose: false,
    });
    // Saved, saved after the pictures moved and once more after its own picture, which
    // marks the design changed though it is as built.
    assert.deepEqual(
      fake.asked
        .filter((each) => each.tool === "file.save")
        .map((each) => each.args),
      [{ path: design }, { path: design }, { path: design }],
    );
    assert.equal(fake.names().at(-1), "file.save");
    // Read after the parts, after the pictures moved, and once more as saved last, for
    // the next build to know it.
    assert.deepEqual(kept.read, [design, design, design]);
    // A build anew: each part built, none kept.
    assert.equal(built.rebuilt, 2);
    assert.equal(built.kept, 0);
    assert.equal(built.incremental, false);
    // The check: Lid was refused, a picture of a kind SolidCraft doesn't take, one
    // missing, the parts running into each other.
    assert.deepEqual(kinds(built.problems, "body-missing"), [
      { kind: "body-missing", part: "Lid" },
    ]);
    assert.deepEqual(
      built.problems
        .filter((problem) => problem.kind.startsWith("picture"))
        .map((problem) => [
          problem.kind,
          (problem as { picture: string }).picture,
        ]),
      [
        ["picture-missing", "Front marks 3"],
        ["picture-type", "Front marks 4"],
      ],
    );
    assert.deepEqual(kinds(built.problems, "overlap"), [
      { kind: "overlap", a: "Bottom", b: "Front", volume: 12 },
    ]);
    // A picture of the window, the model cut out of it, as a JPEG.
    assert.equal(
      JSON.parse(Buffer.from(built.picture as Uint8Array).toString()).quality,
      90,
    );
    // Of the model whole and as it stands, from the front corner.
    assert.deepEqual(
      fake.asked
        .filter((each) => each.tool === "view.apply")
        .map(({ args }) => (args.camera as { yaw: number })?.yaw ?? args.view),
      ["iso", LOOK_ANGLES["front-right"][0], LOOK_ANGLES["front-right"][0]],
    );
    assert.deepEqual(
      steps.filter((step) => /^(?:explode|canvas)\./.test(step)),
      [],
    );
  });

  it("builds the parts where the assembly places them, makes the joints and sweeps them", async () => {
    const design = path.resolve("projects", "Box.sc");
    const kept = files();
    const sweeps: unknown[] = [];
    const fake = fakeLink({
      // SolidCraft without a list of its tabs.
      "document.list": () => {
        throw new Error("unknown command");
      },
      "joint.as_built": (args) => {
        if (args.name === "Latch") {
          throw new Error("The latch has no axis.");
        }
        return null;
      },
      "inspect.interference": () => {
        throw new Error("took too long");
      },
      "joint.sweep": (args) => {
        sweeps.push(args);
        if (args.joint === "Lid") {
          return {
            stopped_at: 80.04,
            stopped_by: { a: "Lid:1", b: "Front:1" },
          };
        }
        if (args.to === -20) {
          throw new Error("budget");
        }
        return { stopped_at: 12, stopped_by: null };
      },
    });
    const document = assembledBox({
      ...LID_JOINT,
      Drawer: {
        kind: "slide",
        part: "front",
        base: "bottom",
        from: [0, 0, 0],
        to: [0, 1, 0],
        min: -20,
        max: 30,
      },
      Latch: {
        kind: "hinge",
        part: "front",
        base: "bottom",
        from: [0, 0, 0],
        to: [1, 0, 0],
        min: -10,
        max: 10,
      },
      Ghost: {
        kind: "hinge",
        part: "ghost",
        base: null,
        from: [0, 0, 0],
        to: [1, 0, 0],
        min: 0,
        max: 10,
      },
    });
    const built = await buildInSolidcraft(
      fake.link,
      document,
      options(kept, { file: design }),
    );
    assert.equal(built.file, design);
    assert.equal(built.assembled, true);
    assert.equal(built.parts, 3);
    assert.deepEqual(built.joints, ["Lid", "Drawer"]);
    // Without a codec, no picture.
    assert.equal(built.picture, null);
    // The views take the parts in the order of the assembly.
    assert.deepEqual(
      built.views.map((view) => view.body),
      ["Bottom", "Front", "Lid"],
    );
    // Each part goes apart in the view apart, the bottom in the middle too.
    for (const view of built.views) {
      assert.ok(Math.hypot(...(view.apart ?? [0, 0, 0])) > 0, view.body);
    }
    // The parts that stay grounded, those that move free, then a joint each.
    const ground = fake.asked.find(
      (each) =>
        each.tool === "batch" &&
        (each.args.commands as { command: string }[])[0]?.command ===
          "occurrence.ground",
    );
    assert.ok(ground);
    assert.deepEqual(
      (ground.args.commands as { params: unknown }[]).map(
        (each) => each.params,
      ),
      [
        { occurrence: "Bottom:1", grounded: true },
        { occurrence: "Lid:1", grounded: false },
        { occurrence: "Front:1", grounded: false },
      ],
    );
    const joints = fake.asked.filter((each) => each.tool === "joint.as_built");
    assert.deepEqual(
      joints.map((each) => [each.args.name, each.args.type, each.args.a]),
      [
        ["Lid", "revolute", "Bottom:1"],
        ["Drawer", "slider", "Bottom:1"],
        ["Latch", "revolute", "Bottom:1"],
      ],
    );
    // Saved after the parts, and again after the joints.
    assert.equal(fake.names().filter((step) => step === "file.save").length, 2);
    // Each joint that SolidCraft made, swept toward each limit that isn't 0.
    assert.deepEqual(
      sweeps.map((each) => {
        const sweep = each as { joint: string; to: number; against: string[] };
        return [sweep.joint, sweep.to, sweep.against];
      }),
      [
        ["Lid", 110, ["Bottom:1", "Front:1"]],
        ["Drawer", -20, ["Bottom:1", "Lid:1"]],
        ["Drawer", 30, ["Bottom:1", "Lid:1"]],
      ],
    );
    assert.deepEqual(
      built.problems.filter((problem) => problem.kind.startsWith("joint")),
      [
        { kind: "joint-left", joint: "Ghost" },
        { kind: "joint-failed", joint: "Latch", why: "The latch has no axis." },
        {
          kind: "joint-blocked",
          joint: "Lid",
          reached: 80,
          wanted: 110,
          by: "Front",
        },
        // A sweep that failed checked nothing of its side.
        { kind: "joint-unchecked", joint: "Drawer", reached: 0 },
        { kind: "joint-unchecked", joint: "Drawer", reached: 12 },
      ],
    );
    // SolidCraft measured no bodies: each part is missing; no overlap without its answer.
    assert.equal(kinds(built.problems, "body-missing").length, 3);
    assert.deepEqual(kinds(built.problems, "overlap"), []);
  });

  it("holds the parts glued on others to them, so that they move with them", async () => {
    const sweeps: { occurrences: string[]; against: string[] }[] = [];
    const fake = fakeLink({
      "joint.sweep": (args) => {
        sweeps.push(args as never);
        return { stopped_at: null };
      },
    });
    const glued = (joints: Assembly["joints"] | null): Document => {
      const box = assembledBox(joints);
      return {
        ...box,
        assembly: {
          ...box.assembly,
          parts: {
            ...BOX_PARTS,
            // The front glued on the lid; the bottom on a part that isn't built.
            front: { ...BOX_PARTS.front, on: "lid" },
            bottom: { ...BOX_PARTS.bottom, on: "shelf" },
          },
        } as Assembly,
      };
    };
    const built = await buildInSolidcraft(
      fake.link,
      glued(LID_JOINT),
      options(files()),
    );
    const ground = fake.asked.find(
      (each) =>
        each.tool === "batch" &&
        (each.args.commands as { command: string }[])[0]?.command ===
          "occurrence.ground",
    );
    assert.ok(ground);
    assert.deepEqual(
      (ground.args.commands as { params: unknown }[]).map(
        (each) => each.params,
      ),
      [
        { occurrence: "Bottom:1", grounded: true },
        { occurrence: "Lid:1", grounded: false },
        { occurrence: "Front:1", grounded: false },
      ],
    );
    assert.deepEqual(
      fake.asked
        .filter((each) => each.tool === "joint.as_built")
        .map((each) => [each.args.name, each.args.type, each.args.a]),
      [
        ["Glued Front", "rigid", "Lid:1"],
        ["Lid", "revolute", "Bottom:1"],
      ],
    );
    // The lid sweeps with the front glued on it, against the bottom.
    assert.deepEqual(sweeps, [
      {
        ...sweeps[0],
        occurrences: ["Lid:1", "Front:1"],
        against: ["Bottom:1"],
      },
    ]);
    assert.deepEqual(
      built.problems.filter((problem) => problem.kind.startsWith("joint")),
      [{ kind: "joint-left", joint: "Glued Bottom" }],
    );
    // Without joints, the glue alone; where SolidCraft can't make it, it says why.
    const refusing = fakeLink({
      "joint.as_built": () => {
        throw new Error("The parts don't touch.");
      },
    });
    const alone = await buildInSolidcraft(
      refusing.link,
      glued(null),
      options(files()),
    );
    assert.deepEqual(alone.joints, []);
    assert.deepEqual(
      alone.problems.filter((problem) => problem.kind.startsWith("joint")),
      [
        { kind: "joint-left", joint: "Glued Bottom" },
        {
          kind: "joint-failed",
          joint: "Glued Front",
          why: "The parts don't touch.",
        },
      ],
    );
  });

  it("grounds, glues and joins only the parts that SolidCraft made, and keeps them where it refused one", async () => {
    // A gift of a user: SolidCraft refused a layer of a wall, and the step that grounded
    // all the parts named it, so that it failed and took the whole build with it.
    const sweeps: { against: string[] }[] = [];
    const fake = fakeLink({
      batch: (args) => {
        const steps = args.commands as {
          command: string;
          params: { name?: string; occurrence?: string };
        }[];
        if (steps[0]?.params.name === "Bottom") {
          throw new Error("The sketch of Bottom doesn't close.");
        }
        if (steps.some((step) => step.params.occurrence === "Bottom:1")) {
          throw new Error("invalid parameters: no occurrence `Bottom:1`");
        }
        return null;
      },
      "joint.sweep": (args) => {
        sweeps.push(args as never);
        return { stopped_at: null };
      },
    });
    const document = assembledBox();
    const built = await buildInSolidcraft(
      fake.link,
      {
        ...document,
        assembly: {
          ...(document.assembly as Assembly),
          parts: {
            ...(document.assembly as Assembly).parts,
            // The front is glued on the bottom.
            front: {
              ...(BOX_PARTS.front as NonNullable<typeof BOX_PARTS.front>),
              on: "bottom",
            },
          },
        },
      },
      options(files()),
    );
    assert.deepEqual(built.refused, [
      { part: "Bottom", why: "The sketch of Bottom doesn't close." },
    ]);
    assert.equal(built.parts, 2);
    const ground = fake.asked.find(
      (each) =>
        each.tool === "batch" &&
        (each.args.commands as { command: string }[])[0]?.command ===
          "occurrence.ground",
    );
    assert.deepEqual(
      ((ground as Asked).args.commands as { params: unknown }[]).map(
        (each) => each.params,
      ),
      [
        { occurrence: "Lid:1", grounded: false },
        { occurrence: "Front:1", grounded: true },
      ],
    );
    // The lid's hinge moves on the front, which stays as the world does; the glue of the
    // front on the bottom, which isn't there, is left out and named.
    assert.deepEqual(
      fake.asked
        .filter((each) => each.tool === "joint.as_built")
        .map((each) => [each.args.name, each.args.a, each.args.b]),
      [["Lid", "Front:1", "Lid:1"]],
    );
    assert.deepEqual(built.joints, ["Lid"]);
    assert.deepEqual(
      built.problems.filter((problem) => problem.kind === "joint-left"),
      [{ kind: "joint-left", joint: "Glued Front" }],
    );
    // The sweeps run against the parts that are there.
    assert.deepEqual(
      sweeps.map((each) => each.against),
      [["Front:1"]],
    );
  });

  it("lays the pictures of a part on the face at their point where SolidCraft gives none, and takes the part away where they fail", async () => {
    const fake = fakeLink({
      "model.select": () => {
        throw new Error("unknown command");
      },
      batch: (args) => {
        const [first] = args.commands as { command: string }[];
        if (first?.command === "component.activate") {
          throw new Error("The picture doesn't fit the face.");
        }
        return null;
      },
      // Where even the part can't go again, the build still says why it refused it.
      "selection.delete": () => {
        throw new Error("Nothing selected.");
      },
    });
    const built = await buildInSolidcraft(
      fake.link,
      boxDocument(),
      options(files()),
    );
    assert.deepEqual(built.refused, [
      { part: "Front", why: "The picture doesn't fit the face." },
    ]);
    /** The faces that the pictures of a build were laid on. */
    const faces = (asked: typeof fake.asked) =>
      (
        (
          asked.find(
            (each) =>
              each.tool === "batch" &&
              (each.args.commands as { command: string }[])[0]?.command ===
                "component.activate",
          ) as Asked
        ).args.commands as { command: string; params: { face?: unknown } }[]
      ).flatMap((step) =>
        step.command === "canvas.decal" ? [step.params.face] : [],
      );
    // Each picture at its point, as SolidCraft found no one face.
    assert.deepEqual(faces(fake.asked), [
      [60, -120, 3],
      [60, -120, 3],
      [60, -120, 3],
    ]);
    // The part goes again, so that SolidCraft has it whole or not at all.
    assert.deepEqual(
      fake.asked
        .filter((each) => each.tool === "selection.delete")
        .map((each) => each.args),
      [{ components: ["Front"] }],
    );
    // A SolidCraft that gives a face without its index answers as one that finds none.
    const odd = fakeLink({ "model.select": () => ({ matches: [{}] }) });
    await buildInSolidcraft(odd.link, boxDocument(), options(files()));
    assert.deepEqual(faces(odd.asked)[0], [60, -120, 3]);
  });

  it("tells what it does after its parts: checks them, sweeps the joints and takes the picture", async () => {
    const stages: string[] = [];
    await buildInSolidcraft(fakeLink({ ...WINDOW }).link, assembledBox(), {
      ...options(files(), { codec: fakeCodec }),
      stage: (stage) => stages.push(stage),
    });
    assert.deepEqual(stages, ["check", "joints", "picture"]);
    // Without joints or a codec, it checks alone.
    const alone: string[] = [];
    await buildInSolidcraft(fakeLink().link, boxDocument(), {
      ...options(files()),
      stage: (stage) => alone.push(stage),
    });
    assert.deepEqual(alone, ["check"]);
  });

  it("builds the placed parts without joints, and leaves the picture out where it fails", async () => {
    const fake = fakeLink({
      "document.list": () => ({
        documents: [
          { document_id: "d1", path: path.join(FOLDER, "Design.sc") },
        ],
      }),
      // The old tab can't close: the build goes on.
      "document.activate": () => {
        throw new Error("gone");
      },
      // SolidCraft's window gives no picture.
      "view.apply": () => ({
        camera: { target: [0, 0, 0], yaw: 0, pitch: 0, distance: 1 },
      }),
    });
    const built = await buildInSolidcraft(
      fake.link,
      assembledBox(null),
      // A name of spaces alone gives the file a name of its own.
      options(files(), { name: "   ", codec: fakeCodec }),
    );
    assert.equal(built.file, path.join(FOLDER, "Design.sc"));
    assert.deepEqual(fake.asked[1], {
      tool: "document.activate",
      args: { document_id: "d1" },
    });
    assert.equal(built.picture, null);
    assert.deepEqual(built.joints, []);
    assert.equal(fake.names().includes("joint.as_built"), false);
    assert.equal(fake.names().includes("document.close"), false);
    // Saved, and again after the picture that it tried.
    assert.equal(fake.names().filter((step) => step === "file.save").length, 2);
  });

  it("says why it builds nothing: no thickness, or nothing cut out", async () => {
    const { material: _material, ...bare } = boxDocument();
    const fake = fakeLink();
    await assert.rejects(buildInSolidcraft(fake.link, bare, options(files())), {
      name: "DocumentError",
      refusal: { key: "solidcraft.noThickness" },
      message: /The thickness of the material isn't known/,
    });
    const uncut: Document = {
      ...boxDocument(),
      layers: boxDocument().layers.map((layer) => ({
        ...layer,
        process: "engrave-vector",
      })),
    };
    await assert.rejects(
      buildInSolidcraft(fake.link, uncut, options(files())),
      {
        name: "DocumentError",
        refusal: { key: "solidcraft.nothingCut" },
        message: /Nothing is cut out/,
      },
    );
    // Nothing went to SolidCraft.
    assert.deepEqual(fake.asked, []);
  });
});

describe("a build again of the same design", () => {
  /** The pictures on the front as SolidCraft keeps them, each where its plate has it. */
  const FRONT_MARKS = designZip([
    canvas("Front marks 1", [60, -120], 100, [1000, 400]),
    canvas("Front marks 2", [45, -115], 10, [100, 100]),
  ]);

  /** The steps asked of SolidCraft since a count of them. */
  function since(fake: ReturnType<typeof tabbedLink>, from: number) {
    return fake.asked.slice(from);
  }

  /**
   * A first build of a design in a SolidCraft with tabs, and what a build again takes:
   * the tab of the first build and its record, with the files as the first left them.
   */
  async function first(
    document: Document,
    answers: Readonly<Record<string, Answer>> = {},
    reads: readonly Uint8Array[] = [FRONT_MARKS],
  ) {
    const fake = tabbedLink(answers);
    const kept = files(reads);
    const { record, ...result } = await buildInSolidcraft(
      fake.link,
      document,
      options(kept),
    );
    return {
      fake,
      kept,
      result,
      record,
      again: (changed: Document, more: Partial<BuildOptions> = {}) =>
        buildInSolidcraft(
          fake.link,
          changed,
          options(kept, { earlier: { tab: "tab-1", record }, ...more }),
        ),
    };
  }

  it("builds only the parts that changed, came or went, in the tab of the last build, and keeps the others", async () => {
    const box = boxDocument();
    const { fake, kept, record, again } = await first(box);
    // What went into each part, as hashes; the front's pictures as SolidCraft has them.
    assert.deepEqual([...record.parts.keys()], ["Bottom", "Lid", "Front"]);
    assert.ok(
      [...record.parts.values()].every((hash) => /^[0-9a-f]{64}$/.test(hash)),
    );
    assert.deepEqual(record.canvases.get("Front"), [
      "Front marks 1",
      "Front marks 2",
    ]);
    assert.deepEqual(record.canvases.get("Lid"), []);
    assert.deepEqual(record.joints, []);
    assert.equal(record.file, path.join(FOLDER, "Box.sc"));
    assert.equal(record.thickness, 3);
    assert.match(record.saved as string, /^[0-9a-f]{64}$/);
    // The lid grows: only the lid goes and comes again, in the same tab.
    const before = fake.asked.length;
    kept.written.clear();
    const progress: string[] = [];
    const deeper = deeperLid(box);
    const built = await again(deeper, {
      progress: (done, total, part) =>
        progress.push(`${done}/${total} ${part}`),
    });
    assert.equal(built.incremental, true);
    assert.equal(built.rebuilt, 1);
    assert.equal(built.kept, 2);
    assert.equal(built.parts, 3);
    assert.deepEqual(progress, ["1/1 Lid"]);
    const steps = since(fake, before);
    assert.deepEqual(
      steps.slice(0, 6).map((each) => each.tool),
      [
        "document.list",
        "document.activate",
        "selection.delete",
        "batch",
        "file.save",
        "inspect.measure",
      ],
    );
    assert.deepEqual(steps[1]?.args, { document_id: "tab-1" });
    assert.deepEqual(steps[2]?.args, { components: ["Lid"] });
    assert.deepEqual(steps[4]?.args, { path: record.file });
    const batches = since(fake, before).filter((each) => each.tool === "batch");
    assert.equal(batches.length, 1);
    const [create] = (batches[0]?.args.commands ?? []) as {
      params: { name?: string };
    }[];
    assert.equal(create?.params.name, "Lid");
    assert.deepEqual(
      [...kept.written.keys()].map((file) => path.relative(FOLDER, file)),
      ["part-2.svg"],
    );
    assert.equal(fake.names().filter((step) => step === "file.new").length, 1);
    assert.deepEqual(
      fake.tabs.map((tab) => tab.document_id),
      ["tab-1"],
    );
    // The front's mark moves and the bottom goes: its pictures go first, then the
    // parts that changed or went; the lid stays as built.
    const moved: Document = {
      ...deeper,
      layers: deeper.layers.map((layer) => ({
        ...layer,
        objects: layer.objects.filter((id) => id !== "bottom"),
      })),
      objects: {
        ...deeper.objects,
        mark: {
          ...deeper.objects.mark,
          transform: [1, 0, 0, 1, 22, 110],
        } as DrawObject,
      },
    };
    const { bottom: _bottom, ...withoutBottom } = moved.objects;
    const third = await buildInSolidcraft(
      fake.link,
      { ...moved, objects: withoutBottom },
      options(kept, { earlier: { tab: "tab-1", record: built.record } }),
    );
    assert.equal(third.incremental, true);
    assert.equal(third.rebuilt, 1);
    assert.equal(third.kept, 1);
    assert.equal(third.parts, 2);
    assert.deepEqual(
      fake.asked
        .filter((each) => each.tool === "selection.delete")
        .slice(1)
        .map((each) => each.args),
      [
        { canvases: ["Front marks 1", "Front marks 2"] },
        { components: ["Bottom", "Front"] },
      ],
    );
    assert.deepEqual([...third.record.parts.keys()], ["Lid", "Front"]);
  });

  it("builds a part again whose picture shows something else, and keeps one whose picture is the same", async () => {
    const box = boxDocument();
    const { record, again } = await first(box);
    const photo = box.objects.photo as Picture;
    // The same picture as another object, as after undo: nothing to build.
    const copied: Document = {
      ...box,
      objects: { ...box.objects, photo: { ...photo, src: `${photo.src}` } },
    };
    const same = await again(copied);
    assert.equal(same.rebuilt, 0);
    assert.equal(same.kept, 3);
    assert.deepEqual([...same.record.parts], [...record.parts]);
    // Another picture in the same place: the front again, the others kept.
    const other: Document = {
      ...box,
      objects: {
        ...box.objects,
        photo: { ...photo, src: `${photo.src.slice(0, -2)}A=` },
      },
    };
    const changed = await again(other);
    assert.equal(changed.rebuilt, 1);
    assert.equal(changed.kept, 2);
    assert.notEqual(
      changed.record.parts.get("Front"),
      record.parts.get("Front"),
    );
    assert.equal(changed.record.parts.get("Lid"), record.parts.get("Lid"));
  });

  it("builds a part again that lies elsewhere now, though it is as it was", async () => {
    const box = assembledBox(null);
    const { fake, again } = await first(box);
    const before = fake.asked.length;
    const built = await again({
      ...box,
      assembly: {
        parts: {
          ...BOX_PARTS,
          lid: { at: [0, 60, 50], facing: "up", turn: 0 },
        },
      },
    });
    assert.equal(built.incremental, true);
    assert.deepEqual([built.rebuilt, built.kept], [1, 2]);
    assert.deepEqual(
      since(fake, before).find((each) => each.tool === "selection.delete")
        ?.args,
      { components: ["Lid"] },
    );
  });

  it("makes the joints again, after taking away those that the last build made", async () => {
    let lidRefused = true;
    const glued: Document = {
      ...assembledBox(LID_JOINT),
      assembly: {
        parts: { ...BOX_PARTS, front: { ...BOX_PARTS.front, on: "lid" } },
        joints: LID_JOINT,
      } as Assembly,
    };
    // A design file without pictures, so that none moves.
    const { fake, record, again } = await first(
      glued,
      {
        "joint.as_built": (args) => {
          if (args.name === "Lid" && lidRefused) {
            throw new Error("The hinge has no axis.");
          }
          return null;
        },
        "joint.sweep": () => ({ stopped_at: null }),
      },
      [designZip()],
    );
    // The glue that SolidCraft made; the joint that it refused isn't there to take away.
    assert.deepEqual(record.joints, ["Glued Front"]);
    lidRefused = false;
    const before = fake.asked.length;
    const built = await again(glued);
    assert.equal(built.incremental, true);
    assert.equal(built.rebuilt, 0);
    assert.equal(built.kept, 3);
    assert.deepEqual(built.joints, ["Lid"]);
    const steps = since(fake, before);
    assert.deepEqual(
      steps
        .filter((each) => each.tool === "selection.delete")
        .map((each) => each.args),
      [{ joints: ["Glued Front"] }],
    );
    // No part built again; the parts grounded and held as before.
    const batches = steps.filter((each) => each.tool === "batch");
    assert.deepEqual(
      batches.map(
        (each) => (each.args.commands as { command: string }[])[0]?.command,
      ),
      ["occurrence.ground"],
    );
    assert.deepEqual(
      steps
        .filter((each) => each.tool === "joint.as_built")
        .map((each) => each.args.name),
      ["Glued Front", "Lid"],
    );
    assert.deepEqual(built.record.joints, ["Glued Front", "Lid"]);
  });

  it("builds a part that SolidCraft refused last time again, with nothing to take away", async () => {
    let refusing = true;
    const { fake, record, again } = await first(boxDocument(), {
      batch: (args) => {
        const [step] = args.commands as { params: { name?: string } }[];
        if (refusing && step?.params.name === "Lid") {
          throw new Error("The sketch of Lid doesn't close.");
        }
        return null;
      },
    });
    assert.deepEqual([...record.parts.keys()], ["Bottom", "Front"]);
    assert.equal(record.canvases.has("Lid"), false);
    refusing = false;
    const before = fake.asked.length;
    const built = await again(boxDocument());
    assert.equal(built.incremental, true);
    assert.equal(built.rebuilt, 1);
    assert.equal(built.kept, 2);
    assert.deepEqual(built.refused, []);
    assert.equal(
      since(fake, before).some((each) => each.tool === "selection.delete"),
      false,
    );
  });

  it("builds all of it anew in a new tab where it isn't sure of the tab of the last build", async () => {
    const box = boxDocument();
    const cases: [
      string,
      (setup: Awaited<ReturnType<typeof first>>) => Promise<unknown>,
    ][] = [
      [
        "another file",
        ({ again }) => again(box, { file: path.resolve("projects", "Box.sc") }),
      ],
      [
        "another thickness",
        ({ again }) =>
          again(box, { library: [{ id: "plywood-3", thickness: 4 }] }),
      ],
      [
        "a file that it couldn't read",
        ({ fake, kept, record }) =>
          buildInSolidcraft(
            fake.link,
            box,
            options(kept, {
              earlier: { tab: "tab-1", record: { ...record, saved: null } },
            }),
          ),
      ],
      [
        "its tab closed",
        ({ fake, again }) => {
          fake.tabs.splice(0);
          return again(box);
        },
      ],
      [
        "its tab changed by the user",
        ({ fake, again }) => {
          (fake.tabs[0] as FakeTab).dirty = true;
          return again(box);
        },
      ],
      [
        "its file saved with the user's changes",
        ({ again }) =>
          again(box, { read: () => designZip([{ name: "The user's" }]) }),
      ],
      [
        "its file gone",
        ({ again }) =>
          again(box, {
            read: () => {
              throw new Error("ENOENT");
            },
          }).catch(() => "unread"),
      ],
    ];
    for (const [why, build] of cases) {
      const setup = await first(box);
      const before = setup.fake.asked.length;
      const built = (await build(setup)) as RecordedBuild | "unread";
      const steps = since(setup.fake, before).map((each) => each.tool);
      assert.equal(steps.includes("file.new"), true, why);
      assert.equal(steps.includes("selection.delete"), false, why);
      if (built !== "unread") {
        assert.equal(built.incremental, false, why);
        assert.equal(built.rebuilt, 3, why);
        assert.equal(built.kept, 0, why);
      }
    }
  });

  it("builds all of it anew in a new tab where a step in the tab of the last build fails", async () => {
    const box = boxDocument();
    const cases: [
      string,
      Readonly<Record<string, Answer>>,
      boolean,
      (readonly Uint8Array[])?,
    ][] = [
      [
        "the tab doesn't come to the front",
        {
          "document.activate": () => {
            if (activations++ === 0) {
              throw new Error("gone");
            }
            return null;
          },
        },
        false,
      ],
      [
        "SolidCraft can't delete all",
        {
          "selection.delete": () => ({ would_fail: ["Lid"], skipped: [] }),
        },
        true,
      ],
      [
        "SolidCraft refuses to delete",
        {
          "selection.delete": () => {
            throw new Error("Lid is in use.");
          },
        },
        true,
      ],
      [
        "a picture of a part taken away stays",
        { "selection.delete": () => ({ would_fail: [], skipped: [] }) },
        true,
        [
          FRONT_MARKS,
          FRONT_MARKS,
          FRONT_MARKS,
          designZip([
            canvas("Front marks 1", [60, -120], 100, [1000, 400]),
            canvas("Front marks 1", [60, -120], 100, [1000, 400]),
          ]),
        ],
      ],
      [
        "a body of a part taken away stays",
        {
          "inspect.measure": () => ({
            bodies: [
              { name: "Lid", bbox: { min: [0, 0, 0], max: [1, 1, 1] } },
              { name: "Lid (2)", bbox: { min: [0, 0, 0], max: [1, 1, 1] } },
            ],
          }),
        },
        true,
      ],
    ];
    let activations = 0;
    for (const [why, answers, saved, reads] of cases) {
      activations = 0;
      const { fake, again } = await first(box, answers, reads);
      const before = fake.asked.length;
      const built = await again(deeperLid(box));
      assert.equal(built.incremental, false, why);
      assert.equal(built.rebuilt, 3, why);
      const steps = since(fake, before).map((each) => each.tool);
      // The build anew closes the tab that it gave up, then opens a new one.
      const fresh = steps.indexOf("file.new");
      assert.deepEqual(
        steps.slice(fresh - 3, fresh),
        ["document.list", "document.activate", "document.close"],
        why,
      );
      // Saved first where the tab came to the front, so that the build anew closes it
      // as one that the user didn't change.
      assert.equal(steps[fresh - 4] === "file.save", saved, why);
      assert.deepEqual(
        fake.tabs.map((tab) => tab.document_id),
        ["tab-2"],
        why,
      );
    }
  });

  it("goes on to the build anew where saving the tab that it gives up fails", async () => {
    let failing = false;
    let tabs: FakeTab[] = [];
    const { fake, again } = await first(boxDocument(), {
      "selection.delete": () => {
        failing = true;
        throw new Error("Lid is in use.");
      },
      "file.save": () => {
        if (failing) {
          failing = false;
          // The tab stays changed, as SolidCraft keeps what it couldn't save.
          for (const tab of tabs) {
            tab.dirty = tab.active;
          }
          throw new Error("The disk is full.");
        }
        return {};
      },
    });
    tabs = fake.tabs;
    const built = await again(deeperLid(boxDocument()));
    assert.equal(built.incremental, false);
    // The tab that it gave up stays, changed, beside the new one.
    assert.deepEqual(
      fake.tabs.map((tab) => tab.document_id),
      ["tab-1", "tab-2"],
    );
  });
});

describe("the words of a build", () => {
  it("say how many parts it built, or built anew and kept", () => {
    const en = textOf("en");
    const de = textOf("de");
    const where = { file: path.resolve("projects", "Box.sc"), spared: null };
    const anew = { ...where, rebuilt: 0, kept: 0, incremental: false };
    const again = { ...where, parts: 4, incremental: true };
    assert.equal(
      buildSummary({ ...anew, parts: 1 }, en),
      "Built 1 part in SolidCraft.",
    );
    assert.equal(
      buildSummary({ ...anew, parts: 3 }, de),
      "3 Teile in SolidCraft gebaut.",
    );
    assert.equal(
      buildSummary({ ...again, rebuilt: 1, kept: 3 }, en),
      "Rebuilt 1 part, kept 3 as built.",
    );
    assert.equal(
      buildSummary({ ...again, rebuilt: 3, kept: 1 }, en),
      "Rebuilt 3 parts, kept 1 as built.",
    );
    assert.equal(
      buildSummary({ ...again, rebuilt: 1, kept: 3 }, de),
      "1 Teil neu gebaut, 3 unverändert übernommen.",
    );
  });

  it("say where the model is, where the build left a file that the user may have changed", () => {
    const beside = {
      parts: 3,
      rebuilt: 3,
      kept: 0,
      incremental: false,
      file: path.resolve("projects", "Box (2).sc"),
      spared: path.resolve("projects", "Box.sc"),
    };
    assert.equal(
      buildSummary(beside, textOf("en")),
      "Built 3 parts in SolidCraft. Box.sc stays as it is, as you may have changed it: this model is in Box (2).sc.",
    );
    assert.equal(
      buildSummary(beside, textOf("de")),
      "3 Teile in SolidCraft gebaut. Box.sc bleibt, wie es ist, da du es geändert haben könntest: Dieses Modell liegt in Box (2).sc.",
    );
  });
});

describe("the design file that the user changed in SolidCraft", () => {
  const box = path.resolve("projects", "Box.sc");
  const second = path.resolve("projects", "Box (2).sc");
  const third = path.resolve("projects", "Box (3).sc");
  const project = { name: "Box", file: box, library: [] };
  const mine = designZip([{ name: "The user's" }]);

  /**
   * A SolidCraft whose saves go to a disk, each as other bytes, and Promptline with what
   * it noted of them, which a start of Promptline anew keeps.
   */
  function disk(lies: readonly (readonly [string, Uint8Array])[] = []) {
    const files = new Map(lies);
    let saves = 0;
    const fake = tabbedLink({
      ...WINDOW,
      "file.save": ({ path: file }) => {
        saves += 1;
        files.set(file as string, designZip([{ name: `save ${saves}` }]));
        return {};
      },
      "doc.open": () => ({}),
    });
    const written = memoryWritten();
    const start = () =>
      solidcraftHost(fake.link, FOLDER, {
        write: () => {},
        read: (file) => {
          const held = files.get(file);
          if (!held) {
            throw new Error("ENOENT");
          }
          return held;
        },
        codec: fakeCodec,
        designs: { ...written, exists: (file) => files.has(file) },
      });
    return { files, fake, start };
  }

  it("stays as it is, its tab too, and the builds after it go beside it", async () => {
    const { files, fake, start } = disk();
    const solid = start();
    const first = await solid.build(boxDocument(), project);
    assert.deepEqual([first.file, first.spared], [box, null]);
    // Its own file, which no one changed: the next build changes it in place.
    const again = await solid.build(deeperLid(boxDocument()), project);
    assert.deepEqual([again.file, again.spared], [box, null]);
    assert.equal(again.incremental, true);
    // The user drills a hole there and saves it.
    files.set(box, mine);
    const beside = await solid.build(boxDocument(), project);
    assert.deepEqual([beside.file, beside.spared], [second, box]);
    assert.equal(beside.incremental, false);
    assert.equal(files.get(box), mine);
    assert.deepEqual(
      fake.tabs.map((tab) => tab.path),
      [box, second],
    );
    // The builds after it are of the file beside it, in place where they can be.
    const later = await solid.build(deeperLid(boxDocument()), project);
    assert.deepEqual([later.file, later.spared], [second, box]);
    assert.equal(later.incremental, true);
    // Changed too: the next number, and both stay.
    files.set(second, mine);
    const last = await solid.build(boxDocument(), project);
    assert.deepEqual([last.file, last.spared], [third, second]);
    assert.equal(files.get(box), mine);
    assert.equal(files.get(second), mine);
  });

  it("stays after a start of Promptline too, which knows its own files from before", async () => {
    const { files, fake, start } = disk();
    await start().build(boxDocument(), project);
    const known = await start().build(boxDocument(), project);
    assert.deepEqual([known.file, known.spared], [box, null]);
    files.set(box, mine);
    const beside = await start().build(boxDocument(), project);
    assert.deepEqual([beside.file, beside.spared], [second, box]);
    assert.equal(files.get(box), mine);
    // Read back after another start, the design is that of the last build.
    fake.tabs.splice(0);
    await start().readBack(boxDocument(), project);
    assert.deepEqual(
      fake.asked.findLast((each) => each.tool === "doc.open")?.args,
      { path: second, new_tab: true },
    );
  });

  it("is every one that nobody noted, such as one of an older Promptline, or that can't be read", async () => {
    const { files, start } = disk([[box, mine]]);
    const beside = await start().build(boxDocument(), project);
    assert.deepEqual([beside.file, beside.spared], [second, box]);
    assert.equal(files.get(box), mine);
    // There, but held by another program: nobody knows what it is.
    const held = disk([[box, mine]]);
    const { get } = held.files;
    held.files.get = (file) =>
      file === box ? undefined : get.call(held.files, file);
    const spared = await held.start().build(boxDocument(), project);
    assert.deepEqual([spared.file, spared.spared], [second, box]);
  });

  it("isn't one that only a view of Promptline saved again", async () => {
    const { start } = disk();
    const solid = start();
    const still: ViewAsk = {
      look: "front-right",
      pose: {},
      moves: [],
      orbit: false,
      apart: false,
      steps: false,
      seconds: null,
      upTo: null,
      focus: [],
      pictures: true,
    };
    await solid.view(boxDocument(), project, still);
    await solid.view(boxDocument(), project, still);
    const built = await start().build(boxDocument(), project);
    assert.deepEqual([built.file, built.spared], [box, null]);
  });
});

describe("the poses of a view", () => {
  const ask = (more: Partial<ViewAsk> = {}): ViewAsk => ({
    look: "front-right",
    pose: {},
    moves: [],
    orbit: false,
    apart: false,
    steps: false,
    seconds: null,
    upTo: null,
    focus: [],
    pictures: true,
    ...more,
  });

  it("takes the joints by their names, min and max as far as each goes", () => {
    assert.deepEqual(
      viewPoses(
        assembledBox(),
        ask({ pose: { Lid: "max" }, moves: [{ Lid: "min" }, { Lid: 45 }] }),
      ),
      { pose: { Lid: 110 }, moves: [{ Lid: 0 }, { Lid: 45 }] },
    );
    assert.deepEqual(viewPoses(boxDocument(), ask()), { pose: {}, moves: [] });
  });

  it("names the joints there are where it doesn't know one", () => {
    assert.throws(
      () => viewPoses(assembledBox(), ask({ moves: [{ Door: 30 }] })),
      {
        name: "DocumentError",
        message: "No joint is named Door: the joints are Lid.",
      },
    );
    assert.throws(
      () => viewPoses(boxDocument(), ask({ pose: { Lid: "max" } })),
      /the assembly has no joints yet; set_joints gives them/,
    );
  });
});

describe("where the design of a project goes", () => {
  it("lies beside the project as .sc; nowhere for a project without a file", () => {
    assert.equal(designFile(null), null);
    assert.equal(designFile("/a/Box.promptline"), "/a/Box.sc");
    assert.equal(designFile("/a/Box.PROMPTLINE"), "/a/Box.sc");
    assert.equal(designFile("/a/Box"), "/a/Box.sc");
  });
});

describe("SolidCraft as the app uses it", () => {
  const project = { name: "Box", file: null, library: [] };
  const still: ViewAsk = {
    look: "front-right",
    pose: {},
    moves: [],
    orbit: false,
    apart: false,
    steps: false,
    seconds: null,
    upTo: null,
    focus: [],
    pictures: true,
  };
  /** A SolidCraft that has the design of the last build open, or not. */
  function host(
    open: { listed: boolean | "fails"; id?: boolean } = { listed: true },
  ) {
    const kept = files();
    const fake = fakeLink({
      ...WINDOW,
      // Each joint moves as far as it should.
      "joint.sweep": () => ({ stopped_at: null }),
      "document.list": () => {
        if (open.listed === "fails") {
          throw new Error("unknown command");
        }
        return {
          documents: open.listed
            ? [
                {
                  ...(open.id === false ? {} : { document_id: "d1" }),
                  path: path.join(FOLDER, "Box.sc"),
                },
              ]
            : [],
        };
      },
    });
    // The GIFs that the host asked for, made here as the work thread would.
    const gifs: { frames: number; width: number; height: number }[] = [];
    return {
      fake,
      kept,
      gifs,
      host: solidcraftHost(
        fake.link,
        FOLDER,
        {
          write: kept.write,
          read: kept.readFile,
          codec: fakeCodec,
        },
        async (frames, width, height) => {
          gifs.push({ frames: frames.length, width, height });
          return gifOf(frames, width, height);
        },
      ),
    };
  }

  it("says whether SolidCraft is there, and builds in the folder of its own", async () => {
    const { host: solid, kept } = host();
    assert.deepEqual(await solid.status(), { installed: true, running: true });
    const built = await solid.build(boxDocument(), project);
    assert.equal(built.file, path.join(FOLDER, "Box.sc"));
    assert.ok(kept.written.has(path.join(FOLDER, "part-1.svg")));
  });

  it("says what it does while it builds, how far it came, and when it is done with all", async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fake = fakeLink({
      // SolidCraft takes a while over the lid.
      batch: async (args) => {
        const [first] = args.commands as { params: { name?: string } }[];
        if (first?.params.name === "Lid") {
          await held;
        }
        return null;
      },
    });
    const solid = solidcraftHost(fake.link, FOLDER, {
      write: () => {},
      read: () => designZip(),
    });
    assert.equal(solid.busy(), null);
    const told: string[] = [];
    let begun: () => void = () => {};
    const begins = new Promise<void>((resolve) => {
      begun = resolve;
    });
    const building = solid.build(boxDocument(), {
      ...project,
      progress: (done, total, part) => {
        told.push(`${done}/${total} ${part}`);
        begun();
      },
      stage: (stage) => told.push(`${stage}, then ${solid.busy()?.stage}`),
    });
    // A reading back waits behind it.
    const reading = solid.readBack(boxDocument(), { file: null, library: [] });
    // A build that fails before its first part ends the test, rather than hang it.
    await Promise.race([begins, building]);
    const busy = solid.busy();
    assert.deepEqual(
      { ...busy, started: typeof busy?.started },
      {
        kind: "build",
        started: "number",
        done: 1,
        total: 3,
        part: "Bottom",
        stage: null,
      },
    );
    let idle = false;
    const done = solid.idle().then(() => {
      idle = true;
    });
    release();
    await building;
    assert.deepEqual(told, [
      "1/3 Bottom",
      "2/3 Lid",
      "3/3 Front",
      "check, then check",
    ]);
    await reading.catch(() => undefined);
    await done;
    assert.equal(idle, true);
    assert.equal(solid.busy(), null);
  });

  it("shows the last build where the design didn't change and SolidCraft still has it open", async () => {
    const { host: solid, fake, gifs } = host();
    const document = boxDocument();
    const first = await solid.view(document, project, still);
    assert.ok(first.built);
    assert.equal(first.view.kind, "picture");
    const builds = () =>
      fake.names().filter((step) => step === "file.new").length;
    assert.equal(builds(), 1);
    const again = await solid.view(document, project, {
      ...still,
      steps: true,
    });
    assert.equal(again.built, null);
    assert.equal(again.view.kind, "animation");
    assert.equal(again.view.frames, 3);
    // Its GIF made where the host was told, of all its frames: the picture alone needs none.
    assert.equal(gifs.length, 1);
    assert.equal(gifs[0]?.frames, 3);
    assert.equal(builds(), 1);
    // The tab of the design comes to the front.
    assert.deepEqual(
      fake.asked.findLast((each) => each.tool === "document.activate")?.args,
      { document_id: "d1" },
    );
    // A changed design builds again, in the tab of its last build, which SolidCraft has
    // as the build left it: only what changed, here nothing.
    const changed = await solid.view(boxDocument(), project, still);
    assert.ok(changed.built);
    assert.equal(changed.built.incremental, true);
    assert.equal(changed.built.kept, 3);
    assert.equal(changed.built.rebuilt, 0);
    assert.equal(builds(), 1);
  });

  it("shows the tab of its build, not an earlier one of the file that the user changed, and keeps it saved", async () => {
    const file = path.join(FOLDER, "Box.sc");
    // An earlier build that the user changed stays open, listed after the new one; the
    // new one is in front once built, and changed by each view until saved again.
    let tabs: {
      document_id: string;
      path: string;
      dirty: boolean;
      active?: boolean;
    }[] = [{ document_id: "old", path: file, dirty: true }];
    let opens = true;
    let saves = true;
    const kept = files();
    const fake = fakeLink({
      ...WINDOW,
      "document.list": () => ({ documents: tabs }),
      "file.save": () => {
        if (!saves) {
          throw new Error("The disk is full.");
        }
        return {};
      },
      "file.new": () => {
        if (opens) {
          tabs = [
            { document_id: "new", path: file, dirty: false, active: true },
            ...tabs.map((each) => ({ ...each, active: false })),
          ];
        }
        return {};
      },
    });
    const solid = solidcraftHost(fake.link, FOLDER, {
      write: kept.write,
      read: kept.readFile,
      codec: fakeCodec,
    });
    const document = boxDocument();
    await solid.view(document, project, still);
    const saved = () =>
      fake.names().filter((step) => step === "file.save").length;
    const afterBuild = saved();
    // The view of the build, not of the changed tab before it, saved again after.
    const again = await solid.view(document, project, still);
    assert.equal(again.built, null);
    assert.deepEqual(
      fake.asked.findLast((each) => each.tool === "document.activate")?.args,
      { document_id: "new" },
    );
    assert.equal(saved(), afterBuild + 1);
    assert.equal(fake.names().at(-1), "file.save");
    // Read back from the tab of the build, too.
    await solid.readBack(document, project);
    assert.deepEqual(
      fake.asked.findLast((each) => each.tool === "document.activate")?.args,
      { document_id: "new" },
    );
    // Changed by the user since, the view leaves it unsaved.
    tabs = tabs.map((each) => ({ ...each, dirty: true }));
    await solid.view(document, project, still);
    assert.equal(saved(), afterBuild + 1);
    // Gone, it builds again; a tab in front of another file names none of the build,
    // which then is the last of its file.
    tabs = [];
    const rebuilt = await solid.view(document, project, still);
    assert.ok(rebuilt.built);
    opens = false;
    tabs = [
      { document_id: "a", path: file, dirty: true, active: false },
      { document_id: "b", path: file, dirty: true, active: false },
      {
        document_id: "other",
        path: path.join(FOLDER, "Other.sc"),
        dirty: false,
        active: true,
      },
    ];
    await solid.build(document, project);
    // Saved by the build; where saving again after the view fails, the view is there all the same.
    tabs = tabs.map((each) => ({ ...each, dirty: false }));
    saves = false;
    const shown = await solid.view(document, project, still);
    assert.equal(shown.view.kind, "picture");
    assert.deepEqual(
      fake.asked.findLast((each) => each.tool === "document.activate")?.args,
      { document_id: "b" },
    );
  });

  it("builds again in place after a view, which saved the design as it left it", async () => {
    // Each save writes the design file anew, as SolidCraft keeps its camera in it.
    let saves = 0;
    let disk = designZip();
    const fake = tabbedLink({
      ...WINDOW,
      "file.save": () => {
        saves += 1;
        disk = designZip([{ name: `camera ${saves}` }]);
        return {};
      },
    });
    const solid = solidcraftHost(fake.link, FOLDER, {
      write: () => {},
      read: () => disk,
      codec: fakeCodec,
    });
    const document = boxDocument();
    const shown = await solid.view(document, project, still);
    assert.equal(shown.built?.incremental, false);
    const deeper = deeperLid(document);
    const built = await solid.build(deeper, project);
    assert.equal(built.incremental, true);
    assert.equal(built.rebuilt, 1);
    assert.equal(built.kept, 2);
    // What the next build takes stays with the host.
    assert.equal("record" in built, false);
    const builds = () =>
      fake.names().filter((step) => step === "file.new").length;
    assert.equal(builds(), 1);
    // The user changes the model in SolidCraft and saves it; a view of it, saved after,
    // doesn't make it the host's again: the next build is anew.
    disk = designZip([{ name: "The user's" }]);
    const again = await solid.view(deeper, project, still);
    assert.equal(again.built, null);
    const anew = await solid.build(document, project);
    assert.equal(anew.incremental, false);
    assert.equal(builds(), 2);
  });

  it("measures the model anew for a view once the user changed it in SolidCraft, saved there or not", async () => {
    /** What SolidCraft was busy with at each measurement. */
    const works: unknown[] = [];
    let saves = 0;
    let disk = designZip();
    const fake = tabbedLink({
      ...WINDOW,
      "file.save": () => {
        saves += 1;
        disk = designZip([{ name: `camera ${saves}` }]);
        return {};
      },
      "inspect.measure": () => {
        works.push(solid.busy()?.kind);
        return {
          bodies: ["Bottom", "Lid", "Front"].map((name, at) => ({
            name,
            bbox: { min: [0, 0, at * 10], max: [100, 60, at * 10 + 3] },
          })),
        };
      },
    });
    const solid = solidcraftHost(fake.link, FOLDER, {
      write: () => {},
      read: () => disk,
      codec: fakeCodec,
    });
    const document = boxDocument();
    await solid.build(document, project);
    /** How often a view of a step of a guide measured the model. */
    const measured = async () => {
      const before = fake.asked.length;
      const { built } = await solid.view(document, project, {
        ...still,
        focus: [1],
      });
      assert.equal(built, null);
      return fake.asked
        .slice(before)
        .filter((each) => each.tool === "inspect.measure").length;
    };
    assert.equal(await measured(), 1);
    // The next view takes what the one before measured.
    assert.equal(await measured(), 0);
    // The user moves a part in SolidCraft, and doesn't save it.
    (fake.tabs[0] as FakeTab).dirty = true;
    assert.equal(await measured(), 1);
    // Or saves it there.
    (fake.tabs[0] as FakeTab).dirty = false;
    disk = designZip([{ name: "The user's" }]);
    assert.equal(await measured(), 1);
    await solid.readBack(document, project);
    assert.deepEqual(works, ["build", "view", "view", "view", "read"]);
  });

  it("fails where SolidCraft is closed in the middle of a build, and saves nothing of it", async () => {
    // Each window that starts is empty; the first closes while it takes the second part.
    const windows: { steps: string[] }[] = [];
    const link = new Solidcraft({
      programs: () => ({ app: "solidcraft", cli: "solidcraft-cli" }),
      listening: async () => true,
      launch: () => {},
      wait: async () => {},
      open: async () => {
        const window = { steps: [] as string[] };
        windows.push(window);
        return {
          call: async (tool, args) => {
            const step = tool === "call_command" ? String(args.id) : tool;
            const batches = window.steps.filter((each) => each === "batch");
            window.steps.push(step);
            if (windows.length === 1 && step === "batch" && batches.length) {
              throw new Error("Connection closed");
            }
            return { text: "", data: null, pictures: [] };
          },
          close: async () => {},
        };
      },
    });
    const solid = solidcraftHost(link, FOLDER, {
      write: () => {},
      read: () => designZip(),
    });
    const told: string[] = [];
    await assert.rejects(
      solid.build(boxDocument(), {
        ...project,
        progress: (_done, _total, part) => told.push(part),
      }),
      { name: "SolidcraftError", problem: "closed" },
    );
    // It ends with the part that broke, rather than name the others as refused.
    assert.deepEqual(told, ["Bottom"]);
    assert.equal(windows.length, 1);
    assert.equal(windows[0]?.steps.includes("file.save"), false);
    // Asked again, all of it is built in the window that starts then.
    const built = await solid.build(boxDocument(), project);
    assert.equal(built.parts, 3);
    assert.equal(windows.length, 2);
    assert.equal(windows[1]?.steps.includes("file.save"), true);
  });

  /**
   * SolidCraft whose first window the user closes at a step, told by its name and how
   * often it was asked before, of all steps since `closing` was set; each window that
   * starts after it is empty, without the tabs of the one before.
   */
  function closable() {
    const windows: ReturnType<typeof tabbedLink>[] = [];
    let closes: string | null = null;
    const link = new Solidcraft({
      programs: () => ({ app: "solidcraft", cli: "solidcraft-cli" }),
      listening: async () => true,
      launch: () => {},
      wait: async () => {},
      open: async () => {
        const window = tabbedLink({ ...WINDOW });
        let open = true;
        windows.push(window);
        return {
          call: (tool, args) => {
            const step = tool === "call_command" ? String(args.id) : tool;
            if (step === closes) {
              closes = null;
              open = false;
            }
            if (!open) {
              return Promise.reject(new Error("Connection closed"));
            }
            return tool === "call_command"
              ? window.link.command(
                  step,
                  args.params as Readonly<Record<string, unknown>>,
                )
              : window.link.call(tool, args);
          },
          close: async () => {},
        };
      },
    });
    const solid = solidcraftHost(link, FOLDER, {
      write: () => {},
      read: () => designZip(),
      codec: fakeCodec,
    });
    return {
      solid,
      windows,
      /** The window closes as soon as it is asked for this step. */
      closeAt: (step: string) => {
        closes = step;
      },
    };
  }

  const closed = { name: "SolidcraftError", problem: "closed" };

  it("fails where SolidCraft is closed while it changes the last build in place, rather than build in a new window", async () => {
    const { solid, windows, closeAt } = closable();
    const document = boxDocument();
    await solid.build(document, project);
    closeAt("selection.delete");
    await assert.rejects(solid.build(deeperLid(document), project), closed);
    assert.equal(windows.length, 1);
    // Asked again, all of it is built in the window that starts then.
    const built = await solid.build(deeperLid(document), project);
    assert.equal(windows.length, 2);
    assert.equal(built.incremental, false);
    assert.equal(built.rebuilt, 3);
  });

  it("fails where SolidCraft is closed while it takes a view, and builds again for the next one", async () => {
    const { solid, windows, closeAt } = closable();
    const document = boxDocument();
    await solid.build(document, project);
    closeAt("screenshot");
    await assert.rejects(solid.view(document, project, still), closed);
    // Nothing of the view went on in a new window.
    assert.equal(windows.length, 1);
    assert.equal(solid.busy(), null);
    const again = await solid.view(document, project, still);
    assert.equal(windows.length, 2);
    assert.equal(again.built?.parts, 3);
    assert.equal(again.view.kind, "picture");
  });

  it("fails where SolidCraft is closed while it reads the design back, rather than call each part gone", async () => {
    const { solid, windows, closeAt } = closable();
    const document = boxDocument();
    await solid.build(document, project);
    closeAt("inspect.measure");
    await assert.rejects(solid.readBack(document, project), closed);
    assert.equal(windows.length, 1);
    // The new window has no tab of the build: a project without a file has none to open.
    await assert.rejects(
      solid.readBack(document, project),
      /SolidCraft has no build of this design/,
    );
    assert.equal(windows.length, 2);
    // Closed as it opens the design beside the project, it says so too.
    closeAt("doc.open");
    await assert.rejects(
      solid.readBack(document, {
        ...project,
        file: path.resolve("projects", "Box.sc"),
      }),
      closed,
    );
  });

  it("takes views asked for all at once one after another, as the steps of a guide", async () => {
    const { host: solid, fake } = host();
    const document = assembledBox();
    // Asked at once, as the chat asks for the steps of a guide; one fails, the others don't wait for it in vain.
    const [first, failed, second, third] = await Promise.allSettled([
      solid.view(document, project, still),
      solid.view(document, project, { ...still, pose: { Door: 1 } }),
      solid.view(document, project, { ...still, upTo: 1, focus: [1] }),
      solid.readBack(document, project),
    ]);
    assert.equal(first.status, "fulfilled");
    assert.equal(failed.status, "rejected");
    assert.equal(second.status, "fulfilled");
    assert.equal(third.status, "fulfilled");
    // One build, which the later view shows as it is, not one each.
    assert.ok(first.status === "fulfilled" && first.value.built);
    assert.equal(second.status === "fulfilled" && second.value.built, null);
    const names = fake.names();
    assert.equal(names.filter((step) => step === "file.new").length, 1);
    // The second view starts once the first put all back: no step of one between those of the other.
    const shots = names.flatMap((step, at) =>
      step === "screenshot" ? [at] : [],
    );
    const lastOfFirst = names.lastIndexOf("browser.visibility", shots[1]);
    assert.ok(lastOfFirst > (shots[0] as number));
    assert.ok(names.indexOf("view.apply", lastOfFirst) > lastOfFirst);
  });

  it("builds again where SolidCraft no longer has the design open", async () => {
    for (const open of [
      { listed: false },
      { listed: true, id: false },
      { listed: "fails" as const },
    ]) {
      const { host: solid, fake } = host(open);
      const document = boxDocument();
      await solid.view(document, project, still);
      const again = await solid.view(document, project, still);
      assert.ok(again.built);
      assert.equal(
        fake.names().filter((step) => step === "file.new").length,
        2,
      );
    }
  });

  it("refuses a view without the window of Promptline, or of too many frames", async () => {
    const fake = fakeLink();
    const bare = solidcraftHost(fake.link, FOLDER, {
      write: () => {},
      read: () => designZip(),
    });
    await assert.rejects(bare.view(boxDocument(), project, still), {
      name: "DocumentError",
      message: "This takes the window of Promptline, which draws the views.",
    });
    const { host: solid } = host();
    const document = assembledBox();
    await assert.rejects(
      solid.view(document, project, {
        ...still,
        moves: Array.from({ length: 12 }, (_, at) => ({
          Lid: at % 2 === 0 ? "max" : "min",
        })),
        seconds: 30,
      }),
      new RegExp(`A view takes at most ${MAX_FRAMES} frames`),
    );
    // An unknown joint is refused before anything is built.
    const { host: unbuilt, fake: idle } = host();
    await assert.rejects(
      unbuilt.view(document, project, { ...still, pose: { Door: 1 } }),
      /No joint is named Door/,
    );
    assert.deepEqual(idle.asked, []);
  });
});

describe("the design read back from SolidCraft", () => {
  /** A SolidCraft whose open tabs are those of some files, which can open more or not. */
  function readHost(open: string[], opens = true) {
    const fake = fakeLink({
      ...WINDOW,
      "document.list": () => ({
        documents: open.map((file, at) => ({
          document_id: `d${at + 1}`,
          path: file,
        })),
      }),
      "doc.open": (args) => {
        if (!opens) {
          throw new Error(`Can't open ${String(args.path)}.`);
        }
        open.push(args.path as string);
        return null;
      },
    });
    const kept = files();
    return {
      fake,
      host: solidcraftHost(fake.link, FOLDER, {
        write: kept.write,
        read: kept.readFile,
      }),
    };
  }
  const saved = path.resolve("projects", "Box.sc");
  const project = (file: string | null) => ({ file, library: [] });

  it("reads the last build where SolidCraft still has it open", async () => {
    const built = path.join(FOLDER, "Box.sc");
    const { host, fake } = readHost([built]);
    // Built before the project had a file, and saved since.
    const document = boxDocument();
    await host.build(document, { name: "Box", file: null, library: [] });
    const read = await host.readBack(document, project(saved));
    // SolidCraft measured no bodies: each part is gone.
    assert.deepEqual(
      read.parts.map((part) => [part.name, part.change]),
      [
        ["Bottom", "gone"],
        ["Lid", "gone"],
        ["Front", "gone"],
      ],
    );
    assert.equal(read.thickness, 3);
    const tail = fake.names().slice(-3);
    assert.deepEqual(tail, [
      "document.list",
      "document.activate",
      "inspect.measure",
    ]);
    assert.equal(fake.names().includes("doc.open"), false);
  });

  it("never reads the last build of another project, whose parts have the same names", async () => {
    const other = path.resolve("projects", "Other.sc");
    const { host, fake } = readHost([other, saved]);
    const shown = () =>
      fake.asked.findLast((each) => each.tool === "document.activate")?.args;
    await host.build(boxDocument(), {
      name: "Other",
      file: other,
      library: [],
    });
    // Another box, in the tab of its own, though that of the last build is open too.
    await host.readBack(boxDocument(), project(saved));
    assert.deepEqual(shown(), { document_id: "d2" });
    // The project of the last build, opened again since: its file says that it is it.
    await host.readBack(boxDocument(), project(other));
    assert.deepEqual(shown(), { document_id: "d1" });
    // A new drawing without a file has no build.
    await assert.rejects(
      host.readBack(boxDocument(), project(null)),
      /SolidCraft has no build of this design/,
    );
  });

  it("else reads the design beside the project, shown or opened in a new tab", async () => {
    // The last build is no longer open, the design beside the project is.
    const shown = readHost([saved]);
    await shown.host.build(boxDocument(), {
      name: "Box",
      file: null,
      library: [],
    });
    await shown.host.readBack(boxDocument(), project(saved));
    assert.equal(shown.fake.names().includes("doc.open"), false);
    // Not open at all: it opens in a tab of its own.
    const closed = readHost([]);
    await closed.host.readBack(boxDocument(), project(saved));
    assert.deepEqual(
      closed.fake.asked.find((each) => each.tool === "doc.open")?.args,
      { path: saved, new_tab: true },
    );
    assert.equal(closed.fake.names().at(-1), "inspect.measure");
  });

  it("says where SolidCraft has no build of the design, or the design no thickness", async () => {
    const none = readHost([]);
    await assert.rejects(none.host.readBack(boxDocument(), project(null)), {
      name: "DocumentError",
      message: /SolidCraft has no build of this design/,
    });
    assert.deepEqual(none.fake.asked, []);
    const unopened = readHost([], false);
    await assert.rejects(
      unopened.host.readBack(boxDocument(), project(saved)),
      /SolidCraft has no build of this design/,
    );
    const { material: _material, ...bare } = boxDocument();
    const thin = readHost([saved]);
    await assert.rejects(thin.host.readBack(bare, project(saved)), {
      name: "DocumentError",
      message: /The design has no thickness/,
    });
    assert.equal(thin.fake.names().includes("inspect.measure"), false);
  });
});
