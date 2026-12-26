// The dictation of the chat, walked as a user speaks: test/e2e.mjs runs these steps with
// its own helpers.

import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { barTitles } from "./e2e-bar.mjs";
import { onnxParts } from "./e2e-onnx.mjs";

/** The tokens that the smaller Whisper knows, and those of its own that the stand-in gives. */
const TOKENS = 51_865;
const END = 50_257;
const START = 50_258;
const GERMAN = 50_261;
const TIMELESS = 50_363;

/** What the stand-in of Whisper writes, whatever it hears. */
const SAID = "Ein Kreis aus Acryl.";

/**
 * A message dictated: a click on the microphone beside Send asks first whether Whisper
 * may download, and says no more once it is there; the next one listens, with the level
 * and the time, and Enter puts the text where the caret is, unsent, for Ctrl+Z to take
 * back. Escape throws a dictation away, a silent one writes nothing, and the page is let
 * hear, not see. The microphone is a tone of this test, never the one of the computer,
 * and Whisper a tiny stand-in from a server of its own.
 */
export async function dictationSteps(
  page,
  app,
  { expect, menuCommand, protoField },
) {
  const files = tinyWhisper(protoField);
  const server = createServer((request, response) => {
    const file = files[request.url?.slice(1) ?? ""];
    response.writeHead(file ? 200 : 404).end(file);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const sha = (name) => createHash("sha256").update(files[name]).digest("hex");
  // The main process reads them at each dictation, so that they count from now on; the
  // two Whispers have the same files here, whichever this computer takes.
  await app.evaluate(
    (_electron, set) => {
      Object.assign(process.env, set);
    },
    {
      PROMPTLINE_SPEECH_MODEL_URL: `http://127.0.0.1:${server.address().port}`,
      PROMPTLINE_SPEECH_MODEL_SHA256: [
        sha("encoder_model_int8.onnx"),
        sha("decoder_model_merged_int8.onnx"),
        sha("vocab.json"),
      ].join(","),
    },
  );
  const field = ".composer textarea[name=prompt]";
  const state = () =>
    page.evaluate(() => {
      const strip = document.querySelector(".dictation");
      return strip.hidden ? "idle" : strip.dataset.state;
    });
  const reaches = (wanted) =>
    page.waitForFunction(
      (wanted) => {
        const strip = document.querySelector(".dictation");
        return (strip.hidden ? "idle" : strip.dataset.state) === wanted;
      },
      wanted,
      { timeout: 60_000 },
    );
  const value = () => page.inputValue(field);
  let bar = null;
  try {
    const may = await page.evaluate(async () => {
      const query = async (name) =>
        (await navigator.permissions.query({ name })).state;
      return [await query("microphone"), await query("camera")];
    });
    expect(
      may[0] === "granted" && may[1] === "denied",
      `The page may ${JSON.stringify(may)}, not hear alone.`,
    );
    // A voice of this test in place of the microphone: a tone that swells as syllables do.
    await page.evaluate(() => {
      globalThis.ownMicrophone = navigator.mediaDevices.getUserMedia;
      globalThis.voice = { loud: 0.4, asked: [], ended: 0 };
      navigator.mediaDevices.getUserMedia = async (asked) => {
        const context = new AudioContext();
        const tone = new OscillatorNode(context, { frequency: 220 });
        const swell = new OscillatorNode(context, { frequency: 3 });
        const syllables = new GainNode(context, { gain: 0 });
        const loud = new GainNode(context, { gain: globalThis.voice.loud });
        const out = context.createMediaStreamDestination();
        swell.connect(syllables.gain);
        tone.connect(syllables).connect(loud).connect(out);
        tone.start();
        swell.start();
        globalThis.voice.asked.push(asked);
        const [track] = out.stream.getAudioTracks();
        const stop = track.stop.bind(track);
        track.stop = () => {
          globalThis.voice.ended += 1;
          stop();
          void context.close();
        };
        return out.stream;
      };
    });
    await page.click('[data-panel="chat"]');
    await page.fill(field, "Zeichne: danach.");
    await page.evaluate((field) => {
      document.querySelector(field).setSelectionRange(8, 8);
    }, field);
    bar = await barTitles(page);

    // Declined, nothing downloads and nothing listens.
    await page.click(".composer .dictate");
    await page.waitForSelector("#alert[open]");
    const asked = await page.textContent("#alert");
    expect(
      asked.includes("huggingface.co") && /\d+ MB/.test(asked),
      `The question before the download says "${asked}".`,
    );
    await page.click('#alert button[data-answer="1"]');
    await reaches("idle");
    // Allowed, Whisper downloads, and the user starts anew once they want to.
    await page.click(".composer .dictate");
    await page.waitForSelector("#alert[open]");
    // Kept as they come: the tiny model of this test can be there before a look at them.
    await page.evaluate(() => {
      const strip = document.querySelector(".dictation");
      globalThis.voice.passed = [];
      globalThis.voice.watch = new MutationObserver(() => {
        globalThis.voice.passed.push(
          strip.hidden ? "idle" : strip.dataset.state,
        );
      });
      globalThis.voice.watch.observe(strip, {
        attributeFilter: ["hidden", "data-state"],
      });
    });
    await page.click('#alert button[data-answer="0"]');
    await page.waitForFunction(
      () => globalThis.voice.passed.join() === "starting,idle",
      null,
      { timeout: 60_000 },
    );
    await page.evaluate(() => globalThis.voice.watch.disconnect());
    expect(
      (await page.evaluate(() => globalThis.voice.asked.length)) === 0,
      "The microphone was asked for before the user started a dictation.",
    );

    // Listening: the level, the time, and a button that is pressed.
    await page.click(".composer .dictate");
    await reaches("listening");
    await page.waitForFunction(
      () =>
        document.querySelector(".dictation-time").textContent === "0:01" &&
        [...document.querySelectorAll(".dictation-bar")].some(
          (bar) => Number(bar.style.getPropertyValue("--level")) > 0.3,
        ),
      null,
      { timeout: 20_000 },
    );
    const listening = await page.evaluate(() => ({
      pressed: document
        .querySelector(".composer .dictate")
        .getAttribute("aria-pressed"),
      asked: globalThis.voice.asked,
      overflows: (() => {
        const strip = document.querySelector(".dictation");
        return strip.scrollWidth > strip.clientWidth;
      })(),
    }));
    expect(
      listening.pressed === "true" &&
        listening.asked.length === 1 &&
        listening.asked[0].audio &&
        !listening.asked[0].video &&
        !listening.overflows,
      `The dictation listens as ${JSON.stringify(listening)}.`,
    );
    await page.waitForTimeout(600);
    const messages = () =>
      page.evaluate(() => document.querySelectorAll("#messages > *").length);
    const before = await messages();
    await page.keyboard.press("Enter");
    await reaches("idle");
    expect(
      (await value()) === `Zeichne: ${SAID} danach.` &&
        (await messages()) === before,
      `The field says "${await value()}" after the dictation, with ${(await messages()) - before} messages sent.`,
    );
    expect(
      (await page.evaluate(() => globalThis.voice.ended)) === 1,
      "The microphone still hears after the dictation.",
    );
    await page.keyboard.press("ControlOrMeta+z");
    expect(
      (await value()) === "Zeichne: danach.",
      `Ctrl+Z leaves "${await value()}" of the dictation.`,
    );

    // By the menu, which shows the hidden sidebar first, so that nothing listens unseen,
    // and thrown away by Escape.
    await page.click('[data-command="sidebar"]');
    await page.waitForSelector(".composer", { state: "hidden" });
    await menuCommand(app, "dictate");
    await reaches("listening");
    expect(
      await page.isVisible(".dictation"),
      "The dictation listens where the user doesn't see it.",
    );
    await page.waitForTimeout(800);
    await page.keyboard.press("Escape");
    expect(
      (await state()) === "idle" &&
        (await value()) === "Zeichne: danach." &&
        (await page.evaluate(() => globalThis.voice.ended)) === 2,
      `Escape left ${await state()} and "${await value()}".`,
    );

    // Silence writes nothing, and the bar says so.
    await page.evaluate(() => {
      globalThis.voice.loud = 0;
    });
    await page.click(".composer .dictate");
    await reaches("listening");
    await page.waitForTimeout(800);
    await page.click(".composer .dictate");
    await reaches("idle");
    expect(
      (await value()) === "Zeichne: danach.",
      `Silence was written as "${await value()}".`,
    );
    const titles = await bar.since();
    for (const wanted of [/Whisper/, /You can dictate now/, /Nothing heard/]) {
      expect(
        titles.some((title) => wanted.test(title)),
        `The bar never said ${wanted}: ${titles.join(" | ")}`,
      );
    }
  } finally {
    await bar?.stop();
    await page.evaluate(() => {
      if (globalThis.ownMicrophone) {
        navigator.mediaDevices.getUserMedia = globalThis.ownMicrophone;
      }
    });
    await page.fill(field, "");
    await app.evaluate(() => {
      delete process.env.PROMPTLINE_SPEECH_MODEL_URL;
      delete process.env.PROMPTLINE_SPEECH_MODEL_SHA256;
    });
    server.close();
  }
}

/**
 * A tiny stand-in of Whisper under the names of both: its encoder takes any count of
 * bands, and its decoder gives after each token the one that follows it in a table, the
 * language after the start, and the words of SAID after the sign that no times come.
 */
function tinyWhisper(protoField) {
  const { message, valueInfo, tensor, node, model } = onnxParts(protoField);
  const words = SAID.match(/ ?[^ .]+|\./g);
  const next = Array(TOKENS).fill(END);
  next[START] = GERMAN;
  next[TIMELESS] = 1000;
  words.forEach((_, at) => {
    next[1000 + at] = at + 1 < words.length ? 1001 + at : END;
  });
  const encoder = model(
    message(
      protoField(
        1,
        node("ReduceMean", ["input_features"], "last_hidden_state", [
          ["axes", [1]],
        ]),
      ),
      protoField(2, "whisper-encoder"),
      protoField(11, valueInfo("input_features", [1, "bands", 3000])),
      protoField(12, valueInfo("last_hidden_state", [1, 1, 3000])),
    ),
  );
  const decoder = model(
    message(
      protoField(1, node("Gather", ["next", "input_ids"], "following")),
      protoField(
        1,
        node("OneHot", ["following", "tokens", "scores"], "logits"),
      ),
      protoField(2, "whisper-decoder"),
      protoField(5, tensor("next", [TOKENS], next, true)),
      protoField(5, tensor("tokens", [], [TOKENS], true)),
      protoField(5, tensor("scores", [2], [-20, 10])),
      protoField(11, valueInfo("input_ids", ["batch", "sequence"], 7)),
      protoField(11, valueInfo("encoder_hidden_states", [1, 1, 3000])),
      protoField(11, valueInfo("use_cache_branch", [1], 9)),
      protoField(12, valueInfo("logits", ["batch", "sequence", TOKENS])),
    ),
  );
  return {
    "encoder_model_int8.onnx": encoder,
    "encoder_model_q4f16.onnx": encoder,
    "decoder_model_merged_int8.onnx": decoder,
    "decoder_model_merged_q4f16.onnx": decoder,
    "vocab.json": Buffer.from(
      JSON.stringify(
        Object.fromEntries(
          words.map((word, at) => [word.replace(" ", "\u0120"), 1000 + at]),
        ),
      ),
    ),
  };
}
