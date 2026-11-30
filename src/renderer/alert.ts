/**
 * The alert as a sheet of the page: an icon, the question or what went wrong, why,
 * and the buttons, the default one in the accent and on the right, Cancel beside it,
 * and any other on the left, as the alerts of macOS place them.
 */
import { CircleX, TriangleExclamationPoint } from "lucide";
import type { AlertRequest } from "../shared/alert.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";

export function alertHtml(request: AlertRequest): string {
  const icon = request.kind === "error" ? CircleX : TriangleExclamationPoint;
  const button = (index: number) => {
    const classes = [
      index === request.defaultId ? "default" : "",
      index !== request.defaultId && index !== request.cancelId ? "other" : "",
    ]
      .filter(Boolean)
      .join(" ");
    return `<button type="button" data-answer="${index}"${classes ? ` class="${classes}"` : ""}>${escapeHtml(request.buttons[index] ?? "")}</button>`;
  };
  const indexes = request.buttons.map((_, index) => index);
  const others = indexes.filter(
    (index) => index !== request.defaultId && index !== request.cancelId,
  );
  const order = [
    ...others,
    ...(request.cancelId !== request.defaultId ? [request.cancelId] : []),
    request.defaultId,
  ];
  return (
    '<div class="alert-body">' +
    `<span class="alert-icon alert-${request.kind}">${iconSvg(icon)}</span>` +
    "<div>" +
    `<h2 id="alert-title">${escapeHtml(request.message)}</h2>` +
    `<p id="alert-detail">${escapeHtml(request.detail)}</p>` +
    "</div></div>" +
    `<div class="alert-buttons">${order.map(button).join("")}</div>`
  );
}
