import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Cutter } from "../src/main/c1/cutter.ts";
import { cutterHandlers } from "../src/main/c1/ipc.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import type { LaserIpc } from "../src/main/x1/ipc.ts";
import {
  freedText,
  laserSheetHtml,
  laserSheetState,
} from "../src/renderer/laser-sheet.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import {
  coloursOf,
  freeSheet,
  freeZone,
  scanFreeZone,
} from "../src/shared/camera/free.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import { type Bed, inZone, zoneArea } from "../src/shared/document/bed.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";

type Colour = readonly [number, number, number];

/** The bare mat, the lines of its grid each inch, and a card. */
const MAT: Colour = [140, 140, 170];
const GRID: Colour = [200, 200, 215];
const CARD: Colour = [220, 215, 195];

/** A scan of a size in mm at 2 pixels per mm, each pixel as `paint` gives it at its middle in mm. */
function scan(
  width: number,
  height: number,
  paint: (x: number, y: number) => Colour,
): Rgba {
  const scale = 2;
  const [w, h] = [width * scale, height * scale];
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      data.set(
        [...paint((x + 0.5) / scale, (y + 0.5) / scale), 255],
        (y * w + x) * 4,
      );
    }
  }
  return { data, width: w, height: h };
}

const within = (
  x: number,
  y: number,
  [left, top, right, bottom]: readonly number[],
) =>
  x >= (left as number) &&
  x <= (right as number) &&
  y >= (top as number) &&
  y <= (bottom as number);

/**
 * A card from 20 to 180 mm across and from 20 to 140 mm down on the mat, used before:
 * a hole where a part was cut out, a word printed dark, a patch printed yellow, and
 * a speck of dust.
 */
function usedCard(): Rgba {
  const line = (t: number) =>
    t > 1 && Math.abs(t - Math.round(t / 25.4) * 25.4) < 0.3;
  return scan(200, 160, (x, y) => {
    const onCard =
      within(x, y, [20, 20, 180, 140]) && !within(x, y, [30, 30, 60, 60]);
    if (!onCard) {
      return line(x) || line(y) ? GRID : MAT;
    }
    if (within(x, y, [100, 40, 120, 50])) {
      return [30, 30, 30];
    }
    if (within(x, y, [130, 90, 170, 125])) {
      return [230, 200, 40];
    }
    if (within(x, y, [90, 110, 90.5, 110.5])) {
      return [60, 60, 60];
    }
    return CARD;
  });
}

describe("the free sheet on a scan", () => {
  it("averages the colours of the pixels at the scale of the material", () => {
    const image = scan(2, 1, (x) => (x < 1 ? [10, 20, 30] : [30, 40, 50]));
    // 4 × 2 pixels at 2 pixels per mm, 2 pixels per mm as the material is looked for.
    const colours = coloursOf(image, 2, 4, 2);
    assert.deepEqual([...colours.slice(0, 3)], [10, 20, 30]);
    assert.deepEqual([...colours.slice(9, 12)], [30, 40, 50]);
    const halved = coloursOf(image, 4, 2, 1);
    assert.deepEqual([...halved.slice(0, 3)], [10, 20, 30]);
  });

  it("leaves out the edges, the holes and what is printed, but not the dust", () => {
    const image = usedCard();
    const found = freeSheet(image, 2);
    assert.equal(found.paper.length, 1);
    assert.deepEqual(found.paper[0], CARD);
    const zone = freeZone(image, 2, 3);
    const inside = (x: number, y: number) => inZone(zone, [x, y]);
    // Free: the blank card, and where the dust lies.
    assert.ok(inside(80, 100));
    assert.ok(inside(90.25, 110.25));
    assert.ok(inside(25, 100));
    // Not free: the mat, the margin from the edge, the hole and its margin, and both
    // prints.
    assert.ok(!inside(10, 10));
    assert.ok(!inside(21, 100));
    assert.ok(!inside(45, 45));
    assert.ok(!inside(62, 45));
    assert.ok(!inside(110, 45));
    assert.ok(!inside(150, 110));
    assert.ok(!inside(150, 126.5));
    // Less than the card of 160 × 120 mm, more than half of it.
    const area = zoneArea(zone);
    assert.ok(area < 160 * 120 && area > 160 * 60, String(area));
    // Each point is rounded to a hundredth of a mm.
    for (const [x, y] of zone.flat()) {
      assert.equal(Math.round(x * 100) / 100, x);
      assert.equal(Math.round(y * 100) / 100, y);
    }
  });

  it("finds the free sheet where a sheet covers all of the mat, and none on the bare mat", () => {
    const covered = scan(120, 100, (x, y) =>
      within(x, y, [40, 40, 70, 60]) ? [40, 40, 40] : CARD,
    );
    const zone = freeZone(covered, 2, 2);
    assert.ok(inZone(zone, [20, 20]));
    assert.ok(!inZone(zone, [55, 50]));
    // A wider margin leaves less.
    assert.ok(zoneArea(freeZone(covered, 2, 10)) < zoneArea(zone));
    const line = (t: number) =>
      t > 1 && Math.abs(t - Math.round(t / 25.4) * 25.4) < 0.3;
    const bare = scan(120, 100, (x, y) => (line(x) || line(y) ? GRID : MAT));
    assert.deepEqual(freeZone(bare, 2, 3), []);
    assert.deepEqual(freeSheet(bare, 2).paper, []);
  });
});

/** A document with a scan under the drawing, whose pixels the codec gives as the card above. */
function scanned(photo: Partial<Bed["photo"]> = {}): Document {
  return {
    ...createDocument(),
    bed: {
      shown: true,
      kept: false,
      photo: {
        src: "data:image/png;base64,AAAA",
        x: 0,
        y: 0,
        width: 200,
        height: 160,
        taken: "2026-12-06T08:00:00.000Z",
        camera: "scan",
        thickness: 0,
        ...photo,
      },
      zone: [
        [
          [0, 0],
          [10, 0],
          [10, 10],
        ],
      ],
    },
  };
}

const CARD_SCAN = usedCard();

describe("the free sheet on the scan under the drawing", () => {
  it("is found where the scan lies, by its pixels, and only on a scan", () => {
    const pixels = () => CARD_SCAN;
    const zone = scanFreeZone(scanned().bed, pixels, 3) ?? [];
    assert.ok(inZone(zone, [80, 100]));
    // A scan moved by 5 mm moves its zone.
    const moved = scanFreeZone(scanned({ x: 5, y: 5 }).bed, pixels, 3) ?? [];
    assert.ok(inZone(moved, [85, 105]));
    assert.ok(!inZone(moved, [24, 100]));
    // A photo of the X1, no photo, no bed, or pixels that can't be read: none.
    assert.equal(scanFreeZone(scanned({ camera: "far" }).bed, pixels, 3), null);
    assert.equal(scanFreeZone({ shown: true, kept: false }, pixels, 3), null);
    assert.equal(scanFreeZone(undefined, pixels, 3), null);
    assert.equal(
      scanFreeZone(scanned().bed, () => null, 3),
      null,
    );
  });

  it("reads the pixels of a data URL by the codec, which the C1 has no part in", () => {
    const decoded: number[][] = [];
    const cutter = new Cutter({
      codec: {
        decode: (bytes: Uint8Array) => {
          decoded.push([...bytes]);
          return CARD_SCAN;
        },
        jpeg: () => new Uint8Array(),
      },
    } as never);
    assert.equal(cutter.picture("data:image/png;base64,AQID"), CARD_SCAN);
    assert.deepEqual(decoded, [[1, 2, 3]]);
    assert.equal(cutter.picture("no data"), null);
  });

  it("sets the zone from the window as one step, or says why not", async () => {
    const handlers = new Map<string, () => unknown>();
    const ipc: LaserIpc = {
      handle: (channel, run) => {
        handlers.set(channel, run as never);
      },
    };
    const history = new History(scanned());
    const changes: Document[] = [];
    let pixels: Rgba | null = CARD_SCAN;
    cutterHandlers(
      ipc,
      { picture: () => pixels } as never,
      history,
      (document) => changes.push(document),
    );
    const free = () => Promise.resolve(handlers.get("cutter-free")?.());
    const answer = (await free()) as {
      ok: boolean;
      value: { areas: number; area: number };
    };
    assert.equal(answer.ok, true);
    assert.equal(answer.value.areas, 1);
    assert.equal(
      answer.value.area,
      Math.round(zoneArea(history.document.bed?.zone ?? [])),
    );
    assert.ok(inZone(history.document.bed?.zone ?? [], [80, 100]));
    assert.equal(history.document.bed?.photo?.camera, "scan");
    assert.equal(history.steps.at(-1)?.label, "Find the free material");
    assert.equal(
      stepLabel("Find the free material", "de"),
      "Freie Fläche finden",
    );
    assert.equal(changes.length, 1);
    // A bare mat has nothing free: the zone stays as it was.
    const line = (t: number) =>
      t > 1 && Math.abs(t - Math.round(t / 25.4) * 25.4) < 0.3;
    pixels = scan(200, 160, (x, y) => (line(x) || line(y) ? GRID : MAT));
    assert.deepEqual(await free(), { ok: true, value: { areas: 0, area: 0 } });
    assert.equal(changes.length, 1);
    pixels = null;
    assert.deepEqual(await free(), {
      ok: false,
      problem: "no-scan",
      message: "The drawing has no scan of the C1 under it.",
    });
  });

  it("sets the zone from the chat, by the margin given", async () => {
    const tool = TOOLS.find((each) => each.name === "set_material_zone");
    assert.ok(tool);
    const space = (cutter: Workspace["cutter"]): Workspace => ({
      history: new History(scanned()),
      client: "Test agent",
      changed: () => {},
      cutter,
    });
    const run = async (workspace: Workspace, args: Record<string, unknown>) =>
      (await tool.run(workspace, args as never)) as {
        zone: { area: number } | null;
      };
    const paired = (image: Rgba | null) =>
      ({
        status: () => ({ paired: true }),
        lastScan: async () => {
          throw new Error("unused");
        },
        picture: () => image,
      }) as never;
    const workspace = space(paired(CARD_SCAN));
    const near = await run(workspace, { scan: true, margin: 1 });
    const far = await run(space(paired(CARD_SCAN)), { scan: true });
    assert.ok((near.zone?.area ?? 0) > (far.zone?.area ?? 0));
    assert.equal(
      workspace.history.steps.at(-1)?.label,
      "Find the free material",
    );
    const line = (t: number) =>
      t > 1 && Math.abs(t - Math.round(t / 25.4) * 25.4) < 0.3;
    await assert.rejects(
      run(
        space(
          paired(scan(200, 160, (x, y) => (line(x) || line(y) ? GRID : MAT))),
        ),
        { scan: true },
      ),
      /No free sheet/,
    );
    await assert.rejects(
      run(space(undefined), { scan: true }),
      /fetch_c1_scan/,
    );
    await assert.rejects(
      run(space(paired(null)), { scan: true }),
      /no scan of the C1 under it/,
    );
  });

  it("has a button in the sheet of the C1 once a scan lies under the drawing", () => {
    const c1 = {
      paired: true,
      ip: "192.0.2.30",
      name: "xTool C1",
      serial: null,
      busy: false,
    };
    const x1 = { ...c1, paired: false, ip: null, name: null };
    const state = laserSheetState({ x1, c1, o1: x1 }, null, "c1");
    const html = laserSheetHtml(state, scanned().bed, "de");
    assert.match(
      html,
      /data-laser="free" class="laser-action-button" title="Finden, was von einem benutzten Bogen noch frei ist">[\s\S]*?<span class="laser-action-label">Freie Fläche finden</,
    );
    assert.doesNotMatch(
      laserSheetHtml(state, scanned({ camera: "far" }).bed),
      /data-laser="free"/,
    );
    assert.doesNotMatch(laserSheetHtml(state, undefined), /data-laser="free"/);
    assert.equal(
      freedText({ areas: 2, area: 12_345 }, "de"),
      "123,5 cm² des Bogens sind frei, in 2 Flächen: „Auf der Arbeitsfläche verschachteln“ füllt sie.",
    );
    assert.match(freedText({ areas: 0, area: 0 }), /No free area is left/);
  });
});
