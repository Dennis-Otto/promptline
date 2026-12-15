/**
 * The one-page guide to an iron-on template, in the steps that a child follows, each
 * with a picture drawn here as a PNG, so that the chat, the tests and every client
 * draw the same: the crease folded into the garment, the template laid against its
 * collar, edge or brim, the pieces dropped into their windows and the ironing; a
 * template of baking paper stays on as it is ironed, one of card, plywood or acrylic is
 * lifted off after each piece is tacked.
 * docs/decisions/0507-an-iron-on-template-holds-each-piece-by-its-own-outline.md
 */
import { type Locale, textOf } from "../i18n.ts";
import { encodePng } from "../png.ts";
import { dataUrlOf } from "./image.ts";
import {
  COLOR_NAMES,
  type ColorName,
  centroid,
  type IronTemplate,
  type IronTemplateNames,
  placesOnShirt,
  staysOn,
  type TemplatePlan,
  type TemplateSheet,
} from "./iron-template.ts";
import type { Point } from "./path-data.ts";

/** The size of a picture of a step, in pixels. */
export const GUIDE_PICTURE = { width: 480, height: 360 } as const;

type Color = readonly [number, number, number];

const INK: Color = [40, 40, 46];
const GARMENT: Color = [233, 236, 239];
const CREASE: Color = [134, 142, 150];
const TEMPLATE: Color = [25, 113, 194];
const PAPER: Color = [255, 244, 214];
const IRON: Color = [73, 80, 87];

/** A canvas of pixels, white, to fill shapes and draw lines on. */
class Raster {
  readonly rgba: Uint8Array;
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.rgba = new Uint8Array(width * height * 4).fill(255);
  }

  dot(x: number, y: number, color: Color, size: number): void {
    const half = Math.floor(size / 2);
    for (let dy = -half; dy <= half; dy += 1) {
      for (let dx = -half; dx <= half; dx += 1) {
        this.pixel(Math.round(x) + dx, Math.round(y) + dy, color, 1);
      }
    }
  }

  pixel(x: number, y: number, color: Color, share: number): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) {
      return;
    }
    const at = (y * this.width + x) * 4;
    for (let channel = 0; channel < 3; channel += 1) {
      const was = this.rgba[at + channel] as number;
      this.rgba[at + channel] = Math.round(
        was + ((color[channel] as number) - was) * share,
      );
    }
  }

  line(from: Point, to: Point, color: Color, size: number, dash = 0): void {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const steps = Math.max(1, Math.ceil(length));
    for (let step = 0; step <= steps; step += 1) {
      if (dash > 0 && Math.floor(step / dash) % 2 === 1) {
        continue;
      }
      const t = step / steps;
      this.dot(
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        color,
        size,
      );
    }
  }

  outline(points: readonly Point[], color: Color, size: number): void {
    points.forEach((point, at) => {
      this.line(point, points[(at + 1) % points.length] as Point, color, size);
    });
  }

  /** Fills closed outlines by the rule of even and odd crossings, a share of the colour over what is there. */
  fill(outlines: readonly (readonly Point[])[], color: Color, share = 1): void {
    for (let y = 0; y < this.height; y += 1) {
      const middle = y + 0.5;
      const crossings: number[] = [];
      for (const outline of outlines) {
        for (let at = 0; at < outline.length; at += 1) {
          const [ax, ay] = outline[at] as Point;
          const [bx, by] = outline[(at + 1) % outline.length] as Point;
          if (ay > middle !== by > middle) {
            crossings.push(ax + ((bx - ax) * (middle - ay)) / (by - ay));
          }
        }
      }
      crossings.sort((a, b) => a - b);
      for (let pair = 0; pair + 1 < crossings.length; pair += 2) {
        const from = Math.max(0, Math.ceil((crossings[pair] as number) - 0.5));
        const to = Math.min(
          this.width - 1,
          Math.floor((crossings[pair + 1] as number) - 0.5),
        );
        for (let x = from; x <= to; x += 1) {
          this.pixel(x, y, color, share);
        }
      }
    }
  }

  png(): Uint8Array {
    return encodePng({
      width: this.width,
      height: this.height,
      rgba: this.rgba,
    });
  }
}

/** The outline of the garment flat, on the garment's mm, the collar's middle at 0, 0. */
function garmentOutline(plan: TemplatePlan, template: IronTemplate): Point[] {
  const { edge, width } = plan.garment;
  const half = width / 2;
  if (placesOnShirt(template.garment) && edge.kind === "neck") {
    const n = edge.width / 2;
    const neck: Point[] = Array.from({ length: 17 }, (_, at): Point => {
      const x = -n + (2 * n * at) / 16;
      const share = x / n;
      return [x, edge.depth * Math.sqrt(Math.max(0, 1 - share * share))];
    });
    const length = 1.35 * width;
    return [
      ...neck,
      [half + 0.05 * width, 0.08 * width],
      [half + 0.3 * width, 0.35 * width],
      [half + 0.02 * width, 0.47 * width],
      [half, 0.42 * width],
      [half, length],
      [-half, length],
      [-half, 0.42 * width],
      [-half - 0.02 * width, 0.47 * width],
      [-half - 0.3 * width, 0.35 * width],
      [-half - 0.05 * width, 0.08 * width],
    ];
  }
  if (edge.kind === "brim") {
    const crown: Point[] = Array.from({ length: 17 }, (_, at): Point => {
      const angle = Math.PI + (Math.PI * at) / 16;
      return [half * Math.cos(angle), 0.55 * width * Math.sin(angle)];
    });
    const brim: Point[] = Array.from({ length: 17 }, (_, at): Point => {
      const angle = (Math.PI * at) / 16;
      return [half * 1.1 * Math.cos(angle), 0.25 * width * Math.sin(angle)];
    });
    return [...crown, ...brim];
  }
  const height = plan.garment.height;
  return [
    [-half, 0],
    [half, 0],
    [half, height],
    [-half, height],
  ];
}

/** The strap handles of a bag, as lines above its top edge. */
function handles(plan: TemplatePlan): Point[][] {
  const half = plan.garment.width / 2;
  return [-1, 1].map((side) =>
    Array.from({ length: 13 }, (_, at): Point => {
      const angle = (Math.PI * at) / 12;
      return [
        side * half * 0.45 + half * 0.18 * Math.cos(angle),
        -half * 0.35 * Math.sin(angle),
      ];
    }),
  );
}

/** What a picture shows of a template: the template, its pieces, a cover and the iron. */
interface Scene {
  readonly sheet?: TemplateSheet | undefined;
  readonly pieces?: readonly TemplateSheet[] | undefined;
  readonly fold?: boolean;
  readonly cover?: boolean;
  readonly iron?: boolean;
}

/** The colour of a sheet's pieces, as #rrggbb, for print the green of a picture. */
function colorOf(sheet: TemplateSheet): Color {
  // A layer's colour is #rrggbb, as a drawing keeps its colours.
  const hex = sheet.name === "print" ? "#2f9e44" : sheet.layer.color;
  return [1, 3, 5].map((at) =>
    Number.parseInt(hex.slice(at, at + 2), 16),
  ) as unknown as Color;
}

/** A picture of a step as a PNG: the garment, its crease, and what the scene shows. */
export function stepPicture(
  plan: TemplatePlan,
  template: IronTemplate,
  scene: Scene,
): Uint8Array {
  const { width, height } = GUIDE_PICTURE;
  const raster = new Raster(width, height);
  const garment = garmentOutline(plan, template);
  const bag = template.garment === "tote" ? handles(plan) : [];
  // The whole garment as it is folded; else the template with the garment around it,
  // near enough to see each piece.
  const box = plan.box;
  const all = [...garment, ...bag.flat()];
  const xs = all.map(([x]) => x);
  const ys = all.map(([, y]) => y);
  const around = Math.max(box.width, box.height) * 0.45;
  const span = scene.fold
    ? {
        x: Math.min(...xs, box.x),
        y: Math.min(...ys, box.y),
        width: Math.max(...xs, box.x + box.width) - Math.min(...xs, box.x),
        height: Math.max(...ys, box.y + box.height) - Math.min(...ys, box.y),
      }
    : {
        x: box.x - around,
        y: box.y - around,
        width: box.width + 2 * around,
        height: box.height + 2 * around,
      };
  const scale = Math.min(
    (width - 40) / span.width,
    (height - 40) / span.height,
  );
  const at = ([x, y]: Point): Point => [
    20 + (x - span.x) * scale + (width - 40 - span.width * scale) / 2,
    20 + (y - span.y) * scale + (height - 40 - span.height * scale) / 2,
  ];
  const map = (points: readonly Point[]) => points.map(at);
  raster.fill([map(garment)], GARMENT);
  raster.outline(map(garment), INK, 2);
  for (const handle of bag) {
    const points = map(handle);
    points.slice(1).forEach((point, step) => {
      raster.line(points[step] as Point, point, INK, 3);
    });
  }
  // The crease down the middle.
  const top = at([0, span.y]);
  const bottom = at([0, span.y + span.height]);
  raster.line(top, bottom, CREASE, scene.fold ? 3 : 1, 6);
  if (scene.fold) {
    // An arrow folding one half onto the other.
    const y = at([0, box.y + box.height / 2])[1];
    const left = at([-plan.garment.width * 0.35, 0])[0];
    const right = at([plan.garment.width * 0.35, 0])[0];
    const arc: Point[] = Array.from({ length: 21 }, (_, step): Point => {
      const t = step / 20;
      return [left + (right - left) * t, y - Math.sin(Math.PI * t) * 40];
    });
    arc.slice(1).forEach((point, step) => {
      raster.line(arc[step] as Point, point, TEMPLATE, 3);
    });
    raster.line([right, y], [right - 14, y - 12], TEMPLATE, 3);
    raster.line([right, y], [right - 4, y - 16], TEMPLATE, 3);
  }
  if (scene.sheet) {
    const sheet = scene.sheet;
    raster.fill(
      [map(sheet.outline), ...sheet.windows.map((each) => map(each.window))],
      PAPER,
    );
    raster.outline(map(sheet.outline), TEMPLATE, 2);
    for (const window of sheet.windows) {
      raster.outline(map(window.window), TEMPLATE, 1);
    }
  }
  for (const sheet of scene.pieces ?? []) {
    raster.fill(
      sheet.windows.map((each) => map(each.outline)),
      colorOf(sheet),
    );
    for (const window of sheet.windows) {
      raster.outline(map(window.outline), INK, 1);
    }
  }
  if (scene.cover) {
    raster.fill([map(rectangle(box, 6))], [248, 249, 250], 0.7);
    raster.outline(map(rectangle(box, 6)), CREASE, 1);
  }
  if (scene.iron) {
    const [cx, cy] = at(centroid(rectangle(box, 0)));
    const iron: Point[] = [
      [cx - 70, cy + 20],
      [cx + 40, cy + 20],
      [cx + 70, cy - 5],
      [cx + 50, cy - 25],
      [cx - 50, cy - 25],
    ];
    raster.fill([iron], IRON);
    raster.line([cx - 30, cy - 25], [cx - 20, cy - 50], IRON, 6);
    raster.line([cx - 20, cy - 50], [cx + 30, cy - 50], IRON, 6);
    raster.line([cx + 30, cy - 50], [cx + 35, cy - 25], IRON, 6);
  }
  return raster.png();
}

/** A box as a closed outline, grown by a margin. */
function rectangle(
  box: { x: number; y: number; width: number; height: number },
  margin: number,
): Point[] {
  return [
    [box.x - margin, box.y - margin],
    [box.x + box.width + margin, box.y - margin],
    [box.x + box.width + margin, box.y + box.height + margin],
    [box.x - margin, box.y + box.height + margin],
  ];
}

/** The names that the templates give what they add, in a language. */
export function ironTemplateNamesOf(language: Locale): IronTemplateNames {
  const text = textOf(language);
  return {
    layer: text("ironTemplate.layer"),
    template: text("ironTemplate.name"),
    window: text("ironTemplate.window"),
    number: text("ironTemplate.number"),
    title: text("ironTemplate.titleName"),
    colors: Object.fromEntries(
      [...Object.keys(COLOR_NAMES), "print"].map((name) => [
        name,
        text(`ironTemplate.color.${name as ColorName | "print"}`),
      ]),
    ) as Record<ColorName | "print", string>,
  };
}

/** A step of the guide: its words and its picture. */
export interface IronGuideStep {
  readonly text: string;
  readonly picture: Uint8Array;
}

/**
 * The steps of the guide to the templates of a plan, in a language: the crease, then
 * for each template laying it on, dropping its pieces in and ironing them; a template
 * that is lifted off has its pieces tacked first.
 */
export function ironGuideSteps(
  plan: TemplatePlan,
  template: IronTemplate,
  colors: Readonly<Record<string, string>>,
  language: Locale,
): IronGuideStep[] {
  const text = textOf(language);
  const picture = (scene: Scene) => stepPicture(plan, template, scene);
  const edge = plan.garment.edge.kind;
  const steps: IronGuideStep[] = [
    {
      text: text(
        template.garment === "cap" ? "ironGuide.creaseCap" : "ironGuide.crease",
      ),
      picture: picture({ fold: true }),
    },
  ];
  const stays = staysOn(template.material);
  plan.sheets.forEach((sheet, at) => {
    const color = colors[sheet.name] as string;
    const values = { number: sheet.order, color };
    const earlier = plan.sheets.slice(0, at);
    steps.push({
      text: `${at > 0 ? `${text(stays ? "ironGuide.nextStays" : "ironGuide.nextLifted")} ` : ""}${text(`ironGuide.lay.${edge}`, values)}`,
      picture: picture({ sheet, pieces: earlier }),
    });
    steps.push({
      text: text(`ironGuide.drop.${sheet.layer.material}`, values),
      picture: picture({ sheet, pieces: [...earlier, sheet] }),
    });
    if (stays) {
      steps.push({
        text: text("ironGuide.pressStays"),
        picture: picture({
          sheet,
          pieces: [...earlier, sheet],
          cover: true,
          iron: true,
        }),
      });
    } else {
      steps.push({
        text: text("ironGuide.tack"),
        picture: picture({
          sheet,
          pieces: [...earlier, sheet],
          cover: true,
          iron: true,
        }),
      });
      steps.push({
        text: text("ironGuide.lift"),
        picture: picture({ pieces: [...earlier, sheet] }),
      });
    }
  });
  if (!stays) {
    steps.push({
      text: text("ironGuide.pressAll"),
      picture: picture({ pieces: plan.sheets, cover: true, iron: true }),
    });
  }
  steps.push({
    text: text(
      plan.sheets.some((sheet) => sheet.layer.material === "vinyl")
        ? "ironGuide.doneVinyl"
        : "ironGuide.donePaper",
    ),
    picture: picture({ pieces: plan.sheets }),
  });
  return steps;
}

const escaped = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** The page of the guide as HTML, for a PDF of one page of A4 where its steps fit. */
export function ironGuideHtml(
  title: string,
  steps: readonly IronGuideStep[],
  language: Locale,
): string {
  const text = textOf(language);
  const panels = steps
    .map(
      (step, at) =>
        `<div class="step"><div class="number">${at + 1}</div><img src="${dataUrlOf(step.picture, "image/png")}" alt=""><p>${escaped(step.text)}</p></div>`,
    )
    .join("");
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><title>${escaped(title)}</title><style>@page{size:A4;margin:10mm}body{font-family:Inter,system-ui,sans-serif;color:#212529;margin:0}h1{font-size:18pt;margin:0 0 2mm}.kind{font-size:9pt;color:#868e96;text-transform:uppercase;letter-spacing:.08em}.steps{display:grid;grid-template-columns:repeat(${steps.length > 6 ? 3 : 2},1fr);gap:4mm;margin-top:4mm}.step{position:relative;border:1px solid #dee2e6;border-radius:3mm;padding:2mm;break-inside:avoid}.step img{width:100%;display:block}.step p{font-size:${steps.length > 6 ? 8 : 9.5}pt;line-height:1.3;margin:1.5mm 0 0}.number{position:absolute;top:2mm;left:2mm;width:7mm;height:7mm;border-radius:50%;background:#1971c2;color:#fff;font-weight:700;display:flex;align-items:center;justify-content:center;font-size:10pt}</style></head><body><div class="kind">${escaped(text("ironGuide.kind"))}</div><h1>${escaped(title)}</h1><div class="steps">${panels}</div></body></html>`;
}
