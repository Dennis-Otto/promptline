/**
 * The pictures of the chat that a phone loads by their keys, as docs/phone.md says: a
 * picture kept in the chat from its data, and a picture of a slideshow or one sent
 * with a message from its file while the app has it. Each comes whole, or small for
 * the chat of the phone, which the app makes once with the codec of Electron.
 */
import { createHash } from "node:crypto";
import type { ChatLog, SlidePicture } from "../shared/chat-log.ts";
import { chatPictureKey, shrunk } from "../shared/phone.ts";
import type { NamedPicture, SketchPicture } from "../shared/sketch.ts";

/** The longer side of the small picture that the chat of the phone shows, in pixels. */
export const THUMB_PIXELS = 320;

/**
 * The longer side of the preview of a picture of a slideshow that the chat keeps, in
 * pixels: the phone shows it, and the window once the file of the picture is gone.
 */
export const SLIDE_PIXELS = 480;

/** The longer side of a picture of the chat as the agent sees it, in pixels: enough to tell drafts apart, few tokens. */
export const AGENT_PIXELS = 384;

/** A picture made small, as the codec of Electron holds it. */
interface SmallPicture {
  /** Its pixels, four bytes each, the fourth its alpha, by which the others are dimmed already. */
  toBitmap(): Buffer;
  toJPEG(quality: number): Buffer;
}

/** The codec of pictures of Electron, nativeImage, as far as the app uses it. */
export interface PictureCodec {
  createFromBuffer(buffer: Buffer): {
    isEmpty(): boolean;
    getSize(): { width: number; height: number };
    resize(options: {
      width: number;
      height: number;
      quality?: "good";
    }): SmallPicture;
  };
  createFromBitmap(
    pixels: Buffer,
    size: { width: number; height: number },
  ): Pick<SmallPicture, "toJPEG">;
}

/**
 * The pixels of a picture on white, where some of them are clear; null for one that is
 * opaque. A JPEG keeps no alpha: the codec wrote what is clear as black, so that a
 * black logo without a background became a black square.
 */
export function onWhite(pixels: Buffer): Buffer | null {
  let made: Buffer | null = null;
  for (let at = 3; at < pixels.length; at += 4) {
    const clear = 255 - (pixels[at] as number);
    if (clear > 0) {
      made ??= Buffer.from(pixels);
      for (let part = at - 3; part < at; part += 1) {
        made[part] = Math.min(255, (pixels[part] as number) + clear);
      }
      made[at] = 255;
    }
  }
  return made;
}

/**
 * Makes a picture small, as a JPEG whose longer side is at most `longest` pixels, what
 * is clear of it on white; null where the codec can't read it, or where there is no
 * codec, as in the tests.
 */
export function shrinker(
  codec?: PictureCodec,
): (bytes: Uint8Array, longest?: number) => Uint8Array | null {
  return (bytes, longest = THUMB_PIXELS) => {
    if (!codec) {
      return null;
    }
    const picture = codec.createFromBuffer(Buffer.from(bytes));
    if (picture.isEmpty()) {
      return null;
    }
    const { width, height } = picture.getSize();
    const size = shrunk(width, height, longest);
    const small = picture.resize({ ...size, quality: "good" });
    const pixels = onWhite(small.toBitmap());
    const opaque = pixels ? codec.createFromBitmap(pixels, size) : small;
    return new Uint8Array(opaque.toJPEG(80));
  };
}

/** The codec of Electron as far as a picture for the agent is made smaller by it. */
export interface CompactCodec {
  createFromBuffer(buffer: Buffer): {
    isEmpty(): boolean;
    /** Its pixels, four bytes each, the fourth its alpha. */
    toBitmap(): Buffer;
    toJPEG(quality: number): Buffer;
  };
}

/** The quality of the JPEG that stands for a picture for the agent. */
export const COMPACT_QUALITY = 90;

/** The most that the JPEG may weigh of the PNG that it stands for, else the PNG stays. */
export const COMPACT_SHARE = 0.8;

/**
 * Makes a picture for the agent smaller, as a JPEG where it is opaque and the JPEG
 * weighs less than COMPACT_SHARE of it; null where it stays as it is, or where there is
 * no codec, as in the tests. Each picture goes with every request of the agent after
 * it, so its bytes slow each of them: the previews of the chats were half as large so.
 */
export function compacter(
  codec?: CompactCodec,
): (png: Uint8Array) => { image: Uint8Array; type: "image/jpeg" } | null {
  return (png) => {
    const picture = codec?.createFromBuffer(Buffer.from(png));
    if (!picture || picture.isEmpty()) {
      return null;
    }
    const pixels = picture.toBitmap();
    for (let at = 3; at < pixels.length; at += 4) {
      if (pixels[at] !== 255) {
        return null;
      }
    }
    const jpeg = picture.toJPEG(COMPACT_QUALITY);
    return jpeg.length < png.length * COMPACT_SHARE
      ? { image: new Uint8Array(jpeg), type: "image/jpeg" }
      : null;
  };
}

/** A picture by its type and its bytes, as the server of the phone sends it. */
export interface ChatPicture {
  readonly type: string;
  readonly data: Uint8Array;
}

/** The type of a picture by its first bytes: PNG, JPEG, GIF or WebP. */
export function pictureType(bytes: Uint8Array): string {
  const start = Buffer.from(bytes.subarray(0, 12));
  if (start.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) {
    return "image/png";
  }
  if (start[0] === 0xff && start[1] === 0xd8) {
    return "image/jpeg";
  }
  if (start.subarray(0, 3).toString("latin1") === "GIF") {
    return "image/gif";
  }
  return start.subarray(8, 12).toString("latin1") === "WEBP"
    ? "image/webp"
    : "application/octet-stream";
}

/** The bytes of a data URL of base64. */
function dataOf(url: string): Uint8Array {
  return new Uint8Array(Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
}

/** The key of a file sent with a message, by its bytes. */
export function fileKey(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex").slice(0, 24);
}

/** The most small pictures that the app keeps made. */
const KEPT_THUMBS = 64;

/** The pictures of the chat by their keys, for the phone. */
export class ChatPictures {
  readonly #files = new Map<string, string>();
  readonly #thumbs = new Map<string, ChatPicture>();
  readonly #read: (file: string) => Uint8Array;
  readonly #shrink: (bytes: Uint8Array) => Uint8Array | null;

  /**
   * `read` gives the bytes of a file of the chat, or throws for one that the app no
   * longer has; `shrink` makes a picture small, or gives null.
   */
  constructor(
    read: (file: string) => Uint8Array,
    shrink: (bytes: Uint8Array) => Uint8Array | null,
  ) {
    this.#read = read;
    this.#shrink = shrink;
  }

  /** A file of the chat by its key, such as a picture sent with a message. */
  add(key: string, file: string): void {
    this.#files.set(key, file);
  }

  /** The file of a picture sent with a message by its key, while the app has it. */
  file(key: string): string | undefined {
    return this.#files.get(key);
  }

  /**
   * A picture of the chat by its key, whole or small; null for a key that the chat
   * doesn't show. A picture of a slideshow whose file is gone comes as its preview.
   */
  get(key: string, log: ChatLog, small: boolean): ChatPicture | null {
    let whole: Uint8Array | null = null;
    let preview: Uint8Array | null = null;
    for (const entry of [...log.entries].reverse()) {
      if (entry.type === "picture" && chatPictureKey(entry.src) === key) {
        whole = dataOf(entry.src);
        break;
      }
      const slide =
        entry.type === "pictures" || entry.type === "views"
          ? entry.pictures.find((picture) => picture.key === key)
          : undefined;
      if (slide) {
        whole = this.#file(slide.path);
        preview = slide.thumb ? dataOf(slide.thumb) : null;
        break;
      }
    }
    const file = this.#files.get(key);
    whole ??= file === undefined ? null : this.#file(file);
    if (small && preview) {
      return { type: pictureType(preview), data: preview };
    }
    if (!whole) {
      return preview ? { type: pictureType(preview), data: preview } : null;
    }
    if (!small) {
      return { type: pictureType(whole), data: whole };
    }
    const kept = this.#thumbs.get(key);
    if (kept) {
      return kept;
    }
    const made = this.#shrink(whole);
    const thumb = made
      ? { type: "image/jpeg", data: made }
      : { type: pictureType(whole), data: whole };
    this.#thumbs.set(key, thumb);
    if (this.#thumbs.size > KEPT_THUMBS) {
      this.#thumbs.delete(this.#thumbs.keys().next().value as string);
    }
    return thumb;
  }

  /**
   * The picture of the chat that a sketch marks up, by its key or its file, as the agent
   * knows it: what made it, its file and its key, and what tells it from the others,
   * the newest that the chat shows; one that the chat no longer shows by its key alone.
   * None for the photo of the bed, which is no picture of the chat, or for no picture.
   */
  named(
    picture: SketchPicture | undefined,
    log: ChatLog,
  ): NamedPicture | undefined {
    if (!picture || "bed" in picture) {
      return undefined;
    }
    const key = "key" in picture ? picture.key : undefined;
    const wanted = (each: SlidePicture) =>
      key === undefined
        ? "path" in picture && each.path === picture.path
        : each.key === key;
    for (const entry of [...log.entries].reverse()) {
      if (entry.type === "pictures" || entry.type === "views") {
        const at = entry.pictures.findIndex(wanted);
        const found = entry.pictures[at];
        if (found && entry.type === "views") {
          return {
            kind: "view",
            key: found.key,
            path: found.path,
            title: entry.title,
          };
        }
        if (found) {
          return {
            kind: "generated",
            key: found.key,
            path: found.path,
            number: { at: at + 1, of: entry.pictures.length },
          };
        }
      } else if (
        entry.type === "picture" &&
        chatPictureKey(entry.src) === key
      ) {
        return { kind: "chosen", key };
      } else if (entry.type === "user" && key !== undefined) {
        const chip = entry.chips.find((each) => each.key === key);
        const file = this.#files.get(key);
        if (chip) {
          return {
            kind: "photo",
            key,
            name: chip.name,
            ...(file === undefined ? {} : { path: file }),
          };
        }
      }
    }
    return key === undefined ? { kind: "unknown" } : { kind: "unknown", key };
  }

  /** The bytes of a file of the chat; null where the app no longer has it. */
  #file(file: string): Uint8Array | null {
    try {
      return this.#read(file);
    } catch {
      return null;
    }
  }
}
