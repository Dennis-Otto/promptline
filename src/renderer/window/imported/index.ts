/**
 * A file that came in, on its card, and the process of the layer that it is on.
 */

import { valuesOfProcess } from "../../../shared/document/material-library.ts";
import type { Id, Process } from "../../../shared/document/model.ts";
import { ImportCard } from "../../import-card/index.ts";
import { layerPatchEdit } from "../../layers.ts";
import { announcer, canvas } from "../elements/index.ts";
import { layerList, materialSelect, selectedLayer } from "../layers/index.ts";
import { showPanel } from "../panels/index.ts";
import { current, library, modulesHere, setSelection } from "../state/index.ts";
import { commit, repaint } from "../view/index.ts";

/** What the machine does with the files that came in, over the canvas until the drawing goes on. */
export const importCard = new ImportCard(
  document.querySelector("#import-card") as HTMLElement,
  {
    select: (layer) => {
      const lies = current?.layers.find(({ id }) => id === layer);
      setSelection([...(lies?.objects ?? [])]);
      repaint();
    },
    process: setLayerProcess,
    material: () => showWorkLayer(true),
    say: (words) => announcer.say(words),
  },
);

/** Shows where the power and speed of the selection come from: its layer, or the list of the materials. */
export function showWorkLayer(material: boolean) {
  const layer = current && selectedLayer(current);
  showPanel("layers");
  const row = material
    ? materialSelect
    : [...layerList.querySelectorAll<HTMLElement>(".layer")].find(
        (each) => each.dataset.layer === layer,
      );
  row?.scrollIntoView({ block: "nearest" });
  (material
    ? materialSelect
    : row?.querySelector<HTMLElement>("select.process")
  )?.focus();
}

/** Has the machine do something else with a layer, with the values of the material for it. */
export function setLayerProcess(id: Id, process: Process) {
  if (!current) {
    return;
  }
  void commit(
    layerPatchEdit(current, id, {
      process,
      ...valuesOfProcess(
        current,
        current.layers.find((layer) => layer.id === id) ?? null,
        process,
        modulesHere(),
        library.materials,
      ),
    }),
  );
}

export function wireImported(): void {
  window.app.onImported((file) => importCard.add(file, current));
  canvas.addEventListener("pointerdown", () => importCard.close());
}
