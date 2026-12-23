/**
 * The tools for barcodes and QR codes, and for stamps.
 */

import { z } from "zod";
import {
  CODE_TYPES,
  CONTACT_FIELDS,
  type Code,
  type CodeContent,
  type CodeType,
  codeProblem,
  DEFAULT_QUIET,
  DEFAULT_SIZE,
  MAX_CODE_TEXT,
  MAX_CONTACT_FIELD,
  MAX_QUIET,
  MAX_SSID,
  MAX_WIFI_PASSWORD,
  QR_LEVELS,
  SQUARE_CODES,
  WIFI_SECURITIES,
} from "../../shared/document/code-spec.ts";
import {
  codeDrawing,
  codeEdit,
  refusalText,
} from "../../shared/document/codes.ts";
import {
  DocumentError,
  type DrawObject,
  newId,
} from "../../shared/document/model.ts";
import {
  DEFAULT_STAMP,
  MAX_STAMP_MARGIN,
  rubberIn,
  STAMP_RUBBER,
} from "../../shared/document/stamp.ts";
import { mainFont } from "../font.ts";
import { libraryOf } from "./material-help.ts";
import { objectBox } from "./reading.ts";
import {
  checkFreeName,
  GROUPED,
  geometryStep,
  mm,
  objectId,
  step,
  targetLayer,
} from "./tool-help.ts";
import { type MaterialLibrary, type Tool, tool } from "./workspace.ts";

/** The English name of a new code of each kind. */
const CODE_NAMES: Readonly<Record<CodeType, string>> = {
  qr: "QR code",
  datamatrix: "DataMatrix",
  code128: "Barcode",
  ean13: "EAN-13",
};

/** What a call of add_code gives of a code. */
interface CodeInput {
  readonly type?: CodeType | undefined;
  readonly text?: string | undefined;
  readonly wifi?:
    | {
        readonly ssid: string;
        readonly password?: string | undefined;
        readonly security?: (typeof WIFI_SECURITIES)[number] | undefined;
        readonly hidden?: boolean | undefined;
      }
    | undefined;
  readonly contact?:
    | ({ readonly name: string } & {
        readonly [field in (typeof CONTACT_FIELDS)[number]]?:
          | string
          | undefined;
      })
    | undefined;
  readonly size?: number | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly level?: (typeof QR_LEVELS)[number] | undefined;
  readonly quiet?: number | undefined;
  readonly label?: boolean | undefined;
  readonly invert?: boolean | undefined;
}

/** What a code says, of the values given, without those left out. */
function given(values: Record<string, unknown>): CodeContent {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as unknown as CodeContent;
}

/**
 * The code that a call of add_code asks for: what it gives, and for what it leaves out,
 * the code it changes or else the defaults of its kind; a DocumentError says what is
 * wrong.
 */
function codeFrom(input: CodeInput, before: Code | undefined): Code {
  const type = input.type ?? before?.type ?? "qr";
  const said = [input.text, input.wifi, input.contact].filter(
    (each) => each !== undefined,
  ).length;
  if (said > 1) {
    throw new DocumentError(
      "A code says one thing: a text, a wifi network or a contact.",
    );
  }
  const content: CodeContent | undefined =
    input.text !== undefined
      ? { kind: "text", text: input.text }
      : input.wifi
        ? given({
            kind: "wifi",
            ...input.wifi,
            security:
              input.wifi.security ?? (input.wifi.password ? "WPA" : "nopass"),
          })
        : input.contact
          ? given({ kind: "contact", ...input.contact })
          : before?.content;
  if (!content) {
    throw new DocumentError(
      "A code needs what it says: a text, a wifi network or a contact.",
    );
  }
  const square = SQUARE_CODES.includes(type);
  const kept = before && SQUARE_CODES.includes(before.type) === square;
  const side = input.size ?? input.width;
  const width =
    (square ? side : input.width) ??
    (kept ? before.width : DEFAULT_SIZE[type].width);
  const height = square
    ? width
    : (input.height ?? (kept ? before.height : DEFAULT_SIZE[type].height));
  const level = input.level ?? before?.level;
  const invert = input.invert ?? before?.invert;
  const label = input.label ?? before?.label ?? true;
  const code: Code = {
    type,
    content,
    ...(type === "qr" && level ? { level } : {}),
    quiet:
      input.quiet ??
      (before?.type === type ? before.quiet : DEFAULT_QUIET[type]),
    ...(invert ? { invert } : {}),
    ...(square ? {} : { label }),
    width,
    height,
  };
  const problem = codeProblem(code);
  if (problem) {
    throw new DocumentError(`That code makes none: ${problem}.`);
  }
  return code;
}

/** Keeps the rubber of a stamp in the library, which had none, and says so, or why not. */
function keptRubber(library: MaterialLibrary): string {
  try {
    library.save(STAMP_RUBBER);
    return `${STAMP_RUBBER.name.en} is a material of the library now.`;
  } catch (error) {
    return `${(error as Error).message} The drawing keeps the values of ${STAMP_RUBBER.name.en} all the same.`;
  }
}

export const CODE_TOOLS: readonly Tool[] = [
  tool({
    name: "add_code",
    title: "Add a QR code or a barcode",
    description: `Adds a code as one filled black path that a laser engraves, its dark modules merged into few closed outlines, from the top left corner of its first module at x, y: a QR code (type qr, unless given) of a text or a web address, of a Wi-Fi network that a phone joins (wifi), or of a contact card (contact); a DataMatrix of a text; a Code 128 of a text of plain ASCII; or an EAN-13 of 12 digits, which gets its check digit, or 13. A QR code or a DataMatrix is a square of size mm (${DEFAULT_SIZE.qr.width} and ${DEFAULT_SIZE.datamatrix.width} unless given); a barcode is width mm from its first bar to its last and its bars height mm high, with its text under them unless label is false. The level of a QR code says how much may be lost and still read: L 7 %, M 15 % (unless given), Q 25 %, H 30 %. quiet is the margin around it that must stay free, in modules (${CODE_TYPES.map((type) => `${type} ${DEFAULT_QUIET[type]}`).join(", ")} unless given); invert engraves the light modules and the quiet zone instead, for slate or anodised aluminium, which the laser makes lighter. The path keeps the code, so that the user opens it again by a double click; with id, the call changes that code instead, and what it leaves out stays. One step. Returns its id, its modules across and its box.`,
    input: {
      type: z.enum(CODE_TYPES).optional().describe("qr unless given"),
      text: z
        .string()
        .min(1)
        .max(MAX_CODE_TEXT)
        .optional()
        .describe(
          "What the code says: a text or a web address; the digits of an EAN-13",
        ),
      wifi: z
        .object({
          ssid: z.string().min(1).max(MAX_SSID).describe("The network's name"),
          password: z.string().max(MAX_WIFI_PASSWORD).optional(),
          security: z
            .enum(WIFI_SECURITIES)
            .optional()
            .describe("WPA (WPA2 and WPA3 too) with a password, else nopass"),
          hidden: z.boolean().optional(),
        })
        .optional()
        .describe("A Wi-Fi network that a phone joins by the QR code"),
      contact: z
        .object({
          name: z.string().min(1).max(MAX_CONTACT_FIELD),
          ...(Object.fromEntries(
            CONTACT_FIELDS.map((field) => [
              field,
              z.string().max(MAX_CONTACT_FIELD).optional(),
            ]),
          ) as Record<
            (typeof CONTACT_FIELDS)[number],
            z.ZodOptional<z.ZodString>
          >),
        })
        .optional()
        .describe(
          "A contact card (vCard) that a phone saves by the QR code: the name, and optionally its organization, phone, email, url and address",
        ),
      x: mm("The horizontal position of a new code").optional(),
      y: mm("The vertical position of a new code").optional(),
      size: mm("The width and the height of a QR code or a DataMatrix")
        .positive()
        .optional(),
      width: mm("The width of a barcode, from its first bar to its last")
        .positive()
        .optional(),
      height: mm("The height of the bars of a barcode").positive().optional(),
      level: z.enum(QR_LEVELS).optional(),
      quiet: z.number().int().min(0).max(MAX_QUIET).optional(),
      label: z.boolean().optional(),
      invert: z.boolean().optional(),
      name: z.string().optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
      id: z
        .string()
        .optional()
        .describe("The id or the name of a code to change instead"),
    },
    readOnly: false,
    run: (workspace, input) => {
      const document = workspace.history.document;
      const changed = input.id ? objectId(document, input.id) : undefined;
      const before = changed ? document.objects[changed] : undefined;
      if (changed && !(before?.kind === "path" && before.code)) {
        throw new DocumentError(
          `${before?.name} is no code: add_code without an id makes one.`,
        );
      }
      const code = codeFrom(
        input,
        before?.kind === "path" ? before.code : undefined,
      );
      const drawing = codeDrawing(code, mainFont());
      if ("why" in drawing) {
        throw new DocumentError(refusalText(drawing.why, drawing.check));
      }
      let made: ReturnType<typeof codeEdit>;
      if (changed) {
        made = codeEdit(document, code, drawing, { id: changed });
      } else {
        if (input.x === undefined || input.y === undefined) {
          throw new DocumentError("A new code needs its place, x and y.");
        }
        const id = newId(document, "path");
        if (input.name !== undefined) {
          checkFreeName(document, input.name, id);
        }
        made = codeEdit(document, code, drawing, {
          layer: targetLayer(document, input.layer),
          x: input.x,
          y: input.y,
          name: input.name ?? CODE_NAMES[code.type],
        });
      }
      const after = step(workspace, made.label, made.operations);
      const id = made.ids[0] as string;
      return {
        id,
        modules: drawing.modules,
        box: objectBox(after.objects[id] as DrawObject),
      };
    },
  }),
  tool({
    name: "make_stamp",
    title: "Make a stamp",
    description: `Makes a rubber stamp of a design, named by ids or names: its fills and strokes, united and mirrored across so that the stamp prints them the right way round, stand raised; everything around them inside a frame margin mm away (${DEFAULT_STAMP.margin} unless given) is engraved away, on the top layer that engraves vectors, and the frame is cut, on the top layer that cuts, with a small notch in the middle of its top edge that shows which way up it goes onto its handle, unless handle is false. The design gives way to the stamp, a group, and the drawing takes the rubber of the library as its material, with its values on those layers; a library without one gets ${STAMP_RUBBER.name.en} (${STAMP_RUBBER.name.de}). Pictures and helpers raise nothing and stay. One step. Returns the ids of the group, of the engraving and of the outline, and the name of the material.`,
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      margin: mm("How far the frame lies from the design")
        .positive()
        .max(MAX_STAMP_MARGIN)
        .optional(),
      handle: z
        .boolean()
        .optional()
        .describe(
          "Whether the frame has the notch of the handle, true unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { ids, margin, handle }) => {
      const there = rubberIn(libraryOf(workspace));
      const material = there ?? STAMP_RUBBER;
      const { added } = await geometryStep(
        workspace,
        {
          kind: "stamp",
          ids,
          stamp: {
            margin: margin ?? DEFAULT_STAMP.margin,
            handle: handle ?? DEFAULT_STAMP.handle,
          },
          material,
        },
        "None of these has anything that a stamp raises: a shape with a fill or a stroke, or a text.",
      );
      const engraving = workspace.history.document.objects[
        added[0] as string
      ] as DrawObject;
      return {
        group: engraving.group,
        ids: added,
        material: material.name.en,
        ...(there || !workspace.materials
          ? {}
          : { library: keptRubber(workspace.materials) }),
      };
    },
  }),
];
