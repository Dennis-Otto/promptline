/**
 * How far a build in SolidCraft has come, as a row of the chat in each window: a ring
 * that turns with the time that it runs, how many parts SolidCraft built of how many and
 * which last, and what it does after them; the row goes once the build is done. A build
 * of 150 parts takes minutes, which the chat showed only as a call that waited.
 */
import type { BuildStage, SolidcraftHost } from "./build.ts";

/** The row of a build in the chat, as each window shows it; each event takes the place of the one before by its id. */
export interface SolidcraftJobEvent {
  readonly type: "solidcraft-job";
  readonly id: string;
  /** Whether it builds for a build, or for a view, which builds only where the design changed. */
  readonly kind: "build" | "view";
  readonly state: "running" | "done";
  /** When the build started, in milliseconds since 1970. */
  readonly started: number;
  /** How many parts SolidCraft built so far, of how many, and the last of them; 0 of 0 and null before the first. */
  readonly done: number;
  readonly total: number;
  readonly part: string | null;
  /** What the build does after its parts; null while it builds them. */
  readonly stage: BuildStage | null;
}

/**
 * SolidCraft as the app uses it, whose builds and views tell the chat how far their
 * build has come, the menu's build as the chat's.
 */
export function chatProgress(
  host: SolidcraftHost,
  tell: (event: SolidcraftJobEvent) => void,
): SolidcraftHost {
  let count = 0;
  const shown = async <T, P extends Parameters<SolidcraftHost["build"]>[1]>(
    kind: SolidcraftJobEvent["kind"],
    project: P,
    work: (project: P) => Promise<T>,
  ): Promise<T> => {
    count += 1;
    const id = `solidcraft-${count}`;
    let row: SolidcraftJobEvent = {
      type: "solidcraft-job",
      id,
      kind,
      state: "running",
      started: Date.now(),
      done: 0,
      total: 0,
      part: null,
      stage: null,
    };
    tell(row);
    try {
      return await work({
        ...project,
        progress: (done, total, part) => {
          row = { ...row, done, total, part };
          tell(row);
          project.progress?.(done, total, part);
        },
        stage: (stage) => {
          row = { ...row, stage };
          tell(row);
          project.stage?.(stage);
        },
      });
    } finally {
      tell({ ...row, state: "done" });
    }
  };
  return {
    ...host,
    build: (document, project) =>
      shown("build", project, (tracked) => host.build(document, tracked)),
    view: (document, project, ask) =>
      shown("view", project, (tracked) => host.view(document, tracked, ask)),
  };
}
