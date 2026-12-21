/**
 * What the sheet of the crystal says under its view in 3D, which needs no WebGL: the
 * size of the block and of the engraving, its points, what was left out, and the
 * button of the export. A system without WebGL, such as a server without a graphics
 * card, gets them all the same, with the note of the 3D view of the model that says
 * why no view starts.
 */
import type { MessageKey } from "../../shared/i18n.ts";
import { escapeHtml } from "../html.ts";
import type { CrystalScene, ViewName } from "./index.ts";

export interface CrystalTexts {
  readonly text: (
    key: MessageKey,
    values?: Record<string, string | number>,
  ) => string;
  readonly locale: string;
}

/** The views that the sheet offers as buttons, and the one chosen, if any. */
export interface CrystalViews {
  readonly names: readonly ViewName[];
  readonly chosen: ViewName;
}

/** A number of mm in the language of the window, to a tenth. */
export function mmOf(value: number, locale: string): string {
  return value.toLocaleString(locale, { maximumFractionDigits: 1 });
}

/**
 * The controls under the view, as HTML: the buttons of the views and of the export, the
 * size of the block and of the engraving with its points, the warnings, how to turn it
 * and the note in which the export says where its file went. Without `views`, as where
 * the system gives no WebGL, there is no view to turn: a note says so in place of the
 * hint, and the export, the facts and the warnings stay.
 */
export function crystalControls(
  crystal: CrystalScene,
  { text, locale }: CrystalTexts,
  views: CrystalViews | null,
): string {
  const { block, box } = crystal;
  const sizes = text("crystal.block", {
    width: mmOf(block.width, locale),
    height: mmOf(block.height, locale),
    depth: mmOf(block.depth, locale),
  });
  const content = box
    ? text("crystal.content", {
        width: mmOf(box.x[1] - box.x[0], locale),
        height: mmOf(box.y[1] - box.y[0], locale),
        depth: mmOf(box.z[1] - box.z[0], locale),
      })
    : text("crystal.empty");
  const count =
    crystal.shown < crystal.count
      ? text("crystal.shown", {
          count: crystal.count.toLocaleString(locale),
          shown: crystal.shown.toLocaleString(locale),
        })
      : text("crystal.points", {
          count: crystal.count.toLocaleString(locale),
        });
  const warnings = [
    crystal.outside > 0
      ? text("crystal.outside", {
          count: crystal.outside.toLocaleString(locale),
        })
      : "",
    crystal.full ? text("crystal.full") : "",
    block.depth > 50 ? text("crystal.thick") : "",
  ].filter(Boolean);
  const buttons = views
    ? views.names
        .map(
          (name) =>
            `<button type="button" class="crystal3d-view${name === views.chosen ? " chosen" : ""}" data-crystal-view="${name}">${escapeHtml(text(`crystal.view.${name}` as MessageKey))}</button>`,
        )
        .join("")
    : "";
  const turning = views
    ? `<p class="crystal3d-hint">${escapeHtml(text("crystal.hint"))}</p>`
    : `<p class="crystal3d-note">${escapeHtml(text("model3d.failed", { reason: text("model3d.noWebgl") }))}</p>`;
  return `
      <div class="crystal3d-bar">${buttons}
        <button type="button" class="crystal3d-export" data-crystal-export>${escapeHtml(text("crystal.export"))}</button>
      </div>
      <p class="crystal3d-facts"><strong>${escapeHtml(sizes)}</strong> · ${escapeHtml(content)} · ${escapeHtml(count)}</p>
      ${warnings.map((warning) => `<p class="crystal3d-warning">${escapeHtml(warning)}</p>`).join("")}
      ${turning}
      <p class="crystal3d-note" aria-live="polite"></p>`;
}
