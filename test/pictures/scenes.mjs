// What the stand-in for Claude Code says and draws in the pictures of
// scripts/screenshots.sh: a scene for each message that test/pictures/pictures.mjs
// sends. `call` runs a tool of Promptline for real and gives its answer, `say` writes a
// message into the chat. A scene draws the same each time, and one whose numbers don't
// hold fails instead of showing a mistake.

import { drawSample } from "../../src/main/sample.ts";

/** What is engraved as lines, in black. */
const ENGRAVED = {
  layer: "engrave",
  fill: null,
  stroke: "#000000",
  strokeWidth: 0.6,
};
/** What is engraved as an area. */
const FILLED = { layer: "engrave", fill: "#000000", stroke: null };
/** What is cut. */
const CUT = {
  layer: "layer-1",
  fill: null,
  stroke: "#e5484d",
  strokeWidth: 0.4,
};

/** Fails the scene, and with it the picture, unless `true`. */
function sure(holds, what) {
  if (!holds) {
    throw new Error(`The scene would show a mistake: ${what}`);
  }
}

/** Fails the scene while the check finds anything. */
async function clean(call) {
  const { findings } = await call("check_document");
  sure(findings.length === 0, JSON.stringify(findings).slice(0, 900));
}

/** Fails the scene unless all of `ids` lies within the box of `on`, less an edge. */
async function within(call, ids, on, edge) {
  const [outer] = (await call("measure", { ids: [on] }, { quiet: true })).parts;
  const { parts } = await call("measure", { ids }, { quiet: true });
  for (const part of parts) {
    sure(
      part.x >= outer.x + edge &&
        part.y >= outer.y + edge &&
        part.x + part.width <= outer.x + outer.width - edge &&
        part.y + part.height <= outer.y + outer.height - edge,
      `${part.name ?? part.id} reaches over the joints of ${on}: ${JSON.stringify([part, outer])}`,
    );
  }
}

/** A ring of dots around the origin, as path data, each a circle in two arcs. */
function dots(count, radius, size) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * 2 * Math.PI;
    const [x, y] = [radius * Math.sin(a), -radius * Math.cos(a)];
    return `M${(x - size).toFixed(2)} ${y.toFixed(2)} A${size} ${size} 0 1 0 ${(x + size).toFixed(2)} ${y.toFixed(2)} A${size} ${size} 0 1 0 ${(x - size).toFixed(2)} ${y.toFixed(2)} Z`;
  }).join(" ");
}

/** A line through points, as path data. */
const line = (points, close = false) =>
  `${points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`).join(" ")}${close ? " Z" : ""}`;

/**
 * The rosette of a guilloche, as on a banknote, around the origin: waves round a
 * circle, each a little further round than the one before, so that they weave.
 */
function rosette(radius, wave, waves, lines) {
  return Array.from({ length: lines }, (_, k) =>
    line(
      Array.from({ length: waves * 24 }, (_, i) => {
        const a = (i / (waves * 24)) * 2 * Math.PI;
        const r =
          radius + wave * Math.cos(waves * a + (k / lines) * 2 * Math.PI);
        return [r * Math.sin(a), -r * Math.cos(a)];
      }),
      true,
    ),
  ).join(" ");
}

/** A band of the same weave from the left to the right, around the origin. */
function band(width, height, waves, lines) {
  return Array.from({ length: lines }, (_, k) =>
    line(
      Array.from({ length: waves * 24 + 1 }, (_, i) => {
        const t = i / (waves * 24);
        // Its waves are highest in the middle and end in a point.
        const swell = Math.sin(Math.PI * t) ** 0.7;
        return [
          (t - 0.5) * width,
          (height / 2) *
            swell *
            Math.sin(2 * Math.PI * (waves * t + k / lines)),
        ];
      }),
    ),
  ).join(" ");
}

/**
 * What the agent says between the steps of the clock, by the part that comes next, in
 * the words of each language: short, as each stays as long as it takes to read.
 */
const CLOCK = {
  en: {
    first:
      "On the whole working area of the X1: the parts cut, the rings engraved, the sky scored.",
    before: {
      Module: "First the parameters that the parts follow.",
      Dial: "The dial, held by four tabs.",
      Day: "Day, twilight and night in greys.",
      "Circles of altitude": "An astrolabe for 50° north, scored.",
      Horizon: "The horizon, and twice twelve hours.",
      "Wheel 80": "The train: wheels whose teeth mesh, with curved spokes.",
      "Escape wheel": "The escape wheel, then the pendulum.",
      "Sun hand": "The hands of the sun and the moon.",
      "Moon phase disc": "And the phases of the moon.",
    },
    last: "Done and checked: every outline is closed, the wheels mesh with play, and each layer has the values of 3 mm birch.",
  },
  de: {
    first:
      "Auf der ganzen Arbeitsfläche des X1: die Teile geschnitten, die Ringe graviert, der Himmel geritzt.",
    before: {
      Modul: "Zuerst die Parameter, denen die Teile folgen.",
      Zifferblatt: "Das Zifferblatt, von vier Stegen gehalten.",
      Tag: "Tag, Dämmerung und Nacht in Grautönen.",
      Höhenkreise: "Ein Astrolabium für 50° Nord, geritzt.",
      Horizont: "Der Horizont und zweimal zwölf Stunden.",
      "Rad 80": "Das Räderwerk: Zähne, die greifen, und geschwungene Speichen.",
      Hemmungsrad: "Das Hemmungsrad, dann das Pendel.",
      Sonnenzeiger: "Die Zeiger der Sonne und des Mondes.",
      Mondphasenscheibe: "Und die Mondphasen.",
    },
    last: "Fertig und geprüft: Jede Kontur ist geschlossen, die Räder greifen mit Spiel, und jede Ebene hat die Werte für 3 mm Birke.",
  },
};

/**
 * The kit of an astronomical clock, the sample project, made step by step as
 * src/main/sample.ts makes it, with what the agent says between the steps.
 */
const clock =
  (language) =>
  async ({ call, say }) => {
    const { first, before, last } = CLOCK[language];
    const notes = { ...before };
    await say(first);
    // The numerals come three to a frame: a text and its place on the ring for each.
    let numerals = 0;
    let numeral = false;
    await drawSample(async (name, args) => {
      // Not at the layers, which share some names with the parts.
      const note = name.endsWith("_layer") ? undefined : notes[args.name];
      if (note) {
        delete notes[args.name];
        await say(note);
      }
      const hour = /^(Hour|Stunde) \d+$/.test(args.name ?? "");
      const placed = numeral && name === "centre_on";
      numeral = hour;
      if (hour) {
        numerals += 1;
      }
      return call(name, args, {
        quiet: hour || (placed && numerals % 3 !== 0),
      });
    }, language);
    const unsaid = Object.keys(notes);
    sure(unsaid.length === 0, `no part is called ${unsaid.join(", ")}`);
    await call("check_document");
    await say(last);
  };

const CHEST = "Tool chest";
/** The six panels of the chest, by their names. */
const PANELS = ["bottom", "lid", "front", "back", "left", "right"].map(
  (panel) => `${CHEST} ${panel}`,
);
/** How far the joints of 6 mm poplar reach into a panel, and a little air. */
const JOINTS = 7;

/**
 * The id of a shape added, a wide line to engrave as the area that it covers: of a line
 * the laser engraves one as thin as its beam, however wide it is drawn.
 */
async function engravable(call, { id }, { layer, stroke, strokeWidth }) {
  if (!(layer === ENGRAVED.layer && stroke && strokeWidth > 0.5)) {
    return id;
  }
  const { added } = await call(
    "outline_stroke",
    { ids: [id] },
    { quiet: true },
  );
  sure(added?.length === 1, `the line ${id} became ${JSON.stringify(added)}`);
  return added[0];
}

/** A shape that keeps to the middle of a panel, wherever nesting puts it. */
async function onPanel(call, panel, shape, dx = 0, dy = 0) {
  const made = await call(
    "add_shape",
    { x: 0, y: 0, ...shape },
    { quiet: true },
  );
  const id = await engravable(call, made, shape);
  await call("centre_on", { id, on: `${CHEST} ${panel}`, dx, dy });
  return id;
}

/** The same for a text or an icon that is made already. */
async function middle(call, { id }, panel, dx = 0, dy = 0) {
  await call("centre_on", { id, on: `${CHEST} ${panel}`, dx, dy });
  return id;
}

/**
 * A chest with finger joints: a compass rose on its lid, a name plate on its front,
 * hand holes in its sides.
 */
async function box({ call, say }) {
  await say(
    "A chest with finger joints, 220 × 140 × 90 mm outside, of 4 mm poplar, its six panels nested on the X1.",
  );
  await call(
    "add_finger_box",
    {
      name: CHEST,
      width: 220,
      depth: 140,
      height: 90,
      thickness: 4,
      lid: true,
      outer: true,
      x: 12,
      y: 12,
      layer: "layer-1",
    },
    { quiet: true },
  );
  await call("set_material", { material: "poplar-4" }, { quiet: true });
  await call("nest_objects", { ids: PANELS, margin: 8, gap: 4 });
  await say(
    "The compass rose: two stars over each other, a ring, sixty dots and the words along an arc, each kept on the middle of the lid.",
  );
  await call("set_view", { ids: [`${CHEST} lid`] }, { quiet: true });
  const lid = [];
  for (const part of [
    { kind: "star", points: 4, outer: 41, inner: 7, ...FILLED },
    { kind: "star", points: 8, outer: 27, inner: 9, ...ENGRAVED },
    {
      kind: "ellipse",
      radiusX: 47,
      radiusY: 47,
      ...ENGRAVED,
      strokeWidth: 0.9,
    },
    { kind: "path", d: dots(60, 51, 0.9), ...FILLED },
  ]) {
    lid.push(await onPanel(call, "lid", part));
  }
  const words = await call(
    "add_text",
    {
      text: "MEASURE TWICE · CUT ONCE",
      x: 0,
      y: 0,
      fontSize: 5.4,
      letterSpacing: 1.6,
      arc: 55.5,
      layer: "engrave",
    },
    { quiet: true },
  );
  // Its letters stand on the ring of 55.5 mm, 4 mm high.
  lid.push(await middle(call, words, "lid", 0, words.box.height / 2 - 59.5));
  await within(call, lid, `${CHEST} lid`, JOINTS);
  await call("set_view", { zoom: "fit" }, { quiet: true });
  await say(
    "The name plate on the front, between a hammer and a wrench of the icon library, and a hand hole in each side.",
  );
  const front = [];
  for (const [width, height, cornerRadius, strokeWidth] of [
    [116, 34, 7, 0.9],
    [109, 27, 4, 0.35],
  ]) {
    front.push(
      await onPanel(call, "front", {
        kind: "rect",
        width,
        height,
        cornerRadius,
        ...ENGRAVED,
        strokeWidth,
      }),
    );
  }
  const name = await call(
    "add_text",
    {
      text: "HAND TOOLS",
      x: 0,
      y: 0,
      capHeight: 9.5,
      letterSpacing: 1.4,
      layer: "engrave",
    },
    { quiet: true },
  );
  front.push(await middle(call, name, "front"));
  for (const [icon, dx] of [
    ["hammer", -80],
    ["wrench", 80],
  ]) {
    const made = await call(
      "add_icon",
      { icon, x: 0, y: 0, size: 26, layer: "engrave" },
      { quiet: true },
    );
    front.push(await middle(call, made, "front", dx));
  }
  await within(call, front, `${CHEST} front`, JOINTS);
  for (const side of ["left", "right"]) {
    await onPanel(
      call,
      side,
      { kind: "rect", width: 82, height: 24, cornerRadius: 12, ...CUT },
      0,
      -12,
    );
    await onPanel(
      call,
      side,
      { kind: "rect", width: 89, height: 31, cornerRadius: 15.5, ...ENGRAVED },
      0,
      -12,
    );
  }
  await clean(call);
  await say(
    "Six panels, their fingers made up for the kerf of 4 mm poplar, and the check finds nothing. The chest is parametric: its sizes and its thickness can change at any time.",
  );
}

/** The same chest for thicker plywood: every finger follows. */
async function thicker({ call, say }) {
  await call("update_box", { group: CHEST, thickness: 6 }, { quiet: true });
  await call("set_material", { material: "poplar-6" }, { quiet: true });
  await call(
    "nest_objects",
    { ids: PANELS, margin: 8, gap: 4 },
    { quiet: true },
  );
  await call("set_view", { ids: [`${CHEST} lid`], look: true });
  await say(
    "Now for 6 mm poplar: every finger grew with it, the chest stays 220 × 140 × 90 mm outside, and the rose still sits in the middle of the lid.",
  );
  await clean(call);
}

/** What to charge for ten chests, by the rates of the workshop. */
async function quote({ call, say }) {
  await call("update_material", {
    id: "poplar-4",
    price: { per: "sheet", amount: 9.5, width: 600, height: 400 },
  });
  const { needs, all } = await call("quote_price", {
    count: 10,
    assemblyMinutes: 20,
  });
  sure(needs.length === 0, `the quote lacks ${JSON.stringify(needs)}`);
  const euro = (value) => `${value.toFixed(2)} €`;
  await say(
    `Ten chests come to **${euro(all.total)}** with VAT, **${euro(all.each)}** each:\n\n| Item | Amount |\n| --- | ---: |\n| Costs | ${euro(all.costs)} |\n| Markup, 25 % | ${euro(all.margin)} |\n| VAT, 19 % | ${euro(all.vat)} |\n\n**Quote…** shows each line, and saves it as a PDF for your customer.`,
  );
}

/** The chest put together in 3D, for the user to turn. */
async function assembled({ call, say }) {
  const { loose, wrong, model } = await call("assemble_parts", {
    title: CHEST,
  });
  sure(
    loose.length === 0 && wrong.length === 0 && model.parts === 6,
    `the chest went together as ${JSON.stringify({ loose, wrong, model })}`,
  );
  await say(
    "The six panels stand together by their fingers. Turn the chest, or pull it apart with the slider.",
  );
}

const KEEPSAKE = "Keepsake box";

/** A box of walnut with a hinged lid and a number lock, a guilloche engraved on it. */
async function lock({ call, say }) {
  await say(
    "A box with a hinged lid, 170 × 115 × 70 mm outside, of 3 mm walnut, with a pin hinge at its back and a number lock with four discs.",
  );
  await call("set_material", { material: "walnut-3" });
  await call("add_finger_box", {
    name: KEEPSAKE,
    width: 170,
    depth: 115,
    height: 70,
    thickness: 3,
    hinged: true,
    outer: true,
    x: 8,
    y: 8,
    layer: "layer-1",
  });
  await call("add_mechanism", {
    kind: "pin-hinge",
    name: "Hinge",
    thickness: 3,
    knuckles: 5,
    x: 8,
    y: 150,
    layer: "layer-1",
  });
  await call("add_mechanism", {
    kind: "number-lock",
    name: "Number lock",
    thickness: 3,
    code: "2711",
    x: 8,
    y: 200,
    layer: "layer-1",
  });
  const panels = ["bottom", "lid", "front", "back", "left", "right"].map(
    (panel) => `${KEEPSAKE} ${panel}`,
  );
  await call("nest_objects", {
    ids: [...panels, "Hinge", "Number lock"],
    margin: 8,
    gap: 4,
  });
  const fine = { ...ENGRAVED, strokeWidth: 0.25 };
  const place = async (panel, shape, dx = 0) => {
    const { id } = await call(
      "add_shape",
      { x: 0, y: 0, ...shape },
      { quiet: true },
    );
    await call("centre_on", { id, on: `${KEEPSAKE} ${panel}`, dx });
  };
  // On both sides of the lock, which stands on the middle of the lid.
  for (const dx of [-51, 51]) {
    for (const d of [
      rosette(21.5, 5.5, 12, 8),
      rosette(12.5, 4.5, 12, 8),
      rosette(5, 3.6, 8, 6),
    ]) {
      await place("lid", { kind: "path", d, ...fine }, dx);
    }
  }
  for (const [panel, width] of [
    ["front", 150],
    ["left", 96],
    ["right", 96],
  ]) {
    await place(panel, {
      kind: "path",
      d: band(width, 26, Math.round(width / 12.5), 7),
      ...fine,
    });
  }
  const { loose, wrong, model } = await call("assemble_parts", {
    title: KEEPSAKE,
  });
  sure(
    loose.length === 0 && wrong.length === 0 && model.joints.length === 6,
    JSON.stringify({ loose, wrong, joints: model.joints }),
  );
  await clean(call);
  await say(
    "It stands together: the lid opens by 110°, the discs turn, and the bar drops once they show 2711. Each has a slider in the 3D view.",
  );
}

const TEAM = (
  "Anna Ben Clara David Elif Finn Greta Hannes Ida Jonas Kaya Lea Mats Nora Ole Paula Quentin Rosa Sami Tilda " +
  "Umut Vera Wanda Xaver Yara Zoe Aaron Bela Cleo Dora Emil Fatma Gustav Hilde Ivo Jule Karim Lotta Milan Noa"
).split(" ");

/** Key rings for a team: one design, a copy for each name, side by side on the sheet. */
async function series({ call, say }) {
  await say(
    `One key ring as a hexagonal tag of 3 mm acrylic, then a series for all ${TEAM.length} names, side by side on the X1.`,
  );
  await call("set_material", { material: "acrylic-3" });
  const tag = await call("add_shape", {
    kind: "polygon",
    sides: 6,
    radius: 26,
    x: 60,
    y: 60,
    ...CUT,
  });
  await call("round_corners", { ids: [tag.id], radius: 5 });
  await call("add_shape", {
    kind: "ellipse",
    x: 60,
    y: 42,
    radiusX: 2.5,
    radiusY: 2.5,
    ...CUT,
  });
  await call("add_shape", {
    kind: "polygon",
    sides: 6,
    radius: 22.5,
    x: 60,
    y: 60,
    ...ENGRAVED,
    strokeWidth: 0.4,
  });
  const name = await call("add_text", {
    text: "{Name}",
    x: 40,
    y: 58,
    capHeight: 5.4,
    layer: "engrave",
  });
  await call("centre_on", { id: name.id, on: tag.id, dy: 0.5 });
  const cog = await call("add_icon", {
    icon: "cog",
    x: 0,
    y: 0,
    size: 9,
    layer: "engrave",
  });
  await call("centre_on", { id: cog.id, on: tag.id, dy: 12 });
  await call("make_series", { lines: TEAM.join("\n") });
  // Off the edges of the sheet, which seldom ends straight.
  await call("nest_objects", {
    ids: ["layer-1", "engrave"],
    margin: 8,
    gap: 3,
  });
  await clean(call);
  const price = await call("estimate_price", { quantity: 1 });
  const euro = (value) => `${value.toFixed(2)} €`;
  const minutes = `${Math.floor(price.seconds / 60)} min ${price.seconds % 60} s`;
  const table = [
    ["Material", euro(price.materialEach)],
    [`Laser time (${minutes})`, euro(price.laserEach)],
    ["Setup", euro(price.setup)],
    [
      `**Total, with ${price.rates.margin} % markup**`,
      `**${euro(price.total)}**`,
    ],
    ["Per key ring", euro(price.total / TEAM.length)],
  ]
    .map(([item, amount]) => `| ${item} | ${amount} |`)
    .join("\n");
  await say(
    `${TEAM.length} key rings, each with its name, nested on the X1. What the sheet costs:\n\n| Item | Amount |\n| --- | ---: |\n${table}`,
  );
}

/** A corner of a star or a triangle as path data, around x, y. */
const corners = (x, y, radii, turn) =>
  line(
    radii.map((r, i) => {
      const a = turn + (i / radii.length) * 2 * Math.PI;
      return [x + r * Math.sin(a), y - r * Math.cos(a)];
    }),
    true,
  );

/**
 * A lattice of stars of six points, whose points nearly touch, and triangles between
 * them, as holes within a width and a height around the origin.
 */
function lattice(width, height, step, web) {
  const row = (step * Math.sqrt(3)) / 2;
  const outer = step / 2 - web / 2;
  const inner = outer * 0.56;
  const small = step / Math.sqrt(3) - inner - web * 1.15;
  const rows = Math.floor((height - 2 * outer) / row / 2);
  const holes = [];
  for (let j = -rows; j <= rows; j += 1) {
    const shift = Math.abs(j % 2) / 2;
    const across = Math.floor((width - 2 * outer) / step / 2 + 1);
    for (let i = -across; i <= across; i += 1) {
      const [x, y] = [(i + shift) * step, j * row];
      const inside = (dx) => Math.abs(x + dx) + outer <= width / 2;
      if (inside(0)) {
        holes.push(
          corners(
            x,
            y,
            Array.from({ length: 12 }, (_, k) => (k % 2 ? inner : outer)),
            Math.PI / 2,
          ),
        );
      }
      // Between two stars of this row and one of the next, above and below.
      for (const down of [-1, 1]) {
        if (inside(0) && inside(step) && Math.abs(j + down) <= rows) {
          holes.push(
            corners(
              x + step / 2,
              y + (down * row) / 3,
              [small, small, small],
              down > 0 ? Math.PI : 0,
            ),
          );
        }
      }
    }
  }
  return holes.join(" ");
}

/** A flat band round the y axis as a solid: a tube of a radius and a height, 1 mm thick. */
const hoop = (r, h, turn) => ({
  shape: "subtract",
  turn,
  of: [
    { shape: "cylinder", r, h },
    { shape: "cylinder", r: r - 1, h: h + 2 },
  ],
});

/**
 * An armillary sphere inside a block of crystal: its rings, the band of the ecliptic
 * with twelve marks, the earth on its axis and a turned foot, and the latitude below.
 */
async function crystal({ call, say }) {
  await say(
    "An armillary sphere as one closed body, in a K9 block of 50 × 80 × 50 mm: the meridian and the colures as rings, the band of the ecliptic at 23.5° with the twelve signs as beads, the earth on its axis, and a turned foot.",
  );
  await call("set_crystal", {
    block: "rectangle-50x80",
    pitch: 0.1,
    layer: 0.1,
  });
  const tilt = [0, 0, 23.5];
  const beads = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * 2 * Math.PI;
    const [x, z] = [19.6 * Math.cos(a), 19.6 * Math.sin(a)];
    const t = (23.5 * Math.PI) / 180;
    return {
      shape: "sphere",
      r: 1.15,
      at: [x * Math.cos(t), x * Math.sin(t), z],
    };
  });
  await call("add_3d_model", {
    name: "Armillary sphere",
    z: 25,
    y: 34,
    fill: "shell",
    density: 0.05,
    solid: {
      shape: "union",
      of: [
        { shape: "torus", r: 21, tube: 0.7 },
        { shape: "torus", r: 20.4, tube: 0.55, turn: [0, 90, 0] },
        { shape: "torus", r: 20.4, tube: 0.55, turn: [90, 0, 0] },
        hoop(19.4, 3.4, tilt),
        ...beads,
        { shape: "sphere", r: 5.4 },
        { shape: "capsule", from: [0, -21, 0], to: [0, 22.5, 0], r: 0.55 },
        {
          shape: "revolve",
          points: [
            [0, -36],
            [12.5, -36],
            [12.5, -34.6],
            [11, -33.4],
            [5, -31.6],
            [2.2, -29.6],
            [1.7, -27.4],
            [3.1, -26.2],
            [1.6, -25],
            [1.6, -23.2],
            [2.8, -21.8],
            [0, -20.8],
          ],
        },
      ],
    },
  });
  const words = await call("add_text", {
    text: "50° N",
    x: 0,
    y: 70,
    capHeight: 5,
    letterSpacing: 0.6,
  });
  await call("place_in_crystal", {
    ids: [words.id],
    form: "flat",
    x: 25,
    y: 70.5,
    z: 25,
    density: 0.5,
  });
  await clean(call);
  await say(
    "It fits with 2 mm and more to each face, and the check finds nothing. Turn the crystal in the view; its export goes into **Inner engraving** of xTool Studio.",
  );
  await call("show_crystal", { view: "front" });
}

const NAVY = "#1c2b4a";
const CREAM = "#f8f0df";

/** The part of a circle round the origin below a line of peaks, as path data. */
function range(radius, peaks) {
  const height = (x) => Math.sqrt(radius ** 2 - x ** 2);
  const points = [];
  // Down the circle from where the range starts to where it ends, on its underside.
  const [first, last] = [peaks[0], peaks.at(-1)];
  const from = Math.atan2(last[1], last[0]);
  const to = Math.atan2(first[1], first[0]);
  const round = to < from ? to + 2 * Math.PI : to;
  for (let i = 0; i <= 48; i += 1) {
    const a = from + ((round - from) * i) / 48;
    points.push([radius * Math.cos(a), radius * Math.sin(a)]);
  }
  for (const [x, y] of [...peaks, ...points]) {
    sure(
      Math.abs(y) <= height(Math.min(Math.abs(x), radius)) + 0.2,
      `${x}, ${y}`,
    );
  }
  return line([...peaks, ...points], true);
}

/** A fir of three tiers, its foot at x, y. */
const fir = (x, y, h) =>
  line(
    [
      [0.06, 0],
      [0.06, -0.12],
      [0.3, -0.12],
      [0.14, -0.42],
      [0.24, -0.42],
      [0.1, -0.7],
      [0.17, -0.7],
      [0, -1],
      [-0.17, -0.7],
      [-0.1, -0.7],
      [-0.24, -0.42],
      [-0.14, -0.42],
      [-0.3, -0.12],
      [-0.06, -0.12],
      [-0.06, 0],
    ].map(([dx, dy]) => [x + dx * h, y + dy * h]),
    true,
  );

/**
 * A landscape in a circle of 15.4 mm around x, y, or `k` times as large: a sunset behind
 * two ranges with snow on their peaks, and a wood in front.
 */
function landscape(x, y, layer, k = 1) {
  const flat = { x, y, layer, stroke: null };
  const scaled = (points) => points.map(([px, py]) => [px * k, py * k]);
  const disc = (name, radius, more) => ({
    kind: "ellipse",
    name,
    radiusX: radius * k,
    radiusY: radius * k,
    ...flat,
    ...more,
  });
  const area = (name, fill, d) => ({ kind: "path", name, fill, d, ...flat });
  const ground = (peaks) => range(14.6 * k, scaled(peaks));
  return [
    disc("Rim", 15.4, { fill: CREAM }),
    disc("Sky", 14.6, {
      gradient: {
        kind: "linear",
        angle: 90,
        stops: [
          { offset: 0, color: "#2f5d8a" },
          { offset: 0.35, color: "#e98f5c" },
          { offset: 0.7, color: "#f9d58c" },
        ],
      },
    }),
    disc("Sun", 3.6, { x: x + 3.2 * k, y: y - 3.4 * k, fill: "#fff4d6" }),
    area(
      "Far range",
      "#7d93b5",
      ground([
        [-14.5, 1.4],
        [-10.6, -3.2],
        [-8.2, -0.6],
        [-3.2, -7.6],
        [0.4, -2.6],
        [2.6, -4.6],
        [6.2, 0.2],
        [9.4, -2.8],
        [14.5, 1.6],
      ]),
    ),
    area(
      "Snow",
      // Not white, which the O1 prints with an ink of its own.
      "#eaf1f8",
      [
        [
          [-3.2, -7.6],
          [-1.5, -5.24],
          [-2.3, -4.3],
          [-3.1, -5.1],
          [-3.9, -4.1],
          [-4.8, -5.36],
        ],
        [
          [-10.6, -3.2],
          [-9.6, -2.1],
          [-10.4, -1.7],
          [-11.4, -2.25],
        ],
      ]
        .map((peak) => line(scaled(peak), true))
        .join(" "),
    ),
    area(
      "Near range",
      "#3d5a80",
      ground([
        [-13.9, 4.4],
        [-9.6, 1],
        [-6.4, 3.8],
        [-1, 0.4],
        [3.4, 4.2],
        [7.8, 1.2],
        [13.9, 4.4],
      ]),
    ),
    area(
      "Meadow",
      "#2f6b57",
      ground([
        [-13, 6.6],
        [-8, 5.6],
        [-2, 6.6],
        [4, 7.8],
        [9, 6.8],
        [13, 6.6],
      ]),
    ),
    area(
      "Firs",
      "#17382f",
      [
        [-9.6, 8.4, 7.4],
        [-6.4, 9.6, 6],
        [-3.6, 10, 4.6],
        [6.2, 9.8, 5.4],
        [9.2, 8.6, 7.6],
      ]
        .map(([fx, fy, tall]) => fir(fx * k, fy * k, tall * k))
        .join(" "),
    ),
  ];
}

/** The badge of a hiking crew, 46 mm across, around x, y: a landscape, the words round it. */
async function badge(call, x, y, layer) {
  const flat = { x, y, layer, stroke: null };
  const disc = (name, radius, more) => ({
    kind: "ellipse",
    name,
    radiusX: radius,
    radiusY: radius,
    ...flat,
    ...more,
  });
  const ids = [];
  for (const shape of [
    disc("Ground", 23, { fill: NAVY }),
    disc("Line", 21.9, { fill: null, stroke: CREAM, strokeWidth: 0.45 }),
    ...landscape(x, y, layer),
  ]) {
    ids.push((await call("add_shape", shape, { quiet: true })).id);
  }
  const letters = { capHeight: 2.7, layer, fill: CREAM, letterSpacing: 0.5 };
  for (const [text, arc] of [
    ["NORTH RIDGE", 17.4],
    ["TRAIL CREW", -20],
  ]) {
    const made = await call("add_text", { text, x: 0, y: 0, arc, ...letters });
    // From the top or the bottom of its arc to the middle of its box.
    const { height } = made.box;
    const dy = arc > 0 ? height / 2 - 20.1 : 20.1 - height / 2;
    await call("centre_on", { id: made.id, on: ids[0], dy }, { quiet: true });
    ids.push(made.id);
  }
  for (const side of [-1, 1]) {
    const { id } = await call(
      "add_shape",
      {
        kind: "star",
        points: 5,
        outer: 1.5,
        inner: 0.65,
        ...flat,
        x: x + side * 18.7,
        fill: "#e98f5c",
      },
      { quiet: true },
    );
    ids.push(id);
  }
  return ids;
}

/** A sheet of round stickers for the C1, each with its tab to peel it. */
async function stickers({ call, say }) {
  await say(
    "The sheet is the mat of the C1, 304.8 mm square. First the badge, 46 mm across: a sunset behind two ranges, a wood in front, and the words round it.",
  );
  await call("set_artboard", { machine: "c1" });
  // On the C1, a layer that engraves shapes prints them with ink.
  const layer = (
    await call("add_layer", { name: "Print", process: "engrave-vector" })
  ).id;
  const ids = await badge(call, 60, 60, layer);
  await say(
    "A contour 2 mm outside it that the knife cuts, then as many as the sheet takes, with registration marks at its corners.",
  );
  const contour = await call("add_shape", {
    kind: "ellipse",
    x: 60,
    y: 60,
    radiusX: 25,
    radiusY: 25,
    name: "Contour",
    ...CUT,
  });
  const sheet = await call("add_sticker_sheet", {
    ids: [...ids, contour.id],
    size: "c1",
    cut: "through",
    peel: "tab",
    marks: true,
  });
  await clean(call);
  await say(
    `${sheet.stickers} stickers on one sheet, each cut through with a tab to peel it. The C1 runs the kiss cuts of the tabs first.`,
  );
}

/** A photo of the user in every raster method, for the user to choose. */
async function compare({ call, say, sent }) {
  await call("set_material", { material: "plywood-3" });
  const { id } = await call("add_picture", {
    file: sent("mountains.png") ?? sent("Berge.png"),
    x: 40,
    y: 40,
    width: 110,
  });
  await say(
    "The photo lies on the birch, 110 mm wide. Here it is in every method, as the laser burns it: click the one that you like.",
  );
  await call("compare_engraving", { id, size: 512 });
}

/** The guide that puts the keepsake box together, as a PDF. */
async function guide({ call, say, keep }) {
  const box = (...names) => names.map((name) => `${KEEPSAKE} ${name}`);
  const hinge = (...names) => names.map((name) => `Hinge ${name}`);
  const lock = (...names) => names.map((name) => `Number lock ${name}`);
  const numbered = (name, count) =>
    Array.from({ length: count }, (_, i) => `${name} ${i + 1}`);
  // The letters A to O in the order of this list; the steps name them. Each digit of the
  // lock has a letter of its own, as a lock whose discs are swapped opens at another code.
  const parts = [
    ["Bottom", box("bottom")],
    ["Front", box("front")],
    ["Back", box("back")],
    ["Sides", box("left", "right")],
    ["Lid", box("lid")],
    ["Outer knuckles", hinge("knuckle 1", "knuckle 3", "knuckle 5")],
    ["Inner knuckles", hinge("knuckle 2", "knuckle 4")],
    ["Pin", hinge("pin")],
    ["Disc for the 2", lock("disc 1 for digit 2")],
    ["Disc for the 7", lock("disc 2 for digit 7")],
    ["Discs for the 1", lock("disc 3 for digit 1", "disc 4 for digit 1")],
    ["Washers", lock(...numbered("washer", 5))],
    ["Side plates", lock("side 1", "side 2")],
    ["Axle", lock("axle")],
    ["Bar", lock("bar")],
  ].map(([name, ids]) => ({ name, ids, count: ids.length }));
  const { file } = await call("make_assembly_guide", {
    title: KEEPSAKE,
    subtitle: "Walnut, 3 mm",
    intro:
      "A box for small things, with a lid that turns on a wooden pin and a number lock of four discs. All 25 parts come out of one sheet, and wood glue alone holds them.",
    time: "1 h 30 min",
    difficulty: "medium",
    tools: [
      "Wood glue and a fine brush",
      "Sandpaper, grit 240",
      "Four small clamps or masking tape",
      "A damp cloth",
    ],
    parts,
    steps: [
      {
        text: "Glue front B onto bottom A: its fingers go into the slots along the long edge. Wipe off what comes out of the joint.",
        view: { focus: [1, 2] },
      },
      {
        text: "Glue back C onto the opposite edge of A.",
        view: { focus: [3] },
      },
      {
        text: "Close the body with the two sides D, and clamp it until the glue holds.",
        view: { focus: [4, 5] },
        tip: "The box is square once its two diagonals are as long as each other.",
      },
      {
        text: "Glue the three knuckles F onto lid E and the two knuckles G onto back C, then push pin H through all five.",
        view: { focus: [6, 7, 8, 9, 10, 11, 12] },
        warning: "No glue where the pin turns in the knuckles F.",
      },
      {
        text: "Slide the discs onto axle N from left to right, I, J and the two K, with a washer L before, between and after them, and glue the axle between the side plates M onto the middle of the lid.",
        view: { focus: Array.from({ length: 12 }, (_, i) => i + 13) },
      },
      {
        text: "Lay bar O into the slots of the side plates. It drops into the notches once the discs show 2711.",
        view: { focus: [25] },
      },
    ],
    finish: "Oil the box thinly, and let it dry with the lid open.",
  });
  keep("guide.pdf", file);
  await say(
    "The guide is there: a cover, the parts by their letters, where they lie on the sheet, and six steps, each with its picture.",
  );
}

/** A leaf from the origin to the right, as path data turned and moved. */
function leaf(x, y, long, turn) {
  const at = (px, py) => {
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    return `${(x + px * cos - py * sin).toFixed(2)} ${(y + px * sin + py * cos).toFixed(2)}`;
  };
  return `M${at(0, 0)} C${at(long * 0.25, -long * 0.34)} ${at(long * 0.75, -long * 0.3)} ${at(long, 0)} C${at(long * 0.75, long * 0.3)} ${at(long * 0.25, long * 0.34)} ${at(0, 0)} Z`;
}

/** Three drafts of a sign for a door, side by side, for the user to choose one. */
async function variants({ call, say }) {
  await say(
    "Three drafts from the same words, on 3 mm birch: a plate with a frame, an arch with a branch of laurel, and a round one with the words round it.",
  );
  await call("set_artboard", { width: 230, height: 190 });
  await call("set_material", { material: "plywood-3" });
  await call("start_variants", { count: 3 });
  const [cx, cy] = [115, 95];
  const make = (ids) => ({
    shape: async (shape) => {
      const made = await call("add_shape", { x: 0, y: 0, ...shape });
      const id = await engravable(call, made, shape);
      ids.push(id);
      return id;
    },
    text: async (text, on, dy, more) => {
      const { id, box } = await call("add_text", {
        text,
        x: 0,
        y: 0,
        layer: "engrave",
        ...more,
      });
      ids.push(id);
      await call("centre_on", {
        id,
        on,
        dy:
          more.arc === undefined
            ? dy
            : Math.sign(dy) * (Math.abs(dy) - box.height / 2),
      });
    },
    icon: async (icon, on, dy, size) => {
      const { id } = await call("add_icon", {
        icon,
        x: 0,
        y: 0,
        size,
        layer: "engrave",
      });
      ids.push(id);
      await call("centre_on", { id, on, dy });
    },
  });
  const hole = (x, y) => ({
    kind: "ellipse",
    x,
    y,
    radiusX: 2.2,
    radiusY: 2.2,
    ...CUT,
  });

  // A: a plate with a frame of two lines.
  const a = [];
  const plate = make(a);
  const sign = await plate.shape({
    kind: "rect",
    x: cx - 100,
    y: cy - 52,
    width: 200,
    height: 104,
    cornerRadius: 12,
    ...CUT,
  });
  for (const [inset, strokeWidth] of [
    [6, 1],
    [9, 0.35],
  ]) {
    await plate.shape({
      kind: "rect",
      x: cx - 100 + inset,
      y: cy - 52 + inset,
      width: 200 - 2 * inset,
      height: 104 - 2 * inset,
      cornerRadius: 12 - inset + 2,
      ...ENGRAVED,
      strokeWidth,
    });
  }
  for (const side of [-1, 1]) {
    await plate.shape(hole(cx + side * 84, cy));
  }
  await plate.icon("book-open", sign, -23, 24);
  await plate.text("READING ROOM", sign, 7, {
    capHeight: 12,
    letterSpacing: 2,
  });
  await plate.text("quiet, please", sign, 27, {
    capHeight: 5.4,
    letterSpacing: 0.8,
  });
  await call("put_in_variant", { variant: "A", ids: a });

  // B: an arch with a branch of laurel along its round top.
  const b = [];
  const arch = make(b);
  const round = 66;
  const middle = cy - 16;
  const door = await arch.shape({
    kind: "path",
    d: `M${cx - round} ${middle} A${round} ${round} 0 0 1 ${cx + round} ${middle} V${cy + 80} H${cx - round} Z`,
    ...CUT,
  });
  const laurel = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i += 1) {
      const angle = -Math.PI / 2 + side * (0.26 + i * 0.155);
      const [x, y] = [cx + 52 * Math.cos(angle), middle + 52 * Math.sin(angle)];
      const along = angle - side * (Math.PI / 2);
      for (const out of [-1, 1]) {
        laurel.push(leaf(x, y, 11, along + out * side * 0.62));
      }
    }
  }
  await arch.shape({ kind: "path", d: laurel.join(" "), ...FILLED });
  // The two stems, from the last leaf to the middle.
  await arch.shape({
    kind: "path",
    d: [-1, 1]
      .map((side) =>
        line(
          Array.from({ length: 25 }, (_, i) => {
            const angle = -Math.PI / 2 + side * (0.05 + (i / 24) * 1.55);
            return [cx + 52 * Math.cos(angle), middle + 52 * Math.sin(angle)];
          }),
        ),
      )
      .join(" "),
    ...ENGRAVED,
  });
  for (const side of [-1, 1]) {
    await arch.shape(hole(cx + side * 57, cy + 71));
  }
  await arch.icon("book-open", door, -22, 34);
  await arch.text("READING", door, 14, { capHeight: 13, letterSpacing: 2.4 });
  await arch.text("ROOM", door, 34, { capHeight: 13, letterSpacing: 2.4 });
  await arch.text("quiet, please", door, 56, {
    capHeight: 5.4,
    letterSpacing: 0.8,
  });
  await call("put_in_variant", { variant: "B", ids: b });

  // C: round, with the words along its edge.
  const c = [];
  const disc = make(c);
  const plateC = await disc.shape({
    kind: "ellipse",
    x: cx,
    y: cy,
    radiusX: 80,
    radiusY: 80,
    ...CUT,
  });
  for (const [radius, strokeWidth] of [
    [75, 1],
    [52, 0.35],
    [49.5, 1],
  ]) {
    await disc.shape({
      kind: "ellipse",
      x: cx,
      y: cy,
      radiusX: radius,
      radiusY: radius,
      ...ENGRAVED,
      strokeWidth,
    });
  }
  await disc.shape({
    kind: "path",
    x: cx,
    y: cy,
    d: dots(72, 46, 0.7),
    ...FILLED,
  });
  await disc.text("READING ROOM", plateC, -69, {
    arc: 58.5,
    capHeight: 10.5,
    letterSpacing: 2.6,
  });
  await disc.text("quiet, please", plateC, 68, {
    arc: -66.5,
    capHeight: 6,
    letterSpacing: 1,
  });
  await disc.icon("book-open", plateC, 0, 58);
  for (const side of [-1, 1]) {
    await disc.shape(hole(cx + side * 63.5, cy));
  }
  await call("put_in_variant", { variant: "C", ids: c });
  await say("Which one shall it be? Click on the button under it.");
  await call("set_view", { zoom: "fit", look: true });
}

/** The mountains and the name printed onto the key fobs that lie on the board of the O1. */
async function blanks({ call, say }) {
  await call("fetch_o1_scan");
  const { pieces } = await call("read_bed", {}, { quiet: true });
  sure(pieces.length === 18, `the scan holds ${pieces.length} pieces`);
  await say(
    `${pieces.length} fobs of maple lie on the small board. I draw the print on the first one, clear of its hole, and the others take it as they lie.`,
  );
  const { box } = pieces[0];
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const layer = (
    await call("add_layer", { name: "Print", process: "print-and-cut" })
  ).id;
  const ids = [];
  for (const shape of landscape(x, y - 0.5, layer, 0.67)) {
    ids.push((await call("add_shape", shape, { quiet: true })).id);
  }
  for (const [text, capHeight, dy] of [
    ["NORTH RIDGE", 2.1, 14.4],
    ["TRAIL CREW", 1.6, 18.2],
  ]) {
    const made = await call("add_text", {
      text,
      x: 0,
      y: 0,
      capHeight,
      letterSpacing: 0.2,
      fill: NAVY,
      layer,
    });
    await call("centre_on", { id: made.id, on: ids[0], dy }, { quiet: true });
    ids.push(made.id);
  }
  await call("group_objects", { ids, name: "Print" });
  const placed = await call("place_on_blanks", { ids: ["Print"] });
  sure(placed.blanks === pieces.length, JSON.stringify(placed));
  await clean(call);
  await say(
    `Each of the ${placed.blanks} fobs has its print, turned as the fob lies. **Open in xTool** in the bar hands the board over to xTool Studio, where you start the O1.`,
  );
}

/** Six wheels, laid onto what is left of a sheet. */
async function wheels({ call, say }) {
  await call("set_material", { material: "plywood-3" });
  for (const [teeth, x, y] of [
    [72, 466, 218],
    [60, 132, 222],
    [48, 252, 232],
    [36, 348, 226],
    [30, 424, 92],
    [24, 496, 98],
  ]) {
    await call("add_part", {
      type: "gear",
      numbers: { teeth, bore: 8, module: 2 },
      x,
      y,
    });
  }
  await clean(call);
  await say(
    "The six wheels are there. Watch the live video of the bed under them, and lay each where the wood is whole.",
  );
}

/** The sign of the hiking crew in vinyl of three colours, each cut on a mat of its own. */
async function vinyl({ call, say }) {
  await call("set_artboard", { machine: "c1" });
  const ids = [];
  const add = async (fill, d, name) => {
    const { id } = await call("add_shape", {
      kind: "path",
      x: 152,
      y: 130,
      layer: "layer-1",
      stroke: null,
      name,
      fill,
      d,
    });
    ids.push(id);
  };
  // The sun behind the ridge, cut into bands that grow thinner towards the ground.
  const radius = 62;
  const half = (y) => Math.sqrt(radius ** 2 - y ** 2);
  const bands = [
    [-62, -22],
    [-18, -5],
    [-0.5, 9],
    [14, 21],
    [26.5, 31],
  ].map(([top, bottom]) => {
    const side = (way) =>
      Array.from({ length: 25 }, (_, i) => {
        const y = top + ((bottom - top) * i) / 24;
        return [way * half(y), y];
      });
    return line([...side(1), ...side(-1).reverse()], true);
  });
  await add("#f08c3a", bands.join(" "), "Sun");
  await add(
    "#23406b",
    [
      line(
        [
          [-112, 62],
          [-74, 14],
          [-62, 25],
          [-28, -26],
          [-10, 2],
          [4, -12],
          [30, 26],
          [48, 8],
          [104, 62],
        ],
        true,
      ),
      // The snow, left out of the peaks: outlines that run the other way round.
      ...[
        [
          [-28, -20],
          [-39, -3],
          [-34, 1],
          [-29, -8],
          [-25, -2],
          [-20, -7],
        ],
        [
          [4, -6],
          [-3.5, 3],
          [-2, 7],
          [2, 3],
          [6, 7],
          [11, 4],
        ],
      ].map((snow) => line(snow, true)),
    ].join(" "),
    "Ridge",
  );
  for (const [text, capHeight, y, letterSpacing] of [
    ["NORTH RIDGE", 21, 78, 1],
    ["TRAIL CREW", 11, 106, 9],
  ]) {
    const made = await call("add_text", {
      text,
      x: 0,
      y: 0,
      capHeight,
      letterSpacing,
      layer: "layer-1",
      fill: "#b3342d",
    });
    await call("centre_on", {
      id: made.id,
      on: ids[1],
      dy: y - 18 + capHeight / 2,
    });
    ids.push(made.id);
  }
  await call("make_vinyl", { ids, align: "marks", weeding: "across" });
  for (const [at, name] of ["Orange", "Navy", "Red"].entries()) {
    await call("name_plate", { plate: at + 1, name });
  }
  await clean(call);
  await say(
    "Three colours, each on a mat of its own: kiss cut, with the same three marks so that they lie on each other, and with lines to weed it by.",
  );
}

/** A lampshade that the user sent as a model of 3D, unfolded into paper for the C1. */
async function papercraft({ call, say, sent }) {
  await say(
    "A lampshade of 100 triangles, open at its top and its foot. I unfold it into as few pieces as the mat of the C1 takes, with tabs to glue and the folds pressed.",
  );
  await call("set_artboard", { machine: "c1" }, { quiet: true });
  const { groups, report } = await call("unfold_model", {
    file: sent("lampshade.obj"),
    machine: "c1",
    sheet: "mat",
    folds: "score",
    print: "colors",
    fit: true,
    name: "Lampshade",
  });
  await say(
    `One piece on one mat, ${report.size.map(Math.round).join(" × ")} mm once glued: each face printed in its colour, the outline cut, mountain folds orange and valley folds blue. The same number stands on both sides of each of the ${report.seams} edges to glue.`,
  );
  sure(groups.length === 1 && report.crowded === 0, JSON.stringify(report));
  // Two tabs lie nearer to each other than half a millimetre, which paper takes.
  await call(
    "acknowledge_findings",
    { kind: "too-fine", ids: groups },
    { quiet: true },
  );
  await clean(call);
  await call("set_view", { region: { x: 95, y: 95, width: 130, height: 95 } });
}

/** A birdhouse that the user sent as a model of 3D, taken apart into boards for the laser. */
async function birdhouse({ call, say, sent }) {
  await say(
    "Your model holds the boards of a birdhouse by their names, 3 mm thick, which run through each other at the corners. I take it apart for the laser, on 3 mm plywood.",
  );
  await call("set_material", { material: "plywood-3" });
  const { parts, placed, plates, bodies, notes } = await call(
    "make_flat_parts",
    { file: sent("birdhouse.3mf") },
  );
  const perch = bodies.find(({ kind }) => kind === "rod");
  sure(
    parts.length === 7 &&
      placed === 7 &&
      plates.length === 1 &&
      notes.length === 1 &&
      notes[0].startsWith("8 edges"),
    JSON.stringify({ parts, plates, notes }),
  );
  await clean(call);
  await call("offer_3d_view", { title: "Birdhouse" });
  await say(
    `Seven boards on one plate of the X1. The model had no joints, so the ${notes[0].split(" ")[0]} edges where two boards met got fingers, and the holes are round again. The perch is a rod of ${perch.thickness} mm: buy ${Math.max(...perch.size)} mm of it.`,
  );
}

/** A spice rack of boards that the chat describes in space, whose joints Promptline makes. */
async function rack({ call, say }) {
  await say(
    "Four jars side by side on each shelf, a low rail in front of them, and two holes in the back to hang it up. I describe its seven boards in space, and Promptline makes their joints.",
  );
  await call("set_material", { material: "poplar-3" });
  const seen = (view, name, at, rect, more = {}) => ({
    name,
    seen: view,
    at,
    ...(typeof rect === "string" ? { path: rect } : { rect }),
    ...more,
  });
  const { parts, placed, plates, fit } = await call("make_board_kit", {
    name: "Spice rack",
    boards: [
      seen("front", "Back", [57], [0, 0, 220, 258], {
        holes: [
          [30, 242, 5],
          [190, 242, 5],
        ],
      }),
      seen(
        "side",
        "Side",
        [0, 217],
        "M 0 0 H 60 V 258 H 48 C 22 258 0 202 0 167 Z",
      ),
      seen("top", "Shelf", [0, 130], [0, 0, 220, 60]),
      seen("front", "Lower rail", [0], [0, 0, 220, 24]),
      seen("front", "Upper rail", [0], [0, 130, 220, 154]),
    ],
  });
  sure(
    parts.length === 7 &&
      placed === 7 &&
      plates.length === 1 &&
      fit === undefined,
    JSON.stringify({ parts, plates, fit }),
  );
  const layer = await call("add_layer", {
    name: "Engrave",
    process: "engrave-vector",
  });
  const words = await call("add_text", {
    text: "SPICES",
    x: 0,
    y: 0,
    capHeight: 9,
    letterSpacing: 2,
    layer: layer.id,
  });
  const rail = parts.find(({ name }) => name === "Upper rail");
  await call("centre_on", { id: words.id, on: rail.id });
  await clean(call);
  await call("offer_3d_view", { title: "Spice rack" });
  await say(
    "Seven boards on one plate of the X1: tabs of the shelves in slots of the back and the sides, fingers at the corners, and SPICES engraved on the upper rail. It is 220 × 258 × 60 mm.",
  );
}

/**
 * A gearbox to turn by hand, with four mistakes that one makes: a hole at the edge, two
 * wheels nearly touching, a lever whose outline is open, and a bore drawn twice.
 */
async function gearbox({ call, say }) {
  await call("set_material", { material: "plywood-3" });
  const add = async (shape) =>
    (await call("add_shape", { x: 0, y: 0, ...shape })).id;
  const hole = (name, x, y, radius) =>
    add({
      kind: "ellipse",
      name,
      x,
      y,
      radiusX: radius,
      radiusY: radius,
      ...CUT,
    });
  await add({
    kind: "rect",
    name: "Front plate",
    x: 20,
    y: 20,
    width: 290,
    height: 190,
    cornerRadius: 12,
    ...CUT,
  });
  for (const [name, x, y] of [
    ["Screw hole 1", 32, 32],
    ["Screw hole 2", 298, 32],
    ["Screw hole 3", 32, 198],
    ["Screw hole 4", 306.4, 190],
  ]) {
    await hole(name, x, y, 2.2);
  }
  await hole("Bearing 1", 120, 115, 8);
  await hole("Bearing 2", 226, 115, 8);
  await hole("Bearing 2 copy", 226, 115, 8);
  for (const [x, radius] of [
    [120, 14],
    [120, 58],
    [120, 61],
    [226, 14],
    [226, 24],
  ]) {
    await add({
      kind: "ellipse",
      x,
      y: 115,
      radiusX: radius,
      radiusY: radius,
      ...ENGRAVED,
      strokeWidth: 0.4,
    });
  }
  await add({
    kind: "path",
    name: "Scale",
    d: Array.from({ length: 60 }, (_, i) => {
      const a = (i / 60) * 2 * Math.PI;
      const long = i % 5 === 0 ? 50 : 54;
      return `M${(120 + long * Math.sin(a)).toFixed(2)} ${(115 - long * Math.cos(a)).toFixed(2)} L${(120 + 58 * Math.sin(a)).toFixed(2)} ${(115 - 58 * Math.cos(a)).toFixed(2)}`;
    }).join(" "),
    ...ENGRAVED,
    strokeWidth: 0.4,
  });
  await call("add_text", {
    text: "GEARBOX 3 : 1",
    x: 196,
    y: 172,
    capHeight: 7,
    letterSpacing: 0.8,
    layer: "engrave",
  });
  await add({
    kind: "path",
    name: "Vents",
    d: Array.from(
      { length: 6 },
      (_, i) => `M${206 + i * 14} 40 a3 3 0 0 1 6 0 v26 a3 3 0 0 1 -6 0 Z`,
    ).join(" "),
    ...CUT,
  });
  // The wheels, their teeth 0.4 mm apart, and the lever that turns them.
  const wheel = { bore: 8, module: 2 };
  await call("add_part", {
    type: "gear",
    numbers: { teeth: 60, ...wheel },
    x: 390,
    y: 90,
  });
  await call("add_part", {
    type: "gear",
    numbers: { teeth: 20, ...wheel },
    x: 390 + 62 + 22 + 0.4,
    y: 90,
  });
  await add({
    kind: "path",
    name: "Lever",
    d: "M350 200 a14 14 0 0 0 0 28 L468 223 a9 9 0 0 0 0 -18 L352 200.1",
    ...CUT,
  });
  await hole("Lever, square end", 350, 214, 4);
  await hole("Lever, handle", 468, 214, 3);
  await say("The front plate, both wheels and the lever are on the plate.");
}

/** What the check says of the gearbox. */
async function ready({ call, say }) {
  const { findings } = await call("check_document");
  sure(
    findings.length === 4,
    `the check finds ${JSON.stringify(findings).slice(0, 900)}`,
  );
  await say(
    "Not yet. Four things would go wrong:\n\n1. The two wheels lie 0.4 mm apart, so the web between them burns away.\n2. The outline of the lever is open.\n3. The bore of bearing 2 is there twice, and the laser would cut it twice.\n4. Screw hole 4 leaves 1.4 mm to the edge.\n\nShall I mend them?",
  );
}

/** A sign for a garden gate, twice as long as the bed of the X1. */
async function gardenSign({ call, say }) {
  await call("set_material", { material: "plywood-3" });
  await call("set_artboard", { machine: "x1" });
  const add = async (shape) => (await call("add_shape", shape)).id;
  const [x, y, width, height] = [20, 20, 1100, 270];
  const board = await add({
    kind: "rect",
    name: "Garden sign",
    x,
    y,
    width,
    height,
    cornerRadius: 34,
    ...CUT,
  });
  for (const at of [45, width - 45]) {
    await add({
      kind: "ellipse",
      name: "Screw hole",
      x: x + at,
      y: y + 45,
      radiusX: 4,
      radiusY: 4,
      ...CUT,
    });
  }
  await add({
    kind: "rect",
    name: "Border",
    x: x + 14,
    y: y + 14,
    width: width - 28,
    height: height - 28,
    cornerRadius: 22,
    ...ENGRAVED,
  });
  for (const [text, fontSize, dy] of [
    ["Strawberry Garden", 112, -22],
    ["open from May to September", 44, 78],
  ]) {
    const words = await call("add_text", {
      text,
      x: 0,
      y: 0,
      fontSize,
      layer: "engrave",
    });
    await call("centre_on", { id: words.id, on: board, dy });
  }
  const { findings } = await call("check_document");
  sure(
    findings.length === 1 && findings[0].kind === "too-large",
    JSON.stringify(findings).slice(0, 900),
  );
  await say(
    "The sign is drawn, 1100 × 270 mm. Your X1 takes 615 mm across, so it has to be split into two pieces that join. Shall I, with the seam between two letters?",
  );
}

/** The sign in pieces, as the chat makes them. */
async function gardenPieces({ call, say }) {
  const { pieces, seams, notes } = await call("split_part", {
    part: "Garden sign",
  });
  sure(
    pieces.length === 2 && seams.length === 1 && notes.length === 0,
    JSON.stringify({ pieces, seams, notes }).slice(0, 900),
  );
  await clean(call);
  await say(
    `Two pieces, *${pieces[0].name}* and *${pieces[1].name}*, each on a plate of its own. The seam runs ${Math.round(seams[0].at)} mm from the left edge, between two letters, with ${seams[0].tabs} knobs that hold without glue.`,
  );
}

const LANTERN = "Lantern";

/** A lantern whose walls are a lattice of stars, and its picture for a shop. */
async function lantern({ call, say, keep }) {
  await say(
    "A lantern of 124 × 124 × 190 mm, of 3 mm walnut: a box with finger joints, stars cut out of its four walls, and an opening of 70 mm in its top.",
  );
  await call("set_material", { material: "walnut-3" });
  await call("add_finger_box", {
    name: LANTERN,
    width: 124,
    depth: 124,
    height: 190,
    thickness: 3,
    lid: true,
    outer: true,
    x: 8,
    y: 8,
    layer: "layer-1",
  });
  await call("nest_objects", {
    ids: ["bottom", "lid", "front", "back", "left", "right"].map(
      (panel) => `${LANTERN} ${panel}`,
    ),
    margin: 8,
    gap: 4,
  });
  const stars = lattice(106, 172, 20, 3);
  for (const wall of ["front", "back", "left", "right"]) {
    const { id } = await call("add_shape", {
      kind: "path",
      d: stars,
      x: 0,
      y: 0,
      name: `Stars ${wall}`,
      ...CUT,
    });
    await call("centre_on", { id, on: `${LANTERN} ${wall}` });
  }
  const opening = await call("add_shape", {
    kind: "ellipse",
    radiusX: 35,
    radiusY: 35,
    x: 0,
    y: 0,
    ...CUT,
  });
  await call("centre_on", { id: opening.id, on: `${LANTERN} lid` });
  await clean(call);
  const { loose, wrong } = await call("assemble_parts", { title: LANTERN });
  sure(loose.length + wrong.length === 0, JSON.stringify({ loose, wrong }));
  const view = { title: LANTERN, shape: "landscape", turn: 33, tilt: 20 };
  for (const [name, more] of [
    ["product.jpg", { background: "grey", pixels: 1600 }],
    ["product.dark.png", { background: "transparent", pixels: 1200 }],
  ]) {
    const { file } = await call("render_product", { ...view, ...more });
    keep(name, file);
  }
}

/** Each scene by its name: the message that asks for it, and what answers it. */
export const SCENES = {
  clock: {
    prompt:
      "The kit of an astronomical clock for the X1, from 3 mm birch plywood: a dial of 300 mm with the plate of an astrolabe for 50° north, day and night engraved in greys and twice twelve Roman hours, a train of involute wheels that mesh, whose module a parameter drives, a Graham escape wheel, the pendulum, the hands of the sun and the moon, a disc of the phases of the moon and a comb that tests the kerf.",
    draw: clock("en"),
  },
  "clock.de": {
    prompt:
      "Den Bausatz einer astronomischen Uhr für den X1, aus 3 mm Birkensperrholz: ein Zifferblatt von 300 mm mit der Platte eines Astrolabiums für 50° Nord, Tag und Nacht in Grautönen graviert und zweimal zwölf römischen Stunden, ein Räderwerk mit Evolventenzähnen, die ineinandergreifen, ihr Modul ein Parameter, ein Graham-Hemmungsrad, das Pendel, die Zeiger für Sonne und Mond, eine Mondphasenscheibe und einen Testkamm für die Schnittfuge.",
    draw: clock("de"),
  },
  box: {
    prompt:
      "A tool chest of 220 × 140 × 90 mm with finger joints and a lid, from 4 mm poplar: a compass rose engraved on the lid, a name plate on the front and hand holes in its sides.",
    draw: box,
  },
  thicker: { prompt: "Make it for 6 mm poplar.", draw: thicker },
  quote: {
    prompt:
      "What do I charge for ten of them? A sheet of the poplar, 600 × 400 mm, costs me 9.50 €, and gluing one takes me 20 minutes.",
    draw: quote,
  },
  assembled: { prompt: "Put it together in 3D.", draw: assembled },
  lock: {
    prompt:
      "A keepsake box of 170 × 115 × 70 mm from 3 mm walnut: the lid on a hinge, a number lock with the code 2711, and a guilloche like that of a banknote engraved on the lid and the walls. Put it together in 3D.",
    draw: lock,
  },
  gearbox: {
    prompt:
      "A small gearbox to turn by hand, 3 : 1, from 3 mm birch: the front plate, both wheels and the lever.",
    draw: gearbox,
  },
  ready: { prompt: "Is it ready to cut?", draw: ready },
  "garden-sign": {
    prompt:
      "A sign for the garden gate from 3 mm birch, 110 cm long: Strawberry Garden, open from May to September.",
    draw: gardenSign,
  },
  "garden-pieces": { prompt: "Yes, split it.", draw: gardenPieces },
  compare: {
    prompt:
      "Engrave this photo on 3 mm birch, 110 mm wide. Show me first how each method looks.",
    draw: compare,
  },
  // Its picture shows the sheet alone, without the words of the agent.
  "compare.de": {
    prompt:
      "Graviere dieses Foto auf 3 mm Birke, 110 mm breit. Zeig mir erst, wie jede Methode aussieht.",
    draw: compare,
  },
  guide: {
    prompt: "Make an assembly guide of it, as a PDF.",
    draw: guide,
  },
  blanks: {
    prompt:
      "I laid the key fobs on the board of the O1. Print our mountains and the name on each of them.",
    draw: blanks,
  },
  variants: {
    prompt:
      "A sign for the door of our reading room, from 3 mm birch, with *quiet, please* on it. Show me three drafts.",
    draw: variants,
  },
  wheels: {
    prompt:
      "Wheels of module 2 with 72, 60, 48, 36, 30 and 24 teeth, from what is left of the 3 mm birch on the bed.",
    draw: wheels,
  },
  vinyl: {
    prompt:
      "The sign of our hiking crew for the door of the hut, in vinyl of three colours for the C1: the sun, the ridge and the name.",
    draw: vinyl,
  },
  stickers: {
    prompt:
      "A sheet of round stickers for the C1 for our hiking crew North Ridge: mountains at sunset, a wood in front, the name round it. Each with a tab to peel it.",
    draw: stickers,
  },
  papercraft: {
    prompt:
      "Make this lampshade of paper on the C1, each face in its colour, and as large as the mat takes it.",
    draw: papercraft,
  },
  "flat-parts": {
    prompt:
      "I built this birdhouse as a 3D model. Make it from 3 mm plywood on the X1.",
    draw: birdhouse,
  },
  "board-kit": {
    prompt:
      "A spice rack from 3 mm poplar for 8 jars, 48 mm wide and 95 mm high, on two shelves, to hang up. SPICES on its upper rail.",
    draw: rack,
  },
  crystal: {
    prompt:
      "An armillary sphere inside a K9 crystal of 50 × 80 × 50 mm, with 50° N below it.",
    draw: crystal,
  },
  lantern: {
    prompt:
      "A lantern of 124 × 124 × 190 mm from 3 mm walnut, its walls a lattice of stars, and a picture of it for my shop.",
    draw: lantern,
  },
  series: {
    prompt:
      "Key rings of 3 mm acrylic for the 40 people of our makerspace, each with their name, nested on the X1. What does the sheet cost?",
    draw: series,
  },
};
