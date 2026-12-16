import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  heapBytes,
  isKitTrap,
  kitLife,
  MOST_RENEWALS,
  RENEWED_SHOWN,
  showRenewed,
} from "../src/renderer/canvas/kit-life.ts";

/** A trap of WebAssembly, as an access beyond its memory throws one. */
async function trap(): Promise<unknown> {
  // (module (memory 1) (func (export "f") (drop (i32.load (i32.const 70000)))))
  const bytes = Uint8Array.from([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x04, 0x01, 0x60,
    0x00, 0x00, 0x03, 0x02, 0x01, 0x00, 0x05, 0x03, 0x01, 0x00, 0x01, 0x07,
    0x05, 0x01, 0x01, 0x66, 0x00, 0x00, 0x0a, 0x0c, 0x01, 0x0a, 0x00, 0x41,
    0xf0, 0xa2, 0x04, 0x28, 0x02, 0x00, 0x1a, 0x0b,
  ]);
  const { instance } = await WebAssembly.instantiate(bytes);
  try {
    (instance.exports.f as () => void)();
  } catch (error) {
    return error;
  }
  return null;
}

describe("CanvasKit made anew where it broke", () => {
  it("knows a trap of WebAssembly and an abort of CanvasKit from other errors", async () => {
    const trapped = await trap();
    assert.ok(trapped instanceof WebAssembly.RuntimeError);
    assert.match(String((trapped as Error).message), /out of bounds/);
    assert.equal(isKitTrap(trapped), true);
    // As the page hears it: an error, its message, or text.
    assert.equal(isKitTrap(new Error("memory access out of bounds")), true);
    assert.equal(isKitTrap("RuntimeError: memory access out of bounds"), true);
    assert.equal(isKitTrap("RuntimeError: unreachable"), true);
    assert.equal(isKitTrap(new Error("Aborted(OOM)")), true);
    assert.equal(isKitTrap(new Error("Cannot read properties of null")), false);
    assert.equal(
      isKitTrap("The chat failed: memory access out of bounds"),
      false,
    );
    assert.equal(isKitTrap(undefined), false);
  });

  it("draws through a stand-in that goes on to the new CanvasKit", () => {
    const first = { name: "first", size: 1 } as { name: string; size: number };
    const life = kitLife(first);
    assert.equal(life.kit.name, "first");
    assert.equal("size" in life.kit, true);
    life.kit.size = 2;
    assert.equal(first.size, 2);
    assert.equal(life.renewals, 0);
    const fresh = { name: "fresh", size: 0 };
    life.renew(fresh);
    assert.equal(life.kit.name, "fresh");
    assert.equal("missing" in life.kit, false);
    assert.equal(life.renewals, 1);
    assert.ok(MOST_RENEWALS >= 1);
  });

  it("reads the size of CanvasKit's memory, 0 for a kit without", () => {
    assert.equal(heapBytes({ HEAPU8: new Uint8Array(65536) }), 65536);
    assert.equal(heapBytes({}), 0);
  });

  it("tells once that the canvas started again, in a note that goes by itself", () => {
    const appended: {
      className: string;
      role: string | null;
      text: string;
      removed: boolean;
    }[] = [];
    const root = {
      body: {
        dataset: {} as Record<string, string>,
        append: (note: (typeof appended)[number]) => appended.push(note),
      },
      createElement: () => {
        const note = {
          className: "",
          role: null as string | null,
          text: "",
          removed: false,
          setAttribute: (_name: string, value: string) => {
            note.role = value;
          },
          set textContent(value: string) {
            note.text = value;
          },
          remove: () => {
            note.removed = true;
          },
        };
        return note;
      },
    } as unknown as Parameters<typeof showRenewed>[0];
    const later: { go: () => void; ms: number }[] = [];
    const wait = (go: () => void, ms: number) => later.push({ go, ms });
    showRenewed(root, "Started again", 1, wait);
    showRenewed(root, "Started again", 2, wait);
    assert.equal(appended.length, 1);
    assert.equal(appended[0]?.className, "canvas-renewed");
    assert.equal(appended[0]?.role, "status");
    assert.equal(appended[0]?.text, "Started again");
    assert.equal(root.body.dataset.canvasRenewed, "2");
    assert.deepEqual(
      later.map((each) => each.ms),
      [RENEWED_SHOWN],
    );
    later[0]?.go();
    assert.equal(appended[0]?.removed, true);
  });

  it("waits with the timers of the page where it is given none", () => {
    const root = {
      body: { dataset: { canvasRenewed: "1" } as Record<string, string> },
      createElement: () => assert.fail("no second note"),
    } as unknown as Parameters<typeof showRenewed>[0];
    showRenewed(root, "Started again", 2);
    assert.equal(root.body.dataset.canvasRenewed, "2");
  });
});
