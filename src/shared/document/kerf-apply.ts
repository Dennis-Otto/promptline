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
 * their own, as the check of their fit reads it there (fit.ts). Before the first large
 * cut of a material whose kerf nobody measured, the check of the chat offers a kerf test
 * (kerfTestHint). Plain functions, so that the window and the chat do it alike.
 */
import { boxPanels, keptBox } from "./box.ts";
import { chosenMaterial } from "./material-library.ts";
import type { Material } from "./materials.ts";
import {
  keptMechanism,
  type Mechanism,
  mechanismParts,
  mechanismRefusal,
} from "./mechanism.ts";
import type { Document, DrawObject, Group, Id } from "./model.ts";
import { apply, type Operation } from "./operations.ts";
import { parameterEdit } from "./parametric.ts";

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
 * drew them (changed), or its numbers don't take the new kerf (refused), with why.
 */
export interface KerfLeft {
  readonly kind: Exclude<KerfKind, "layer">;
  readonly id: string;
  readonly name: string;
  readonly reason: "changed" | "refused";
  readonly why: string;
}

/** The step that brings a design to a kerf, what it changes and what stays. */
export interface KerfPlan {
  readonly kerf: number;
  readonly label: string;
  readonly operations: Operation[];
  readonly changes: readonly KerfChange[];
  readonly left: readonly KerfLeft[];
}

/** The names of a parameter that is the kerf, in English and in German. */
const KERF_NAME = /^(kerf|fuge)$/i;

/** A plain number of mm, as a parameter's own kerf is. */
const NUMBER = /^\d+(?:\.\d+)?$/;

/** The paths of a group in the order of the layers, which is the order its numbers drew them in. */
function groupPaths(document: Document, group: Id): { id: Id; d: string }[] {
  return document.layers.flatMap((layer) =>
    layer.objects.flatMap((id) => {
      const object = document.objects[id] as DrawObject;
      return object.group === group && object.kind === "path"
        ? [{ id, d: object.d }]
        : [];
    }),
  );
}

/** The path data that the numbers of a kit draw, each part's outline and then its marks. */
function kitPaths(m: Mechanism): string[] {
  return mechanismParts(m).flatMap((part) =>
    part.marks ? [part.d, part.marks] : [part.d],
  );
}

/** The numbers of a group with another kerf, without one for none. */
function withKerf<T extends { readonly kerf?: number | undefined }>(
  numbers: T,
  kerf: number,
): T {
  return { ...numbers, kerf: kerf > 0 ? kerf : undefined };
}

/** Whether a group is a material test or an inlay, whose layers keep their own kerf. */
const keepsItsOwn = (group: Group | undefined) =>
  !!(group?.test || group?.inlay);

/**
 * The step that brings the design to a kerf, in mm, 0 for none: the boxes and the kits
 * that make up for a kerf of their own drawn again with it, the layers to cut with a
 * kerf and a parameter named kerf set to it; operations none where nothing changes.
 * The caller makes sure that the kerf is that of the design's material.
 */
export function kerfPlan(document: Document, kerf: number): KerfPlan {
  let running = document;
  const operations: Operation[] = [];
  const run = (operation: Operation) => {
    running = apply(running, operation).document;
    operations.push(operation);
  };
  const changes: KerfChange[] = [];
  const left: KerfLeft[] = [];
  // The paths of a group as its numbers drew them, then as the new kerf draws them.
  const redraw = (
    group: Group,
    kind: "box" | "mechanism",
    from: number,
    drawn: readonly string[],
    next: () => { patch: Partial<Group>; paths: readonly string[] } | string,
  ) => {
    const members = groupPaths(document, group.id);
    // A group whose parts were all deleted has nothing to draw.
    if (members.length === 0) {
      return;
    }
    if (
      members.length !== drawn.length ||
      members.some((member, at) => member.d !== drawn[at])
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
    const made = next();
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
    run({ type: "update-group", id: group.id, patch: made.patch });
    // Each where it lies, as nesting may have turned it: only its outline grows.
    members.forEach((member, at) => {
      run({
        type: "update-object",
        id: member.id,
        patch: { d: made.paths[at] as string },
      });
    });
    changes.push({ kind, id: group.id, name: group.name, from, to: kerf });
  };
  for (const group of Object.values(document.groups ?? {})) {
    const box = group.box;
    const kit = group.mechanism;
    if (box && (box.kerf ?? 0) > 0 && box.kerf !== kerf) {
      const size = keptBox(withKerf(box, kerf));
      redraw(
        group,
        "box",
        box.kerf as number,
        boxPanels(box).map((panel) => panel.d),
        () => ({
          patch: { box: size },
          paths: boxPanels(size).map((panel) => panel.d),
        }),
      );
    } else if (kit && (kit.kerf ?? 0) > 0 && kit.kerf !== kerf) {
      const m = keptMechanism(withKerf(kit, kerf));
      redraw(group, "mechanism", kit.kerf as number, kitPaths(kit), () => {
        const refusal = mechanismRefusal(m);
        return refusal ?? { patch: { mechanism: m }, paths: kitPaths(m) };
      });
    }
  }
  // The layers of a test or of an inlay keep theirs: a kerf test is cut without one,
  // and the inserts of an inlay are of another material.
  const own = new Set(
    document.layers
      .filter((layer) =>
        layer.objects.some((id) =>
          keepsItsOwn(document.groups?.[document.objects[id]?.group ?? ""]),
        ),
      )
      .map((layer) => layer.id),
  );
  for (const layer of document.layers) {
    const before = layer.kerf ?? 0;
    if (
      layer.process === "cut" &&
      before > 0 &&
      before !== kerf &&
      !own.has(layer.id)
    ) {
      run({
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
  for (const parameter of Object.values(document.parameters ?? {})) {
    // Only a kerf of its own, a number; a formula of others follows them.
    const before = Number(parameter.expression);
    if (
      !KERF_NAME.test(parameter.name) ||
      !NUMBER.test(parameter.expression.trim()) ||
      before === kerf
    ) {
      continue;
    }
    const made = parameterEdit(running, parameter.name, String(kerf));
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
      run(operation);
    }
    changes.push({
      kind: "parameter",
      id: parameter.name,
      name: parameter.name,
      from: before,
      to: kerf,
    });
  }
  return {
    kerf,
    label: `Apply the kerf of ${kerf} mm to the design`,
    operations,
    changes,
    left,
  };
}

/**
 * The groups and the objects of a design whose fit the kerf decides, each once by its
 * group where it has one: boxes, kits of add_mechanism and inlays, dovetails and
 * T-slots, and the parts of its 3D assembly, which slots, tabs and pins join.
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
 * cut and nobody measured its kerf, and parts of the design fit by it, such as a box, a
 * kit or a press fit; null elsewhere. Only an offer, never a refusal.
 */
export function kerfTestHint(
  document: Document,
  library: readonly Material[],
): KerfTestHint | null {
  const material = chosenMaterial(document, library)?.material;
  const parts = kerfFits(document);
  if (!material?.laser.cut || material.kerfMeasured || parts.length === 0) {
    return null;
  }
  const name = material.name.en;
  const named = parts
    .slice(0, NAMED)
    .map((id) => document.groups?.[id]?.name ?? document.objects[id]?.name)
    .join(", ");
  const test = Object.values(document.groups ?? {}).find(
    (group) =>
      group.test?.kind === "kerf" &&
      (group.test.material?.id ?? material.id) === material.id,
  );
  const estimate = material.kerf ? `, ${material.kerf} mm,` : "";
  const what = `The kerf of ${name}${estimate} is an estimate that nobody measured yet, and ${parts.length === 1 ? "1 part of this design fits" : `${parts.length} parts of this design fit`} by it (${named}${parts.length > NAMED ? ", …" : ""}).`;
  const then =
    "update_material keeps the kerf of the slot that fits, and apply_kerf brings the design to it. Only an offer: where the user doesn't want one, go on.";
  return {
    material: material.id,
    name,
    ...(material.kerf ? { kerf: material.kerf } : {}),
    parts,
    ...(test ? { test: test.id } : {}),
    hint: test
      ? `${what} The drawing holds a kerf test of it, ${test.name}: before the large cut, offer the user to cut it first and name the narrowest slot that holds the tab; ${then}`
      : `${what} Before the first large cut, offer the user a kerf test of it to cut first, with make_kerf_test: the narrowest slot that holds the tab tells the kerf; ${then}`,
  };
}
