import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { windowsCodexPackage } from "../src/main/agents/codex.ts";
import { attachedFiles } from "../src/main/attached.ts";
import {
  MAX_PICTURE,
  PLACEHOLDER_URL,
  TOOLS,
  type Workspace,
} from "../src/main/mcp/tools.ts";
import {
  type JobEvent,
  type Made,
  PictureJobs,
} from "../src/main/picture-jobs.ts";
import { chatEventHtml, slideshowHtml } from "../src/renderer/page.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { entryFrom, MAX_PICTURE_URL } from "../src/shared/chat-log.ts";
import { History } from "../src/shared/document/history.ts";
import type { Picture } from "../src/shared/document/model.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";
import { tempFolder } from "./temp.ts";

/** A PNG of the size, at 254 pixels per inch: 10 pixels a mm. */
function pngBytes(width: number, height: number): Uint8Array {
  const u32 = (value: number) => [
    (value >>> 24) & 255,
    (value >>> 16) & 255,
    (value >>> 8) & 255,
    value & 255,
  ];
  const chunk = (type: string, data: number[]) => [
    ...u32(data.length),
    ...type.split("").map((character) => character.charCodeAt(0)),
    ...data,
    0,
    0,
    0,
    0,
  ];
  return new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...chunk("IHDR", [...u32(width), ...u32(height), 8, 6, 0, 0, 0]),
    ...chunk("pHYs", [...u32(10_000), ...u32(10_000), 1]),
    ...chunk("IDAT", [0]),
    ...chunk("IEND", []),
  ]);
}

function placing(files: Record<string, Uint8Array>, reader = true) {
  // The guard reads a file by its full path.
  const byPath = new Map(
    Object.entries(files).map(([file, bytes]) => [path.resolve(file), bytes]),
  );
  const attached = attachedFiles((file) => byPath.get(file) as Uint8Array);
  for (const file of Object.keys(files)) {
    attached.add(file);
  }
  const space: Workspace = {
    history: new History(welcomeDocument()),
    client: "Claude Code",
    changed: () => {},
    attachment: reader ? attached.read : undefined,
  };
  const tool = TOOLS.find((each) => each.name === "add_picture");
  assert.ok(tool);
  const call = (args: Record<string, unknown>) =>
    tool.run(space, args as never) as {
      id: string;
      layer: string;
      width: number;
      height: number;
    };
  return { space, call };
}

describe("a picture that an agent places", () => {
  it("is read from the file that the chat saved, and named in the history", () => {
    const folder = tempFolder("promptline-attached-");
    const file = path.join(folder, "Baby.png");
    writeFileSync(file, pngBytes(10, 10));
    const attached = attachedFiles();
    attached.add(file);
    assert.equal(attached.read(file).length, pngBytes(10, 10).length);
    assert.equal(stepLabel("Place Baby", "de"), "Baby platzieren");
  });

  const baby = "/chat/1/Baby.png";

  it("comes onto a layer of its own for raster engraving, at its size", () => {
    const { space, call } = placing({ [baby]: pngBytes(300, 400) });
    const placed = call({ file: baby, x: 110, y: 23.5 });
    assert.deepEqual(
      { width: placed.width, height: placed.height },
      { width: 30, height: 40 },
    );
    const document = space.history.document;
    const picture = document.objects[placed.id] as Picture;
    assert.equal(picture.name, "Baby");
    assert.deepEqual(picture.transform, [1, 0, 0, 1, 110, 23.5]);
    assert.match(picture.src, /^data:image\/png;base64,/);
    const layer = document.layers.find((each) => each.id === placed.layer);
    assert.equal(layer?.process, "engrave-raster");
    assert.equal(layer?.name, "Baby");
    assert.equal(space.history.steps.at(-1)?.label, "Place Baby");
  });

  it("keeps its proportions where one side is given, and takes both where both are", () => {
    const { call } = placing({ [baby]: pngBytes(300, 400) });
    const wide = call({ file: baby, x: 0, y: 0, width: 130, name: "Wide" });
    assert.deepEqual(
      [wide.width, Math.round(wide.height * 100) / 100],
      [130, 173.33],
    );
    const high = call({ file: baby, x: 0, y: 0, height: 80, name: "High" });
    assert.deepEqual([high.width, high.height], [60, 80]);
    const both = call({
      file: baby,
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      name: "Square",
      layer: "engrave",
    });
    assert.deepEqual(
      [both.width, both.height, both.layer],
      [10, 10, "engrave"],
    );
  });

  it("is only one that the chat sent, a PNG, a JPEG or a WebP of at most 20 MB", () => {
    const { call } = placing({
      [baby]: pngBytes(10, 10),
      "/chat/1/notes.txt": new TextEncoder().encode("hello"),
      "/chat/1/huge.png": new Uint8Array(MAX_PICTURE + 1),
      // A WebP that the window couldn't make a PNG or a JPEG as it came.
      "/chat/1/sticker.webp": new Uint8Array(
        Buffer.from("RIFF\0\0\0\0WEBPVP8L"),
      ),
    });
    assert.throws(
      () => call({ file: "C:/Users/someone/secret.png", x: 0, y: 0 }),
      /Only a file sent with a message of the chat/,
    );
    assert.throws(
      () => call({ file: "/chat/1/notes.txt", x: 0, y: 0 }),
      /^DocumentError: Only a PNG, a JPEG or a WebP can be placed\.$/,
    );
    assert.throws(
      () => call({ file: "/chat/1/sticker.webp", x: 0, y: 0 }),
      /^DocumentError: This WebP stayed a WebP: .* Ask the user to send it again, or as a PNG or a JPEG\.$/,
    );
    assert.throws(
      () => call({ file: "/chat/1/huge.png", x: 0, y: 0 }),
      /more than 20 MB/,
    );
    const outside = placing({ [baby]: pngBytes(10, 10) }, false);
    assert.throws(
      () => outside.call({ file: baby, x: 0, y: 0 }),
      /only the chat of Promptline sends them/,
    );
  });
});

describe("pictures that Codex makes for the agent", () => {
  const baby = "/chat/1/Baby.png";
  const withPicture = () => {
    const { space, call } = placing({ [baby]: pngBytes(300, 400) });
    const placed = call({ file: baby, x: 10, y: 10, width: 30 });
    return { space, placed };
  };
  const run = (space: Workspace, name: string, args: Record<string, unknown>) =>
    (TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number]).run(
      space,
      args as never,
    );

  it("start from pictures of the drawing or of the chat, and come back as files", async () => {
    const { space, placed } = withPicture();
    const asked: unknown[] = [];
    const generating: Workspace = {
      ...space,
      generate: async (prompt, count, from) => {
        asked.push({
          prompt,
          count,
          from: from.map((url) => url.slice(0, 22)),
        });
        return { files: ["/codex/a.png"] };
      },
    };
    assert.deepEqual(
      await run(generating, "generate_pictures", {
        prompt: "a cartoon",
        from: [placed.id, "Baby", baby],
      }),
      {
        files: ["/codex/a.png"],
        shape: "square",
        transparent: false,
        styleReference: false,
      },
    );
    assert.deepEqual(asked, [
      {
        prompt: "a cartoon",
        count: 1,
        from: [
          "data:image/png;base64,",
          "data:image/png;base64,",
          "data:image/png;base64,",
        ],
      },
    ]);
    // A shape is drawn by the window as a picture of a part, which this client lacks.
    await assert.rejects(
      async () =>
        run(generating, "generate_pictures", { prompt: "x", from: ["Frame"] }),
      /draws the part as a picture/,
    );
    // With a picture model of a key whose provider prices a picture, what they will cost.
    assert.deepEqual(
      await run(
        { ...generating, pictureModel: () => "nano-banana-pro" },
        "generate_pictures",
        { prompt: "a cartoon", count: 2 },
      ),
      {
        files: ["/codex/a.png"],
        shape: "square",
        transparent: false,
        styleReference: false,
        estimate: 0.268,
      },
    );
    assert.equal(
      "estimate" in
        ((await run(
          { ...generating, pictureModel: () => "chatgpt" },
          "generate_pictures",
          { prompt: "a cartoon" },
        )) as object),
      false,
    );
    await assert.rejects(
      async () =>
        run(
          { ...space, generate: async () => ({ why: "not signed in" }) },
          "generate_pictures",
          { prompt: "x", count: 2 },
        ),
      /The picture model made no picture: not signed in/,
    );
    await assert.rejects(
      async () => run(space, "generate_pictures", { prompt: "x" }),
      /only the chat of Promptline does, with the picture model that the user chose under it/,
    );
  });

  it("need the pictures of the chat to start from them", async () => {
    const { space } = withPicture();
    const { attachment: _reader, ...unread } = space;
    await assert.rejects(
      async () =>
        run(
          { ...unread, generate: async () => ({ files: [] }) },
          "generate_pictures",
          { prompt: "x", from: [baby] },
        ),
      /only the chat of Promptline sends them/,
    );
    // Asked of Windows, the folder of the app of Codex, or none.
    const found = await windowsCodexPackage();
    assert.ok(found === null || typeof found === "string");
  });

  it("are made in the background, which a wait or a placeholder takes up", async () => {
    const { space } = withPicture();
    const told: JobEvent[] = [];
    let finish: (made: Made) => void = () => {};
    const background: Workspace = {
      ...space,
      generate: () =>
        new Promise<Made>((resolve) => {
          finish = resolve;
        }),
      origin: (file) =>
        file === baby ? { prompt: "a baby", provider: "chatgpt" } : undefined,
      pictureJobs: new PictureJobs((event) => told.push(event), 1000),
    };
    // It answers at once, with the job, and the chat shows it running.
    const started = (await run(background, "generate_pictures", {
      prompt: "a baby",
      count: 2,
      // A picture twice as wide as high: its placeholder holds as much meanwhile.
      place: { x: 20, y: 30, width: 40, height: 20 },
    })) as { job: string; placeholder: string };
    assert.equal(started.job, "pictures-1");
    assert.equal(told[0]?.state, "running");
    const holder = background.history.document.objects[started.placeholder];
    assert.ok(holder?.kind === "image");
    assert.equal(holder.src, PLACEHOLDER_URL);
    assert.equal(holder.name, "Picture");
    assert.deepEqual(
      [holder.transform[4], holder.transform[5], holder.width, holder.height],
      [20, 30, 40, 20],
    );
    assert.equal(
      stepLabel("Hold the place of a picture", "de"),
      "Platz für ein Bild freihalten",
    );
    // wait_for_pictures waits for it; the first picture takes the placeholder's place.
    const waiting = run(background, "wait_for_pictures", { job: started.job });
    finish({ files: [baby] });
    assert.deepEqual(await waiting, { files: [baby] });
    const placed = background.history.document.objects[started.placeholder];
    assert.ok(placed?.kind === "image");
    assert.match(placed.src, /^data:image\/png;base64,/);
    assert.notEqual(placed.src, PLACEHOLDER_URL);
    // As wide as the placeholder, in the proportions of the picture of 300 × 400.
    assert.deepEqual([placed.width, placed.height], [40, (40 * 400) / 300]);
    assert.deepEqual(placed.generated, {
      prompt: "a baby",
      provider: "chatgpt",
    });
    assert.equal(background.history.steps.at(-1)?.label, "Place Picture");
    // A job without a placeholder, whose wait says why it made none.
    const failing: Workspace = {
      ...background,
      generate: async () => ({ why: "not signed in" }),
    };
    const plain = (await run(failing, "generate_pictures", {
      prompt: "x",
    })) as Record<string, unknown>;
    assert.deepEqual(plain, {
      job: "pictures-2",
      shape: "square",
      transparent: false,
      styleReference: false,
    });
    await assert.rejects(
      async () => run(failing, "wait_for_pictures", { job: "pictures-2" }),
      /The picture model made no picture: not signed in/,
    );
    await assert.rejects(
      async () => run(failing, "wait_for_pictures", { job: "pictures-7" }),
      /There is no job pictures-7/,
    );
    await assert.rejects(
      async () => run(space, "wait_for_pictures", { job: "pictures-1" }),
      /makes no pictures in the background/,
    );
    // A job that still runs after the wait says so.
    const slow: Workspace = {
      ...background,
      generate: () => new Promise<Made>(() => {}),
      pictureJobs: new PictureJobs(() => {}, 5),
    };
    const running = (await run(slow, "generate_pictures", { prompt: "x" })) as {
      job: string;
    };
    assert.deepEqual(await run(slow, "wait_for_pictures", running), {
      job: running.job,
      running: true,
    });
  });

  it("free the place of a placeholder where they fail, and leave one that the user changed", async () => {
    const { space } = withPicture();
    const jobs = new PictureJobs(() => {});
    let finish: (made: Made) => void = () => {};
    const background: Workspace = {
      ...space,
      generate: () =>
        new Promise<Made>((resolve) => {
          finish = resolve;
        }),
      pictureJobs: jobs,
    };
    const layers = background.history.document.layers.length;
    const failed = (await run(background, "generate_pictures", {
      prompt: "x",
      place: { x: 0, y: 0, width: 10 },
    })) as { job: string; placeholder: string };
    // Its name is free: Picture is taken now.
    assert.equal(
      background.history.document.objects[failed.placeholder]?.name,
      "Picture",
    );
    assert.equal(background.history.document.layers.length, layers + 1);
    finish({ files: [] });
    await jobs.wait(failed.job);
    assert.equal(
      background.history.document.objects[failed.placeholder],
      undefined,
    );
    assert.equal(background.history.document.layers.length, layers);
    assert.equal(background.history.steps.at(-1)?.label, "Remove Picture");
    // Two placeholders on one layer: the one that goes leaves the layer to the other.
    const first = (await run(background, "generate_pictures", {
      prompt: "x",
      place: { x: 0, y: 0, width: 10 },
    })) as { job: string; placeholder: string };
    const finishFirst = finish;
    const second = (await run(background, "generate_pictures", {
      prompt: "x",
      place: { x: 0, y: 0, width: 10 },
    })) as { job: string; placeholder: string };
    assert.equal(
      background.history.document.objects[second.placeholder]?.name,
      "Picture 2",
    );
    const layerOf = (id: string) =>
      background.history.document.layers.find((layer) =>
        layer.objects.includes(id),
      )?.id;
    background.history.commit({
      label: "Move",
      author: { kind: "user" },
      operations: [
        {
          type: "move-object",
          id: second.placeholder,
          layer: layerOf(first.placeholder) as string,
          index: 0,
        },
      ],
    });
    const count = background.history.document.layers.length;
    finishFirst({ why: "no" });
    await jobs.wait(first.job);
    assert.equal(
      background.history.document.objects[first.placeholder],
      undefined,
    );
    assert.equal(background.history.document.layers.length, count);
    // A placeholder that the user took away stays away.
    background.history.commit({
      label: "Delete",
      author: { kind: "user" },
      operations: [{ type: "remove-object", id: second.placeholder }],
    });
    const steps = background.history.steps.length;
    finish({ files: [baby] });
    await jobs.wait(second.job);
    assert.equal(background.history.steps.length, steps);
    // Without the jobs of the app, the tool waits, and fills its placeholder at once.
    const { pictureJobs: _jobs, ...waiting } = background;
    const done = (await run(
      { ...waiting, generate: async () => ({ files: [baby] }) },
      "generate_pictures",
      { prompt: "x", place: { x: 0, y: 0, width: 30 } },
    )) as { files: string[]; placeholder: string };
    assert.deepEqual(done.files, [baby]);
    const filled = background.history.document.objects[done.placeholder];
    assert.ok(filled?.kind === "image" && filled.src !== PLACEHOLDER_URL);
  });

  it("take the place of a picture of the drawing, as wide as it was", async () => {
    const { space, placed } = withPicture();
    const attached = attachedFiles(() => pngBytes(200, 100));
    attached.add("/codex/wide.png");
    const replacing: Workspace = { ...space, attachment: attached.read };
    assert.deepEqual(
      await run(replacing, "replace_picture", {
        id: placed.id,
        file: "/codex/wide.png",
      }),
      { id: placed.id, width: 30, height: 15 },
    );
    const picture = replacing.history.document.objects[placed.id] as Picture;
    assert.equal(picture.height, 15);
    assert.equal(
      replacing.history.steps.at(-1)?.label,
      "Replace the picture of Baby",
    );
    assert.equal(
      stepLabel("Replace the picture of Baby", "de"),
      "Bild von Baby ersetzen",
    );
    await assert.rejects(
      async () =>
        run(replacing, "replace_picture", {
          id: "frame",
          file: "/codex/wide.png",
        }),
      /Frame is no picture/,
    );
  });

  it("engrave the new picture as the old one was, never with the old dots", async () => {
    const { space, placed } = withPicture();
    const attached = attachedFiles(() => pngBytes(200, 100));
    attached.add("/codex/wide.png");
    const raster = { mode: "atkinson" as const, contrast: 20 };
    space.history.commit({
      label: "Engrave Baby",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: placed.id,
          patch: {
            src: "data:image/png;base64,OLDDOTS",
            original: "data:image/png;base64,OLD",
            raster,
          },
        },
      ],
    });
    const asked: { request: unknown; src: unknown; original: unknown }[] = [];
    const replacing: Workspace = {
      ...space,
      attachment: attached.read,
      geometry: async (request, document) => {
        const seen = document.objects[placed.id] as Picture;
        asked.push({ request, src: seen.src, original: seen.original });
        return {
          label: "Engrave",
          operations: [
            {
              type: "update-object",
              id: placed.id,
              patch: {
                src: "data:image/png;base64,NEWDOTS",
                original: seen.src,
                raster,
              },
            },
          ],
        } as never;
      },
    };
    assert.deepEqual(
      await run(replacing, "replace_picture", {
        id: placed.id,
        file: "/codex/wide.png",
      }),
      { id: placed.id, width: 30, height: 15, engraved: "atkinson" },
    );
    // The window engraves the new picture as it came, not the old one.
    assert.equal(asked.length, 1);
    assert.deepEqual((asked[0] as { request: unknown }).request, {
      kind: "engrave",
      ids: [placed.id],
      raster,
    });
    assert.match(String(asked[0]?.src), /^data:image\/png;base64,/);
    assert.notEqual(asked[0]?.src, "data:image/png;base64,OLD");
    assert.equal(asked[0]?.original, undefined);
    const picture = replacing.history.document.objects[placed.id] as Picture;
    assert.equal(picture.src, "data:image/png;base64,NEWDOTS");
    assert.equal(picture.original, asked[0]?.src);
    assert.deepEqual(picture.raster, raster);
    // One step: undo takes the new picture and its engraving back together.
    replacing.history.undo();
    assert.equal(
      (replacing.history.document.objects[placed.id] as Picture).original,
      "data:image/png;base64,OLD",
    );
    // Without the window, or where it can't, the old engraving never stays on the new picture.
    await assert.rejects(
      async () =>
        run({ ...replacing, geometry: undefined }, "replace_picture", {
          id: placed.id,
          file: "/codex/wide.png",
        }),
      /engraving the new one takes the window of Promptline/,
    );
    await assert.rejects(
      async () =>
        run(
          {
            ...replacing,
            geometry: async () => ({ unavailable: "no CanvasKit" }) as never,
          },
          "replace_picture",
          { id: placed.id, file: "/codex/wide.png" },
        ),
      /new picture can't be engraved: no CanvasKit/,
    );
    // A window with nothing to change leaves the new picture as it came.
    const plain: Workspace = { ...replacing, geometry: async () => null };
    await run(plain, "replace_picture", {
      id: placed.id,
      file: "/codex/wide.png",
    });
    const kept = plain.history.document.objects[placed.id] as Picture;
    assert.equal(kept.original, undefined);
    assert.equal(kept.raster, undefined);
  });

  it("show in the chat as a slideshow, and a chosen one stays", () => {
    const pictures = [
      { path: "/codex/a.png", url: "data:image/png;base64,AAAA" },
      { path: "/codex/b.png", url: "data:image/png;base64,BBBB" },
    ];
    const many = chatEventHtml({ type: "pictures", pictures }, textOf("de"));
    assert.match(
      many ?? "",
      /<li class="slideshow" data-index="0" tabindex="0" aria-label="2 Entwürfe – wähle einen">/,
    );
    assert.match(many ?? "", /<span class="slide-count">1 \/ 2<\/span>/);
    assert.match(many ?? "", /data-slide-to="1" aria-pressed="false"/);
    assert.match(many ?? "", /data-path="\/codex\/b.png"/);
    assert.match(
      many ?? "",
      /data-pick="choose">Dieses nehmen<.*data-pick="place">Auf die Zeichenfläche<.*data-pick="keep">Im Chat behalten</,
    );
    const one = slideshowHtml([pictures[0] as (typeof pictures)[number]]);
    assert.equal(one.includes("slide-thumbs"), false);
    assert.equal(slideshowHtml([]), "");
    assert.match(
      chatEventHtml({ type: "picture", src: "data:image/png;base64,AAAA" }) ??
        "",
      /<li class="message picture"><img src="data:image\/png;base64,AAAA"/,
    );
    // The chat keeps a chosen picture, and only a picture.
    assert.deepEqual(
      entryFrom({ type: "picture", src: "data:image/jpeg;base64,AAAA" }),
      { type: "picture", src: "data:image/jpeg;base64,AAAA" },
    );
    for (const src of [
      "javascript:alert(1)",
      "data:image/svg+xml;base64,AAAA",
      7,
      `data:image/png;base64,${"A".repeat(MAX_PICTURE_URL)}`,
    ]) {
      assert.equal(entryFrom({ type: "picture", src }), null);
    }
  });
});

describe("a new picture that the user didn't choose", () => {
  const baby = "/chat/1/Baby.png";
  const draft = "/codex/draft-2.png";
  /** A slideshow shows the draft, not chosen; the user wrote "nimm das zweite Bild". */
  const choosing = (chosen: boolean | null) => {
    const { space } = placing({
      [baby]: pngBytes(300, 400),
      [draft]: pngBytes(200, 100),
    });
    const workspace: Workspace = {
      ...space,
      chosen: (file) => (file === draft ? chosen : null),
      said: (words) => "nimm das zweite bild".includes(words.toLowerCase()),
    };
    const run = (name: string, args: Record<string, unknown>) =>
      (TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number]).run(
        workspace,
        args as never,
      ) as Promise<{ id: string; width: number; height: number }>;
    return { workspace, run };
  };

  it("is placed by no tool, unless the user named it in the chat", async () => {
    const { workspace, run } = choosing(false);
    assert.throws(
      () => run("add_picture", { file: draft, x: 0, y: 0 }),
      /The user hasn't chosen this picture: .*Use This One/,
    );
    assert.throws(
      () => run("add_picture", { file: draft, x: 0, y: 0, said: "the best" }),
      /The user didn't write "the best" in the chat/,
    );
    const named = await run("add_picture", {
      file: draft,
      x: 0,
      y: 0,
      said: "Nimm das zweite",
    });
    assert.equal(workspace.history.document.objects[named.id]?.kind, "image");
    // A picture that the user sent, which no slideshow shows, goes as ever.
    const own = await run("add_picture", { file: baby, x: 0, y: 0 });
    await assert.rejects(
      async () => run("replace_picture", { id: own.id, file: draft }),
      /The user hasn't chosen this picture/,
    );
    assert.deepEqual(
      await run("replace_picture", {
        id: own.id,
        file: draft,
        said: "das zweite Bild",
      }),
      { id: own.id, width: 30, height: 15 },
    );
  });

  it("goes once the user chose it with Use This One", async () => {
    const { workspace, run } = choosing(true);
    const placed = await run("add_picture", { file: draft, x: 0, y: 0 });
    assert.equal(workspace.history.document.objects[placed.id]?.kind, "image");
    const own = await run("add_picture", { file: baby, x: 0, y: 0 });
    assert.equal(
      (await run("replace_picture", { id: own.id, file: draft })).id,
      own.id,
    );
  });
});

describe("a picture that the agent changes", () => {
  const baby = "/chat/1/Baby.png";
  const update = (space: Workspace, args: Record<string, unknown>) =>
    (
      TOOLS.find(
        (each) => each.name === "update_object",
      ) as (typeof TOOLS)[number]
    ).run(space, args as never);

  it("keeps its proportions where one side is given, and takes both where both are", async () => {
    const { space, call } = placing({ [baby]: pngBytes(300, 400) });
    const placed = call({ file: baby, x: 10, y: 10, width: 30 });
    const size = () => {
      const picture = space.history.document.objects[placed.id] as Picture;
      return [picture.width, picture.height];
    };
    await update(space, { id: placed.id, width: 60 });
    assert.deepEqual(size(), [60, 80]);
    await update(space, { id: placed.id, height: 20 });
    assert.deepEqual(size(), [15, 20]);
    await update(space, { id: placed.id, width: 10, height: 10 });
    assert.deepEqual(size(), [10, 10]);
  });

  it("turns to an angle about the middle of its box, and back upright", async () => {
    const { space, call } = placing({ [baby]: pngBytes(300, 400) });
    const placed = call({ file: baby, x: 10, y: 10, width: 30 });
    const transform = () =>
      (space.history.document.objects[placed.id] as Picture).transform;
    // 30 × 40 mm at 10, 10: its middle at 25, 30 stays where it is.
    await update(space, { id: placed.id, rotation: 90 });
    assert.deepEqual(transform(), [0, 1, -1, 0, 45, 15]);
    await update(space, { id: placed.id, rotation: 0 });
    assert.deepEqual(transform(), [1, 0, 0, 1, 10, 10]);
    // Moved and turned in one call: about the middle where it then is.
    await update(space, { id: placed.id, x: 100, y: 50, rotation: 180 });
    assert.deepEqual(transform(), [-1, 0, 0, -1, 130, 90]);
    // A shape turns as well.
    await update(space, { id: "frame", rotation: 90 });
    assert.deepEqual(
      space.history.document.objects.frame?.transform.slice(0, 4),
      [0, 1, -1, 0],
    );
  });
});
