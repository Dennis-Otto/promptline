/**
 * What the inspector shows of a material test that is selected, once it is lasered. Of a
 * grid: the cell last clicked, with its values, and Save as Preset…, which keeps them as
 * a preset of the material that the grid tests. Of a kerf test: the number of each slot
 * as a button that keeps it as the kerf of the material, the kerf it has now pressed;
 * a slot of no kerf keeps none.
 * The material is the test's, else the drawing's. Plain functions, for the tests.
 */
import { chosenMaterial } from "../shared/document/material-library.ts";
import type { MaterialTest } from "../shared/document/material-test.ts";
import type { Material } from "../shared/document/materials.ts";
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
    return {
      title,
      detail,
      hint:
        text("test.kerfHint", { material: named }) +
        (material.kerf
          ? ` ${text("test.kerfNow", { kerf: mm(material.kerf) })}`
          : ""),
      actions: (test.kerfs ?? []).map((kerf) => ({
        act: `test:kerf:${kerf}`,
        label: mm(kerf),
        pressed: (material.kerf ?? 0) === kerf,
        hint: text("test.kerfKeep", { kerf: mm(kerf), material: named }),
      })),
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
