import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { type ChatLog, chatLogFrom } from "../src/shared/chat-log.ts";
import {
  BLOB_LEAST,
  BLOB_REFERENCE,
  BLOBS,
  packProject,
  unpackProjectFile,
} from "../src/shared/document/file.ts";
import { migrated } from "../src/shared/document/migrations.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  FORMAT_VERSION,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { documentSvg } from "../src/shared/document/svg.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { encodePng } from "../src/shared/png.ts";

/** A PNG of noise, which no zip packs smaller, as a data URL; each seed its own. */
function noisePng(seed: number, side = 40): string {
  const rgba = new Uint8Array(side * side * 4);
  let state = seed * 2654435761;
  for (let at = 0; at < rgba.length; at += 1) {
    state = (state * 1103515245 + 12345) >>> 0;
    rgba[at] = at % 4 === 3 ? 255 : state >>> 24;
  }
  return `data:image/png;base64,${Buffer.from(
    encodePng({ width: side, height: side, rgba }),
  ).toString("base64")}`;
}

/** The SHA-256 of the bytes of a data URL in hex, as the file names its entry. */
const hashOf = (url: string) =>
  createHash("sha256")
    .update(Buffer.from(url.slice(url.indexOf(",") + 1), "base64"))
    .digest("hex");

/** A picture of 30 mm at a place, engraved, from a data URL and those it keeps. */
function picture(
  id: string,
  src: string,
  more: Partial<Record<"original" | "unscaled", string>> = {},
): DrawObject {
  return {
    id,
    kind: "image",
    name: id,
    transform: [1, 0, 0, 1, 10, 10],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 30,
    height: 30,
    src,
    ...more,
  } as DrawObject;
}

/** A document of the pictures on its one layer, engraved. */
function withPictures(...pictures: DrawObject[]): Document {
  const document = createDocument({ width: 200, height: 200 });
  const layer = document.layers[0]?.id as string;
  return applyAll(document, [
    { type: "update-layer", id: layer, patch: { process: "engrave-raster" } },
    ...pictures.map(
      (object, index) =>
        ({ type: "add-object", object, layer, index }) as Operation,
    ),
  ]).document;
}

const photo = noisePng(1);
const kept = noisePng(2);
const chatPicture = noisePng(3);
// A font of the document is no picture: the zip packs it.
const font = `data:font/ttf;base64,${Buffer.alloc(6000, 7).toString("base64")}`;

describe("the pictures of a project file of the format 3", () => {
  it("are each an entry of its own by the SHA-256 of its bytes, once, and open as they were", () => {
    const document = applyAll(
      withPictures(
        picture("photo", photo, { original: photo, unscaled: kept }),
        picture("again", photo),
      ),
      [
        {
          type: "set-bed",
          bed: {
            shown: true,
            kept: true,
            photo: {
              src: kept,
              x: 0,
              y: 0,
              width: 200,
              height: 200,
              taken: "2026-12-15T10:00:00.000Z",
              camera: "far",
              thickness: 3,
            },
          },
        } as Operation,
        {
          type: "set-font",
          family: "Probe",
          font: { family: "Probe", src: font },
        },
      ],
    ).document;
    const chat: ChatLog = {
      entries: [
        { type: "picture", src: chatPicture },
        { type: "picture", src: photo },
        // A text that only looks like a reference stays a text.
        {
          type: "user",
          prompt: `${BLOB_REFERENCE}${"0".repeat(64)}`,
          chips: [],
        },
      ],
    } as unknown as ChatLog;
    const bytes = packProject(document, "0.1.0", chat);
    const files = unzipSync(bytes);
    const manifest = JSON.parse(
      strFromU8(files["manifest.json"] as Uint8Array),
    );
    assert.deepEqual(manifest, {
      format: "promptline",
      version: FORMAT_VERSION,
      app: "0.1.0",
      blobs: {
        [hashOf(kept)]: "image/png",
        [hashOf(font)]: "font/ttf",
        [hashOf(photo)]: "image/png",
        [hashOf(chatPicture)]: "image/png",
      },
    });
    // The manifest first, the JSON, then the pictures as they are, each once.
    assert.deepEqual(Object.keys(files).slice(0, 3), [
      "manifest.json",
      "document.json",
      "chat.json",
    ]);
    assert.deepEqual(
      Object.keys(files).slice(3).sort(),
      [photo, kept, font, chatPicture]
        .map((url) => `${BLOBS}${hashOf(url)}`)
        .sort(),
    );
    assert.deepEqual(
      files[`${BLOBS}${hashOf(photo)}`],
      new Uint8Array(Buffer.from(photo.split(",")[1] as string, "base64")),
    );
    const json = strFromU8(files["document.json"] as Uint8Array);
    assert.ok(!json.includes("data:image/png;base64,iVBOR"));
    assert.ok(json.includes(`"${BLOB_REFERENCE}${hashOf(photo)}"`));
    // The zip stores the pictures as they are: packed already.
    const methods = new Map<string, number>();
    unzipSync(bytes, {
      filter: (file) => {
        methods.set(file.name, file.compression);
        return false;
      },
    });
    assert.equal(methods.get(`${BLOBS}${hashOf(photo)}`), 0);
    assert.equal(methods.get("document.json"), 8);
    const opened = unpackProjectFile(bytes);
    assert.deepEqual(opened.document, document);
    assert.deepEqual(opened.chat, chatLogFrom(chat));
    // The same picture is the same string in memory, wherever it stands.
    const photoOf = (id: string) =>
      (opened.document.objects[id] as Extract<DrawObject, { kind: "image" }>)
        .src;
    assert.equal(photoOf("photo"), photoOf("again"));
  });

  it("keeps a font as an entry that the zip packs, and a small or odd data URL in the JSON", () => {
    // A data URL that isn't base64, or whose base64 wouldn't come back the same, as
    // one without its padding.
    const padded = [40, 41, 42, 43]
      .map((side) => noisePng(5, side))
      .find((url) => url.endsWith("=")) as string;
    const unpadded = padded.replace(/=+$/, "");
    const plain = `data:text/plain,${"a".repeat(BLOB_LEAST)}`;
    const broken = `data:image/png;base64,${"*".repeat(BLOB_LEAST)}`;
    const small = noisePng(4, 4);
    assert.ok(small.length < BLOB_LEAST);
    const chat = {
      entries: [
        { type: "picture", src: unpadded },
        { type: "user", prompt: plain, chips: [] },
        { type: "user", prompt: broken, chips: [] },
        { type: "user", prompt: font, chips: [] },
        // The bytes of the font under another type stay as they are.
        {
          type: "user",
          prompt: font.replace("font/ttf", "font/otf"),
          chips: [],
        },
        { type: "picture", src: small },
      ],
    } as unknown as ChatLog;
    const bytes = packProject(withPictures(), "0.1.0", chat);
    const files = unzipSync(bytes);
    const manifest = JSON.parse(
      strFromU8(files["manifest.json"] as Uint8Array),
    );
    assert.deepEqual(manifest.blobs, { [hashOf(font)]: "font/ttf" });
    const methods = new Map<string, number>();
    unzipSync(bytes, {
      filter: (file) => {
        methods.set(file.name, file.compression);
        return false;
      },
    });
    assert.equal(methods.get(`${BLOBS}${hashOf(font)}`), 8);
    assert.deepEqual(unpackProjectFile(bytes).chat, chatLogFrom(chat));
  });

  it("opens without the pictures where the file has none, and says which entry it lacks", () => {
    const document = withPictures(picture("photo", photo));
    const files = unzipSync(packProject(document, "0.1.0"));
    const manifest = strFromU8(files["manifest.json"] as Uint8Array);
    const lacking = (changed: Record<string, Uint8Array>) =>
      assert.throws(
        () => unpackProjectFile(zipSync(changed)),
        (error: Error) =>
          error instanceof DocumentError &&
          error.message.includes(`lacks the entry ${BLOBS}${hashOf(photo)}`),
      );
    const { [`${BLOBS}${hashOf(photo)}`]: _entry, ...without } = files;
    lacking(without);
    // A reference that the manifest doesn't name stays as it is, which is no picture.
    assert.throws(
      () =>
        unpackProjectFile(
          zipSync({
            ...files,
            "manifest.json": strToU8(
              manifest.replace(/"blobs": \{[^}]*\}/, '"blobs": {}'),
            ),
          }),
        ),
      /is a data URL of PNG or JPEG/,
    );
    // A picture of an entry of another type is checked as any, and refused.
    assert.throws(
      () =>
        unpackProjectFile(
          zipSync({
            ...files,
            "manifest.json": strToU8(
              manifest.replace("image/png", "image/webp"),
            ),
          }),
        ),
      /is a data URL of PNG or JPEG/,
    );
    // An entry without a byte vouches for no picture.
    assert.throws(
      () =>
        unpackProjectFile(
          zipSync({ ...files, [`${BLOBS}${hashOf(photo)}`]: new Uint8Array() }),
        ),
      /is a data URL of PNG or JPEG/,
    );
    // The previews of the pictures of the chat come back too.
    const views = {
      session: null,
      entries: [
        {
          type: "views",
          title: "The box",
          pictures: [{ path: "/box.png", key: "box", thumb: chatPicture }],
        },
      ],
    } as unknown as ChatLog;
    assert.deepEqual(
      unpackProjectFile(packProject(document, "0.1.0", views)).chat,
      views,
    );
    // A chat that names a picture that the file lacks is no chat; the drawing opens.
    const withChat = unzipSync(
      packProject(document, "0.1.0", {
        entries: [{ type: "picture", src: chatPicture }],
      } as unknown as ChatLog),
    );
    const { [`${BLOBS}${hashOf(chatPicture)}`]: _chat, ...chatless } = withChat;
    const opened = unpackProjectFile(zipSync(chatless));
    assert.deepEqual(opened.document, document);
    assert.deepEqual(opened.chat.entries, []);
  });

  it("is refused by a Promptline of the format 2 with the word that a newer one reads it", () => {
    const document = withPictures(picture("photo", photo));
    const files = unzipSync(packProject(document, "0.1.0"));
    const raw = JSON.parse(strFromU8(files["document.json"] as Uint8Array));
    assert.equal(raw.version, 3);
    assert.throws(
      () => migrated(raw, 2),
      /The document has the format 3; this Promptline reads up to the format 2\. A newer Promptline reads it\./,
    );
  });

  it("gives the same exports after a save and an open, to the byte", () => {
    const document = withPictures(
      picture("photo", photo, { original: kept }),
      picture("other", chatPicture),
    );
    const opened = unpackProjectFile(packProject(document, "0.1.0")).document;
    assert.equal(documentSvg(opened).svg, documentSvg(document).svg);
    const xs = (of: Document) => {
      let ids = 0;
      return documentXs(of, "probe", 1_765_000_000_000, () => {
        ids += 1;
        return `id-${ids}`;
      }).bytes;
    };
    assert.deepEqual(xs(opened), xs(document));
  });
});
