/**
 * What a click on the stack of the print passes does, and the brush that picks its
 * colours.
 */

import type { DrawObject } from "../../../shared/document/model.ts";
import { pictureShare } from "../../../shared/document/pass-look.ts";
import { colorAt } from "../../../shared/document/pass-mask.ts";
import { formatNumber } from "../../../shared/i18n.ts";
import type { View } from "../../canvas/view.ts";
import { locale, text } from "../../language.ts";
import {
  type PassAction,
  passAct,
  passField,
  strokeEdit as passStrokeEdit,
  pickEdit,
} from "../../pass-stack.ts";
import { stillThere } from "../../tools/select.ts";
import { canvas } from "../elements/index.ts";
import { showInspector } from "../inspector/index.ts";
import { pointIn } from "../marks/index.ts";
import { passPicture, passTarget, passUiNow } from "../pass-pictures/index.ts";
import {
  current,
  passStroke,
  passUi,
  selection,
  setPassStroke,
  setPassUi,
  view,
} from "../state/index.ts";
import { commit, liveRedraw, repaint } from "../view/index.ts";

/** The stack and the canvas shown again after a change of the stack's state. */
function passShowAgain() {
  if (current) {
    showInspector(current, stillThere(current, selection));
  }
  repaint();
}

/** Does what a button or a field of the stack asks. */
export async function passDo(
  picture: DrawObject & { kind: "image" },
  action: PassAction | null,
): Promise<void> {
  if (!action) {
    return;
  }
  if (action.kind === "edit") {
    setPassUi({ ...action.ui, note: "" });
    await commit(action.edit);
    return;
  }
  if (action.kind === "ui") {
    setPassUi(action.ui);
    passShowAgain();
    return;
  }
  if (action.kind === "open") {
    await window.app.printPass(
      action.pass === undefined
        ? { do: "open" }
        : { do: "open", pass: action.pass },
    );
    return;
  }
  const found = await window.app.printPass({ do: "align", id: picture.id });
  setPassUi({
    ...passUi,
    note:
      found && typeof found === "object" && "dx" in found
        ? text("pass.aligned", {
            dx: formatNumber(locale, found.dx),
            dy: formatNumber(locale, found.dy),
            turn: formatNumber(locale, found.turn),
            residual: formatNumber(locale, found.residual),
          })
        : found && typeof found === "object" && found.problem === "scan"
          ? text("pass.noScan")
          : text("pass.notAligned"),
  });
  passShowAgain();
}

/** A button of the stack. */
export async function passClick(what: string) {
  const picture = passTarget();
  if (picture) {
    await passDo(picture, passAct(picture, what, passUiNow()));
  }
}

/** A field of the stack, changed: a step, or the stack's own state; marked where it can't take what was typed. */
export function passChange(input: HTMLInputElement) {
  const picture = passTarget();
  if (!picture) {
    return;
  }
  const row = input.closest<HTMLElement>(".pass")?.dataset.passAt;
  const action = passField(
    picture,
    input.dataset.passField ?? "",
    input.type === "checkbox" ? String(input.checked) : input.value,
    row === undefined ? null : Number(row),
    passUiNow(),
  );
  if (!action) {
    input.setAttribute("aria-invalid", "true");
    return;
  }
  input.removeAttribute("aria-invalid");
  void passDo(picture, action);
}

/** A press of a tool of the mask on its picture: a colour picked, or a stroke begun; false elsewhere. */
export function passDown(event: PointerEvent, shownView: View): boolean {
  const picture = passTarget();
  const share = picture
    ? pictureShare(picture, false, pointIn(event, shownView))
    : null;
  if (!picture?.passes || !share) {
    return false;
  }
  if (passUi.tool === "pick" || passUi.tool === "pick-keep") {
    void passPicture(picture.src).then((small) => {
      const color = small ? colorAt(small, share[0], share[1]) : null;
      // The picture as it is now, with a pick that came in meanwhile.
      const now = passTarget();
      if (color && now?.id === picture.id) {
        void passDo(now, pickEdit(now, passUi, share, color));
      }
    });
    return true;
  }
  setPassStroke({ id: picture.id, points: [share] });
  canvas.setPointerCapture(event.pointerId);
  liveRedraw();
  return true;
}

export function wirePassActions(): void {
  canvas.addEventListener("pointermove", (event) => {
    const picture = passStroke && current?.objects[passStroke.id];
    if (!(passStroke && view && picture?.kind === "image")) {
      return;
    }
    // Beyond the picture, the stroke runs on along its edge.
    const local = pictureShare(picture, false, pointIn(event, view), true);
    if (local) {
      passStroke.points.push(local);
      liveRedraw();
    }
  });
  // A stroke that the system took away, as a gesture of the pen does, makes no step.
  canvas.addEventListener("pointercancel", () => {
    if (passStroke) {
      setPassStroke(null);
      liveRedraw();
    }
  });
  canvas.addEventListener("pointerup", () => {
    const stroke = passStroke;
    setPassStroke(null);
    const picture = stroke && current?.objects[stroke.id];
    if (stroke && picture?.kind === "image") {
      const action = passStrokeEdit(picture, passUi, stroke.points);
      void passDo(picture, action);
      // A mask with as many strokes as it takes gets no more: this one goes again.
      if (!action) {
        liveRedraw();
      }
    }
  });
}
