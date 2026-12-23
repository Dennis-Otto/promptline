/**
 * The measured kerf of a material for the whole design, as the user goes: test the fit
 * before the big cut, then everything fits. Once a kerf test tells the kerf of the
 * drawing's material, each box with finger joints and each kit of hinges, latches and
 * locks that makes up for a kerf of its own in its outlines is drawn again from its
 * numbers with it, each panel and part where it lies; each layer to cut whose export
 * makes up for a kerf takes it, and so does a parameter named kerf; all of it one step,
 * which undo takes back. A group whose paths were changed since its numbers drew them
 * stays as it is, and so does one whose numbers don't take the kerf, each with why; so
 * do the kerf tests and the inlays, whose pockets and inserts keep no numbers to draw
 * from. The pins and the holes of a press fit then take the new kerf of their groups on
 * their own, as the check of their fit reads it there (fit.ts). The kerf is that of the
 * module that runs the layer of each part, as each module of the X1 burns away another
 * width. Before the first large
 * cut of a material whose kerf nobody measured, the check of the chat offers a kerf test
 * (kerfTestHint). Plain functions, so that the window and the chat do it alike.
 */
import { boxPanels, boxRefusal, keptBox } from "./box.ts";
import { type Drawn, drawnMembers } from "./drawn-order.ts";
import { kerfTestModule } from "./kerf-test.ts";
import { chosenMaterial } from "./material-library.ts";
import {
  DEFAULT_MODULE,
  DEFAULT_MODULES,
  kerfMeasuredOn,
  type LaserModule,
  type Material,
  MODULE_NAMES,
  materialKerf,
  moduleOf,
  ownLayers,
  type ProcessModules,
} from "./materials.ts";
import { keptMechanism, kitPaths, mechanismRefusal } from "./mechanism.ts";
import type { Document, Group, Id, Layer } from "./model.ts";
import type { Operation } from "./operations.ts";
import { parameterEdit } from "./parametric.ts";
import { running } from "./running.ts";

/** What takes the kerf: a box, a kit of add_mechanism, a layer to cut or a parameter. */
export type KerfKind = "box" | "mechanism" | "layer" | "parameter";

/** A part of the design that takes the new kerf, and the kerf that it had. */
export interface KerfChange {
  readonly kind: KerfKind;
  /** The id of the group or of the layer, or the name of the parameter. */
  readonly id: string;
  readonly name: string;
  readonly from: number;
  readonly to: number;
}

/**
 * A part of the design that keeps its kerf: its paths were changed since its numbers
 * drew them (changed), its numbers don't take the new kerf (refused), or it is the pocket
 * of an inlay (inlay) or the pieces of a part that was split (piece), which keep no numbers
 * to draw them from, with why.
 */
export interface KerfLeft {
  readonly kind: Exclude<KerfKind, "layer"> | "inlay" | "piece";
  readonly id: string;
  readonly name: string;
  readonly reason: "changed" | "refused" | "inlay" | "piece";
  readonly why: string;
}

/**
 * The kerf that a layer to cut takes, in mm, 0 for none; null leaves the layer and its
 * parts as they are. The layer is null for a parameter, which belongs to none.
 */
export type KerfOf = (layer: Pick<Layer, "module"> | null) => number | null;

/**
 * The kerf of a material for each layer to cut, by the module that runs it; with
 * `measured`, null where nobody measured it for that module.
 */
export function kerfOfMaterial(
  material: Material,
  modules: ProcessModules,
  measured = false,
): KerfOf {
  return (layer) => {
    const module = moduleOf({ process: "cut", module: layer?.module }, modules);
    return measured && !kerfMeasuredOn(material, module)
      ? null
      : (materialKerf(material, module) ?? 0);
  };
}

/** The step that brings a design to a kerf, what it changes and what stays. */
export interface KerfPlan {
  /** The kerf, or that of each module of the X1 where the changes take several, the least first. */
  readonly kerfs: readonly number[];
  readonly label: string;
  readonly operations: Operation[];
  readonly changes: readonly KerfChange[];
  readonly left: readonly KerfLeft[];
}

/** The names of a parameter that is the kerf, in English and in German. */
const KERF_NAME = /^(kerf|fuge)$/i;

/** A plain number of mm, as a parameter's own kerf is. */
const NUMBER = /^\d+(?:\.\d+)?$/;

/** The numbers of a group with another kerf, without one for none. */
function withKerf<T extends { readonly kerf?: number | undefined }>(
  numbers: T,
  kerf: number,
): T {
  return { ...numbers, kerf: kerf > 0 ? kerf : undefined };
}

/**
 * The step that brings the design to a kerf, in mm, 0 for none: the boxes and the kits
 * that make up for a kerf of their own drawn again with it, the layers to cut with a
 * kerf and a parameter named kerf set to it; operations none where nothing changes. One
 * kerf for all of them, or the one of each layer, such as that of the material for the
 * module that runs it (kerfOfMaterial). The caller makes sure that the kerf is that of
 * the design's material.
 */
export function kerfPlan(document: Document, given: number | KerfOf): KerfPlan {
  const kerfOf: KerfOf = typeof given === "number" ? () => given : given;
  const layerOf = new Map<Id, Layer>();
  for (const layer of document.layers) {
    for (const id of layer.objects) {
      layerOf.set(id, layer);
    }
  }
  const steps = running(document);
  const changes: KerfChange[] = [];
  const left: KerfLeft[] = [];
  // The paths of a group as its numbers drew them, then as the new kerf draws them.
  const redraw = (
    group: Group,
    kind: "box" | "mechanism",
    from: number,
    drawn: readonly Drawn[],
    next: (
      kerf: number,
    ) => { patch: Partial<Group>; paths: readonly Drawn[] } | string,
  ) => {
    const members = drawnMembers(document, group.id, drawn);
    // A group whose parts were all deleted has nothing to draw. Its parts share the
    // layer to cut that they were drawn on; the first says it where they were moved apart.
    const first = members[0];
    const kerf = first ? kerfOf(layerOf.get(first.id) as Layer) : null;
    if (kerf === null || kerf === from) {
      return;
    }
    if (
      members.length !== drawn.length ||
      members.some((member, at) => member.d !== drawn[at]?.d)
    ) {
      left.push({
        kind,
        id: group.id,
        name: group.name,
        reason: "changed",
        why: `its paths were changed since its numbers drew them; ${kind === "box" ? "update_box" : "update_mechanism"} draws them again from its numbers, which takes those changes back`,
      });
      return;
    }
    const made = next(kerf);
    if (typeof made === "string") {
      left.push({
        kind,
        id: group.id,
        name: group.name,
        reason: "refused",
        why: made,
      });
      return;
    }
    steps.run({ type: "update-group", id: group.id, patch: made.patch });
    // Each where it lies, as nesting may have turned it: only its outline grows.
    members.forEach((member, at) => {
      steps.run({
        type: "update-object",
        id: member.id,
        patch: { d: (made.paths[at] as Drawn).d },
      });
    });
    changes.push({ kind, id: group.id, name: group.name, from, to: kerf });
  };
  /** The kerf of the layer that the first object of a group lies on; null for an empty group. */
  const kerfWithin = (group: Group) => {
    const first = Object.values(document.objects).find(
      (object) => object.group === group.id,
    );
    return first ? kerfOf(layerOf.get(first.id) as Layer) : null;
  };
  for (const group of Object.values(document.groups ?? {})) {
    const box = group.box;
    const kit = group.mechanism;
    if (box && (box.kerf ?? 0) > 0) {
      redraw(group, "box", box.kerf as number, boxPanels(box), (kerf) => {
        const size = keptBox(withKerf(box, kerf));
        return (
          boxRefusal(size) ?? { patch: { box: size }, paths: boxPanels(size) }
        );
      });
    } else if (kit && (kit.kerf ?? 0) > 0) {
      redraw(group, "mechanism", kit.kerf as number, kitPaths(kit), (kerf) => {
        const m = keptMechanism(withKerf(kit, kerf));
        const refusal = mechanismRefusal(m);
        return refusal ?? { patch: { mechanism: m }, paths: kitPaths(m) };
      });
    } else if (group.piece?.number === 1 && group.piece.kerf > 0) {
      // The first piece stands for all of them.
      const { of, count, kerf: own } = group.piece;
      const kerf = kerfWithin(group);
      if (kerf !== null && kerf !== own) {
        left.push({
          kind: "piece",
          id: group.id,
          name: of,
          reason: "piece",
          why: `the seams of its ${count} pieces make up for ${own} mm and keep no numbers to draw them from again; undo the split and split it anew with the kerf of now where they have to fit`,
        });
      }
    } else if (group.inlay?.part === "pocket" && group.inlay.kerf > 0) {
      const kerf = kerfWithin(group);
      if (kerf !== null && kerf !== group.inlay.kerf) {
        left.push({
          kind: "inlay",
          id: group.id,
          name: group.name,
          reason: "inlay",
          why: `its outline makes up for ${group.inlay.kerf} mm and keeps no numbers to draw it from again; make the inlay anew with the kerf of now where its insert has to fit`,
        });
      }
    }
  }
  // The layers of a test or of an inlay keep theirs: a kerf test is cut without one,
  // and the inserts of an inlay are of another material.
  const own = ownLayers(document);
  for (const layer of document.layers) {
    const before = layer.kerf ?? 0;
    const kerf = kerfOf(layer);
    if (
      layer.process === "cut" &&
      before > 0 &&
      kerf !== null &&
      before !== kerf &&
      !own.has(layer.id)
    ) {
      steps.run({
        type: "update-layer",
        id: layer.id,
        patch: { kerf: kerf > 0 ? kerf : undefined },
      });
      changes.push({
        kind: "layer",
        id: layer.id,
        name: layer.name,
        from: before,
        to: kerf,
      });
    }
  }
  const kerf = kerfOf(null);
  for (const parameter of Object.values(document.parameters ?? {})) {
    // Only a kerf of its own, a number; a formula of others follows them.
    const before = Number(parameter.expression);
    if (
      kerf === null ||
      !KERF_NAME.test(parameter.name) ||
      !NUMBER.test(parameter.expression.trim()) ||
      before === kerf
    ) {
      continue;
    }
    const made = parameterEdit(steps.document(), parameter.name, String(kerf));
    if (typeof made === "string") {
      left.push({
        kind: "parameter",
        id: parameter.name,
        name: parameter.name,
        reason: "refused",
        why: made,
      });
      continue;
    }
    // Never null: the kerf differs from the number that the parameter is.
    for (const operation of (made as { operations: Operation[] }).operations) {
      steps.run(operation);
    }
    changes.push({
      kind: "parameter",
      id: parameter.name,
      name: parameter.name,
      from: before,
      to: kerf,
    });
  }
  const kerfs =
    typeof given === "number"
      ? [given]
      : [...new Set(changes.map((change) => change.to))].sort((a, b) => a - b);
  return {
    kerfs,
    label: `Apply the kerf of ${kerfs.join(" and ")} mm to the design`,
    operations: steps.operations,
    changes,
    left,
  };
}

/**
 * The groups and the objects of a design whose fit the kerf decides, each once by its
 * group where it has one: boxes, kits of add_mechanism and inlays, the pieces of a part
 * that was split, dovetails and T-slots, and the parts of its 3D assembly, which slots, tabs and pins join.
 */
export function kerfFits(document: Document): Id[] {
  const ids = new Set<Id>();
  const of = (id: Id) => document.objects[id]?.group ?? id;
  for (const object of Object.values(document.objects)) {
    const group = document.groups?.[object.group ?? ""];
    const type = object.kind === "path" ? object.generator?.type : undefined;
    if (
      group?.box ||
      group?.mechanism ||
      group?.inlay ||
      (group?.piece && group.piece.joint !== "straight") ||
      type === "dovetail" ||
      type === "tslot"
    ) {
      ids.add(of(object.id));
    }
  }
  for (const id of Object.keys(document.assembly?.parts ?? {})) {
    ids.add(of(id));
  }
  return [...ids];
}

/** What the check of the chat says where a design waits for the kerf of its material. */
export interface KerfTestHint {
  /** The material of the drawing, by its id and name. */
  readonly material: string;
  readonly name: string;
  /** The module of the X1 that cuts the parts and whose kerf nobody measured, for make_kerf_test. */
  readonly module: LaserModule;
  /** The kerf that it has as an estimate, in mm; none where it has none. */
  readonly kerf?: number;
  /** The groups and the objects whose fit the kerf decides. */
  readonly parts: readonly Id[];
  /** A kerf test of the material that the drawing holds already, to cut first. */
  readonly test?: Id;
  readonly hint: string;
}

/** The most names of parts that the hint says. */
const NAMED = 3;

/**
 * The offer of a kerf test before the first large cut: where the drawing's material is
 * cut and nobody measured its kerf for the module that cuts it, and parts of the design
 * fit by it, such as a box, a kit or a press fit; null elsewhere. Only an offer, never a
 * refusal.
 */
export function kerfTestHint(
  document: Document,
  library: readonly Material[],
  modules: ProcessModules = DEFAULT_MODULES,
): KerfTestHint | null {
  const material = chosenMaterial(document, library)?.material;
  const parts = kerfFits(document);
  if (!material?.laser.cut || parts.length === 0) {
    return null;
  }
  // The module that cuts each part, by the layer that it, or a member of it, lies on.
  const fits = new Set(parts);
  const cutBy = document.layers.flatMap((layer) =>
    layer.process === "cut" &&
    layer.objects.some(
      (id) => fits.has(id) || fits.has(document.objects[id]?.group ?? ""),
    )
      ? [moduleOf(layer, modules)]
      : [],
  );
  const module = (cutBy.length > 0 ? cutBy : [modules.cut]).find(
    (each) => !kerfMeasuredOn(material, each),
  );
  if (!module) {
    return null;
  }
  const kerf = materialKerf(material, module);
  const name =
    material.name.en +
    (module === DEFAULT_MODULE && !material.kerfs
      ? ""
      : ` on the ${MODULE_NAMES[module]}`);
  const named = parts
    .slice(0, NAMED)
    .map((id) => document.groups?.[id]?.name ?? document.objects[id]?.name)
    .join(", ");
  const test = Object.values(document.groups ?? {}).find(
    (group) =>
      group.test?.kind === "kerf" &&
      (group.test.material?.id ?? material.id) === material.id &&
      kerfTestModule(document, group.id, modules) === module,
  );
  const estimate = kerf ? `, ${kerf} mm,` : "";
  const what = `The kerf of ${name}${estimate} is an estimate that nobody measured yet, and ${parts.length === 1 ? "1 part of this design fits" : `${parts.length} parts of this design fit`} by it (${named}${parts.length > NAMED ? ", …" : ""}).`;
  const then =
    "update_material keeps the kerf of the slot that fits, and apply_kerf brings the design to it. Only an offer: where the user doesn't want one, go on.";
  return {
    material: material.id,
    name: material.name.en,
    module,
    ...(kerf ? { kerf } : {}),
    parts,
    ...(test ? { test: test.id } : {}),
    hint: test
      ? `${what} The drawing holds a kerf test of it, ${test.name}: before the large cut, offer the user to cut it first and name the narrowest slot that holds the tab; ${then}`
      : `${what} Before the first large cut, offer the user a kerf test of it to cut first, with make_kerf_test: the narrowest slot that holds the tab tells the kerf; ${then}`,
  };
}
