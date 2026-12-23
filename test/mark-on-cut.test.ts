// The marks that a cut runs through by mistake (src/shared/document/mark-on-cut.ts):
// a text or a small shape that reaches over the edge of its part or over a hole, and
// all that crosses a cut on purpose, which is no finding.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainLayout } from "../src/main/font.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { newProblems, reviewPrompt } from "../src/main/review.ts";
import { sampleDocument } from "../src/main/sample.ts";
import { checkListHtml } from "../src/renderer/check-list.ts";
import { checkReport, sourceKeys } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Layer,
  type Process,
} from "../src/shared/document/model.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { textOf } from "../src/shared/i18n.ts";

const LINE = { fill: null, stroke: "#000000", strokeWidth: 0.1 } as const;

/** An object by its place, on the artboard in mm. */
const at = (id: string, x: number, y: number, shape: Record<string, unknown>) =>
  ({
    id,
    name: id,
    style: LINE,
    process: null,
    transform: [1, 0, 0, 1, x, y],
    ...shape,
  }) as unknown as DrawObject;

const rect = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  more = {},
) => at(id, x, y, { kind: "rect", width, height, cornerRadius: 0, ...more });

const circle = (id: string, x: number, y: number, radius: number, more = {}) =>
  at(id, x, y, { kind: "ellipse", radiusX: radius, radiusY: radius, ...more });

const path = (id: string, d: string, more = {}) =>
  at(id, 0, 0, { kind: "path", d, ...more });

/** A line of words, each letter as a box of 2 × 3 mm, 3 mm apart. */
const words = (id: string, x: number, y: number, letters: number, more = {}) =>
  at(id, x, y, {
    kind: "text",
    text: id,
    fontFamily: "Inter",
    fontSize: 4,
    d: Array.from(
      { length: letters },
      (_, k) => `M${k * 3} 0 h2 v3 h-2 Z`,
    ).join(" "),
    ...more,
  });

/** A star of five points about the origin's place. */
const star = (cx: number, cy: number, outer: number, inner: number) =>
  `${Array.from({ length: 10 }, (_, k) => {
    const radius = k % 2 === 0 ? outer : inner;
    const angle = (k / 10) * 2 * Math.PI;
    return `${k === 0 ? "M" : "L"}${cx + radius * Math.sin(angle)} ${cy - radius * Math.cos(angle)}`;
  }).join(" ")} Z`;

/** A drawing on the X1 with what it cuts and what it burns, and what else is given. */
function drawing(
  cut: readonly DrawObject[],
  burnt: readonly DrawObject[],
  {
    process = "engrave-vector" as Process,
    layer = {} as Partial<Layer>,
    cutLayer = {} as Partial<Layer>,
    ...more
  } = {} as Partial<Document> & {
    process?: Process;
    layer?: Partial<Layer>;
    cutLayer?: Partial<Layer>;
  },
): Document {
  const layerOf = (
    id: string,
    kind: Process,
    objects: readonly DrawObject[],
    own: Partial<Layer>,
  ): Layer => ({
    id,
    name: id,
    visible: true,
    locked: false,
    process: kind,
    objects: objects.map((object) => object.id),
    ...own,
  });
  return {
    ...createDocument({ width: 615, height: 320, machine: "x1" }),
    layers: [
      layerOf("cut", "cut", cut, cutLayer),
      layerOf("marks", process, burnt, layer),
    ],
    objects: Object.fromEntries(
      [...cut, ...burnt].map((object) => [object.id, object]),
    ),
    ...more,
  };
}

/** The marks that the check finds on cuts, each with the part or the hole, and where. */
const found = (document: Document) =>
  checkReport(document)
    .findings.filter((finding) => finding.kind === "mark-on-cut")
    .flatMap((finding) =>
      finding.places.map(({ ids, x, y }) => [...ids, x, y]),
    );

/** A sign of 100 × 60 mm with a hole of 4 mm in its corner. */
const SIGN = [rect("sign", 100, 100, 100, 60), circle("hole", 110, 110, 4)];

describe("a mark that a cut runs through", () => {
  it("is a text over the edge of its part, over a hole or too long for it", () => {
    assert.deepEqual(found(drawing(SIGN, [words("clear", 130, 120, 8)])), []);
    // Its last letter reaches 2 mm over the right edge.
    assert.deepEqual(found(drawing(SIGN, [words("edge", 180, 120, 8)])), [
      ["edge", "sign", 203, 120],
    ]);
    assert.deepEqual(found(drawing(SIGN, [words("over", 108, 107, 8)])), [
      ["over", "hole", 110, 110],
    ]);
    // Its last letter far off, so that its middle lies beside the part; words over a
    // line to cut that holds nothing are none.
    assert.deepEqual(
      found(
        drawing(
          [...SIGN, path("flat", "M300 121 h20 Z")],
          [
            words("far", 180, 120, 1, {
              d: `${[0, 3, 6, 9, 12, 15].map((x) => `M${x} 0 h2 v3 h-2 Z`).join(" ")} M60 0 h2 v3 h-2 Z`,
            }),
            words("beside", 298, 120, 8),
          ],
        ),
      ),
      [["far", "sign", 242, 120]],
    );
    // Over both ends, as a name too long for its tag, also scored as single lines.
    const tag = rect("tag", 10, 10, 20, 8);
    assert.deepEqual(
      found(drawing([tag], [words("name", 8, 12, 9)])).map((each) =>
        each.slice(0, 2),
      ),
      [["name", "tag"]],
    );
    assert.deepEqual(
      found(
        drawing([tag], [words("line", 20, 12, 1, { d: "M0 0 h12" })], {
          process: "score",
        }),
      ),
      [["line", "tag", 32, 12]],
    );
  });

  it("is a small closed shape over the edge or a hole, not one along the edge", () => {
    assert.deepEqual(
      found(
        drawing(SIGN, [
          // A ring 3 mm over the edge of its part, and a star clear of all edges.
          circle("ring", 180, 130, 23),
          path("star", star(122, 122, 14, 6)),
          // An outline along the edge touches it, a hair over.
          rect("frame", 100, 100, 99.8, 60.2),
          circle("inside", 150, 130, 10),
        ]),
      ).map((each) => each.slice(0, 2)),
      [["ring", "sign"]],
    );
    assert.deepEqual(
      found(
        drawing(
          [rect("sign", 100, 100, 100, 60), circle("hole", 150, 130, 4)],
          [path("star", star(150, 146, 14, 6))],
        ),
      ),
      [["star", "hole", 150, 132]],
    );
  });

  it("is no mark that crosses a cut on purpose", () => {
    const none = (
      cut: readonly DrawObject[],
      burnt: readonly DrawObject[],
      more: Parameters<typeof drawing>[2] = {},
    ) => assert.deepEqual(found(drawing(cut, burnt, more)), []);
    // An area with a bleed, one that covers the part whole, words as its background.
    none(SIGN, [rect("band", 98, 130, 50, 20)]);
    none(SIGN, [rect("ground", 98, 98, 104, 64)]);
    none(
      [rect("small", 10, 10, 20, 8)],
      [
        words("wall", 9, 9.5, 32, {
          d: Array.from(
            { length: 32 },
            (_, k) =>
              `M${(k % 8) * 2.7} ${Math.floor(k / 8) * 2.6} h2.3 v1.5 h-2.3 Z`,
          ).join(" "),
        }),
      ],
    );
    // A pattern: one drawing of many shapes, or many alike, each on its own.
    const dots = (radius: number) =>
      Array.from({ length: 40 }, (_, k) => {
        const angle = (k / 40) * 2 * Math.PI;
        const [x, y] = [
          150 + radius * Math.cos(angle),
          130 + radius * Math.sin(angle),
        ];
        return `M${x} ${y} h2 v1 h-2 Z`;
      }).join(" ");
    none(SIGN, [path("dots", dots(30))]);
    none(
      SIGN,
      Array.from({ length: 7 }, (_, k) =>
        circle(`dot-${k}`, 110 + k * 12, 157.5, 3),
      ),
    );
    // A mark across several parts, one beside the other or in its hole, and one round a hole.
    none(
      [rect("one", 10, 10, 40, 40), rect("two", 50.2, 10, 40, 40)],
      [words("both", 38, 20, 5)],
    );
    none(
      [
        rect("ring", 10, 10, 60, 40),
        rect("gap", 38, 14, 30, 32),
        rect("disc", 40, 16, 26, 28),
      ],
      [words("inlay", 26, 20, 8)],
    );
    none(SIGN, [path("rose", star(110, 110, 8, 3))]);
    // A picture, a line that runs to the edge, and what lies on no part.
    none(SIGN, [
      rect("photo", 150, 120, 60, 30, { kind: "image", src: "data:," }),
      path("tick", "M190 130 h14"),
      words("beside", 197, 120, 8),
      words("away", 300, 120, 8),
    ]);
    // On a blank in the hole of a jig, over the edge of its place.
    none(
      [rect("jig", 10, 10, 90, 60), rect("place", 30, 20, 40, 30)],
      [words("blank", 52, 30, 7)],
    );
    // In the group of its cut, and to build by.
    const group = { group: "g" };
    const edge = words("edge", 180, 120, 8);
    none(
      [rect("sign", 100, 100, 100, 60, group)],
      [words("edge", 180, 120, 8, group)],
      { groups: { g: { id: "g", name: "Sign" } } },
    );
    none(SIGN, [edge], { layer: { name: "Glue lines" } });
    none(SIGN, [circle("place-here", 180, 130, 23)], { process: "score" });
    // A kiss cut, a living hinge, prints, and the prints and the pen of the C1.
    none(SIGN, [edge], { cutLayer: { cutMode: "kiss" } });
    none(SIGN, [edge], { process: "print-and-cut" });
    for (const machine of ["o1", "c1"]) {
      none(SIGN, [edge], {
        artboard: { width: 300, height: 300, machine },
      });
    }
    // The same mark is a finding on the laser.
    assert.equal(found(drawing(SIGN, [edge])).length, 1);
  });

  it("follows the slots of the finger joints of a box, as the lid of the README's", async () => {
    const lid = async (fontSize: number, arc: number, dy: number) => {
      const history = new History(startDocument("en"));
      history.layout = mainLayout;
      const workspace: Workspace = {
        history,
        client: "test",
        changed: () => {},
      };
      const call = async (name: string, args: Record<string, unknown>) =>
        (await TOOLS.find((tool) => tool.name === name)?.run(
          workspace,
          args as never,
        )) as Record<string, unknown>;
      await call("add_finger_box", {
        name: "Tool box",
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
      const text = await call("add_text", {
        text: "WORKSHOP · SINCE 2026",
        x: 0,
        y: 0,
        fontSize,
        letterSpacing: 1.1,
        arc,
        layer: "engrave",
      });
      await call("centre_on", { id: text.id, on: "Tool box lid", dy });
      const names = () =>
        found(history.document).map(([mark, part]) =>
          [mark, part].map(
            (id) => history.document.objects[id as string]?.name,
          ),
        );
      const thin = names();
      await call("update_box", { group: "Tool box", thickness: 6 });
      return [thin, names()];
    };
    assert.deepEqual(await lid(4.2, 49, -45), [
      [["text-1", "Tool box lid"]],
      [["text-1", "Tool box lid"]],
    ]);
    assert.deepEqual(await lid(3.4, 36.5, -33.5), [[], []]);
  });

  it("finds nothing in the sample project", async () => {
    assert.deepEqual(found(await sampleDocument("en")), []);
  });

  it("is named in the list and to the agent, stands once let stand, and came with a file", () => {
    const document = drawing(SIGN, [words("edge", 180, 120, 8)]);
    const { findings } = checkReport(document);
    assert.deepEqual(
      findings.map((finding) => finding.kind),
      ["mark-on-cut"],
    );
    assert.match(
      checkListHtml(findings, document, textOf("en")),
      /1 text or mark runs over the edge of its part or over a hole/,
    );
    assert.match(
      checkListHtml(findings, document, textOf("de"), "de"),
      /1 Text oder Markierung läuft über den Rand des Teils oder über ein Loch/,
    );
    const problems = newProblems(drawing(SIGN, []), document);
    assert.match(
      reviewPrompt(problems, document),
      /- edge \(edge\) and sign \(sign\) are a mark and the part or the hole whose cut runs through it and takes a piece of it away: move it onto the part, or make it smaller at 203, 120 mm \[mark-on-cut:edge\+sign\]/,
    );
    assert.deepEqual(
      found({ ...document, check: { accepted: ["mark-on-cut:edge+sign"] } }),
      [],
    );
    assert.deepEqual(sourceKeys(document, ["sign", "edge"]), [
      "mark-on-cut:edge+sign",
    ]);
  });
});
