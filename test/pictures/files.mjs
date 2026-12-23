// The files that the user of the pictures sends to the chat of Promptline, made here by
// numbers, so that they are the same each time and belong to nobody.

import { strToU8, zipSync } from "fflate";
import { block, board, modelOf, put, turned } from "../flat-models.ts";

/** A colour between two, #rrggbb each, as three numbers from 0 to 1. */
const between = (from, to, t) =>
  [1, 3, 5].map((at) => {
    const [a, b] = [from, to].map(
      (each) => Number.parseInt(each.slice(at, at + 2), 16) / 255,
    );
    return a + (b - a) * t;
  });

/**
 * A lampshade of paper: rings of ten corners, each turned by half a corner against the
 * one below, so that its wall is made of triangles, open at its top and at its foot,
 * from plum below to sand above.
 */
function lampshade() {
  const sides = 10;
  const rings = [
    [40, 0],
    [57, 26],
    [66, 56],
    [64, 86],
    [52, 114],
    [38, 138],
  ];
  const vertices = rings.flatMap(([radius, height], ring) =>
    Array.from({ length: sides }, (_, i) => {
      const a = ((i + (ring % 2) / 2) / sides) * 2 * Math.PI;
      return [radius * Math.cos(a), radius * Math.sin(a), height];
    }),
  );
  const at = (ring, i) => ring * sides + ((i + sides) % sides);
  const bands = rings.slice(1).flatMap((_, ring) =>
    [0, 1].map((down) => ({
      name: `band-${ring}-${down}`,
      color: between(
        "#5b2a55",
        "#f2b872",
        (ring * 2 + down) / (rings.length * 2 - 3),
      ),
      faces: Array.from({ length: sides }, (_, i) => {
        const above = at(ring + 1, i + (ring % 2));
        return down
          ? [at(ring, i), above, at(ring + 1, i + (ring % 2) - 1)]
          : [at(ring, i), at(ring, i + 1), above];
      }),
    })),
  );
  return { vertices, bands };
}

/** The lampshade as the files of a CAD program: an OBJ, and the MTL with its colours. */
export function lampshadeFiles() {
  const { vertices, bands } = lampshade();
  const obj = [
    "mtllib lampshade.mtl",
    ...vertices.map((v) => `v ${v.map((each) => each.toFixed(4)).join(" ")}`),
    ...bands.flatMap(({ name, faces }) => [
      `usemtl ${name}`,
      ...faces.map((face) => `f ${face.map((each) => each + 1).join(" ")}`),
    ]),
  ];
  const mtl = bands.map(
    ({ name, color }) =>
      `newmtl ${name}\nKd ${color.map((each) => each.toFixed(4)).join(" ")}`,
  );
  return {
    "lampshade.obj": `${obj.join("\n")}\n`,
    "lampshade.mtl": `${mtl.join("\n\n")}\n`,
  };
}

/** The boards of a birdhouse of 3 mm, 120 mm wide, as someone draws them in 3D: each through the edges of the others. */
function birdhouse() {
  const [width, depth, wall, sheet] = [120, 120, 124, 3];
  const ridge = wall + width / 2;
  const gable = [
    [0, 0],
    [width, 0],
    [width, wall],
    [width / 2, ridge],
    [0, wall],
  ];
  // The slope of the roof, and how far it hangs over the walls.
  const slope = (width / 2) * Math.SQRT2 + 16;
  const roof = [slope, depth + 28, sheet];
  return [
    put(
      board("Front", gable, sheet, [
        [width / 2, 112, 17],
        [width / 2, 82, 3],
      ]),
      [90, 0, 0],
      [0, sheet, 0],
    ),
    put(board("Back", gable, sheet), [90, 0, 0], [0, depth, 0]),
    block("Left side", [sheet, depth, wall]),
    block("Right side", [sheet, depth, wall], [width - sheet, 0, 0]),
    block("Floor", [width, depth, sheet]),
    put(
      block("Roof left", [slope + sheet, roof[1], sheet]),
      [0, -45, 0],
      [width / 2 - slope / Math.SQRT2, -14, ridge - slope / Math.SQRT2],
    ),
    put(block("Roof right", roof), [0, 45, 0], [width / 2, -14, ridge]),
    put(
      turned(
        "Perch",
        [
          [0, 0],
          [3, 0],
          [3, 45],
          [0, 45],
        ],
        32,
      ),
      [90, 0, 0],
      [width / 2, sheet, 82],
    ),
  ];
}

/** The birdhouse as an app of 3D exports it: a 3MF, each of its boards an object with its name. */
export function birdhouseFile() {
  const objects = birdhouse().map((solid, at) => {
    const { positions, triangles } = modelOf([solid]);
    const rows = (values, row) =>
      Array.from({ length: values.length / 3 }, (_, i) =>
        row(...[0, 1, 2].map((axis) => values[i * 3 + axis])),
      ).join("");
    return `<object id="${at + 1}" name="${solid.name}" type="model"><mesh><vertices>${rows(
      positions,
      (x, y, z) =>
        `<vertex x="${x.toFixed(4)}" y="${y.toFixed(4)}" z="${z.toFixed(4)}"/>`,
    )}</vertices><triangles>${rows(
      triangles,
      (a, b, c) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`,
    )}</triangles></mesh></object>`;
  });
  const model = `<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources>${objects.join("")}</resources><build>${objects.map((_, at) => `<item objectid="${at + 1}"/>`).join("")}</build></model>`;
  return { "birdhouse.3mf": zipSync({ "3D/3dmodel.model": strToU8(model) }) };
}

/**
 * A photo of mountains in the fog, drawn by the page: a sky with the sun behind haze,
 * ridges that darken towards the front, and firs on the nearest, in greys all the way.
 */
export async function mountains(page) {
  const url = await page.evaluate(() => {
    const [width, height] = [1000, 1000];
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    // Random numbers from a seed, the same each time.
    let state = 20_26;
    const random = () => {
      state = (state * 48_271) % 2_147_483_647;
      return state / 2_147_483_647;
    };
    const shade = (grey) => `rgb(${grey} ${grey} ${grey})`;
    const sky = context.createLinearGradient(0, 0, 0, height * 0.7);
    sky.addColorStop(0, shade(118));
    sky.addColorStop(1, shade(238));
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);
    const sun = context.createRadialGradient(640, 270, 20, 640, 270, 430);
    sun.addColorStop(0, "rgb(255 255 255 / 100%)");
    sun.addColorStop(0.12, "rgb(255 255 255 / 75%)");
    sun.addColorStop(1, "rgb(255 255 255 / 0%)");
    context.fillStyle = sun;
    context.fillRect(0, 0, width, height);
    // The line of a ridge: a rough curve, halved again and again, each half less rough.
    const ridge = (left, right, rough) => {
      let line = [left, right];
      let reach = rough;
      while (line.length < 1025) {
        line = line.flatMap((y, i) =>
          i + 1 < line.length
            ? [y, (y + line[i + 1]) / 2 + (random() - 0.5) * reach]
            : [y],
        );
        reach *= 0.54;
      }
      return line;
    };
    const layers = [
      [470, 420, 560, 186],
      [520, 500, 420, 158],
      [590, 610, 360, 128],
      [690, 640, 280, 96],
      [760, 780, 200, 62],
      [880, 850, 120, 18],
    ];
    for (const [index, [left, right, rough, grey]] of layers.entries()) {
      const line = ridge(left, right, rough);
      const top = Math.min(...line);
      context.beginPath();
      context.moveTo(0, height);
      line.forEach((y, i) => {
        context.lineTo((i / (line.length - 1)) * width, y);
      });
      context.lineTo(width, height);
      context.closePath();
      // Fog lies at the foot of each ridge.
      const fill = context.createLinearGradient(0, top, 0, top + 330);
      fill.addColorStop(0, shade(grey));
      fill.addColorStop(1, shade(grey + 70 - index * 14));
      context.fillStyle = fill;
      context.fill();
      if (index < layers.length - 1) {
        continue;
      }
      context.fillStyle = shade(18);
      for (let x = -10; x < width + 10; x += 9 + random() * 16) {
        const at = Math.min(1024, Math.max(0, Math.round((x / width) * 1024)));
        const foot = line[at] + 14 + random() * 26;
        const tall = 46 + random() * 74;
        context.beginPath();
        context.moveTo(x, foot - tall);
        for (let tier = 1; tier <= 7; tier += 1) {
          const y = foot - tall + (tier / 7) * tall;
          const half = (tier / 7) * tall * 0.2 * (0.8 + random() * 0.4);
          context.lineTo(x + half, y);
          context.lineTo(x + half * 0.45, y - tall * 0.02);
        }
        for (let tier = 7; tier >= 1; tier -= 1) {
          const y = foot - tall + (tier / 7) * tall;
          const half = (tier / 7) * tall * 0.2 * (0.8 + random() * 0.4);
          context.lineTo(x - half * 0.45, y - tall * 0.02);
          context.lineTo(x - half, y);
        }
        context.closePath();
        context.fill();
      }
    }
    return canvas.toDataURL("image/png");
  });
  return Buffer.from(url.split(",")[1], "base64");
}

/**
 * A scan of the small board of the O1, 330 × 122 mm and 5 mm more on each side, drawn by
 * the page: eighteen key fobs of maple, 29 × 48 mm, laid down by hand in two rows; for
 * the next round, as many more of them as are given, which lie more askew.
 */
export async function boardScan(page, next = 0) {
  const url = await page.evaluate((next) => {
    const scale = 6;
    const canvas = document.createElement("canvas");
    canvas.width = 340 * scale;
    canvas.height = 132 * scale;
    const context = canvas.getContext("2d");
    let state = 711 + next;
    const random = () => {
      state = (state * 48_271) % 2_147_483_647;
      return state / 2_147_483_647;
    };
    context.fillStyle = "#141414";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.scale(scale, scale);
    context.translate(5, 5);
    context.fillStyle = "#545454";
    context.fillRect(0, 0, 330, 122);
    for (let row = 0; row < 2; row += 1) {
      for (let column = 0; column < (next || 9); column += 1) {
        context.save();
        context.translate(
          25 + column * (next ? 280 / (next - 1) : 35) + (random() - 0.5) * 1.6,
          33 + row * 56 + (random() - 0.5) * 2,
        );
        context.rotate((random() - 0.5) * (next ? 0.7 : 0.12));
        const fob = new Path2D();
        fob.roundRect(-14.5, -24, 29, 48, 6);
        fob.arc(0, -17.5, 2.4, 0, 2 * Math.PI);
        context.shadowColor = "rgb(0 0 0 / 45%)";
        context.shadowBlur = 8;
        context.shadowOffsetY = 4;
        context.fillStyle = "#e9d2a8";
        context.fill(fob, "evenodd");
        context.shadowColor = "transparent";
        context.clip(fob, "evenodd");
        // The grain, along the fob.
        for (let x = -16; x < 16; x += 0.9 + random() * 1.4) {
          context.strokeStyle = `rgb(168 126 72 / ${8 + random() * 18}%)`;
          context.lineWidth = 0.15 + random() * 0.35;
          const [bend, more] = [(random() - 0.5) * 3, (random() - 0.5) * 3];
          context.beginPath();
          context.moveTo(x, -25);
          context.bezierCurveTo(x + bend, -8, x + more, 8, x, 25);
          context.stroke();
        }
        context.restore();
      }
    }
    return canvas.toDataURL("image/jpeg", 0.95);
  }, next);
  return Buffer.from(url.split(",")[1], "base64");
}

/**
 * The bed of the X1 as the camera in its lid sees it, 1280 × 720 for 640 × 360 mm,
 * drawn by the page: the honeycomb, and on it a rest of plywood that four discs were
 * cut out of before, held down by two magnets.
 */
export async function bedPicture(page) {
  const url = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    const context = canvas.getContext("2d");
    let state = 9_081;
    const random = () => {
      state = (state * 48_271) % 2_147_483_647;
      return state / 2_147_483_647;
    };
    context.scale(2, 2);
    const honeycomb = () => {
      context.fillStyle = "#17191c";
      context.fillRect(0, 0, 640, 360);
      context.strokeStyle = "#5d6166";
      context.lineWidth = 0.7;
      const r = 4;
      for (let row = 0; row * r * 1.5 < 370; row += 1) {
        for (let column = 0; column * r * 1.732 < 650; column += 1) {
          const x = (column + (row % 2) / 2) * r * 1.732;
          const y = row * r * 1.5;
          context.beginPath();
          // Three sides of each cell, the others those of its neighbours.
          for (let i = 0; i < 4; i += 1) {
            const a = ((i + 0.5) / 3) * Math.PI;
            context.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
          }
          context.stroke();
        }
      }
    };
    honeycomb();
    context.save();
    context.translate(318, 182);
    context.rotate(-0.035);
    const sheet = new Path2D();
    sheet.rect(-255, -142, 510, 284);
    for (let i = 0; i < 4; i += 1) {
      sheet.moveTo(-187 + i * 72 + 31, -100);
      sheet.arc(-187 + i * 72, -100, 31, 0, 2 * Math.PI, true);
    }
    context.shadowColor = "rgb(0 0 0 / 60%)";
    context.shadowBlur = 14;
    context.shadowOffsetX = 5;
    context.shadowOffsetY = 7;
    context.fillStyle = "#d9b987";
    context.fill(sheet, "evenodd");
    context.shadowColor = "transparent";
    context.save();
    context.clip(sheet, "evenodd");
    for (let y = -146; y < 146; y += 1.4 + random() * 3) {
      context.strokeStyle = `rgb(150 108 60 / ${6 + random() * 20}%)`;
      context.lineWidth = 0.3 + random() * 0.8;
      const bends = Array.from({ length: 4 }, () => (random() - 0.5) * 9);
      context.beginPath();
      context.moveTo(-256, y);
      context.bezierCurveTo(-140, y + bends[0], -60, y + bends[1], 0, y);
      context.bezierCurveTo(80, y + bends[2], 170, y + bends[3], 256, y);
      context.stroke();
    }
    // The lamp in the lid, brighter in the middle.
    const lamp = context.createRadialGradient(0, -20, 40, 0, -20, 330);
    lamp.addColorStop(0, "rgb(255 246 224 / 26%)");
    lamp.addColorStop(1, "rgb(40 24 8 / 26%)");
    context.fillStyle = lamp;
    context.fillRect(-260, -150, 520, 300);
    context.restore();
    context.strokeStyle = "#4a2f16";
    context.lineWidth = 1;
    context.stroke(sheet);
    for (const [x, y] of [
      [-238, 124],
      [238, -124],
    ]) {
      const magnet = context.createRadialGradient(x - 2, y - 3, 1, x, y, 9);
      magnet.addColorStop(0, "#f4f6f8");
      magnet.addColorStop(1, "#80868d");
      context.fillStyle = magnet;
      context.beginPath();
      context.arc(x, y, 8, 0, 2 * Math.PI);
      context.fill();
    }
    context.restore();
    return canvas.toDataURL("image/png");
  });
  return Buffer.from(url.split(",")[1], "base64");
}
