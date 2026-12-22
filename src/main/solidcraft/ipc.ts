/**
 * The build in SolidCraft as the window asks for it, from the menu File: the design of
 * the tab that shows, built part by part in SolidCraft's window, beside the project,
 * which is saved first where it has no file. It answers what was built, how many parts
 * anew and how many kept as the last build made them, or why nothing was, in words for
 * the page to show.
 */
import type { IpcMain } from "electron";
import type { Document } from "../../shared/document/model.ts";
import type { Text } from "../../shared/i18n.ts";
import { problemText } from "../../shared/solid/check.ts";
import { buildSummary, type SolidcraftHost } from "./build.ts";
import { SolidcraftError, type SolidcraftProblem } from "./link.ts";

/** What a build answers the page. */
export type SolidcraftBuilt =
  | {
      readonly ok: true;
      readonly parts: number;
      /** How many parts SolidCraft built anew, and how many it kept as the last build made them. */
      readonly rebuilt: number;
      readonly kept: number;
      /** Whether the build changed the last build in its tab, rather than building all anew. */
      readonly incremental: boolean;
      /** What the build did, in the language of the window, such as "Rebuilt 1 part, kept 3 as built." */
      readonly summary: string;
      readonly assembled: boolean;
      readonly file: string;
      readonly refused: readonly string[];
      /** Where the model differs from the plates, in the language of the window. */
      readonly problems: readonly string[];
    }
  | {
      readonly ok: false;
      /** Why: SolidCraft isn't installed, didn't start, refused or was closed, or the design has nothing to build. */
      readonly problem: SolidcraftProblem | "design";
      readonly detail: string;
    };

/** The project of the tab that shows, as a build takes it. */
export interface ShownProject {
  readonly document: Document;
  readonly name: string;
  readonly file: string | null;
}

/** Answers the page's build in SolidCraft. */
export function solidcraftHandlers(
  ipcMain: Pick<IpcMain, "handle">,
  host: SolidcraftHost,
  shown: () => Promise<ShownProject | null>,
  library: () => readonly { readonly id: string; readonly thickness: number }[],
  text: () => Text,
): void {
  ipcMain.handle("solidcraft-build", async (): Promise<SolidcraftBuilt> => {
    const project = await shown();
    if (!project) {
      // The project has no file, and the user didn't save it where the model would go.
      return {
        ok: false,
        problem: "design",
        detail: text()("solidcraft.saveFirst"),
      };
    }
    try {
      const built = await host.build(project.document, {
        name: project.name,
        file: project.file,
        library: library(),
      });
      return {
        ok: true,
        parts: built.parts,
        rebuilt: built.rebuilt,
        kept: built.kept,
        incremental: built.incremental,
        summary: buildSummary(built, text()),
        assembled: built.assembled,
        file: built.file,
        refused: built.refused.map((each) => each.part),
        problems: built.problems.map((problem) => problemText(problem, text())),
      };
    } catch (error) {
      const problem =
        error instanceof SolidcraftError ? error.problem : "design";
      return {
        ok: false,
        problem,
        // That the user closed SolidCraft meanwhile, in the language of the window.
        detail:
          problem === "closed"
            ? text()("solidcraft.closed")
            : (error as Error).message,
      };
    }
  });
}
