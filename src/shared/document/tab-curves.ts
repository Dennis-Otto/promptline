/**
 * The gaps of holding tabs in an outline that keeps its curves, for the files of xTool
 * Studio: where tabs.ts leaves them on the canvas, in the outline as its points of short
 * lines. Plain functions.
 */
import {
  between,
  type Cubic,
  cubicsOf,
  distance,
  type Sample,
  split,
} from "./cubics.ts";
import type { Anchor, Draft } from "./path-data.ts";
import type { Tabs } from "./tabs.ts";

/** How many chords a curve is measured by: a quarter of a circle to a ten thousandth of its length. */
const CHORDS = 32;

/** How far it is along a curve to each of its chords, from 0. */
function reaches(curve: Cubic): number[] {
  const along = [0];
  let last = curve[0];
  for (let at = 1; at <= CHORDS; at += 1) {
    const [, [here]] = split(curve, at / CHORDS);
    along.push((along.at(-1) as number) + distance(last, here));
    last = here;
  }
  return along;
}

/**
 * A closed part with the gaps of its tabs, each centred half a step on from the one
 * before, as tabs.ts lays them: open parts between the gaps, their curves as they were.
 * An open part, and one too short for its gaps, as it is.
 */
export function gapped(draft: Draft, { count, width }: Tabs): Draft[] {
  const curves = draft.closed ? cubicsOf(draft) : [];
  const measured = curves.map(reaches);
  const lengths = measured.map((along) => along.at(-1) as number);
  const length = lengths.reduce((sum, each) => sum + each, 0);
  const step = length / count;
  if (width >= step) {
    return [draft];
  }
  /** The place on the outline so far along it, which is less than all round. */
  const placeAt = (far: number): Sample => {
    let left = far;
    let segment = 0;
    while (
      segment + 1 < curves.length &&
      left >= (lengths[segment] as number)
    ) {
      left -= lengths[segment] as number;
      segment += 1;
    }
    const along = measured[segment] as number[];
    const next = Math.max(
      1,
      along.findIndex((each) => each >= left),
    );
    const [before, after] = [along[next - 1], along[next]] as [number, number];
    const t = (next - 1 + (left - before) / (after - before)) / CHORDS;
    const [, [at]] = split(curves[segment] as Cubic, t);
    return { at, way: at, segment, t };
  };
  return Array.from({ length: count }, (_, tab): Draft => {
    const from = placeAt((tab + 0.5) * step + width / 2);
    // The last goes on over the start of the outline to the first gap.
    const over = tab + 1 === count;
    const to = placeAt((over ? 0.5 : tab + 1.5) * step - width / 2);
    const anchors: Anchor[] = [{ at: from.at }];
    for (const { c1, c2, to: at } of between(curves, from, to, over ? 1 : 0)) {
      if (c1) {
        anchors.push({ ...(anchors.pop() as Anchor), out: c1 });
      }
      anchors.push({ at, ...(c2 ? { in: c2 } : {}) });
    }
    return { closed: false, anchors };
  });
}
