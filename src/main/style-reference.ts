/**
 * The style reference of a project: the first picture that the user chooses of the
 * pictures of the chat, kept small in the project file, which later requests for
 * pictures send along as a reference of their style, so that all sides of a box look
 * alike. The user sees it under the chat, turns it off or removes it there, and the
 * agent sets another with set_style_reference.
 */

import {
  type Document,
  MAX_STYLE_URL,
  type StyleReference,
} from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";

/** The longer side of a style reference in pixels, enough for the style of a picture. */
export const STYLE_PIXELS = 512;

/**
 * A picture as a style reference: made small, as a data URL of JPEG, with what it was
 * asked for; null where it can't be made small or stays too large.
 */
export function styleReferenceOf(
  bytes: Uint8Array,
  shrink: (bytes: Uint8Array) => Uint8Array | null,
  prompt?: string,
): StyleReference | null {
  const small = shrink(bytes);
  if (!small) {
    return null;
  }
  const src = `data:image/jpeg;base64,${Buffer.from(small).toString("base64")}`;
  return src.length > MAX_STYLE_URL
    ? null
    : { src, ...(prompt ? { prompt: prompt.slice(0, 4000) } : {}) };
}

/**
 * The step that makes a picture chosen in the chat the style reference of a project
 * that has none yet; null where it has one, as the first choice alone sets it.
 */
export function firstStyleStep(
  document: Document,
  reference: StyleReference | null,
): { readonly label: string; readonly operations: Operation[] } | null {
  return document.styleReference || !reference
    ? null
    : {
        label: "Keep the style of the project",
        operations: [{ type: "set-style-reference", reference }],
      };
}

/** What the agent hears of the style reference of a project: whether there is one, whether on, and its prompt. */
export function styleReferenceState(document: Document): {
  readonly styleReference: null | {
    readonly on: boolean;
    readonly prompt?: string;
  };
} {
  const reference = document.styleReference;
  return {
    styleReference: reference
      ? {
          on: reference.off !== true,
          ...(reference.prompt ? { prompt: reference.prompt } : {}),
        }
      : null,
  };
}
