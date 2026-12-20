// The 3D pictures of an assembly guide, which make_assembly_guide and edit_assembly_guide
// draw for the views of its steps in the same call, by the checks of render_3d.
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import { guidePictureName, type KeptGuide } from "../src/main/guide-pdf.ts";
import {
  TOOLS,
  type ToolImage,
  type Workspace,
} from "../src/main/mcp/tools.ts";
import type { StillsRequest } from "../src/main/stills.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import type { StillPlan } from "../src/shared/solid/stills.ts";
import { assembledBox, BOX_PARTS } from "./solidcraft-fakes.ts";

const make = TOOLS.find((tool) => tool.name === "make_assembly_guide");
const edit = TOOLS.find((tool) => tool.name === "edit_assembly_guide");

/** A PNG as far as the tools read it, each file a picture of its own. */
function png(file: string): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  new DataView(bytes.buffer).setUint32(16, 60);
  new DataView(bytes.buffer).setUint32(20, 40);
  return new Uint8Array(Buffer.concat([bytes, Buffer.from(file)]));
}

const photo = (n: number) => `/chat/7/Foto-${n}.png`;
/** The name of a picture of the chat in a guide. */
const nameOf = (n: number) =>
  guidePictureName(png(path.resolve(photo(n))), "png");

/** The JPEG that the window draws of a plan: the same plan, the same picture. */
const jpegOf = (plan: StillPlan) =>
  new Uint8Array([0xff, 0xd8, ...Buffer.from(JSON.stringify(plan))]);
/** The name of the picture of a plan in a guide. */
const drawnName = (plan: StillPlan | undefined) => {
  assert.ok(plan);
  return guidePictureName(jpegOf(plan), "jpeg");
};

/**
 * A chat with pictures 1 to 6 and a window that draws the pictures of the views, or
 * says why not; it keeps each picture as a file and each guide offered, and reads them.
 */
function chat(
  document: Document = assembledBox(),
  more: Partial<Workspace> = {},
  why: string | null = null,
) {
  const attached = attachedFiles((file) => png(file));
  for (let n = 1; n <= 6; n += 1) {
    attached.add(photo(n));
  }
  const asked: StillsRequest[] = [];
  const kept: Uint8Array[] = [];
  const offered: { file: string; html: string; kept: KeptGuide }[] = [];
  const workspace: Workspace = {
    history: new History(document),
    client: "Claude Code",
    changed: () => {},
    attachment: attached.read,
    stills: async (request) => {
      asked.push(request);
      return why === null
        ? { pictures: request.plans.map(jpegOf), sheet: new Uint8Array([9]) }
        : { unavailable: why };
    },
    keep: (bytes, type) => {
      assert.equal(type, "image/jpeg");
      kept.push(bytes);
      return `/chat/tool/still-${kept.length}.jpg`;
    },
    offerGuide: async (html, name, guide) => {
      assert.ok(guide);
      const file = `/chat/guides/${offered.length + 1}/${name}`;
      offered.push({ file, html, kept: guide });
      return file;
    },
    guides: {
      list: () => offered.map(({ file }) => ({ file, name: "Box.pdf" })),
      read: (file) => {
        const found = offered.find((each) => each.file === file);
        return found
          ? {
              source: found.kept.source,
              picture: (name) => found.kept.pictures.get(name) ?? null,
            }
          : null;
      },
    },
    ...more,
  };
  return { workspace, asked, kept, offered };
}

/** A tool's answer with the sheet of the views, and what its text says. */
function sheetOf(answer: unknown) {
  const image = answer as ToolImage;
  assert.equal(image.type, "image/jpeg");
  assert.deepEqual([...image.image], [9]);
  return { files: image.files, text: JSON.parse(image.text) };
}

/** The steps of a box of three parts, as the agent gives them: views, and a photo. */
const BOX_STEPS = [
  { text: "Lay the bottom down.", view: { focus: [1] } },
  {
    text: "Put the front on.",
    view: { focus: [2] },
    pictures: [photo(1)],
  },
  { text: "Put the lid on.", view: { focus: [3] } },
];

describe("the views of the steps of an assembly guide", () => {
  it("are drawn in one call, each picture first among those of its step, the parts so far by the order of place_parts", async () => {
    assert.ok(make);
    const { workspace, asked, kept, offered } = chat();
    const answer = await make.run(workspace, {
      title: "Box",
      steps: [
        ...BOX_STEPS,
        { text: "Sand the edges.", pictures: [photo(2)] },
        { text: "Look at it apart.", view: { apart: true } },
        {
          text: "Check the bottom from the front.",
          view: { parts: 2, focus: [1], look: "front", lift: false },
        },
      ],
    } as never);
    // One call of the window for all five views, at the size of a guide.
    assert.equal(asked.length, 1);
    const [request] = asked;
    assert.ok(request);
    assert.deepEqual([request.width, request.height], [1600, 1200]);
    assert.deepEqual(
      request.plans.map((plan) => [plan.shown, plan.focus]),
      [
        [["bottom"], ["bottom"]],
        [["bottom", "front"], ["front"]],
        [["bottom", "front", "lid"], ["lid"]],
        [["bottom", "front", "lid"], []],
        [["bottom", "front"], ["bottom"]],
      ],
    );
    // The new parts lifted with their arrows, unless the view says otherwise.
    assert.deepEqual(Object.keys(request.plans[1]?.moves ?? {}), ["front"]);
    assert.deepEqual(request.plans[4]?.moves, {});
    assert.equal(Object.keys(request.plans[3]?.moves ?? {}).length, 3);
    assert.ok(request.model.parts.some((part) => part.front !== null));
    // Each picture kept as a file of the chat, and in the guide first of its step.
    assert.equal(kept.length, 5);
    const [first] = offered;
    assert.ok(first);
    const plans = request.plans;
    assert.deepEqual(
      first.kept.source.steps.map((step) => step.pictures),
      [
        [drawnName(plans[0])],
        [drawnName(plans[1]), nameOf(1)],
        [drawnName(plans[2])],
        [nameOf(2)],
        [drawnName(plans[3])],
        [drawnName(plans[4])],
      ],
    );
    assert.deepEqual(
      first.kept.pictures.get(drawnName(plans[0])),
      jpegOf(plans[0] as StillPlan),
    );
    assert.equal(
      first.html.match(/<img src="data:image\/jpeg;base64,/g)?.length,
      5,
    );
    // The agent sees the sheet of the views, and which step each picture is.
    const { files, text } = sheetOf(answer);
    assert.deepEqual(files, [
      "/chat/tool/still-1.jpg",
      "/chat/tool/still-2.jpg",
      "/chat/tool/still-3.jpg",
      "/chat/tool/still-4.jpg",
      "/chat/tool/still-5.jpg",
    ]);
    assert.equal(text.file, "/chat/guides/1/Box.pdf");
    assert.equal(text.steps, 6);
    assert.deepEqual(
      text.pictures.map(
        (picture: { step: number; file: string; parts: number }) => [
          picture.step,
          picture.file,
          picture.parts,
        ],
      ),
      [
        [1, "/chat/tool/still-1.jpg", 1],
        [2, "/chat/tool/still-2.jpg", 2],
        [3, "/chat/tool/still-3.jpg", 3],
        [5, "/chat/tool/still-4.jpg", 3],
        [6, "/chat/tool/still-5.jpg", 2],
      ],
    );
    assert.deepEqual(text.pictures[1].new, ["Front"]);
    assert.equal(text.pictures[3].new, undefined);
    assert.match(text.note, /the 5 pictures of the views small, numbered/);
  });

  it("are drawn without the engravings only by the user's words, and say it of one view", async () => {
    assert.ok(make);
    const words = "bitte ohne die Gravuren";
    const { workspace, asked } = chat(assembledBox(), {
      said: (said) => said === words,
    });
    const answer = await make.run(workspace, {
      title: "Box",
      bare: words,
      steps: [{ text: "Lay the bottom down.", view: { focus: [1] } }],
    } as never);
    assert.ok(
      asked[0]?.model.parts.every(
        (part) => part.front === null && part.back === null,
      ),
    );
    assert.match(sheetOf(answer).text.note, /shows the picture of the view/);
  });

  it("refuse the guide with every other reason at once, before the window draws", async () => {
    assert.ok(make);
    const { workspace, asked, offered } = chat(assembledBox(), {
      stills: undefined,
    });
    await assert.rejects(
      async () =>
        make.run(workspace, {
          title: "Box",
          bare: "no engravings at all",
          steps: [
            { text: "Lay the bottom down.", view: { focus: [1] } },
            { text: "Put the front on.", view: { parts: 1, focus: [2] } },
            { text: "Again.", view: { focus: [1] } },
            {
              text: "Put the lid on.",
              view: { focus: [4] },
              pictures: [photo(1), photo(2), photo(3), photo(4)],
            },
            { text: "Wait." },
          ],
        } as never),
      {
        name: "DocumentError",
        message: new RegExp(
          [
            "^The guide waits for 6 things, which all need mending before you call it again: ",
            "\\(1\\) Step 5 has no picture, .*",
            "\\(2\\) Step 4 has more than 4 pictures with the picture of its view, which comes first: give it 3 pictures at most beside its view\\. ",
            "\\(3\\) This client draws no 3D pictures: the window of Promptline does\\. ",
            "\\(4\\) The focus lies beyond the parts shown: step 2 names part 2, step 4 names part 4, which it doesn't show\\. Give parts at least as many as the last part of focus; the model has 3\\. ",
            '\\(5\\) The user didn\'t write "no engravings at all" in the chat\\. .*',
            "\\(6\\) Step 1, 3 shows only pictures that other steps show too, .*; two steps with the same view show the same picture\\.$",
          ].join(""),
        ),
      },
    );
    assert.deepEqual(asked, []);
    assert.deepEqual(offered, []);
  });

  it("refuse a model that isn't whole once, a design without parts, and say why the window drew none", async () => {
    assert.ok(make);
    // The lid neither placed nor left out: the guide and its views wait for the same.
    const { front, bottom } = BOX_PARTS;
    const open = {
      ...assembledBox(null),
      assembly: { parts: { front, bottom } },
    } as Document;
    await assert.rejects(
      async () =>
        make.run(chat(open).workspace, {
          title: "Box",
          steps: [{ text: "Lay the bottom down.", view: { focus: [1] } }],
        } as never),
      (error: Error) =>
        error.message.startsWith(
          "The guide waits until the model is the whole piece",
        ) && !error.message.includes("(1)"),
    );
    await assert.rejects(
      async () =>
        make.run(chat(createDocument()).workspace, {
          title: "Box",
          steps: [{ text: "Lay it down.", view: {} }],
        } as never),
      {
        message:
          "The laser cuts no part out of the design yet: a part is a closed outline on a shown layer that cuts, as list_parts lists them.",
      },
    );
    const late = chat(assembledBox(), {}, "WebGL isn't available");
    await assert.rejects(
      async () =>
        make.run(late.workspace, { title: "Box", steps: BOX_STEPS } as never),
      { message: "The 3D pictures weren't drawn: WebGL isn't available." },
    );
    assert.deepEqual(late.offered, []);
  });
});

describe("the views of edit_assembly_guide", () => {
  /** A guide of the box made with views, in a chat that edits it. */
  async function guided(more: Partial<Workspace> = {}) {
    assert.ok(make);
    const made = chat(assembledBox(), more);
    await make.run(made.workspace, { title: "Box", steps: BOX_STEPS } as never);
    return made;
  }

  it("draw a step's picture anew in place of its first, or before the pictures given, and of a new step", async () => {
    assert.ok(edit);
    const { workspace, asked, offered } = await guided();
    const answer = await edit.run(workspace, {
      steps: [
        { op: "change", step: 2, view: { focus: [2], look: "left" } },
        {
          op: "change",
          step: 1,
          view: { focus: [1], look: "top" },
          pictures: [photo(3)],
        },
        {
          op: "add",
          after: 3,
          text: "Open the lid.",
          view: { pose: [{ joint: "Lid", at: "max" }] },
        },
        { op: "change", step: 3, text: "Put the lid on top." },
      ],
    } as never);
    // One call of the window for the three views of the changes.
    assert.equal(asked.length, 2);
    const plans = asked[1]?.plans ?? [];
    assert.deepEqual(
      plans.map((plan) => plan.shown.length),
      [2, 1, 3],
    );
    assert.deepEqual(plans[2]?.pose, { Lid: 110 });
    const made = asked[0]?.plans ?? [];
    assert.deepEqual(
      offered[1]?.kept.source.steps.map((step) => step.pictures),
      [
        [drawnName(plans[1]), nameOf(3)],
        [drawnName(plans[0]), nameOf(1)],
        [drawnName(made[2])],
        [drawnName(plans[2])],
      ],
    );
    assert.equal(offered[1]?.kept.source.steps[2]?.text, "Put the lid on top.");
    const { files, text } = sheetOf(answer);
    assert.equal(files?.length, 3);
    assert.deepEqual(
      text.pictures.map((picture: { change: number }) => picture.change),
      [1, 2, 3],
    );
    assert.deepEqual(
      [text.file, text.from, text.steps],
      ["/chat/guides/2/Box.pdf", "/chat/guides/1/Box.pdf", 4],
    );
  });

  it("refuse a view that shows what another step shows, too many pictures, a client without the window and a few words alone", async () => {
    assert.ok(edit);
    const { workspace, offered } = await guided();
    // The picture of the first step again, drawn: two steps show only it.
    await assert.rejects(
      async () =>
        edit.run(workspace, {
          steps: [{ op: "change", step: 3, view: { focus: [1] } }],
        } as never),
      { message: /^Step 1, 3 shows only pictures that other steps show too/ },
    );
    await assert.rejects(
      async () =>
        edit.run(workspace, {
          steps: [
            {
              op: "change",
              step: 2,
              view: { focus: [2], look: "top" },
              pictures: [photo(1), photo(2), photo(3), photo(4)],
            },
          ],
        } as never),
      {
        message:
          /^Step 2 has more than 4 pictures with the picture of its view/,
      },
    );
    await assert.rejects(
      async () =>
        edit.run({ ...workspace, stills: undefined }, {
          steps: [{ op: "change", step: 1, view: { focus: [1] } }],
        } as never),
      {
        name: "DocumentError",
        message:
          "This client draws no 3D pictures: the window of Promptline does.",
      },
    );
    await assert.rejects(
      async () =>
        edit.run({ ...workspace, keep: undefined }, {
          steps: [{ op: "change", step: 1, view: { focus: [5] } }],
        } as never),
      {
        message:
          /^The views wait for 2 things, .*\(1\) This client draws no 3D pictures.*\(2\) The focus lies beyond the parts shown: change 1 names part 5/,
      },
    );
    await assert.rejects(
      async () =>
        edit.run(workspace, { bare: "without the engravings" } as never),
      { message: /^Nothing to change: / },
    );
    assert.equal(offered.length, 1);
  });
});

describe("the 3D pictures of render_3d", () => {
  it("name every reason at once", async () => {
    const render = TOOLS.find((tool) => tool.name === "render_3d");
    assert.ok(render);
    await assert.rejects(
      async () =>
        render.run(chat(assembledBox(), { stills: undefined }).workspace, {
          title: "Box",
          pictures: [{ focus: [9] }],
        } as never),
      {
        message:
          /^The pictures wait for 2 things, which all need mending before you call it again: \(1\) This client draws no 3D pictures: .* \(2\) The focus lies beyond the parts shown: picture 1 names part 9/,
      },
    );
  });
});
