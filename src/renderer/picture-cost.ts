/**
 * What a click costs that has the picture model make a picture at once, on the button and
 * in the menu that start it: a model of an API charges the user's own key, by a price that
 * the provider names or by what the picture took, and the plan of ChatGPT pays the others.
 */
import type { Text } from "../shared/i18n.ts";
import {
  estimateOf,
  formatDollars,
  paidModel,
} from "../shared/picture-models.ts";
import type { PictureModel } from "../shared/settings.ts";

/** What the button of the inspector and the command of the menu are that buy a picture. */
const BUYS: ReadonlySet<string> = new Set([
  "depth:picture-model",
  "depth-map-picture-model",
]);

/** The name of a button that has the model make one picture, with what it will cost. */
export function pricedLabel(
  label: string,
  model: PictureModel,
  text: Text,
): string {
  const cost = estimateOf(model, 1);
  if (cost !== undefined) {
    return `${label} (${text("chat.pictureJobEstimate", { cost: formatDollars(text, cost) })})`;
  }
  return paidModel(model) ? `${label} (${text("pictures.charged")})` : label;
}

/** The actions of the inspector with what those cost that buy a picture. */
export function pricedActions<
  Shown extends {
    readonly actions?:
      | readonly { readonly act: string; readonly label: string }[]
      | undefined;
  },
>(shown: Shown, model: PictureModel, text: Text): Shown {
  return shown.actions?.some((each) => BUYS.has(each.act))
    ? {
        ...shown,
        actions: shown.actions.map((each) =>
          BUYS.has(each.act)
            ? { ...each, label: pricedLabel(each.label, model, text) }
            : each,
        ),
      }
    : shown;
}

/** The items of a menu with what those cost that buy a picture. */
export function pricedItems<Item extends object>(
  items: readonly Item[],
  model: PictureModel,
  text: Text,
): Item[] {
  return items.map((item) =>
    "id" in item &&
    "label" in item &&
    typeof item.label === "string" &&
    BUYS.has(String(item.id))
      ? { ...item, label: pricedLabel(item.label, model, text) }
      : item,
  );
}
