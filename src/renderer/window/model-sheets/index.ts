/**
 * The design in 3D, the crystal, and the pictures of the finished product.
 */

import { modelReader } from "../../../shared/solid/model-delta.ts";
import { recordsMp4 } from "../../../shared/solid/video.ts";
import { tell } from "../../alerts/index.ts";
import type { CrystalView, ViewName } from "../../crystal3d/index.ts";
import { escapeHtml } from "../../html.ts";
import { locale, text } from "../../language.ts";
import { WINDOW_PIXELS } from "../../model3d/controls.ts";
import type { ModelProbe, ModelView } from "../../model3d/index.ts";
import type { MeshWorker } from "../../model3d/mesher.ts";
import { announcer, canvas, messages } from "../elements/index.ts";
import { showNestLook } from "../nesting/index.ts";
import { current } from "../state/index.ts";

// The 3D model to turn, from its entry in the chat, the button under a view or the
// command: docs/mcp.md. Its code comes as a chunk of its own the first time it opens,
// and the view follows the design while it stays open.
const modelSheet = document.querySelector("#model-sheet") as HTMLDialogElement;

const modelStage = modelSheet.querySelector(".model3d-stage") as HTMLElement;

const modelControls = modelSheet.querySelector(
  ".model3d-controls",
) as HTMLElement;

let modelView: ModelView | null = null;

/** Counts the openings, so that a slow one that the user closed meanwhile shows nothing. */
let modelOpening = 0;

let modelTimer: ReturnType<typeof setTimeout> | undefined;

// The model as the 3D view holds it, which the main process changes by the parts that
// changed after each edit; let go as the view closes.
const modelRead = modelReader((held) => window.app.model3d(held));

export async function openModelSheet(title: string, flyIn = false) {
  modelOpening += 1;
  const mine = modelOpening;
  (modelSheet.querySelector("#model-title") as HTMLElement).textContent =
    title || text("model3d.title");
  modelControls.innerHTML = `<p class="model3d-note">${escapeHtml(text("model3d.loading"))}</p>`;
  if (!modelSheet.open) {
    modelSheet.showModal();
  }
  try {
    const [viewer, model] = await Promise.all([
      import("../../model3d/index.ts"),
      modelRead.read(),
    ]);
    if (mine !== modelOpening || !modelSheet.open) {
      return;
    }
    modelView?.dispose();
    modelView = viewer.mountModel(modelStage, modelControls, model, {
      text,
      locale,
      touch: false,
      most: WINDOW_PIXELS,
      assemble: () => void assembleIn3d(),
      // The meshes of the parts made off the page, as dist/renderer/mesher.js.
      worker: () => new Worker("mesher.js") as unknown as MeshWorker,
      // Each picture on a face from the window's own drawing, not through the model.
      pictureSource: (layer) => {
        const picture = current?.objects[layer.id];
        return picture?.kind === "image" ? picture.src : null;
      },
    });
    // Parts just assembled come together from apart, as the user watches.
    if (flyIn) {
      modelView.flyIn();
    }
  } catch (error) {
    if (mine === modelOpening) {
      modelControls.innerHTML = `<p class="model3d-note">${escapeHtml(text("model3d.failed", { reason: error instanceof Error ? error.message : String(error) }))}</p>`;
    }
  }
}

modelSheet.addEventListener("close", () => {
  modelOpening += 1;
  clearTimeout(modelTimer);
  modelView?.dispose();
  modelView = null;
  modelRead.forget();
  modelStage.replaceChildren();
});

// A product picture of the model from where the view looks now, for a shop or
// Instagram, as render_product makes it, on a card of the chat: docs/mcp.md.
const productForm = modelSheet.querySelector(
  ".model3d-product",
) as HTMLFormElement;

export const productStatus = productForm.querySelector(
  ".model3d-product-status",
) as HTMLElement;

/** Whether the command waits for its picture, which then says how far it is. */
export let productWaiting = false;

(
  modelSheet.querySelector(".model3d-product-open") as HTMLButtonElement
).addEventListener("click", () => {
  productForm.hidden = !productForm.hidden;
});

/** Whether this window records an MP4, asked of the encoder that makes the videos. */
export const windowRecordsMp4 = () =>
  typeof VideoEncoder === "undefined"
    ? Promise.resolve(false)
    : recordsMp4(async (codec) => {
        const { supported } = await VideoEncoder.isConfigSupported({
          codec,
          width: 1080,
          height: 1080,
        });
        return supported;
      });

productForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (productWaiting) {
    return;
  }
  productWaiting = true;
  const asked = new FormData(productForm);
  const [motion, kind] = String(asked.get("motion")).split(":");
  const background = String(asked.get("background"));
  const state = (
    modelStage as HTMLElement & { model3d?: ModelProbe }
  ).model3d?.state();
  const degrees = (radians: number) => (radians * 180) / Math.PI;
  // A video as Instagram takes it where the window records one, else as WebM.
  const format =
    kind === "video"
      ? (await windowRecordsMp4())
        ? "mp4"
        : "webm"
      : kind === "gif"
        ? "gif"
        : background === "transparent"
          ? "png"
          : "jpeg";
  const title =
    (modelSheet.querySelector("#model-title") as HTMLElement).textContent ||
    text("model3d.productTitle");
  productStatus.textContent = text("model3d.productMaking");
  void window.app
    .productPicture({
      title,
      // The parts as this view shows them, not one alone standing up.
      made_into: "piece",
      motion,
      format,
      background,
      shape: String(asked.get("shape")),
      ...(state
        ? {
            turn: ((((-degrees(state.yaw) + 180) % 360) + 360) % 360) - 180,
            tilt: Math.min(90, Math.max(-30, degrees(state.pitch))),
          }
        : {}),
    })
    .then(
      (made) => {
        productStatus.textContent =
          "error" in made
            ? made.error
            : text("model3d.productMade", { name: made.name });
      },
      (error: unknown) => {
        productStatus.textContent =
          error instanceof Error ? error.message : String(error);
      },
    )
    .finally(() => {
      productWaiting = false;
    });
});

// The crystal in 3D: the block of glass and the points that the laser makes inside it,
// with its sizes to measure, which the user turns and which follows each change, as
// show_crystal opens it: docs/xtool-devices.md.
const crystalSheet = document.querySelector(
  "#crystal-sheet",
) as HTMLDialogElement;

const crystalStage = crystalSheet.querySelector(
  ".crystal3d-stage",
) as HTMLElement;

const crystalControls = crystalSheet.querySelector(
  ".crystal3d-controls",
) as HTMLElement;

let crystalView: CrystalView | null = null;

let crystalOpening = 0;

let crystalTimer: ReturnType<typeof setTimeout> | undefined;

export async function openCrystalSheet(view: ViewName = "angle") {
  crystalOpening += 1;
  const mine = crystalOpening;
  if (crystalView) {
    crystalView.look(view);
  } else {
    crystalControls.innerHTML = `<p class="crystal3d-note">${escapeHtml(text("crystal.loading"))}</p>`;
  }
  if (!crystalSheet.open) {
    crystalSheet.showModal();
  }
  try {
    const [viewer, scene] = await Promise.all([
      import("../../crystal3d/index.ts"),
      window.app.crystalScene(),
    ]);
    if (mine !== crystalOpening || !crystalSheet.open) {
      return;
    }
    if (!scene) {
      crystalView?.dispose();
      crystalView = null;
      crystalControls.innerHTML = `<p class="crystal3d-note">${escapeHtml(text("crystal.none"))}</p>`;
      return;
    }
    if (crystalView) {
      crystalView.update(scene);
      return;
    }
    crystalView = viewer.mountCrystal(crystalStage, crystalControls, scene, {
      text,
      locale,
      exportFile: () => window.app.exportCrystal(),
    });
    crystalView.look(view);
  } catch (error) {
    if (mine === crystalOpening) {
      crystalControls.innerHTML = `<p class="crystal3d-note">${escapeHtml(text("crystal.failed", { reason: error instanceof Error ? error.message : String(error) }))}</p>`;
    }
  }
}

crystalSheet.addEventListener("close", () => {
  crystalOpening += 1;
  clearTimeout(crystalTimer);
  crystalView?.dispose();
  crystalView = null;
  crystalStage.replaceChildren();
});

/** How long the page shows what a build in SolidCraft did, in ms. */
const BUILT_SHOWN = 8_000;

let builtShown: ReturnType<typeof setTimeout> | undefined;

/**
 * Shows above the canvas for a while what a build in SolidCraft did, such as "Rebuilt 1
 * part, kept 3 as built.", which a screen reader says too.
 */
function showBuilt(words: string) {
  let bar = document.querySelector<HTMLElement>("#solid-built");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "solid-built";
    canvas.parentElement?.append(bar);
  }
  const shown = bar;
  shown.textContent = words;
  shown.hidden = false;
  announcer.say(words);
  clearTimeout(builtShown);
  builtShown = setTimeout(() => {
    shown.hidden = true;
  }, BUILT_SHOWN);
}

/**
 * The design built in 3D in SolidCraft's window, which the user watches there; the page
 * says what it built, how many parts anew and how many kept as the last build made them,
 * and what went wrong: SolidCraft missing, refusing the design, or parts of it.
 */
export async function buildInSolidcraft() {
  const built = await window.app.solidcraft();
  if (!built.ok) {
    tell(
      text(
        built.problem === "missing"
          ? "solidcraft.missing"
          : "solidcraft.failed",
      ),
      built.problem === "missing"
        ? text("solidcraft.missingDetail")
        : built.detail,
    );
    return;
  }
  showBuilt(built.summary);
  if (built.refused.length > 0 || built.problems.length > 0) {
    tell(
      text(
        built.refused.length > 0 ? "solidcraft.failed" : "solidcraft.checked",
      ),
      [
        ...(built.refused.length > 0
          ? [
              text("solidcraft.refused", {
                parts: String(built.parts),
                names: built.refused.join(", "),
              }),
            ]
          : []),
        ...built.problems,
      ].join("\n"),
    );
  }
}

/** Whether the parts are put together now, which a second click then leaves be. */
let assembling = false;

/**
 * The parts assembled in 3D by their joints, as one step, beside the main process: the
 * panels of each box, each hinge, latch or lock on its box, and plates by their slots and
 * tabs; then the 3D view shows them coming together. Where nothing joins, the window says
 * what joins, and where the drawing changed meanwhile, that it stayed as it is.
 */
export async function assembleIn3d() {
  const document = current;
  if (assembling || !document) {
    return;
  }
  assembling = true;
  // The bar above the canvas says that it works, and in the 3D view its button.
  showNestLook({ kind: "assembling", document }, false);
  const button =
    modelControls.querySelector<HTMLButtonElement>("[data-assemble]");
  const label = button?.textContent ?? "";
  if (button) {
    button.disabled = true;
    button.textContent = text("assemble.look");
  }
  let outcome: Awaited<ReturnType<typeof window.app.assemble>>;
  try {
    outcome = await window.app.assemble();
  } finally {
    assembling = false;
    showNestLook(null, false);
    if (button) {
      button.disabled = false;
      button.textContent = label;
    }
  }
  if (outcome === "assembled") {
    await openModelSheet("", true);
  } else {
    tell(text(`assemble.${outcome}`), text(`assemble.${outcome}Detail`));
  }
}

export function wireModelSheets(): void {
  messages.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      ".model3d-open",
    );
    if (button) {
      void openModelSheet(button.dataset.title ?? "");
    }
  });
  // The view follows the design as the user or the agent changes it, once it settles.
  window.app.onDocumentChanged(() => {
    if (!modelView) {
      return;
    }
    clearTimeout(modelTimer);
    modelTimer = setTimeout(() => {
      void modelRead.read().then((model) => modelView?.update(model));
    }, 150);
  });
  window.app.onCrystalShown((view) => {
    void openCrystalSheet(view as ViewName);
  });
  window.app.onDocumentChanged(() => {
    if (!crystalSheet.open) {
      return;
    }
    clearTimeout(crystalTimer);
    crystalTimer = setTimeout(() => {
      const mine = crystalOpening;
      void window.app.crystalScene().then((scene) => {
        if (mine === crystalOpening && scene) {
          crystalView?.update(scene);
        }
      });
    }, 300);
  });
}
