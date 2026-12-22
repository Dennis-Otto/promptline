/**
 * Assemble in 3D of the window: the parts of the drawing put together by their joints in
 * the thread of the work, as assemble_parts of the chat puts them, and one step of the
 * user. On the page it held the window up, for seconds with a kit of hundreds of parts.
 */
import { withoutPixels } from "../shared/document/dxf.ts";
import type { History } from "../shared/document/history.ts";
import type { Document } from "../shared/document/model.ts";
import { groupThickness, withAssembled } from "../shared/solid/assemble.ts";
import { SHOWN_THICKNESS } from "../shared/solid/model.ts";
import { buildThickness } from "./solidcraft/build.ts";
import type { Work } from "./work/jobs.ts";

/**
 * What came of it: the parts put together, no parts that a joint puts together, or a
 * drawing that changed meanwhile, which stays as it is.
 */
export type AssembleOutcome = "assembled" | "none" | "changed";

/** Assembles the parts of the drawing of a history as one step of the user. */
export async function assembleHere(
  history: History,
  library: Parameters<typeof buildThickness>[1],
  work: Work,
  changed: (document: Document) => void,
): Promise<AssembleOutcome> {
  const { document } = history;
  // The thickness of the assembly or the material; else that of its box or kit, which
  // the assembly then keeps, or the one that the 3D view shows.
  const said = buildThickness(document, library);
  const thickness = said ?? groupThickness(document) ?? SHOWN_THICKNESS;
  const done = await work.run("assemble", {
    document: withoutPixels(document),
    thickness,
    on: {},
  });
  if (history.document !== document) {
    return "changed";
  }
  if (done.groups.length === 0) {
    return "none";
  }
  changed(
    history.commit({
      label: "Assemble the parts in 3D",
      author: { kind: "user" },
      operations: [
        {
          type: "set-assembly",
          assembly: withAssembled(
            document.assembly,
            done,
            said === null ? thickness : undefined,
          ),
        },
      ],
    }),
  );
  return "assembled";
}
