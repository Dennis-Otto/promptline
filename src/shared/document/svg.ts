/**
 * The document as SVG for xTool Studio, as decision 0031 hands designs over: in mm,
 * the artboard as the page, each visible layer as a group with its name and process
 * and the power, speed and passes of its laser, which xTool Studio takes only from its
 * own project, and each object with its transform and its colours, so that Studio puts each
 * colour on a layer of its own. Text waits for the text tool, which turns it into
 * paths; until then the export leaves it out and says so.
 */

import { gradientGeometry, sortedStops } from "./gradient.ts";
import type {
  Document,
  DrawObject,
  Matrix,
  Picture,
  Process,
  Style,
} from "./model.ts";
import { tabbedPath } from "./tabs.ts";

/** The SVG, and the names of the objects that it had to leave out. */
export interface SvgExport {
  readonly svg: string;
  readonly skipped: readonly string[];
}

const ESCAPED: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ESCAPED[character] as string);
}

/** A number in mm to a tenth of a micrometre, without trailing zeros. */
export function svgNumber(value: number): string {
  const rounded = Math.round(value * 10_000) / 10_000;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function transformOf(matrix: Matrix): string {
  const [a, b, c, d, e, f] = matrix;
  if (a === 1 && b === 0 && c === 0 && d === 1) {
    return e === 0 && f === 0
      ? ""
      : ` transform="translate(${svgNumber(e)} ${svgNumber(f)})"`;
  }
  return ` transform="matrix(${matrix.map(svgNumber).join(" ")})"`;
}

function paintOf(style: Style, gradientId: string | null): string {
  const stroke = style.stroke
    ? ` stroke="${style.stroke}" stroke-width="${svgNumber(style.strokeWidth)}"`
    : ' stroke="none"';
  const fill = gradientId ? `url(#${gradientId})` : (style.fill ?? "none");
  return ` fill="${fill}"${stroke}`;
}

/**
 * The gradient of an object as an element of <defs>, in the object's own
 * coordinates as the canvas draws it; null for an object without one.
 */
export function gradientElement(object: DrawObject, id: string): string | null {
  const gradient = object.style.gradient;
  const geometry = gradient ? gradientGeometry(object, gradient) : null;
  if (!(gradient && geometry)) {
    return null;
  }
  const stops = sortedStops(gradient)
    .map(
      (stop) =>
        `<stop offset="${svgNumber(stop.offset)}" stop-color="${stop.color}"/>`,
    )
    .join("");
  return geometry.kind === "linear"
    ? `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${svgNumber(geometry.start[0])}" y1="${svgNumber(geometry.start[1])}" x2="${svgNumber(geometry.end[0])}" y2="${svgNumber(geometry.end[1])}">${stops}</linearGradient>`
    : `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${svgNumber(geometry.centre[0])}" cy="${svgNumber(geometry.centre[1])}" r="${svgNumber(geometry.radius)}">${stops}</radialGradient>`;
}

/** Where an element of a picture takes it from: its data, or an address that names it. */
export type PictureHref = (picture: Picture) => string;

/** A picture by its data, as a file of SVG holds it. */
const OWN_DATA: PictureHref = (picture) => picture.src;

/**
 * The element of an object, or null for one that SVG of now can't hold; a shape with
 * tabs as its fill without a stroke, and its stroke as the outline with the gaps. A
 * picture comes from where `href` says, its data unless it says otherwise.
 */
export function elementOf(
  object: DrawObject,
  layerProcess: Process,
  gradientId: string | null = null,
  href: PictureHref = OWN_DATA,
): string | null {
  const d = object.tabs ? tabbedPath(object, object.tabs) : null;
  if (!d) {
    return plainElementOf(object, layerProcess, gradientId, href);
  }
  const { tabs: _tabs, ...shape } = object;
  const filled =
    object.style.fill || object.style.gradient
      ? plainElementOf(
          { ...shape, style: { ...object.style, stroke: null } } as DrawObject,
          layerProcess,
          gradientId,
          href,
        )
      : null;
  const cut = plainElementOf(
    {
      ...shape,
      kind: "path",
      d,
      style: { ...object.style, fill: null, gradient: null },
    } as DrawObject,
    layerProcess,
  );
  return filled ? `${filled}${cut}` : cut;
}

function plainElementOf(
  object: DrawObject,
  layerProcess: Process,
  gradientId: string | null = null,
  href: PictureHref = OWN_DATA,
): string | null {
  const own =
    object.process !== null && object.process !== layerProcess
      ? ` data-process="${object.process}"`
      : "";
  const common = ` id="${escapeXml(object.id)}" data-name="${escapeXml(object.name)}"${own}${transformOf(object.transform)}${paintOf(object.style, gradientId)}`;
  switch (object.kind) {
    case "rect": {
      // At most half of the shorter side, as the canvas and the other files draw it: SVG
      // holds each radius to its own side, and would make the corners oval.
      const round = Math.min(
        object.cornerRadius,
        object.width / 2,
        object.height / 2,
      );
      const radius =
        round > 0 ? ` rx="${svgNumber(round)}" ry="${svgNumber(round)}"` : "";
      return `<rect${common} width="${svgNumber(object.width)}" height="${svgNumber(object.height)}"${radius}/>`;
    }
    case "ellipse":
      return `<ellipse${common} rx="${svgNumber(object.radiusX)}" ry="${svgNumber(object.radiusY)}"/>`;
    case "path":
      return `<path${common} d="${escapeXml(object.d)}"/>`;
    case "image":
      return `<image${common} width="${svgNumber(object.width)}" height="${svgNumber(object.height)}" preserveAspectRatio="none" href="${href(object)}"/>`;
    case "text":
      // Text goes out as its outline, as a path, which xTool Studio takes.
      return object.d ? `<path${common} d="${escapeXml(object.d)}"/>` : null;
  }
}

/**
 * The document as an SVG file: hidden layers stay out, as on the canvas. Each picture
 * comes with its data, or from the address that `href` gives it, as the phone loads
 * them one by one (docs/phone.md).
 */
export function documentSvg(
  document: Document,
  href: PictureHref = OWN_DATA,
): SvgExport {
  const { width, height } = document.artboard;
  const skipped: string[] = [];
  const gradients: string[] = [];
  const layers = document.layers
    .filter((layer) => layer.visible)
    .map((layer) => {
      // A run of objects of one group goes into a group of SVG with its name.
      let open: string | null = null;
      const close = () => {
        const closing = open ? ["    </g>"] : [];
        open = null;
        return closing;
      };
      const elements = layer.objects.flatMap((id) => {
        const object = document.objects[id] as DrawObject;
        const gradientId = `gradient-${gradients.length + 1}`;
        const gradient = gradientElement(object, gradientId);
        if (gradient) {
          gradients.push(`    ${gradient}`);
        }
        const element = elementOf(
          object,
          layer.process,
          gradient ? gradientId : null,
          href,
        );
        if (element === null) {
          skipped.push(object.name);
          return [];
        }
        const group = object.group
          ? document.groups?.[object.group]
          : undefined;
        const lines: string[] = [];
        if ((group?.id ?? null) !== open) {
          lines.push(...close());
          if (group) {
            lines.push(
              `    <g id="${escapeXml(group.id)}" data-name="${escapeXml(group.name)}">`,
            );
            open = group.id;
          }
        }
        lines.push(`    ${group ? "  " : ""}${element}`);
        return lines;
      });
      elements.push(...close());
      // The values of the laser of the layer stay with it, such as those of a cell of a
      // material test, for a program that reads them.
      const laser = layer.laser
        ? ` data-power="${svgNumber(layer.laser.power)}" data-speed="${svgNumber(layer.laser.speed)}" data-passes="${layer.laser.passes}"`
        : "";
      return [
        `  <g id="${escapeXml(layer.id)}" data-name="${escapeXml(layer.name)}" data-process="${layer.process}"${laser}>`,
        ...elements,
        "  </g>",
      ].join("\n");
    });
  const svg = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${svgNumber(width)}mm" height="${svgNumber(height)}mm" viewBox="0 0 ${svgNumber(width)} ${svgNumber(height)}">`,
    ...(gradients.length > 0 ? ["  <defs>", ...gradients, "  </defs>"] : []),
    ...layers,
    "</svg>",
    "",
  ].join("\n");
  return { svg, skipped };
}
