/**
 * The tool of the C1 as the chat gives it to a layer: its input, and the change of the
 * layer that it makes, refused where the tool doesn't take the layer's process or what
 * the layer holds, as a rule of the C1 becomes a refusal of the tool.
 */
import { z } from "zod";
import { c1ToolRefusal } from "../../shared/document/c1-check.ts";
import {
  C1_TOOLS,
  type C1Settings,
  c1FitProblem,
  c1Problem,
  c1ToolOf,
  c1ToolsFor,
  FOILS,
  type IronOnMaterial,
  ironOnRefusal,
  PATTERNS,
  PENS,
  PRINT_EFFECTS,
  TIPS,
} from "../../shared/document/c1-tools.ts";
import {
  type Document,
  DocumentError,
  type Layer,
  type Process,
} from "../../shared/document/model.ts";
import type { LayerPatch } from "../../shared/document/operations.ts";

/** What the user needs to know of heat transfer vinyl, which the chat passes on. */
export const IRON_ON_NOTE =
  "Heat transfer vinyl goes to xTool Studio mirrored, as it is cut from its back: lay it on the mat with its glue side up (its shiny carrier down, where it has one), weed it, then lay the pieces glue side down on the fabric and press them at the temperature and for the time that its maker gives, under baking paper. Leave the Mirror of xTool Studio off, which it may turn on by itself for heat transfer material, or the design comes out turned back.";

/** What the user needs to know of transfer paper, which the chat passes on. */
export const PAPER_NOTES: Readonly<
  Record<"light-paper" | "dark-paper", string>
> = {
  "light-paper":
    "Transfer paper for light fabric goes to xTool Studio mirrored, printed with its Light Fabric Heat Transfer ink and cut, as it is laid printed side down: press it onto the fabric under baking paper, then peel its paper off. Leave the Mirror of xTool Studio off.",
  "dark-paper":
    "Transfer paper for dark fabric goes to xTool Studio as drawn, printed and cut: peel each piece off its backing and lay it printed side up on the fabric, then press it under baking paper.",
};

/** The note on a material ironed onto fabric, which the chat passes on. */
export function ironOnNote(material: IronOnMaterial): string {
  return material === "vinyl" ? IRON_ON_NOTE : PAPER_NOTES[material];
}

/** The tool of the C1 and its values, each as xTool Studio's unless given. */
export const c1Input = z.object({
  tool: z
    .enum(C1_TOOLS)
    .optional()
    .describe(
      "The tool; the layer's, else the first of its process, unless given",
    ),
  pressure: z
    .number()
    .optional()
    .describe(
      "The pressure in g of a blade (50 to 2000, the rotary blade to 4600), of the embossing tip or the hot foil pen (50 to 1000) or of the pen (50 to 200)",
    ),
  speed: z.number().optional().describe("The speed in mm/s, 1 to 509"),
  passes: z
    .number()
    .int()
    .optional()
    .describe("How often it runs, 1 to 20, the cutting blade to 50"),
  foil: z
    .enum(FOILS)
    .optional()
    .describe(
      "The foil of the embossing tip or of the hot foil pen; none embosses without foil",
    ),
  tip: z
    .enum(TIPS)
    .optional()
    .describe(
      "The tip of the embossing tool or of the hot foil pen, which fills only with its bold tip",
    ),
  temperature: z
    .number()
    .int()
    .optional()
    .describe(
      "The temperature of the hot foil pen, 50 to 100 °C in steps of 10",
    ),
  pen: z.enum(PENS).optional().describe("The colour of the pen"),
  width: z
    .number()
    .optional()
    .describe("The width in mm of the line of the pen, 0.4 to 10"),
  spacing: z
    .number()
    .optional()
    .describe("The distance in mm of the lines of a fill, 0.01 to 3"),
  angle: z
    .number()
    .optional()
    .describe("The angle of the lines of a fill, 0 to 180°"),
  pattern: z
    .enum(PATTERNS)
    .optional()
    .describe("How a fill runs: lines, zigzag (rectangular) or spiral"),
  power: z
    .number()
    .optional()
    .describe("The power of the ultrasonic cutter, 1 to 100 %"),
  effect: z
    .enum(PRINT_EFFECTS)
    .optional()
    .describe("The print effect of the ink"),
  bleed: z
    .boolean()
    .optional()
    .describe(
      "Whether the ink widens the print a little beyond its edges, so that no white rim shows where it is cut (xTool Studio's Bleed): on for print-and-cut unless given",
    ),
});

/**
 * The change of a layer by the tool of the C1 that the chat gives it, whether it is
 * iron-on vinyl and its process: the tool given, its values over the layer's own for
 * the same tool; null taking the tool away; a new process without a tool letting go of
 * one that it doesn't take. Throws a DocumentError for a tool that the process doesn't
 * take, values that the tool doesn't, and what the layer holds that the tool can't make.
 */
export function c1LayerPatch(
  document: Document,
  layer: Layer,
  given: {
    readonly process?: Process | undefined;
    readonly c1?: z.infer<typeof c1Input> | null | undefined;
    readonly ironOn?: IronOnMaterial | null | undefined;
  },
): LayerPatch {
  const process = given.process ?? layer.process;
  const patch: {
    c1?: C1Settings | undefined;
    ironOn?: IronOnMaterial | undefined;
  } = {};
  if (given.ironOn !== undefined) {
    const refusal = ironOnRefusal(layer.name, process, given.ironOn);
    if (refusal) {
      throw new DocumentError(refusal);
    }
    patch.ironOn = given.ironOn ?? undefined;
  }
  if (given.c1 === null) {
    patch.c1 = undefined;
    return patch;
  }
  if (given.c1 === undefined) {
    // A new process lets go of a tool that it doesn't take.
    if (
      layer.c1 &&
      given.process !== undefined &&
      !c1ToolsFor(process).includes(layer.c1.tool as never)
    ) {
      patch.c1 = undefined;
    }
    return patch;
  }
  const own = c1ToolOf({ process, c1: layer.c1 });
  const tool = given.c1.tool ?? own;
  if (!tool) {
    throw new DocumentError(
      `${layer.name} has no process, so no tool of the C1 runs it: give it a process first.`,
    );
  }
  const fit = c1FitProblem(tool, process);
  if (fit) {
    throw new DocumentError(`The ${tool} doesn't run ${layer.name}: ${fit}.`);
  }
  const settings = Object.fromEntries(
    Object.entries({
      ...(layer.c1?.tool === tool ? layer.c1 : {}),
      ...given.c1,
      tool,
    }).filter(([, value]) => value !== undefined),
  ) as unknown as C1Settings;
  const problem = c1Problem(settings);
  if (problem) {
    throw new DocumentError(`The tool of ${layer.name} is wrong: ${problem}.`);
  }
  const refusal = c1ToolRefusal(document, layer, tool);
  if (refusal) {
    throw new DocumentError(refusal);
  }
  patch.c1 = settings;
  return patch;
}
