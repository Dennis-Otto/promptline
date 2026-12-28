import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mirrorRequestOf } from "../src/main/local-mirror.ts";
import { localAnswer, localRequestOf } from "../src/main/local-turn.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { quickActions } from "../src/renderer/quick-actions.ts";
import {
  fromTheFront,
  mayNeedMirror,
} from "../src/shared/document/from-behind.ts";
import { History } from "../src/shared/document/history.ts";
import { boxOfIds } from "../src/shared/document/measure.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Layer,
} from "../src/shared/document/model.ts";
import type { Operation } from "../src/shared/document/operations.ts";
import { applyAll } from "../src/shared/document/operations.ts";

const rect = (id: string, x: number, more: object = {}): DrawObject =>
  ({
    id,
    kind: "rect",
    name: id[0]?.toUpperCase() + id.slice(1),
    transform: [1, 0, 0, 1, x, 10],
    style: DEFAULT_STYLE,
    process: null,
    width: 10,
    height: 10,
    cornerRadius: 0,
    ...more,
  }) as DrawObject;

const add = (layer: string, ...objects: DrawObject[]): Operation[] =>
  objects.map((object, index) => ({
    type: "add-object",
    layer,
    index,
    object,
  }));

const layer = (id: string, more: Partial<Layer> = {}): Operation => ({
  type: "add-layer",
  index: 1,
  layer: {
    id,
    name: id,
    visible: true,
    locked: false,
    process: "engrave-vector",
    objects: [],
    ...more,
  },
});

const group = (id: string, name: string): Operation =>
  ({ type: "add-group", group: { id, name } }) as Operation;

/** A sign of a plate, a hole and letters, each at its own side, and what stays beside it. */
function sign(): Document {
  return applyAll(createDocument({ width: 200, height: 100 }), [
    group("tag", "Tag"),
    group("half", "Half"),
    ...add(
      "layer-1",
      rect("plate", 10, { group: "tag" }),
      rect("hole", 40, { group: "tag" }),
      rect("star", 70),
      rect("moon", 80, { group: "half" }),
      rect("sun", 90, { group: "half", locked: true }),
      rect("clamp", 100, { helper: true, reserved: true }),
      rect("blank", 110, { traced: true }),
    ),
    layer("hidden", { visible: false }),
    layer("closed", { locked: true }),
    layer("marks", { name: "Registration marks" }),
    ...add("hidden", rect("draft", 120)),
    ...add("closed", rect("frame", 130)),
    ...add("marks", rect("corner", 140)),
  ]).document;
}

const asked = (
  prompt: string,
  document = sign(),
  references: Parameters<typeof mirrorRequestOf>[2] = [],
  plate = 0,
) => mirrorRequestOf(prompt, document, references, plate);

describe("a message that asks to mirror", () => {
  it("runs here for all that shows and may turn over, whole groups as one", () => {
    for (const prompt of [
      "Spiegeln",
      "spiegeln bitte!",
      "Ich brauche es noch spiegelverkehrt.",
      "Spiegel das mal",
      "Bitte spiegel alles",
      "Kannst du das spiegelverkehrt machen?",
      "Das Ganze muss gespiegelt sein",
      "Spiegle das für die Rückseite",
      "waagerecht spiegeln",
      "Mirror it",
      "Can you mirror this please?",
      "Flip it horizontally",
      "I need it mirrored",
    ]) {
      assert.deepEqual(
        asked(prompt),
        {
          tool: "transform_objects",
          input: { ids: ["tag", "star", "moon"], mirror: "horizontal" },
          picture: null,
          about: { names: ["Tag", "Star", "Moon"], left: 5 },
        },
        prompt,
      );
    }
  });

  it("goes to the agent where it asks for anything else, or a mirror", () => {
    for (const prompt of [
      "Spiegel",
      "Mirror",
      "Mach einen Spiegel",
      "Draw a mirror",
      "Spiegel das und mach es 100 mm breit",
      "Nicht spiegeln",
      "Vertikal spiegeln",
      "Flip it",
      "Brauche ich das spiegelverkehrt?",
      "Do I need it mirrored?",
      "Muss ich das spiegeln",
      "Soll ich das spiegeln",
      "Is this mirrored",
      "Mach es größer",
      "Ich brauche das bitte jetzt noch einmal für die Rückseite gespiegelt",
    ]) {
      assert.equal(asked(prompt), null, prompt);
    }
    // Nothing on the plate that may turn over.
    assert.equal(asked("Spiegeln", createDocument()), null);
    assert.equal(asked("Spiegeln", sign(), [], 1), null);
  });

  it("takes what it names, or what the user points to", () => {
    assert.deepEqual(asked("Spiegle den Star")?.input, {
      ids: ["star"],
      mirror: "horizontal",
    });
    assert.deepEqual(asked("Mirror the tag")?.about, {
      names: ["Tag"],
      left: 0,
    });
    // Two of one name: the agent asks which.
    const twins = applyAll(
      sign(),
      add("layer-1", rect("twin", 150, { name: "Star" })),
    ).document;
    assert.equal(asked("Spiegle den Star", twins), null);
    // A name that is no more than a word of the message names nothing.
    const plain = applyAll(
      sign(),
      add(
        "layer-1",
        rect("thing", 150, { name: "Das" }),
        rect("dot", 160, { name: "·!" }),
      ),
    ).document;
    assert.equal(asked("Spiegle das", plain)?.about?.names.length, 5);
    assert.deepEqual(
      asked("Spiegeln", sign(), [
        { id: "star", name: "Star", kind: "rect" },
        { id: "tag", name: "Tag", kind: "group" },
      ])?.input,
      { ids: ["star", "tag"], mirror: "horizontal" },
    );
  });

  it("takes the picture that it means, where there is one", () => {
    const picture = (id: string, x: number) =>
      ({
        ...rect(id, x),
        kind: "image",
        src: "data:image/png;base64,AAAA",
      }) as DrawObject;
    const one = applyAll(sign(), add("layer-1", picture("fox", 150))).document;
    assert.deepEqual(asked("Spiegle das Bild", one)?.about?.names, ["Fox"]);
    const two = applyAll(one, add("layer-1", picture("owl", 160))).document;
    assert.equal(asked("Spiegle das Bild", two), null);
    assert.deepEqual(
      asked("Mirror this picture", two, [
        { id: "owl", name: "Owl", kind: "image" },
      ])?.about?.names,
      ["Owl"],
    );
    assert.equal(asked("Spiegle das Bild"), null);
  });

  it("leaves to the agent what goes to the machine mirrored already", () => {
    const print = (mirror: boolean) =>
      applyAll(
        sign(),
        add("layer-1", {
          ...rect("print", 150, { group: "tag" }),
          kind: "image",
          src: "data:image/png;base64,AAAA",
          passes: {
            passes: [{ ink: "color", mask: { start: "all" } }],
            ...(mirror ? { mirror } : {}),
          },
        } as never),
      ).document;
    assert.ok(asked("Spiegeln", print(false)));
    assert.equal(asked("Spiegeln", print(true)), null);
    assert.equal(asked("Spiegle das Bild", print(true)), null);
    const vinyl = (ironOn: string) => {
      const document = sign();
      return {
        ...document,
        layers: document.layers.map((each) => ({ ...each, ironOn })),
      } as Document;
    };
    assert.equal(asked("Spiegeln", vinyl("vinyl")), null);
    assert.ok(asked("Spiegeln", vinyl("dark-paper")));
  });

  it("turns the sign over about its middle in one step, and says what", () => {
    const history = new History(sign());
    const local = asked("Spiegeln");
    assert.ok(local?.about);
    const before = boxOfIds(history.document, [
      "plate",
      "hole",
      "star",
      "moon",
    ]);
    TOOLS.find((each) => each.name === "transform_objects")?.run(
      { history, client: "Promptline", changed: () => {} } as Workspace,
      local.input as never,
    );
    assert.equal(history.steps.length, 1);
    const { document } = history;
    assert.deepEqual(
      boxOfIds(document, ["plate", "hole", "star", "moon"]),
      before,
    );
    // The plate was at the left end, 10 to 90 mm across.
    assert.equal(boxOfIds(document, ["plate"])?.x, 80);
    assert.equal(boxOfIds(document, ["clamp"])?.x, 100);
    assert.equal(
      localAnswer("de", local, {}),
      "Waagerecht um die gemeinsame Mitte gespiegelt, ohne Agent und ohne Kontingent: Tag, Star, Moon. 5 Objekte der Platte blieben, wie sie sind: Gesperrtes, Passermarken und was für etwas Echtes steht, etwa eine Klemme.",
    );
    assert.equal(
      localAnswer(
        "en",
        { ...local, about: { names: ["A", "B", "C", "D"], left: 0 } },
        {},
      ),
      "Mirrored side to side about the common middle, without the agent and its quota: A, B, C and 1 more.",
    );
  });
});

describe("letters on a sheet that may be clear", () => {
  const written = (more: object = {}, material = "Acryl 3 mm"): Document =>
    ({
      ...applyAll(createDocument({ width: 200, height: 100 }), [
        layer("engrave"),
        ...add("engrave", {
          id: "name",
          kind: "text",
          name: "Name",
          text: "Muster",
          fontFamily: "Inter",
          fontSize: 20,
          transform: [1, 0, 0, 1, 20, 40],
          style: DEFAULT_STYLE,
          process: null,
          ...more,
        } as DrawObject),
      ]).document,
      material: { id: "acrylic-3", name: material },
    }) as Document;

  it("may have to be mirrored, once they are engraved the right way round on a flat sheet", () => {
    assert.equal(mayNeedMirror(written()), true);
    assert.equal(mayNeedMirror(written({ process: "score" })), true);
    assert.equal(mayNeedMirror(written(), ["name"]), true);
    assert.equal(mayNeedMirror(written(), ["other"]), false);
    for (const document of [
      written({}, "Birke 3 mm"),
      written({ process: "cut" }),
      written({ helper: true }),
      written({ transform: [-1, 0, 0, 1, 20, 40] }),
      {
        ...written(),
        layers: written().layers.map((each) => ({ ...each, visible: false })),
      },
      createDocument(),
    ]) {
      assert.equal(mayNeedMirror(document), false);
    }
    const { artboard } = written();
    for (const round of [
      { cup: { top: 80, bottom: 80, handle: 0 } },
      { machine: "o1-rotary" },
      { crystal: { depth: 50, margin: 2, pitch: 0.1, layer: 0.1 } },
    ]) {
      assert.equal(
        mayNeedMirror({ ...written(), artboard: { ...artboard, ...round } }),
        false,
      );
    }
  });

  it("show their front in a product picture, once they are mirrored", () => {
    const right = written();
    assert.equal(fromTheFront(right), right);
    // Without a text, a drawing says nothing of its side.
    const empty = createDocument();
    assert.equal(fromTheFront(empty), empty);
    const mirrored = written({ transform: [-1, 0, 0, 1, 180, 40] });
    const front = fromTheFront(mirrored);
    assert.deepEqual(front.objects.name?.transform, [1, 0, 0, 1, 20, 40]);
    // Kept, so that what is worked out for it is as well.
    assert.equal(fromTheFront(mirrored), front);
    // As the user says, whatever its texts say.
    assert.equal(fromTheFront(mirrored, false), mirrored);
    assert.deepEqual(
      fromTheFront(right, true).objects.name?.transform,
      [-1, 0, 0, 1, 180, 40],
    );
  });

  it("get a quick action whose message runs here", () => {
    for (const locale of ["de", "en"] as const) {
      const [first] = quickActions(written(), [], locale);
      assert.equal(first?.id, "mirror");
      assert.equal(localRequestOf(first.prompt, written(), []), null);
      assert.deepEqual(asked(first.prompt, written())?.about?.names, ["Name"]);
    }
    assert.equal(
      quickActions(written(), ["name"], "de")[0]?.label,
      "Spiegeln (von hinten graviert)",
    );
    assert.equal(quickActions(written({}, "Birke"), [])[0]?.id, "check");
  });
});
