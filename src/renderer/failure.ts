/**
 * A failure of the page as it starts, such as a system whose WebGL CanvasKit can't
 * use: the window says what went wrong instead of staying empty, and the page is
 * marked with the reason, which the end-to-end test reports.
 */

/** The reason of a failure as text, whatever was thrown. */
export function failureMessage(reason: unknown): string {
  if (reason instanceof Error) {
    return reason.message;
  }
  return typeof reason === "string" && reason ? reason : String(reason);
}

/** Shows the failure in the window, once, and marks the body with its reason. */
export function showFailure(
  root: Pick<globalThis.Document, "body" | "createElement">,
  reason: unknown,
): void {
  const message = failureMessage(reason);
  if (root.body.dataset.failure !== undefined) {
    return;
  }
  root.body.dataset.failure = message;
  const notice = root.createElement("p");
  notice.className = "failure";
  notice.setAttribute("role", "alert");
  notice.textContent = `Promptline couldn't start its canvas: ${message}`;
  root.body.append(notice);
}
