import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_PICTURES,
  PICTURE_FROM,
  type PictureOf,
  TabPictures,
} from "../src/renderer/tab-pictures.ts";

/** Pictures as plain records of what each copy showed, and how many were made. */
function pictures() {
  let made = 0;
  let shown = "Probe";
  const kept = new TabPictures<{ copied: string; of?: PictureOf }>(
    () => {
      made += 1;
      return { copied: "" };
    },
    (into, of) => {
      into.copied = shown;
      into.of = of;
    },
  );
  return {
    kept,
    made: () => made,
    show: (what: string) => {
      shown = what;
    },
  };
}

const AT: PictureOf = { revision: 3, width: 800, height: 600, dark: false };

describe("TabPictures", () => {
  it("keeps the picture of a tab with a large drawing, and shows it as it was drawn", () => {
    const { kept, made, show } = pictures();
    kept.keep(1, AT, PICTURE_FROM);
    assert.deepEqual(kept.picture(1, AT), { copied: "Probe", of: AT });
    // The next drawing of the tab copies into the same picture.
    show("Muster");
    const later = { ...AT, revision: 4 };
    kept.keep(1, later, PICTURE_FROM + 1);
    assert.deepEqual(kept.picture(1, later), { copied: "Muster", of: later });
    assert.equal(made(), 1);
    assert.equal(kept.picture(2, AT), null);
  });

  it("shows no picture of another step, size or look than the canvas would draw", () => {
    const { kept } = pictures();
    kept.keep(1, AT, PICTURE_FROM);
    for (const now of [
      { ...AT, revision: 4 },
      { ...AT, revision: undefined },
      { ...AT, width: 801 },
      { ...AT, height: 601 },
      { ...AT, dark: true },
    ]) {
      assert.equal(kept.picture(1, now), null);
    }
  });

  it("keeps no picture of a small drawing, and forgets the one before", () => {
    const { kept, made } = pictures();
    kept.keep(1, AT, PICTURE_FROM);
    kept.keep(1, AT, PICTURE_FROM - 1);
    assert.equal(kept.picture(1, AT), null);
    kept.keep(2, AT, 0);
    assert.equal(made(), 1);
  });

  it("keeps the pictures of the tabs drawn last only", () => {
    const { kept } = pictures();
    for (let tab = 1; tab <= MAX_PICTURES + 1; tab += 1) {
      kept.keep(tab, AT, PICTURE_FROM);
    }
    assert.equal(kept.picture(1, AT), null);
    assert.ok(kept.picture(2, AT));
    // A tab drawn again is the last drawn.
    kept.keep(2, AT, PICTURE_FROM);
    kept.keep(MAX_PICTURES + 2, AT, PICTURE_FROM);
    assert.ok(kept.picture(2, AT));
    assert.equal(kept.picture(3, AT), null);
  });

  it("forgets the picture of a tab that closed", () => {
    const { kept } = pictures();
    kept.keep(1, AT, PICTURE_FROM);
    kept.forget(1);
    assert.equal(kept.picture(1, AT), null);
  });
});
