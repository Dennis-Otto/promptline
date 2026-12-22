// The texts that the page of the phone brings, as scripts/phone-texts.ts finds them: all
// that its code names, and none of the rest.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { build } from "esbuild";
import {
  namedKeys,
  phoneKeys,
  phoneTexts,
  textsWith,
} from "../scripts/phone-texts.ts";
import { MESSAGES } from "../src/shared/i18n.ts";

describe("the texts of the page of the phone", () => {
  it("are those that its code names, whole or by their beginning", () => {
    const keys = ["a.one", "a.two", "guide.next", "guide.step", "b.c.d", "b.e"];
    assert.deepEqual(
      namedKeys(
        // biome-ignore lint/suspicious/noTemplateCurlyInString: code as esbuild writes it.
        'text("a.one"); text(`guide.${kind}`); text("b.c." + name); "x.png"',
        keys,
      ),
      ["a.one", "guide.next", "guide.step", "b.c.d"],
    );
  });

  it("leave out what only the window says, in both languages", async () => {
    const keys = await phoneKeys();
    // The last one is what the module of the texts itself names a plate with.
    for (const key of [
      "phone.prompt",
      "guide.next",
      "model3d.hintTouch",
      "plates.named",
    ]) {
      assert.ok(keys.includes(key), key);
    }
    for (const key of ["quote.title", "ironGuide.lift", "settings.title"]) {
      assert.ok(!keys.includes(key), key);
    }
    assert.ok(keys.length < Object.keys(MESSAGES.en).length / 4);
    const { outputFiles } = await build({
      stdin: {
        contents: textsWith(["phone.prompt", "phone.ask"]),
        loader: "ts",
      },
      write: false,
      format: "esm",
    });
    const texts = (await import(
      `data:text/javascript;base64,${Buffer.from(outputFiles[0]?.contents ?? []).toString("base64")}`
    )) as typeof import("../src/shared/i18n.ts");
    assert.deepEqual(texts.MESSAGES, {
      en: {
        "phone.prompt": MESSAGES.en["phone.prompt"],
        "phone.ask": MESSAGES.en["phone.ask"],
      },
      de: {
        "phone.prompt": MESSAGES.de["phone.prompt"],
        "phone.ask": MESSAGES.de["phone.ask"],
      },
    });
    assert.equal(
      texts.textOf("de")("phone.ask", { count: 2 }),
      "Dazu schreiben (2)",
    );
  });

  it("make the page less than half as large", async () => {
    const { outputFiles } = await build({
      entryPoints: ["src/renderer/phone/index.ts"],
      write: false,
      bundle: true,
      minify: true,
      format: "esm",
      platform: "browser",
      plugins: [await phoneTexts()],
    });
    const size = outputFiles[0]?.contents.length ?? 0;
    assert.ok(size < 256_000, `phone.js has ${size} bytes.`);
  });
});
