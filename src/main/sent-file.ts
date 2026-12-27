/**
 * A file that went to xTool Studio, or was saved for it, as the project tells whoever
 * keeps an account of them, such as the order that the project belongs to: which file of
 * which project, and the job that it holds, with what the machine does in it.
 */
import type { OwnWork } from "../shared/document/material-library.ts";
import type { ProcessModules } from "../shared/document/materials.ts";
import type { Document } from "../shared/document/model.ts";
import type { PassInks } from "../shared/document/xs.ts";

/** What of a project a file holds: a plate, or a step of it for one device, a print of its passes, or some of its objects. */
export interface SentPart {
  /** The plate, counted from 0. */
  readonly plate: number;
  /** The key of the step, where several devices make the plate. */
  readonly step?: string;
  /** The number of the print, counted from 0, where the O1 prints in passes. */
  readonly print?: number;
  /** Whether only some objects of the plate went. */
  readonly some?: true;
}

export interface SentFile extends SentPart {
  readonly file: string;
  /** What the file is called in xTool Studio, without the number of a new state. */
  readonly name: string;
  /** The digest of the design, as jobs.ts makes it. */
  readonly design: string;
  /** Whether Promptline wrote the file just now, rather than opened one of before. */
  readonly made: boolean;
  /** The file of the project; null for one without. */
  readonly project: string | null;
  /** The job as it went, and what runs it. */
  readonly document: Document;
  readonly modules: ProcessModules;
  readonly own: OwnWork;
  readonly inks?: PassInks;
}
