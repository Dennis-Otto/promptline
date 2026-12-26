import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FAL_LONGEST,
  FAL_QUEUE,
  type FalResponse,
  falModel,
} from "../src/main/fal.ts";
import { image3dOf } from "../src/main/image3d.ts";
import {
  ISNET_WORDS,
  LINES_WORDS,
  SAM_WORDS,
  TEXT_WORDS,
  TRIPOSR_WORDS,
} from "../src/main/image3d-model.ts";
import { LATE, TOO_LONG } from "../src/main/page.ts";
import { speechWords } from "../src/main/speech-model.ts";
import { depthLookText } from "../src/renderer/depth-bar.ts";
import {
  makeImage3d,
  maskOf,
  NEEDS_CUTTING,
  NO_CUTTER,
  NO_SAM,
  NO_SUBJECT,
  NOTHING_AT_POINT,
  NOTHING_CUT,
  NOTHING_SEEN,
  type WorkerLike,
} from "../src/renderer/image3d.ts";
import {
  lineDrawingOf,
  NO_LINER,
  NOT_PLACED,
} from "../src/renderer/line-drawing.ts";
import { lookWhy } from "../src/renderer/look-why.ts";
import { NO_READER, readTextIn } from "../src/renderer/read-text.ts";
import { NOTHING_LEFT } from "../src/renderer/segment.ts";
import { NOTHING_FOUND } from "../src/renderer/subject.ts";
import type { DepthLook } from "../src/shared/depth-look.ts";
import { textOf } from "../src/shared/i18n.ts";

const german = (why: string) => lookWhy(why, textOf("de"));
const OFFLINE = "Prüfe die Internetverbindung.";

/** A worker that stops as it gets its first message, saying why, or nothing. */
const stopping = (message?: string) => (): WorkerLike => {
  const worker: WorkerLike = {
    onmessage: null,
    onerror: null,
    postMessage: () =>
      worker.onerror?.(message === undefined ? {} : { message }),
    terminate: () => {},
  };
  return worker;
};

describe("why a picture became nothing, in German", () => {
  it("names the model that didn't download, or came damaged", () => {
    for (const [words, model, host] of [
      [TRIPOSR_WORDS, "TripoSR", "huggingface.co"],
      [ISNET_WORDS, "ISNet", "github.com"],
      [SAM_WORDS, "SAM", "huggingface.co"],
      [TEXT_WORDS, "Tesseract", "cdn.jsdelivr.net"],
      [LINES_WORDS, "Das Modell für Strichzeichnungen", "huggingface.co"],
      [speechWords("small"), "Whisper", "huggingface.co"],
    ] as const) {
      assert.equal(
        german(words.offline("fetch failed")),
        `${model} ließ sich nicht von ${host} laden (fetch failed): ${OFFLINE}`,
      );
      assert.equal(
        german(words.mismatch),
        `${model} kam beschädigt an: Versuche es später erneut.`,
      );
    }
    // Also within the words of what needed it.
    assert.equal(
      german(
        `The window made no model: ${NEEDS_CUTTING}: ${ISNET_WORDS.offline("HTTP 503")}.`,
      ),
      `ISNet ließ sich nicht von github.com laden (HTTP 503): ${OFFLINE}`,
    );
  });

  it("says that a worker stopped, and why where it said so", async () => {
    const stopped = await makeImage3d("data:,", {
      worker: stopping("out of memory"),
      cutter: async () => ({ model: "isnet" }),
      files: async () => ({ graph: "", data: "", decoder: "" }),
      progress: () => {},
    });
    assert.equal(
      german(stopped as string),
      "TripoSR ist abgebrochen: out of memory",
    );
    const mask = await maskOf("data:,", {
      worker: stopping(),
      cutter: async () => ({ model: "isnet" }),
      cutting: () => {},
    });
    assert.equal(
      german(mask as string),
      "ISNet ist abgebrochen: ohne Angabe von Gründen",
    );
    const lines = await lineDrawingOf("data:,", {
      worker: stopping("no GPU"),
      model: async () => ({ model: "lines" }),
      drawing: () => {},
    });
    assert.equal(
      german(lines as string),
      "Das Modell für Strichzeichnungen ist abgebrochen: no GPU",
    );
  });

  it("says what was wrong with the picture, or what didn't come", () => {
    for (const [why, said] of [
      [NO_SUBJECT, /^Das Motiv steht nicht allein im Bild/],
      [`${NEEDS_CUTTING}: no folder`, /^Das Motiv muss zuerst .+: no folder$/],
      [NOTHING_CUT, /^ISNet hat kein Motiv gefunden/],
      [NOTHING_FOUND, /^ISNet hat kein Motiv gefunden/],
      [NOTHING_SEEN, /^TripoSR hat im Bild keinen Körper gefunden/],
      [NOTHING_AT_POINT, /^SAM hat dort kein Objekt gefunden/],
      [NOTHING_LEFT, /ließ sich nicht aus dem Bild ausschneiden\.$/],
      [NOT_PLACED, /^Aus der Strichzeichnung/],
      [`${NO_CUTTER}: no folder`, /^Das Modell .+ nicht laden: no folder$/],
      [`${NO_SAM}: no folder`, /^Das Modell .+ nicht laden: no folder$/],
      [`${NO_LINER}: no folder`, /^Das Modell .+ nicht laden: no folder$/],
      [`${NO_READER}: no folder`, /^Das Modell .+ nicht laden: no folder$/],
      [LATE, /^Es hat zu lange gedauert/],
      [TOO_LONG, /^Es hat zu lange gedauert/],
    ] as const) {
      assert.match(german(why), said, why);
      assert.match(german(`The window made no model: ${why}.`), said, why);
    }
  });

  it("says in the bar why no text was read, and leaves what it doesn't know as it came", async () => {
    const shown: DepthLook[] = [];
    await readTextIn("data:,", {
      languages: async () => ({ folder: "text" }),
      recognize: async () => {
        throw new Error("bad picture");
      },
      shown: (look) => shown.push(look),
    });
    const bar = depthLookText(shown.at(-1) as DepthLook, "de", 0);
    assert.equal(bar.title, "Kein Text gelesen");
    assert.equal(
      bar.detail,
      "Tesseract konnte das Bild nicht lesen: bad picture",
    );
    for (const kind of [
      "cutout-failed",
      "segment-failed",
      "lines-failed",
      "model3d-failed",
    ] as const) {
      assert.equal(
        depthLookText({ kind, why: NOTHING_AT_POINT }, "de", 0).detail,
        "SAM hat dort kein Objekt gefunden: Klicke mit rechts in die Mitte des Objekts.",
      );
    }
    assert.equal(german("Something new."), "Something new.");
  });

  it("says why fal.ai made no model", async () => {
    const request = `${FAL_QUEUE}/requests/r1`;
    const answer = (status: number, body: unknown): FalResponse => ({
      ok: status < 300,
      status,
      json: async () => body,
      arrayBuffer: async () => new ArrayBuffer(4),
    });
    const queued = answer(200, {
      status_url: `${request}/status`,
      response_url: request,
    });
    const done = answer(200, { status: "COMPLETED" });
    const file = "https://v3.fal.media/files/model.glb";
    const made = answer(200, { model_mesh: { url: file } });
    /** Why it made none, where it answers so, one after the other; an error is one of the network. */
    const refused = async (...answers: (FalResponse | Error)[]) => {
      let now = 0;
      try {
        await image3dOf(
          {
            falKey: () => "key",
            online: (key, picture) =>
              falModel(
                {
                  fetch: async () => {
                    const next = answers.shift() ?? queued;
                    if (next instanceof Error) {
                      throw next;
                    }
                    return next;
                  },
                  wait: async () => {
                    now += FAL_LONGEST;
                  },
                  now: () => now,
                },
                key,
                picture,
              ),
          },
          "data:,",
          "online",
        );
      } catch (error) {
        return german((error as Error).message);
      }
      return "It made one.";
    };
    assert.equal(
      await refused(new Error("fetch failed")),
      `fal.ai ist nicht erreichbar (fetch failed): ${OFFLINE}`,
    );
    assert.match(
      await refused(answer(401, {})),
      /^fal\.ai nimmt den Schlüssel nicht an/,
    );
    assert.match(await refused(answer(402, {})), /hat kein Guthaben\.$/);
    assert.equal(
      await refused(answer(422, { detail: "image too large" })),
      "fal.ai hat mit HTTP 422: image too large geantwortet",
    );
    assert.match(
      await refused(answer(200, {})),
      /^Mit der Antwort von fal\.ai/,
    );
    assert.match(
      await refused({
        ...queued,
        json: async () => {
          throw new SyntaxError("Unexpected token '<'");
        },
      }),
      /^Mit der Antwort von fal\.ai/,
    );
    assert.equal(
      await refused(
        queued,
        answer(200, { status: "COMPLETED", error: "no body" }),
      ),
      "fal.ai hat kein Modell gemacht: no body",
    );
    assert.match(
      await refused(
        queued,
        answer(200, { status: "IN_QUEUE" }),
        answer(200, { status: "IN_QUEUE" }),
      ),
      /^Es hat zu lange gedauert/,
    );
    assert.match(
      await refused(queued, done, answer(200, {})),
      /^Mit der Antwort von fal\.ai/,
    );
    assert.equal(
      // Asked for again, as the model is paid, until it stays away.
      await refused(queued, done, made, new Error("reset"), new Error("reset")),
      "Das Modell ließ sich nicht von fal.ai laden: reset",
    );
    assert.match(
      await refused(queued, done, made, answer(200, {})),
      /^Mit der Antwort von fal\.ai/,
    );
    const keyless = await image3dOf(
      { falKey: () => null },
      "data:,",
      "online",
    ).catch((error: Error) => german(error.message));
    assert.match(String(keyless), /^fal\.ai braucht einen eigenen Schlüssel/);
  });
});
