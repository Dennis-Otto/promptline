/**
 * The operations that change a document, as
 * docs/decisions/0006-every-change-is-an-operation.md decides: each one is a value,
 * and applying it gives the new document and the operation that undoes it.
 */

import { type Assembly, assemblyProblem } from "./assembly.ts";
import { type Bed, bedProblem } from "./bed.ts";
import { type BoxSize, boxProblem } from "./box.ts";
import { type DocumentBlank, documentBlankProblem } from "./document-blank.ts";
import { type DocumentStock, documentStockProblem } from "./document-stock.ts";
import { type Folding, foldingProblem } from "./folding.ts";
import { NAME, parameterValues } from "./formula.ts";
import { inlayPartProblem } from "./inlay-part.ts";
import { jigProblem } from "./jig-shape.ts";
import { type Topper, topperProblem } from "./letters.ts";
import { aheadInOrder, derived, type Objects } from "./lineage.ts";
import { materialTestProblem } from "./material-test.ts";
import { type Mechanism, mechanismProblem } from "./mechanism.ts";
import {
  type Artboard,
  alignMarksProblem,
  type BoardSeries,
  type CheckMarks,
  checkArtboard,
  checkLayer,
  checkMarksProblem,
  checkObject,
  type Document,
  DocumentError,
  type DocumentFont,
  type DocumentMaterial,
  type DrawObject,
  documentMaterialProblem,
  fontProblem,
  type Group,
  guidesProblem,
  type Id,
  type Layer,
  layerOf,
  objectOf,
  type Parameter,
  type PlateBack,
  plateBacksProblem,
  plateMachinesProblem,
  plateNamesProblem,
  platesProblem,
  type RulerGuide,
  type StyleReference,
  seriesProblem,
  styleReferenceProblem,
  type Workflow,
  workflowProblem,
} from "./model.ts";
import { keptPixels } from "./ppi.ts";
import { pieceProblem } from "./split-piece.ts";
import { weedingProblem } from "./weeding.ts";

/** What of an object an operation may change: anything but its id and its kind. */
export type ObjectPatch = Partial<Omit<DrawObject, "id" | "kind">> &
  Record<string, unknown>;
/** What of a layer an operation may change: anything but its id, its objects and that it is vinyl. */
export type LayerPatch = Partial<Omit<Layer, "id" | "objects" | "vinyl">>;

export type Operation =
  | {
      readonly type: "add-layer";
      readonly layer: Layer;
      readonly index: number;
    }
  | { readonly type: "remove-layer"; readonly id: Id }
  | {
      readonly type: "update-layer";
      readonly id: Id;
      readonly patch: LayerPatch;
    }
  | { readonly type: "move-layer"; readonly id: Id; readonly index: number }
  | {
      readonly type: "add-object";
      readonly object: DrawObject;
      readonly layer: Id;
      readonly index: number;
    }
  | { readonly type: "remove-object"; readonly id: Id }
  | {
      readonly type: "update-object";
      readonly id: Id;
      readonly patch: ObjectPatch;
    }
  | {
      readonly type: "move-object";
      readonly id: Id;
      readonly layer: Id;
      readonly index: number;
    }
  | { readonly type: "set-artboard"; readonly artboard: Artboard }
  | {
      readonly type: "set-parameter";
      readonly name: string;
      readonly parameter: Parameter | null;
    }
  | {
      /** The guides of the rulers, all of them at once. */
      readonly type: "set-guides";
      readonly guides: readonly RulerGuide[];
    }
  | {
      /** The bed as the camera of the laser saw it, all of it at once, or none. */
      readonly type: "set-bed";
      readonly bed: Bed | null;
    }
  | {
      /**
       * How many plates the drawing takes, side by side from the artboard, and the
       * names of the plates where it gives them; without, the names stay, those of
       * plates that go with them.
       */
      readonly type: "set-plates";
      readonly plates: number;
      readonly names?: readonly string[];
      /** The machines of the plates, as Document.plateMachines keeps them. */
      readonly machines?: readonly string[];
      /** The backs of the plates, as Document.plateBacks keeps them. */
      readonly backs?: readonly PlateBack[];
    }
  | {
      /** The material that the user chose for the drawing, or none. */
      readonly type: "set-material";
      readonly material: DocumentMaterial | null;
    }
  | {
      /** What the check keeps with the drawing, all of it at once, or nothing. */
      readonly type: "set-check";
      readonly check: CheckMarks | null;
    }
  | {
      /** How the parts go together in 3D, all of it at once, or not at all. */
      readonly type: "set-assembly";
      readonly assembly: Assembly | null;
    }
  | {
      /** The style reference of the pictures of the project, or none. */
      readonly type: "set-style-reference";
      readonly reference: StyleReference | null;
    }
  | {
      /** The last series on the O1's board, all of it at once, or none. */
      readonly type: "set-series";
      readonly series: BoardSeries | null;
    }
  | {
      /** The blank that the drawing is for, or none. */
      readonly type: "set-blank";
      readonly blank: DocumentBlank | null;
    }
  | {
      /** The sheet or the offcut of the stock that the parts are cut from, or none. */
      readonly type: "set-stock";
      readonly stock: DocumentStock | null;
    }
  | {
      /** How a project on several devices goes from one to the next, all of it at once, or none. */
      readonly type: "set-workflow";
      readonly workflow: Workflow | null;
    }
  | {
      /** A font that the document keeps, or none of the family. */
      readonly type: "set-font";
      readonly family: string;
      readonly font: DocumentFont | null;
    }
  | { readonly type: "add-group"; readonly group: Group }
  | { readonly type: "remove-group"; readonly id: Id }
  | {
      readonly type: "update-group";
      readonly id: Id;
      /** A new name, or new numbers of a box or a topper; undefined numbers take them away. */
      readonly patch: {
        readonly name?: string;
        readonly box?: BoxSize | undefined;
        /** New numbers of a folding box, card or envelope. */
        readonly folding?: Folding | undefined;
        readonly topper?: Topper | undefined;
        /** New numbers of a hinge, a latch or a number lock. */
        readonly mechanism?: Mechanism | undefined;
      };
    }
  /**
   * The whole document in place of the one there is, as a checkpoint brings back a
   * state that the history kept; its inverse brings back the one there was.
   */
  | { readonly type: "set-document"; readonly document: Document };

export interface Applied {
  readonly document: Document;
  /** The operation that brings the document back to what it was. */
  readonly inverse: Operation;
}

function checkIndex(index: number, length: number, what: string): void {
  if (!Number.isInteger(index) || index < 0 || index > length) {
    throw new DocumentError(
      `The index ${index} of ${what} lies outside 0 to ${length}.`,
    );
  }
}

function inserted<T>(items: readonly T[], index: number, item: T): T[] {
  return [...items.slice(0, index), item, ...items.slice(index)];
}

function withLayer(document: Document, layer: Layer): Document {
  return {
    ...document,
    layers: document.layers.map((each) =>
      each.id === layer.id ? layer : each,
    ),
  };
}

/** The values of the keys of a patch as they are now, which undo the patch. */
function previous(current: object, patch: object): Record<string, unknown> {
  const values = current as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(patch).map((key) => [key, values[key]]),
  );
}

/** The group of the id; a DocumentError where the document has none. */
function groupOf(document: Document, id: Id): Group {
  // An own key alone: an id such as "constructor" or "__proto__" names no group of
  // Object.prototype.
  const groups = document.groups ?? {};
  const group = Object.hasOwn(groups, id) ? groups[id] : undefined;
  if (!group) {
    throw new DocumentError(`The document has no group ${id}.`);
  }
  return group;
}

/** The numbers of a box make one, where a group has them. */
function checkBox(id: Id, box: unknown): void {
  const problem = box === undefined ? null : boxProblem(box);
  if (problem) {
    throw new DocumentError(`The box of the group ${id} is wrong: ${problem}`);
  }
}

/** The numbers of a folding thing make one, where a group has them. */
function checkFolding(id: Id, folding: unknown): void {
  const problem = folding === undefined ? null : foldingProblem(folding);
  if (problem) {
    throw new DocumentError(
      `The folding of the group ${id} is wrong: ${problem}`,
    );
  }
}

/** The numbers of a cake topper make one, where a group has them. */
function checkTopper(id: Id, topper: unknown): void {
  const problem = topper === undefined ? null : topperProblem(topper);
  if (problem) {
    throw new DocumentError(
      `The topper of the group ${id} is wrong: ${problem}`,
    );
  }
}

/** The numbers of a hinge, a latch or a number lock make one, where a group has them. */
function checkMechanism(id: Id, mechanism: unknown): void {
  const problem = mechanism === undefined ? null : mechanismProblem(mechanism);
  if (problem) {
    throw new DocumentError(
      `The mechanism of the group ${id} is wrong: ${problem}`,
    );
  }
}

/** An object names a group that the document has, or none. */
function checkGroupOf(document: Document, object: DrawObject): void {
  if (object.group !== undefined && object.group !== null) {
    groupOf(document, object.group);
  }
}

/**
 * Refuses a whole document that isn't one, as the file of a project is refused: each
 * layer and each object as its own operations check them, every object on one layer,
 * and the groups that the objects name.
 */
function checkWhole(document: Document): void {
  if (
    typeof document !== "object" ||
    document === null ||
    document.units !== "mm" ||
    !Array.isArray(document.layers) ||
    document.layers.length === 0 ||
    typeof document.objects !== "object" ||
    document.objects === null
  ) {
    throw new DocumentError(
      "A whole document measures in mm and has its layers and its objects.",
    );
  }
  checkArtboard(document.artboard);
  const held = new Set<Id>();
  const layers = new Set<Id>();
  for (const layer of document.layers) {
    checkLayer(layer);
    if (layers.has(layer.id)) {
      throw new DocumentError(`The document has two layers ${layer.id}.`);
    }
    layers.add(layer.id);
    for (const id of layer.objects) {
      const object = document.objects[id];
      if (!object || object.id !== id || held.has(id)) {
        throw new DocumentError(
          `The layer ${layer.id} names the object ${id}, which the document lacks or another layer holds.`,
        );
      }
      held.add(id);
      checkObject(object);
      checkGroupOf(document, object);
    }
  }
  if (held.size !== Object.keys(document.objects).length) {
    throw new DocumentError("Every object of a document lies on a layer.");
  }
}

/** The operations that a draft applies itself: those on one object, and a group taken away. */
type DraftOperation = Extract<
  Operation,
  {
    type:
      | "add-object"
      | "remove-object"
      | "update-object"
      | "move-object"
      | "remove-group";
  }
>;

/**
 * Applies any other operation to a whole document, or throws a DocumentError and changes
 * nothing.
 */
function applyWhole(
  document: Document,
  operation: Exclude<Operation, DraftOperation>,
): Applied {
  switch (operation.type) {
    case "set-document": {
      checkWhole(operation.document);
      return {
        document: operation.document,
        inverse: { type: "set-document", document },
      };
    }
    case "add-layer": {
      checkLayer(operation.layer);
      if (document.layers.some((layer) => layer.id === operation.layer.id)) {
        throw new DocumentError(
          `The document has a layer ${operation.layer.id} already.`,
        );
      }
      if (operation.layer.objects.length > 0) {
        throw new DocumentError(
          `The layer ${operation.layer.id} names objects; a new layer starts empty, and add-object fills it.`,
        );
      }
      checkIndex(
        operation.index,
        document.layers.length,
        `the layer ${operation.layer.id}`,
      );
      return {
        document: {
          ...document,
          layers: inserted(document.layers, operation.index, operation.layer),
        },
        inverse: { type: "remove-layer", id: operation.layer.id },
      };
    }
    case "remove-layer": {
      const layer = layerOf(document, operation.id);
      if (layer.objects.length > 0) {
        throw new DocumentError(
          `The layer ${layer.id} holds ${layer.objects.length} object(s); remove or move them first.`,
        );
      }
      if (document.layers.length === 1) {
        throw new DocumentError(
          `The layer ${layer.id} is the last one, which a document keeps.`,
        );
      }
      return {
        document: {
          ...document,
          layers: document.layers.filter((each) => each !== layer),
        },
        inverse: {
          type: "add-layer",
          layer,
          index: document.layers.indexOf(layer),
        },
      };
    }
    case "update-layer": {
      const layer = layerOf(document, operation.id);
      const forbidden = Object.keys(operation.patch).filter(
        (key) => key === "id" || key === "objects" || key === "vinyl",
      );
      if (forbidden.length > 0) {
        throw new DocumentError(
          `An update of the layer ${layer.id} can't change its ${forbidden.join(" or ")}.`,
        );
      }
      const updated = { ...layer, ...operation.patch };
      checkLayer(updated);
      return {
        document: withLayer(document, updated),
        inverse: {
          type: "update-layer",
          id: layer.id,
          patch: previous(layer, operation.patch) as LayerPatch,
        },
      };
    }
    case "move-layer": {
      const layer = layerOf(document, operation.id);
      const others = document.layers.filter((each) => each !== layer);
      checkIndex(operation.index, others.length, `the layer ${layer.id}`);
      return {
        document: {
          ...document,
          layers: inserted(others, operation.index, layer),
        },
        inverse: {
          type: "move-layer",
          id: layer.id,
          index: document.layers.indexOf(layer),
        },
      };
    }
    case "set-guides": {
      const problem = guidesProblem(operation.guides);
      if (problem) {
        throw new DocumentError(`The guides are wrong: ${problem}.`);
      }
      return {
        document: { ...document, guides: operation.guides },
        inverse: { type: "set-guides", guides: document.guides ?? [] },
      };
    }
    case "set-plates": {
      const problem =
        platesProblem(operation.plates) ??
        (operation.names === undefined
          ? null
          : plateNamesProblem(operation.names)) ??
        (operation.machines === undefined
          ? null
          : plateMachinesProblem(operation.machines)) ??
        (operation.backs === undefined
          ? null
          : plateBacksProblem(operation.backs));
      if (problem) {
        throw new DocumentError(`The plates are wrong: ${problem}.`);
      }
      // One plate is what a document without the field has, so it keeps none; and
      // names and machines only up to the last plate that has one; the backs of the
      // plates that stay.
      const {
        plates: _plates,
        plateNames: _names,
        plateMachines: _machines,
        plateBacks: _backs,
        ...rest
      } = document;
      const upTo = (list: readonly string[]) => {
        const kept = list.slice(0, operation.plates);
        while (kept.length > 0 && kept[kept.length - 1] === "") {
          kept.pop();
        }
        return kept;
      };
      const names = upTo(operation.names ?? document.plateNames ?? []);
      const backs = (operation.backs ?? document.plateBacks ?? []).filter(
        (back) => back.plate < operation.plates,
      );
      // A back is made on its front's machine, so it keeps no machine of its own.
      const machines = upTo(
        (operation.machines ?? document.plateMachines ?? []).map(
          (machine, at) =>
            backs.some((back) => back.plate === at) ? "" : machine,
        ),
      );
      return {
        document: {
          ...rest,
          ...(operation.plates === 1 ? {} : { plates: operation.plates }),
          ...(names.length > 0 ? { plateNames: names } : {}),
          ...(machines.length > 0 ? { plateMachines: machines } : {}),
          ...(backs.length > 0 ? { plateBacks: backs } : {}),
        },
        // The names, the machines and the backs come back with an undo where there
        // were some, or some were given.
        inverse: {
          type: "set-plates",
          plates: document.plates ?? 1,
          ...(document.plateNames === undefined && operation.names === undefined
            ? {}
            : { names: document.plateNames ?? [] }),
          ...(document.plateMachines === undefined &&
          operation.machines === undefined
            ? {}
            : { machines: document.plateMachines ?? [] }),
          ...(document.plateBacks === undefined && operation.backs === undefined
            ? {}
            : { backs: document.plateBacks ?? [] }),
        },
      };
    }
    case "set-material": {
      const problem =
        operation.material === null
          ? null
          : documentMaterialProblem(operation.material);
      if (problem) {
        throw new DocumentError(`The material is wrong: ${problem}.`);
      }
      const { material: _material, ...rest } = document;
      return {
        document:
          operation.material === null
            ? rest
            : {
                ...rest,
                material: {
                  id: operation.material.id,
                  name: operation.material.name.trim(),
                },
              },
        inverse: { type: "set-material", material: document.material ?? null },
      };
    }
    case "set-assembly": {
      const problem =
        operation.assembly === null
          ? null
          : assemblyProblem(operation.assembly);
      if (problem) {
        throw new DocumentError(`The assembly is wrong: ${problem}.`);
      }
      const { assembly: _assembly, ...rest } = document;
      return {
        document:
          operation.assembly === null
            ? rest
            : { ...rest, assembly: operation.assembly },
        inverse: { type: "set-assembly", assembly: document.assembly ?? null },
      };
    }
    case "set-style-reference": {
      const problem =
        operation.reference === null
          ? null
          : styleReferenceProblem(operation.reference);
      if (problem) {
        throw new DocumentError(`The style reference is wrong: ${problem}.`);
      }
      const { styleReference: _reference, ...rest } = document;
      return {
        document:
          operation.reference === null
            ? rest
            : { ...rest, styleReference: operation.reference },
        inverse: {
          type: "set-style-reference",
          reference: document.styleReference ?? null,
        },
      };
    }
    case "set-series": {
      const problem =
        operation.series === null ? null : seriesProblem(operation.series);
      if (problem) {
        throw new DocumentError(`The series is wrong: ${problem}.`);
      }
      const { series: _series, ...rest } = document;
      return {
        document:
          operation.series === null
            ? rest
            : { ...rest, series: operation.series },
        inverse: { type: "set-series", series: document.series ?? null },
      };
    }
    case "set-blank": {
      const problem =
        operation.blank === null ? null : documentBlankProblem(operation.blank);
      if (problem) {
        throw new DocumentError(`The blank is wrong: ${problem}.`);
      }
      const { blank: _blank, ...rest } = document;
      return {
        document:
          operation.blank === null ? rest : { ...rest, blank: operation.blank },
        inverse: { type: "set-blank", blank: document.blank ?? null },
      };
    }
    case "set-stock": {
      const problem =
        operation.stock === null ? null : documentStockProblem(operation.stock);
      if (problem) {
        throw new DocumentError(`The sheet of the stock is wrong: ${problem}.`);
      }
      const { stock: _stock, ...rest } = document;
      return {
        document:
          operation.stock === null ? rest : { ...rest, stock: operation.stock },
        inverse: { type: "set-stock", stock: document.stock ?? null },
      };
    }
    case "set-workflow": {
      const problem =
        operation.workflow === null
          ? null
          : workflowProblem(operation.workflow);
      if (problem) {
        throw new DocumentError(`The workflow is wrong: ${problem}.`);
      }
      const { workflow: _workflow, ...rest } = document;
      return {
        document:
          operation.workflow === null
            ? rest
            : { ...rest, workflow: operation.workflow },
        inverse: { type: "set-workflow", workflow: document.workflow ?? null },
      };
    }
    case "set-bed": {
      const problem = operation.bed === null ? null : bedProblem(operation.bed);
      if (problem) {
        throw new DocumentError(`The bed is wrong: ${problem}.`);
      }
      const { bed: _bed, ...rest } = document;
      return {
        document:
          operation.bed === null ? rest : { ...rest, bed: operation.bed },
        inverse: { type: "set-bed", bed: document.bed ?? null },
      };
    }
    case "set-check": {
      const problem =
        operation.check === null ? null : checkMarksProblem(operation.check);
      if (problem) {
        throw new DocumentError(
          `The marks of the check are wrong: ${problem}.`,
        );
      }
      const { check: _check, ...rest } = document;
      return {
        document:
          operation.check === null ? rest : { ...rest, check: operation.check },
        inverse: { type: "set-check", check: document.check ?? null },
      };
    }
    case "set-font": {
      const { family, font } = operation;
      const problem = font === null ? null : fontProblem(family, font);
      if (problem) {
        throw new DocumentError(`The font ${family} is wrong: ${problem}.`);
      }
      const fonts = { ...document.fonts };
      const before = own(fonts, family);
      if (font === null) {
        delete fonts[family];
      } else {
        put(fonts, family, font);
      }
      return {
        document: { ...document, fonts },
        inverse: { type: "set-font", family, font: before },
      };
    }
    case "set-parameter": {
      const { name, parameter } = operation;
      if (
        !NAME.test(name) ||
        (parameter !== null &&
          (typeof parameter !== "object" ||
            parameter.name !== name ||
            typeof parameter.expression !== "string"))
      ) {
        throw new DocumentError(
          `A parameter needs a name of letters, digits and underscores: ${name}.`,
        );
      }
      const parameters = { ...document.parameters };
      const before = own(parameters, name);
      if (parameter === null) {
        delete parameters[name];
      } else {
        put(parameters, name, parameter);
      }
      try {
        parameterValues(
          new Map(
            Object.values(parameters).map((each) => [
              each.name,
              each.expression,
            ]),
          ),
        );
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      return {
        document: { ...document, parameters },
        inverse: { type: "set-parameter", name, parameter: before },
      };
    }
    case "add-group": {
      const {
        id,
        name,
        box,
        topper,
        measures,
        weeding,
        folding,
        test,
        inlay,
        mechanism,
        jig,
        marks,
        piece,
      } = operation.group;
      if (!id || typeof name !== "string" || !name.trim()) {
        throw new DocumentError("A group needs an id and a name.");
      }
      const jigWrong = jig === undefined ? null : jigProblem(jig);
      if (jigWrong) {
        throw new DocumentError(
          `The jig of the group ${id} is wrong: ${jigWrong}.`,
        );
      }
      checkBox(id, box);
      checkFolding(id, folding);
      checkMechanism(id, mechanism);
      const inlayWrong = inlay === undefined ? null : inlayPartProblem(inlay);
      if (inlayWrong) {
        throw new DocumentError(
          `The inlay of the group ${id} is wrong: ${inlayWrong}.`,
        );
      }
      const pieceWrong = piece === undefined ? null : pieceProblem(piece);
      if (pieceWrong) {
        throw new DocumentError(
          `The piece of the group ${id} is wrong: ${pieceWrong}.`,
        );
      }
      const weedingWrong =
        weeding === undefined ? null : weedingProblem(weeding);
      if (weedingWrong) {
        throw new DocumentError(
          `The weeding of the group ${id} is wrong: ${weedingWrong}.`,
        );
      }
      checkTopper(id, topper);
      const testWrong = test === undefined ? null : materialTestProblem(test);
      if (testWrong) {
        throw new DocumentError(
          `The material test of the group ${id} is wrong: ${testWrong}.`,
        );
      }
      const marksWrong = marks === undefined ? null : alignMarksProblem(marks);
      if (marksWrong) {
        throw new DocumentError(
          `The alignment marks of the group ${id} are wrong: ${marksWrong}.`,
        );
      }
      if (
        measures !== undefined &&
        !(
          Array.isArray(measures) &&
          measures.every((each) => typeof each === "string")
        )
      ) {
        throw new DocumentError(`The group ${id} measures no list of objects.`);
      }
      if (
        // A draft gives a document with its groups, also one that has none (#regroup).
        Object.hasOwn(document.groups as Readonly<Record<Id, Group>>, id) ||
        Object.hasOwn(document.objects, id)
      ) {
        throw new DocumentError(
          `The document has a group or object ${id} already.`,
        );
      }
      return {
        document: {
          ...document,
          groups: {
            ...document.groups,
            [id]: {
              id,
              name,
              ...(box === undefined ? {} : { box }),
              ...(topper === undefined ? {} : { topper }),
              ...(measures === undefined ? {} : { measures }),
              ...(weeding === undefined ? {} : { weeding }),
              ...(folding === undefined ? {} : { folding }),
              ...(test === undefined ? {} : { test }),
              ...(inlay === undefined ? {} : { inlay }),
              ...(mechanism === undefined ? {} : { mechanism }),
              ...(jig === undefined ? {} : { jig }),
              ...(marks === undefined ? {} : { marks }),
              ...(piece === undefined ? {} : { piece }),
            },
          },
        },
        inverse: { type: "remove-group", id },
      };
    }
    case "update-group": {
      const group = groupOf(document, operation.id);
      const { patch } = operation;
      const name = "name" in patch ? patch.name : group.name;
      if (typeof name !== "string" || !name.trim()) {
        throw new DocumentError(`The group ${group.id} needs a name.`);
      }
      const box = "box" in patch ? patch.box : group.box;
      checkBox(group.id, box);
      const folding = "folding" in patch ? patch.folding : group.folding;
      checkFolding(group.id, folding);
      const topper = "topper" in patch ? patch.topper : group.topper;
      checkTopper(group.id, topper);
      const mechanism =
        "mechanism" in patch ? patch.mechanism : group.mechanism;
      checkMechanism(group.id, mechanism);
      const {
        box: _before,
        folding: _folded,
        topper: _was,
        mechanism: _had,
        ...plain
      } = group;
      return {
        document: {
          ...document,
          groups: {
            ...document.groups,
            [group.id]: {
              ...plain,
              name,
              ...(box === undefined ? {} : { box }),
              ...(folding === undefined ? {} : { folding }),
              ...(topper === undefined ? {} : { topper }),
              ...(mechanism === undefined ? {} : { mechanism }),
            },
          },
        },
        inverse: {
          type: "update-group",
          id: group.id,
          // The numbers of the box, the folding or the topper come back only where the
          // step changed them.
          patch: {
            name: group.name,
            ...("box" in patch ? { box: group.box } : {}),
            ...("folding" in patch ? { folding: group.folding } : {}),
            ...("topper" in patch ? { topper: group.topper } : {}),
            ...("mechanism" in patch ? { mechanism: group.mechanism } : {}),
          },
        },
      };
    }
    case "set-artboard": {
      checkArtboard(operation.artboard);
      return {
        document: { ...document, artboard: operation.artboard },
        inverse: { type: "set-artboard", artboard: document.artboard },
      };
    }
  }
}

/**
 * The place of an id in a list, looked for from both ends at once, or -1: a step mostly
 * takes objects away at an end, such as the undo of an add the newest first, which
 * then costs no search of the whole list.
 */
function placeOf(list: readonly Id[], id: Id): number {
  for (let front = 0, back = list.length - 1; front <= back; ) {
    if (list[front] === id) {
      return front;
    }
    if (list[back] === id) {
      return back;
    }
    front += 1;
    back -= 1;
  }
  return -1;
}

/** A document whose fields a draft sets while it works on its own copy. */
type Drafted = { -readonly [Key in keyof Document]: Document[Key] };

/** What a record has under a key of its own, never what Object.prototype has, as under "constructor". */
export function own<T>(record: Readonly<Record<string, T>>, key: string) {
  return Object.hasOwn(record, key) ? (record[key] as T) : null;
}

/**
 * Puts an object, a group, a font or a parameter into a record of them under its id or
 * its name. A plain assignment of "__proto__" would set the prototype of the record
 * rather than add an object, as the object literals of a whole document never do.
 */
export function put<T>(record: Record<Id, T>, id: Id, value: T) {
  Object.defineProperty(record, id, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

/**
 * A copy of a record of the objects in its order, by a loop over its ids: a spread of
 * a record of 10,000 objects took twice the time, about 8 ms of every step.
 */
function copied(
  objects: Readonly<Record<Id, DrawObject>>,
): Record<Id, DrawObject> {
  const copy: Record<Id, DrawObject> = {};
  for (const id of Object.keys(objects)) {
    const object = objects[id] as DrawObject;
    if (id === "__proto__") {
      put(copy, id, object);
    } else {
      copy[id] = object;
    }
  }
  return copy;
}

/**
 * A document that a run of operations changes in place, so that a step of thousands of
 * objects takes a time in their number rather than in its square: the records of the
 * objects and of the groups, the list of the layers and the list of each layer that the
 * run changes are copied once, at their first change, not at each operation. The document it
 * began with is never changed, nor one that it handed out; every object that the run
 * leaves as it was stays the same object. A step that grows operation by operation keeps
 * one of its own (running.ts).
 */
export class Draft {
  /** The document so far: while it changes, a shallow copy of the draft's own. */
  #document: Drafted;
  /** The document handed out last, or the one the draft began with, while nothing changed since. */
  #kept: Document | null;
  /** Whether the record of the objects is a copy of the draft's own. */
  #ownObjects = false;
  /** Whether the record of the groups is a copy of the draft's own. */
  #ownGroups = false;
  /** Whether the list of the layers is a copy of the draft's own. */
  #ownLayers = false;
  /** The layers that the draft copied, whose lists of objects it changes in place. */
  readonly #copied = new Set<Layer>();
  /** The record that the draft's own record of the objects was copied from. */
  #from: Objects | null = null;
  /** The ids put or taken away in the draft's own record since. */
  #changed = new Set<Id>();
  /** Whether an id took another place in the order than at the end since. */
  #reordered = false;
  /** How many objects each group holds, once a group was taken away. */
  #members: Map<Id, number> | null = null;

  constructor(document: Document) {
    this.#document = document;
    this.#kept = document;
  }

  /** The document so far for a look at it alone, as the next operation may change it in place. */
  get now(): Document {
    return this.#document;
  }

  /** The document as the operations so far left it, which the draft never changes again. */
  done(): Document {
    if (this.#kept === null && this.#ownObjects) {
      // The record handed out is never changed again: a change after copies it anew.
      derived(
        this.#document.objects,
        this.#from as Objects,
        this.#changed,
        this.#reordered,
      );
    }
    this.#kept ??= this.#document;
    return this.#kept;
  }

  /** Applies an operation and gives the one that undoes it, or throws a DocumentError. */
  apply(operation: Operation): Operation {
    switch (operation.type) {
      case "add-object":
        return this.#add(operation);
      case "remove-object":
        return this.#remove(operation);
      case "update-object":
        return this.#update(operation);
      case "move-object":
        return this.#move(operation);
      case "add-group":
      case "update-group":
        return this.#regroup(operation);
      case "remove-group":
        return this.#removeGroup(operation);
      default: {
        if (operation.type === "set-document") {
          const applied = applyWhole(this.done(), operation);
          this.#document = applied.document;
          this.#kept = applied.document;
          this.#members = null;
          return applied.inverse;
        }
        // Any other leaves the record of the objects as it is, and its inverse keeps
        // neither that nor a layer that holds any, so that the draft goes on with its own
        // copies: a step that adds hundreds of layers, each with its objects, copied all
        // objects of the drawing after each of them.
        this.#thaw();
        const applied = applyWhole(this.#document, operation);
        this.#document = applied.document;
        return applied.inverse;
      }
    }
  }

  /**
   * Changes one group alone, so that the draft keeps its own copies of the objects and
   * the layers: a step that adds hundreds of groups, each with its objects, copied the
   * record of all objects again after each of them, and that of the groups too.
   */
  #regroup(
    operation: Extract<Operation, { type: "add-group" | "update-group" }>,
  ): Operation {
    const { id } = operation.type === "add-group" ? operation.group : operation;
    const all = this.#document.groups ?? {};
    // The document with the group of the id alone, where it has one.
    const applied = applyWhole(
      {
        ...this.#document,
        groups: Object.hasOwn(all, id) ? { [id]: all[id] as Group } : {},
      },
      operation,
    );
    put(this.#groups(), id, applied.document.groups?.[id] as Group);
    return applied.inverse;
  }

  #removeGroup(
    operation: Extract<Operation, { type: "remove-group" }>,
  ): Operation {
    const group = groupOf(this.#document, operation.id);
    const members = this.#membersOf(group.id);
    if (members > 0) {
      throw new DocumentError(
        `The group ${group.id} holds ${members} object(s); take them out first.`,
      );
    }
    delete this.#groups()[group.id];
    return { type: "add-group", group };
  }

  /**
   * How many objects a group holds, counted for all groups at the first that the run
   * takes away: a look through all objects for each group took the step that ungroups a
   * drawing of 10,000 objects seconds.
   */
  #membersOf(group: Id): number {
    if (!this.#members) {
      this.#members = new Map();
      for (const object of Object.values(this.#document.objects)) {
        this.#counted(object, 1);
      }
    }
    return this.#members.get(group) ?? 0;
  }

  /** Counts an object that comes to its group or leaves it, once the groups are counted. */
  #counted(object: DrawObject | undefined, by: 1 | -1): void {
    if (this.#members && object?.group) {
      const count = this.#members.get(object.group) ?? 0;
      this.#members.set(object.group, count + by);
    }
  }

  /** Starts a copy of the draft's own once it changes a document that it handed out. */
  #thaw(): void {
    if (this.#kept !== null) {
      this.#document = { ...this.#kept };
      this.#kept = null;
      this.#ownObjects = false;
      this.#ownGroups = false;
      this.#ownLayers = false;
      this.#copied.clear();
    }
  }

  /** The record of the objects, as the draft's own copy, which it changes in place. */
  #objects(): Record<Id, DrawObject> {
    this.#thaw();
    if (!this.#ownObjects) {
      this.#from = this.#document.objects;
      this.#changed = new Set();
      this.#reordered = false;
      this.#document.objects = copied(this.#document.objects);
      this.#ownObjects = true;
    }
    return this.#document.objects as Record<Id, DrawObject>;
  }

  /** The record of the groups, as the draft's own copy, which it changes in place. */
  #groups(): Record<Id, Group> {
    this.#thaw();
    if (!this.#ownGroups) {
      this.#document.groups = { ...this.#document.groups };
      this.#ownGroups = true;
    }
    return this.#document.groups as Record<Id, Group>;
  }

  /** Puts an object into the draft's own record. */
  #put(object: DrawObject): void {
    const objects = this.#objects();
    // One that was there and is added again, or an id of a number, stands elsewhere
    // than at the end.
    if (
      !Object.hasOwn(objects, object.id) &&
      (this.#changed.has(object.id) || aheadInOrder(object.id))
    ) {
      this.#reordered = true;
    }
    this.#changed.add(object.id);
    this.#counted(
      Object.hasOwn(objects, object.id) ? objects[object.id] : undefined,
      -1,
    );
    this.#counted(object, 1);
    put(objects, object.id, object);
  }

  /** The list of the objects of the layer at a place, as the draft's own copy. */
  #objectsOn(at: number): Id[] {
    this.#thaw();
    if (!this.#ownLayers) {
      this.#document.layers = [...this.#document.layers];
      this.#ownLayers = true;
    }
    const layers = this.#document.layers as Layer[];
    let layer = layers[at] as Layer;
    if (!this.#copied.has(layer)) {
      layer = { ...layer, objects: [...layer.objects] };
      layers[at] = layer;
      this.#copied.add(layer);
    }
    return layer.objects as Id[];
  }

  /**
   * Where the object of an id lies: the place of its layer and its own place there. A
   * document names each object on one layer once, as its operations and its check keep
   * it, so the place is the same from whichever end it is looked for.
   */
  #holding(id: Id): [number, number] {
    const layers = this.#document.layers;
    for (let at = 0; at < layers.length; at += 1) {
      const index = placeOf((layers[at] as Layer).objects, id);
      if (index !== -1) {
        return [at, index];
      }
    }
    throw new DocumentError(`No layer holds the object ${id}.`);
  }

  #add(operation: Extract<Operation, { type: "add-object" }>): Operation {
    const { object } = operation;
    checkObject(object);
    checkGroupOf(this.#document, object);
    if (Object.hasOwn(this.#document.objects, object.id)) {
      throw new DocumentError(
        `The document has an object ${object.id} already.`,
      );
    }
    const layer = layerOf(this.#document, operation.layer);
    checkIndex(
      operation.index,
      layer.objects.length,
      `the object ${object.id}`,
    );
    this.#objectsOn(this.#document.layers.indexOf(layer)).splice(
      operation.index,
      0,
      object.id,
    );
    this.#put(object);
    return { type: "remove-object", id: object.id };
  }

  #remove(operation: Extract<Operation, { type: "remove-object" }>): Operation {
    const object = objectOf(this.#document, operation.id);
    const [at, index] = this.#holding(operation.id);
    const layer = (this.#document.layers[at] as Layer).id;
    this.#objectsOn(at).splice(index, 1);
    const objects = this.#objects();
    this.#changed.add(operation.id);
    this.#counted(object, -1);
    delete objects[operation.id];
    return { type: "add-object", object, layer, index };
  }

  #update(operation: Extract<Operation, { type: "update-object" }>): Operation {
    const object = objectOf(this.#document, operation.id);
    const forbidden = Object.keys(operation.patch).filter(
      (key) => key === "id" || key === "kind",
    );
    if (forbidden.length > 0) {
      throw new DocumentError(
        `An update of the object ${object.id} can't change its ${forbidden.join(" or ")}.`,
      );
    }
    // A group is the one key that an object may lack and still take.
    const unknown = Object.keys(operation.patch).filter(
      (key) =>
        !(key in object) &&
        key !== "group" &&
        key !== "locked" &&
        key !== "helper" &&
        key !== "reserved" &&
        key !== "variant" &&
        key !== "tabs" &&
        key !== "crystal" &&
        key !== "formulas" &&
        key !== "follows" &&
        key !== "centres" &&
        !((key === "along" || key === "arcFrom") && object.kind === "text") &&
        !(
          (key === "generator" ||
            key === "constraints" ||
            key === "lettering") &&
          object.kind === "path"
        ) &&
        !(
          (key === "original" ||
            key === "raster" ||
            key === "clip" ||
            key === "passes" ||
            key === "unscaled" ||
            key === "bleed" ||
            key === "wraps" ||
            key === "model") &&
          object.kind === "image"
        ) &&
        !(
          (key === "letterSpacing" ||
            key === "lineHeight" ||
            key === "align" ||
            key === "arc") &&
          object.kind === "text"
        ),
    );
    if (unknown.length > 0) {
      throw new DocumentError(
        `An object of the kind ${object.kind} has no ${unknown.join(", ")}.`,
      );
    }
    // A picture kept at 500 pixels per inch whose pixels a step changes, as a crop or
    // a background made clear, keeps those pixels as the ones it is made from.
    const patch = keptPixels(object, operation.patch);
    const updated = { ...object, ...patch } as DrawObject;
    checkObject(updated, object);
    checkGroupOf(this.#document, updated);
    this.#put(updated);
    return {
      type: "update-object",
      id: object.id,
      patch: previous(object, patch),
    };
  }

  #move(operation: Extract<Operation, { type: "move-object" }>): Operation {
    objectOf(this.#document, operation.id);
    const [from, index] = this.#holding(operation.id);
    const to = this.#document.layers.indexOf(
      layerOf(this.#document, operation.layer),
    );
    const source = this.#document.layers[from] as Layer;
    // On its own layer, the object leaves its place before it takes the new one.
    const room =
      (this.#document.layers[to] as Layer).objects.length -
      (to === from ? 1 : 0);
    checkIndex(operation.index, room, `the object ${operation.id}`);
    this.#objectsOn(from).splice(index, 1);
    this.#objectsOn(to).splice(operation.index, 0, operation.id);
    return {
      type: "move-object",
      id: operation.id,
      layer: source.id,
      index,
    };
  }
}

/** Applies an operation, or throws a DocumentError and changes nothing. */
export function apply(document: Document, operation: Operation): Applied {
  const draft = new Draft(document);
  const inverse = draft.apply(operation);
  return { document: draft.done(), inverse };
}

/**
 * Applies the operations one after the other: all of them, or none, as one step.
 * The inverses come in the order that undoes them. The time grows with the number of
 * the operations, not with its square: one draft takes them all.
 */
export function applyAll(
  document: Document,
  operations: readonly Operation[],
): { document: Document; inverses: Operation[] } {
  const draft = new Draft(document);
  const inverses = operations.map((operation) => draft.apply(operation));
  inverses.reverse();
  return { document: draft.done(), inverses };
}
