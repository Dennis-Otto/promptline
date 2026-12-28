/**
 * What a click on a button of the inspector does, and a value that is typed into a
 * field.
 */

import { leaveBlankEdit } from "../../../shared/blanks/use-blank.ts";
import { type Alignment, alignEdit } from "../../../shared/document/align.ts";
import { BACKGROUND_TOLERANCE } from "../../../shared/document/background.ts";
import { DEFAULT_BLEED } from "../../../shared/document/bleed.ts";
import {
  type ConstraintKind,
  constrainedParts,
  pairs,
  pathConstraints,
  pointIndex,
  relates,
  unconstrainEdit,
} from "../../../shared/document/constraints.ts";
import {
  dimensionEdit,
  dimensionsOf,
  undimensionEdit,
} from "../../../shared/document/dimension.ts";
import { rasterProblem } from "../../../shared/document/dither.ts";
import { fitPair, fitTextEdit } from "../../../shared/document/fit-text.ts";
import { fitsAt } from "../../../shared/document/fits.ts";
import { followWith } from "../../../shared/document/follow.ts";
import { cutOrderEdit } from "../../../shared/document/job.ts";
import {
  type DrawObject,
  isReserved,
  type Process,
} from "../../../shared/document/model.ts";
import {
  parameterEdit,
  renameParameterEdit,
} from "../../../shared/document/parametric.ts";
import { platesOf } from "../../../shared/document/plates.ts";
import { stickerEdit } from "../../../shared/document/print-cut.ts";
import { MAX_COPIES, repeatEdit } from "../../../shared/document/repeat.ts";
import { roundEdit } from "../../../shared/document/round.ts";
import { MAX_ALONG, spreadEdit } from "../../../shared/document/spread.ts";
import type { TextAlign } from "../../../shared/document/text.ts";
import { tracedEdit } from "../../../shared/document/trace.ts";
import { formatNumber } from "../../../shared/i18n.ts";
import { leaveStockEdit } from "../../../shared/stock/take-stock.ts";
import { sliderKey, valueOfSlider } from "../../adjust.ts";
import { MAX_BEND, snapBend } from "../../bend.ts";
import { formatPosition } from "../../canvas/grid.ts";
import { gradientEdit } from "../../gradient-editor.ts";
import {
  actionEdit,
  boxActionEdit,
  colorPickerHtml,
  crystalActEdit,
  type FieldKey,
  fieldEdit,
  foldingActionEdit,
  formatMm,
  ownMachineChange,
  ownMachineField,
  parseMm,
  plateActionEdit,
  readRepeat,
  topperChange,
} from "../../inspector.ts";
import { locale, text } from "../../language.ts";
import type { MenuCommand } from "../../menu.ts";
import { type BooleanOp, offsetEdit, strokeEdit } from "../../tools/boolean.ts";
import { stencilEdit, weldEdit } from "../../tools/letters.ts";
import {
  dragPoint,
  pointsEdit,
  toLocal,
  toPathData,
  toWorld,
} from "../../tools/points.ts";
import { boundsOf, nudgeRun, stillThere } from "../../tools/select.ts";
import type { Edit } from "../../tools/shapes.ts";
import { sizesEdit, textEdit, wordsEdit } from "../../tools/text.ts";
import { traceJob } from "../answers/index.ts";
import { openBlankSheet } from "../blanks/index.ts";
import { openCodeSheet } from "../codes/index.ts";
import { run } from "../commands/index.ts";
import { openCompare } from "../compare/index.ts";
import { makeDepth } from "../depth/index.ts";
import { constrain, setWork } from "../edits/index.ts";
import { inspector, panelPress } from "../elements/index.ts";
import { fontFor, sizeOfCaps } from "../fonts/index.ts";
import { changeGradient } from "../gradient/index.ts";
import { showWorkLayer } from "../imported/index.ts";
import { openInlaySheet } from "../inlay/index.ts";
import {
  fitting,
  inspectorRedraw,
  keepRatio,
  paintSwatches,
  setKeepRatio,
  setQuantity,
  showInspector,
  shownGradient,
} from "../inspector/index.ts";
import {
  changeLetters,
  chooseColor,
  closePicker,
  engraveMode,
  toggleMore,
} from "../inspector-fields/index.ts";
import { pictureJobs } from "../kit/index.ts";
import { openLayeredSheet } from "../layered/index.ts";
import { openLetteringSheet } from "../lettering/index.ts";
import { applyMaterialKerf, chooseMaterial } from "../material-choice/index.ts";
import { keepTestKerf, openCellPresetSheet } from "../materials/index.ts";
import { openMechanismSheet } from "../mechanism/index.ts";
import { openCrystalSheet } from "../model-sheets/index.ts";
import { openNamesSheet } from "../names/index.ts";
import { nestLive } from "../nesting/index.ts";
import { changeParameter, commitParameter } from "../parameters/index.ts";
import { passChange, passClick } from "../pass-actions/index.ts";
import {
  combine,
  commitSlider,
  contourHoles,
  contoursOf,
  engraveChosen,
  geometry,
  outlinesFor,
  tracingOf,
  transformPath,
} from "../paths/index.ts";
import { pickOnCanvas } from "../picking/index.ts";
import {
  backgroundStep,
  bleedStep,
  pictureStep,
  setCropping,
  stepOf,
} from "../picture-steps/index.ts";
import { plateShown } from "../plates/index.ts";
import { openSeriesSheet } from "../series/index.ts";
import { keepOwnMachines } from "../settings/index.ts";
import {
  constrainAngle,
  constrainDistance,
  constrainLength,
  constraintProblem,
  contourDistance,
  current,
  currentTab,
  freshText,
  measure,
  nestSpace,
  points,
  relating,
  repeatFields,
  roundRadius,
  selection,
  setConstrainAngle,
  setConstrainDistance,
  setConstrainLength,
  setConstraintProblem,
  setContourDistance,
  setFreshText,
  setNestSpace,
  setRelating,
  setRepeatFields,
  setRoundRadius,
  setSelection,
  setSliding,
  setSpacingGap,
  setSpreadCount,
  settings,
  sliderHold,
  sliding,
  solver,
  spacingGap,
  spreadCount,
} from "../state/index.ts";
import { addPeelTabs, openStickerSheet } from "../stickers/index.ts";
import { openStockSheet } from "../stock/index.ts";
import {
  alongTo,
  bendTo,
  changeTopper,
  outline,
  radiusFrom,
  unbent,
} from "../text/index.ts";
import { openVectorSheet } from "../vectorize/index.ts";
import { commit, repaint, showPlate } from "../view/index.ts";
import {
  openIronTemplateSheet,
  openVinylSheet,
  openWeedingSheet,
} from "../vinyl/index.ts";
import { openWrapSheet } from "../wrap/index.ts";

/**
 * Says below each field of the inspector that refused its value why: the tooltip alone
 * reaches only a mouse that rests on the field, and neither the keyboard nor a finger.
 */
function showRefusals() {
  const refused = new Map(
    [
      ...inspector.querySelectorAll<HTMLInputElement>(
        '.field input[aria-invalid="true"]',
      ),
    ].map((input) => {
      // A field of a button beside it says only that its number isn't one, or is too small.
      const why =
        input.title ||
        (parseMm(input.value) !== null
          ? text("refused.size")
          : input.closest(".field-mm")
            ? text("refused.length", { example: formatNumber(locale, "12.5") })
            : text("refused.number", { example: "90" }));
      return [input.name, { input, why }] as const;
    }),
  );
  for (const line of inspector.querySelectorAll<HTMLElement>(
    ".field-refused",
  )) {
    const name = line.dataset.field ?? "";
    if (refused.get(name)?.why === line.textContent) {
      refused.delete(name);
    } else {
      line.remove();
    }
  }
  for (const [name, { input, why }] of refused) {
    const field = input.closest<HTMLElement>(".field") as HTMLElement;
    const said = document.createElement("p");
    said.className = "field-refused";
    said.dataset.field = name;
    said.setAttribute("role", "alert");
    said.textContent = why;
    // Below its row, whose other field, such as the height beside a width, stays there.
    const beside = field.nextElementSibling;
    (beside instanceof HTMLElement &&
    beside.matches(".field") &&
    beside.offsetTop === field.offsetTop
      ? beside
      : field
    ).after(said);
  }
}

export function wireInspectorActions(): void {
  // A value typed into the inspector: Enter or leaving the field commits it as a step,
  // and a value that the field doesn't take says why.
  inspector.addEventListener("change", (event) => {
    const input = event.target as HTMLInputElement;
    // The browser takes the value of a field that a redraw takes away, typed by half.
    if (!current || inspectorRedraw.drawing) {
      return;
    }
    inspectorRedraw.taken();
    // Refused before, it says so again below where the new value is wrong too.
    input.removeAttribute("aria-invalid");
    // A field of the stack of prints of a picture on the O1.
    const passInput = input.closest<HTMLInputElement>("[data-pass-field]");
    if (passInput) {
      passChange(passInput);
      return;
    }
    // What the machine does with the selection, which goes onto the layer that does it.
    if (input.name === "work") {
      void setWork(input.value as Process);
      return;
    }
    // The machine of the artboard, or of the plate shown, and the material that lies on it.
    if (input.name === "machine") {
      void commit(
        input.value.startsWith("plate-")
          ? plateActionEdit(current, plateShown, input.value)
          : actionEdit(current, input.value, measure, settings.machines),
      );
      return;
    }
    if (input.name === "sheet-material") {
      chooseMaterial(input.value);
      return;
    }
    // The way of engraving a picture, chosen in its pop-up button.
    if (input.name === "raster-mode") {
      engraveMode(current, input.value);
      return;
    }
    // The expression of a parameter, which every field that names it follows.
    if (input.name === "parameter-expression") {
      const name =
        input.closest<HTMLElement>("[data-parameter]")?.dataset.parameter;
      if (name) {
        commitParameter(input, parameterEdit(current, name, input.value));
      }
      return;
    }
    // Its name, which every formula with it takes over.
    if (input.name === "parameter-rename") {
      const name =
        input.closest<HTMLElement>("[data-parameter]")?.dataset.parameter;
      const to = input.value.trim();
      if (name) {
        const edit = renameParameterEdit(current, name, to);
        if (edit && typeof edit !== "string") {
          inspectorRedraw.renamed(name, to);
        }
        commitParameter(input, edit);
      }
      return;
    }
    // A new parameter waits for its button, or Enter in its value.
    if (input.name === "parameter-name") {
      return;
    }
    if (input.name === "parameter-new") {
      return;
    }
    // The quantity of the price, which the inspector reckons anew.
    if (input.name === "quantity") {
      setQuantity(Math.max(1, Math.round(Number(input.value)) || 1));
      showInspector(current, stillThere(current, selection));
      return;
    }
    // The distance of the contour waits for its buttons, and so do the gap and the radius.
    if (input.name === "offset") {
      setContourDistance(input.value);
      return;
    }
    // So does the width of the bridges and connectors of letters.
    if (input.name === "letters-width") {
      return;
    }
    if (input.name === "constrain-length") {
      setConstrainLength(input.value);
      return;
    }
    if (input.name === "constrain-angle") {
      setConstrainAngle(input.value);
      return;
    }
    if (input.name === "constrain-distance") {
      setConstrainDistance(input.value);
      return;
    }
    // How many to spread along a side waits for its button.
    if (input.name === "spread-count") {
      setSpreadCount(input.value);
      return;
    }
    if (input.name === "spacing") {
      setSpacingGap(input.value);
      return;
    }
    if (input.name === "round-radius") {
      setRoundRadius(input.value);
      return;
    }
    // So does the space of a nesting, which says at once where the kerf needs more.
    if (input.name.startsWith("nest-")) {
      setNestSpace({
        ...nestSpace,
        [input.name.slice("nest-".length)]: input.value,
      });
      repaint();
      return;
    }
    // So do the numbers of a repeat.
    if (input.name.startsWith("repeat-")) {
      setRepeatFields({
        ...repeatFields,
        [input.name.slice("repeat-".length)]: input.value,
      });
      return;
    }
    // Where along its side, and how far across it, the one object follows.
    if (input.name.startsWith("follow-")) {
      const id = stillThere(current, selection)[0] as string;
      const follows = current.objects[id]?.follows;
      const typed = parseMm(input.value);
      // An empty turn lets the angle go; anything else that isn't a number is refused.
      const next =
        follows && (typed !== null || input.value.trim() === "")
          ? followWith(
              follows,
              input.name.slice("follow-".length) as "at" | "offset" | "turn",
              typed,
            )
          : null;
      if (!next) {
        input.setAttribute("aria-invalid", "true");
        input.title = text("refused.follow");
        return;
      }
      input.removeAttribute("aria-invalid");
      void commit({
        label: "Move an object along its side",
        operations: [{ type: "update-object", id, patch: { follows: next } }],
      });
      return;
    }
    // A slider of the adjustments, let go: the picture engraved so as one step.
    const slider = sliderKey(input.name);
    if (slider) {
      sliderHold.end();
      const id = stillThere(current, selection)[0] as string;
      // The steps of one slider in a row, as its arrow keys make them, undo takes back as one.
      const run = nudgeRun(sliding, [id, slider], performance.now());
      setSliding(run);
      void commitSlider({
        id,
        key: slider,
        value: valueOfSlider(slider, Number(input.value)),
        joins: run.key,
        tab: currentTab,
      });
      return;
    }
    // The adjustments of an engraved picture, which the page engraves anew.
    if (
      input.name === "threshold" ||
      input.name === "brightness" ||
      input.name === "contrast" ||
      input.name === "gamma" ||
      input.name === "sharpen" ||
      input.name === "linesPerMm" ||
      input.name === "cell"
    ) {
      const id = stillThere(current, selection)[0] as string;
      const picture = current.objects[id];
      const typed = parseMm(input.value);
      if (picture?.kind !== "image" || !picture.raster) {
        return;
      }
      const raster = { ...picture.raster, [input.name]: typed ?? Number.NaN };
      if (rasterProblem(raster)) {
        input.setAttribute("aria-invalid", "true");
        input.title = text("refused.raster");
        return;
      }
      input.removeAttribute("aria-invalid");
      void engraveChosen(id, raster);
      return;
    }
    // How much more the radius of a text is than that of the object it takes it from.
    if (input.name === "arcFrom-offset") {
      const id = stillThere(current, selection)[0] as string;
      const object = current.objects[id];
      const typed = parseMm(input.value);
      const arcFrom = object?.kind === "text" ? object.arcFrom : undefined;
      const made =
        arcFrom && typed !== null && Math.abs(typed) <= 1000
          ? radiusFrom(current, id, { ...arcFrom, offset: typed })
          : null;
      if (!made) {
        input.setAttribute("aria-invalid", "true");
        input.title = text("refused.arcFrom");
        return;
      }
      input.removeAttribute("aria-invalid");
      void commit(made);
      return;
    }
    // Where along its curve a text runs, and how far above it.
    if (input.name === "along-at" || input.name === "along-offset") {
      const id = stillThere(current, selection)[0] as string;
      const object = current.objects[id];
      const typed = parseMm(input.value);
      const along = object?.kind === "text" ? object.along : undefined;
      const next =
        along && typed !== null
          ? input.name === "along-at"
            ? typed >= 0 && typed <= 100
              ? { ...along, at: Math.round(typed * 10) / 1000 }
              : null
            : Math.abs(typed) <= 1000
              ? { ...along, offset: typed }
              : null
          : null;
      const made = next ? alongTo(id, next) : null;
      if (!made) {
        input.setAttribute("aria-invalid", "true");
        input.title = text("refused.along");
        return;
      }
      input.removeAttribute("aria-invalid");
      void commit(made);
      return;
    }
    // The angle of a bent text, from its slider, as one step when it is let go.
    if (input.name === "bend-angle") {
      sliderHold.end();
      const made = bendTo(snapBend(Number(input.value)));
      if (made) {
        void commit(made);
      }
      return;
    }
    // The angle typed beside the slider, at most a whole circle either way.
    if (input.name === "bend-degrees") {
      const typed = parseMm(input.value);
      const made =
        typed === null
          ? null
          : bendTo(Math.max(-MAX_BEND, Math.min(MAX_BEND, typed)));
      if (!made) {
        input.setAttribute("aria-invalid", "true");
        return;
      }
      input.removeAttribute("aria-invalid");
      void commit(made);
      return;
    }
    // The radius of a bent text, in the direction it bends.
    if (input.name === "bend-radius") {
      const id = stillThere(current, selection)[0] as string;
      const object = current.objects[id];
      const typed = parseMm(input.value);
      const edit =
        object?.kind === "text" && typed !== null && typed > 0
          ? textEdit(
              current,
              id,
              { arc: (object.arc ?? 0) < 0 ? -typed : typed },
              outline,
              {
                size: text("refused.size"),
                empty: text("refused.text"),
                layout: text("refused.lineHeight"),
              },
            )
          : text("refused.bend");
      if (typeof edit === "string") {
        input.setAttribute("aria-invalid", "true");
        input.title = edit;
        return;
      }
      input.removeAttribute("aria-invalid");
      void commit(edit);
      return;
    }
    // The words of a text, whose outline the font of the page gives: those of a text
    // just written join the step that wrote it, and an emptied text goes.
    if (input.name === "text") {
      const id = stillThere(current, selection)[0];
      const fresh = freshText?.id === id ? freshText : null;
      setFreshText(null);
      const edit = id
        ? wordsEdit(current, id, input.value, outline, {
            size: text("refused.size"),
            empty: text("refused.text"),
          })
        : null;
      if (typeof edit === "string") {
        input.setAttribute("aria-invalid", "true");
        input.title = edit;
        return;
      }
      input.removeAttribute("aria-invalid");
      void commit(edit && fresh ? { ...edit, joins: fresh.joins } : edit);
      return;
    }
    // The size and the layout of a text.
    if (
      input.name === "fontSize" ||
      input.name === "capHeight" ||
      input.name === "letterSpacing" ||
      input.name === "lineHeight" ||
      input.name === "arc"
    ) {
      const ids = stillThere(current, selection);
      const [id] = ids;
      const number = parseMm(input.value) ?? Number.NaN;
      const refused = {
        size: text("refused.size"),
        empty: text("refused.text"),
        layout: text("refused.lineHeight"),
      };
      const edit = !id
        ? null
        : ids.length > 1
          ? sizesEdit(current, ids, number, outline, refused)
          : textEdit(
              current,
              id,
              input.name === "capHeight"
                ? { fontSize: sizeOfCaps(current.objects[id], number) }
                : { [input.name]: number },
              outline,
              refused,
            );
      if (typeof edit === "string") {
        input.setAttribute("aria-invalid", "true");
        input.title = edit;
        return;
      }
      input.removeAttribute("aria-invalid");
      void commit(edit);
      return;
    }
    // The place of the selected point of a path.
    if ((input.name === "pointX" || input.name === "pointY") && points) {
      const object = current.objects[points.id];
      const selected = points.selected;
      const anchor =
        selected && points.parts[selected.part]?.anchors[selected.index];
      const value = parseMm(input.value);
      if (!(object && selected && anchor && value !== null)) {
        input.setAttribute("aria-invalid", "true");
        return;
      }
      const world = toWorld(object.transform, anchor.at);
      const target: [number, number] =
        input.name === "pointX" ? [value, world[1]] : [world[0], value];
      const local = toLocal(object.transform, target);
      if (local) {
        const moved = dragPoint(points.parts, selected, local, false);
        // A path with constraints keeps them, the typed point staying where it was put.
        const constraints = pathConstraints(object);
        const next =
          (solver && constraints.length > 0
            ? constrainedParts(
                moved,
                constraints,
                [pointIndex(moved, selected.part, selected.index)],
                solver,
              )
            : null) ?? moved;
        points.parts = next;
        points.d = toPathData(next);
        void commit(pointsEdit(current, points.id, next, "Move a point"));
      }
      return;
    }
    // The angle of a linear gradient, in degrees.
    if (input.name === "gradientAngle") {
      const gradient = shownGradient();
      const angle = parseMm(input.value);
      if (gradient && angle !== null) {
        void commit(
          gradientEdit(current, selection, {
            ...gradient,
            angle: Math.round(angle * 100) / 100,
          }),
        );
      } else {
        input.setAttribute("aria-invalid", "true");
      }
      return;
    }
    // The picker of the system, from the picker of colours, sets its colour at once.
    const picker = input.closest<HTMLElement>(".color-picker");
    if (picker) {
      void chooseColor(
        picker.dataset.for as "fill" | "stroke" | "stop",
        input.value,
      );
      return;
    }
    // A field of the user's own machine changes the settings, not the drawing.
    if (
      input.name === "machineName" ||
      input.name === "machineFinest" ||
      input.name === "machineLines"
    ) {
      const machines = ownMachineField(
        current,
        settings.machines,
        input.name,
        input.value,
        locale,
      );
      if (typeof machines === "string") {
        input.setAttribute("aria-invalid", "true");
        input.title = machines;
        return;
      }
      input.removeAttribute("aria-invalid");
      input.defaultValue = input.value;
      void keepOwnMachines(machines, null);
      return;
    }
    // A number of a cake topper: the topper drawn anew in its font.
    const topper = topperChange(
      current,
      selection,
      input.name,
      input.value,
      locale,
    );
    if (typeof topper === "string") {
      input.setAttribute("aria-invalid", "true");
      input.title = topper;
      return;
    }
    if (topper) {
      input.removeAttribute("aria-invalid");
      input.defaultValue = input.value;
      void changeTopper(topper.group, topper.topper);
      return;
    }
    const edit = fieldEdit(
      current,
      selection,
      input.name as FieldKey,
      input.value,
      measure,
      locale,
      transformPath,
      keepRatio,
    );
    if (typeof edit === "string") {
      input.setAttribute("aria-invalid", "true");
      input.title = edit;
      return;
    }
    input.removeAttribute("aria-invalid");
    // The value is taken: the inspector shows it again as the document has it.
    input.defaultValue = input.value;
    if (edit) {
      void commit(edit);
    } else {
      repaint();
    }
  });
  inspector.addEventListener("submit", (event) => event.preventDefault());
  // A press that left the field finds its button where it was, so the line waits for its end.
  new MutationObserver(() => {
    if (!panelPress.holds("refusals", showRefusals)) {
      showRefusals();
    }
  }).observe(inspector, {
    attributes: true,
    attributeFilter: ["aria-invalid"],
    subtree: true,
  });
  inspector.addEventListener("click", (event) => {
    const target = event.target as Element;
    const more = target.closest<HTMLElement>("button[data-more]");
    if (more) {
      toggleMore(more);
      return;
    }
    // The chain in the width: a typed width or height keeps the proportions, or not.
    if (target.closest("button[data-ratio]")) {
      event.preventDefault();
      setKeepRatio(!keepRatio);
      repaint();
      return;
    }
    // A button below the fields, such as a size of the artboard, or the box of a helper
    // or of an area kept free, which acts at once; the other boxes qualify a button.
    const act = target.closest<HTMLElement>(
      'button[data-act], input[data-act="helper"], input[data-act="reserved"]',
    );
    if (act && current) {
      const what = act.dataset.act as string;
      if (what === "work:layer" || what === "work:material") {
        showWorkLayer(what === "work:material");
      } else if (what.startsWith("pass:")) {
        void passClick(what);
      } else if (what.startsWith("parameter:")) {
        changeParameter(what, act);
      } else if (what.startsWith("gradient:")) {
        void changeGradient(what.slice("gradient:".length));
      } else if (what.startsWith("box:")) {
        const edit = boxActionEdit(current, selection, what, locale);
        void commit(typeof edit === "string" ? null : edit);
      } else if (what.startsWith("folding:")) {
        void commit(foldingActionEdit(current, selection, what));
      } else if (what === "test:preset") {
        openCellPresetSheet();
      } else if (what.startsWith("test:kerf:")) {
        void keepTestKerf(Number(what.slice("test:kerf:".length)));
      } else if (what === "test:apply-kerf") {
        void applyMaterialKerf("test");
      } else if (what === "mechanism:edit") {
        // The sheet of the hinge or the lock with its numbers, which Make draws anew.
        const group = current.objects[selection[0] as string]?.group;
        if (group) {
          void openMechanismSheet(group);
        }
      } else if (what === "topper:bar") {
        // The bar under the letters of a topper, on or off: the topper drawn anew.
        const change = topperChange(current, selection, what, "", locale);
        if (change && typeof change !== "string") {
          void changeTopper(change.group, change.topper);
        }
      } else if (what === "letters:stencil" || what === "letters:weld") {
        // Bridges for the islands of the letters, or the letters welded into one
        // piece, at the width typed beside them, along a bar where its box says.
        const field = inspector.querySelector<HTMLInputElement>(
          'input[name="letters-width"]',
        );
        const width = parseMm(field?.value ?? "");
        if (width === null || width <= 0) {
          field?.setAttribute("aria-invalid", "true");
          return;
        }
        const bar =
          inspector.querySelector<HTMLInputElement>(
            'input[data-act="letters:bar"]',
          )?.checked === true;
        void changeLetters(act, (shown, ids) =>
          what === "letters:stencil"
            ? stencilEdit(shown, ids, width, outlinesFor(shown, ids))
            : weldEdit(
                shown,
                ids[0] as string,
                { bar, width },
                outlinesFor(shown, ids),
              ),
        ).then((changed) => {
          if (!changed) {
            act.title = text(
              what === "letters:stencil" ? "letters.none" : "letters.noWeld",
            );
            act.setAttribute("aria-invalid", "true");
          }
        });
      } else if (what.startsWith("align:")) {
        void commit(
          alignEdit(
            current,
            stillThere(current, selection),
            what.slice("align:".length) as Alignment,
            (object) => boundsOf(object, measure),
          ),
        );
      } else if (what.startsWith("space:")) {
        const gap = parseMm(spacingGap);
        if (gap === null || gap < 0) {
          inspector
            .querySelector('input[name="spacing"]')
            ?.setAttribute("aria-invalid", "true");
          return;
        }
        void commit(
          alignEdit(
            current,
            stillThere(current, selection),
            what.slice("space:".length) as Alignment,
            (object) => boundsOf(object, measure),
            gap,
          ),
        );
      } else if (what === "round") {
        const radius = parseMm(roundRadius);
        const edit =
          radius !== null && radius > 0
            ? roundEdit(current, stillThere(current, selection), radius)
            : null;
        if (!edit) {
          inspector
            .querySelector('input[name="round-radius"]')
            ?.setAttribute("aria-invalid", "true");
          return;
        }
        void commit(edit);
      } else if (what === "dimension") {
        // A second click takes the dimension lines of the selection away again.
        const shown = dimensionsOf(current, stillThere(current, selection));
        if (shown.length > 0) {
          void commit(undimensionEdit(current, shown));
          return;
        }
        const made = dimensionEdit(
          current,
          stillThere(current, selection),
          (words, size) => outline(words, size),
          (mm) => `${formatNumber(locale, formatPosition(mm))} mm`,
          text("dimension.layer"),
        );
        void commit(made);
      } else if (what === "cut-order") {
        const edit = cutOrderEdit(current);
        if (edit) {
          void commit(edit);
        }
      } else if (what === "series") {
        openSeriesSheet();
      } else if (what === "fits:place") {
        // The copies that the count laid, as one step, while the drawing is as it counted.
        if (fitting?.done && fitting.document === current && fitting.matrices) {
          void commit(
            fitsAt(current, fitting.part, fitting.matrices, fitting.capped),
          );
        }
      } else if (what === "fit-text") {
        // The text as large as it fits into the shape, its words broken where the box beside it says.
        const document = current;
        const pair = fitPair(document, stillThere(document, selection));
        const words = pair ? document.objects[pair.text] : undefined;
        const lines =
          inspector.querySelector<HTMLInputElement>(
            'input[data-act="fit-text:lines"]',
          )?.checked === true;
        if (pair && words?.kind === "text") {
          void fontFor(words.fontFamily).then((font) => {
            const made = font
              ? fitTextEdit(document, pair.text, pair.shape, font, { lines })
              : null;
            if (typeof made === "string" || !made) {
              act.title = text("fitText.none");
              act.setAttribute("aria-invalid", "true");
              return;
            }
            if (current === document) {
              void commit(made);
            }
          });
        }
      } else if (what === "nest" || what === "nest:sheet") {
        // By their shapes, interlocked; turned by the degree where the box beside it
        // says; on one sheet, within the sheet that the O1 and the cutter both take.
        const turn =
          inspector.querySelector<HTMLInputElement>(
            'input[data-act="nest:turn"]',
          )?.checked === true;
        void nestLive(turn, what === "nest:sheet");
      } else if (what.startsWith("repeat:")) {
        const repeat = readRepeat(
          repeatFields,
          what === "repeat:grid" ? "grid" : "circle",
          locale,
        );
        const ids = stillThere(current, selection);
        const made =
          typeof repeat === "string"
            ? repeat
            : repeatEdit(current, ids, repeat, (object) =>
                boundsOf(object, measure),
              );
        if (typeof made === "string") {
          // The numbers are right each by itself, so the copies are too many.
          act.title =
            typeof repeat === "string"
              ? repeat
              : text("refused.repeatMany", { most: MAX_COPIES });
          act.setAttribute("aria-invalid", "true");
          return;
        }
        setSelection([...ids, ...made.ids]);
        void commit(made);
      } else if (what === "crop") {
        setCropping(stillThere(current, selection)[0] ?? null);
      } else if (what === "follow:pick") {
        // The next click on a side of a path takes it; Escape gives it up.
        pickOnCanvas("follow", act, "follow.pickHint");
      } else if (what === "follow:spread") {
        const id = stillThere(current, selection)[0] as string;
        const made = spreadEdit(current, id, Number(spreadCount.trim()));
        if (typeof made === "string") {
          // The object follows a side, or the button wouldn't be there: the count is wrong.
          act.title = text("refused.spread", { most: MAX_ALONG });
          act.setAttribute("aria-invalid", "true");
          return;
        }
        setSelection(made.ids);
        void commit(made);
      } else if (what === "centre:pick") {
        // The next click on another object takes it; Escape gives it up.
        pickOnCanvas("centre", act, "centre.pickHint");
      } else if (what === "centre:release") {
        const id = stillThere(current, selection)[0] as string;
        void commit({
          label: "Let an object go of a centre",
          operations: [
            { type: "update-object", id, patch: { centres: undefined } },
          ],
        });
      } else if (what === "wrap-picture") {
        void openWrapSheet();
      } else if (what === "crystal-show") {
        void openCrystalSheet();
      } else if (what === "crystal-model3d") {
        // The picture's subject made a model of 3D here on the computer, as the bar shows.
        const id = stillThere(current, selection)[0] as string;
        void window.app.pictureModel3d(id, "local").then((made) => {
          if (made && current?.objects[made]) {
            setSelection([made]);
            repaint();
          }
        });
      } else if (what.startsWith("crystal-")) {
        // The block of the crystal, or how the selection lies inside it.
        void commit(crystalActEdit(current, selection, what));
      } else if (what === "helper") {
        // Every selected object only helps to draw, or none does any more, nor keeps an
        // area free.
        const ids = stillThere(current, selection);
        const helper = !ids.every(
          (id) => current?.objects[id]?.helper === true,
        );
        void commit({
          label: helper ? "Make objects helpers" : "Make helpers objects again",
          operations: ids.map((id) => ({
            type: "update-object" as const,
            id,
            patch: helper ? { helper } : { helper, reserved: undefined },
          })),
        });
      } else if (what === "reserved") {
        // Every selected object keeps an area of the material free, as a helper, or none
        // does any more and each stays a helper.
        const shown = current;
        const ids = stillThere(shown, selection);
        const reserved = !ids.every((id) =>
          isReserved(shown.objects[id] as DrawObject),
        );
        void commit({
          label: reserved ? "Keep areas free" : "Free the areas kept free",
          operations: ids.map((id) => ({
            type: "update-object" as const,
            id,
            patch: reserved
              ? { helper: true, reserved: true }
              : { reserved: undefined },
          })),
        });
      } else if (what === "arcFrom:pick") {
        // The next click on a circle, an ellipse or a path takes its radius.
        pickOnCanvas("arcFrom", act, "arcFrom.pickHint");
      } else if (what === "arcFrom:release") {
        const id = stillThere(current, selection)[0] as string;
        void commit({
          label: "Keep the radius of a text as it is",
          operations: [
            { type: "update-object", id, patch: { arcFrom: undefined } },
          ],
        });
      } else if (what === "along:pick") {
        // The next click on a path, a rectangle or a circle takes it; Escape gives it up.
        pickOnCanvas("along", act, "along.pickHint");
      } else if (what === "along:release") {
        const id = stillThere(current, selection)[0] as string;
        void commit(unbent(current, id));
      } else if (what === "along:flip") {
        const id = stillThere(current, selection)[0] as string;
        const object = current.objects[id];
        const along = object?.kind === "text" ? object.along : undefined;
        if (along) {
          void commit(alongTo(id, { ...along, flip: !along.flip }));
        }
      } else if (what === "arcFrom:flip") {
        // The radius taken, along the bottom of the circle or its top again.
        const id = stillThere(current, selection)[0] as string;
        const object = current.objects[id];
        if (object?.kind === "text" && object.arcFrom) {
          void commit(
            radiusFrom(current, id, {
              ...object.arcFrom,
              down: !object.arcFrom.down,
            }),
          );
        }
      } else if (what === "follow:release") {
        const id = stillThere(current, selection)[0] as string;
        void commit({
          label: "Let an object go of its side",
          operations: [
            { type: "update-object", id, patch: { follows: undefined } },
          ],
        });
      } else if (what.startsWith("unconstrain:")) {
        // A constraint of the list of the selected path, taken off.
        const [, from, kind] = what.split(":");
        const id = stillThere(current, selection)[0] as string;
        const made = unconstrainEdit(
          current,
          id,
          Number(from),
          kind as ConstraintKind,
        );
        if (typeof made !== "string") {
          void commit(made);
        }
      } else if (what.startsWith("constrain:")) {
        const selected = points?.selected;
        const path = points ? current.objects[points.id] : undefined;
        if (!(points && selected && path)) {
          return;
        }
        // Before the solver loads, constrain says so below the buttons.
        const kind = what.slice("constrain:".length) as ConstraintKind;
        const from = pointIndex(points.parts, selected.part, selected.index);
        setConstraintProblem(null);
        if (what === "constrain:pin-on") {
          // A pin on another object comes off again; else the next click picks its point.
          const linked = pathConstraints(path).some(
            (each) => each.from === from && each.on,
          );
          if (linked) {
            void commit(
              unconstrainEdit(current, points.id, from, "pin") as Edit,
            );
            return;
          }
          setRelating(
            relating?.kind === "pin-on" ? null : { kind: "pin-on", from },
          );
          repaint();
          return;
        }
        // A button of a constraint that the side keeps frees it again, unless the field of
        // its length or its angle says something new, which it keeps in its place.
        const kept = pathConstraints(path).find(
          (each) => each.from === from && each.kind === kind,
        );
        if (kept && relating?.kind !== kind) {
          const typed = parseMm(
            kind === "angle"
              ? constrainAngle
              : kind === "distance"
                ? constrainDistance
                : constrainLength,
          );
          const was =
            kind === "angle" ? Math.abs(kept.angle ?? 0) : (kept.length ?? 0);
          const changed =
            (kind === "length" || kind === "angle" || kind === "distance") &&
            typed !== null &&
            Math.abs(typed - was) >= 0.01;
          if (!changed) {
            const freed = unconstrainEdit(current, points.id, from, kind);
            // The side keeps the constraint, which unconstrainEdit frees.
            void commit(freed as Edit);
            return;
          }
          if (kind === "angle") {
            setConstraintProblem(
              constrain({
                kind,
                from,
                ...(kept.other === undefined ? {} : { other: kept.other }),
                angle: typed as number,
              }),
            );
            if (constraintProblem) {
              repaint();
            }
            return;
          }
          if (kind === "distance") {
            setConstraintProblem(
              constrain({
                kind,
                from,
                other: kept.other as number,
                length: typed as number,
              }),
            );
            if (constraintProblem) {
              repaint();
            }
            return;
          }
        }
        if (relates(kind) || pairs(kind)) {
          // The other side, or the other point, comes from the next click on a point;
          // again, and it doesn't.
          setRelating(relating?.kind === kind ? null : { kind, from });
          repaint();
          return;
        }
        setRelating(null);
        const length = parseMm(constrainLength);
        setConstraintProblem(
          constrain({
            kind,
            from,
            ...(kind === "length" ? { length: length ?? 0 } : {}),
          }),
        );
        if (constraintProblem) {
          repaint();
        }
      } else if (what === "trace:colors") {
        // The picture in its colours, each a drawing above it, as a color cutter takes them:
        // the sheet shows them first, and how many there are.
        openVectorSheet(
          stillThere(current, selection)[0] as string,
          null,
          "colors",
        );
      } else if (what === "depth" || what === "depth:local") {
        void makeDepth("local");
      } else if (what === "depth:picture-model") {
        void makeDepth("picture-model");
      } else if (what === "ppi") {
        // Kept at 500 pixels per inch of its size from now on, as the bar above the
        // canvas shows while the main process makes it so.
        const id = stillThere(current, selection)[0] as string;
        act.setAttribute("disabled", "");
        void window.app.picturePpi(id);
      } else if (what === "background") {
        // The plain background clear, from the edges inwards; else why not.
        const id = stillThere(current, selection)[0] as string;
        void pictureStep(
          id,
          async (shown) =>
            stepOf(await backgroundStep(shown, id, BACKGROUND_TOLERANCE, 1)),
          () => {},
          () => {
            act.title = text("inspector.removeBackgroundNothing");
            act.setAttribute("aria-invalid", "true");
          },
        );
      } else if (what === "layered") {
        const id = stillThere(current, selection)[0] as string;
        if (current.objects[id]?.kind === "image") {
          openLayeredSheet(id);
        }
      } else if (what === "vectorize") {
        const id = stillThere(current, selection)[0] as string;
        const picture = current.objects[id];
        if (picture?.kind === "image") {
          openVectorSheet(id, picture.raster?.threshold ?? null);
        }
      } else if (what === "trace") {
        // The dark shapes of a picture as a drawing above it, by its threshold or its own.
        const id = stillThere(current, selection)[0] as string;
        void pictureStep(
          id,
          async (shown, picture) => {
            const made = await pictureJobs(
              traceJob(picture, picture.raster?.threshold ?? null),
            );
            return made?.d
              ? tracedEdit(
                  shown,
                  id,
                  made.d,
                  text("inspector.tracedOf", { name: picture.name }),
                )
              : null;
          },
          (made) => {
            setSelection([made.id]);
          },
          () => {
            act.title = text("inspector.traceNothing");
            act.setAttribute("aria-invalid", "true");
          },
        );
      } else if (what === "raster:compare") {
        // Each method side by side, as it engraves; a click on one takes it.
        openCompare(stillThere(current, selection)[0] as string);
      } else if (what.startsWith("raster:")) {
        engraveMode(current, what.slice("raster:".length));
      } else if (what.startsWith("menu:")) {
        // A command of the menus that the inspector offers too, such as Group.
        void run(what.slice("menu:".length) as MenuCommand);
      } else if (what.startsWith("textAlign:")) {
        const id = stillThere(current, selection)[0] as string;
        const edit = textEdit(
          current,
          id,
          { align: what.slice("textAlign:".length) as TextAlign },
          outline,
          { size: text("refused.size"), empty: text("refused.text") },
        );
        void commit(typeof edit === "string" ? null : edit);
      } else if (what === "outline-stroke") {
        // The areas of the strokes become the selection, as a combination does.
        const edit = strokeEdit(
          current,
          stillThere(current, selection),
          geometry,
        );
        setSelection(
          (edit?.operations ?? []).flatMap((operation) =>
            operation.type === "add-object" ? [operation.object.id] : [],
          ),
        );
        void commit(edit);
      } else if (what.startsWith("boolean:")) {
        void combine(what.slice("boolean:".length) as BooleanOp);
      } else if (what === "code") {
        // The sheet of the code opens with what it says, as a double click opens it.
        openCodeSheet(stillThere(current, selection)[0] as string);
      } else if (what === "lettering") {
        // The sheet of the name that stands in the design.
        openLetteringSheet(stillThere(current, selection)[0]);
      } else if (what === "names") {
        // The sheet of a list of names, each drawn into the design.
        void openNamesSheet();
      } else if (what === "weeding") {
        // A sheet asks for the margin and which way the lines run.
        openWeedingSheet();
      } else if (what === "vinyl") {
        // A sheet asks how the colours meet, the weeding and whether it irons on.
        openVinylSheet();
      } else if (what === "iron-template") {
        // A sheet asks what the design goes on, where, and what the template is of.
        openIronTemplateSheet();
      } else if (what === "inlay") {
        // A sheet asks for the materials, their kerfs and the fit.
        openInlaySheet();
      } else if (what === "sticker-sheet") {
        // A sheet asks for its size, the gap, the cut and the peel help.
        openStickerSheet();
      } else if (what === "peel-tabs") {
        addPeelTabs();
      } else if (what === "sticker") {
        // Printed, and cut along its contour at the distance typed.
        const typed = parseMm(contourDistance);
        const ids = stillThere(current, selection);
        if (typed === null || typed <= 0) {
          inspector
            .querySelector('input[name="offset"]')
            ?.setAttribute("aria-invalid", "true");
          return;
        }
        const shown = current;
        const holes = contourHoles();
        void tracingOf(shown, ids, holes).then(async (tracing) => {
          // Nothing where the drawing changed while its pictures were traced.
          if (current !== shown) {
            return;
          }
          const made = stickerEdit(
            shown,
            ids,
            await contoursOf(shown, ids, typed, tracing, holes),
            text("sticker.layer"),
          );
          // Its pictures bleed beyond the cut, in the same step.
          const bled =
            made && (await bleedStep(shown, ids, typed + DEFAULT_BLEED));
          if (current !== shown) {
            return;
          }
          await commit(
            made && bled
              ? {
                  label: made.label,
                  operations: [...bled.operations, ...made.operations],
                }
              : made,
          );
        });
      } else if (what.startsWith("contour:")) {
        const typed = parseMm(contourDistance);
        if (typed === null || typed <= 0) {
          inspector
            .querySelector('input[name="offset"]')
            ?.setAttribute("aria-invalid", "true");
          return;
        }
        // A picture's contour follows what it shows, traced from its pixels off the page.
        const shown = current;
        const ids = stillThere(shown, selection);
        const holes = contourHoles();
        void tracingOf(shown, ids, holes).then((tracing) =>
          current === shown
            ? commit(
                offsetEdit(
                  shown,
                  ids,
                  what === "contour:in" ? -typed : typed,
                  tracing,
                  (name) => text("inspector.contourOf", { name }),
                  holes,
                ),
              )
            : undefined,
        );
      } else if (what === "save-machine" || what === "remove-machine") {
        const mm = (value: number) => formatNumber(locale, formatMm(value));
        const change = ownMachineChange(
          current,
          what,
          settings.machines,
          text("machine.ownName", {
            width: mm(current.artboard.width),
            height: mm(current.artboard.height),
          }),
        );
        if (change) {
          void keepOwnMachines(change.machines, change.edit);
        }
      } else if (what === "blanks") {
        void openBlankSheet();
      } else if (what === "save-blank") {
        void openBlankSheet("current");
      } else if (what === "leave-blank") {
        void commit(leaveBlankEdit(current));
      } else if (what === "stock") {
        void openStockSheet();
      } else if (what === "stock-fit") {
        void openStockSheet("fit");
      } else if (what === "stock-book") {
        void openStockSheet("book");
      } else if (what === "leave-stock") {
        void commit(leaveStockEdit(current));
      } else if (what.startsWith("plate-")) {
        // The machine of the plate shown, or its sides; a new back shows its plate.
        const before = platesOf(current);
        const front = plateShown;
        void commit(plateActionEdit(current, plateShown, what)).then((done) => {
          if (
            done &&
            what === "plate-back" &&
            current &&
            platesOf(current) > before
          ) {
            showPlate(front + 1);
          }
        });
      } else {
        void commit(actionEdit(current, what, measure, settings.machines));
      }
      return;
    }
    const choose = target.closest<HTMLElement>("[data-choose]");
    if (choose) {
      const picker = choose.closest<HTMLElement>(
        ".color-picker",
      ) as HTMLElement;
      void chooseColor(
        picker.dataset.for as "fill" | "stroke" | "stop",
        choose.dataset.choose as string,
      );
      return;
    }
    const pick = target.closest<HTMLElement>("[data-pick]");
    if (!pick) {
      return;
    }
    event.preventDefault();
    const field = pick.dataset.pick as "fill" | "stroke" | "stop";
    const open = inspector.querySelector<HTMLElement>(".color-picker");
    closePicker();
    if (open?.dataset.for === field) {
      return;
    }
    const input = inspector.querySelector<HTMLInputElement>(
      `input[name="${field}"]`,
    );
    (
      pick.closest(".field") ?? pick.closest(".gradient-tools")
    )?.insertAdjacentHTML(
      "afterend",
      colorPickerHtml(
        field,
        field === "stop" ? (pick.dataset.color ?? "") : (input?.value ?? ""),
        locale,
        // Of several objects, whose fills may differ, the picker takes a colour alone.
        field === "fill" &&
          current &&
          stillThere(current, selection).length === 1
          ? ((
              inspector.querySelector<HTMLElement>(
                '.gradient-kind [aria-pressed="true"]',
              )?.dataset.act ?? "gradient:none"
            ).slice("gradient:".length) as "none" | "linear" | "radial")
          : null,
      ),
    );
    const picker = inspector.querySelector<HTMLElement>(".color-picker");
    if (picker) {
      paintSwatches(picker);
      picker
        .querySelector<HTMLElement>('[aria-pressed="true"], [data-choose]')
        ?.focus();
    }
  });
}
