/**
 * A long chat made up for the tests of its speed, as a user's grows over weeks: 2000
 * entries in turns of eight: a message, the tools of the agent with their results,
 * its answer, now and then views of the 3D model, new pictures to choose from, a
 * picture kept or a guide as a PDF. Each picture is a small PNG of its own, drawn from numbers alone;
 * the files of the pictures and the guides are nowhere, as in a project from another
 * computer. Nothing in it is of a real user.
 */
import { crc32, deflateSync } from "node:zlib";
import type { ChatEntry } from "../src/shared/chat-log.ts";

/** A PNG of a size, in bands of colour that the seed shifts: small, and each its own. */
export function bandsPng(width: number, height: number, seed: number): Buffer {
  const row = width * 3 + 1;
  const raw = Buffer.alloc(row * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * row + 1 + x * 3;
      raw[at] = (x * 3 + seed * 37) % 256;
      raw[at + 1] = (y * 5 + seed * 11) % 256;
      raw[at + 2] = ((x + y) * 2 + seed * 53) % 256;
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, "ascii");
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, tail]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const thumb = (seed: number) =>
  `data:image/png;base64,${bandsPng(160, 120, seed).toString("base64")}`;

/**
 * The entries of a long chat, the oldest first, as many as asked: in each turn of eight
 * entries a message, two tools with their results, an answer, and by turns views of
 * the model, four new pictures, a picture kept or a guide as a PDF, then the end of
 * the turn. Each turn's words name its number, "Turn 17", for a search to find; the
 * keys and files of its pictures too, "view-17-0", "slide-17-2".
 */
export function longChatEntries(
  count: number,
  folder = "/nowhere",
): ChatEntry[] {
  const entries: ChatEntry[] = [];
  for (let turn = 1; entries.length < count; turn += 1) {
    entries.push({
      type: "user",
      prompt: `Turn ${turn}: make the lid ${turn} mm wider and engrave the name on it.`,
      chips: [],
    });
    for (let call = 0; call < 2; call += 1) {
      const id = `call-${turn}-${call}`;
      entries.push({
        type: "tool",
        id,
        name: "mcp__promptline__update_object",
        input: { id: "lid", width: 100 + turn },
      });
      entries.push({ type: "tool-result", id, ok: true });
    }
    entries.push({
      type: "text",
      text: `**Turn ${turn} done.** The lid is ${100 + turn} mm wide now:\n\n- the hinge moved with it\n- the name sits in the middle\n\nShall I nest the parts?`,
      replies: ["Yes, nest them", "Not yet"],
    });
    const kind = turn % 4;
    if (kind === 0) {
      entries.push({
        type: "views",
        title: `The box of turn ${turn}, from two sides`,
        pictures: [0, 1].map((at) => ({
          path: `${folder}/view-${turn}-${at}.png`,
          key: `view-${turn}-${at}`,
          thumb: thumb(turn * 8 + at),
        })),
      });
    } else if (kind === 1) {
      entries.push({
        type: "pictures",
        pictures: [0, 1, 2, 3].map((at) => ({
          path: `${folder}/slide-${turn}-${at}.png`,
          key: `slide-${turn}-${at}`,
          thumb: thumb(turn * 8 + 2 + at),
        })),
        ...(turn % 8 === 1 ? { chosen: 2 } : {}),
      });
    } else if (kind === 2) {
      entries.push({ type: "picture", src: thumb(turn * 8 + 6) });
    } else {
      entries.push({
        type: "download",
        file: `${folder}/guide-${turn}.pdf`,
        name: `Guide ${turn}.pdf`,
        size: 120_000 + turn,
        made: Date.UTC(2026, 11, 1) + turn * 60_000,
      });
    }
    entries.push({ type: "done", ok: true, text: "" });
  }
  return entries.slice(0, count);
}
