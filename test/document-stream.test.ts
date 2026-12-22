import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DocumentFeed } from "../src/main/document-feed.ts";
import {
  DocumentStream,
  type Pace,
  RUN_GAP,
  SLOW_SHOW,
  typesInField,
} from "../src/renderer/document-stream.ts";
import { asJson } from "../src/shared/as-json.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
import type { DocumentMessage } from "../src/shared/document/patch.ts";

/** A document with one rectangle of each id on its one layer. */
function withObjects(...ids: string[]): Document {
  let document = createDocument();
  const layer = document.layers[0]?.id as string;
  ids.forEach((id, index) => {
    document = apply(document, {
      type: "add-object",
      object: {
        id,
        kind: "rect",
        name: id,
        transform: [1, 0, 0, 1, 0, 0],
        style: DEFAULT_STYLE,
        process: null,
        width: 10,
        height: 5,
        cornerRadius: 0,
      } as DrawObject,
      layer,
      index,
    }).document;
  });
  return document;
}

/** A stream whose shows take longer than SLOW_SHOW on a clock of its own, and whose frames come when called. */
function slowStream() {
  let time = 0;
  const frames: (() => void)[] = [];
  const shown: Document[] = [];
  const pace: Pace = {
    now: () => time,
    frame: (show) => frames.push(show),
  };
  const stream = new DocumentStream(
    async () => {
      throw new Error("never asked");
    },
    (document) => {
      shown.push(document);
      time += SLOW_SHOW + 1;
    },
    undefined,
    pace,
  );
  const frame = () => frames.shift()?.();
  const wait = (ms: number) => {
    time += ms;
  };
  // A copy, which an assertion on it doesn't narrow for the next.
  const seen = () => [...shown];
  return { stream, seen, frames, frame, wait };
}

describe("DocumentStream.flush", () => {
  it("shows the document that waits for its frame at once, and its frame then shows nothing", () => {
    const feed = new DocumentFeed();
    const window = {};
    const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => withObjects(id)) as [
      Document,
      Document,
      Document,
      Document,
    ];
    const { stream, seen, frames, frame, wait } = slowStream();
    // Nothing waits: a command right away shows nothing.
    stream.flush();
    assert.deepEqual(seen(), []);
    stream.take(feed.message(window, a));
    // Two steps of a run right after a slow show: the newest waits for the frame.
    stream.take(feed.message(window, b));
    stream.take(feed.message(window, c));
    assert.deepEqual(seen(), [a]);
    // A command, as Select All right after the step: the newest shows first.
    stream.flush();
    assert.deepEqual(seen(), [a, c]);
    // Its frame comes and shows nothing again, nor does a second command.
    frame();
    stream.flush();
    assert.deepEqual(seen(), [a, c]);
    assert.equal(frames.length, 0);
    // The run goes on as before: a step right after the slow show waits for its frame.
    stream.take(feed.message(window, d));
    assert.deepEqual(seen(), [a, c]);
    assert.equal(frames.length, 1);
    frame();
    assert.deepEqual(seen(), [a, c, d]);
    // A step a while later shows at once, patched on the newest.
    wait(RUN_GAP);
    stream.take(feed.message(window, b));
    assert.deepEqual(Object.keys(seen().at(-1)?.objects ?? {}), ["b"]);
    assert.equal(seen().length, 4);
  });

  it("shows a newer step with the frame of the one that a command showed first", () => {
    const feed = new DocumentFeed();
    const window = {};
    const [a, b, c] = ["a", "b", "c"].map((id) => withObjects(id)) as [
      Document,
      Document,
      Document,
    ];
    const { stream, seen, frames, frame } = slowStream();
    stream.take(feed.message(window, a));
    stream.take(feed.message(window, b));
    stream.flush();
    // The next step comes before the frame that b waited for: it waits for a frame too.
    stream.take(feed.message(window, c));
    assert.deepEqual(seen(), [a, b]);
    assert.equal(frames.length, 2);
    // The first frame that comes shows it; the other then shows nothing.
    frame();
    frame();
    assert.deepEqual(seen(), [a, b, c]);
  });

  it("shows nothing of a tab that closed while its step waited", () => {
    const feed = new DocumentFeed();
    const window = {};
    const first = withObjects("a");
    const second = withObjects("a", "b");
    const { stream, seen } = slowStream();
    stream.take(feed.message(window, first, { tab: 1 }));
    stream.take(feed.message(window, second, { tab: 1 }));
    stream.forget(1);
    stream.flush();
    assert.deepEqual(seen(), [first]);
  });

  it("shows each step at once without a pace, so that a command has nothing to wait for", () => {
    const feed = new DocumentFeed();
    const window = {};
    const shown: Document[] = [];
    const stream = new DocumentStream(
      async () => {
        throw new Error("never asked");
      },
      (document) => shown.push(document),
    );
    const first = withObjects("a");
    stream.take(feed.message(window, first));
    stream.flush();
    assert.deepEqual(shown, [first]);
  });
});

describe("a project that was just opened", () => {
  it("comes to the window as its JSON, once, and the next step as a patch on it", () => {
    const feed = new DocumentFeed();
    const [window, other] = [{}, {}];
    const shown: [Document, DocumentMessage][] = [];
    const stream = new DocumentStream(
      async () => {
        throw new Error("never asked");
      },
      (document, message) => shown.push([document, message]),
    );
    stream.take(feed.message(window, withObjects("before"), { tab: 1 }));
    const opened = withObjects("a", "b");
    feed.opened(opened, { ...asJson(opened), opening: 3 });
    const message = feed.message(window, opened, { tab: 1, revision: 5 });
    assert.ok("opened" in message);
    assert.deepEqual(
      [message.number, message.tab, message.revision, message.opened.opening],
      [2, 1, 5, 3],
    );
    stream.take(message);
    assert.deepEqual(shown.at(-1), [opened, message]);
    // Another window gets it whole, as the JSON goes once.
    assert.ok("document" in feed.message(other, opened, { tab: 1 }));
    // A step changes the document that the window made of the JSON.
    const stepped = apply(opened, { type: "remove-object", id: "a" }).document;
    const patch = feed.message(window, stepped, { tab: 1 });
    assert.ok("patch" in patch);
    const kept = shown.at(-1)?.[0].objects.b;
    stream.take(patch);
    assert.deepEqual(shown.at(-1)?.[0], stepped);
    assert.equal(shown.at(-1)?.[0].objects.b, kept);
  });
});

describe("DocumentStream.follow", () => {
  it("calls the parts of the page once the document shows, not as its message comes", () => {
    const feed = new DocumentFeed();
    const window = {};
    const { stream, seen, frame } = slowStream();
    // What each part sees shown, as the sheet of the devices reads the drawing of now.
    const saw: number[] = [];
    stream.follow(() => saw.push(seen().length));
    stream.follow(() => saw.push(-seen().length));
    stream.take(feed.message(window, withObjects("a")));
    assert.deepEqual(saw, [1, -1]);
    // The next step of a run waits for its frame, and so do they.
    stream.take(feed.message(window, withObjects("a", "b")));
    assert.deepEqual(saw, [1, -1]);
    frame();
    assert.deepEqual(saw, [1, -1, 2, -2]);
  });
});

describe("typesInField", () => {
  it("leaves the newest document to its frame for a key that types into a field", () => {
    for (const key of ["a", "@", " ", "Backspace", "Delete", "ArrowLeft"]) {
      assert.equal(typesInField({ key }, true), true, key);
    }
    // AltGr, as for @ on a German keyboard of Windows, comes as Ctrl and Alt.
    assert.equal(
      typesInField({ key: "@", ctrlKey: true, altKey: true }, true),
      true,
    );
    assert.equal(typesInField({ key: "a", altKey: true }, true), true);
  });

  it("shows it first for every key that may act on the drawing, and for every pointer", () => {
    for (const key of ["Enter", "Tab", "Escape"]) {
      assert.equal(typesInField({ key }, true), false, key);
    }
    // The shortcuts, also in a field: Ctrl+A, ⌘A, Ctrl+V.
    assert.equal(typesInField({ key: "a", ctrlKey: true }, true), false);
    assert.equal(typesInField({ key: "a", metaKey: true }, true), false);
    assert.equal(
      typesInField({ key: "v", metaKey: true, altKey: true }, true),
      false,
    );
    // Outside a field every key, as Delete on the canvas or V for the select tool.
    assert.equal(typesInField({ key: "Delete" }, false), false);
    assert.equal(typesInField({ key: "v" }, false), false);
    // A pointer has no key, also on a field: a click into the chat field.
    assert.equal(typesInField({}, true), false);
    assert.equal(
      typesInField({ key: undefined, ctrlKey: false }, false),
      false,
    );
  });
});
