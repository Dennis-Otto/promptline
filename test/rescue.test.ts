import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { strToU8, unzipSync, type Zippable, zipSync } from "fflate";
import { restText } from "../src/main/rest-text.ts";
import { inlineWork } from "../src/main/work/jobs.ts";
import { type ChatLog, EMPTY_CHAT } from "../src/shared/chat-log.ts";
import {
  BLOB_LEAST,
  packProject,
  unpackProject,
  unpackProjectFile,
} from "../src/shared/document/file.ts";
import type { Document } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { LOST_PARTS, rescueProject } from "../src/shared/document/rescue.ts";
import { foundEntries } from "../src/shared/document/unzip.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";
import { encodePng } from "../src/shared/png.ts";
import { tempFolder } from "./temp.ts";

/** A picture whose bytes become an entry of the file of its own. */
const PICTURE = `data:image/png;base64,${Buffer.from(
  encodePng({
    width: 60,
    height: 60,
    rgba: Uint8Array.from({ length: 60 * 60 * 4 }, (_, at) =>
      at % 4 === 3 ? 255 : ((at * at * 7919) >>> 5) % 251,
    ),
  }),
).toString("base64")}`;

const chat: ChatLog = {
  ...EMPTY_CHAT,
  entries: [{ type: "user", prompt: "A sign for the garden", chips: [] }],
};

assert.ok(PICTURE.length > BLOB_LEAST);

/** The welcome drawing with a picture, a group, a parameter and a formula. */
function design(): Document {
  const start = welcomeDocument();
  const [first, second] = Object.keys(start.objects) as [string, string];
  return applyAll(start, [
    { type: "add-group", group: { id: "group-1", name: "Sign" } },
    {
      type: "set-parameter",
      name: "wide",
      parameter: { name: "wide", expression: "40" },
    },
    { type: "update-object", id: first, patch: { group: "group-1" } },
    { type: "update-object", id: second, patch: { formulas: { x: "wide" } } },
    {
      type: "add-object",
      layer: "engrave",
      index: 0,
      object: {
        id: "photo",
        kind: "image",
        name: "Garden",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 30,
        height: 30,
        src: PICTURE,
      },
    },
  ] as never).document;
}

/** A project file whose drawing a change broke. */
function broken(change: (raw: Record<string, never>) => unknown): Uint8Array {
  const files = unzipSync(packProject(design(), "1.0.0", chat));
  const raw = JSON.parse(Buffer.from(files["document.json"] ?? []).toString());
  const made = change(raw) ?? raw;
  return zipSync({
    ...files,
    "document.json": strToU8(JSON.stringify(made)),
  } as Zippable);
}

const names = (document: Document) =>
  Object.values(document.objects).map(({ name }) => name);

describe("what is left of a damaged project", () => {
  const all = names(design());

  it("is the whole of one that isn't damaged", () => {
    const file = packProject(design(), "1.0.0", chat);
    const rest = rescueProject(file, "Rescued");
    assert.deepEqual(rest?.document, unpackProject(file));
    assert.deepEqual(rest?.chat, unpackProjectFile(file).chat);
    assert.deepEqual([rest?.objects, rest?.parts], [[], []]);
  });

  it("is what lies before the end of a copy that broke off", () => {
    const file = packProject(design(), "1.0.0", chat);
    const copy = file.subarray(0, Buffer.from(file).indexOf("blobs/") + 400);
    assert.throws(() => unpackProject(copy), /it is no zip/);
    const rest = rescueProject(copy, "Rescued");
    assert.ok(rest);
    // The picture broke off, the rest is there with its chat.
    assert.deepEqual(rest.objects, ["Garden"]);
    assert.deepEqual(
      names(rest.document),
      all.filter((name) => name !== "Garden"),
    );
    assert.deepEqual(rest.chat, chat);
    // Of one that broke off within the drawing itself, nothing is.
    const early = file.subarray(0, Buffer.from(file).indexOf("chat.json") - 60);
    assert.equal(rescueProject(early, "Rescued"), null);
    assert.equal(rescueProject(strToU8("plain text"), "Rescued"), null);
  });

  it("leaves out only the objects that don't pass their check, and names them", () => {
    const file = broken((raw: Record<string, never>) => {
      const { objects, layers } = raw as unknown as {
        objects: Record<string, Record<string, unknown>>;
        layers: { objects: unknown[] }[];
      };
      const [first, second] = Object.keys(objects) as [string, string];
      // One with a transform of two numbers, one that says another id, one that is gone.
      (objects[first] as Record<string, unknown>).transform = [1, 0];
      (objects[second] as Record<string, unknown>).id = "other";
      layers[0]?.objects.push("ghost", 7);
    });
    assert.throws(() => unpackProject(file));
    const rest = rescueProject(file, "Rescued");
    assert.equal(rest?.objects.length, 3);
    assert.ok(rest?.objects.includes("ghost"));
    assert.equal(names(rest?.document as Document).length, all.length - 2);
    // An object that has no name is said by its id.
    const nameless = broken((raw) => {
      Object.assign((raw as never as Document).objects.photo ?? {}, {
        name: "",
        width: "wide",
      });
    });
    assert.deepEqual(rescueProject(nameless, "Rescued")?.objects, ["photo"]);
  });

  it("keeps the shape of an object whose group or formula is gone, but never what keeps it from the laser", () => {
    const file = broken((raw) => {
      const { objects } = raw as never as Document;
      const [first, second, third] = Object.keys(objects) as string[];
      Object.assign(raw, { groups: { "group-1": null }, parameters: [] });
      Object.assign(objects[third as string] as object, {
        follows: "nothing",
        helper: "yes",
      });
      assert.equal(objects[first as string]?.group, "group-1");
      assert.deepEqual(objects[second as string]?.formulas, { x: "wide" });
    });
    // A formula that is none goes with the other.
    const odd = broken((raw) => {
      const { objects } = raw as never as Document;
      const [, second] = Object.keys(objects) as string[];
      Object.assign(objects[second as string] as object, {
        formulas: { x: "2 +" },
      });
    });
    const fixed = rescueProject(odd, "Rescued");
    assert.deepEqual([fixed?.objects, fixed?.parts], [[], ["relations"]]);
    const rest = rescueProject(file, "Rescued");
    assert.ok(rest);
    assert.deepEqual(rest.parts, ["relations", "groups", "parameters"]);
    assert.equal(rest.objects.length, 1);
    const kept = Object.values(rest.document.objects);
    assert.ok(kept.every((each) => !each.group && !each.formulas));
  });

  it("brings the layers back, with one for the objects that none holds, which no machine works on", () => {
    const without = rescueProject(
      broken((raw) => ({ ...(raw as object), layers: "gone" })),
      "Gerettet",
    );
    assert.deepEqual(
      without?.document.layers.map(({ name, process, objects }) => [
        name,
        process,
        objects.length,
      ]),
      [["Gerettet", "none", all.length]],
    );
    // A layer that is none, one that lists nothing, two of one id, and wrong values.
    const file = broken((raw) => {
      const { layers } = raw as never as { layers: Record<string, unknown>[] };
      const [one, two] = layers as [
        Record<string, unknown>,
        Record<string, unknown>,
      ];
      Object.assign(one, { kerf: "wide", vinyl: true, process: "cut" });
      Object.assign(two, { id: one.id, name: "", process: "melt" });
      layers.push(null as never, { id: 7, objects: "none" });
    });
    const rest = rescueProject(file, "Rescued");
    assert.deepEqual(rest?.objects, []);
    assert.deepEqual(rest?.parts, ["layers"]);
    assert.ok(rest);
    const { layers } = rest.document;
    assert.deepEqual(
      layers.map(({ id, process, vinyl }) => [id, process, vinyl]),
      [
        [layers[0]?.id, "cut", true],
        ["rescued-2", "none", undefined],
        ["rescued-3", "none", undefined],
      ],
    );
    assert.equal(names(rest.document).length, all.length);
  });

  it("does without an artboard, a font, a photo of the bed and a chat that are wrong", () => {
    const files = unzipSync(
      broken((raw) => {
        Object.assign(raw, {
          artboard: { width: 0 },
          units: "in",
          fonts: { Own: 7 },
          bed: { photo: 7 },
          assembly: 7,
          guides: 7,
        });
      }),
    );
    const file = zipSync({
      ...files,
      "chat.json": strToU8("[["),
      "manifest.json": strToU8("{"),
    });
    const rest = rescueProject(file, "Rescued");
    assert.ok(rest);
    assert.deepEqual(rest.parts, [
      "fonts",
      "bed",
      "assembly",
      "artboard",
      "chat",
    ]);
    // Without the manifest, nothing says what the bytes of the picture are.
    assert.deepEqual(rest.objects, ["Garden"]);
    assert.deepEqual(rest.chat, EMPTY_CHAT);
  });

  it("is nothing where no object is left, or a newer Promptline wrote it", () => {
    for (const file of [
      broken((raw) => ({ ...(raw as object), objects: [] })),
      broken((raw) => ({ ...(raw as object), objects: {} })),
      broken((raw) => ({ ...(raw as object), version: 99 })),
      broken(() => "a drawing"),
    ]) {
      assert.equal(rescueProject(file, "Rescued"), null);
    }
  });

  it("is said by its numbers, the names of what is gone, and what else is", async () => {
    const folder = tempFolder("promptline-rescue-");
    const file = path.join(folder, "Sign.promptline");
    writeFileSync(file, packProject(design(), "1.0.0", chat).subarray(0, -30));
    const rest = await inlineWork.run("rescue", { file, layer: "Rescued" });
    assert.ok(rest);
    assert.ok(readFileSync(file).length > 0);
    const en = textOf("en");
    assert.equal(
      restText(rest, en),
      `All of its ${all.length} objects can still be read. They open as a new drawing, and the file stays as it is.`,
    );
    const many = {
      ...rest,
      objects: ["A", "B", "C", "D", "E", "F"],
      parts: LOST_PARTS,
    };
    assert.match(
      restText(many, en),
      new RegExp(
        `^${all.length} of ${all.length + 6} objects can still be read\\. Gone: A, B, C, D, E and 1 more\\. Also gone: settings of layers, .*the chat\\. They open`,
      ),
    );
    assert.match(
      restText({ ...many, objects: ["A"] }, textOf("de")),
      /Verloren: A\. Außerdem verloren: Einstellungen von Ebenen/,
    );
  });
});

describe("the entries of a zip without its directory", () => {
  it("are found one by one, those left out that can't be read", () => {
    const zip = zipSync({
      a: strToU8("one ".repeat(50)),
      "Größe.txt": [strToU8("two"), { level: 0 }],
      c: strToU8("three ".repeat(50)),
    });
    const text = (files: Record<string, Uint8Array>) =>
      Object.fromEntries(
        Object.entries(files).map(([name, bytes]) => [
          name,
          Buffer.from(bytes).toString().slice(0, 5),
        ]),
      );
    const end = Buffer.from(zip).indexOf("PK\x01\x02");
    assert.deepEqual(text(foundEntries(zip.subarray(0, end))), {
      a: "one o",
      "Größe.txt": "two",
      c: "three",
    });
    // The first packed wrongly, the last cut through.
    const wrong = zip.slice(0, end - 4);
    wrong.fill(0xff, 31, 33);
    assert.deepEqual(text(foundEntries(wrong)), { "Größe.txt": "two" });
    // One that says a way of packing that none has.
    const odd = zip.slice(0, end);
    odd[8] = 99;
    assert.deepEqual(Object.keys(foundEntries(odd)), ["Größe.txt", "c"]);
  });
});
