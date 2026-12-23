import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { layerRows } from "../src/renderer/layers.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import { processLengths } from "../src/shared/document/length.ts";
import { withoutHelpers } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** The welcome document with its circle as a helper. */
const helped = () =>
  applyAll(welcomeDocument(), [
    { type: "update-object", id: "circle", patch: { helper: true } },
  ]).document;

describe("objects that only help to draw", () => {
  it("are left out of a copy for an export, which is the same without any", () => {
    const plain = welcomeDocument();
    assert.equal(withoutHelpers(plain), plain);
    const left = withoutHelpers(helped());
    assert.equal(left.objects.circle, undefined);
    assert.equal(
      left.layers.some((layer) => layer.objects.includes("circle")),
      false,
    );
    assert.throws(
      () =>
        applyAll(plain, [
          {
            type: "update-object",
            id: "circle",
            patch: { helper: "yes" } as never,
          },
        ]),
      /Whether the object circle only helps is true or false/,
    );
  });

  it("count for no length of the cuts, and no check of the fabrication", () => {
    const outside = applyAll(helped(), [
      {
        type: "update-object",
        id: "circle",
        patch: { transform: [1, 0, 0, 1, -500, -500] },
      },
    ]).document;
    const total = (document: typeof outside) =>
      processLengths(document).reduce((sum, each) => sum + each.length, 0);
    assert.ok(total(outside) < total(welcomeDocument()));
    assert.equal(
      checkDocument(outside).some((finding) => finding.ids.includes("circle")),
      false,
    );
  });

  it("are a toggle of the inspector, and purple in the tree", () => {
    const html = (ids: string[], document = helped()) =>
      inspectorHtml(
        inspect(document, ids, () => null, "de"),
        "de",
      );
    assert.match(
      html(["circle"]),
      /<label class="helper-row" title="Wird nicht exportiert, geschnitten oder geprüft"><input type="checkbox" data-act="helper" checked><span>Hilfsobjekt<\/span><\/label>/,
    );
    // Pressed only where every selected object helps; none without a selection.
    assert.match(html(["circle", "star"]), /data-act="helper"><span>/);
    // Beside it, whether the objects keep an area of the material free.
    assert.match(
      html(["circle"]),
      /<label class="helper-row" title="Ein Hilfsobjekt, das nie gelasert wird: [^"]+"><input type="checkbox" data-act="reserved"><span>Fläche freihalten<\/span><\/label>/,
    );
    const kept = applyAll(helped(), [
      { type: "update-object", id: "circle", patch: { reserved: true } },
    ]).document;
    assert.match(html(["circle"], kept), /data-act="reserved" checked>/);
    assert.match(html(["circle", "star"], kept), /data-act="reserved">/);
    assert.equal(html([]).includes("helper-row"), false);
    const rows = layerRows(helped());
    assert.match(
      rows,
      /<li class="node helper" data-object="circle"[^>]* title="Helper">/,
    );
  });

  it("are set by the chat, and its SVG leaves them out", () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const run = (name: string, args: Record<string, unknown>) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool);
      return tool.run(space, args as never);
    };
    const before = (run("export_svg", {}) as { svg: string }).svg;
    run("update_object", { id: "circle", helper: true });
    assert.equal(space.history.document.objects.circle?.helper, true);
    const after = (run("export_svg", {}) as { svg: string }).svg;
    assert.ok(after.length < before.length);
  });
});
