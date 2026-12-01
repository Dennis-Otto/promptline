import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contextMenu } from "../src/renderer/menu.ts";
import { copiedStyle, pasteStyleEdit } from "../src/renderer/tools/edit.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const welcome = welcomeDocument();

describe("copying a style", () => {
  it("takes the look and the process of the first of the selection", () => {
    assert.deepEqual(copiedStyle(welcome, ["star", "circle"]), {
      style: welcome.objects.star?.style,
      process: welcome.objects.star?.process,
    });
    assert.equal(copiedStyle(welcome, []), null);
  });

  it("gives it to the selection as one step, a picture the process alone", () => {
    const copied = {
      style: { fill: "#ff0000", stroke: "#00ff00", strokeWidth: 1 },
      process: "score" as const,
    };
    const edit = pasteStyleEdit(welcome, ["circle", "title"], copied);
    assert.ok(edit);
    assert.equal(edit.label, "Paste the style onto 2 object(s)");
    const pasted = applyAll(welcome, edit.operations).document;
    assert.deepEqual(pasted.objects.circle?.style, copied.style);
    assert.equal(pasted.objects.title?.process, "score");
    // What has the style already changes nothing.
    assert.equal(pasteStyleEdit(pasted, ["circle"], copied), null);
    const withPicture = applyAll(welcome, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: {
          id: "photo",
          kind: "image",
          name: "Photo",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 1,
          height: 1,
          src: "data:image/png;base64,AA==",
        },
      },
    ] as never).document;
    const picture = pasteStyleEdit(withPicture, ["photo"], copied);
    assert.deepEqual(picture?.operations, [
      { type: "update-object", id: "photo", patch: { process: "score" } },
    ]);
  });

  it("is pasted from the menu only once a style was copied", () => {
    const paste = (canPasteStyle?: boolean) =>
      contextMenu({
        selected: 1,
        canPaste: false,
        gridShown: true,
        snapping: true,
        ...(canPasteStyle === undefined ? {} : { canPasteStyle }),
      }).find((item) => !("separator" in item) && item.id === "paste-style");
    assert.equal((paste(true) as { enabled: boolean }).enabled, true);
    assert.equal((paste() as { enabled: boolean }).enabled, false);
  });
});
