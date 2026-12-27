/**
 * A list of names as the app draws it, for the tests: the store, the runs and the lists
 * with a picture model of its own, which draws a strip for each name, and the jobs of the
 * pictures that hold them.
 */
import { DrawnNameStore } from "../src/main/drawn-names.ts";
import { mainFont } from "../src/main/font.ts";
import { NameLists } from "../src/main/name-lists.ts";
import { NameRuns } from "../src/main/name-runs.ts";
import {
  type JobEvent,
  type Made,
  PictureJobs,
} from "../src/main/picture-jobs.ts";
import type { PictureOptions } from "../src/main/pictures.ts";
import { TemplateLibrary } from "../src/main/templates.ts";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import { History } from "../src/shared/document/history.ts";
import type { LetteringPath } from "../src/shared/document/lettering-picture.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { FONT_FAMILY, textOutline } from "../src/shared/document/text.ts";
import type { NamesEnded } from "../src/shared/name-look.ts";
import {
  JOINED,
  LOOSE,
  type Strip,
  signDocument,
} from "./lettering-fixtures.ts";

/** The sign with a date on it, in a font. */
export function datedSign(family = FONT_FAMILY, words = "{Datum}"): Document {
  const document = signDocument();
  return applyAll(document, [
    {
      type: "add-object",
      layer: document.layers[0]?.id as string,
      index: 1,
      object: {
        id: "date",
        name: "Datum",
        kind: "text",
        transform: [1, 0, 0, 1, 50, 60],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.2 },
        process: null,
        text: words,
        fontFamily: family,
        fontSize: 5,
        d: textOutline(mainFont(), words, 5) as string,
      } as DrawObject,
    },
  ]).document;
}

/** What the picture model makes of a name: the strips of each draft, null for a picture without a shape, or why nothing. */
export type Draws =
  readonly (readonly Strip[] | null)[] | { readonly why: string };

/** A name that is joined on both sides, as good as another in its place. */
export const HOLDS: Draws = [[JOINED], [{ ...JOINED, height: 5 }]];

/** A name that nothing holds. */
export const FALLS: Draws = [[LOOSE], [LOOSE]];

export interface NamesChatOptions {
  readonly document?: Document;
  /** What the model draws for a name, once it is asked for it; HOLDS unless told otherwise. */
  readonly draws?: (name: string) => Draws | Promise<Draws>;
  readonly cost?: number;
  readonly folder?: string | null;
  readonly blocked?: () => string | null;
}

const hole = (y: number, height: number) =>
  `M10 ${y} L10 ${y + height} L90 ${y + height} L90 ${y} Z`;

/** The outline of the sign with its strips, as it is traced: one that is joined parts the lower opening. */
function outlineOf(strips: readonly Strip[]): LetteringPath {
  const [strip] = strips;
  const frame = "M0 0 L100 0 L100 80 L0 80 Z M10 10 L10 35 L90 35 L90 10 Z";
  if (!strip) {
    return { d: `${frame} ${hole(45, 25)}`, pieces: 1 };
  }
  const { x, y, width, height } = strip;
  return width > 80
    ? {
        d: `${frame} ${hole(45, y - 45)} ${hole(y + height, 70 - y - height)}`,
        pieces: 1,
      }
    : {
        d: `${frame} ${hole(45, 25)} M${x} ${y} L${x + width} ${y} L${x + width} ${y + height} L${x} ${y + height} Z`,
        pieces: 2,
      };
}

/** The picture of each design, drawn once for all tests of a file, as it takes a moment. */
const pictures = new Map<string, ReturnType<Work["run"]>>();

/** Draws the design once, and traces what the model of these tests draws without a picture of it. */
export const quickWork: Work = {
  run: ((kind: string, input: { d: string; bytes: Uint8Array }) => {
    if (kind === "letteringPath") {
      const strips = JSON.parse(new TextDecoder().decode(input.bytes));
      return Promise.resolve(strips && outlineOf(strips));
    }
    const drawn =
      pictures.get(input.d) ?? inlineWork.run("lettering", input as never);
    pictures.set(input.d, drawn as never);
    return drawn;
  }) as Work["run"],
};

export function namesChat({
  document = signDocument(),
  draws = () => HOLDS,
  cost,
  folder = null,
  blocked = () => null,
}: NamesChatOptions = {}) {
  const files = new Map<string, Uint8Array>();
  const asked: { name: string; count: number; options: PictureOptions }[] = [];
  const told: JobEvent[] = [];
  const ended: NamesEnded[] = [];
  const changed: string[] = [];
  let clock = 1_000_000;
  const jobs = new PictureJobs((event) => told.push(event), 60_000);
  const store = new DrawnNameStore(folder);
  const history = new History(document);
  const templates = new TemplateLibrary(null);
  const runs = new NameRuns({
    store,
    generate: async (
      _prompt,
      count,
      _from,
      _framed,
      options,
    ): Promise<Made> => {
      const name = options.lettering?.text as string;
      asked.push({ name, count, options });
      const made = await draws(name);
      clock += 40_000;
      const paid = cost === undefined ? {} : { cost };
      if ("why" in made) {
        return { why: made.why, ...paid };
      }
      return {
        files: made.slice(0, count).map((strips, at) => {
          const file = `C:/chat/${name}-${files.size}-${at}.png`;
          files.set(file, new TextEncoder().encode(JSON.stringify(strips)));
          return file;
        }),
        ...paid,
      };
    },
    read: (file) => files.get(file) as Uint8Array,
    work: quickWork,
    start: (count, make, hooks) => jobs.start(count, make, hooks),
    more: (job, count) => jobs.more(job, count),
    blocked,
    changed: (family) => changed.push(family),
    ended: (end) => ended.push(end),
    now: () => clock,
  });
  const lists = new NameLists({ history, templates, store, runs });
  /** Waits until the job of a list is done. */
  const done = async () => {
    for (const job of jobs.running()) {
      await jobs.wait(job.id);
    }
  };
  return {
    asked,
    told,
    ended,
    changed,
    jobs,
    store,
    history,
    templates,
    runs,
    lists,
    files,
    done,
  };
}
