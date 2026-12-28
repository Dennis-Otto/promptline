/**
 * Lists of names for a design with a marked name, one for the window, the chat and the
 * agent alike: how a list stands, the names that are missing drawn in the background
 * (name-runs.ts), another draft of a name taken or a name left out, and the series of the
 * finished pieces, which the worker of the nesting makes and lays onto the plates. The
 * design is one of the drawing or a template of the library, which comes into the drawing
 * with the pieces, in one step with them.
 */
import { straightLayout } from "../shared/document/along.ts";
import {
  type DrawnNames,
  drawnNames,
  type KeptNames,
  keptNamesFrom,
  type LetteredOutline,
  type NameFamily,
  namesMissing,
  withNextDraft,
} from "../shared/document/drawn-names.ts";
import { drawnRequest, namedDesign } from "../shared/document/drawn-series.ts";
import { LETTERING_FIELD } from "../shared/document/lettering-edit.ts";
import {
  type Document,
  DocumentError,
  type Id,
  type Path,
} from "../shared/document/model.ts";
import {
  type NameList,
  nameList,
  withoutNames,
} from "../shared/document/name-list.ts";
import { applyAll, type Operation } from "../shared/document/operations.ts";
import {
  jobFonts,
  type PersonalResult,
} from "../shared/document/personal-job.ts";
import {
  designTexts,
  type PersonalRequest,
} from "../shared/document/personalize.ts";
import { MAX_SERIES, placeholders } from "../shared/document/series.ts";
import {
  insertTemplateEdit,
  type Template,
} from "../shared/document/templates.ts";
import { type OutlineFont, textOutline } from "../shared/document/text.ts";
import {
  type NameAct,
  type NameAsk,
  type NameLook,
  type NameSource,
  nameLook,
} from "../shared/name-look.ts";
import type { NestLook } from "../shared/nest-look.ts";
import type { DrawnNameStore } from "./drawn-names.ts";
import type { NameRuns } from "./name-runs.ts";
import { type Nesting, parsedFont, personalShown } from "./nesting.ts";
import { personalFonts, type SystemFonts } from "./personalize.ts";
import type { TemplateLibrary } from "./templates.ts";

/** What the lists need of the app. */
export interface NameListsHost {
  readonly history: { readonly document: Document };
  readonly templates: Pick<TemplateLibrary, "list">;
  readonly store: Pick<DrawnNameStore, "of" | "put" | "keep">;
  readonly runs: Pick<NameRuns, "run" | "end" | "draw">;
}

/** The design of a list, as a document holds it. */
interface Design {
  readonly document: Document;
  readonly design: readonly Id[];
  readonly path: Path & LetteredOutline;
  readonly template?: Template;
}

/** The names of a design with the list that is asked for. */
interface Asked {
  readonly design: Design;
  readonly family: NameFamily;
  readonly list: NameList;
  readonly fields: readonly string[];
  /** Whether more of each were asked for than a series makes. */
  readonly cut: boolean;
}

/** A series ready for the worker: the drawing with the design in it, the steps that brought a template there, and what is made. */
export interface NameSeries {
  readonly document: Document;
  readonly operations: readonly Operation[];
  readonly request: PersonalRequest;
  /** The names of the list that aren't drawn yet, which the series leaves out. */
  readonly missing: readonly string[];
  /** Those that the user left out. */
  readonly out: readonly string[];
  /** Keeps that the pieces are on the plates, so that the next list starts anew. */
  laid(): void;
}

export class NameLists {
  readonly #host: NameListsHost;

  constructor(host: NameListsHost) {
    this.#host = host;
  }

  /** The design that a list is for; a DocumentError where it holds no name to change. */
  #design(source: NameSource): Design {
    if ("template" in source) {
      const template = this.#host.templates
        .list()
        .find((each) => each.id === source.template);
      if (!template) {
        throw new DocumentError("The library has no such template.");
      }
      const { document } = template;
      return {
        document,
        ...namedDesign(document, Object.keys(document.objects)),
        template,
      };
    }
    const { document } = this.#host.history;
    return { document, ...namedDesign(document, source.ids) };
  }

  /** The names of a design with the list that is asked for, or the one that it had. */
  #asked(ask: NameAsk): Asked {
    const design = this.#design(ask.source);
    const kept = this.#host.store.of(design.path);
    const { rows = kept.list.rows, each = kept.list.each } = ask;
    // What was left out belongs to its list. The sheet edits that list, until its pieces
    // are laid; whoever else gives lines gives a list of their own.
    const other =
      ask.rows !== undefined &&
      (!ask.edits || (kept.list.laid === true && rows !== kept.list.rows));
    const list: KeptNames = keptNamesFrom({
      rows,
      each,
      out: other ? [] : kept.list.out,
    });
    const fields = placeholders(design.document, design.design);
    return {
      design,
      family: { ...kept, list },
      list: nameList(list.rows, fields, list.each),
      fields: fields.filter((field) => field !== LETTERING_FIELD),
      cut: each > MAX_SERIES,
    };
  }

  #look(
    family: NameFamily,
    { list, fields, cut }: Pick<Asked, "list" | "fields" | "cut">,
    drafts: number,
  ): NameLook {
    const { runs } = this.#host;
    const look = nameLook(
      family,
      list,
      fields,
      drafts,
      runs.run(family.id),
      runs.end(family.id),
    );
    return cut ? { ...look, cut } : look;
  }

  /** How a list stands, and what the rest of it takes; nothing starts and nothing is kept. */
  look(ask: NameAsk): NameLook {
    const asked = this.#asked(ask);
    return this.#look(asked.family, asked, ask.drafts);
  }

  /**
   * Draws the names of a list that aren't drawn yet, or those of it that are named once
   * more, in the background, and keeps the list with its design; how it stands then. One
   * whose names are all drawn starts nothing. A DocumentError where it has no name.
   */
  draw(ask: NameAsk, again?: readonly string[]): NameLook {
    const asked = this.#asked(ask);
    const { family, list } = asked;
    if (list.tooMany) {
      throw new DocumentError(
        "The list asks for more pieces than a series makes at once.",
      );
    }
    if (list.names.length === 0) {
      throw new DocumentError("The list has no name yet.");
    }
    const gone = (again ?? []).filter(
      (name) => !list.names.some((each) => each.text === name),
    );
    if (gone.length > 0) {
      throw new DocumentError(`The list has no name ${gone.join(", ")}.`);
    }
    const run = this.#host.runs.run(family.id);
    const busy = new Set([...(run?.waiting ?? []), run?.drawing]);
    const wanted = new Set(
      again ?? this.#look(family, asked, ask.drafts).plan.fresh,
    );
    const names = list.names
      .map((name) => name.text)
      .filter(
        (name) =>
          wanted.has(name) && name !== family.base.text && !busy.has(name),
      );
    if (names.length > 0) {
      this.#host.runs.draw(family, names, ask.drafts);
    } else {
      this.#host.store.put(family);
    }
    return this.#look(family, asked, ask.drafts);
  }

  /** Takes the next draft of a name, leaves it out of the pieces or takes it in again. */
  change(ask: NameAsk, name: string, act: NameAct): NameLook {
    const asked = this.#asked(ask);
    const { family } = asked;
    const out = family.list.out.filter((each) => each !== name);
    const next: NameFamily =
      act === "next"
        ? withNextDraft(family, name)
        : {
            ...family,
            list: {
              ...family.list,
              out: act === "out" ? [...out, name] : out,
            },
          };
    this.#host.store.put(next);
    return this.#look(next, asked, ask.drafts);
  }

  /** Keeps a name that was drawn by itself, so that a list of its design has it already. */
  readonly keep: DrawnNameStore["keep"] = (outline, drawn) =>
    this.#host.store.keep(outline, drawn);

  /** The names drawn into a design of the drawing, as an order of it takes them; null where none was drawn into it. */
  drawn(ids: readonly Id[]): DrawnNames | null {
    let design: Design;
    try {
      design = this.#design({ ids });
    } catch {
      // No marked name, or several: the order fills its texts alone.
      return null;
    }
    const family = this.#host.store.of(design.path);
    return family.names.length === 0 ? null : drawnNames(family, design.path);
  }

  /**
   * The pieces of a list: a series of the design with the names that are drawn and not
   * left out, as often as each is asked for, its texts filled by the same rows. A template
   * comes into the drawing with it. A DocumentError where no name is ready.
   */
  async series(ask: NameAsk, system?: SystemFonts): Promise<NameSeries> {
    const { design, family, list } = this.#asked(ask);
    const { document } = this.#host.history;
    const wanted = withoutNames(list, family.list.out);
    const outlines = drawnNames(
      family,
      design.path,
      wanted.names.map((name) => name.text),
    );
    const missing = namesMissing(outlines, wanted.rows);
    const { rows } = withoutNames(wanted, missing);
    // The list that the pieces are made of is the one that the design keeps.
    this.#host.store.put(family);
    const said = {
      missing,
      out: list.names
        .map((name) => name.text)
        .filter((name) => family.list.out.includes(name)),
      laid: () => {
        const now = this.#host.store.of(design.path);
        this.#host.store.put({ ...now, list: { ...now.list, laid: true } });
      },
    };
    if (rows.length === 0) {
      throw new DocumentError(
        "No name of the list is drawn yet, or all of them are left out.",
      );
    }
    const { template } = design;
    if (!template) {
      return {
        document,
        operations: [],
        request: drawnRequest(document, design.design, rows, outlines),
        ...said,
      };
    }
    const { source } = ask;
    const made = insertTemplateEdit(
      document,
      template,
      {
        ...("values" in source ? source.values : {}),
        // The rows fill it, once the design is there.
        [LETTERING_FIELD]: `{${LETTERING_FIELD}}`,
      },
      await outlinesOf(template.document, document, system),
      {},
      false,
    );
    if (typeof made === "string") {
      throw new DocumentError(made);
    }
    const working = applyAll(document, made.operations).document;
    const inserted = namedDesign(working, made.ids);
    return {
      document: working,
      operations: made.operations,
      request: drawnRequest(working, inserted.design, rows, {
        ...outlines,
        id: inserted.path.id,
      }),
      ...said,
    };
  }
}

/** Draws the words of the texts of a template, whose fonts it brings or this computer has. */
async function outlinesOf(
  source: Document,
  target: Document,
  system: SystemFonts | undefined,
): Promise<Parameters<typeof insertTemplateEdit>[3]> {
  const document: Document = {
    ...source,
    fonts: { ...source.fonts, ...target.fonts },
  };
  const design = Object.keys(source.objects);
  const fonts = await personalFonts(
    document,
    {
      design,
      texts: Object.fromEntries(
        designTexts(document, design).map((text) => [text.id, LETTERING_FIELD]),
      ),
      rows: [],
    },
    system,
  );
  const fontOf = jobFonts({ document, fonts }, parsedFont);
  return (text, words) =>
    textOutline(
      fontOf(text.fontFamily) as OutlineFont,
      words,
      text.fontSize,
      straightLayout(text),
    );
}

/** What came of the pieces of a list: how many, on how many plates, what no plate took, and which names were missing or left out. */
export interface NamesLaid {
  readonly copies: PersonalResult["copies"];
  readonly left: number;
  readonly plates: number;
  readonly missing: readonly string[];
  readonly out: readonly string[];
}

/**
 * Makes the pieces of a list and lays them onto as many plates as they take, beside the
 * app, each shown as it comes: one step of all of it, a template that came with them too.
 * Null where Escape or a step of the drawing ended it, which changes nothing.
 */
export async function laidNames(
  lists: Pick<NameLists, "series">,
  ask: NameAsk,
  app: {
    readonly nesting: Nesting;
    readonly history: { readonly document: Document };
    readonly system?: SystemFonts | undefined;
    show(look: NestLook | null): void;
    commit(label: string, operations: Operation[]): void;
    /** Whether the window asked, so that Escape in it ends the nesting. */
    readonly window?: boolean;
  },
): Promise<NamesLaid | null> {
  const { history } = app;
  const start = history.document;
  const { document, operations, request, missing, out, laid } =
    await lists.series(ask, app.system);
  const fonts = await personalFonts(document, request, app.system);
  if (history.document !== start) {
    // Changed, or another drawing is open, while the fonts were read.
    return null;
  }
  const outcome = await personalShown(
    app.nesting,
    // The drawing as it was with the template in it, which only the step brings there.
    {
      get document() {
        return history.document === start ? document : history.document;
      },
    },
    { request, fonts, layout: "nest" },
    app.show,
    (made) => app.commit(made.label, [...operations, ...made.operations]),
    app.window,
  );
  if (outcome.kind === "cancelled") {
    return null;
  }
  laid();
  const { copies, left, plates } = outcome.result;
  return { copies, left, plates, missing, out };
}
