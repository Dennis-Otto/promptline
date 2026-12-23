/** What the window says of a damaged project of which something is left (rescue.ts). */
import type { LostPart, Rescued } from "../shared/document/rescue.ts";
import type { MessageKey, Text } from "../shared/i18n.ts";

/** How many of the objects that are gone the question names; it counts the rest. */
const NAMED = 5;

const PARTS: Record<LostPart, MessageKey> = {
  layers: "file.lost.layers",
  relations: "file.lost.relations",
  groups: "file.lost.groups",
  parameters: "file.lost.parameters",
  fonts: "file.lost.fonts",
  bed: "file.lost.bed",
  assembly: "file.lost.assembly",
  artboard: "file.lost.artboard",
  chat: "file.lost.chat",
};

/** How many objects are left, which are gone, and what else is. */
export function restText(rest: Rescued, text: Text): string {
  const count = Object.keys(rest.document.objects).length;
  const gone = rest.objects;
  const names = gone.slice(0, NAMED).join(", ");
  return [
    gone.length === 0
      ? text("file.restAll", { count })
      : text("file.rest", { count, all: count + gone.length }),
    ...(gone.length === 0
      ? []
      : [
          text("file.restGone", {
            names:
              gone.length > NAMED
                ? text("chat.andMore", { names, count: gone.length - NAMED })
                : names,
          }),
        ]),
    ...(rest.parts.length === 0
      ? []
      : [
          text("file.restParts", {
            parts: rest.parts.map((part) => text(PARTS[part])).join(", "),
          }),
        ]),
    text("file.restHow"),
  ].join(" ");
}
