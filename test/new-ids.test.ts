import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { newIds } from "../src/shared/document/new-ids.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

describe("the ids of the many objects of one step", () => {
  it("are the lowest that neither the document nor the step has", () => {
    const welcome = welcomeDocument();
    const [object] = Object.values(welcome.objects);
    const document = {
      ...createDocument(),
      objects: { "path-2": object, "path-4": object },
      groups: { "path-1": { id: "path-1", name: "Set" } },
    } as Document;
    const { next: fresh } = newIds(document);
    assert.deepEqual(
      ["path", "layer", "path", "rect", "path", "layer"].map(fresh),
      ["path-3", "layer-2", "path-5", "rect-1", "path-6", "layer-3"],
    );
  });

  it("are looked for from the last of their kind, not each from the first", (t) => {
    const { next: fresh } = newIds(createDocument());
    const looked = t.mock.method(Set.prototype, "has");
    for (let count = 1; count <= 5000; count += 1) {
      fresh("path");
    }
    const lookups = looked.mock.callCount();
    looked.mock.restore();
    // One look among the layers and one among what the step took away, for each.
    assert.equal(lookups, 10_000);
    assert.equal(fresh("path"), "path-5001");
  });
});
