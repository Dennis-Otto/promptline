/**
 * The tools that make whole constructions: finger boxes, mechanisms, living hinges, folded
 * boxes, papercraft and kits.
 */

import { z } from "zod";
import { boxEdit, boxRebuild } from "../../shared/document/box.ts";
import { FOILS, PENS } from "../../shared/document/c1-tools.ts";
import {
  CARD_FOLDS,
  FOLDING_DEFAULTS,
  FOLDING_KINDS,
  type Folding,
  foldingRebuild,
  keptFolding,
  MAX_FOLDING,
} from "../../shared/document/folding.ts";
import {
  FOLDING_TEXT_DEFAULTS,
  FOLDING_TEXT_TOOLS,
  foldingWithTextEdit,
} from "../../shared/document/folding-text.ts";
import {
  BEND_LINES,
  livingHingeEdit,
} from "../../shared/document/living-hinge.ts";
import {
  CLEARANCE,
  freeRadius,
  keptMechanism,
  MECHANISM_DEFAULTS,
  MECHANISM_KINDS,
  type Mechanism,
  mechanismDefaults,
  mechanismEdit,
  mechanismFits,
  mechanismRebuild,
  mechanismRefusal,
  minWeb,
} from "../../shared/document/mechanism.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
} from "../../shared/document/model.ts";
import { namedOf } from "../../shared/document/refs.ts";
import { SINGLE_LINE_FAMILIES } from "../../shared/document/single-line.ts";
import { VIEWS } from "../../shared/flat/boards.ts";
import { KIT_NAMES, kitObjects } from "../../shared/flat/edit.ts";
import { KIT_WAYS, UPS } from "../../shared/flat/kit.ts";
import { noteText } from "../../shared/flat/notes.ts";
import { textOf } from "../../shared/i18n.ts";
import {
  MAX_FACES,
  MAX_SIZE,
  MIN_FACES,
  MIN_SIZE,
} from "../../shared/papercraft/model.ts";
import {
  FOLD_LINES,
  PAPER_MACHINES,
  PAPER_SHEETS,
  PRINTS,
} from "../../shared/papercraft/paper.ts";
import {
  MAX_DETAIL,
  MAX_RINGS,
  MAX_SHAPE,
  MAX_SIDES,
  SHAPE_KINDS,
} from "../../shared/papercraft/shapes.ts";
import { problemText } from "../../shared/solid/check.ts";
import { solidModel } from "../../shared/solid/model.ts";
import { materialThickness } from "../../shared/solid/parts.ts";
import {
  FLAT_LIMITS,
  type FlatAsk,
  type FlatSource,
  makeFlat,
} from "../flat.ts";
import { makePaper, type PaperSource } from "../papercraft.ts";
import { besideFile } from "../papercraft-ipc.ts";
import { buildThickness } from "../solidcraft/build.ts";
import { inlineWork } from "../work/jobs.ts";
import { libraryOf } from "./material-help.ts";
import { wrongFits } from "./model-stills.ts";
import { SOLID_WORDS, solidInput } from "./solid-input.ts";
import { notBusy } from "./solid-jobs.ts";
import {
  checkFreeName,
  definedOf,
  hundredth,
  idsOf,
  layerHolding,
  madeGroup,
  mm,
  nestingOf,
  newPlace,
  noLocked,
  objectId,
  showPlateIn,
  step,
  targetLayer,
  unlessGiven,
} from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/**
 * The parts that a model or described boards come apart into, laid onto plates and put
 * together in 3D as one step, and what became of them, as make_flat_parts and
 * make_board_kit answer.
 */
async function flatParts(workspace: Workspace, ask: FlatAsk) {
  const made = await makeFlat(
    {
      history: workspace.history,
      commit: (label, operations) => {
        step(workspace, label, operations);
      },
      read: workspace.attachment,
      solidcraft: workspace.papercraft?.solidcraft,
      thickness: () =>
        materialThickness(workspace.history.document, libraryOf(workspace)),
      work: workspace.work ?? inlineWork,
      nesting: nestingOf(workspace),
      show: (look) => workspace.progress?.(look),
    },
    ask,
  );
  if (!made) {
    throw new DocumentError(
      "The drawing changed while the model came apart, so nothing was added: ask again.",
    );
  }
  const [first] = made.plates;
  if (first && first.at > 0) {
    showPlateIn(workspace, first.at);
  }
  const { notes, plates, size, ...rest } = made;
  return {
    ...rest,
    size: size.map(hundredth),
    parts: made.parts.map((part) => ({
      ...part,
      width: hundredth(part.width),
      height: hundredth(part.height),
      thickness: hundredth(part.thickness),
    })),
    bodies: made.bodies.map((each) => ({
      ...each,
      thickness: hundredth(each.thickness),
      size: each.size.map(hundredth),
    })),
    plates: plates.map(({ at, sheet }) => ({
      plate: at + 1,
      sheet: hundredth(sheet),
    })),
    notes: notes.map((each) => noteText(each)),
  };
}

/** The numbers of a hinge, a latch or a number lock that add_mechanism and update_mechanism take besides its kind and thickness. */
const mechanismInput = {
  kerf: mm(
    "The width of the cut of the laser, which the outlines make up for; leave it out where the layer to cut has a kerf, which the export makes up for",
  )
    .nonnegative()
    .max(1)
    .optional(),
  clearance: mm(`The play of what turns or slides; ${CLEARANCE} unless given`)
    .nonnegative()
    .max(0.5)
    .optional(),
  knuckles: z
    .number()
    .int()
    .min(2)
    .max(15)
    .optional()
    .describe("A pin hinge: how many knuckles, the 1st, 3rd, … on the lid"),
  radius: mm(
    "A pin hinge: the radius of the round end of a knuckle; the least that keeps the web round the pin unless given",
  )
    .positive()
    .optional(),
  pin: mm(
    "A pin hinge: the diameter of a round pin that is bought, as a dowel; a square pin cut from the sheet unless given",
  )
    .positive()
    .optional(),
  opening: z
    .number()
    .positive()
    .max(180)
    .optional()
    .describe("A pin hinge: how far the lid opens, in degrees"),
  width: mm("A latch: the width of the bolt").positive().optional(),
  length: mm("A latch: the length of the bolt").positive().optional(),
  travel: mm("A latch: how far the bolt slides into the keeper")
    .positive()
    .optional(),
  code: z
    .string()
    .regex(/^\d{1,6}$/)
    .optional()
    .describe("A number lock: its code, 1 to 6 digits, one disc each"),
  diameter: mm("A number lock: the diameter of the discs")
    .positive()
    .optional(),
};

/** Numbers that make a mechanism that moves, or a refusal with the least value that works. */
function checkedMechanism(m: Mechanism): Mechanism {
  const refusal = mechanismRefusal(m);
  if (refusal) {
    throw new DocumentError(refusal);
  }
  return keptMechanism(m);
}

/** What add_mechanism and update_mechanism answer: the parts, the marks, how each fits, and the least web. */
function mechanismAnswer(document: Document, group: string, m: Mechanism) {
  const members = document.layers.flatMap((layer) =>
    layer.objects.filter((id) => document.objects[id]?.group === group),
  );
  const marked = (id: string) =>
    (document.objects[id] as DrawObject).process === "score";
  return {
    group,
    parts: members.filter((id) => !marked(id)),
    marks: members.filter(marked),
    fits: mechanismFits(m),
    web: minWeb(m.thickness),
  };
}

export const GENERATOR_TOOLS: readonly Tool[] = [
  tool({
    name: "add_finger_box",
    title: "Add a box with finger joints",
    description:
      "Adds the panels of a box with finger joints for the laser, as closed outlines to cut in a row from x, y: the bottom, the front, the back, the left and the right wall, and a lid where wanted: glued on by its fingers, or with hinged a plain lid that lies on the walls, flat along their top, for a hinge of add_mechanism. Sizes are inside unless outer is true; the fingers are about three times the thickness wide unless given, never narrower than the thickness, and walls lower than three thicknesses outside meet edge to edge at the corners, without fingers there; the outlines grow by half the kerf so that the joints sit tight; leave kerf out where the layer to cut has a kerf, as set_material sets it, which the export makes up for then. The panels come as a group under the name, on the layer that cuts, else the top open one, with the process cut. Returns the ids.",
    input: {
      width: mm("The width"),
      depth: mm("The depth"),
      height: mm("The height"),
      thickness: mm("The thickness of the material").positive(),
      finger: mm("About how wide a finger is").positive().optional(),
      kerf: mm("The width of the cut of the laser").nonnegative().optional(),
      lid: z.boolean().optional(),
      hinged: z
        .boolean()
        .optional()
        .describe(
          "Whether the lid lies on top without fingers, for a hinge; a lid with it",
        ),
      outer: z.boolean().optional().describe("Whether the sizes are outside"),
      x: mm(`The left edge of the row of panels, ${unlessGiven()}`).optional(),
      y: mm(`The top edge of the row of panels, ${unlessGiven()}`).optional(),
      name: z.string().optional(),
      layer: z
        .string()
        .optional()
        .describe(
          "The id or the name of the layer, the one that cuts unless given",
        ),
    },
    readOnly: false,
    run: (workspace, { x, y, name, layer: chosen, ...given }) => {
      const document = workspace.history.document;
      if (name !== undefined) {
        checkFreeName(document, name, "");
      }
      // A hinged lid is a lid.
      const size = given.hinged ? { ...given, lid: true } : given;
      let made: ReturnType<typeof boxEdit>;
      try {
        made = boxEdit(document, size, {
          ...newPlace(workspace, { x, y }),
          layer: targetLayer(document, chosen, true),
          ...(name === undefined ? {} : { name }),
        });
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      step(workspace, made.label, made.operations);
      return { group: made.group, panels: made.panels };
    },
  }),
  tool({
    name: "update_box",
    title: "Change a box with finger joints",
    description:
      "Changes the numbers of a box that add_finger_box made: those given, while the others stay. Its panels are drawn again from them in a row from where the first one is, a lid added or taken away. Returns the ids of the panels.",
    input: {
      group: z.string().describe("The id or the unique name of the group"),
      width: mm("The width").optional(),
      depth: mm("The depth").optional(),
      height: mm("The height").optional(),
      thickness: mm("The thickness of the material").positive().optional(),
      finger: mm("About how wide a finger is").positive().optional(),
      kerf: mm("The width of the cut of the laser").nonnegative().optional(),
      lid: z.boolean().optional(),
      hinged: z
        .boolean()
        .optional()
        .describe(
          "Whether the lid lies on top without fingers, for a hinge; a lid with it",
        ),
      outer: z.boolean().optional().describe("Whether the sizes are outside"),
    },
    readOnly: false,
    run: (workspace, { group: wanted, ...changes }) => {
      const document = workspace.history.document;
      const group = madeGroup(document, wanted, "box");
      const given = Object.fromEntries(
        Object.entries(changes).filter(([, value]) => value !== undefined),
      );
      let made: ReturnType<typeof boxRebuild>;
      try {
        made = boxRebuild(document, group.id, {
          ...group.box,
          ...given,
          ...(given.hinged === true ? { lid: true } : {}),
          ...(given.lid === false ? { hinged: false } : {}),
        });
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      step(workspace, made.label, made.operations);
      const after = workspace.history.document;
      return {
        group: group.id,
        panels: after.layers.flatMap((layer) =>
          layer.objects.filter((id) => after.objects[id]?.group === group.id),
        ),
      };
    },
  }),
  tool({
    name: "add_mechanism",
    title: "Add a hinge, a latch or a number lock",
    description: `Adds a kit of parts to cut that moves, drawn from a few numbers and sized by the thickness of the material, with play for what turns or slides and a kerf where given: a pin-hinge for a lid (knuckles on the lid and on the back of a box in turn, all one shape, and a square pin cut from the sheet, or the hole for a round pin that is bought), a latch (a bolt in a track on the front of a box that slides up into a keeper on its lid, with a knob and a grip), or a number-lock (a disc with the digits 0 to 9 scored on it for each digit of its code on a square axle between two side plates, washers between them, and a bar that drops into their notches when the code is set). Use it instead of drawing hinges, latches or locks from shapes: every part keeps at least the web that its material keeps round a hole and beside a slot, and numbers that leave less are refused with the least value that works; a fit that would not move is refused too. The parts come in rows as a group that keeps the numbers, the digits as a score path, on the layer that cuts, else the top open one, unless a layer is given; update_mechanism changes the numbers, assemble_parts puts the kit on its box in 3D with its joints. A pin hinge goes on a box whose lid lies on top (add_finger_box with hinged). Numbers left out take those of the kind for the thickness: ${MECHANISM_DEFAULTS["pin-hinge"].knuckles} knuckles opening ${MECHANISM_DEFAULTS["pin-hinge"].opening}°; a bolt ${MECHANISM_DEFAULTS.latch.width} × ${MECHANISM_DEFAULTS.latch.length} mm sliding ${MECHANISM_DEFAULTS.latch.travel} mm; the code ${MECHANISM_DEFAULTS["number-lock"].code} on discs of ${MECHANISM_DEFAULTS["number-lock"].diameter} mm; a play of ${CLEARANCE} mm. One step that undo takes back. Returns the ids, how each pin, axle, bolt and bar fits in its hole, and the least web of the material.`,
    input: {
      kind: z.enum(MECHANISM_KINDS),
      thickness: mm("The thickness of the material").positive().max(20),
      ...mechanismInput,
      x: mm(`The left edge of the rows of parts, ${unlessGiven()}`).optional(),
      y: mm(`The top edge of the rows of parts, ${unlessGiven()}`).optional(),
      name: z.string().optional(),
      layer: z
        .string()
        .optional()
        .describe(
          "The id or the name of the layer, the one that cuts unless given",
        ),
    },
    readOnly: false,
    run: (workspace, { kind, thickness, x, y, name, layer, ...given }) => {
      const document = workspace.history.document;
      if (name !== undefined) {
        checkFreeName(document, name, "");
      }
      const m = checkedMechanism({
        ...mechanismDefaults(kind, thickness),
        ...definedOf(given),
      } as Mechanism);
      let made: ReturnType<typeof mechanismEdit>;
      try {
        made = mechanismEdit(document, m, {
          ...newPlace(workspace, { x, y }),
          layer: targetLayer(document, layer, true),
          ...(name === undefined ? {} : { name }),
        });
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      step(workspace, made.label, made.operations);
      return mechanismAnswer(workspace.history.document, made.group, m);
    },
  }),
  tool({
    name: "update_mechanism",
    title: "Change a hinge, a latch or a number lock",
    description:
      "Changes the numbers of a hinge, a latch or a number lock that add_mechanism made: those given, while the others stay; its kind stays. Its parts are drawn again from them in rows from where the first one is, parts added or taken away. Refuses numbers that leave a web thinner than the material keeps, or a fit that would not move, with the least value that works. One step that undo takes back. Returns the ids, the fits and the least web.",
    input: {
      group: z.string().describe("The id or the unique name of the group"),
      thickness: mm("The thickness of the material").positive().optional(),
      ...mechanismInput,
    },
    readOnly: false,
    run: (workspace, { group: wanted, ...changes }) => {
      const document = workspace.history.document;
      const group = madeGroup(document, wanted, "mechanism");
      const m = checkedMechanism({
        ...group.mechanism,
        ...definedOf(changes),
      } as Mechanism);
      let made: ReturnType<typeof mechanismRebuild>;
      try {
        made = mechanismRebuild(document, group.id, m);
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      step(workspace, made.label, made.operations);
      return mechanismAnswer(workspace.history.document, group.id, m);
    },
  }),
  tool({
    name: "add_living_hinge",
    title: "Cut a living hinge into a part by its bend",
    description:
      "Cuts the slits of a living hinge into a part where it bends, from how it bends: the inside radius of the bend and its angle, for the thickness of the material. The slits reach as far along the part as the middle of the material runs round the bend, (radius + thickness / 2) × angle, across the whole part where it bends and out over both of its edges, in columns at least as far apart and with bridges at least as long as the material keeps whole. The line of the bend runs down the part (the part bends side to side) unless across; it lies in the middle of the part unless at gives where, in mm on the artboard. Refuses a bend tighter than the material bends, slits that run over the edge of the part, and webs thinner than the material keeps, with the least value that works. The slits come as a path of the hinge generator on the layer of the part, in its group, after it; update_shape changes their numbers. One step that undo takes back. Returns the id, the numbers of the slits, and freeRadius, the inside radius in mm from which on the slits leave room for the bend: below it, tell the user to try the bend on a scrap first.",
    input: {
      id: z.string().describe("The id or the name of the part"),
      radius: mm("The inside radius of the bend").positive(),
      angle: z
        .number()
        .positive()
        .max(360)
        .describe("How far it bends, in degrees"),
      thickness: mm(
        "The thickness of the material; that of the drawing's material unless given",
      )
        .positive()
        .optional(),
      line: z
        .enum(BEND_LINES)
        .optional()
        .describe(
          "Which way the line of the bend runs on the part: down unless across",
        ),
      at: mm(
        "Where the middle of the bend lies on the artboard: across for a line down, down for a line across",
      ).optional(),
      spacing: mm("How far apart the columns of slits lie")
        .positive()
        .optional(),
      bridge: mm("How long the bridges between two slits are")
        .positive()
        .optional(),
    },
    readOnly: false,
    run: (workspace, { id: wanted, thickness, ...bend }) => {
      const document = workspace.history.document;
      const [id] = idsOf(document, [wanted]);
      const t = thickness ?? buildThickness(document, libraryOf(workspace));
      if (t === null) {
        throw new DocumentError(
          "The drawing has no material that says its thickness: give the thickness.",
        );
      }
      const made = livingHingeEdit(document, id as string, {
        thickness: t,
        ...bend,
      });
      step(workspace, made.label, made.operations);
      return {
        id: made.id,
        slits: made.hinge.generator,
        length: made.hinge.flex,
        freeRadius: freeRadius(
          t,
          made.hinge.generator.spacing,
          layerHolding(document, id as string).kerf,
        ),
      };
    },
  }),
  tool({
    name: "add_folding",
    title: "Add a folding box, card or envelope",
    description:
      "Adds a thing of paper or board that folds, as one closed outline to cut and the lines to fold along, with its top left corner at x, y: a box (kind box) with a tuck at each end, by its length, width and height inside, the thickness of the board and the width of the glue flap; a greeting card (kind card) folded once, by its size folded and whether it folds at its side or at its top; or an envelope (kind envelope) for a card of the width and height given, with 3 mm of room on each side. With text, the C1 draws words in one line of a single-line font, centred on the front once folded: a name on the right half of a card that folds at its side, the lower half of one that folds at its top, in gold foil with its hot foil pen; an address on the panel of an envelope whose flaps fold behind it, with its pen; each on a layer that scores with that tool, a new one where there is none, while the folds go on a layer that embosses. Numbers left out take those of a small carton of 0.4 mm board, 60 × 40 × 100 mm with a glue flap of 12 mm, or of a card of A6, 105 × 148 mm, or 148 × 105 mm for its envelope, which opens at the top and fits onto A4 so; numbers that the kind doesn't take are left out. The outline goes on the first layer that cuts and the folds on the first layer that scores, each a new layer where there is none: the C1 presses the folds with its scoring tool, the X1 engraves them lightly. The two come as a group that keeps the numbers, which update_folding changes. Returns the ids.",
    input: {
      kind: z.enum(FOLDING_KINDS),
      length: mm("The length of a box inside")
        .positive()
        .max(MAX_FOLDING)
        .optional(),
      width: mm(
        "The width of a box inside, of a card folded, or of the card that goes into an envelope",
      )
        .positive()
        .max(MAX_FOLDING)
        .optional(),
      height: mm("The height, as the width")
        .positive()
        .max(MAX_FOLDING)
        .optional(),
      thickness: mm("The thickness of the board of a box")
        .nonnegative()
        .optional(),
      glue: mm("How wide the glue flap of a box is").positive().optional(),
      fold: z.enum(CARD_FOLDS).optional().describe("Where a card folds"),
      x: mm(`The left edge, ${unlessGiven()}`).optional(),
      y: mm(`The top edge, ${unlessGiven()}`).optional(),
      name: z.string().optional(),
      text: z
        .string()
        .min(1)
        .optional()
        .describe(
          "Words that the C1 draws in one line on the front of a card, such as a name, or on an envelope, such as an address; a new line starts a line",
        ),
      font: z
        .string()
        .optional()
        .describe(
          `The single-line font of the words: ${SINGLE_LINE_FAMILIES.join(", ")}; Hershey Script on a card, EMS Readability on an envelope unless given. A font of outlines is refused, as the pen or the foil would draw each letter twice`,
        ),
      tool: z
        .enum(FOLDING_TEXT_TOOLS)
        .optional()
        .describe(
          "The tool of the C1 that draws the words: foil-line, the hot foil pen, on a card, pen-line, the pen, on an envelope unless given, or emboss-line",
        ),
      foil: z
        .enum(FOILS)
        .optional()
        .describe("The foil of the hot foil pen, gold unless given"),
      pen: z
        .enum(PENS)
        .optional()
        .describe("The colour of the pen, black unless given"),
      capHeight: mm(
        "How high the capitals of the words are, 8 on a card and 4 on an envelope unless given; smaller where they don't fit the front",
      )
        .positive()
        .max(100)
        .optional(),
    },
    readOnly: false,
    run: (
      workspace,
      { kind, x, y, name, text, font, tool, foil, pen, capHeight, ...given },
    ) => {
      const document = workspace.history.document;
      if (name !== undefined) {
        checkFreeName(document, name, "");
      }
      const folding = keptFolding({
        ...FOLDING_DEFAULTS[kind],
        ...Object.fromEntries(
          Object.entries(given).filter(([, value]) => value !== undefined),
        ),
      } as Folding);
      if (text !== undefined && kind === "box") {
        throw new DocumentError(
          "Words go on a card or an envelope, not on a box: write on a box with add_text.",
        );
      }
      const words =
        text === undefined || kind === "box"
          ? null
          : {
              ...FOLDING_TEXT_DEFAULTS[kind],
              text,
              ...(font === undefined ? {} : { font }),
              ...(tool === undefined ? {} : { tool }),
              ...(foil === undefined ? {} : { foil }),
              ...(pen === undefined ? {} : { pen }),
              ...(capHeight === undefined ? {} : { capHeight }),
            };
      let made: ReturnType<typeof foldingWithTextEdit>;
      try {
        made = foldingWithTextEdit(
          document,
          folding,
          {
            ...newPlace(workspace, { x, y }),
            ...(name === undefined ? {} : { name }),
          },
          words,
        );
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      step(workspace, made.label, made.operations);
      return {
        group: made.group,
        outline: made.ids[0],
        folds: made.ids[1],
        ...(made.text ? { text: made.text } : {}),
      };
    },
  }),
  tool({
    name: "update_folding",
    title: "Change a folding box, card or envelope",
    description:
      "Changes the numbers of a folding box, card or envelope that add_folding made: those given, while the others stay. Its outline and its folds are drawn again where they are. Returns the ids.",
    input: {
      group: z.string().describe("The id or the unique name of the group"),
      length: mm("The length of a box inside")
        .positive()
        .max(MAX_FOLDING)
        .optional(),
      width: mm("The width").positive().max(MAX_FOLDING).optional(),
      height: mm("The height").positive().max(MAX_FOLDING).optional(),
      thickness: mm("The thickness of the board of a box")
        .nonnegative()
        .optional(),
      glue: mm("How wide the glue flap of a box is").positive().optional(),
      fold: z.enum(CARD_FOLDS).optional().describe("Where a card folds"),
    },
    readOnly: false,
    run: (workspace, { group: wanted, ...changes }) => {
      const document = workspace.history.document;
      const group = madeGroup(document, wanted, "folding");
      const folding = keptFolding({
        ...group.folding,
        ...Object.fromEntries(
          Object.entries(changes).filter(([, value]) => value !== undefined),
        ),
      } as Folding);
      let made: ReturnType<typeof foldingRebuild>;
      try {
        made = foldingRebuild(document, group.id, folding);
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      step(workspace, made.label, made.operations);
      return { group: group.id, folding };
    },
  }),
  // Papercraft: a 3D model unfolded into the paper of a net (papercraft.ts).
  tool({
    name: "unfold_model",
    title: "Unfold a 3D model into papercraft",
    description:
      "Unfolds a 3D model into papercraft: its faces laid flat into pieces without overlap, as large and as few as fit the sheet, with a glue tab on one side of each cut edge, mountain and valley folds told apart, and the same small number on both sides of each cut edge. The model is one of: a shape (box, prism, pyramid, cylinder, cone, icosphere or ball, low-poly by its sides, rings or detail; numbers left out take a small one), a file of STL, OBJ, PLY, 3MF, AMF or GLB sent with a message of the chat (file; an OBJ's MTL and pictures sent with it give colours and pictures), a picture of the drawing (picture: the model of 3D that it holds, as add_3d_model made, else one of its subject that TripoSR makes here first, in some seconds on the graphics card or minutes on the processor, so that a photo of a figure or an animal becomes papercraft; a photo on a busy background loses it to ISNet first), the body that SolidCraft has open (solidcraft, body names one where it has several), or the drawing's own 3D view (design: the hull round its parts put together, or one part as a plate). A detailed model is simplified to `faces` triangles, 300 unless given. The size is the model's longest side in mm (size), as large as the sheet takes it (fit), else as the model is. The paper goes onto sheets of the machine: the C1 (machine c1) cuts the outline, presses the folds with its scoring tool and prints the numbers, on its 12-inch mat (sheet mat) or A4 or A3; the X1 (x1) cuts, engraves the folds lightly, or perforates them (folds perforate), and engraves the numbers, on A4 or A3; sheet letter is the Letter of the United States, for each of them; the O1 (o1) prints everything to cut out by hand. print colors prints each face in its colour, the model's or `color` shaded; print picture prints an OBJ's picture on its faces, on the C1 or the O1. Each piece is a group; the window shows each piece as it is laid and each way that the nesting tries. Returns the groups, the sheets it takes, and what to tell the user.",
    input: {
      shape: z
        .enum(SHAPE_KINDS)
        .optional()
        .describe("A simple shape to unfold"),
      width: mm("A box's width").positive().max(MAX_SHAPE).optional(),
      depth: mm("A box's depth").positive().max(MAX_SHAPE).optional(),
      height: mm("The height of a shape").positive().max(MAX_SHAPE).optional(),
      diameter: mm(
        "The diameter round the base of a prism, pyramid, cylinder or cone, or of a ball",
      )
        .positive()
        .max(MAX_SHAPE)
        .optional(),
      top: mm("The diameter round the top of a cone, 0 for a point")
        .nonnegative()
        .max(MAX_SHAPE)
        .optional(),
      sides: z
        .number()
        .int()
        .min(3)
        .max(MAX_SIDES)
        .optional()
        .describe(
          "How many sides a prism, pyramid, cylinder or cone has, or a ball round its middle",
        ),
      rings: z
        .number()
        .int()
        .min(2)
        .max(MAX_RINGS)
        .optional()
        .describe("How many rings a ball has from pole to pole"),
      detail: z
        .number()
        .int()
        .min(0)
        .max(MAX_DETAIL)
        .optional()
        .describe(
          "How often an icosphere's triangles are split, 0 for 20 faces",
        ),
      file: z
        .string()
        .optional()
        .describe(
          "A file of STL, OBJ, PLY, 3MF, AMF or GLB sent with a message of the chat, by its path",
        ),
      picture: z
        .string()
        .optional()
        .describe(
          "A picture of the drawing by its id or name: its model of 3D, or one of its subject made here by TripoSR first",
        ),
      solidcraft: z
        .boolean()
        .optional()
        .describe("Unfold the body that SolidCraft has open"),
      body: z
        .string()
        .optional()
        .describe("The body of SolidCraft by its name"),
      design: z
        .boolean()
        .optional()
        .describe("Unfold the drawing's own 3D view"),
      part: z
        .string()
        .optional()
        .describe("One part of the 3D view by its id or name"),
      machine: z.enum(PAPER_MACHINES).optional().describe("c1 unless given"),
      sheet: z
        .enum(PAPER_SHEETS)
        .optional()
        .describe("The C1's mat, else A4, unless given"),
      folds: z.enum(FOLD_LINES).optional().describe("score unless given"),
      print: z.enum(PRINTS).optional().describe("none unless given"),
      color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .optional()
        .describe("The colour of faces that the model gives none, as #rrggbb"),
      tabs: z.boolean().optional().describe("Glue tabs, true unless given"),
      numbers: z
        .boolean()
        .optional()
        .describe("Numbers of the edges, true unless given"),
      size: mm("The model's longest side")
        .min(MIN_SIZE)
        .max(MAX_SIZE)
        .optional(),
      fit: z.boolean().optional().describe("As large as the sheet takes it"),
      faces: z
        .number()
        .int()
        .min(MIN_FACES)
        .max(MAX_FACES)
        .optional()
        .describe("The most triangles that a detailed model keeps"),
      name: z.string().min(1).max(200).optional(),
    },
    readOnly: false,
    run: async (workspace, input) => {
      const {
        shape,
        file,
        picture,
        solidcraft,
        body,
        design,
        part,
        width,
        depth,
        height,
        diameter,
        top,
        sides,
        rings,
        detail,
        ...ask
      } = input;
      const numbers = {
        width,
        depth,
        height,
        diameter,
        top,
        sides,
        rings,
        detail,
      };
      const sources: PaperSource[] = [
        ...(shape
          ? [
              {
                kind: "shape" as const,
                shape: {
                  kind: shape,
                  ...Object.fromEntries(
                    Object.entries(numbers).filter(
                      ([, value]) => value !== undefined,
                    ),
                  ),
                },
              },
            ]
          : []),
        ...(file === undefined ? [] : [{ kind: "file" as const, file }]),
        ...(picture === undefined
          ? []
          : [
              {
                kind: "picture" as const,
                id: objectId(workspace.history.document, picture),
              },
            ]),
        ...(solidcraft ? [{ kind: "solidcraft" as const, body }] : []),
        ...(design ? [{ kind: "design" as const, part }] : []),
      ];
      if (sources.length !== 1) {
        throw new DocumentError(
          "Give one model to unfold: a shape, a file, a picture, solidcraft or design.",
        );
      }
      // The body of SolidCraft would wait behind what SolidCraft does.
      if (solidcraft) {
        notBusy(workspace.solidcraft);
      }
      const attachment = workspace.attachment;
      const made = await makePaper(
        {
          history: workspace.history,
          commit: (label, operations) => {
            step(workspace, label, operations);
          },
          file: attachment && {
            read: attachment,
            beside: (of, name) => besideFile(attachment, of, name),
          },
          solidcraft: workspace.papercraft?.solidcraft,
          image3d:
            workspace.image3d &&
            ((src) =>
              (workspace.image3d as NonNullable<Workspace["image3d"]>)(
                src,
                "local",
              )),
          model: () =>
            solidModel(workspace.history.document, libraryOf(workspace)),
          pixels: workspace.papercraft?.pixels,
          work: workspace.work ?? inlineWork,
          nesting: nestingOf(workspace),
          show: (look) => workspace.progress?.(look),
        },
        { ...ask, source: sources[0] as PaperSource },
      );
      if (!made) {
        throw new DocumentError(
          "The drawing changed while the model unfolded, so nothing was added: ask again.",
        );
      }
      // Where the paper lies after the sheets that the drawing fills, the user watches it there.
      if (made.plate > 0) {
        showPlateIn(workspace, made.plate);
      }
      return made;
    },
  }),
  tool({
    name: "make_flat_parts",
    title: "Take a 3D model apart into flat parts",
    description:
      "Takes a model of 3D apart into flat parts for the laser, lays them onto plates and puts them together in the 3D view, in one step: a file of STL, 3MF, OBJ, AMF, PLY or GLB sent with a message of the chat (file; a STEP is exported as one of them first), the model that an object of the drawing holds (picture, as add_3d_model made it), a round body that you describe as shapes (solid), or the body that SolidCraft has open (solidcraft; body names one of several). Each board becomes a part with its outline, its holes and what is carved into it as an engraving, named as the file names it. A model in one piece, such as a box, comes apart into its boards; boards that take the same place get fingers at corners, tabs in slots where one ends on another, or half a slot each where they cross. A body that is no board, such as a vase, comes apart into layers as thick as the sheet, each with the line where the next one stands. sheet is the thickness of the material in mm: the drawing's, else that of the model's boards, unless given; boards drawn for another become as thick as it, their fingers and slots made anew, while the model stays as large; keep leaves them as drawn and glues one as thick as two sheets of them. size makes the model so long along its longest side; scale makes all of it so large that its boards are as thick as sheet. letters scores each part's letter where the piece hides it, as label_parts does; for layers unless given. A part of another thickness goes onto a plate of its own; a rod is named to buy. Refuses a model whose parts are larger than the plate, with the size that fits. Returns the parts with their ids and sizes, what became of each body, the plates with their sheets, and notes to tell the user. The parts stand together already: offer_3d_view and make_assembly_guide take them without assemble_parts.",
    input: {
      file: z
        .string()
        .optional()
        .describe(
          "The path of a file of a model that the user sent with a message of the chat",
        ),
      picture: z
        .string()
        .optional()
        .describe("The id of an object of the drawing that holds a model"),
      solid: solidInput
        .optional()
        .describe(
          `A round body that you describe, such as an animal or a vase, for layers. ${SOLID_WORDS}`,
        ),
      solidcraft: z
        .boolean()
        .optional()
        .describe("Whether to take the body that SolidCraft has open"),
      body: z
        .string()
        .optional()
        .describe("The name of the body in SolidCraft, where it has several"),
      name: z
        .string()
        .min(1)
        .max(60)
        .optional()
        .describe(
          "What the parts are called that the file doesn't name; its own name unless given",
        ),
      sheet: mm("How thick the sheet is that the laser cuts")
        .min(FLAT_LIMITS.sheet[0])
        .max(FLAT_LIMITS.sheet[1])
        .optional(),
      size: mm("How long the longest side of the model becomes")
        .min(FLAT_LIMITS.size[0])
        .max(FLAT_LIMITS.size[1])
        .optional(),
      scale: z
        .boolean()
        .optional()
        .describe(
          "Whether the model becomes so large that its boards are as thick as sheet",
        ),
      keep: z
        .boolean()
        .optional()
        .describe(
          "Whether the boards stay as thick as the model has them where sheet is another; they become as thick as sheet unless given",
        ),
      way: z
        .enum(KIT_WAYS)
        .optional()
        .describe(
          "auto takes the boards as they are and the rest in layers, boards leaves the rest out, layers cuts all of it into layers",
        ),
      across: z
        .enum(UPS)
        .optional()
        .describe(
          "The axis that the layers are stacked along as the model stands: x to the right, y to the back, z up; the one with the fewest steps unless given",
        ),
      up: z
        .enum(UPS)
        .optional()
        .describe("The axis of the file that points up"),
      fingers: z
        .boolean()
        .optional()
        .describe(
          "Whether boards that take the same place get fingers, tabs and slots; true unless given",
        ),
      pins: mm(
        "How wide the holes for pins through the layers are; none unless given",
      )
        .min(FLAT_LIMITS.pins[0])
        .max(FLAT_LIMITS.pins[1])
        .optional(),
      letters: z
        .boolean()
        .optional()
        .describe("Whether each part gets its letter where the piece hides it"),
    },
    readOnly: false,
    run: async (
      workspace,
      { file, picture, solid, solidcraft, body, ...ask },
    ) => {
      const sources: FlatSource[] = [
        ...(file === undefined ? [] : [{ kind: "file" as const, file }]),
        ...(picture === undefined
          ? []
          : [
              {
                kind: "picture" as const,
                id: objectId(workspace.history.document, picture),
              },
            ]),
        ...(solid === undefined ? [] : [{ kind: "solid" as const, solid }]),
        ...(solidcraft ? [{ kind: "solidcraft" as const, body }] : []),
      ];
      if (sources.length !== 1) {
        throw new DocumentError(
          "Give one model to take apart: a file, a picture, a solid or solidcraft.",
        );
      }
      // The body of SolidCraft would wait behind what SolidCraft does.
      if (solidcraft) {
        notBusy(workspace.solidcraft);
      }
      return flatParts(workspace, {
        ...ask,
        source: sources[0] as FlatSource,
      });
    },
  }),
  tool({
    name: "make_board_kit",
    title: "Make a piece of boards",
    description:
      "Makes a piece of boards from where its boards are, such as a birdhouse, a shelf, an organizer, a stand or a house for dolls, in one step: where boards run into each other, it gives them fingers at a corner, tabs in slots where one ends on another, and half a slot each where they cross; it lays the parts onto plates and puts them together in the 3D view. Describe the piece whole, never its joints. In mm: x to the right, y to the back, z up, the floor z = 0. Draw each board as one sees it: seen from the top across x and up y, from the front across x and up z, from the side across y and up z, by rect or path, with holes; at says where its near face lies, its lower one in z, its front one in y or its left one in x, from where it is as thick as the sheet upward, to the back or to the right; more places make more of it. Give one that leans, such as a roof, by the corners of its lower face in space. Boards get joints only where they take the same place: at a corner, let both reach the outside; let a floor, a shelf or a divider reach through the wall to its outside. Boards that only touch are glued. A box of 100 × 80 × 60 outside of 3 mm: floor top rect [0,0,100,80] at 0; front and back front rect [0,0,100,60] at [0,77]; sides side rect [0,0,80,60] at [0,97]. To change a piece, call it again with all of its boards and the ids of the old parts in replaces. Returns the parts with their ids, the plates, fit: what is wrong with how they go together, such as a board that touches no other or lies in one, and notes to tell the user. Look at it with render_3d, then offer_3d_view. For a box alone, take add_finger_box; for a hinge or a lock, add_mechanism after it.",
    input: {
      name: z
        .string()
        .min(1)
        .max(60)
        .describe("What the piece is called, in the user's language"),
      boards: z
        .array(
          z.object({
            name: z
              .string()
              .min(1)
              .max(60)
              .describe("Its name for the guide, in the user's language"),
            seen: z.enum(VIEWS).optional().describe("How rect or path show it"),
            rect: z
              .tuple([z.number(), z.number(), z.number(), z.number()])
              .optional()
              .describe(
                "A rectangle: its lowest place across and up, then its highest",
              ),
            path: z
              .string()
              .optional()
              .describe(
                "Any other outline as SVG path data whose second numbers go up, with openings as further closed lines",
              ),
            holes: z
              .array(z.tuple([z.number(), z.number(), z.number().positive()]))
              .optional()
              .describe("Round holes: across, up and the diameter of each"),
            at: z
              .array(z.number())
              .min(1)
              .optional()
              .describe("Where its near face lies; a board for each place"),
            corners: z
              .array(z.tuple([z.number(), z.number(), z.number()]))
              .min(3)
              .optional()
              .describe(
                "Of a board that leans, the corners x, y, z of its lower face in their order, in place of seen, its outline and at",
              ),
            thickness: mm("How thick it is, where it is of another sheet")
              .min(FLAT_LIMITS.sheet[0])
              .max(FLAT_LIMITS.sheet[1])
              .optional(),
          }),
        )
        .min(1),
      sheet: mm(
        "How thick the sheet is; as the drawing's material unless given, else 3",
      )
        .min(FLAT_LIMITS.sheet[0])
        .max(FLAT_LIMITS.sheet[1])
        .optional(),
      fingers: z
        .boolean()
        .optional()
        .describe(
          "false ends one board at the other, to glue; true unless given",
        ),
      letters: z
        .boolean()
        .optional()
        .describe("Whether each part gets its letter where the piece hides it"),
      replaces: z
        .array(z.string())
        .optional()
        .describe(
          "The parts of the piece as it was, by their ids, which go in the same step",
        ),
    },
    readOnly: false,
    run: async (workspace, { boards, replaces = [], ...ask }) => {
      const { document } = workspace.history;
      const gone = [
        ...new Set(replaces.flatMap((ref) => namedOf(document, ref).ids)),
      ];
      noLocked(document, gone);
      const made = await flatParts(workspace, {
        ...ask,
        source: { kind: "boards", boards },
        names: { ...KIT_NAMES, step: "Build {name} from boards" },
        replaces: kitObjects(document, gone),
      });
      const placed = workspace.history.document;
      const fit = wrongFits(
        placed,
        buildThickness(placed, libraryOf(workspace)),
      );
      return {
        ...made,
        ...(fit.length > 0
          ? { fit: fit.map((problem) => problemText(problem, textOf("en"))) }
          : {}),
      };
    },
  }),
];
