// Models of 3D of pictures and ISNet's cutouts, walked as the user does in the window
// and as the chat agent calls them: test/e2e.mjs runs these steps with its own helpers.

import { createHash } from "node:crypto";
import { createServer } from "node:http";

/**
 * Models of 3D of pictures in a crystal, as a user makes them: a photo of a subject on
 * white, selected, becomes a closed model of 3D by the button of the inspector, made
 * here by TripoSR in the window's worker, while the bar above the canvas says how far
 * its files downloaded, once, and each stage; the model takes the photo's place and is
 * selected. add_3d_model makes one of another photo for the chat and keeps the photo
 * where it says so. ISNet cuts the subject of a photo on a busy background out for
 * remove_background and the silhouette of vectorize_picture too. Tiny stand-ins of
 * TripoSR and ISNet of this test, from a server of its own, never the real ones, give a
 * ball and the dark of a picture.
 */
export async function image3dSteps(
  page,
  app,
  { expect, mcpClient, callTool, protoField },
) {
  const tiny = tinyModels(protoField);
  const server = createServer((request, response) => {
    const file = tiny[request.url?.slice(1) ?? ""];
    if (!file) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      "content-type": "application/octet-stream",
      "content-length": file.length,
    });
    response.end(file);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const sha = (name) => createHash("sha256").update(tiny[name]).digest("hex");
  const sums = ["triplane_q8.onnx", "triplane_q8.onnx.data", "decoder.onnx"]
    .map(sha)
    .join(",");
  // The main process reads them at each model, so that they count from now on.
  await app.evaluate(
    (_electron, set) => {
      Object.assign(process.env, set);
    },
    {
      PROMPTLINE_IMAGE3D_MODEL_URL: `http://127.0.0.1:${server.address().port}`,
      PROMPTLINE_IMAGE3D_MODEL_SHA256: sums,
      PROMPTLINE_CUTOUT_MODEL_URL: `http://127.0.0.1:${server.address().port}/isnet.onnx`,
      PROMPTLINE_CUTOUT_MODEL_SHA256: sha("isnet.onnx"),
      PROMPTLINE_LINES_MODEL_URL: `http://127.0.0.1:${server.address().port}/lines.onnx`,
      PROMPTLINE_LINES_MODEL_SHA256: sha("lines.onnx"),
      PROMPTLINE_SAM_MODEL_URL: `http://127.0.0.1:${server.address().port}`,
      PROMPTLINE_SAM_MODEL_SHA256: [
        sha("vision_encoder.onnx"),
        sha("prompt_encoder_mask_decoder.onnx"),
      ].join(","),
    },
  );
  const client = await mcpClient(page, "e2e-image3d");
  const before = await page.evaluate(() => window.app.document());
  try {
    if (!client) {
      return;
    }
    const call = (name, input) => callTool(client, name, input);
    await page.evaluate(async () => {
      const shown = await window.app.document();
      return window.app.edit(
        "Empty for the models",
        Object.keys(shown.objects).map((id) => ({ type: "remove-object", id })),
      );
    });
    await call("set_crystal", { block: "rectangle-50x80" });
    /** Puts a photo of a dark disc on white, or on light noise, into the crystal, as a user places one. */
    const photo = (id, name, y, busy = false) =>
      page.evaluate(
        async ({ id, name, y, busy }) => {
          const canvas = document.createElement("canvas");
          canvas.width = 96;
          canvas.height = 96;
          const context = canvas.getContext("2d");
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, 96, 96);
          if (busy) {
            const noise = context.getImageData(0, 0, 96, 96);
            for (let at = 0; at < 96 * 96; at += 1) {
              for (let channel = 0; channel < 3; channel += 1) {
                noise.data[at * 4 + channel] =
                  170 + ((at * 37 + channel * 91) % 86);
              }
            }
            context.putImageData(noise, 0, 0);
          }
          context.fillStyle = "#303030";
          context.beginPath();
          context.arc(48, 48, 30, 0, 2 * Math.PI);
          context.fill();
          const shown = await window.app.document();
          const layer =
            shown.layers.find((each) => each.visible && !each.locked) ??
            shown.layers[0];
          return window.app.edit(`A photo of ${name}`, [
            {
              type: "add-object",
              layer: layer.id,
              index: 0,
              object: {
                id,
                kind: "image",
                name,
                transform: [1, 0, 0, 1, 10, y],
                style: { fill: null, stroke: null, strokeWidth: 0 },
                process: null,
                width: 30,
                height: 30,
                src: canvas.toDataURL("image/png"),
              },
            },
          ]);
        },
        { id, name, y, busy },
      );
    expect(!(await photo("cat-photo", "Cat", 10)), "The photo was refused.");
    await page.evaluate(() => {
      globalThis.image3dLooks = [];
      window.app.onDepthProgress((look) => {
        const bar = document.querySelector("#depth-look");
        globalThis.image3dLooks.push({
          kind: look.kind,
          stage: look.stage ?? null,
          shown: bar?.hidden === false,
          title: bar?.querySelector(".title")?.textContent ?? "",
        });
      });
    });
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.webContents.send(
        "menu-command",
        "select-all",
      ),
    );
    await page.waitForFunction(
      () => document.querySelector("#canvas")?.dataset.selected === "cat-photo",
    );
    await page.click('[data-panel="inspector"]');
    const clicked = Date.now();
    await page.click('#panel-inspector [data-act="crystal-model3d"]');
    await page.waitForFunction(
      () => {
        const last = globalThis.image3dLooks.at(-1);
        return (
          last?.kind === "model3d-failed" ||
          (last?.kind === "model3d-done" &&
            document.querySelector("#canvas")?.dataset.selected !== "cat-photo")
        );
      },
      null,
      { timeout: 120_000 },
    );
    const byButton = Date.now() - clicked;
    const looks = await page.evaluate(() => globalThis.image3dLooks);
    const kinds = looks.map((look) => look.stage ?? look.kind);
    // The photo on white is cut out by ISNet, downloaded first as TripoSR is.
    expect(
      looks.at(-1).kind === "model3d-done" &&
        kinds.includes("model3d-download") &&
        looks.some(
          (look) =>
            look.kind === "model3d-download" && look.title.includes("ISNet"),
        ) &&
        ["starting", "cutting", "loading", "seeing", "shaping"].every((stage) =>
          kinds.includes(stage),
        ) &&
        looks.every((look) => look.shown && look.title !== ""),
      `The bar showed ${JSON.stringify(looks).slice(0, 600)}.`,
    );
    const made = await page.evaluate(async () => {
      const shown = await window.app.document();
      const id = document.querySelector("#canvas")?.dataset.selected;
      const model = shown.objects[id];
      return {
        file: model?.model?.file,
        form: model?.crystal?.form,
        photo: shown.objects["cat-photo"] !== undefined,
      };
    });
    expect(
      made.file === "Cat.glb" && made.form === "solid" && !made.photo,
      `The button made ${JSON.stringify(made)}.`,
    );
    // The chat makes one of another photo, which stays, its files there already.
    expect(!(await photo("owl-photo", "Owl", 45)), "The photo was refused.");
    await page.evaluate(() => {
      globalThis.image3dLooks = [];
    });
    const asked = Date.now();
    const answer = await call("add_3d_model", { picture: "Owl", keep: true });
    const byChat = Date.now() - asked;
    const shown = await page.evaluate(() => window.app.document());
    const owl = shown.objects[answer.id];
    expect(
      answer.made === "here by TripoSR" &&
        answer.triangles > 100 &&
        answer.replaced === undefined &&
        answer.size.width <= 30.01 &&
        answer.size.width > 20 &&
        owl?.model?.file === "Owl.glb" &&
        shown.objects["owl-photo"] !== undefined,
      `add_3d_model answered ${JSON.stringify(answer).slice(0, 400)}.`,
    );
    const again = await page.evaluate(() =>
      globalThis.image3dLooks.map((look) => look.kind),
    );
    expect(
      !again.includes("model3d-download"),
      `TripoSR or ISNet downloaded again: ${again.join(", ")}.`,
    );
    const rendered = await call("render_crystal", { views: ["angle"] });
    expect(
      rendered.points > 0 &&
        rendered.objects?.some(
          (each) => each.id === answer.id && each.points > 0,
        ),
      `render_crystal answered ${JSON.stringify(rendered).slice(0, 300)}.`,
    );
    // The model of TripoSR joined with a base of shapes into one body, in its place.
    const joining = Date.now();
    const joined = await call("add_3d_model", {
      solid: {
        shape: "union",
        smooth: 1,
        of: [
          { shape: "model", model: answer.id },
          {
            shape: "cylinder",
            r: 10,
            h: 3,
            round: 0.5,
            at: [0, -answer.size.height / 2, 0],
          },
        ],
      },
    });
    const byJoin = Date.now() - joining;
    const after = await page.evaluate(() => window.app.document());
    expect(
      joined.joined?.[0] === answer.name &&
        joined.removed?.[0] === answer.id &&
        after.objects[answer.id] === undefined &&
        after.objects[joined.id]?.model?.meshes?.length === 1 &&
        joined.size.height > answer.size.height,
      `add_3d_model joined ${JSON.stringify(joined).slice(0, 300)}.`,
    );
    const both = await call("render_crystal", { views: ["angle"] });
    expect(
      both.objects?.some((each) => each.id === joined.id && each.points > 0),
      `render_crystal of the joined model answered ${JSON.stringify(both).slice(0, 300)}.`,
    );
    // A photo loses its background to ISNet here with method subject, as the bar
    // shows (method auto would clear its light noise by its colour already), and
    // another becomes the silhouette that vectorize_picture traces, without the
    // picture model.
    expect(
      !(await photo("dog-photo", "Dog", 10, true)),
      "The photo was refused.",
    );
    expect(
      !(await photo("fox-photo", "Fox", 45, true)),
      "The photo was refused.",
    );
    // The page shows ISNet at work in its bar itself, so the titles of the bar are
    // read as they change.
    await page.evaluate(() => {
      globalThis.cutTitles = [];
      globalThis.cutWatch = new MutationObserver(() => {
        const title =
          document.querySelector("#depth-look .title")?.textContent ?? "";
        if (title !== globalThis.cutTitles.at(-1)) {
          globalThis.cutTitles.push(title);
        }
      });
      globalThis.cutWatch.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
      });
    });
    const cutting = Date.now();
    const cleared = await call("remove_background", {
      id: "Dog",
      method: "subject",
    });
    const byCut = Date.now() - cutting;
    /** The alpha of a picture of the drawing in its corner and its middle. */
    const alphaOf = (id) =>
      page.evaluate(async (id) => {
        const shown = await window.app.document();
        const image = new Image();
        image.src = shown.objects[id].src;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0);
        const at = (x, y) => [...context.getImageData(x, y, 1, 1).data];
        return {
          corner: at(2, 2),
          middle: at(image.width / 2, image.height / 2),
        };
      }, id);
    const dog = await alphaOf("dog-photo");
    const cutTitles = await page.evaluate(() => {
      globalThis.cutWatch.disconnect();
      return globalThis.cutTitles;
    });
    const DONE = ["Subject cut out by ISNet", "Motiv von ISNet freigestellt"];
    expect(
      cleared.id === "dog-photo" &&
        dog.corner[3] < 20 &&
        dog.middle[3] > 200 &&
        cutTitles.some(
          (title) => /ISNet/.test(title) && !DONE.includes(title),
        ) &&
        DONE.includes(cutTitles.at(-1)),
      `remove_background answered ${JSON.stringify(cleared)}, the photo ${JSON.stringify(dog)}, the bar ${cutTitles.join(" | ")}.`,
    );
    const traced = await call("vectorize_picture", {
      id: "Fox",
      prepare: "silhouette",
      keepPicture: true,
    });
    const fox = await alphaOf("fox-photo");
    const tracedShown = await page.evaluate(() => window.app.document());
    expect(
      traced.preparedBy === "ISNet" &&
        tracedShown.objects[traced.id]?.kind === "path" &&
        fox.corner.slice(0, 3).every((value) => value > 240) &&
        fox.middle.slice(0, 3).every((value) => value < 20),
      `vectorize_picture answered ${JSON.stringify(traced)}, the silhouette ${JSON.stringify(fox)}.`,
    );
    // A photo drawn as lines here, by the stand-in of the model of line drawings,
    // downloaded first, and another prepared so for vectorize_picture.
    expect(
      !(await photo("heron-photo", "Heron", 10, true)),
      "The photo was refused.",
    );
    expect(
      !(await photo("hare-photo", "Hare", 45, true)),
      "The photo was refused.",
    );
    const drawing = Date.now();
    const lined = await call("draw_as_lines", { id: "Heron" });
    const byLines = Date.now() - drawing;
    const heron = await alphaOf("heron-photo");
    const linedShown = await page.evaluate(() => window.app.document());
    const lineTitle = await page.evaluate(
      () => document.querySelector("#depth-look .title")?.textContent ?? "",
    );
    expect(
      lined.id === "heron-photo" &&
        heron.corner[3] === 255 &&
        heron.middle[3] === 255 &&
        heron.middle.slice(0, 3).every((value) => value < 80) &&
        heron.corner.slice(0, 3).every((value) => value > 150) &&
        [
          "Picture drawn as lines",
          "Bild als Strichzeichnung gezeichnet",
        ].includes(lineTitle) &&
        linedShown.objects["heron-photo"]?.src.startsWith("data:image/png"),
      `draw_as_lines answered ${JSON.stringify(lined)}, the picture ${JSON.stringify(heron)}, the bar ${lineTitle}.`,
    );
    const sketched = await call("vectorize_picture", {
      id: "Hare",
      prepare: "line-art",
      keepPicture: true,
    });
    const sketchedShown = await page.evaluate(() => window.app.document());
    expect(
      sketched.preparedBy === "model of line drawings" &&
        sketchedShown.objects[sketched.id]?.kind === "path",
      `vectorize_picture with line-art answered ${JSON.stringify(sketched)}.`,
    );
    // One object of a photo cut out here by the stand-in of SAM at a point in mm, SAM
    // downloaded first; and what SAM cut out keeps its clear background, as no model
    // cuts out again what another cut out.
    expect(
      !(await photo("cup-photo", "Cup", 10, true)),
      "The photo was refused.",
    );
    const segmenting = Date.now();
    const segmented = await call("cut_out_object", { id: "Cup", x: 25, y: 25 });
    const bySam = Date.now() - segmenting;
    const cup = await alphaOf("cup-photo");
    const barTitle = () =>
      page.evaluate(
        () => document.querySelector("#depth-look .title")?.textContent ?? "",
      );
    const samTitle = await barTitle();
    expect(
      segmented.id === "cup-photo" &&
        cup.corner[3] < 20 &&
        cup.middle[3] > 200 &&
        ["Object cut out by SAM", "Objekt von SAM freigestellt"].includes(
          samTitle,
        ),
      `cut_out_object answered ${JSON.stringify(segmented)}, the photo ${JSON.stringify(cup)}, the bar ${samTitle}.`,
    );
    const cutSrc = (await page.evaluate(() => window.app.document())).objects[
      "cup-photo"
    ].src;
    const kept = await call("remove_background", { id: "Cup" });
    const keptSrc = (await page.evaluate(() => window.app.document())).objects[
      "cup-photo"
    ].src;
    const keptTitle = await barTitle();
    expect(
      kept.id === "cup-photo" && keptSrc === cutSrc && keptTitle === samTitle,
      `remove_background after SAM answered ${JSON.stringify(kept)}, the picture ${keptSrc === cutSrc ? "kept" : "changed"}, the bar ${keptTitle}.`,
    );
    console.log(
      `SAM cut one object out of a photo in ${bySam} ms, downloaded first, and remove_background kept what it cut out.`,
    );
    console.log(
      `A photo became a model of 3D by the button in ${byButton} ms, ISNet and TripoSR downloaded first, and by add_3d_model in ${byChat} ms, ${answer.triangles} triangles; joined with a base in ${byJoin} ms; ISNet cut a subject out in ${byCut} ms; a photo drawn as lines in ${byLines} ms, its model downloaded first.`,
    );
  } finally {
    await page.evaluate(async (artboard) => {
      const shown = await window.app.document();
      return window.app.edit("Back from the models", [
        ...Object.keys(shown.objects).map((id) => ({
          type: "remove-object",
          id,
        })),
        { type: "set-artboard", artboard },
      ]);
    }, before.artboard);
    await client?.close();
    await app.evaluate(() => {
      delete process.env.PROMPTLINE_IMAGE3D_MODEL_URL;
      delete process.env.PROMPTLINE_IMAGE3D_MODEL_SHA256;
      delete process.env.PROMPTLINE_CUTOUT_MODEL_URL;
      delete process.env.PROMPTLINE_CUTOUT_MODEL_SHA256;
      delete process.env.PROMPTLINE_LINES_MODEL_URL;
      delete process.env.PROMPTLINE_LINES_MODEL_SHA256;
      delete process.env.PROMPTLINE_SAM_MODEL_URL;
      delete process.env.PROMPTLINE_SAM_MODEL_SHA256;
    });
    server.close();
  }
}

/**
 * Stand-ins of TripoSR, ISNet, the model of line drawings and SAM in ONNX, of a few kilobytes, so that no test
 * downloads them. TripoSR's planes hold where each of their cells lies, as x and y in
 * the first two channels of each, whatever the picture, and its decoder gives a
 * density that is TripoSR's threshold on a ball of half its radius round the middle,
 * so that the model is a ball; its weights are a few bytes that no node reads. ISNet's
 * stand-in finds the subject where a pixel is dark, as the sigmoid of twenty times
 * the mean of its channels, less than naught. Written here, as the checks keep binary
 * files out of the repository.
 */
function tinyModels(protoField) {
  const message = (...fields) => Buffer.concat(fields);
  const valueInfo = (name, dims, type = 1) =>
    message(
      protoField(1, name),
      protoField(
        2,
        protoField(
          1,
          message(
            protoField(1, type),
            protoField(
              2,
              message(
                ...dims.map((dim) =>
                  protoField(
                    1,
                    typeof dim === "number"
                      ? protoField(1, dim)
                      : protoField(2, dim),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  /** A tensor of floats or of 64-bit integers, with its dimensions. */
  const tensor = (name, dims, values, integers = false) => {
    const raw = Buffer.alloc(values.length * (integers ? 8 : 4));
    values.forEach((value, at) => {
      if (integers) {
        raw.writeBigInt64LE(BigInt(value), at * 8);
      } else {
        raw.writeFloatLE(value, at * 4);
      }
    });
    return message(
      ...dims.map((dim) => protoField(1, dim)),
      protoField(2, integers ? 7 : 1),
      protoField(8, name),
      protoField(9, raw),
    );
  };
  const node = (type, inputs, output, attributes = []) =>
    message(
      ...inputs.map((input) => protoField(1, input)),
      protoField(2, output),
      protoField(3, output),
      protoField(4, type),
      ...attributes.map(([name, value]) =>
        protoField(
          5,
          Array.isArray(value)
            ? message(
                protoField(1, name),
                ...value.map((each) => protoField(8, each)),
                protoField(20, 7),
              )
            : message(
                protoField(1, name),
                protoField(3, value),
                protoField(20, 2),
              ),
        ),
      ),
    );
  const model = (graph) =>
    message(
      protoField(1, 8),
      protoField(2, "promptline-e2e"),
      protoField(7, graph),
      protoField(8, message(protoField(1, ""), protoField(2, 13))),
    );
  // Where the 64 cells of a side lie, from -0.87 to 0.87, at their middles.
  const ramp = Array.from(
    { length: 64 },
    (_, cell) => ((2 * cell + 1) / 64 - 1) * 0.87,
  );
  const planes = message(
    protoField(1, node("Reshape", ["ramp", "row"], "across")),
    protoField(1, node("Expand", ["across", "square"], "u")),
    protoField(1, node("Reshape", ["ramp", "column"], "down")),
    protoField(1, node("Expand", ["down", "square"], "v")),
    protoField(1, node("Reshape", ["u", "flat"], "u3")),
    protoField(1, node("Reshape", ["v", "flat"], "v3")),
    protoField(1, node("Expand", ["zero", "rest"], "others")),
    protoField(
      1,
      node("Concat", ["u3", "v3", "others"], "plane", [["axis", 0]]),
    ),
    protoField(1, node("Reshape", ["plane", "one"], "plane5")),
    protoField(1, node("Expand", ["plane5", "three"], "triplane")),
    protoField(2, "triplane"),
    protoField(5, tensor("ramp", [64], ramp)),
    protoField(5, tensor("row", [2], [1, 64], true)),
    protoField(5, tensor("column", [2], [64, 1], true)),
    protoField(5, tensor("square", [2], [64, 64], true)),
    protoField(5, tensor("flat", [3], [1, 64, 64], true)),
    protoField(5, tensor("zero", [1, 1, 1], [0])),
    protoField(5, tensor("rest", [3], [38, 64, 64], true)),
    protoField(5, tensor("one", [5], [1, 1, 40, 64, 64], true)),
    protoField(5, tensor("three", [5], [1, 3, 40, 64, 64], true)),
    protoField(11, valueInfo("image", [1, 3, 512, 512])),
    protoField(12, valueInfo("triplane", [1, 3, 40, 64, 64])),
  );
  // 25 + 100 × (0.25 − x² − y² − z²), with x and y of the first plane, z of the second.
  const decoder = message(
    protoField(
      1,
      node("Gather", ["features", "places"], "place", [["axis", 1]]),
    ),
    protoField(1, node("Mul", ["place", "place"], "squares")),
    protoField(
      1,
      node("ReduceSum", ["squares", "sum"], "far", [["keepdims", 1]]),
    ),
    protoField(1, node("Mul", ["far", "steep"], "falling")),
    protoField(1, node("Add", ["falling", "base"], "density")),
    protoField(2, "decoder"),
    protoField(5, tensor("places", [3], [0, 1, 41], true)),
    protoField(5, tensor("sum", [1], [1], true)),
    protoField(5, tensor("steep", [1], [-100])),
    protoField(5, tensor("base", [1], [50])),
    protoField(11, valueInfo("features", ["points", 120])),
    protoField(12, valueInfo("density", ["points", 1])),
  );
  const isnet = message(
    protoField(1, node("Conv", ["input_image", "darkness"], "logits")),
    protoField(1, node("Sigmoid", ["logits"], "output_image")),
    protoField(2, "isnet"),
    protoField(
      5,
      tensor("darkness", [1, 3, 1, 1], [-20 / 3, -20 / 3, -20 / 3]),
    ),
    protoField(11, valueInfo("input_image", [1, 3, 1024, 1024])),
    protoField(12, valueInfo("output_image", [1, 1, 1024, 1024])),
  );
  // The stand-in of the model of line drawings: the grey of each pixel, so that the
  // paper stays white and what is dark becomes a line.
  const lines = message(
    protoField(1, node("Conv", ["image", "grey"], "lines")),
    protoField(2, "lines"),
    protoField(5, tensor("grey", [1, 3, 1, 1], [1 / 3, 1 / 3, 1 / 3])),
    protoField(11, valueInfo("image", [1, 3, "height", "width"])),
    protoField(12, valueInfo("lines", [1, 1, "height", "width"])),
  );
  // The stand-in of SAM: its encoder sees how dark each 4 × 4 pixels of the picture
  // are, in SAM's colours from the mean of ImageNet, and its decoder gives that as each
  // of its three masks, whatever the point, of which it adds only naught.
  const samEncoder = message(
    protoField(
      1,
      node("Conv", ["pixel_values", "dark", "middle"], "image_embeddings", [
        ["kernel_shape", [4, 4]],
        ["strides", [4, 4]],
      ]),
    ),
    protoField(
      1,
      node(
        "Mul",
        ["image_embeddings", "nought"],
        "image_positional_embeddings",
      ),
    ),
    protoField(2, "sam-encoder"),
    protoField(5, tensor("dark", [1, 3, 4, 4], Array(48).fill(-1 / 12))),
    protoField(5, tensor("middle", [1], [1])),
    protoField(5, tensor("nought", [], [0])),
    protoField(11, valueInfo("pixel_values", [1, 3, 1024, 1024])),
    protoField(12, valueInfo("image_embeddings", [1, 1, 256, 256])),
    protoField(12, valueInfo("image_positional_embeddings", [1, 1, 256, 256])),
  );
  const samDecoder = message(
    protoField(
      1,
      node("Add", ["image_embeddings", "image_positional_embeddings"], "seen"),
    ),
    protoField(
      1,
      node("ReduceSum", ["input_points"], "pointed", [["keepdims", 0]]),
    ),
    protoField(1, node("Cast", ["input_labels"], "labelled", [["to", 1]])),
    protoField(1, node("ReduceSum", ["labelled"], "label", [["keepdims", 0]])),
    protoField(1, node("Add", ["pointed", "label"], "asked")),
    protoField(1, node("Mul", ["asked", "nought"], "none")),
    protoField(1, node("Add", ["seen", "none"], "mask")),
    protoField(
      1,
      node("Concat", ["mask", "mask", "mask"], "masks", [["axis", 1]]),
    ),
    protoField(1, node("Reshape", ["masks", "five"], "pred_masks")),
    protoField(1, node("Identity", ["scores"], "iou_scores")),
    protoField(2, "sam-decoder"),
    protoField(5, tensor("nought", [], [0])),
    protoField(5, tensor("five", [5], [1, 1, 3, 256, 256], true)),
    protoField(5, tensor("scores", [1, 1, 3], [0.9, 0.8, 0.7])),
    protoField(11, valueInfo("image_embeddings", [1, 1, 256, 256])),
    protoField(11, valueInfo("image_positional_embeddings", [1, 1, 256, 256])),
    protoField(11, valueInfo("input_points", [1, 1, 1, 2])),
    protoField(11, valueInfo("input_labels", [1, 1, 1], 7)),
    protoField(12, valueInfo("iou_scores", [1, 1, 3])),
    protoField(12, valueInfo("pred_masks", [1, 1, 3, 256, 256])),
  );
  return {
    "vision_encoder.onnx": model(samEncoder),
    "prompt_encoder_mask_decoder.onnx": model(samDecoder),
    "triplane_q8.onnx": model(planes),
    "triplane_q8.onnx.data": Buffer.from("weights that no node reads"),
    "decoder.onnx": model(decoder),
    "isnet.onnx": model(isnet),
    "lines.onnx": model(lines),
  };
}
