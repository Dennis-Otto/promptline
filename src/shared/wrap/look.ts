/**
 * What the window hears of a picture that goes all the way round a cup while it is made,
 * and what it, the chat and the phone say of how its ends join, honestly.
 */
import type { Cup } from "../document/model.ts";
import type { Text } from "../i18n.ts";
import type { WrapEdge, WrapReport, WrapStage } from "./plan.ts";

/** A picture that was made, as the sheet of the window shows it. */
export interface WrapMade {
  /** Its file in the chat, by which the sheet places it. */
  readonly file: string;
  /** The picture as a data URL of a PNG. */
  readonly url: string;
  readonly join: WrapReport;
  readonly cup: Cup;
  /** How high it is along the cup, in mm. */
  readonly length: number;
  readonly edge: WrapEdge;
}

/** What a job of such a picture is at, what it made, or why it made nothing. */
export type WrapLook = { readonly job: string } & (
  | { readonly stage: WrapStage }
  | { readonly made: WrapMade }
  | { readonly why: string }
);

/** The share of the height from which nobody misses what a wide way round took away. */
const NEARLY_ALL = 0.95;

/** How the ends of a picture join, in the words of the user: whether somebody sees it, who joined them, and what of its height is left. */
export function joinText(
  { visible, by, shown }: WrapReport,
  handle: number,
  text: Text,
): string {
  return [
    handle > 0
      ? text("wrap.said.handle")
      : visible
        ? text("wrap.said.visible")
        : text(`wrap.said.${by}`),
    ...(shown < NEARLY_ALL
      ? [text("wrap.said.shown", { share: Math.round(shown * 100) })]
      : []),
  ].join(" ");
}
