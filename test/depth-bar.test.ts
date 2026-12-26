import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { depthLookText } from "../src/renderer/depth-bar.ts";

describe("the bar of a tab that stays", () => {
  it("says that a device still brings a photo or a scan for the project", () => {
    assert.deepEqual(depthLookText({ kind: "tab-kept" }, "en", 0), {
      title: "This project stays open for now",
      detail: "A device is still bringing its photo or scan into it.",
      busy: false,
    });
    assert.match(
      depthLookText({ kind: "tab-kept" }, "de", 0).title,
      /bleibt vorerst offen/,
    );
  });

  it("says that the window closes once a device brought its head home", () => {
    assert.deepEqual(depthLookText({ kind: "closing" }, "en", 0), {
      title: "Promptline closes in a moment",
      detail: "The device brings its head home first.",
      busy: true,
    });
    assert.match(
      depthLookText({ kind: "closing" }, "de", 0).title,
      /schließt gleich/,
    );
  });
});

describe("the bar of a picture made sharp", () => {
  it("says how far the model that makes pictures sharp downloaded, in German too", () => {
    assert.deepEqual(
      depthLookText(
        { kind: "upscale-download", received: 3_400_000, total: 67_000_000 },
        "de",
        0,
      ),
      {
        title: "Lade das Modell zum Schärfen, einmalig",
        detail: "3,4 von 67 MB",
        share: 3_400_000 / 67_000_000,
        busy: true,
      },
    );
    assert.deepEqual(
      depthLookText(
        { kind: "upscale-download", received: 1_000_000, total: 0 },
        "en",
        0,
      ),
      {
        title: "Downloading the model that makes pictures sharp, once",
        detail: "1.0 MB",
        share: 0,
        busy: true,
      },
    );
    assert.equal(
      depthLookText(
        { kind: "upscale-download", received: 90, total: 30 },
        "en",
        0,
      ).share,
      1,
    );
  });

  it("shows a picture being brought to 500 PPI, by its tiles where the model makes it", () => {
    assert.deepEqual(
      depthLookText({ kind: "ppi", name: "Fox", done: 0, total: 0 }, "de", 0),
      { title: "Fox wird auf 500 PPI gebracht", detail: "", busy: true },
    );
    assert.deepEqual(
      depthLookText({ kind: "ppi", name: "Fox", done: 3, total: 12 }, "en", 0),
      {
        title: "Bringing Fox to 500 PPI",
        detail: "3 of 12 parts",
        share: 0.25,
        busy: true,
      },
    );
    assert.deepEqual(
      depthLookText(
        { kind: "ppi-done", name: "Fox", method: "model" },
        "de",
        0,
      ),
      {
        title: "Fox hat 500 PPI, vom Modell geschärft",
        detail: "",
        busy: false,
      },
    );
    assert.deepEqual(
      depthLookText(
        { kind: "ppi-done", name: "Fox", method: "local" },
        "en",
        0,
      ),
      { title: "Fox has 500 PPI", detail: "", busy: false },
    );
  });

  it("counts the parts of the picture made larger and fills the bar by them", () => {
    assert.deepEqual(
      depthLookText({ kind: "upscaling", done: 3, total: 12 }, "en", 0),
      {
        title: "Making the picture larger and sharp",
        detail: "3 of 12 parts",
        share: 0.25,
        busy: true,
      },
    );
    assert.deepEqual(
      depthLookText({ kind: "upscaling", done: 0, total: 0 }, "de", 0),
      {
        title: "Bild wird scharf vergrößert",
        detail: "0 von 0 Teilen",
        share: 0,
        busy: true,
      },
    );
  });

  it("says by how much the picture grew, and where the model didn't download", () => {
    assert.deepEqual(
      depthLookText(
        { kind: "upscaled", id: "image-1", factor: 4, method: "model" },
        "en",
        0,
      ),
      { title: "Made 4× larger and sharp", detail: "", busy: false },
    );
    assert.deepEqual(
      depthLookText(
        { kind: "upscaled", id: "image-1", factor: 2, method: "local" },
        "de",
        0,
      ),
      {
        title: "2× vergrößert, ohne Modell, das sich nicht laden ließ",
        detail: "",
        busy: false,
      },
    );
  });
});

describe("the bar of a 3D model of a picture", () => {
  it("says how far TripoSR downloaded, once", () => {
    assert.deepEqual(
      depthLookText(
        {
          kind: "model3d-download",
          model: "triposr",
          received: 48_000_000,
          total: 484_000_000,
        },
        "de",
        0,
      ),
      {
        title: "TripoSR für 3D-Modelle wird geladen, einmalig",
        detail: "48 von 484 MB",
        share: 48_000_000 / 484_000_000,
        busy: true,
      },
    );
    assert.equal(
      depthLookText(
        { kind: "model3d-download", model: "triposr", received: 5, total: 0 },
        "en",
        0,
      ).share,
      0,
    );
    assert.equal(
      depthLookText(
        { kind: "model3d-download", model: "triposr", received: 9, total: 3 },
        "en",
        0,
      ).share,
      1,
    );
  });

  it("says how far ISNet downloaded, once", () => {
    assert.deepEqual(
      depthLookText(
        {
          kind: "model3d-download",
          model: "isnet",
          received: 90_000_000,
          total: 179_000_000,
        },
        "de",
        0,
      ),
      {
        title: "ISNet zum Freistellen von Fotos wird geladen, einmalig",
        detail: "90 von 179 MB",
        share: 90_000_000 / 179_000_000,
        busy: true,
      },
    );
    assert.equal(
      depthLookText(
        { kind: "model3d-download", model: "isnet", received: 1, total: 2 },
        "en",
        0,
      ).title,
      "Loading ISNet, which cuts subjects out of photos, once",
    );
  });

  it("shows ISNet cutting a subject out, where it runs, and how it ended", () => {
    assert.deepEqual(depthLookText({ kind: "cutout", gpu: true }, "en", 0), {
      title: "ISNet cuts the subject out…",
      detail: "on the graphics card",
      busy: true,
    });
    assert.deepEqual(depthLookText({ kind: "cutout", gpu: false }, "de", 0), {
      title: "ISNet stellt das Motiv frei …",
      detail: "auf dem Prozessor",
      busy: true,
    });
    assert.deepEqual(depthLookText({ kind: "cutout-done" }, "de", 0), {
      title: "Motiv von ISNet freigestellt",
      detail: "",
      busy: false,
    });
    assert.deepEqual(
      depthLookText({ kind: "cutout-failed", why: "offline" }, "en", 0),
      { title: "No subject cut out", detail: "offline", busy: false },
    );
  });

  it("shows the model of line drawings downloading, drawing, and how it ended", () => {
    assert.deepEqual(
      depthLookText(
        {
          kind: "model3d-download",
          model: "lines",
          received: 8_000_000,
          total: 17_000_000,
        },
        "de",
        0,
      ),
      {
        title: "Modell für Strichzeichnungen wird geladen, einmalig",
        detail: "8,0 von 17 MB",
        share: 8_000_000 / 17_000_000,
        busy: true,
      },
    );
    assert.deepEqual(depthLookText({ kind: "lines", gpu: true }, "en", 0), {
      title: "Drawing the picture as lines…",
      detail: "on the graphics card",
      busy: true,
    });
    assert.deepEqual(depthLookText({ kind: "lines", gpu: false }, "de", 0), {
      title: "Das Bild wird als Strichzeichnung gezeichnet …",
      detail: "auf dem Prozessor",
      busy: true,
    });
    assert.deepEqual(depthLookText({ kind: "lines-done" }, "de", 0), {
      title: "Bild als Strichzeichnung gezeichnet",
      detail: "",
      busy: false,
    });
    assert.deepEqual(
      depthLookText({ kind: "lines-failed", why: "offline" }, "en", 0),
      { title: "No line drawing", detail: "offline", busy: false },
    );
  });

  it("shows SAM downloading, cutting the object out, and how it ended", () => {
    assert.equal(
      depthLookText(
        {
          kind: "model3d-download",
          model: "sam",
          received: 10_000_000,
          total: 40_000_000,
        },
        "en",
        0,
      ).title,
      "Loading SAM, which cuts out objects, once",
    );
    assert.deepEqual(depthLookText({ kind: "segment", gpu: true }, "de", 0), {
      title: "SAM stellt das Objekt frei …",
      detail: "auf der Grafikkarte",
      busy: true,
    });
    assert.deepEqual(depthLookText({ kind: "segment", gpu: false }, "en", 0), {
      title: "SAM cuts the object out…",
      detail: "on the processor",
      busy: true,
    });
    assert.deepEqual(depthLookText({ kind: "segment-done" }, "de", 0), {
      title: "Objekt von SAM freigestellt",
      detail: "",
      busy: false,
    });
    assert.deepEqual(
      depthLookText({ kind: "segment-failed", why: "offline" }, "en", 0),
      { title: "No object cut out", detail: "offline", busy: false },
    );
  });

  it("shows Tesseract downloading its language data, reading, and how it ended", () => {
    assert.equal(
      depthLookText(
        { kind: "model3d-download", model: "text", received: 1, total: 4 },
        "de",
        0,
      ).title,
      "Sprachdaten von Tesseract werden geladen, einmalig",
    );
    assert.deepEqual(depthLookText({ kind: "text" }, "en", 0), {
      title: "Tesseract reads the text…",
      detail: "",
      busy: true,
    });
    assert.deepEqual(depthLookText({ kind: "text-done", lines: 3 }, "de", 0), {
      title: "Text von Tesseract gelesen",
      detail: "Zeilen: 3",
      busy: false,
    });
    assert.deepEqual(depthLookText({ kind: "text-done", lines: 0 }, "en", 0), {
      title: "No text found",
      detail: "",
      busy: false,
    });
    assert.deepEqual(
      depthLookText({ kind: "text-failed", why: "offline" }, "en", 0),
      { title: "No text read", detail: "offline", busy: false },
    );
  });

  it("says how the dictation stands: that it can start, that nobody spoke, and why not", () => {
    const look = (each: Parameters<typeof depthLookText>[0]) =>
      depthLookText(each, "de", 0);
    assert.match(
      look({
        kind: "model3d-download",
        model: "speech",
        received: 1e6,
        total: 5e6,
      }).title,
      /^Whisper, die Spracherkennung, wird geladen/,
    );
    assert.equal(
      look({ kind: "speech-ready" }).title,
      "Du kannst jetzt diktieren",
    );
    assert.equal(look({ kind: "speech-nothing" }).title, "Nichts gehört");
    for (const [reason, said] of [
      ["denied", /Datenschutzeinstellungen/],
      ["missing", /kein Mikrofon angeschlossen/],
      ["busy", /anderes Programm/],
      ["broke", /^no memory$/],
    ] as const) {
      const { title, detail, busy } = look({
        kind: "speech-failed",
        reason,
        why: "no memory",
      });
      assert.equal(title, "Nichts aufgeschrieben");
      assert.match(detail, said);
      assert.equal(busy, false);
    }
  });

  it("shows TripoSR's stages, and where it runs", () => {
    assert.deepEqual(
      depthLookText(
        { kind: "model3d", stage: "starting", share: 0, gpu: false },
        "en",
        0,
      ),
      { title: "Making the 3D model…", detail: "", busy: true },
    );
    assert.deepEqual(
      depthLookText(
        { kind: "model3d", stage: "loading", share: 0, gpu: false },
        "de",
        0,
      ),
      { title: "TripoSR wird gestartet …", detail: "", busy: true },
    );
    assert.deepEqual(
      depthLookText(
        { kind: "model3d", stage: "cutting", share: 0, gpu: true },
        "de",
        0,
      ),
      {
        title: "ISNet stellt das Motiv des Fotos frei …",
        detail: "auf der Grafikkarte",
        busy: true,
      },
    );
    assert.deepEqual(
      depthLookText(
        { kind: "model3d", stage: "seeing", share: 0, gpu: true },
        "en",
        0,
      ),
      {
        title: "TripoSR looks at the picture…",
        detail: "on the graphics card",
        busy: true,
      },
    );
    assert.deepEqual(
      depthLookText(
        { kind: "model3d", stage: "shaping", share: 0.4, gpu: false },
        "de",
        0,
      ),
      {
        title: "Oberfläche des 3D-Modells wird geformt …",
        detail: "auf dem Prozessor, das dauert einige Minuten",
        share: 0.4,
        busy: true,
      },
    );
  });

  it("counts the time that fal.ai takes, and says how it ended", () => {
    const online = depthLookText(
      { kind: "model3d-online", started: 1000 },
      "en",
      66_000,
    );
    assert.equal(online.title, "fal.ai makes the 3D model…");
    assert.equal(online.busy, true);
    assert.match(online.detail, /1/);
    assert.deepEqual(
      depthLookText({ kind: "model3d-done", method: "local" }, "en", 0),
      { title: "3D model made", detail: "", busy: false },
    );
    assert.deepEqual(
      depthLookText({ kind: "model3d-done", method: "online" }, "de", 0),
      { title: "3D-Modell von fal.ai erstellt", detail: "", busy: false },
    );
    assert.deepEqual(
      depthLookText(
        { kind: "model3d-failed", why: "fal.ai asks for credit." },
        "en",
        0,
      ),
      {
        title: "No 3D model",
        detail: "The account of the key at fal.ai has no credit.",
        busy: false,
      },
    );
  });
});
