/**
 * The text on the canvas: its font, its size, the curve that it runs along, and a new
 * one placed.
 */

import {
  alongEdit,
  straightLayout,
  takenArc,
} from "../../../shared/document/along.ts";
import {
  selectedTopper,
  type Topper,
  topperText,
} from "../../../shared/document/letters.ts";
import {
  type Along,
  type ArcFrom,
  type Document,
  plateArtboard,
} from "../../../shared/document/model.ts";
import {
  applyAll,
  type Operation,
} from "../../../shared/document/operations.ts";
import { isSingleLine } from "../../../shared/document/single-line.ts";
import {
  FONT_FAMILY,
  type TextLayout,
  textOutline,
} from "../../../shared/document/text.ts";
import { formatNumber } from "../../../shared/i18n.ts";
import { sliderKey, valueOfSlider } from "../../adjust.ts";
import { arcForSigned, snapBend } from "../../bend.ts";
import { escapeHtml } from "../../html.ts";
import { fontMenuHtml, fontPreviewSvg } from "../../inspector.ts";
import { locale, text } from "../../language.ts";
import { typesText } from "../../page.ts";
import { topperEdit } from "../../tools/letters.ts";
import { boundsOf, stillThere } from "../../tools/select.ts";
import {
  newTextEdit,
  newTextSize,
  textEdit,
  typeAhead,
} from "../../tools/text.ts";
import { canvas, inspector } from "../elements/index.ts";
import {
  bytesOfUrl,
  fontFor,
  fonts,
  listedFont,
  parsedFont,
  widthOf,
} from "../fonts/index.ts";
import { chooseTool, showPanel } from "../panels/index.ts";
import { geometry, showAdjusted } from "../paths/index.ts";
import { plateShown, plateShownCorner } from "../plates/index.ts";
import {
  current,
  measure,
  pendingText,
  selection,
  setFreshText,
  setPendingText,
  setTypedAhead,
  sliderHold,
  typedAhead,
  view,
} from "../state/index.ts";
import { commit, draw, insets, repaint } from "../view/index.ts";

/**
 * The step that bends a text by the radius of another object as given, where it
 * stands, a text along a curve back to a line of its own first; null where the other
 * has no radius, or the page hasn't read the font.
 */
export function radiusFrom(document: Document, id: string, arcFrom: ArcFrom) {
  const arc = takenArc(document, arcFrom);
  const released = unbent(document, id);
  const base = released
    ? applyAll(document, released.operations).document
    : document;
  const edit =
    arc === null
      ? null
      : textEdit(base, id, { arc }, outline, {
          size: text("refused.size"),
          empty: text("refused.text"),
          layout: text("refused.lineHeight"),
        });
  return edit && typeof edit !== "string"
    ? {
        label: "Bend a text by the radius of another object",
        operations: [
          ...(released ? released.operations : []),
          ...edit.operations,
          {
            type: "update-object" as const,
            id,
            patch: { arcFrom },
          },
        ],
      }
    : null;
}

/**
 * The step that runs the text with an id along a curve as given, in the font that the
 * page has read; null before it has, or where the curve won't do.
 */
export function alongTo(id: string, along: Along) {
  const object = current?.objects[id];
  const font = object?.kind === "text" ? fonts.get(object.fontFamily) : null;
  const made =
    current && font ? alongEdit(current, id, along, font) : "no font yet";
  return typeof made === "string" ? null : made;
}

/**
 * The step that brings a text along a curve back to a line of its own, where its box
 * is now; null for one that runs along none, or whose font the page hasn't read.
 */
export function unbent(document: Document, id: string) {
  const object = document.objects[id];
  if (!(object?.kind === "text" && object.along)) {
    return null;
  }
  const box = boundsOf(object, measure);
  const d = outline(
    object.text,
    object.fontSize,
    straightLayout(object),
    object.fontFamily,
  );
  return d
    ? {
        label: "Let a text go of its curve",
        operations: [
          {
            type: "update-object" as const,
            id,
            patch: {
              along: undefined,
              arc: undefined,
              d,
              transform: [1, 0, 0, 1, box?.x ?? 0, box?.y ?? 0] as const,
            },
          },
        ],
      }
    : null;
}

/**
 * The step that bends the selected text by an angle from the middle of its slider, up
 * above 0 and down below; null where none is selected, or its font isn't read yet.
 */
export function bendTo(degrees: number) {
  const id = current ? stillThere(current, selection)[0] : undefined;
  const object = id ? current?.objects[id] : undefined;
  const width = object ? widthOf(object) : null;
  if (!(current && id && object?.kind === "text" && width)) {
    return null;
  }
  const edit = textEdit(
    current,
    id,
    { arc: arcForSigned(degrees, width) },
    outline,
    {
      size: text("refused.size"),
      empty: text("refused.text"),
      layout: text("refused.lineHeight"),
    },
  );
  return typeof edit === "string" ? null : edit;
}

/** The outline of a text in a font that the page has read, or null before it is. */
export function outline(
  words: string,
  fontSize: number,
  layout?: TextLayout,
  family: string = FONT_FAMILY,
): string | null {
  const chosen = fonts.get(family);
  return chosen ? textOutline(chosen, words, fontSize, layout) : null;
}

// The font of a text: its button lists the fonts of the document, of Promptline and
// of this computer, each with the text in it, read as it comes into view; a click
// takes one, and a font file can be loaded, which the document then keeps.
export let fontMenu: HTMLElement | null = null;

// The button whose list is open.
let fontButton: HTMLElement | null = null;

let systemFamilies: string[] | null = null;

export function closeFonts() {
  fontMenu?.remove();
  fontMenu = null;
  fontButton?.setAttribute("aria-expanded", "false");
  fontButton = null;
}

/**
 * What a list of fonts chooses for: the words it shows in each font, the family
 * chosen, whether it lists the fonts of single lines, and what taking one does, after
 * the operations that keep a font file loaded for it.
 */
interface FontChoice {
  readonly text: string;
  readonly fontFamily: string;
  readonly singleLine: boolean;
  readonly choose: (family: string, before?: Operation[]) => Promise<void>;
}

/** The selected text, if one text alone is selected. */
function selectedText() {
  const ids = current ? stillThere(current, selection) : [];
  const object =
    ids.length === 1 && current ? current.objects[ids[0] as string] : null;
  return object?.kind === "text" ? object : null;
}

/**
 * What the button of the font shows: the selected text, or the cake topper selected
 * whole, which takes no font of single lines, as its letters are cut out.
 */
function fontTarget(): {
  readonly text: string;
  readonly fontFamily: string;
  readonly singleLine: boolean;
} | null {
  const group = current
    ? selectedTopper(current, stillThere(current, selection))
    : null;
  const topper = group ? current?.groups?.[group]?.topper : undefined;
  if (topper) {
    return {
      text: topper.text,
      fontFamily: topper.fontFamily,
      singleLine: false,
    };
  }
  const chosen = selectedText();
  return chosen
    ? { text: chosen.text, fontFamily: chosen.fontFamily, singleLine: true }
    : null;
}

/** Commits the font of the selected text, once the page has read it. */
async function chooseFont(family: string, before: Operation[] = []) {
  const group = current
    ? selectedTopper(current, stillThere(current, selection))
    : null;
  const topper = group ? current?.groups?.[group]?.topper : undefined;
  if (group && topper) {
    await changeTopper(group, { ...topper, fontFamily: family }, before);
    return;
  }
  const chosen = selectedText();
  if (!(chosen && current && (await fontFor(family)))) {
    return;
  }
  const edit = textEdit(current, chosen.id, { fontFamily: family }, outline, {
    size: text("refused.size"),
    empty: text("refused.text"),
  });
  if (typeof edit === "string") {
    return;
  }
  const operations = [...before, ...(edit?.operations ?? [])];
  if (operations.length > 0) {
    await commit({
      label: edit?.label ?? `Load the font ${family}`,
      operations,
    });
  }
}

export function showFonts(button: HTMLElement, choice?: FontChoice) {
  const target = fontTarget();
  const chosen = choice ?? (target ? { ...target, choose: chooseFont } : null);
  if (!(chosen && current)) {
    return;
  }
  closeFonts();
  const menu = document.createElement("div");
  menu.className = "font-menu glass";
  menu.setAttribute("role", "listbox");
  // In the top layer, so that it shows above a sheet that is open too.
  menu.popover = "manual";
  const sample =
    chosen.text.split("\n")[0]?.trim().slice(0, 40) || "Promptline";
  // The previews drawn, by their fonts, which a list filled again shows at once.
  const drawn = new Map<string, string>();
  const fill = () => {
    menu.innerHTML = fontMenuHtml(
      {
        document: Object.keys(current?.fonts ?? {}),
        system: systemFamilies,
      },
      chosen.fontFamily,
      locale,
      chosen.singleLine,
    );
    // Each preview drawn once it shows, in its font.
    const watcher = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            continue;
          }
          const place = entry.target as HTMLElement;
          watcher.unobserve(place);
          const family = place.dataset.preview as string;
          void listedFont(family).then((each) => {
            const d = each ? textOutline(each, sample, 10) : null;
            const svg = fontPreviewSvg(
              d,
              d ? measure(d) : null,
              isSingleLine(family),
            );
            drawn.set(family, svg);
            // Into the list as it is now, which the fonts of this computer may have
            // filled again meanwhile.
            for (const shown of menu.querySelectorAll<HTMLElement>(
              "[data-preview]",
            )) {
              if (shown.dataset.preview === family) {
                shown.innerHTML = svg;
              }
            }
          });
        }
      },
      { root: menu },
    );
    for (const place of menu.querySelectorAll<HTMLElement>("[data-preview]")) {
      const svg = drawn.get(place.dataset.preview as string);
      if (svg === undefined) {
        watcher.observe(place);
      } else {
        place.innerHTML = svg;
      }
    }
  };
  fill();
  // The fonts of this computer, asked anew each time, as one may have come or gone.
  void window.app.fonts().then((found) => {
    const families = found.map((each) => each.family);
    if (families.join("\n") !== systemFamilies?.join("\n")) {
      systemFamilies = families;
      if (fontMenu === menu) {
        fill();
      }
    }
  });
  const box = button.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(box.left, innerWidth - 328))}px`;
  menu.style.top = `${Math.min(box.bottom + 4, innerHeight - 200)}px`;
  menu.addEventListener("click", async (event) => {
    const target = event.target as Element;
    const option = target.closest<HTMLElement>("[data-family]");
    if (option) {
      closeFonts();
      await chosen.choose(option.dataset.family as string);
      return;
    }
    if (target.closest("[data-load-font]")) {
      const loaded = await window.app.loadFont();
      if (!loaded) {
        return;
      }
      if ("why" in loaded) {
        menu.insertAdjacentHTML(
          "afterbegin",
          `<p class="hint">${escapeHtml(loaded.why)}</p>`,
        );
        return;
      }
      closeFonts();
      try {
        fonts.set(loaded.family, await parsedFont(bytesOfUrl(loaded.src)));
      } catch {
        return;
      }
      await chosen.choose(loaded.family, [
        { type: "set-font", family: loaded.family, font: loaded },
      ]);
    }
  });
  document.body.append(menu);
  menu.showPopover();
  fontMenu = menu;
  fontButton = button;
  button.setAttribute("aria-expanded", "true");
}

/** How much of the plate shown the canvas shows, in mm; the whole plate where it shows none of it. */
function visibleSheet(shown: Document): { width: number; height: number } {
  const [left, top] = plateShownCorner();
  const { width, height } = plateArtboard(shown, plateShown);
  if (!view) {
    return { width, height };
  }
  const room = insets();
  const along = (from: number, to: number, start: number, size: number) =>
    Math.min(to, start + size) - Math.max(from, start);
  const { scale, offsetX, offsetY } = view;
  const across = along(
    (room.left - offsetX) / scale,
    (canvas.width - room.right - offsetX) / scale,
    left,
    width,
  );
  const down = along(
    (room.top - offsetY) / scale,
    (canvas.height - room.bottom - offsetY) / scale,
    top,
    height,
  );
  return across > 0 && down > 0
    ? { width: across, height: down }
    : { width, height };
}

/** Writes a text at a point and gives its words to the inspector, selected to type over. */
export async function placeText(at: [number, number]) {
  if (!current) {
    return;
  }
  const edit = newTextEdit(
    current,
    at,
    text("textTool.default"),
    outline,
    newTextSize(current, at, visibleSheet(current)),
  );
  const added = edit?.operations[0];
  if (!(edit && added?.type === "add-object")) {
    return;
  }
  const id = added.object.id;
  setPendingText(id);
  const fresh = { id, joins: `text:${id}:${performance.now()}` };
  setFreshText(fresh);
  setTypedAhead({ words: null, leave: false });
  chooseTool("select");
  showPanel("inspector");
  if (!(await commit({ ...edit, joins: fresh.joins }))) {
    setPendingText(null);
    setFreshText(null);
    setTypedAhead(null);
  }
}

/**
 * The cake topper of a group drawn anew with its new numbers, once the page has read
 * its font, as one step after the operations before it, such as one that keeps a font.
 */
export async function changeTopper(
  group: string,
  topper: Topper,
  before: Operation[] = [],
) {
  const document = current;
  const font = await fontFor(topper.fontFamily);
  const letters = font ? topperText(font, topper) : null;
  const made =
    document && letters
      ? topperEdit(document, topper, letters, geometry, { group })
      : null;
  if (made && typeof made !== "string" && current === document) {
    await commit({
      label: made.label,
      operations: [...before, ...made.operations],
    });
  }
}

export function wireText(): void {
  // While a slider of the adjustments of an engraved picture moves, the canvas shows the
  // picture adjusted so far, and its number beside it, the inspector staying as it is;
  // letting go makes it a step.
  inspector.addEventListener("input", (event) => {
    const input = event.target as HTMLInputElement;
    const key = sliderKey(input.name);
    const id = current ? stillThere(current, selection)[0] : undefined;
    const picture = id ? current?.objects[id] : undefined;
    if (!(key && id && picture?.kind === "image" && picture.raster)) {
      return;
    }
    sliderHold.move();
    const value = valueOfSlider(key, Number(input.value));
    const typed = input.parentElement?.querySelector<HTMLInputElement>(
      `input[name="${key}"]`,
    );
    if (typed) {
      typed.value = formatNumber(locale, String(value));
    }
    void showAdjusted(id, { ...picture.raster, [key]: value });
  });
  // While the slider of a bent text moves, the canvas shows the text bent so far, and
  // its angle beside it, the inspector staying as it is; letting go makes it a step.
  inspector.addEventListener("input", (event) => {
    const input = event.target as HTMLInputElement;
    if (input.name !== "bend-angle" || !current) {
      return;
    }
    sliderHold.move();
    // The angle beside it follows, straight near the middle as letting go makes it.
    const snapped = snapBend(Number(input.value));
    const typed = input.parentElement?.querySelector<HTMLInputElement>(
      'input[name="bend-degrees"]',
    );
    if (typed) {
      typed.value = String(snapped);
    }
    const made = bendTo(snapped);
    if (made) {
      draw(applyAll(current, made.operations).document);
    }
  });
  // A slider brought back to where it began sends no change: the inspector follows the
  // selection again all the same, once the pointer is let go wherever it is.
  for (const type of ["pointerup", "pointercancel"]) {
    addEventListener(
      type,
      () =>
        sliderHold.pointerUp(
          () => repaint(),
          (run) => setTimeout(run),
        ),
      { capture: true },
    );
  }
  inspector.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      "[data-font]",
    );
    if (!button) {
      return;
    }
    if (fontMenu) {
      closeFonts();
    } else {
      showFonts(button);
    }
  });
  document.addEventListener("mousedown", (event) => {
    const target = event.target as Element;
    if (
      fontMenu &&
      !fontMenu.contains(target) &&
      !target.closest("[data-font], [data-sheet-font]")
    ) {
      closeFonts();
    }
  });
  // Escape closes the list alone, before the canvas takes it to clear the selection.
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && fontMenu) {
        event.stopImmediatePropagation();
        event.preventDefault();
        closeFonts();
      }
    },
    true,
  );
  // The keys typed for a text just written before its field could take them wait for it,
  // rather than choose tools: with a large drawing, the field comes a moment later.
  addEventListener(
    "keydown",
    (event) => {
      if (!(typedAhead && pendingText) || typesText(event.target)) {
        return;
      }
      const next = typeAhead(typedAhead, event);
      if (next) {
        setTypedAhead(next);
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );
}
