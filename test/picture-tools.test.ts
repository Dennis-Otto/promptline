import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SVG_ANSWER_CHARS } from "../src/main/mcp/file-tools.ts";
import { PLACEHOLDER_URL } from "../src/main/mcp/picture-maker-tools.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { PictureJobs } from "../src/main/picture-jobs.ts";
import type { PictureOptions } from "../src/main/pictures.ts";
import { History } from "../src/shared/document/history.ts";
import type { Document } from "../src/shared/document/model.ts";
import type { Operation } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { encodePng } from "../src/shared/png.ts";

/** A PNG of width × height pixels in one grey, with alpha. */
function png(width: number, height: number, value = 200): Uint8Array {
  return encodePng({
    width,
    height,
    rgba: new Uint8Array(width * height * 4).fill(value),
  });
}

/** A JPEG of 8 × 8 pixels, as far as its size goes. */
const JPEG = new Uint8Array([
  0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x08, 0x00, 0x08, 0x03, 1,
  0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9,
]);

const url = (bytes: Uint8Array, type = "png") =>
  `data:image/${type};base64,${Buffer.from(bytes).toString("base64")}`;

/** A drawing with a picture, Muster, of 4 × 2 pixels at 40 × 20 mm. */
function withPicture(extra: Record<string, unknown> = {}): History {
  const history = new History(welcomeDocument());
  history.commit({
    label: "Add a picture",
    author: { kind: "user" },
    operations: [
      {
        type: "add-object",
        layer: history.document.layers[0]?.id as string,
        index: 0,
        object: {
          id: "photo",
          kind: "image",
          name: "Muster",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 40,
          height: 20,
          src: url(png(4, 2)),
          ...extra,
        },
      } as Operation,
    ],
  });
  return history;
}

const run = (workspace: Workspace, name: string, args: unknown) =>
  (TOOLS.find((tool) => tool.name === name) as (typeof TOOLS)[number]).run(
    workspace,
    args as never,
  );

/** The chat's pictures by their paths, as the app reads them. */
const chat =
  (files: Record<string, Uint8Array>) =>
  (file: string): Uint8Array => {
    const bytes = files[file];
    if (!bytes) {
      throw new Error(`no ${file}`);
    }
    return bytes;
  };

describe("the tools of the pictures of the chat", () => {
  it("cancel a job that still runs, and say where there is none", async () => {
    const history = withPicture();
    assert.throws(
      () =>
        run(
          { history, client: "codex", changed: () => {} },
          "cancel_pictures",
          { job: "x" },
        ),
      /no pictures in the background, so there is no job to cancel/,
    );
    const pictureJobs = new PictureJobs(() => {});
    const job = pictureJobs.start(
      1,
      (going) =>
        new Promise((resolve) =>
          going.signal.addEventListener("abort", () =>
            resolve({ why: "stopped", cancelled: true }),
          ),
        ),
    );
    const workspace: Workspace = {
      history,
      client: "codex",
      changed: () => {},
      pictureJobs,
    };
    assert.deepEqual(await run(workspace, "cancel_pictures", { job }), {
      job,
      cancelled: true,
    });
    // Waiting for it gives that it was cancelled, with no pictures.
    assert.deepEqual(await run(workspace, "wait_for_pictures", { job }), {
      job,
      cancelled: true,
      files: [],
    });
    assert.deepEqual(await run(workspace, "cancel_pictures", { job }), {
      job,
      cancelled: false,
    });
    // One that brought a picture before it was cancelled gives that picture.
    const kept = pictureJobs.start(2, async () => ({
      files: ["/codex/a.png"],
      cancelled: true,
    }));
    assert.deepEqual(await run(workspace, "wait_for_pictures", { job: kept }), {
      files: ["/codex/a.png"],
      cancelled: true,
    });
    // One of which not all came says how many are missing and why.
    const missing = { count: 1, why: "Refused by its rules" };
    const some = pictureJobs.start(2, async () => ({
      files: ["/codex/a.png"],
      missing,
    }));
    assert.deepEqual(await run(workspace, "wait_for_pictures", { job: some }), {
      files: ["/codex/a.png"],
      missing,
    });
    const waited = await run(
      {
        history,
        client: "codex",
        changed: () => {},
        generate: async () => ({ files: ["/codex/a.png"], missing }),
      },
      "generate_pictures",
      { prompt: "a fox", count: 2 },
    );
    assert.deepEqual((waited as { missing?: unknown }).missing, missing);
  });

  it("change one spot of a picture of the drawing or of the chat, by a box or a mask", async () => {
    const history = withPicture();
    const asked: { prompt: string; count: number; options?: PictureOptions }[] =
      [];
    const files = {
      "/chat/fox.png": png(8, 8),
      "/chat/mask.png": png(8, 8, 255),
      "/chat/clear.png": png(8, 8, 0),
      "/chat/photo.jpg": JPEG,
    };
    const workspace: Workspace = {
      history,
      client: "codex",
      changed: () => {},
      attachment: chat(files),
      generate: async (prompt, count, _from, _place, options) => {
        asked.push({ prompt, count, ...(options ? { options } : {}) });
        return { files: ["/codex/region.png"] };
      },
    };
    // Without the job of the app it waits for the pictures, and shows their paths.
    assert.deepEqual(
      await run(workspace, "change_picture_region", {
        picture: "Muster",
        region: { x: 0, y: 0, width: 0.5, height: 1, round: true },
        prompt: "red eyes",
      }),
      { files: ["/codex/region.png"] },
    );
    const first = asked[0];
    assert.equal(first?.prompt, "red eyes");
    assert.equal(first?.count, 1);
    assert.equal(first?.options?.shape, "landscape");
    assert.equal(first?.options?.region?.original.width, 4);
    // A mask of the chat marks the spot of a picture of the chat.
    await run(workspace, "change_picture_region", {
      picture: "/chat/fox.png",
      mask: "/chat/mask.png",
      prompt: "a hat",
      count: 2,
    });
    assert.equal(asked[1]?.count, 2);
    assert.equal(asked[1]?.options?.shape, "square");
    // As a job, where the app runs them.
    const pictureJobs = new PictureJobs(() => {});
    const job = (await run(
      { ...workspace, pictureJobs },
      "change_picture_region",
      {
        picture: "/chat/fox.png",
        region: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
        prompt: "a hat",
      },
    )) as { job: string };
    assert.match(job.job, /^pictures-1$/);
    assert.deepEqual(await pictureJobs.wait(job.job), {
      files: ["/codex/region.png"],
    });
    // Box and mask together, or neither; a JPEG; a mask that is none, or marks nothing.
    const refused = async (args: Record<string, unknown>, why: RegExp) =>
      assert.rejects(
        async () =>
          run(workspace, "change_picture_region", {
            picture: "/chat/fox.png",
            prompt: "x",
            ...args,
          }),
        why,
      );
    await refused({}, /region as a box, or mask as a picture of the chat/);
    await refused(
      {
        region: { x: 0, y: 0, width: 1, height: 1 },
        mask: "/chat/mask.png",
      },
      /one of them/,
    );
    await refused(
      {
        picture: "/chat/photo.jpg",
        region: { x: 0, y: 0, width: 1, height: 1 },
      },
      /Only a PNG can have one region changed/,
    );
    await refused({ mask: "/chat/photo.jpg" }, /The marked region isn't a PNG/);
    await refused({ mask: "/chat/clear.png" }, /Nothing is marked/);
    // Nothing made, and a client that makes no pictures.
    await assert.rejects(
      async () =>
        run(
          {
            ...workspace,
            generate: async () => ({ why: "the plan is used up" }),
          },
          "change_picture_region",
          {
            picture: "Muster",
            region: { x: 0, y: 0, width: 1, height: 1 },
            prompt: "x",
          },
        ),
      /The picture model made no picture: the plan is used up/,
    );
    await assert.rejects(
      async () =>
        run(
          { history, client: "codex", changed: () => {} },
          "change_picture_region",
          {
            picture: "Muster",
            region: { x: 0, y: 0, width: 1, height: 1 },
            prompt: "x",
          },
        ),
      /only the chat of Promptline does/,
    );
  });

  it("change the original of a picture of the drawing that is engraved", async () => {
    const history = withPicture({
      src: url(JPEG, "jpeg"),
      original: url(png(6, 2)),
      raster: { mode: "floyd-steinberg" },
    });
    const asked: PictureOptions[] = [];
    await run(
      {
        history,
        client: "codex",
        changed: () => {},
        generate: async (_prompt, _count, _from, _place, options) => {
          asked.push(options as PictureOptions);
          return { files: [] };
        },
      },
      "change_picture_region",
      {
        picture: "photo",
        region: { x: 0, y: 0, width: 1, height: 1 },
        prompt: "x",
      },
    );
    assert.equal(asked[0]?.region?.original.width, 6);
  });

  it("set, turn off and on, and remove the style of the project", () => {
    const history = withPicture({
      generated: { provider: "chatgpt", prompt: "a woodcut fox" },
    });
    const workspace: Workspace = {
      history,
      client: "codex",
      changed: () => {},
      attachment: chat({
        "/chat/fox.png": png(8, 8),
        "/chat/photo.jpg": JPEG,
      }),
      origin: (file) =>
        file === "/chat/fox.png"
          ? { provider: "chatgpt", prompt: "a fox" }
          : undefined,
      styleSmall: (bytes) => bytes.slice(0, 3),
    };
    const labels = () => history.steps.map((step) => step.label);
    const reference = () => history.document.styleReference;
    // Without one, it says so, and nothing to turn on or off.
    assert.deepEqual(run(workspace, "set_style_reference", {}), {
      styleReference: null,
    });
    assert.throws(
      () => run(workspace, "set_style_reference", { use: false }),
      /no style reference yet/,
    );
    // A picture of the drawing, with the prompt it was made with.
    assert.deepEqual(
      run(workspace, "set_style_reference", { picture: "Muster" }),
      { styleReference: { on: true, prompt: "a woodcut fox" } },
    );
    assert.equal(labels().at(-1), "Keep the style of the project");
    // Off for new pictures, and on again; the same twice is no step.
    const steps = history.steps.length;
    assert.deepEqual(run(workspace, "set_style_reference", { use: false }), {
      styleReference: { on: false, prompt: "a woodcut fox" },
    });
    run(workspace, "set_style_reference", { use: false });
    assert.equal(history.steps.length, steps + 1);
    assert.equal(labels().at(-1), "Turn the style of the project off");
    run(workspace, "set_style_reference", { use: true });
    assert.equal(labels().at(-1), "Turn the style of the project on");
    assert.equal(reference()?.off, undefined);
    // A picture of the chat, with the prompt of its origin.
    assert.deepEqual(
      run(workspace, "set_style_reference", {
        picture: "/chat/fox.png",
        use: false,
      }),
      { styleReference: { on: false, prompt: "a fox" } },
    );
    // A new picture of a slideshow that the user didn't choose, only by the user's words.
    const unchosen: Workspace = {
      ...workspace,
      chosen: (file) => (file === "/chat/fox.png" ? false : null),
      said: (words) => "den fuchs als stil".includes(words.toLowerCase()),
    };
    assert.throws(
      () => run(unchosen, "set_style_reference", { picture: "/chat/fox.png" }),
      /The user hasn't chosen this picture/,
    );
    assert.deepEqual(
      run(unchosen, "set_style_reference", {
        picture: "/chat/fox.png",
        said: "Den Fuchs als Stil",
      }),
      { styleReference: { on: true, prompt: "a fox" } },
    );
    // Taken away, alone, and nothing more where there is none.
    assert.throws(
      () => run(workspace, "set_style_reference", { remove: true, use: true }),
      /give it alone/,
    );
    assert.deepEqual(run(workspace, "set_style_reference", { remove: true }), {
      styleReference: null,
    });
    assert.equal(labels().at(-1), "Remove the style of the project");
    const removed = history.steps.length;
    run(workspace, "set_style_reference", { remove: true });
    assert.equal(history.steps.length, removed);
    // What can't be made small, and a client that keeps no style.
    assert.throws(
      () =>
        run({ ...workspace, styleSmall: () => null }, "set_style_reference", {
          picture: "/chat/fox.png",
        }),
      /Only a PNG, a JPEG or a WebP can be the style reference/,
    );
    assert.throws(
      () =>
        run(
          { history, client: "codex", changed: () => {} },
          "set_style_reference",
          {
            picture: "Muster",
          },
        ),
      /only the chat of Promptline does/,
    );
    // A picture of the drawing with an original keeps the original's style.
    const engraved = withPicture({
      src: url(new Uint8Array([1, 2, 3])),
      original: url(png(4, 4)),
    });
    run({ ...workspace, history: engraved }, "set_style_reference", {
      picture: "photo",
    });
    assert.equal(
      engraved.document.styleReference?.src,
      url(png(4, 4).slice(0, 3), "jpeg"),
    );
  });

  it("ask for the style and the background chosen under the chat, with the style of the project", async () => {
    const history = withPicture();
    history.commit({
      label: "Keep the style of the project",
      author: { kind: "user" },
      operations: [
        {
          type: "set-style-reference",
          reference: { src: url(png(2, 2)), prompt: "a woodcut fox" },
        },
      ],
    });
    const asked: {
      prompt: string;
      from: readonly string[];
      options?: PictureOptions;
    }[] = [];
    const workspace: Workspace = {
      history,
      client: "codex",
      changed: () => {},
      pictureDefaults: () => ({
        style: "woodcut",
        clear: true,
        module: "20@blue",
      }),
      attachment: chat({ "/codex/fox.png": png(6, 4) }),
      generate: async (prompt, _count, from, _framed, options) => {
        asked.push({ prompt, from, ...(options ? { options } : {}) });
        return { files: ["/codex/fox.png"] };
      },
    };
    // From the one picture of the drawing, at a place 90 mm wide: landscape, as it is.
    const answer = (await run(workspace, "generate_pictures", {
      prompt: "a fox",
      from: ["Muster"],
      place: { x: 0, y: 0, width: 90 },
    })) as Record<string, unknown>;
    assert.equal(answer.style, "woodcut");
    assert.equal(answer.transparent, true);
    assert.equal(answer.styleReference, true);
    assert.equal(answer.shape, "landscape");
    const first = asked[0];
    assert.equal(first?.options?.style, "woodcut");
    assert.equal(first?.options?.clear, true);
    assert.equal(first?.options?.shape, "landscape");
    // The picture it starts from, then the style of the project.
    assert.equal(first?.from.length, 2);
    assert.equal(first?.from[1], url(png(2, 2)));
    // Its own words, the style chosen for the laser, and what the last picture is for.
    assert.match(
      first?.prompt ?? "",
      /^a fox\n\nStyle: a woodcut print, .*A diode laser makes it, .*\n\nThe last attached picture is the style reference of this project: /,
    );
  });

  it("fill the placeholder with the first draft that comes, while the others still run", async () => {
    const history = withPicture();
    const pictureJobs = new PictureJobs(() => {});
    let later: (() => void) | undefined;
    const workspace: Workspace = {
      history,
      client: "codex",
      changed: () => {},
      pictureJobs,
      attachment: chat({
        "/codex/one.png": png(6, 4),
        "/codex/two.png": png(6, 4),
      }),
      generate: (_prompt, _count, _from, _framed, options) =>
        new Promise((resolve) => {
          options?.run?.landed(["/codex/one.png"]);
          later = () =>
            resolve({ files: ["/codex/one.png", "/codex/two.png"] });
        }),
    };
    const { job, placeholder } = (await run(workspace, "generate_pictures", {
      prompt: "two foxes",
      count: 2,
      place: { x: 0, y: 0, width: 60 },
    })) as { job: string; placeholder: string };
    // Once its clear rim was looked for.
    await new Promise((resolve) => setImmediate(resolve));
    // The first draft is there: the placeholder shows it, before the job ends.
    const shown = history.document.objects[placeholder];
    assert.ok(shown?.kind === "image");
    assert.notEqual(shown.src, PLACEHOLDER_URL);
    assert.equal(shown.src, url(png(6, 4)));
    later?.();
    assert.deepEqual(await pictureJobs.wait(job), {
      files: ["/codex/one.png", "/codex/two.png"],
    });
  });

  it("make a picture larger and sharp through the window, as one step", async () => {
    const history = withPicture();
    const asked: unknown[] = [];
    const workspace: Workspace = {
      history,
      client: "codex",
      changed: () => {},
      geometry: async (request, document: Document) => {
        asked.push(request);
        return {
          label: `Make ${document.objects.photo?.name} sharper`,
          operations: [
            {
              type: "update-object",
              id: "photo",
              patch: { src: url(png(16, 8)) },
            },
          ],
        };
      },
    };
    assert.deepEqual(
      await run(workspace, "upscale_picture", { id: "Muster", factor: 4 }),
      { id: "photo", factor: 4, method: "local" },
    );
    assert.deepEqual(asked, [
      { kind: "upscale", ids: ["photo"], factor: 4, method: "local" },
    ]);
    assert.equal(history.steps.at(-1)?.label, "Make Muster sharper");
    assert.equal(history.steps.at(-1)?.author.kind, "agent");
  });

  it("keep a photo at 500 pixels per inch of its size from now on, as one step", async () => {
    const history = withPicture();
    const workspace: Workspace = {
      history,
      client: "codex",
      changed: () => {},
      ppi: {
        committed: () => {},
        settled: async () => true,
        busy: () => true,
        state: () => "making",
      },
    };
    // 4 pixels over 40 mm: 3 pixels per inch, made 500 in the background.
    assert.deepEqual(
      await run(workspace, "bring_picture_to_500_ppi", { id: "Muster" }),
      { id: "photo", ppi: 3, kept: true, state: "making" },
    );
    const photo = history.document.objects.photo;
    assert.ok(photo?.kind === "image");
    assert.equal(photo.unscaled, url(png(4, 2)));
    assert.equal(history.steps.at(-1)?.label, "Bring Muster to 500 PPI");
    // Again, it keeps them already: no step.
    const steps = history.steps.length;
    assert.deepEqual(
      await run({ ...workspace, ppi: undefined }, "bring_picture_to_500_ppi", {
        id: "photo",
      }),
      { id: "photo", ppi: 3, kept: true },
    );
    assert.equal(history.steps.length, steps);
    // Anything but a picture is refused.
    const shape = Object.values(history.document.objects).find(
      (object) => object.kind !== "image",
    );
    assert.ok(shape);
    assert.throws(
      () => run(workspace, "bring_picture_to_500_ppi", { id: shape.id }),
      /is no picture/,
    );
    // A picture that keeps 500 per inch needs no factor.
    await assert.rejects(
      async () => run(workspace, "upscale_picture", { id: "photo" }),
      /keeps 500 pixels per inch/,
    );
  });

  it("show the agent each picture of the SVG by its key, with its objects, pixels and size", () => {
    const history = withPicture();
    const layer = history.document.layers[0]?.id as string;
    const picture = history.document.objects.photo;
    assert.ok(picture?.kind === "image");
    history.commit({
      label: "Copy and an odd one",
      author: { kind: "user" },
      operations: [
        {
          type: "add-object",
          layer,
          index: 1,
          object: { ...picture, id: "copy" },
        },
        {
          type: "add-object",
          layer,
          index: 2,
          object: { ...picture, id: "odd", src: "data:image/png;base64,AAAA" },
        },
      ] as Operation[],
    });
    const workspace: Workspace = {
      history,
      client: "codex",
      changed: () => {},
    };
    const { svg, pictures } = run(workspace, "export_svg", {}) as {
      svg: string;
      pictures: {
        key: string;
        ids: string[];
        type: string;
        pixels?: number[];
        kb: number;
      }[];
    };
    assert.doesNotMatch(svg, /base64/);
    assert.equal(pictures.length, 2);
    const [same, odd] = pictures;
    assert.match(svg, new RegExp(`href="${same?.key}"`));
    assert.deepEqual(same?.ids.sort(), ["copy", "photo"]);
    assert.equal(same?.type, "png");
    assert.deepEqual(same?.pixels, [4, 2]);
    assert.equal(same?.kb, 0);
    assert.deepEqual(odd?.ids, ["odd"]);
    assert.equal("pixels" in (odd ?? {}), false);
    // A drawing without pictures lists none.
    const plain: Workspace = {
      history: new History(welcomeDocument()),
      client: "codex",
      changed: () => {},
    };
    assert.equal("pictures" in (run(plain, "export_svg", {}) as object), false);
    // An SVG longer than an agent takes comes as its length and the ways to less.
    const long = withPicture();
    long.commit({
      label: "A long path",
      author: { kind: "user" },
      operations: [
        {
          type: "add-object",
          layer: long.document.layers[0]?.id as string,
          index: 0,
          object: {
            id: "long",
            kind: "path",
            name: "Long",
            transform: [1, 0, 0, 1, 0, 0],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            d: `M0 0${" L1.25 1.25".repeat(SVG_ANSWER_CHARS / 10)}`,
          },
        },
      ] as Operation[],
    });
    const cut = run(
      { history: long, client: "codex", changed: () => {} },
      "export_svg",
      {},
    ) as { svg?: string; chars: number; tooLong: string; pictures: object[] };
    assert.equal(cut.svg, undefined);
    assert.ok(cut.chars > SVG_ANSWER_CHARS);
    assert.match(cut.tooLong, /export_svg with ids/);
    assert.equal(cut.pictures.length, 1);
  });

  it("wait for the pictures at 500 pixels per inch before they write the drawing out", async () => {
    const history = withPicture();
    const waited: (number | undefined)[] = [];
    const workspace: Workspace = {
      history,
      client: "codex",
      changed: () => {},
      ppi: {
        committed: () => {},
        settled: async (most) => {
          waited.push(most);
          return true;
        },
        busy: () => waited.length === 0,
        state: () => null,
      },
    };
    const { svg } = (await run(workspace, "export_svg", {})) as {
      svg: string;
    };
    assert.match(svg, /<image/);
    assert.deepEqual(waited, [120_000]);
    // Nothing waits now: the SVG comes at once, without a promise.
    const now = run(workspace, "export_svg", {}) as { svg: string };
    assert.match(now.svg, /<image/);
    assert.deepEqual(waited, [120_000]);
  });
});
