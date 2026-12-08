/**
 * The benchmark of the nesting: each drawing of nest-fixtures.ts nested onto its
 * plates as the window and the chat nest it, with the measures of each and the time it
 * took. Run it from the folder of the repository:
 *
 *   node test/nest-bench.ts [folder of another checkout to compare with]
 *
 * With a second folder, it nests the same drawings with the nesting of that checkout
 * too, such as the release before, and puts the two side by side.
 */
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Box } from "../src/shared/document/align.ts";
import type { Document, DrawObject, Id } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  type Measures,
  measure,
  scenarios,
  tooClose,
} from "./nest-fixtures.ts";

type Plates = typeof import("../src/shared/document/plates.ts");
type ShapeNest = typeof import("../src/shared/document/shape-nest.ts");
type Check = typeof import("../src/shared/document/check.ts");

/**
 * The nesting of a checkout, by its folder: this one takes the objects that lie on a
 * plate already by their ids, a checkout of before 1.5 by their boxes.
 */
async function nestingOf(folder: string, here: boolean) {
  const load = (file: string) =>
    import(pathToFileURL(resolve(folder, "src/shared/document", file)).href);
  const plates = (await load("plates.ts")) as Plates;
  const shape = (await load("shape-nest.ts")) as ShapeNest;
  const { boxOf } = (await load("check.ts")) as Check;
  return (
    document: Document,
    ids: readonly Id[],
    gap: number,
    turn: boolean,
    margin: number,
  ) => {
    const parts = plates.nestParts(document, ids);
    const made = plates.plateNestEdit(
      document,
      parts,
      (view, laid, at, around) =>
        shape.shapeNestEdit(
          view,
          laid,
          boxOf,
          gap,
          turn,
          at === 0 ? view.bed?.zone : null,
          margin,
          false,
          undefined,
          here
            ? around
            : (around
                .map((id) => boxOf(view.objects[id] as DrawObject))
                .filter((box): box is Box => box !== null) as never),
        ),
    );
    return { parts, made };
  };
}

const percent = (share: number) => `${(share * 100).toFixed(1)} %`;

/** A line of the table: the measures of a nesting and its time. */
function row(measures: Measures, ms: number, close: number): string {
  return [
    String(measures.left).padStart(4),
    String(measures.plates).padStart(6),
    percent(measures.filled).padStart(8),
    `${Math.round(measures.remnant)} mm²`.padStart(12),
    percent(measures.remnantShare).padStart(8),
    `${(ms / 1000).toFixed(2)} s`.padStart(8),
    String(close).padStart(6),
  ].join(" ");
}

const folders = [
  resolve("."),
  ...process.argv.slice(2).map((each) => resolve(each)),
];
const nestings = await Promise.all(
  folders.map((folder, at) => nestingOf(folder, at === 0)),
);
console.log(
  `${"drawing".padEnd(18)} ${"run".padEnd(5)} left plates   filled      remnant  of plate     time  close`,
);
for (const scenario of scenarios()) {
  for (const [at, nest] of nestings.entries()) {
    const started = performance.now();
    const { parts, made } = nest(
      scenario.document,
      scenario.ids,
      scenario.gap,
      scenario.turn,
      scenario.margin,
    );
    const ms = performance.now() - started;
    const done = applyAll(scenario.document, made?.operations ?? []).document;
    const measures = measure(
      done,
      parts,
      made?.left ?? parts.length,
      scenario.margin,
    );
    const close = tooClose(done, parts, scenario.gap).length;
    console.log(
      `${scenario.name.padEnd(18)} ${(at === 0 ? "new" : "old").padEnd(5)} ${row(measures, ms, close)}`,
    );
  }
}
