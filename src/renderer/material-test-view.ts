/**
 * What the inspector shows of a material test that is selected, once it is lasered. Of a
 * grid: the cell last clicked, with its values, and Save as Preset…, which keeps them as
 * a preset of the material that the grid tests. Of a kerf test: the number of each slot
 * as a button that keeps it as the kerf of the material on the module of the X1 that
 * cut the test, the kerf it has there now pressed;
 * a slot of no kerf keeps none. Once the kerf is measured, the design of that material
 * takes it at a click as well: Apply to the design.
 * The material is the test's, else the drawing's. Plain functions, for the tests.
 */
import {
  type KerfPlan,
  kerfOfMaterial,
  kerfPlan,
} from "../shared/document/kerf-apply.ts";
import { kerfTestModule } from "../shared/document/kerf-test.ts";
import { documentMaterial } from "../shared/document/look.ts";
import { chosenMaterial } from "../shared/document/material-library.ts";
import type { MaterialTest } from "../shared/document/material-test.ts";
import {
  DEFAULT_MODULES,
  type Material,
  MODULE_NAMES,
  materialKerf,
  type ProcessModules,
} from "../shared/document/materials.ts";
import type { Document, Id } from "../shared/document/model.ts";
import { selectedTest, testCellOf } from "../shared/document/test-grid.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import type { Action, Inspection } from "./inspector.ts";

/**
 * The material that a test keeps its results for: its own, else the drawing's, named in
 * the user's language, or as the test names it where the library lacks it.
 */
export function testMaterial(
  document: Document,
  test: MaterialTest,
  materials: readonly Material[],
  locale: Locale = "en",
): { readonly material: Material | null; readonly name: string | null } {
  if (test.material) {
    const material =
      materials.find((each) => each.id === test.material?.id) ?? null;
    return {
      material,
      name: material?.name[locale] ?? test.material.name,
    };
  }
  const chosen = chosenMaterial(document, materials, locale);
  return { material: chosen?.material ?? null, name: chosen?.name ?? null };
}

/** What the window offers of a measured kerf: the step, the name of its button and what it changes. */
export interface KerfOffer {
  readonly plan: KerfPlan;
  readonly kerf: string;
  readonly label: string;
  readonly detail: string;
}

/**
 * The offer to bring the design to the measured kerf of a material: the boxes, the kits
 * and the layers to cut of the drawing, where it is of that material, each change from
 * its kerf to the one of the module that cuts it and what stays; null where nobody
 * measured the kerf, the drawing is of another material, or nothing changes.
 */
export function kerfOffer(
  document: Document,
  material: Material,
  locale: Locale = "en",
  modules: ProcessModules = DEFAULT_MODULES,
): KerfOffer | null {
  if (documentMaterial(document) !== material.id) {
    return null;
  }
  const plan = kerfPlan(document, kerfOfMaterial(material, modules, true));
  if (plan.changes.length === 0) {
    return null;
  }
  // The parts are the boxes and the kits; the layers and the parameters only follow.
  const count = plan.changes.filter(
    (change) => change.kind === "box" || change.kind === "mechanism",
  ).length;
  const text = textOf(locale);
  const mm = (kerf: number) => `${formatNumber(locale, kerf)} mm`;
  const changes = plan.changes.map((change) =>
    text(
      change.kind === "layer" || change.kind === "parameter"
        ? `kerfApply.${change.kind}`
        : "kerfApply.group",
      { name: change.name, from: mm(change.from), to: mm(change.to) },
    ),
  );
  const left = plan.left.map((each) =>
    text(`kerfApply.${each.reason}`, { name: each.name }),
  );
  return {
    plan,
    kerf: plan.kerfs.map(mm).join(" / "),
    label:
      count === 0
        ? text("test.applyKerfLayers")
        : count === 1
          ? text("test.applyKerfOne")
          : text("test.applyKerf", { count }),
    detail: [
      text("kerfApply.detail", { changes: changes.join("; ") }),
      ...left,
      text("kerfApply.undo"),
    ].join(" "),
  };
}

/** What the inspector says of a selected test, and the buttons that keep its result. */
export interface TestView {
  readonly title: string;
  readonly detail: string;
  readonly hint: string;
  readonly actions: readonly Action[];
}

/**
 * The view of the material test that the selection is, with the cell that was last
 * clicked; null where the selection is no test.
 */
export function testView(
  document: Document,
  ids: readonly Id[],
  picked: Id | null,
  materials: readonly Material[],
  locale: Locale = "en",
  modules: ProcessModules = DEFAULT_MODULES,
): TestView | null {
  const selected = selectedTest(document, ids);
  if (!selected) {
    return null;
  }
  const text = textOf(locale);
  const { test, group } = selected;
  const { material, name } = testMaterial(document, test, materials, locale);
  // What the test is over the material it tests, else the name of its group.
  const title = text(test.kind === "grid" ? "test.grid" : "test.kerf");
  const detail = name ?? selected.name;
  // Without the material in the library, nothing can be kept for it.
  if (!material) {
    return {
      title,
      detail,
      hint: name
        ? text("test.missing", { material: name })
        : text("test.chooseMaterial"),
      actions: [],
    };
  }
  const named = material.name[locale];
  if (test.kind === "kerf") {
    const mm = (kerf: number) => `${formatNumber(locale, kerf)} mm`;
    const offer = kerfOffer(document, material, locale, modules);
    const cutBy = kerfTestModule(document, group, modules);
    const module = MODULE_NAMES[cutBy];
    const now = materialKerf(material, cutBy);
    return {
      title,
      detail,
      hint:
        text("test.kerfHint", { material: named, module }) +
        (now ? ` ${text("test.kerfNow", { kerf: mm(now) })}` : ""),
      actions: [
        ...(test.kerfs ?? []).map((kerf) => ({
          act: `test:kerf:${kerf}`,
          label: mm(kerf),
          pressed: (now ?? 0) === kerf,
          hint: text("test.kerfKeep", {
            kerf: mm(kerf),
            material: named,
            module,
          }),
        })),
        // The design of the material, brought to the kerf as one step.
        ...(offer
          ? [{ act: "test:apply-kerf", label: offer.label, hint: offer.detail }]
          : []),
      ],
    };
  }
  const cell = testCellOf(document, picked);
  if (!(cell && cell.group === group)) {
    return { title, detail, hint: text("test.gridHint"), actions: [] };
  }
  const values = {
    power: formatNumber(locale, cell.laser.power),
    speed: formatNumber(locale, cell.laser.speed),
    passes: cell.laser.passes,
  };
  return {
    title,
    detail,
    hint: text("test.cellPicked", { ...values, material: named }),
    actions: [
      {
        act: "test:preset",
        label: text("presets.save"),
        hint: text("test.cell", values),
      },
    ],
  };
}

/**
 * The inspection of a selection with what the view of its test says in place of its own
 * words and buttons, and without the contour, which no test needs.
 */
export function withTestView(
  inspection: Inspection,
  view: TestView | null,
): Inspection {
  if (!view) {
    return inspection;
  }
  const { contour: _contour, ...rest } = inspection;
  return {
    ...rest,
    title: view.title,
    detail: view.detail,
    hint: view.hint,
    actions: view.actions,
  };
}
