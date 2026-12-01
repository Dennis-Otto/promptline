/**
 * The measuring tool: a drag from one point to another tells their distance and the
 * angle of the line between them, as the status bar shows it, and changes nothing of
 * the document. The angle counts counter-clockwise from the right, as a protractor
 * does, although y counts downward on the artboard. A plain function, so that the
 * tests run it without a page.
 */
import { formatNumber, type Locale } from "../../shared/i18n.ts";

type Point = readonly [number, number];

/** The distance of two points in mm, and the angle of the line from the first, in degrees. */
export function measurement(
  from: Point,
  to: Point,
): { distance: number; angle: number } {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const angle = (Math.atan2(-dy, dx) * 180) / Math.PI;
  return { distance: Math.hypot(dx, dy), angle: angle === -180 ? 180 : angle };
}

/** A measurement as the status bar shows it: the distance to a hundredth, the angle to a tenth. */
export function measurementText(
  from: Point,
  to: Point,
  locale: Locale = "en",
): string {
  const { distance, angle } = measurement(from, to);
  const mm = String(Math.round(distance * 100) / 100 + 0);
  const degrees = String(Math.round(angle * 10) / 10 + 0);
  return `${formatNumber(locale, mm)} mm · ${formatNumber(locale, degrees)}°`;
}
