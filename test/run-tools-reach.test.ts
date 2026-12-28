/**
 * Which tools leave something that run_tools couldn't take back, or wait for someone,
 * read from their code: each that reaches such a part of the app, itself or through the
 * functions of the main process that it calls, is refused inside run_tools or has its
 * reason here not to be. A new part of the workspace needs its line in LASTING, or the
 * types don't fit, and a new tool that uses one shows here without anyone listing it.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  REFUSED,
  REFUSED_WITH,
  refusedWith,
  runTools,
} from "../src/main/mcp/run-tools.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import {
  isToolImage,
  type Tool,
  type Workspace,
} from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/**
 * How the code of a tool shows that it uses a part of the workspace in a way that lasts
 * beyond the history or waits for the user, a machine or a model for minutes; null for a
 * part that only reads, computes or shows.
 */
const LASTING: Readonly<Record<keyof Workspace, RegExp | null>> = {
  history: null,
  client: null,
  changed: null,
  drawn: null,
  geometry: null,
  fonts: null,
  picture: null,
  compact: null,
  compare: null,
  stills: null,
  product: null,
  attachment: null,
  // The download of a file, and the sign-in of the user.
  atomm: /\.(keepFile|signIn)\(/,
  // The files of its pages.
  web: /\bweb\.keepFile\(/,
  said: null,
  origin: null,
  chosen: null,
  keep: null,
  generate: /\bgenerate\b/,
  startWrap: /\bstartWrap\b/,
  preview: null,
  nameOf: null,
  named: null,
  nameLists: /\bnameLists\b/,
  pictureJobs: /\bpictureJobs\b/,
  pictureDefaults: null,
  styleSmall: null,
  // Only the results, which the user gives in the window.
  deviceTests: null,
  rates: null,
  quoteRates: null,
  offerQuote: /\bofferQuote\b/,
  workshop: null,
  // Only the bytes of a page, which offerFile puts into the chat.
  printPaper: null,
  machines: null,
  bedCell: null,
  modules: /\bmodules\.set\(/,
  bedView: /\bbedView\.set\(/,
  keepMachines: /\bkeepMachines\b/,
  view: null,
  saveProject: /\bsaveProject\b/,
  saveSvg: /\bsaveSvg\(/,
  offerFile: /\bofferFile\b/,
  openInXtool: /\bopenInXtool\b/,
  decodePicture: null,
  shownPlate: null,
  // Which plate the window shows is no part of the user's work.
  showPlate: null,
  saveXtool: /\bsaveXtool\b/,
  offerGuide: /\bofferGuide\b/,
  offerModel: /\bofferModel\b/,
  showCrystal: null,
  noteProgress: /\bnoteProgress\b/,
  guides: null,
  laser: /\bpairedLaser\(/,
  solidcraft: /\bsolidcraftJob\(|\bwaitForSolidcraft\(|\.solidcraft\b/,
  confirmMove: /\bconfirmMove\b/,
  confirmDelete: /\baskToDelete\(/,
  scanProgress: null,
  liveView: /\bliveView\b/,
  openStep: /\bopenStep\b/,
  deviceOffsets: /\boffsets\.set\(/,
  openOffsetTest: /\bopenOffsetTest\b/,
  cutter: null,
  printer: null,
  progress: null,
  nesting: null,
  papercraft: null,
  icons: null,
  // A change of the shelf, not a look into it.
  blanks: /\bblanks[^;]*\.save\(|\bblanksOf\(\w+\)\.remove\(/,
  stock: /\bstock\.save\(|\bstockOf\(\w+\)\.remove\(|\bkeepBooked\(/,
  templates: /\.save\(\{?\s*name\b|\btemplates[^;]*\.save\(/,
  work: null,
  // A change of the library, not a look into it.
  materials: /\b(changingLibrary|keptRubber)\(/,
  // What the user said of a job, not a look into it.
  results: /\bresults\.(add|keep|remove)\(/,
  // A change of the list of orders, not a look into it.
  orders: /\borders\.book\.(add|change|remove|ran|again)\(/,
  depthModel: null,
  pictureModel: null,
  showDepth: null,
  upscaleModel: /\bupscaleModel\b/,
  image3d: /\bimage3d\b/,
  readText: /\breadText\b/,
  ppi: null,
  emptied: null,
  drawing: null,
  signal: null,
};

/** The tools that reach such a part only with some arguments, which refusedWith refuses, and one that does without. */
const BY_ARGUMENTS: Readonly<
  Record<string, { refused: object[]; taken: object }>
> = {
  add_3d_model: {
    refused: [{ picture: "photo" }, { file: "C:\\chat\\Dog.JPG" }],
    taken: { file: "/chat/dog.stl" },
  },
  add_iron_on_template: { refused: [{}], taken: { guide: false } },
  assemble_parts: { refused: [{ solidcraft: true }], taken: {} },
  export_svg: { refused: [{ save: true }], taken: {} },
  fetch_o1_scan: { refused: [{ start: true }], taken: {} },
  make_depth_map: {
    refused: [{ method: "picture-model" }],
    taken: { method: "local" },
  },
  make_flat_parts: {
    refused: [{ solidcraft: true }],
    taken: { file: "/chat/shelf.stl" },
  },
  quote_price: { refused: [{ pdf: true }], taken: { count: 2 } },
  set_bed_photo: {
    refused: [{ shown: false }, { found: true }],
    taken: { kept: true },
  },
  unfold_model: {
    refused: [{ picture: "photo" }, { solidcraft: true }],
    taken: { shape: "box" },
  },
  vectorize_picture: {
    refused: [{ prepare: "silhouette" }, { saveSvg: true }],
    taken: { prepare: "none" },
  },
};

/** The tools that run_tools takes although they reach such a part, each with why. */
const TAKEN: Readonly<Record<string, string>> = {
  assemble_parts:
    "the entry in the chat opens the design as it stands, and the assembly is a step",
  insert_template:
    "the picture of a name that it has drawn finds its design gone where a later call fails, and changes nothing",
  lay_out_names:
    "the list that it lays out stays as it is, and the pieces are a step",
  make_board_kit:
    "it makes its own boards, and never asks SolidCraft for a body as make_flat_parts does",
  read_web_page:
    "a file that it keeps is one of the chat, as a picture that a tool shows, and changes nothing",
  note_progress:
    "a note takes the place of the one before, and comes as a limit runs short, when a round more is dear",
};

const main = path.join(import.meta.dirname, "..", "src", "main");

/** The code of a file without its comments and texts, but what a template puts in. */
const codeOf = (text: string) =>
  text.replace(
    /\/\*[\s\S]*?\*\/|\/\/.*$|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/gm,
    (part) => (part.match(/\$\{[^}]*\}/g) ?? []).join(" "),
  );

/** The functions of the main process by their names, and the `run` of each tool. */
function sources() {
  const functions = new Map<string, string>();
  const runs = new Map<string, string>();
  const files = [main, path.join(main, "mcp")].flatMap((folder) =>
    readdirSync(folder)
      .filter((name) => name.endsWith(".ts"))
      // The app itself gives the tools these parts and calls none of them.
      .filter((name) => !["app.ts", "index.ts", "project.ts"].includes(name))
      .map((name) => path.join(folder, name)),
  );
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const found of text.matchAll(
      /^(?:export )?(?:async )?function (\w+)[\s\S]*?^}/gm,
    )) {
      functions.set(found[1] as string, codeOf(found[0]));
    }
    const tools = [...text.matchAll(/^ {4,6}name: "(\w+)",\n +title:/gm)];
    tools.forEach((found, at) => {
      const own = text.slice(found.index, tools[at + 1]?.index);
      const run = own.slice(own.search(/^ {4,6}run:/m));
      // The last tool of a list ends with the list.
      const end = run.search(/^ {0,2}\];$/m);
      runs.set(found[1] as string, codeOf(end < 0 ? run : run.slice(0, end)));
    });
  }
  return { functions, runs };
}

/** The code that a tool runs: its own, and that of each function of the main process that it calls. */
function reached(
  run: string,
  functions: ReadonlyMap<string, string>,
): readonly string[] {
  const seen = new Set<string>();
  const left = [run];
  for (let code = left.pop(); code !== undefined; code = left.pop()) {
    if (seen.has(code)) {
      continue;
    }
    seen.add(code);
    for (const [name] of code.matchAll(/\b\w+(?=[(,)<])/g)) {
      const called = functions.get(name);
      if (called) {
        left.push(called);
      }
    }
  }
  return [...seen];
}

describe("what run_tools can't take back", () => {
  const { functions, runs } = sources();
  /** The parts of the workspace that last which each tool reaches. */
  const lasting = new Map(
    [...runs].map(([name, run]) => {
      const code = reached(run, functions);
      return [
        name,
        Object.entries(LASTING).flatMap(([part, shows]) =>
          shows && code.some((each) => shows.test(each)) ? [part] : [],
        ),
      ] as const;
    }),
  );

  it("is found in the code of every tool", () => {
    assert.deepEqual(
      [...runs.keys()].sort(),
      TOOLS.map((tool) => tool.name).sort(),
    );
    // Some that must show, so that the search itself is known to find them.
    assert.deepEqual(lasting.get("export_file"), ["offerFile"]);
    assert.deepEqual(lasting.get("render_product"), ["offerFile"]);
    assert.ok(lasting.get("add_3d_model")?.includes("image3d"));
    assert.deepEqual(lasting.get("place_parts"), []);
    for (const [part, shows] of Object.entries(LASTING)) {
      assert.ok(
        shows === null || [...lasting.values()].flat().includes(part),
        `no tool shows ${part}`,
      );
    }
  });

  it("is refused inside it, always or by the arguments, or has its reason", () => {
    const open = [...lasting].filter(
      ([name, parts]) =>
        parts.length > 0 &&
        !(name in REFUSED || name in BY_ARGUMENTS || name in TAKEN),
    );
    assert.deepEqual(open, []);
    for (const [name, { refused, taken }] of Object.entries(BY_ARGUMENTS)) {
      for (const args of refused) {
        assert.match(
          refusedWith(name, args as Record<string, unknown>) ?? "",
          /call it on its own/,
          `${name} ${JSON.stringify(args)}`,
        );
      }
      assert.equal(
        refusedWith(name, taken as Record<string, unknown>),
        null,
        name,
      );
      assert.match(REFUSED_WITH, new RegExp(`\\b${name}\\b`));
    }
    for (const name of Object.keys(TAKEN)) {
      assert.ok(lasting.get(name)?.length, `${name} needs no reason any more`);
    }
  });

  it("leaves the offset between two devices as it was where a later call would fail", async () => {
    const kept: unknown[] = [];
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
      deviceOffsets: { get: () => ({}), set: (offsets) => kept.push(offsets) },
    };
    await assert.rejects(
      runTools(
        space,
        {
          label: "Measure and draw",
          calls: [
            {
              tool: "measure_device_offset",
              args: { pair: "o1>x1", groupX: 3, groupY: 5 },
            },
            { tool: "update_object", args: { id: "None", stroke: "#000000" } },
          ],
        },
        TOOLS as readonly Tool[],
        isToolImage,
      ),
      /measure_device_offset, can't run inside run_tools: it changes a setting[^.]*\. Nothing ran/,
    );
    assert.deepEqual(kept, []);
  });
});
