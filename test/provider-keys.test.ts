import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  type Fetcher,
  OPENAI_BILLING,
  OPENAI_MODEL,
  openaiCost,
  openaiPictures,
} from "../src/main/openai-pictures.ts";
import { PictureJobs } from "../src/main/picture-jobs.ts";
import {
  keyPictures,
  pictureRequest,
  type ShownPicture,
} from "../src/main/pictures.ts";
import { ProviderKeys, type Sealer } from "../src/main/provider-keys.ts";
import { generatedText, inspect } from "../src/renderer/inspector.ts";
import { providerKeysHtml } from "../src/renderer/provider-keys-view.ts";
import { History } from "../src/shared/document/history.ts";
import {
  checkObject,
  createDocument,
  type DrawObject,
  generatedProblem,
  type Picture,
} from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";
import { KEY_LIMIT } from "../src/shared/keys.ts";
import { decodePng, encodePng, type Pixels } from "../src/shared/png.ts";
import { apiMask, regionWords } from "../src/shared/region-edit.ts";
import { tempFolder } from "./temp.ts";

/** A keychain that seals by turning the text round, which a test can read. */
function keychain(available = true, backend?: string): Sealer {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (text) =>
      Buffer.from(`sealed:${[...text].reverse().join("")}`),
    decryptString: (sealed) => {
      const text = sealed.toString();
      if (!text.startsWith("sealed:")) {
        throw new Error("Not sealed here.");
      }
      return [...text.slice(7)].reverse().join("");
    },
    ...(backend ? { getSelectedStorageBackend: () => backend } : {}),
  };
}

function folder(): string {
  return tempFolder("promptline-keys-");
}

/** A PNG of one pixel, as the API sends it. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

describe("the keys of other providers of pictures", () => {
  it("go into the keychain, and the file keeps only what it sealed", () => {
    const file = path.join(folder(), "provider-keys.json");
    const keys = new ProviderKeys(file, keychain());
    assert.deepEqual(keys.listed(), {
      available: true,
      openai: false,
      google: false,
      openrouter: false,
      fal: false,
    });
    assert.equal(keys.get("openai"), null);
    assert.equal(keys.set("openai", "  sk-test-123 "), "saved");
    assert.equal(readFileSync(file, "utf8").includes("sk-test-123"), false);
    assert.deepEqual(keys.listed(), {
      available: true,
      openai: true,
      google: false,
      openrouter: false,
      fal: false,
    });
    assert.equal(keys.get("openai"), "sk-test-123");
    // The next start reads it again.
    assert.equal(
      new ProviderKeys(file, keychain()).get("openai"),
      "sk-test-123",
    );
    keys.remove("openai");
    assert.equal(new ProviderKeys(file, keychain()).get("openai"), null);
    assert.equal(keys.set("openai", "   "), "empty");
    assert.equal(keys.set("openai", "x".repeat(KEY_LIMIT + 1)), "empty");
  });

  it("keep the token of Home Assistant the same way, which the settings don't list", () => {
    const file = path.join(folder(), "provider-keys.json");
    const keys = new ProviderKeys(file, keychain());
    assert.equal(keys.set("homeassistant", "ha-token"), "saved");
    assert.deepEqual(keys.listed(), {
      available: true,
      openai: false,
      google: false,
      openrouter: false,
      fal: false,
    });
    assert.equal(
      new ProviderKeys(file, keychain()).get("homeassistant"),
      "ha-token",
    );
    keys.remove("homeassistant");
    assert.equal(new ProviderKeys(file, keychain()).get("homeassistant"), null);
  });

  it("aren't kept without a keychain, nor where Linux would only write them down", () => {
    const none = new ProviderKeys(null, keychain(false));
    assert.deepEqual(none.listed(), {
      available: false,
      openai: false,
      google: false,
      openrouter: false,
      fal: false,
    });
    assert.equal(none.set("openai", "sk-1"), "no-keychain");
    const plain = new ProviderKeys(null, keychain(true, "basic_text"));
    assert.equal(plain.available(), false);
    assert.equal(
      new ProviderKeys(null, keychain(true, "gnome_libsecret")).available(),
      true,
    );
    // One sealed on a system that has its keychain no more can't be read.
    const file = path.join(folder(), "provider-keys.json");
    new ProviderKeys(file, keychain()).set("openai", "sk-2");
    assert.equal(new ProviderKeys(file, keychain(false)).get("openai"), null);
  });

  it("read none from a file that is missing, broken or of others, and none that can't be unsealed", () => {
    const file = path.join(folder(), "provider-keys.json");
    assert.deepEqual(new ProviderKeys(file, keychain()).listed().openai, false);
    writeFileSync(file, "{");
    assert.equal(new ProviderKeys(file, keychain()).listed().openai, false);
    writeFileSync(file, "null");
    assert.equal(new ProviderKeys(file, keychain()).listed().openai, false);
    writeFileSync(file, JSON.stringify({ openai: 5, other: "x" }));
    assert.equal(new ProviderKeys(file, keychain()).listed().openai, false);
    writeFileSync(
      file,
      JSON.stringify({ openai: Buffer.from("plain").toString("base64") }),
    );
    const keys = new ProviderKeys(file, keychain());
    assert.equal(keys.listed().openai, true);
    assert.equal(keys.get("openai"), null);
  });

  it("show in the settings as saved, or as a field, and say why one wasn't saved", () => {
    const saved = providerKeysHtml(
      {
        available: true,
        openai: true,
        google: true,
        openrouter: true,
        fal: true,
      },
      "de",
    );
    assert.match(saved, /<h3>Bilder<\/h3>/);
    assert.match(saved, /Im Schlüsselbund gespeichert/);
    assert.match(
      saved,
      /data-remove-key="openai" title="Den Schlüssel von OpenAI-API-Schlüssel entfernen">/,
    );
    assert.match(
      saved,
      /data-remove-key="fal" title="Den Schlüssel von fal\.ai-API-Schlüssel, für 3D-Modelle online entfernen">/,
    );
    assert.equal(saved.includes('type="password"'), false);
    const field = providerKeysHtml({
      available: true,
      openai: false,
      google: false,
      openrouter: false,
      fal: false,
    });
    assert.match(
      field,
      /<input type="password" id="key-openai" name="key" autocomplete="off" spellcheck="false" aria-describedby="key-openai-refusal"><button type="submit">Save<\/button>/,
    );
    assert.match(
      field,
      /<p class="refusal" id="key-fal-refusal" hidden><\/p><\/form>$/,
    );
    assert.match(
      field,
      /<label for="key-fal">fal\.ai API key, for 3D models online<\/label><span class="key-field"><input type="password" id="key-fal"/,
    );
    assert.match(
      providerKeysHtml(
        {
          available: true,
          openai: false,
          google: false,
          openrouter: false,
          fal: false,
        },
        "en",
        { refused: { provider: "openai", saved: "empty" } },
      ),
      /aria-invalid="true"[\s\S]*Takes a key of 1 to 400 characters\./,
    );
    assert.match(
      providerKeysHtml(
        {
          available: true,
          openai: false,
          google: false,
          openrouter: false,
          fal: false,
        },
        "en",
        { refused: { provider: "openai", saved: "no-keychain" } },
      ),
      /This system has no keychain/,
    );
    const off = providerKeysHtml({
      available: false,
      openai: false,
      google: false,
      openrouter: false,
      fal: false,
    });
    assert.match(off, / disabled><button type="submit" disabled>/);
    assert.match(off, /This system has no keychain/);
  });

  it("say why a key wasn't saved under its own row alone, and open the page where one is made", () => {
    const listed = {
      available: true,
      openai: false,
      google: false,
      openrouter: false,
      fal: false,
    };
    const refused = providerKeysHtml(listed, "de", {
      refused: { provider: "google", saved: "invalid" },
    });
    const rows = refused.split("</form>");
    assert.match(
      rows[1] ?? "",
      /data-provider="google"><label for="key-google">Gemini-API-Schlüssel von Google, für Nano Banana<\/label>.*aria-invalid="true".*<p class="refusal" id="key-google-refusal" role="alert">Der Anbieter nimmt diesen Schlüssel nicht an/,
    );
    assert.doesNotMatch(rows[0] ?? "", /aria-invalid|role="alert"/);
    assert.match(
      refused,
      /<button type="button" class="key-page" data-key-page="google" title="Einen Schlüssel für Gemini-API-Schlüssel von Google, für Nano Banana auf der Seite des Anbieters holen"><svg[\s\S]*?<span>Schlüssel holen<\/span><\/button>/,
    );
    assert.equal((refused.match(/data-key-page=/g) ?? []).length, 4);
  });

  it("sign in to OpenRouter with a click, wait for the browser, and show its credit once signed in", () => {
    const out = {
      available: true,
      openai: false,
      google: false,
      openrouter: false,
      fal: false,
    };
    const row = (html: string) =>
      html
        .split("</form>")
        .find((one) => one.includes('data-provider="openrouter"')) ?? "";
    const signIn = row(providerKeysHtml(out));
    assert.match(
      signIn,
      /<label for="key-openrouter">OpenRouter key, for Nano Banana and GPT Image<\/label><span class="key-field"><input type="password" id="key-openrouter"[^>]*><button type="submit">Save<\/button><\/span><button type="button" class="key-sign-in" data-sign-in="openrouter"><svg[\s\S]*?<span>Sign in with OpenRouter<\/span><\/button><p class="hint sign-in-hint">Opens OpenRouter in the browser;/,
    );
    assert.match(signIn, /data-key-page="openrouter"/);
    // While the browser does its part, the button waits, and says so.
    assert.match(
      row(providerKeysHtml(out, "de", { signingIn: true })),
      /data-sign-in="openrouter" disabled aria-busy="true"><svg[\s\S]*?<span>Warte im Browser auf OpenRouter …<\/span>/,
    );
    // Without a keychain, there is nothing to sign in for.
    assert.match(
      row(providerKeysHtml({ ...out, available: false })),
      /data-sign-in="openrouter" disabled>/,
    );
    // A sign-in that gave no key says why under its row.
    assert.match(
      row(
        providerKeysHtml(out, "en", {
          refused: { provider: "openrouter", saved: "timeout" },
        }),
      ),
      /<p class="refusal" id="key-openrouter-refusal" role="alert">The sign-in at OpenRouter took longer than 10 minutes: sign in again\.<\/p>$/,
    );
    // Signed in, its credit where OpenRouter told it, and the page that adds credit.
    const signed = { ...out, openrouter: true };
    const left = row(
      providerKeysHtml(signed, "en", { credit: { left: 3.75 } }),
    );
    assert.doesNotMatch(left, /data-sign-in/);
    assert.match(
      left,
      /<p class="credit">Credit at OpenRouter: \$3\.75<\/p><button type="button" class="key-page" data-credit-page="openrouter" title="Add credit on the page of OpenRouter"><svg[\s\S]*?<span>Add credit<\/span><\/button>/,
    );
    assert.match(
      row(providerKeysHtml(signed, "de", { credit: { spent: 1.2 } })),
      /<p class="credit">Dieser Schlüssel hat bei OpenRouter 1,20 \$ ausgegeben<\/p>/,
    );
    assert.doesNotMatch(row(providerKeysHtml(signed)), /class="credit"/);
  });

  it("show the budget of the pictures with what this month cost, and what a budget refused takes", () => {
    const listed = {
      available: true,
      openai: true,
      google: true,
      openrouter: true,
      fal: false,
    };
    // Without the month, as before it is read, nothing of the budget.
    assert.doesNotMatch(providerKeysHtml(listed), /budget-form/);
    const none = providerKeysHtml(listed, "en", {
      spend: { spent: 0.0672, budget: null },
    });
    assert.match(
      none,
      /<form class="setting budget-form" data-setting="pictureBudget"><label for="setting-pictureBudget">Budget of pictures a month<\/label><span class="with-unit"><input name="pictureBudget" id="setting-pictureBudget" aria-describedby="setting-pictureBudget-hint setting-pictureBudget-refusal" inputmode="decimal" placeholder="–" autocomplete="off" value=""><span class="unit">\$<\/span><\/span>/,
    );
    assert.match(none, /by the prices of the providers on 2026-12-20\./);
    assert.match(
      none,
      /<p class="spent">This month: \$0\.067<\/p><p class="refusal" id="setting-pictureBudget-refusal" hidden><\/p><\/form>$/,
    );
    const german = providerKeysHtml(listed, "de", {
      spend: { spent: 3.5, budget: 12.5 },
      budgetRefused: true,
    });
    assert.match(german, /value="12,5" aria-invalid="true"/);
    assert.match(
      german,
      /<p class="spent">Diesen Monat: 3,50 \$ von 12,50 \$<\/p>/,
    );
    assert.match(
      german,
      /<p class="refusal" id="setting-pictureBudget-refusal" role="alert">Erlaubt ist ein Betrag von 0 bis 10000 Dollar oder nichts\.<\/p>/,
    );
  });
});

describe("what a request to the API of OpenAI cost", () => {
  it("prices its words, the pictures it starts from and the new ones each at its rate", () => {
    assert.equal(OPENAI_MODEL, "gpt-image-2.6-sunburst");
    assert.equal(openaiCost(undefined), undefined);
    assert.ok(
      Math.abs(
        (openaiCost({
          input_tokens: 600,
          output_tokens: 4000,
          input_tokens_details: { text_tokens: 100, image_tokens: 500 },
        }) ?? 0) -
          (100 * 5 + 500 * 8 + 4000 * 30) / 1_000_000,
      ) < 1e-12,
    );
    // Without its details, all of the input counts as words; counts that aren't, as none.
    assert.equal(
      openaiCost({ input_tokens: 200, output_tokens: "many" }),
      0.001,
    );
  });
});

describe("pictures from the API of OpenAI", () => {
  /** A fetch that answers as the API does, and keeps what it was asked. */
  function api(answer: () => Response | Promise<Response>) {
    const asked: { url: string; init: RequestInit }[] = [];
    const fetcher: Fetcher = async (url, init) => {
      asked.push({ url, init });
      return answer();
    };
    return { asked, fetcher };
  }
  const pictures = (count: number) =>
    Response.json({
      data: [
        ...Array.from({ length: count }, () => ({
          b64_json: PNG.toString("base64"),
        })),
        { url: "https://elsewhere" },
      ],
    });

  it("asks for new ones from a prompt, with the key, and saves them as files", async () => {
    const where = folder();
    const { asked, fetcher } = api(() => pictures(2));
    const made = await openaiPictures(
      fetcher,
      "sk-1",
      { prompt: "a fox", count: 2, from: [] },
      where,
    );
    assert.deepEqual(made, {
      files: [
        path.join(where, "picture-1.png"),
        path.join(where, "picture-2.png"),
      ],
    });
    assert.deepEqual(readFileSync(path.join(where, "picture-1.png")), PNG);
    assert.equal(asked[0]?.url, "https://api.openai.com/v1/images/generations");
    assert.deepEqual(asked[0]?.init.headers, {
      authorization: "Bearer sk-1",
      "content-type": "application/json",
    });
    assert.deepEqual(JSON.parse(String(asked[0]?.init.body)), {
      model: OPENAI_MODEL,
      prompt: "a fox",
      n: 2,
      size: "1024x1024",
    });
  });

  it("tell what they cost where the API sends its usage", async () => {
    const made = await openaiPictures(
      api(() =>
        Response.json({
          data: [{ b64_json: PNG.toString("base64") }],
          usage: { input_tokens: 200, output_tokens: 1000 },
        }),
      ).fetcher,
      "sk-1",
      { prompt: "a fox", count: 1, from: [] },
      folder(),
    );
    assert.ok("files" in made);
    assert.equal(made.cost, (200 * 5 + 1000 * 30) / 1_000_000);
  });

  it("starts from pictures of the chat, sent as files of a form", async () => {
    const { asked, fetcher } = api(() => pictures(1));
    await openaiPictures(
      fetcher,
      "sk-1",
      {
        prompt: "in blue",
        count: 1,
        from: ["data:image/png;base64,AAAA", "data:image/jpeg;base64,BBBB"],
      },
      folder(),
    );
    assert.equal(asked[0]?.url, "https://api.openai.com/v1/images/edits");
    const form = asked[0]?.init.body as FormData;
    assert.equal(form.get("model"), OPENAI_MODEL);
    assert.equal(form.get("n"), "1");
    const files = form.getAll("image[]") as File[];
    assert.deepEqual(
      files.map((file) => [file.name, file.type]),
      [
        ["from-1.png", "image/png"],
        ["from-2.jpg", "image/jpeg"],
      ],
    );
  });

  it("asks for a clear background and a shape, and stops as the job is cancelled", async () => {
    const stop = new AbortController();
    const fresh = api(() => pictures(1));
    const where = folder();
    const made = await openaiPictures(
      fresh.fetcher,
      "sk-1",
      { prompt: "a fox", count: 1, from: [], shape: "landscape", clear: true },
      where,
      stop.signal,
      "picture-2",
    );
    assert.deepEqual(made, { files: [path.join(where, "picture-2-1.png")] });
    assert.deepEqual(JSON.parse(String(fresh.asked[0]?.init.body)), {
      model: OPENAI_MODEL,
      prompt: "a fox",
      n: 1,
      size: "1536x1024",
      background: "transparent",
    });
    // An edit of one region goes with its mask, and with a clear background where asked.
    const edit = api(() => pictures(1));
    const mask = new Uint8Array([1, 2, 3]);
    await openaiPictures(
      edit.fetcher,
      "sk-1",
      {
        prompt: "a hat",
        count: 1,
        from: ["data:image/png;base64,AAAA"],
        clear: true,
        mask,
      },
      folder(),
      stop.signal,
    );
    const form = edit.asked[0]?.init.body as FormData;
    assert.equal(form.get("background"), "transparent");
    assert.equal(form.get("size"), "1024x1024");
    const sent = form.get("mask") as File;
    assert.equal(sent.name, "mask.png");
    assert.equal(sent.type, "image/png");
    assert.deepEqual(new Uint8Array(await sent.arrayBuffer()), mask);
    // Both stop with the job, whose signal each request hears beside that of its time.
    const signals = [fresh, edit].map((each) => each.asked[0]?.init.signal);
    assert.deepEqual(
      signals.map((signal) => signal?.aborted),
      [false, false],
    );
    stop.abort();
    assert.deepEqual(
      signals.map((signal) => signal?.aborted),
      [true, true],
    );
    // Without a mask or a clear background, the form has neither.
    const plain = api(() => pictures(1));
    await openaiPictures(
      plain.fetcher,
      "sk-1",
      { prompt: "a hat", count: 1, from: ["data:image/png;base64,AAAA"] },
      folder(),
    );
    const plainForm = plain.asked[0]?.init.body as FormData;
    assert.equal(plainForm.get("background"), null);
    assert.equal(plainForm.get("mask"), null);
    // One without a job ends after its time alone.
    assert.equal(plain.asked[0]?.init.signal?.aborted, false);
  });

  it("says why there are none", async () => {
    const ask = (answer: () => Response | Promise<Response>) =>
      openaiPictures(
        api(answer).fetcher,
        "sk-1",
        { prompt: "a fox", count: 1, from: [] },
        folder(),
      );
    assert.deepEqual(await ask(() => Promise.reject(new Error("offline"))), {
      why: "The OpenAI API couldn't be reached: offline",
    });
    const refused = (status: number, error: object) =>
      ask(() => Response.json({ error }, { status }));
    // OpenAI repeats the ends of the key in its words, which the chat would keep.
    assert.deepEqual(
      await refused(401, {
        message: "Incorrect API key provided: sk-1********wxyz.",
        code: "invalid_api_key",
      }),
      {
        why: "The OpenAI API made no picture: it doesn't take the key. The user checks the key in the settings, under Pictures.",
      },
    );
    for (const [status, code] of [
      [429, "insufficient_quota"],
      [400, "billing_hard_limit_reached"],
    ] as const) {
      assert.deepEqual(await refused(status, { message: "No credit", code }), {
        why: `The OpenAI API made no picture: the credit of the key is used up (No credit). The user adds credit at ${OPENAI_BILLING}.`,
      });
    }
    assert.deepEqual(
      await refused(429, { message: "Slow down", code: "rate_limit_exceeded" }),
      {
        why: "The OpenAI API made no picture: its limit of requests is reached for now (Slow down). Wait a little and try again.",
      },
    );
    assert.deepEqual(
      await refused(400, {
        message: "Rejected by our safety system",
        code: "moderation_blocked",
      }),
      {
        why: "The OpenAI API refused the picture by its rules (Rejected by our safety system).",
      },
    );
    assert.deepEqual(await refused(500, { message: "" }), {
      why: "The OpenAI API made no picture: status 500",
    });
    assert.deepEqual(await ask(() => new Response("down", { status: 503 })), {
      why: "The OpenAI API made no picture: status 503",
    });
    // An answer without a picture is paid by its tokens all the same.
    assert.deepEqual(
      await ask(() =>
        Response.json({ data: [], usage: { output_tokens: 1000 } }),
      ),
      { why: "The OpenAI API sent no picture.", cost: 0.03 },
    );
    assert.deepEqual(await ask(() => Response.json({})), {
      why: "The OpenAI API sent no picture.",
    });
  });

  it("come into the chat with their prompt, which goes with them onto the artboard", async () => {
    const attached = attachedFiles();
    const shown: ShownPicture[][] = [];
    const host = {
      program: async () => null,
      home: "",
      attached,
      show: (pictures: readonly ShownPicture[]) => shown.push([...pictures]),
      folder,
    };
    assert.deepEqual(
      await keyPictures(host, null, api(() => pictures(1)).fetcher, {
        prompt: "a fox",
        count: 1,
        from: [],
      }),
      {
        why: "No key of the OpenAI API is saved: the user adds one in the settings, under Pictures.",
      },
    );
    const made = await keyPictures(
      host,
      "sk-1",
      api(() => pictures(1)).fetcher,
      { prompt: "a fox", count: 1, from: [] },
    );
    assert.ok("files" in made);
    const file = made.files[0] as string;
    assert.deepEqual(attached.origin(file), {
      prompt: "a fox",
      provider: "openai",
      model: OPENAI_MODEL,
    });
    assert.match(shown[0]?.[0]?.url ?? "", /^data:image\/png;base64,/);
    // Drawn from a picture of a part: in the shape of its frame, which it keeps.
    const frame = {
      part: "frame",
      x: -12,
      y: -88,
      width: 324,
      height: 216,
      box: { width: 300, height: 40 },
    };
    const wide = api(() => pictures(1));
    const framed = await keyPictures(host, "sk-1", wide.fetcher, {
      prompt: "metal",
      count: 1,
      from: ["data:image/png;base64,AAAA"],
      framed: { frame, shape: "landscape" },
      shape: "landscape",
    });
    assert.ok("files" in framed);
    assert.equal(
      (wide.asked[0]?.init.body as FormData | undefined)?.get("size"),
      "1536x1024",
    );
    assert.deepEqual(attached.origin(framed.files[0] as string), {
      prompt: "metal",
      provider: "openai",
      model: OPENAI_MODEL,
      frame,
    });
    const tall = api(() => pictures(1));
    await openaiPictures(
      tall.fetcher,
      "sk-1",
      { prompt: "x", count: 1, from: [], shape: "portrait" },
      folder(),
    );
    assert.equal(
      JSON.parse(String(tall.asked[0]?.init.body)).size,
      "1024x1536",
    );
    // On a clear background, the API is asked for one.
    const clear = api(() => pictures(1));
    await keyPictures(host, "sk-1", clear.fetcher, {
      prompt: "a fox",
      count: 1,
      from: [],
      clear: true,
    });
    assert.equal(
      JSON.parse(String(clear.asked[0]?.init.body)).background,
      "transparent",
    );
    // A refusal shows nothing.
    const where = folder();
    await keyPictures(
      { ...host, folder: () => where },
      "sk-1",
      api(() => Response.json({})).fetcher,
      { prompt: "a fox", count: 1, from: [] },
    );
    assert.equal(shown.length, 3);
  });

  it("change only one region of a picture with its mask, a request for each draft, each shown as it comes", async () => {
    const attached = attachedFiles();
    const shown: { pictures: ShownPicture[]; job?: string | undefined }[] = [];
    const where = folder();
    const host = {
      program: async () => null,
      home: "",
      attached,
      show: (pictures: readonly ShownPicture[], job?: string) =>
        shown.push({ pictures: [...pictures], job }),
      folder: () => where,
    };
    const grey = (width: number, height: number, value: number): Pixels => ({
      width,
      height,
      rgba: new Uint8Array(width * height * 4).map((_, at) =>
        at % 4 === 3 ? 255 : value,
      ),
    });
    const original = grey(4, 2, 100);
    // The right half changes.
    const region = new Float32Array([0, 0, 1, 1, 0, 0, 1, 1]);
    const fresh = encodePng(grey(4, 2, 200));
    const edit = api(() =>
      Response.json({
        data: [{ b64_json: Buffer.from(fresh).toString("base64") }],
      }),
    );
    const jobs = new PictureJobs(() => {});
    const id = jobs.start(2, (run) =>
      keyPictures(
        host,
        "sk-1",
        edit.fetcher,
        pictureRequest("a hat", 2, ["data:image/png;base64,AAAA"], undefined, {
          region: { original, region },
        }),
        run,
      ),
    );
    const made = await jobs.wait(id);
    // Each draft laid into the region, in the folder of the request.
    assert.deepEqual(made, {
      files: [
        path.join(where, "picture-1-1-1-region.png"),
        path.join(where, "picture-2-1-2-region.png"),
      ],
    });
    assert.deepEqual(
      shown.map((each) => [each.job, each.pictures.length]),
      [
        [id, 1],
        [id, 1],
      ],
    );
    const laid = decodePng(
      new Uint8Array(
        readFileSync(path.join(where, "picture-1-1-1-region.png")),
      ),
    );
    assert.ok(laid);
    // The left half stays exactly as it was.
    for (const pixel of [0, 1, 4, 5]) {
      assert.deepEqual(
        [...laid.rgba.subarray(pixel * 4, pixel * 4 + 4)],
        [100, 100, 100, 255],
      );
    }
    assert.notDeepEqual(
      [...laid.rgba.subarray(2 * 4, 2 * 4 + 4)],
      [100, 100, 100, 255],
    );
    assert.deepEqual(
      attached.origin(path.join(where, "picture-1-1-1-region.png")),
      { prompt: "a hat", provider: "openai", model: OPENAI_MODEL },
    );
    // The API gets the picture alone, with the region as its mask, and is told it.
    assert.equal(edit.asked.length, 2);
    const form = edit.asked[0]?.init.body as FormData;
    const images = form.getAll("image[]") as File[];
    assert.equal(images.length, 1);
    assert.deepEqual(
      decodePng(new Uint8Array(await (images[0] as File).arrayBuffer())),
      original,
    );
    const maskBytes = new Uint8Array(
      await (form.get("mask") as File).arrayBuffer(),
    );
    assert.deepEqual(decodePng(maskBytes), apiMask(region, 4, 2));
    // In RGBA, the colour type of its header, as the API takes a mask with its alpha.
    assert.equal(maskBytes[25], 6);
    assert.equal(
      form.get("prompt"),
      regionWords("a hat", { x: 0.5, y: 0, width: 0.5, height: 1 }, false),
    );
    assert.equal(form.get("size"), "1024x1024");
  });
});

describe("a generated picture on the artboard", () => {
  it("keeps its prompt and its provider, and a picture that the user sent none", async () => {
    const attached = attachedFiles(() => new Uint8Array(PNG));
    attached.add("made.png", { prompt: "a fox", provider: "chatgpt" });
    attached.add("sent.png");
    assert.equal(attached.origin("sent.png"), undefined);
    const space: Workspace = {
      history: new History(createDocument()),
      client: "Promptline",
      changed: () => {},
      attachment: attached.read,
      origin: attached.origin,
    };
    const tool = TOOLS.find((each) => each.name === "add_picture");
    assert.ok(tool);
    const place = async (file: string) =>
      (await tool.run(space, { file, x: 0, y: 0 } as never)) as { id: string };
    const made = await place("made.png");
    const sent = await place("sent.png");
    const document = space.history.document;
    assert.deepEqual((document.objects[made.id] as Picture).generated, {
      prompt: "a fox",
      provider: "chatgpt",
    });
    assert.equal("generated" in (document.objects[sent.id] as Picture), false);
    // The inspector says what it was asked for.
    assert.equal(
      inspect(document, [made.id], () => [0, 0, 1, 1]).hint,
      "Generated by ChatGPT via Codex: “a fox”",
    );
    assert.equal(
      inspect(document, [sent.id], () => [0, 0, 1, 1]).hint,
      undefined,
    );
  });

  it("names its provider and model, in the language", () => {
    const text = textOf("de");
    assert.equal(
      generatedText(
        { prompt: "ein Fuchs", provider: "openai", model: "gpt-image-1" },
        text,
      ),
      "Erzeugt von der OpenAI-API mit gpt-image-1: „ein Fuchs“",
    );
    assert.equal(
      generatedText({ prompt: "a fox", provider: "other" }, textOf("en")),
      "Generated by other: “a fox”",
    );
    // The user's own picture, whose ends were joined to go round a cup.
    assert.equal(
      generatedText({ prompt: "", provider: "promptline" }, text),
      text("inspector.joined"),
    );
    // A picture of a key of the user's own says what it cost.
    assert.equal(
      generatedText(
        {
          prompt: "ein Fuchs",
          provider: "google",
          model: "gemini-nano-banana-3",
          cost: 0.0351,
        },
        text,
      ),
      "Erzeugt von der Gemini-API von Google mit gemini-nano-banana-3: „ein Fuchs“ Es kostete 0,035 $.",
    );
    assert.equal(
      generatedText(
        {
          prompt: "a fox",
          provider: "openrouter",
          model: "openai/gpt-image-2.6-sunburst",
          cost: 0.04,
        },
        textOf("en"),
      ),
      "Generated by OpenRouter with openai/gpt-image-2.6-sunburst: “a fox” It cost $0.04.",
    );
  });

  it("is checked as the document is read", async () => {
    assert.equal(generatedProblem({ prompt: "a", provider: "openai" }), null);
    assert.equal(
      generatedProblem({ prompt: "a", provider: "openai", model: "m" }),
      null,
    );
    assert.equal(
      generatedProblem({ prompt: "a", provider: "google", cost: 0.134 }),
      null,
    );
    for (const wrong of [
      { prompt: "a", provider: "google", cost: -1 },
      { prompt: "a", provider: "google", cost: 1001 },
      { prompt: "a", provider: "google", cost: "0.1" },
      null,
      { prompt: 1, provider: "openai" },
      { prompt: "x".repeat(4001), provider: "openai" },
      { prompt: "a", provider: "Open AI" },
      { prompt: "a", provider: 2 },
      { prompt: "a", provider: "openai", model: 3 },
      { prompt: "a", provider: "openai", model: "m".repeat(81) },
    ]) {
      assert.match(String(generatedProblem(wrong)), /prompt/);
    }
    const space: Workspace = {
      history: new History(createDocument()),
      client: "Promptline",
      changed: () => {},
      attachment: () => new Uint8Array(PNG),
    };
    const add = TOOLS.find((each) => each.name === "add_picture");
    assert.ok(add);
    const { id } = (await add.run(space, {
      file: "a.png",
      x: 0,
      y: 0,
    } as never)) as { id: string };
    const placed = space.history.document.objects[id] as Picture;
    checkObject({ ...placed, generated: { prompt: "a", provider: "openai" } });
    assert.throws(
      () =>
        checkObject({
          ...placed,
          generated: { prompt: 5 },
        } as unknown as DrawObject),
      /The request of .* is wrong/,
    );
  });
});
