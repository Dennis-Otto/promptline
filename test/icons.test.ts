import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { iconLibrary } from "../src/main/icons.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  iconGridHtml,
  iconSheetHtml,
  iconSvg,
  readIconSize,
} from "../src/renderer/icon-sheet.ts";
import { History } from "../src/shared/document/history.ts";
import {
  absoluteStart,
  GERMAN_WORDS,
  ICON_SIZE,
  type Icon,
  type IconGeometry,
  type IconNode,
  iconEdit,
  iconPaths,
  iconsFrom,
  MAX_ICON_RESULTS,
  POPULAR_ICONS,
  searchIcons,
} from "../src/shared/document/icons.ts";
import {
  type Bounds,
  boxOfIds,
  boxReport,
} from "../src/shared/document/measure.ts";
import { DocumentError } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  parsePath,
  transformedPath,
} from "../src/shared/document/path-data.ts";
import { plateLeft, plateTop } from "../src/shared/document/plates.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";

/** The whole set of Lucide, as the build writes it into icons.json. */
function lucide(): Icon[] {
  const read = (file: string) =>
    JSON.parse(
      readFileSync(
        new URL(`../node_modules/lucide-static/${file}`, import.meta.url),
        "utf8",
      ),
    );
  const nodes: Record<string, IconNode[]> = read("icon-nodes.json");
  const tags: Record<string, string[]> = read("tags.json");
  return iconsFrom(
    Object.entries(nodes).map(([name, each]) => [name, tags[name], each]),
  );
}
const icons = lucide();
const named = (name: string) => {
  const icon = icons.find((each) => each.name === name);
  assert.ok(icon, name);
  return icon;
};

/** A fake of CanvasKit that writes down what it strokes and unites. */
function fakeGeometry(empty = false) {
  const calls: string[] = [];
  const geometry: IconGeometry = {
    stroke: (d, width) => {
      calls.push(`stroke ${width}`);
      return empty ? null : `${d} ~`;
    },
    unite: (a, b) => {
      calls.push("unite");
      return `${a} + ${b}`;
    },
  };
  return { geometry, calls };
}

describe("the icons of the library", () => {
  it("are every icon of Lucide, each with path data that a laser can follow", () => {
    assert.ok(icons.length > 1500);
    for (const icon of icons) {
      const { lines } = iconPaths(icon.nodes);
      assert.ok(lines, icon.name);
      assert.ok(parsePath(lines), icon.name);
      assert.ok(
        transformedPath(lines, [1.25, 0, 0, 1.25, 10, 20]),
        `${icon.name} moves`,
      );
    }
  });

  it("keep each of their paths where it is, so that an icon stays in its box", () => {
    for (const icon of icons) {
      const parts = parsePath(iconPaths(icon.nodes).lines) ?? [];
      const points = parts.flatMap((part) => part.anchors.map((a) => a.at));
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      assert.ok(
        Math.min(...xs) >= -1 &&
          Math.max(...xs) <= 25 &&
          Math.min(...ys) >= -1 &&
          Math.max(...ys) <= 25,
        `${icon.name} stays in its box of 24`,
      );
    }
    // The snowflake of Lucide starts each of its arms with a relative move.
    const snowflake = parsePath(iconPaths(named("snowflake").nodes).lines);
    assert.deepEqual(
      snowflake?.[0]?.anchors.map((a) => a.at),
      [
        [10, 20],
        [8.75, 17.5],
        [6, 18],
      ],
    );
    assert.deepEqual(snowflake?.[2]?.anchors[0]?.at, [14, 20]);
    assert.equal(absoluteStart("m4 10 1.5 2L4 14"), "M4 10 l1.5 2L4 14");
    assert.equal(absoluteStart(" m4,10L4 14"), "M4 10L4 14");
    assert.equal(absoluteStart("m4"), "m4");
    assert.equal(absoluteStart("M4 10 2 2"), "M4 10 2 2");
  });

  it("know the popular motifs and the German words by the names of Lucide", () => {
    for (const name of POPULAR_ICONS) {
      named(name);
    }
    for (const english of Object.values(GERMAN_WORDS)) {
      assert.ok(
        searchIcons(icons, english).length > 0,
        `${english} finds an icon`,
      );
    }
  });

  it("draw circles, ellipses, rectangles, lines and polygons as paths", () => {
    assert.deepEqual(
      iconPaths([
        ["circle", { cx: "12", cy: "12", r: "2", fill: "currentColor" }],
        ["circle", { cx: 1, cy: 1, r: "0" }],
        ["ellipse", { cx: "5", cy: "6", rx: "3", ry: "2", fill: "none" }],
        ["line", { x1: "1", y1: "2", x2: "3", y2: "4" }],
        ["polyline", { points: "1 1, 2 2 3 1" }],
        ["polygon", { points: "0,0 4,0 2,3" }],
        ["polygon", { points: "0,0" }],
        ["polygon", { points: "0,0 x,1" }],
        ["polyline", {}],
        ["path", {}],
        ["text", { x: "1" }],
      ]),
      {
        lines:
          "M10 12 A2 2 0 1 0 14 12 A2 2 0 1 0 10 12 Z " +
          "M2 6 A3 2 0 1 0 8 6 A3 2 0 1 0 2 6 Z " +
          "M1 2 L3 4 M1 1 L2 2 L3 1 M0 0 L4 0 L2 3 Z",
        filled: "M10 12 A2 2 0 1 0 14 12 A2 2 0 1 0 10 12 Z",
      },
    );
  });

  it("round the corners of a rectangle as SVG does, by one radius or both", () => {
    const rect = (attributes: IconNode[1]) =>
      iconPaths([["rect", { x: "2", y: "3", ...attributes }]]).lines;
    assert.equal(
      rect({ width: "10", height: "4" }),
      "M2 3 H12 V7 H2 Z",
      "sharp without a radius",
    );
    assert.equal(rect({ width: "0", height: "4" }), "", "none without a width");
    assert.equal(
      rect({ width: "10", height: "4", rx: "1" }),
      "M3 3 H11 A1 1 0 0 1 12 4 V6 A1 1 0 0 1 11 7 H3 A1 1 0 0 1 2 6 V4 A1 1 0 0 1 3 3 Z",
    );
    assert.equal(
      rect({ width: "10", height: "4", ry: "9" }),
      "M7 3 H7 A5 2 0 0 1 12 5 V5 A5 2 0 0 1 7 7 H7 A5 2 0 0 1 2 5 V5 A5 2 0 0 1 7 3 Z",
      "no more than half a side",
    );
    assert.equal(
      rect({ width: "10", height: "4", rx: "nan" }),
      "M2 3 H12 V7 H2 Z",
      "a radius that is no number counts as none",
    );
  });

  it("read only well-formed entries of icons.json", () => {
    assert.deepEqual(iconsFrom({ heart: [] }), []);
    assert.deepEqual(
      iconsFrom([
        ["dot", ["point", 3], [["circle", { r: "1" }]]],
        ["bad", [], [["circle", null]]],
        ["worse", [], [[1, {}]]],
        ["worst", [], ["circle"]],
        [7, [], []],
        ["no-tags", "dot", []],
        ["no-nodes", [], {}],
        "heart",
      ]),
      [{ name: "dot", tags: ["point"], nodes: [["circle", { r: "1" }]] }],
    );
  });
});

describe("a search for icons", () => {
  it("finds an icon by its name first, then by its tags", () => {
    assert.equal(searchIcons(icons, "heart")[0]?.name, "heart");
    assert.equal(searchIcons(icons, "  Heart ")[0]?.name, "heart");
    const loved = searchIcons(icons, "love").map((each) => each.name);
    assert.ok(loved.includes("heart"));
    assert.ok(
      searchIcons(icons, "arrow down").every(
        (each) =>
          `${each.name} ${each.tags.join(" ")}`.includes("arrow") &&
          `${each.name} ${each.tags.join(" ")}`.includes("down"),
      ),
      "every word counts",
    );
    assert.deepEqual(searchIcons(icons, "zzzqqq"), []);
    // Where no icon fits every word, those that fit some, the most first.
    const tree = searchIcons(icons, "christmas tree").map((each) => each.name);
    assert.ok(tree.length > 0);
    assert.ok(tree.some((name) => name.startsWith("tree")));
    assert.equal(searchIcons(icons, "Herz zzzqqq")[0]?.name, "heart");
  });

  it("understands German words for common motifs, also as they are typed", () => {
    assert.equal(searchIcons(icons, "Herz")[0]?.name, "heart");
    assert.equal(searchIcons(icons, "Ster")[0]?.name, "star");
    assert.match(searchIcons(icons, "baum")[0]?.name ?? "", /^tree/);
    assert.equal(searchIcons(icons, "Fahrrad")[0]?.name, "person-cycling");
    assert.ok(searchIcons(icons, "he").length > 0, "two letters stay English");
  });

  it("ranks a whole name, its first word, one of its words, a part, then the tags", () => {
    const fake = (name: string, tags: string[] = []): Icon => ({
      name,
      tags,
      nodes: [],
    });
    const library = [
      fake("bell-ring"),
      fake("ring"),
      fake("ringing"),
      fake("spring"),
      fake("tag", ["ring"]),
      fake("tags", ["ringed"]),
      fake("other", ["earring"]),
      fake("ring-off"),
      fake("none"),
    ];
    assert.deepEqual(
      searchIcons(library, "ring").map((each) => each.name),
      [
        "ring",
        "ring-off",
        "bell-ring",
        "spring",
        "ringing",
        "tag",
        "tags",
        "other",
      ],
    );
    assert.deepEqual(
      searchIcons(library, "ring", 2).map((each) => each.name),
      ["ring", "ring-off"],
    );
    assert.equal(searchIcons(library, "ring", -1).length, 0);
  });

  it("shows the popular icons first without words, then the rest by name", () => {
    const all = searchIcons(icons, "", Number.POSITIVE_INFINITY);
    assert.equal(all.length, MAX_ICON_RESULTS);
    assert.deepEqual(
      all.slice(0, POPULAR_ICONS.length).map((each) => each.name),
      POPULAR_ICONS,
    );
    const rest = all.slice(POPULAR_ICONS.length).map((each) => each.name);
    assert.deepEqual(
      rest,
      [...rest].sort((one, two) => one.localeCompare(two)),
    );
  });
});

describe("an icon in the drawing", () => {
  const welcome = welcomeDocument();

  it("is the area that its lines cover, filled, at its size in mm", () => {
    const { geometry, calls } = fakeGeometry();
    const edit = iconEdit(
      welcome,
      named("circle-dot"),
      { x: 10, y: 20, size: 48 },
      geometry,
    );
    assert.ok(edit);
    assert.equal(edit.label, "Add the icon circle-dot");
    assert.deepEqual(
      calls,
      ["stroke 4"],
      "lines 2 of 24 wide, at twice the size",
    );
    const document = applyAll(welcome, edit.operations).document;
    const icon = document.objects[edit.id];
    assert.equal(icon?.kind, "path");
    assert.equal(icon?.name, "circle-dot");
    assert.deepEqual(icon?.style, {
      fill: "#000000",
      stroke: null,
      strokeWidth: 0,
    });
    assert.ok(
      icon?.kind === "path" && icon.d.startsWith("M 32 44 C"),
      "the dot of radius 1 at 12, 12 lies at 10 + 24 − 2 and 20 + 24",
    );
    assert.deepEqual(
      document.layers.find((each) => each.objects.includes(edit.id))?.id,
      "engrave",
      "on the top layer that isn't locked",
    );
  });

  it("unites the filled parts with its lines, on the layer and with the name given", () => {
    const { geometry, calls } = fakeGeometry();
    const dot: Icon = {
      name: "dot",
      tags: [],
      nodes: [
        ["circle", { cx: "12", cy: "12", r: "10" }],
        ["circle", { cx: "12", cy: "12", r: "2", fill: "currentColor" }],
      ],
    };
    const first = iconEdit(
      welcome,
      dot,
      { x: 0, y: 0, size: ICON_SIZE, layer: "layer-1", name: "Muster" },
      geometry,
    );
    assert.ok(first);
    assert.deepEqual(calls, ["stroke 2.5", "unite"]);
    const once = applyAll(welcome, first.operations).document;
    assert.deepEqual(once.layers[0]?.objects.at(-1), first.id);
    assert.equal(once.objects[first.id]?.name, "Muster");
    const second = iconEdit(
      once,
      dot,
      { x: 0, y: 0, size: 30, name: "Muster" },
      geometry,
    );
    assert.ok(second);
    const twice = applyAll(once, second.operations).document;
    assert.equal(
      twice.objects[second.id]?.name,
      "Muster 2",
      "a name of its own",
    );
  });

  it("leaves nothing where nothing of it is left, and refuses a size or a layer that isn't there", () => {
    assert.equal(
      iconEdit(
        welcome,
        named("heart"),
        { x: 0, y: 0, size: 30 },
        fakeGeometry(true).geometry,
      ),
      null,
    );
    assert.equal(
      iconEdit(
        welcome,
        { name: "nothing", nodes: [["path", { d: "not a path" }]] },
        { x: 0, y: 0, size: 30 },
        fakeGeometry().geometry,
      ),
      null,
    );
    assert.throws(
      () =>
        iconEdit(
          welcome,
          named("heart"),
          { x: 0, y: 0, size: 0 },
          fakeGeometry().geometry,
        ),
      /positive number of mm/,
    );
    assert.throws(
      () =>
        iconEdit(
          welcome,
          named("heart"),
          { x: 0, y: 0, size: 30, layer: "missing" },
          fakeGeometry().geometry,
        ),
      /no layer missing/,
    );
    const locked = applyAll(
      welcome,
      welcome.layers.map((layer) => ({
        type: "update-layer" as const,
        id: layer.id,
        patch: { locked: true },
      })),
    ).document;
    assert.throws(
      () =>
        iconEdit(
          locked,
          named("heart"),
          { x: 0, y: 0, size: 30 },
          fakeGeometry().geometry,
        ),
      /Every layer is locked/,
    );
  });
});

describe("the sheet of the icons", () => {
  it("asks for words, the size and the layer, in the language", () => {
    const html = iconSheetHtml(
      "de",
      [
        { id: "layer-1", name: "Schneiden" },
        { id: "engrave", name: "Gravieren <1>" },
      ],
      "engrave",
    );
    assert.match(html, /placeholder="Herz, Baum, Stern …"/);
    assert.match(html, /<span>Größe<\/span>.*value="30"/);
    assert.match(
      html,
      /<option value="layer-1">Schneiden<\/option><option value="engrave" selected>Gravieren &lt;1&gt;<\/option>/,
    );
    assert.match(html, /Die Icons werden geladen …/);
    assert.match(html, /Icons von Lucide, ISC-Lizenz/);
    assert.match(iconSheetHtml("en", [], undefined), /Heart, tree, star…/);
  });

  it("shows each icon as Lucide draws it, a button by its name, or says that none fits", () => {
    const heart = named("heart");
    const grid = iconGridHtml([heart, named("circle-dot")], "herz", "de");
    assert.match(
      grid,
      /^<button type="button" data-icon="heart" title="heart" aria-label="heart"><svg viewBox="0 0 24 24"[^>]*stroke="currentColor"[^>]*><path d="M2 9.5a5.5/,
    );
    assert.match(grid, /<circle cx="12" cy="12" r="1"\/>/);
    // Only the elements and the attributes that icons have, their values escaped.
    assert.equal(
      iconSvg({
        nodes: [
          ["circle", { r: 2, fill: "currentColor", onload: "x" }],
          ["path", { d: '"><script>' }],
          ["script", {}],
        ],
      }).replace(/^<svg[^>]*>/, ""),
      '<circle r="2" fill="currentColor"/><path d="&quot;&gt;&lt;script&gt;"/></svg>',
    );
    assert.equal(
      iconGridHtml([], " Einhorn ", "de"),
      '<p class="icon-note">Kein Icon passt zu „Einhorn“.</p>',
    );
  });

  it("reads the size in mm, or says what it takes", () => {
    assert.equal(readIconSize("25,5", "de"), 25.5);
    assert.equal(readIconSize("1000", "en"), 1000);
    assert.match(String(readIconSize("0", "de")), /über 0 mm/);
    assert.match(String(readIconSize("1001", "en")), /at most 1000 mm/);
    assert.match(String(readIconSize("groß", "en")), /above 0 mm/);
  });
});

describe("the icons in the main process", () => {
  it("are read once, and again after a file that couldn't be read", async () => {
    const reads: string[] = [];
    let text = "not json";
    const library = iconLibrary("icons.json", async (file) => {
      reads.push(file);
      return text;
    });
    assert.deepEqual(await library(), []);
    text = JSON.stringify([["heart", ["love"], named("heart").nodes]]);
    assert.equal((await library())[0]?.name, "heart");
    await library();
    assert.deepEqual(reads, ["icons.json", "icons.json"]);
    const missing = iconLibrary(
      fileURLToPath(new URL("./fixtures/missing-icons.json", import.meta.url)),
    );
    assert.deepEqual(await missing(), []);
  });
});

describe("the icons in the chat", () => {
  /** A workspace whose window puts an icon in as the page does, with a fake of CanvasKit. */
  function workspace(library: readonly Icon[] | null = icons, shown = 0) {
    const history = new History(
      applyAll(welcomeDocument(), [{ type: "set-plates", plates: shown + 1 }])
        .document,
    );
    const asked: GeometryRequest[] = [];
    const space: Workspace = {
      history,
      client: "Test",
      changed: () => {},
      icons: library ? async () => library : undefined,
      shownPlate: () => shown,
      geometry: async (request, document) => {
        asked.push(request);
        if (request.kind !== "icon") {
          return null;
        }
        const edit = iconEdit(
          document,
          request.icon,
          request.place,
          fakeGeometry().geometry,
        );
        return edit && { label: edit.label, operations: edit.operations };
      },
    };
    const call = async (name: string, args: Record<string, unknown>) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return tool.run(space, args as never);
    };
    return { history, asked, call };
  }

  it("finds icons by words, the popular ones without", async () => {
    const { call } = workspace();
    const found = (await call("search_icons", { query: "Herz", limit: 3 })) as {
      icons: { name: string; tags: string[] }[];
    };
    assert.equal(found.icons.length, 3);
    assert.equal(found.icons[0]?.name, "heart");
    assert.ok(found.icons[0]?.tags.includes("love"));
    const popular = (await call("search_icons", { query: "" })) as {
      icons: { name: string }[];
    };
    assert.equal(popular.icons.length, 20);
    assert.equal(popular.icons[0]?.name, "heart");
  });

  it("puts one in by its name or a word, in the middle of the artboard, as one step of the agent", async () => {
    const { history, asked, call } = workspace();
    assert.deepEqual(await call("add_icon", { name: "Herz" }), {
      id: "path-1",
      icon: "heart",
      plate: 1,
      box: boxReport(boxOfIds(history.document, ["path-1"]) as Bounds),
    });
    assert.deepEqual(asked[0]?.kind === "icon" && asked[0].place, {
      x: 135,
      y: 85,
      size: 30,
      layer: "engrave",
    });
    assert.equal(history.document.objects["path-1"]?.name, "heart");
    assert.equal(history.steps.at(-1)?.author.kind, "agent");
    await call("add_icon", {
      name: "star",
      x: 5,
      y: 6,
      size: 12,
      layer: "layer-1",
    });
    assert.deepEqual(asked[1]?.kind === "icon" && asked[1].place, {
      x: 5,
      y: 6,
      size: 12,
      layer: "layer-1",
    });
    assert.ok(history.document.layers[0]?.objects.includes("path-2"));
    // icon is the icon, name the name of the object.
    await call("add_icon", { icon: "heart", name: "Herz innen" });
    assert.deepEqual(asked[2]?.kind === "icon" && asked[2].place, {
      x: 135,
      y: 85,
      size: 30,
      layer: "engrave",
      name: "Herz innen",
    });
    assert.equal(history.document.objects["path-3"]?.name, "Herz innen");
  });

  it("puts one in the middle of the plate that the window shows", async () => {
    const { history, asked, call } = workspace(icons, 2);
    await call("add_icon", { name: "heart" });
    assert.deepEqual(asked[0]?.kind === "icon" && asked[0].place, {
      x: plateLeft(history.document, 2) + 135,
      y: plateTop(history.document, 2) + 85,
      size: 30,
      layer: "engrave",
    });
  });

  it("places one by x and y from the corner of the plate shown, or of one by its number or name", async () => {
    const { history, asked, call } = workspace(icons, 2);
    const shown = (await call("add_icon", {
      icon: "heart",
      x: 10,
      y: 20,
      size: 8,
    })) as { plate: number };
    assert.equal(shown.plate, 3);
    assert.deepEqual(asked[0]?.kind === "icon" && asked[0].place, {
      x: plateLeft(history.document, 2) + 10,
      y: plateTop(history.document, 2) + 20,
      size: 8,
      layer: "engrave",
    });
    await call("name_plate", { plate: 2, name: "Deckel" });
    const named = (await call("add_icon", {
      icon: "star",
      plate: "deckel",
      x: 4,
      y: 5,
    })) as { plate: number };
    assert.equal(named.plate, 2);
    assert.deepEqual(asked[1]?.kind === "icon" && asked[1].place, {
      x: plateLeft(history.document, 1) + 4,
      y: plateTop(history.document, 1) + 5,
      size: 30,
      layer: "engrave",
    });
    await call("add_icon", { icon: "star", plate: 1 });
    assert.deepEqual(asked[2]?.kind === "icon" && asked[2].place, {
      x: 135,
      y: 85,
      size: 30,
      layer: "engrave",
    });
    await assert.rejects(
      call("add_icon", { icon: "star", plate: 9 }),
      /There is no plate 9/,
    );
  });

  it("says why where no icon fits, the layer is missing or the window is closed", async () => {
    const { call } = workspace();
    await assert.rejects(
      call("add_icon", { name: "zzzqqq" }),
      /No icon fits "zzzqqq"/,
    );
    await assert.rejects(call("add_icon", {}), /Give icon/);
    await assert.rejects(
      call("add_icon", { name: "heart", layer: "gone" }),
      /no layer gone/,
    );
    await assert.rejects(
      workspace(null).call("search_icons", { query: "heart" }),
      /brings the icons/,
    );
    await assert.rejects(
      workspace([]).call("add_icon", { name: "heart" }),
      DocumentError,
    );
  });
});
