import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  awayFromEnd,
  TO_END_AFTER,
  toEndBehavior,
} from "../src/renderer/chat-end.ts";
import {
  type ChatMedia,
  findIn,
  foldCase,
  foundText,
  isPdf,
  mediaHtml,
  mediaViewHtml,
  pictureName,
} from "../src/renderer/chat-find.ts";
import { textOf } from "../src/shared/i18n.ts";

const english = textOf("en");
const german = textOf("de");

describe("the search of the chat", () => {
  it("finds its words without regard to case, each place in its order", () => {
    assert.deepEqual(findIn(["A box, a BOX and a Box"], " box "), [
      { start: { part: 0, offset: 2 }, end: { part: 0, offset: 5 } },
      { start: { part: 0, offset: 9 }, end: { part: 0, offset: 12 } },
      { start: { part: 0, offset: 19 }, end: { part: 0, offset: 22 } },
    ]);
    assert.deepEqual(findIn(["Größe"], "GRÖSSE"), []);
    assert.equal(findIn(["Größe"], "GRÖ").length, 1);
  });

  it("finds words across the pieces that the marks of a message cut it into", () => {
    // "Make it **blue** now": the words go over the bold piece, and an empty piece
    // at the seam holds neither end.
    const parts = ["Make it ", "", "blue", " now"];
    assert.deepEqual(findIn(parts, "it blue n"), [
      { start: { part: 0, offset: 5 }, end: { part: 3, offset: 2 } },
    ]);
    // A word that ends where a piece ends stays in it, one that starts where a
    // piece starts is in that one.
    assert.deepEqual(findIn(parts, "blue"), [
      { start: { part: 2, offset: 0 }, end: { part: 2, offset: 4 } },
    ]);
  });

  it("finds nothing for words of only spaces, or where they aren't", () => {
    assert.deepEqual(findIn(["A box"], "   "), []);
    assert.deepEqual(findIn(["A box"], "lid"), []);
    assert.deepEqual(findIn([], "box"), []);
  });

  it("keeps a letter whose small form is longer, so that places stay where they are", () => {
    assert.equal(foldCase("İstanbul").length, "İstanbul".length);
    assert.equal(foldCase("ÄRGER"), "ärger");
    assert.deepEqual(findIn(["İ ist"], "IST"), [
      { start: { part: 0, offset: 2 }, end: { part: 0, offset: 5 } },
    ]);
  });

  it("says which place it shows of how many, or that it found none", () => {
    assert.equal(foundText(0, 3, english), "1 of 3");
    assert.equal(foundText(2, 3, german), "3 von 3");
    assert.equal(foundText(-1, 0, german), "Kein Treffer");
  });
});

describe("the pictures and PDFs of the chat", () => {
  const items: ChatMedia[] = [
    { kind: "picture", file: "/p/fox.png", src: "data:image/png;base64,AA==" },
    { kind: "file", file: "/g/Box.pdf", name: "Box <1>.pdf", size: "12 KB" },
    { kind: "picture", file: "", src: "data:image/jpeg;base64,BB==" },
  ];

  it("shows the pictures as tiles and the files as rows, each to download", () => {
    const html = mediaHtml(items, english);
    assert.match(html, /<h3 class="media-heading">Pictures \(2\)<\/h3>/);
    assert.match(html, /<h3 class="media-heading">PDFs and files \(1\)<\/h3>/);
    assert.match(
      html,
      /<li class="media-tile" data-media="0"><button type="button" class="media-view" aria-label="Show picture 1"><img src="data:image\/png;base64,AA=="/,
    );
    assert.match(html, /<li class="media-tile" data-media="2">/);
    assert.match(
      html,
      /<li class="media-file" data-media="1">.*<span class="media-name">Box &lt;1&gt;\.pdf<\/span><small class="media-size">12 KB<\/small>/,
    );
    assert.match(html, /class="media-file-download" data-media-download="1"/);
    assert.equal(html.match(/data-media-download=/g)?.length, 3);
  });

  it("shows only what the chat has, and says so where it made nothing", () => {
    const pictures = mediaHtml([items[0] as ChatMedia], german);
    assert.match(pictures, /Bilder \(1\)/);
    assert.doesNotMatch(pictures, /PDFs und Dateien/);
    const files = mediaHtml([items[1] as ChatMedia], german);
    assert.doesNotMatch(files, /media-grid/);
    assert.match(files, /PDFs und Dateien \(1\)/);
    assert.equal(
      mediaHtml([], german),
      '<p class="media-none">Der Chat hat noch keine Bilder oder PDFs erstellt.</p>',
    );
  });

  it("shows one picture large, with arrows where there are more", () => {
    const one = mediaViewHtml("data:x", 0, 1, english);
    assert.match(
      one,
      /<img class="media-big" src="data:x" alt="Picture 1 of 1">/,
    );
    assert.doesNotMatch(one, /media-step/);
    assert.match(one, /data-media-act="all">All</);
    assert.match(one, /data-media-act="find">Show in Chat</);
    assert.match(
      one,
      /class="media-act primary" data-media-act="download">.*Download/,
    );
    const more = mediaViewHtml("data:y", 1, 3, german);
    assert.match(more, /data-media-step="-1"/);
    assert.match(more, /<span class="media-count">2 \/ 3<\/span>/);
    assert.match(more, /Im Chat zeigen/);
  });

  it("opens PDFs, and names a picture by its file", () => {
    assert.equal(isPdf("Box.PDF"), true);
    assert.equal(isPdf("Box.svg"), false);
    assert.equal(pictureName(String.raw`C:\p\fox.png`, english), "fox.png");
    assert.equal(pictureName("/p/fox.png", english), "fox.png");
    assert.equal(pictureName("", german), "Bild.png");
  });
});

describe("the arrow to the end of the chat", () => {
  const at = (scrollTop: number) => ({
    scrollHeight: 2000,
    clientHeight: 500,
    scrollTop,
  });

  it("shows once the chat is read further up than a little", () => {
    assert.equal(awayFromEnd(at(1500)), false);
    assert.equal(awayFromEnd(at(1500 - TO_END_AFTER)), false);
    assert.equal(awayFromEnd(at(1500 - TO_END_AFTER - 1)), true);
    assert.equal(awayFromEnd(at(0)), true);
    // A chat shorter than its frame has no end to go to.
    assert.equal(
      awayFromEnd({ scrollHeight: 300, clientHeight: 500, scrollTop: 0 }),
      false,
    );
  });

  it("goes there smoothly, unless the system asks for less motion", () => {
    assert.equal(toEndBehavior(false), "smooth");
    assert.equal(toEndBehavior(true), "auto");
  });
});
