/**
 * What a click, a field or a drag in the layers panel does.
 */

import { layerModuleEdit } from "../../../shared/document/material-library.ts";
import type { LaserModule } from "../../../shared/document/materials.ts";
import {
  type CutMode,
  type Document,
  MAX_KERF,
  type Process,
} from "../../../shared/document/model.ts";
import { formatNumber } from "../../../shared/i18n.ts";
import { typedC1 } from "../../c1-row.ts";
import { parseMm } from "../../inspector.ts";
import { locale, text } from "../../language.ts";
import {
  addLayerEdit,
  layerPatchEdit,
  moveLayerEdit,
  removeLayerEdit,
  typedLaser,
} from "../../layers.ts";
import { dropEdit, membersOf, renameEdit } from "../../tools/groups.ts";
import { stillThere } from "../../tools/select.ts";
import { refer } from "../composer/index.ts";
import { setLayerProcess } from "../imported/index.ts";
import {
  layerIdOf,
  layerList,
  layersRedraw,
  showLayers,
} from "../layers/index.ts";
import { offerKerf } from "../material-choice/index.ts";
import { choosePreset } from "../materials/index.ts";
import { chooseTool } from "../panels/index.ts";
import {
  collapsedGroups,
  current,
  currentTab,
  library,
  modulesHere,
  selection,
  setSelection,
} from "../state/index.ts";
import { commit, repaint } from "../view/index.ts";

// Dragging a row moves the layer: before the row under the pointer, or after it in
// its lower half.
let draggedLayer: string | null = null;

function dropPlace(event: DragEvent): number | null {
  const rows = [...layerList.querySelectorAll<HTMLElement>("li.layer")];
  const row = (event.target as HTMLElement).closest<HTMLElement>("li.layer");
  if (!row) {
    return null;
  }
  const box = row.getBoundingClientRect();
  const below = event.clientY > box.top + box.height / 2;
  return rows.indexOf(row) + (below ? 1 : 0);
}

function clearDropMarks() {
  for (const row of layerList.querySelectorAll(".drop-before, .drop-after")) {
    row.classList.remove("drop-before", "drop-after");
  }
}

let draggedNode: string | null = null;

/** Where a dragged object would land: above an object, or on top of a layer. */
function nodeTarget(
  event: DragEvent,
): { object: string } | { layer: string } | null {
  const target = event.target as HTMLElement;
  const node = target.closest<HTMLElement>(".node[data-object]");
  if (node) {
    return { object: node.dataset.object as string };
  }
  const layer = target.closest<HTMLElement>("li.layer")?.dataset.layer;
  return layer ? { layer } : null;
}

export function wireLayerActions(): void {
  document.querySelector("#add-layer")?.addEventListener("click", () => {
    if (current) {
      void commit(addLayerEdit(current, text));
    }
  });
  layerList.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
      "button[data-act]",
    );
    // The lock of an object, in its row of the tree, and its button into the chat.
    const row = button?.closest<HTMLElement>("li.node[data-object]");
    if (button?.dataset.act === "refer-object" && row) {
      refer([row.dataset.object as string]);
      return;
    }
    const groupRow = button?.closest<HTMLElement>("li.node[data-group]");
    if (button?.dataset.act === "refer-group" && groupRow) {
      refer([groupRow.dataset.group as string]);
      return;
    }
    if (button?.dataset.act === "lock-object" && row && current) {
      const object = current.objects[row.dataset.object as string];
      if (object) {
        void commit({
          label: `${object.locked ? "Unlock" : "Lock"} ${object.name}`,
          operations: [
            {
              type: "update-object",
              id: object.id,
              patch: { locked: !object.locked },
            },
          ],
        });
      }
      return;
    }
    const id = layerIdOf(button);
    const layer = current?.layers.find((each) => each.id === id);
    if (!(button && current && id && layer)) {
      return;
    }
    if (button.dataset.act === "visible") {
      void commit(layerPatchEdit(current, id, { visible: !layer.visible }));
    } else if (button.dataset.act === "locked") {
      void commit(layerPatchEdit(current, id, { locked: !layer.locked }));
    } else if (button.dataset.act === "remove") {
      setSelection(
        selection.filter((object) => !layer.objects.includes(object)),
      );
      void commit(removeLayerEdit(current, id));
    }
  });
  layerList.addEventListener("change", (event) => {
    // The browser takes the value of a field that a redraw takes away, typed by half. A
    // name being typed is taken by its own keys, and marked by them where another has it.
    if (
      layersRedraw.drawing ||
      (event.target as HTMLElement).matches("input.rename")
    ) {
      return;
    }
    layersRedraw.taken();
    const select = event.target as HTMLSelectElement;
    // Refused before, it says so again below where the new value is wrong too.
    select.removeAttribute("aria-invalid");
    const id = layerIdOf(select);
    // The tool of the C1 that runs the layer and its values, and iron-on vinyl.
    const act = select.dataset.act ?? "";
    if (current && id && (act.startsWith("c1-") || act === "iron-on")) {
      const field = select as unknown as HTMLInputElement;
      const patch = typedC1(
        current.layers.find(
          (layer) => layer.id === id,
        ) as Document["layers"][number],
        act,
        field.type === "checkbox" ? field.checked : field.value,
      );
      if (!patch) {
        select.setAttribute("aria-invalid", "true");
        select.title = text("refused.c1");
        return;
      }
      void commit(layerPatchEdit(current, id, patch));
      return;
    }
    // What the laser does on the layer: the values shown together, over those that its
    // module doesn't show, or none where all are empty.
    if (current && id && select.dataset.act?.startsWith("laser-")) {
      const fields = [
        ...(select.closest(".laser") as HTMLElement).querySelectorAll<
          HTMLInputElement | HTMLSelectElement
        >('[name^="laser-"]'),
      ];
      const typed = Object.fromEntries(
        fields.map((field) => [field.name.slice("laser-".length), field.value]),
      );
      const laser = typedLaser(
        typed,
        current.layers.find((layer) => layer.id === id)?.laser,
      );
      if (laser === null) {
        select.setAttribute("aria-invalid", "true");
        select.title = text("refused.laser");
        return;
      }
      // One that waited for another value of the layer is taken with it.
      for (const field of fields) {
        field.removeAttribute("aria-invalid");
      }
      void commit(layerPatchEdit(current, id, { laser }));
      return;
    }
    // The module of the X1 that runs the layer, with its material's values for it.
    if (current && id && select.dataset.act === "module") {
      void commit(
        layerModuleEdit(
          current,
          id,
          select.value as LaserModule,
          modulesHere(),
          library.materials,
        ),
      ).then(offerKerf);
      return;
    }
    // How the knife of the C1 cuts the layer: empty, as the material says.
    if (current && id && select.dataset.act === "cut-mode") {
      void commit(
        layerPatchEdit(current, id, {
          cutMode: (select.value || undefined) as CutMode | undefined,
        }),
      );
      return;
    }
    // The kerf of a layer that cuts: empty or 0 takes it away.
    if (current && id && select.dataset.act === "kerf") {
      const typed = select.value.trim() === "" ? 0 : parseMm(select.value);
      if (typed === null || typed < 0 || typed > MAX_KERF) {
        select.setAttribute("aria-invalid", "true");
        select.title = text("refused.kerf", {
          most: formatNumber(locale, String(MAX_KERF)),
        });
        return;
      }
      void commit(
        layerPatchEdit(current, id, { kerf: typed > 0 ? typed : undefined }),
      );
      return;
    }
    // A preset of the material: its values in one step, or keeping, renaming or
    // deleting one.
    if (current && id && select.dataset.act === "preset") {
      void choosePreset(id, select.value);
      return;
    }
    // With what the drawing's material says for the process, never the values of the one before.
    if (id && select.dataset.act === "process") {
      setLayerProcess(id, select.value as Process);
    }
  });
  // A double click on the name renames the layer in place: Enter or leaving the field
  // keeps the name, Escape keeps the old one.
  layerList.addEventListener("dblclick", (event) => {
    const name = (event.target as HTMLElement).closest<HTMLElement>(".name");
    const id = layerIdOf(name);
    const layer = current?.layers.find((each) => each.id === id);
    if (!(name && id && layer)) {
      return;
    }
    const field = document.createElement("input");
    field.type = "text";
    field.className = "rename";
    field.value = layer.name;
    field.setAttribute("aria-label", text("layers.rename"));
    name.replaceWith(field);
    field.focus();
    field.select();
    const tab = currentTab;
    let done = false;
    const end = (keep: boolean) => {
      if (done) {
        return;
      }
      done = true;
      const value = field.value.trim();
      field.remove();
      // Another tab chosen meanwhile has its own layers in the list already.
      if (current && currentTab === tab) {
        showLayers(current);
        if (keep && value && value !== layer.name) {
          void commit(layerPatchEdit(current, layer.id, { name: value }));
        }
      }
    };
    field.addEventListener("keydown", (key) => {
      key.stopPropagation();
      if (key.key === "Enter") {
        end(true);
      } else if (key.key === "Escape") {
        end(false);
      }
    });
    field.addEventListener("blur", () => end(true));
  });
  layerList.addEventListener("dragstart", (event) => {
    draggedLayer = layerIdOf(event.target);
    if (draggedLayer && event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", draggedLayer);
      (event.target as HTMLElement).classList.add("dragging");
    }
  });
  layerList.addEventListener("dragover", (event) => {
    const place = draggedLayer ? dropPlace(event) : null;
    if (place === null) {
      return;
    }
    event.preventDefault();
    clearDropMarks();
    const rows = layerList.querySelectorAll<HTMLElement>("li.layer");
    const before = rows[place];
    if (before) {
      before.classList.add("drop-before");
    } else {
      rows[rows.length - 1]?.classList.add("drop-after");
    }
  });
  layerList.addEventListener("drop", (event) => {
    const place = dropPlace(event);
    const id = draggedLayer;
    clearDropMarks();
    // A file from outside goes on to the window, which opens it or brings it in.
    if (!(current && id && place !== null)) {
      return;
    }
    event.preventDefault();
    const rows = [...layerList.querySelectorAll<HTMLElement>("li.layer")];
    const from = rows.findIndex((row) => row.dataset.layer === id);
    void commit(moveLayerEdit(current, id, place > from ? place - 1 : place));
  });
  layerList.addEventListener("dragend", () => {
    draggedLayer = null;
    clearDropMarks();
    for (const row of layerList.querySelectorAll(".dragging")) {
      row.classList.remove("dragging");
    }
  });
  // The tree of the objects in the panel of the layers: a click selects an object or a
  // whole group, Shift adds; a double click renames it, by a name that no other has; a
  // drag moves an object above another, into its group, or onto a layer.
  layerList.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const node = target.closest<HTMLElement>(".node");
    if (!(node && current)) {
      return;
    }
    const group = node.dataset.group;
    if (target.closest(".caret") && group) {
      if (!collapsedGroups.delete(group)) {
        collapsedGroups.add(group);
      }
      showLayers(current);
      return;
    }
    const ids = group
      ? membersOf(current, group)
      : [node.dataset.object as string];
    if (event.shiftKey) {
      const all = ids.every((id) => selection.includes(id));
      setSelection(
        all
          ? selection.filter((id) => !ids.includes(id))
          : [...selection, ...ids.filter((id) => !selection.includes(id))],
      );
    } else {
      setSelection(ids);
    }
    chooseTool("select");
    repaint();
  });
  layerList.addEventListener("dblclick", (event) => {
    const name = (event.target as HTMLElement).closest<HTMLElement>(".name");
    const node = name?.closest<HTMLElement>(".node");
    const id = node?.dataset.object ?? node?.dataset.group;
    if (!(name && id && current)) {
      return;
    }
    const field = document.createElement("input");
    field.type = "text";
    field.className = "rename";
    const was = name.textContent ?? "";
    field.value = was;
    field.setAttribute("aria-label", text("tree.rename"));
    name.replaceWith(field);
    field.focus();
    field.select();
    const tab = currentTab;
    let done = false;
    /** Takes the name, or says why not and keeps the field open. */
    const end = (keep: boolean) => {
      // Another tab chosen meanwhile has its own objects in the list already.
      if (done || !current || currentTab !== tab) {
        return;
      }
      // What the row shows of an object without a name of its own is no name yet.
      const edit =
        keep && field.value !== was
          ? renameEdit(current, id, field.value, (taken) =>
              text("tree.taken", { name: taken }),
            )
          : null;
      if (typeof edit === "string") {
        field.setAttribute("aria-invalid", "true");
        field.title = edit;
        return;
      }
      done = true;
      field.remove();
      showLayers(current);
      void commit(edit);
    };
    field.addEventListener("keydown", (key) => {
      key.stopPropagation();
      if (key.key === "Enter") {
        end(true);
      } else if (key.key === "Escape") {
        field.value = "";
        end(false);
      }
    });
    field.addEventListener("blur", () => end(true));
  });
  layerList.addEventListener("dragstart", (event) => {
    const node = (event.target as HTMLElement).closest<HTMLElement>(
      ".node[data-object]",
    );
    if (node && event.dataTransfer) {
      draggedNode = node.dataset.object as string;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", draggedNode);
    }
  });
  layerList.addEventListener("dragover", (event) => {
    if (draggedNode && nodeTarget(event)) {
      event.preventDefault();
    }
  });
  layerList.addEventListener("drop", (event) => {
    const target = draggedNode ? nodeTarget(event) : null;
    const id = draggedNode;
    draggedNode = null;
    if (id && target && current) {
      event.preventDefault();
      // One of the selection takes the others along, as a drag on the canvas does.
      const ids = selection.includes(id)
        ? stillThere(current, selection)
        : [id];
      void commit(dropEdit(current, ids, target));
    }
  });
  layerList.addEventListener("dragend", () => {
    draggedNode = null;
  });
}
