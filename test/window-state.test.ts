import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  placement,
  readPlacement,
  writePlacement,
} from "../src/main/window-state.ts";

const display = { x: 0, y: 0, width: 1920, height: 1040 };
const right = { x: 1920, y: 0, width: 2560, height: 1400 };
const bounds = { x: 100, y: 80, width: 1200, height: 800 };

describe("the place of the window", () => {
  it("is maximized the first time, and whenever nothing was kept", () => {
    for (const kept of [undefined, null, "x", {}, { maximized: false }]) {
      assert.deepEqual(placement(kept, [display]), { maximized: true });
    }
  });

  it("is as the user left it: in its size and place, or maximized above it", () => {
    assert.deepEqual(placement({ bounds, maximized: false }, [display]), {
      bounds,
      maximized: false,
    });
    assert.deepEqual(placement({ bounds, maximized: true }, [display]), {
      bounds,
      maximized: true,
    });
    // On a second display, where it was.
    const there = { x: 2200, y: 100, width: 1400, height: 900 };
    assert.deepEqual(placement({ bounds: there }, [display, right]), {
      bounds: there,
      maximized: false,
    });
  });

  it("opens maximized where its display is gone or it would be out of reach", () => {
    const there = { x: 2200, y: 100, width: 1400, height: 900 };
    assert.deepEqual(placement({ bounds: there }, [display]), {
      maximized: true,
    });
    // Its title bar above the top of the display, or just a sliver of it on the side.
    for (const away of [
      { ...bounds, y: -500 },
      { ...bounds, x: 1820 },
      { ...bounds, x: -1150 },
    ]) {
      assert.deepEqual(placement({ bounds: away }, [display]), {
        maximized: true,
      });
    }
  });

  it("takes no size smaller than the window allows, and no broken numbers", () => {
    for (const broken of [
      { ...bounds, width: 400 },
      { ...bounds, height: 300 },
      { ...bounds, x: 1.5 },
      { ...bounds, y: "80" },
      { x: 1, y: 2 },
    ]) {
      assert.deepEqual(placement({ bounds: broken }, [display]), {
        maximized: true,
      });
    }
  });

  it("is kept in a file, which gives it back; a broken or missing file gives it maximized", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "promptline-window-"));
    const file = path.join(folder, "window.json");
    assert.deepEqual(readPlacement(file, [display]), { maximized: true });
    writeFileSync(file, "{ broken");
    assert.deepEqual(readPlacement(file, [display]), { maximized: true });
    writePlacement(file, { bounds, maximized: false });
    assert.deepEqual(readPlacement(file, [display]), {
      bounds,
      maximized: false,
    });
  });
});
