/**
 * How the jobs came out in the window: the small sheet that asks about a file that ran,
 * the open drawing or a material, and the results in the sheet of the materials.
 * docs/results.md
 */

import { isWebp } from "../../../shared/document/image.ts";
import {
  chosenMaterial,
  type ListedMaterial,
  MATERIAL_PROCESSES,
} from "../../../shared/document/material-library.ts";
import { materialLaser, moduleOf } from "../../../shared/document/materials.ts";
import type { Process } from "../../../shared/document/model.ts";
import type { BookedOrder, Run } from "../../../shared/orders/book.ts";
import {
  jobDevice,
  jobValues,
  type WorkValues,
} from "../../../shared/orders/job-values.ts";
import {
  type DrawingChange,
  drawingEdit,
} from "../../../shared/results/keep.ts";
import { type Outcome, worksToTell } from "../../../shared/results/page.ts";
import type { Result, Verdict } from "../../../shared/results/result.ts";
import { showNote } from "../../canvas-note/index.ts";
import { locale, text } from "../../language.ts";
import { materialResultsHtml } from "../../material-results.ts";
import {
  adviceHtml,
  askedAnswers,
  askedSuggestion,
  type ResultAsk,
  type ResultFacts,
  resultSheetHtml,
} from "../../result-sheet.ts";
import { webpAs } from "../../webp.ts";
import { keepProblem, picturePage } from "../kit/index.ts";
import { current, library, modulesHere } from "../state/index.ts";
import { commit } from "../view/index.ts";

const sheet = document.querySelector("#result-sheet") as HTMLDialogElement;
const form = document.querySelector("#result-form") as HTMLFormElement;
const photoFile = document.querySelector("#result-photo") as HTMLInputElement;

/** What the sheet asks about, and the results of its material so far. */
let ask: ResultAsk | null = null;
let results: readonly Result[] = [];
/** The runs that the sheet asked about, so that nothing asks about them again by itself. */
const askedOf = new Set<string>();

/** Whether the sheet asked already how a run came out. */
export const wasAsked = (run: string): boolean => askedOf.has(run);

const facts = (): ResultFacts => ({
  library: library.materials,
  results,
  inDrawing: (work) =>
    !!(
      current &&
      ask?.material &&
      drawingEdit(
        current,
        [
          {
            result: { work, device: ask.device, material: ask.material },
            next: {},
          },
        ],
        modulesHere(),
      )
    ),
});

const noteOf = () =>
  (form.elements.namedItem("note") as HTMLTextAreaElement | null)?.value ?? "";

function refuse(words: string) {
  const refusal = form.querySelector(".refusal") as HTMLElement;
  refusal.textContent = words;
  refusal.hidden = words === "";
}

/** The whole sheet again, which keeps the note and the keyboard's place. */
function show() {
  if (!ask) {
    return;
  }
  const { activeElement } = document;
  const held = form.contains(activeElement)
    ? (activeElement as HTMLInputElement)
    : null;
  const scrolled = form.querySelector(".result-body")?.scrollTop ?? 0;
  form.innerHTML = resultSheetHtml(ask, facts(), noteOf(), locale);
  const body = form.querySelector(".result-body") as HTMLElement;
  body.scrollTop = scrolled;
  if (held?.name) {
    form
      .querySelector<HTMLElement>(
        `[name="${CSS.escape(held.name)}"]${held.type === "radio" ? `[value="${CSS.escape(held.value)}"]` : ""}`,
      )
      ?.focus();
  }
}

/** Reads the results of the material asked about, and shows the sheet with them. */
async function readAsked() {
  const id = ask?.material?.id;
  const read = id ? await window.app.results.list(id) : [];
  // Another material chosen meanwhile reads its own.
  if (ask?.material?.id === id) {
    results = read;
    show();
  }
}

/** Opens the sheet for a job; ends once it is closed. */
async function open(asked: ResultAsk) {
  form.innerHTML = "";
  ask = asked;
  await readAsked();
  sheet.showModal();
  form.querySelector<HTMLElement>('input[type="radio"]')?.focus();
  await new Promise((closed) => {
    sheet.addEventListener("close", closed, { once: true });
  });
  ask = null;
}

const asWorks = (works: readonly WorkValues[]) =>
  worksToTell(works).map((work) => ({
    work,
    verdict: null,
    next: false,
    here: false,
  }));

/** Asks how a file of an order that ran came out; nothing where nobody knows what it did. */
export async function askRun(order: BookedOrder, run: Run): Promise<void> {
  const works = asWorks(run.values);
  if (works.length === 0) {
    return;
  }
  // Asked once: whoever closes the sheet finds it at the file in its order.
  askedOf.add(run.id);
  await open({
    name: order.name,
    device: run.device,
    material: run.material
      ? { id: run.material.id, name: run.material.name }
      : null,
    works,
    run: run.id,
  });
}

/**
 * Asks how something on a material came out that no order knows: the open drawing where
 * it is of that material, else what the material starts with.
 */
async function askMaterial(material: ListedMaterial): Promise<void> {
  const of = { id: material.id, name: material.name[locale] };
  const drawn =
    current && chosenMaterial(current, library.materials)?.id === material.id
      ? asWorks(jobValues(current, modulesHere()))
      : [];
  if (current && drawn.length > 0) {
    await open({
      name: "",
      device: jobDevice(current),
      material: of,
      works: drawn,
    });
    return;
  }
  const started = MATERIAL_PROCESSES.flatMap((process): WorkValues[] => {
    const module = moduleOf({ process }, modulesHere());
    const laser = materialLaser(material, process, module);
    return laser ? [{ layer: "", process, module, laser }] : [];
  });
  if (started.length > 0) {
    await open({
      name: "",
      device: "X1",
      material: of,
      works: asWorks(started),
    });
  }
}

/** Puts what the user clicked into the ask. */
function took(field: HTMLInputElement | HTMLSelectElement) {
  if (!ask) {
    return;
  }
  const [name, at] = field.name.split(":");
  if (name === "result-material") {
    const chosen = library.materials.find(({ id }) => id === field.value);
    // What was agreed to was for the material before.
    ask = {
      ...ask,
      material: chosen ? { id: chosen.id, name: chosen.name[locale] } : null,
      works: ask.works.map((told) => ({ ...told, next: false, here: false })),
    };
    void readAsked().catch(keepProblem);
    return;
  }
  if (at === undefined) {
    return;
  }
  const index = Number(at);
  const checked = (field as HTMLInputElement).checked;
  ask = {
    ...ask,
    works: ask.works.map((told, each) =>
      each !== index
        ? told
        : name === "verdict"
          ? // Another word has another suggestion, which nobody agreed to yet.
            {
              ...told,
              verdict: field.value as Verdict,
              next: false,
              here: false,
            }
          : name === "way"
            ? { ...told, next: field.value === "next", here: false }
            : { ...told, here: checked },
    ),
  };
  refuse("");
  const advice = form.querySelector(
    `.result-work[data-at="${index}"] .result-advice`,
  ) as HTMLElement;
  advice.innerHTML = adviceHtml(ask, index, facts(), locale);
  // The keyboard stays where the user clicked, also where that was drawn anew.
  if (name !== "verdict") {
    advice
      .querySelector<HTMLElement>(
        name === "way" ? "input:checked" : `[name="${field.name}"]`,
      )
      ?.focus();
  }
  advice.scrollIntoView({ block: "nearest" });
}

/** The values that the open drawing takes, of those that the user asked for. */
function wanted(asked: ResultAsk, outcomes: readonly Outcome[]) {
  const told = asked.works.filter(({ verdict }) => verdict);
  return outcomes.flatMap(({ result }, at): DrawingChange[] => {
    const work = told[at];
    if (!work?.here) {
      return [];
    }
    const c1 = askedSuggestion(asked, work, results)?.c1;
    const laser = result.kept?.laser;
    return c1
      ? [{ result, next: { c1 } }]
      : laser
        ? [{ result, next: { laser } }]
        : [];
  });
}

/** Opens the sheet of a material test for a process and a material, as the page gives it. */
let openTest: (process: Process, material: string | null) => void = () => {};

/** Whether what the user said is on its way, so that a second click doesn't say it twice. */
let saving = false;

/** Keeps what the user said and closes the sheet; whether it did. */
async function save(): Promise<boolean> {
  const asked = ask;
  if (!asked || saving) {
    return false;
  }
  const answers = askedAnswers(asked, noteOf());
  if ("refused" in answers) {
    refuse(text(answers.refused));
    return false;
  }
  saving = true;
  const outcomes = await window.app.results.add(answers).finally(() => {
    saving = false;
  });
  if ("refused" in outcomes) {
    refuse(outcomes.refused);
    return false;
  }
  const changes = wanted(asked, outcomes);
  sheet.close();
  const edit =
    current && changes.length > 0
      ? drawingEdit(current, changes, modulesHere())
      : null;
  const drawn = await commit(edit);
  showNote(
    text(
      outcomes.some(({ result }) => result.kept)
        ? "results.notedNext"
        : drawn
          ? "results.notedHere"
          : "results.noted",
      { material: answers.material.name },
    ),
  );
  return true;
}

/** Takes a picture as the photo of the result, made small by main. */
async function takePhoto(file: File) {
  const read = new Uint8Array(await file.arrayBuffer());
  // A WebP as a PNG, as the main process reads PNG and JPEG.
  const made = isWebp(read)
    ? await webpAs(read, "image/png", picturePage)
    : read;
  const photo =
    typeof made === "string" ? null : await window.app.results.photo(made);
  if (!photo) {
    refuse(text("results.photoFailed"));
    return;
  }
  if (ask) {
    ask = { ...ask, photo };
    refuse("");
    show();
  }
}

form.addEventListener("change", (event) =>
  took(event.target as HTMLInputElement | HTMLSelectElement),
);

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void save().catch(keepProblem);
});

form.addEventListener("click", (event) => {
  const act = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-result-act]",
  )?.dataset.resultAct;
  if (act === "later") {
    sheet.close();
  } else if (act === "photo") {
    photoFile.click();
  } else if (act === "no-photo" && ask) {
    const { photo: _, ...without } = ask;
    ask = without;
    show();
  } else if (act === "test") {
    const asked = ask;
    const box = (event.target as HTMLElement).closest<HTMLElement>(
      ".result-work",
    );
    const of = asked?.works[Number(box?.dataset.at)];
    void save()
      .then((saved) => {
        if (saved) {
          // The canvas shows the test while its sheet is open, so nothing covers it.
          for (const open of document.querySelectorAll<HTMLDialogElement>(
            "dialog[open]",
          )) {
            open.close();
          }
          openTest(of?.work.process as Process, asked?.material?.id ?? null);
        }
      })
      .catch(keepProblem);
  }
});

photoFile.addEventListener("change", () => {
  const file = photoFile.files?.[0];
  photoFile.value = "";
  if (file) {
    void takePhoto(file).catch(keepProblem);
  }
});

/** The results of the material that the sheet of the materials shows, read once and again after a change. */
let listed: { material: string; results: readonly Result[] } | null = null;

/** Puts the results of a material below its details, which the sheet of the materials draws anew. */
export function showMaterialResults(
  detail: HTMLElement,
  material: ListedMaterial | undefined,
): void {
  if (!material) {
    return;
  }
  if (listed?.material !== material.id) {
    listed = { material: material.id, results: [] };
    void readResults(material.id).catch(keepProblem);
  }
  let section = detail.querySelector<HTMLElement>(".material-results");
  if (!section) {
    section = document.createElement("section");
    section.className = "material-results";
    detail.append(section);
  }
  const older = section.querySelector("details")?.open ?? false;
  section.innerHTML = materialResultsHtml(listed.results, locale);
  const details = section.querySelector("details");
  if (details) {
    details.open = older;
  }
}

const shownResults = () =>
  document.querySelector<HTMLElement>(
    "#materials-sheet[open] .materials-detail",
  );

async function readResults(id: string) {
  const read = await window.app.results.list(id);
  if (listed?.material !== id) {
    return;
  }
  listed = { material: id, results: read };
  const detail = shownResults();
  if (detail) {
    showMaterialResults(
      detail,
      library.materials.find((each) => each.id === id),
    );
  }
}

/** `test` opens the sheet of a material test, which imports the materials, as they import this part. */
export function wireResults(test: typeof openTest): void {
  openTest = test;
  const materials = document.querySelector("#materials-form") as HTMLElement;
  materials.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const remove = target.closest<HTMLElement>("[data-result-delete]")?.dataset
      .resultDelete;
    if (remove) {
      void window.app.results.remove(remove).catch(keepProblem);
    } else if (target.closest('[data-result-act="tell"]')) {
      const material = library.materials.find(
        (each) => each.id === listed?.material,
      );
      if (material) {
        void askMaterial(material).catch(keepProblem);
      }
    }
  });
  window.app.results.onChanged(() => {
    const id = listed?.material;
    if (id && shownResults()) {
      void readResults(id).catch(keepProblem);
    } else {
      listed = null;
    }
  });
}
