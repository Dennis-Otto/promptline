// A stand-in for Claude Code in the pictures of scripts/screenshots.sh: the chat starts
// it as it starts `claude`, with the same arguments, and it answers each message as
// Claude Code does, in lines of stream-json on stdout, while it draws with the real
// tools of Promptline over the MCP server that --mcp-config names. Its steps are
// written down below, a scene for each message that test/pictures/pictures.mjs types,
// so that every picture shows the same drawing. It never reaches a model.

import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { drawSample } from "../../src/main/sample.ts";

const SERVER = "promptline";
/** How long the agent seems to think before each step, in ms. */
const PACE = Number(process.env.PROMPTLINE_DEMO_PACE ?? 320);

const argument = (name) => {
  const at = process.argv.indexOf(name);
  return at === -1 ? undefined : process.argv[at + 1];
};

const config = JSON.parse(readFileSync(argument("--mcp-config"), "utf8"));
const server = config.mcpServers[SERVER];
const client = new Client({ name: "promptline-demo", version: "1.0.0" });
await client.connect(
  new StreamableHTTPClientTransport(new URL(server.url), {
    requestInit: { headers: server.headers },
  }),
);

const session = "demo-session";
let calls = 0;

function emit(event) {
  process.stdout.write(
    `${JSON.stringify({ ...event, session_id: session })}\n`,
  );
}

const pause = (ms = PACE) => new Promise((done) => setTimeout(done, ms));

/**
 * The folder in which test/pictures/pictures.mjs takes each step: the agent names the
 * step that the chat shows now in step.json and waits for its ack-<step>, so that
 * every recording has the same frames. Without it, the agent keeps the pace of a
 * person.
 */
const SYNC = process.env.PROMPTLINE_DEMO_SYNC;
let steps = 0;

/** Waits until the step that the chat shows has been photographed. */
async function shown(kind, id) {
  if (!SYNC) {
    await pause(kind === "text" ? PACE * 2 : PACE);
    return;
  }
  steps += 1;
  const file = path.join(SYNC, "step.json");
  writeFileSync(`${file}.tmp`, JSON.stringify({ step: steps, kind, id }));
  renameSync(`${file}.tmp`, file);
  while (!existsSync(path.join(SYNC, `ack-${steps}`))) {
    await pause(10);
  }
}

/** A message of the agent in the chat. */
async function say(text) {
  emit({ type: "assistant", message: { content: [{ type: "text", text }] } });
  await shown("text");
}

/** One tool of Promptline, called for real; its answer as JSON, if it gives one. */
async function call(name, input = {}) {
  calls += 1;
  const id = `demo-${calls}`;
  emit({
    type: "assistant",
    message: {
      content: [
        { type: "tool_use", id, name: `mcp__${SERVER}__${name}`, input },
      ],
    },
  });
  const result = await client.callTool({ name, arguments: input });
  const text = (result.content ?? [])
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
  emit({
    type: "user",
    message: {
      content: [
        {
          type: "tool_result",
          tool_use_id: id,
          is_error: result.isError === true,
          content: [{ type: "text", text: text || "done" }],
        },
      ],
    },
  });
  if (result.isError) {
    throw new Error(`${name} failed: ${text}`);
  }
  await shown("tool", id);
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

/**
 * The kit of an astronomical clock, the sample project, made step by step as
 * src/main/sample.ts makes it, with what the agent says between the steps.
 */
async function clock(german) {
  const notes = german
    ? {
        Modul:
          "Erst die Parameter, denen die Teile folgen: das Modul der Zähne, der Durchmesser der Achsen und die Stärke des Sperrholzes.",
        Zifferblatt:
          "Das Zifferblatt, 300 mm, mit vier Haltestegen im Bogen und der Bohrung seiner Achse.",
        Tag: "Tag, Dämmerung und Nacht des Himmels über 50° Nord, in Graustufen graviert: unter dem Horizont dunkler, unter der Dämmerungslinie, 18° tiefer, am dunkelsten.",
        Höhenkreise:
          "Die Platte eines Astrolabiums in stereografischer Projektion: Höhenkreise alle 5°, Azimutbögen alle 15° über dem Horizont, die Dämmerungslinie gestrichelt, alles geritzt.",
        Horizont:
          "Graviert: der Horizont, die Wendekreise und der Äquator, und der Ring der zweimal zwölf Stunden mit seinen Vierteln.",
        "Rad 80":
          "Das Räderwerk: Evolventenräder mit Modul 1,5, jedes so gedreht, dass seine Zähne in den Lücken des vorigen stehen, mit 0,8 mm Spiel; die großen mit geschwungenen Speichen.",
        Hemmungsrad: "Ein Graham-Hemmungsrad mit dreißig Zähnen.",
        Pendel: "Das Pendel, auf seiner Linse der Name und das Jahr.",
        Sonnenzeiger:
          "Die Zeiger von Sonne und Mond, Ring, Blatt und Scheibe in je einer Kontur.",
        Mondphasenscheibe:
          "Und die Mondphasenscheibe: sechzig feine Zähne, zwei Monde in Graustufen, Sterne dazwischen.",
      }
    : {
        Module:
          "First the parameters that the parts follow: the module of the teeth, the diameter of the arbors and the thickness of the plywood.",
        Dial: "The dial, 300 mm, held in the sheet by four tabs, with the bore of its arbor.",
        Day: "Day, twilight and night of the sky at 50° north, engraved in greys: darker below the horizon, darkest below the line of twilight, 18° lower.",
        "Circles of altitude":
          "The plate of an astrolabe by the stereographic projection: circles of equal altitude every 5°, vertical circles every 15° above the horizon, the line of twilight in dashes, all scored.",
        Horizon:
          "Engraved: the horizon, the tropics and the equator, and the ring of twice twelve hours with its quarters.",
        "Wheel 80":
          "The train: involute wheels of module 1.5, each turned so that its teeth stand in the gaps of the one before, with 0.8 mm of play; the large ones with curved spokes.",
        "Escape wheel": "A Graham escape wheel with thirty teeth.",
        Pendulum: "The pendulum, the name and the year engraved on its bob.",
        "Sun hand":
          "The hands of the sun and the moon, ring, leaf and disc in one outline each.",
        "Moon phase disc":
          "And the disc of the phases of the moon: sixty fine teeth, two moons in greys and stars between them.",
      };
  await say(
    german
      ? "Der Bausatz einer astronomischen Uhr auf der ganzen Fläche des X1, 615 × 320 mm, aus 3 mm Birke: Teile geschnitten, Ringe und Ziffern graviert, der Himmel geritzt, Tag und Nacht in Graustufen."
      : "The kit of an astronomical clock on the whole working area of the X1, 615 × 320 mm, of 3 mm birch: the parts cut, the rings and numerals engraved, the sky scored, day and night in greys.",
  );
  await drawSample(
    async (name, args) => {
      // Not at the layers, which share some names with the parts.
      const note = name.endsWith("_layer") ? undefined : notes[args.name];
      if (note) {
        delete notes[args.name];
        await say(note);
      }
      return call(name, args);
    },
    german ? "de" : "en",
  );
  await call("check_document");
  await say(
    german
      ? "Fertig und geprüft: jede Kontur zum Schneiden ist geschlossen, die Räder greifen mit Spiel ineinander und berühren sich nirgends, nichts liegt außerhalb des X1, und jede Ebene hat Leistung und Geschwindigkeit für 3 mm Birke. **Datei › In xTool Studio öffnen** übergibt alles so."
      : "Done and checked: every outline to cut is closed, the wheels mesh with play and touch nowhere, nothing lies beyond the X1, and each layer has the power and speed of 3 mm birch. **File › Open in xTool Studio** hands it all over as it is.",
  );
}

/** A box with finger joints whose lid carries an engraved compass rose. */
async function box(german) {
  const title = german ? "Werkzeugkiste" : "Tool box";
  await say(
    german
      ? "Eine Kiste mit Fingerzinken, 160 × 100 × 70 mm außen, aus 4 mm Pappel, mit Deckel, und auf dem Deckel eine Kompassrose."
      : "A box with finger joints, 160 × 100 × 70 mm outside, of 4 mm poplar, with a lid, and a compass rose on the lid.",
  );
  await call("add_finger_box", {
    name: title,
    width: 160,
    depth: 100,
    height: 70,
    thickness: 4,
    lid: true,
    outer: true,
    x: 12,
    y: 12,
    layer: "layer-1",
  });
  await call("set_material", { material: "poplar-4" });
  await say(
    german
      ? "Die Kompassrose: zwei Sterne übereinander, ein Ring, ein Kranz aus 48 Punkten und die Schrift auf einem Bogen, jedes Teil auf die Mitte des Deckels gesetzt."
      : "The compass rose: two stars over each other, a ring, a ring of 48 dots and the words along an arc, each kept on the middle of the lid.",
  );
  const lid = `${title} lid`;
  const rose = [
    {
      kind: "star",
      points: 4,
      outer: 34,
      inner: 6,
      fill: "#000000",
      stroke: null,
    },
    {
      kind: "star",
      points: 8,
      outer: 22,
      inner: 7,
      fill: null,
      stroke: "#000000",
      strokeWidth: 0.6,
    },
    {
      kind: "ellipse",
      radiusX: 40,
      radiusY: 40,
      fill: null,
      stroke: "#000000",
      strokeWidth: 0.8,
    },
    {
      kind: "path",
      d: dots(48, 44, 0.9),
      fill: "#000000",
      stroke: null,
    },
  ];
  for (const part of rose) {
    const made = await call("add_shape", {
      x: 0,
      y: 0,
      layer: "engrave",
      ...part,
    });
    await call("centre_on", { id: made.id, on: lid });
  }
  const words = await call("add_text", {
    text: german ? "WERKSTATT · SEIT 2026" : "WORKSHOP · SINCE 2026",
    x: 0,
    y: 0,
    fontSize: 4.2,
    letterSpacing: 1.2,
    arc: 49,
    layer: "engrave",
  });
  await call("centre_on", { id: words.id, on: lid, dy: -45 });
  await call("nest_objects", { ids: panels(title), margin: 8, gap: 4 });
  await call("check_document");
  await say(
    german
      ? "Sechs Teile, die Zinken um die Schnittbreite von 4 mm Pappel ausgeglichen, auf dem X1 verschachtelt; die Rose folgt der Mitte des Deckels. Die Kiste ist parametrisch: Maße und Stärke lassen sich jederzeit ändern."
      : "Six panels, their fingers made up for the kerf of 4 mm poplar, nested on the X1; the rose follows the middle of the lid. The box is parametric: its sizes and the thickness can change at any time.",
  );
}

/** A ring of dots around the origin, as path data, each a circle in two arcs. */
function dots(count, radius, size) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * 2 * Math.PI;
    const [x, y] = [radius * Math.sin(a), -radius * Math.cos(a)];
    return `M${(x - size).toFixed(2)} ${y.toFixed(2)} A${size} ${size} 0 1 0 ${(x + size).toFixed(2)} ${y.toFixed(2)} A${size} ${size} 0 1 0 ${(x - size).toFixed(2)} ${y.toFixed(2)} Z`;
  }).join(" ");
}

/** The six panels of a box, by their names. */
const panels = (title) =>
  ["bottom", "lid", "front", "back", "left", "right"].map(
    (panel) => `${title} ${panel}`,
  );

/** The same box for thicker plywood: every finger follows. */
async function thicker(german) {
  const title = german ? "Werkzeugkiste" : "Tool box";
  await call("update_box", { group: title, thickness: 6 });
  await call("set_material", { material: "poplar-6" });
  await call("nest_objects", { ids: panels(title), margin: 8, gap: 4 });
  await say(
    german
      ? "Jetzt für 6 mm Pappel: jede Zinke ist mitgewachsen, die Kiste bleibt außen 160 × 100 × 70 mm, und die Rose sitzt weiter mittig auf dem Deckel."
      : "Now for 6 mm poplar: every finger grew with it, the box stays 160 × 100 × 70 mm outside, and the rose still sits in the middle of the lid.",
  );
}

const TEAM = [
  "Anna",
  "Ben",
  "Clara",
  "David",
  "Elif",
  "Finn",
  "Greta",
  "Hannes",
  "Ida",
  "Jonas",
  "Lea",
  "Mats",
  "Nora",
  "Ole",
  "Paula",
  "Quentin",
  "Rosa",
  "Sami",
];

/** Key rings for a team: one design, a copy for each name, side by side on the sheet. */
async function series(german) {
  await say(
    german
      ? `Ein Anhänger als sechseckige Marke aus 3 mm Acryl, dann eine Serie für alle ${TEAM.length} Namen, nebeneinander auf dem X1.`
      : `One key ring as a hexagonal tag of 3 mm acrylic, then a series for all ${TEAM.length} names, side by side on the X1.`,
  );
  await call("set_material", { material: "acrylic-3" });
  const tag = await call("add_shape", {
    kind: "polygon",
    sides: 6,
    radius: 26,
    x: 60,
    y: 60,
    layer: "layer-1",
    fill: null,
    stroke: "#e5484d",
    strokeWidth: 0.4,
  });
  await call("round_corners", { ids: [tag.id], radius: 5 });
  await call("add_shape", {
    kind: "ellipse",
    x: 60,
    y: 42,
    radiusX: 2.5,
    radiusY: 2.5,
    layer: "layer-1",
    fill: null,
    stroke: "#e5484d",
    strokeWidth: 0.4,
  });
  const name = await call("add_text", {
    text: "{Name}",
    x: 40,
    y: 58,
    capHeight: 7,
    layer: "engrave",
  });
  await call("centre_on", { id: name.id, on: tag.id, dy: 4 });
  await call("add_shape", {
    kind: "polygon",
    sides: 6,
    radius: 22,
    x: 60,
    y: 60,
    layer: "engrave",
    fill: null,
    stroke: "#000000",
    strokeWidth: 0.4,
  });
  await call("make_series", { lines: TEAM.join("\n") });
  const price = await call("estimate_price", { quantity: 1 });
  const euro = (value) => `${value.toFixed(2)} €`;
  const minutes = `${Math.floor(price.seconds / 60)} min ${price.seconds % 60} s`;
  const rows = german
    ? [
        ["Material", euro(price.materialEach)],
        [`Laserzeit (${minutes})`, euro(price.laserEach)],
        ["Einrichten", euro(price.setup)],
        [
          `**Gesamt, mit ${price.rates.margin} % Aufschlag**`,
          `**${euro(price.total)}**`,
        ],
        ["Je Anhänger", euro(price.total / TEAM.length)],
      ]
    : [
        ["Material", euro(price.materialEach)],
        [`Laser time (${minutes})`, euro(price.laserEach)],
        ["Setup", euro(price.setup)],
        [
          `**Total, with ${price.rates.margin} % markup**`,
          `**${euro(price.total)}**`,
        ],
        ["Per key ring", euro(price.total / TEAM.length)],
      ];
  const table = rows
    .map(([item, amount]) => `| ${item} | ${amount} |`)
    .join("\n");
  await say(
    german
      ? `${TEAM.length} Anhänger, jeder mit seinem Namen, auf dem X1 verschachtelt. Was die Platte kostet:\n\n| Posten | Betrag |\n| --- | ---: |\n${table}`
      : `${TEAM.length} key rings, each with its name, nested on the X1. What the sheet costs:\n\n| Item | Amount |\n| --- | ---: |\n${table}`,
  );
}

const SCENES = [
  [/clock|uhr/i, clock],
  [/6 mm/i, thicker],
  [/box|kiste/i, box],
  [/key ring|anhänger/i, series],
];

/** What the turns cost so far, as Claude Code adds it up for its session. */
let spent = 0;

async function answer(prompt) {
  emit({ type: "system", subtype: "init" });
  const german = /[äöüß]|\b(ein|eine|für|aus|und)\b/i.test(prompt);
  const scene = SCENES.find(([words]) => words.test(prompt))?.[1];
  try {
    if (scene) {
      await scene(german);
    } else {
      await say(german ? "Erledigt." : "Done.");
    }
    // The same tokens for each turn, so that the row of its cost comes out the same.
    spent += 0.27;
    emit({
      type: "result",
      subtype: "success",
      is_error: false,
      result: "",
      usage: {
        input_tokens: 2140,
        cache_creation_input_tokens: 6200,
        cache_read_input_tokens: 41_800,
        output_tokens: 3350,
      },
      total_cost_usd: spent,
    });
  } catch (error) {
    process.stderr.write(`${error.stack}\n`);
    emit({
      type: "result",
      subtype: "error_during_execution",
      is_error: true,
      result: String(error),
    });
  }
}

/** The words of a message of the chat, a line of stream-json on stdin. */
function promptOf(message) {
  const content = message?.message?.content;
  return Array.isArray(content)
    ? content.map((part) => part.text ?? "").join("")
    : String(content ?? "");
}

let queue = Promise.resolve();
for await (const line of createInterface({ input: process.stdin })) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    continue;
  }
  if (message.type === "control_request") {
    emit({
      type: "control_response",
      response: { request_id: message.request_id, subtype: "success" },
    });
  } else if (message.type === "user") {
    queue = queue.then(() => answer(promptOf(message)));
  }
}
await queue;
await client.close();
