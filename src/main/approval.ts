/**
 * The sheet to approve for the window: what its page says, which the window shows as it
 * will be printed, and its file, a PDF or a picture of the page, saved where the user
 * chooses. The tool make_approval_sheet makes the same page for the chat.
 */
import { z } from "zod";
import { approvalFileName } from "../shared/approval-page.ts";
import { DocumentError } from "../shared/document/model.ts";
import { type Locale, type Text, textOf } from "../shared/i18n.ts";
import type { ElectronApi } from "./app/host.ts";
import {
  APPROVAL_INPUT,
  type ApprovalArgs,
  approvalBytes,
  approvalOf,
  ENDINGS,
  type MadeApproval,
} from "./mcp/approval-tools.ts";
import { windowReason } from "./mcp/product-pictures.ts";
import type { Workspace } from "./mcp/workspace.ts";
import {
  PAPER_FORMATS,
  type PaperFormat,
  type PaperSaved,
  savePaper,
} from "./paper-print.ts";

/** What the window asks of a sheet, as its page sends it; null for what no field of it can hold. */
export function approvalAsked(raw: unknown): ApprovalArgs | null {
  const parsed = z.object(APPROVAL_INPUT).safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** The sheet to approve for the window to show, or why there is none, in the words of the window. */
export async function windowApproval(
  workspace: Workspace,
  raw: unknown,
  locale: Locale,
): Promise<MadeApproval | { readonly error: string }> {
  const asked = approvalAsked(raw);
  if (!asked) {
    return { error: textOf(locale)("approval.failed") };
  }
  try {
    return await approvalOf(workspace, asked);
  } catch (error) {
    return { error: windowReason(workspace, asked, error, locale) };
  }
}

/** The sheet to approve as a file that the user saves where they choose; null where they cancelled. */
export async function saveApproval(
  electron: Pick<ElectronApi, "dialog">,
  workspace: Workspace,
  raw: unknown,
  format: unknown,
  text: Text,
): Promise<PaperSaved | null> {
  const asked = approvalAsked(raw);
  if (!asked || !PAPER_FORMATS.includes(format as PaperFormat)) {
    return { problem: text("approval.failed") };
  }
  const kind = format as PaperFormat;
  const locale = asked.language ?? "en";
  try {
    // Its pictures are those that the window shows already.
    const made = await approvalOf(workspace, asked);
    return await savePaper(
      electron,
      approvalFileName(made.approval.title, ENDINGS[kind], locale),
      () => approvalBytes(workspace, made, kind, locale),
      text,
    );
  } catch (error) {
    if (!(error instanceof DocumentError)) {
      throw error;
    }
    return { problem: error.message };
  }
}
