import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AT_END,
  awayFromEnd,
  followsEnd,
  TO_END_AFTER,
  toEndBehavior,
} from "../src/renderer/chat-end.ts";
import {
  type ChatMedia,
  countIn,
  fileVersions,
  findIn,
  foldCase,
  foundText,
  isPdf,
  mediaHtml,
  mediaViewHtml,
  pictureName,
  searchWords,
  withoutPictureData,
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

  it("folds the text of a long chat at once, a budget", () => {
    // 2 MB of German and English: about 2 ms at once, 200 ms letter by letter.
    const long = "Die Rätselbox hat 12 Teile. Make the LID 5 mm wider. ".repeat(
      40_000,
    );
    // The quickest of a few times, as a busy computer may hold up any one of them.
    let took = Number.POSITIVE_INFINITY;
    for (let time = 0; time < 5 && took >= 60; time += 1) {
      const started = performance.now();
      const folded = foldCase(long);
      took = Math.min(took, performance.now() - started);
      assert.equal(folded.length, long.length);
    }
    assert.ok(took < 60, `Folding 2 MB took ${Math.round(took)} ms.`);
  });

  it("folds Σ as each letter alone, whatever its place", () => {
    assert.equal(foldCase("ΟΔΟΣ"), "οδοσ");
    assert.equal(foldCase("A Box"), "a box");
  });

  it("counts the places of words in a text kept without regard to case, as findIn finds them", () => {
    const whole = foldCase("A box, a BOX and a boxbox");
    const words = searchWords("  Box ");
    assert.equal(words, "box");
    assert.equal(countIn(whole, words), findIn([whole], words).length);
    assert.equal(countIn(whole, words), 4);
    // One after another, as findIn: aaa holds aa once.
    assert.equal(countIn("aaa", "aa"), findIn(["aaa"], "aa").length);
    assert.equal(countIn("aaa", "aa"), 1);
    assert.equal(countIn("a box", ""), 0);
    // A text kept folded gives the same places as the pieces.
    assert.deepEqual(
      findIn(["Make it ", "BLUE"], "blue", "make it blue"),
      findIn(["Make it ", "BLUE"], "blue"),
    );
  });

  it("reads HTML of the chat without the data of its pictures, its text as it was", () => {
    assert.equal(
      withoutPictureData(
        '<li><img src="data:image/png;base64,iVBOR" alt="A box"><p>&quot;data:x&quot; stays</p></li>',
      ),
      '<li><img src="" alt="A box"><p>&quot;data:x&quot; stays</p></li>',
    );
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
    {
      kind: "file",
      file: "/g/Box.pdf",
      name: "Box <1>.pdf",
      size: 12_000,
      made: null,
    },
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
      /<li class="media-file" data-media="1">.*<span class="media-name">Box &lt;1&gt;\.pdf<\/span><small class="media-size">PDF · 12 KB<\/small>/,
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

  it("shows the PDFs of one name as one, the newest with its date, the older ones folded under it", () => {
    const at = (day: number, hours: number, minutes: number) =>
      new Date(2026, 11, day, hours, minutes).getTime();
    const file = (
      name: string,
      made: number | null,
      size = 5_000_000,
    ): ChatMedia => ({ kind: "file", file: `/g/${name}`, name, size, made });
    // The newest first, as the chat has them; one of before, whose file is gone, has no date.
    const guides: ChatMedia[] = [
      file("Rätselbox.pdf", at(13, 9, 46)),
      { kind: "picture", file: "", src: "data:image/png;base64,AA==" },
      file("Schloss-Test.pdf", at(12, 21, 5)),
      file("Rätselbox.pdf", at(12, 18, 2)),
      file("Rätselbox.pdf", null),
      file("notes.txt", at(1, 7, 3), 300),
    ];
    assert.deepEqual(
      fileVersions(guides).map((versions) => versions.map(({ at }) => at)),
      [[0, 3, 4], [2], [5]],
    );
    const html = mediaHtml(guides, german);
    assert.match(html, /PDFs und Dateien \(3\)/);
    // The newest at the top with its date, then the line that unfolds the older ones.
    assert.match(
      html,
      /<li class="media-file" data-media="0">.*?<small class="media-size">PDF · 4,8 MB · 13\.12\.2026, 09:46<\/small>.*?<\/li><li class="media-older"><details><summary>2 ältere Versionen<\/summary><ul class="media-files"><li class="media-file" data-media="3">.*?12\.12\.2026, 18:02.*?<\/li><li class="media-file" data-media="4">.*?<small class="media-size">PDF · 4,8 MB<\/small>.*?<\/li><\/ul><\/details><\/li>/,
    );
    // A name made once has nothing to unfold; a file that isn't a PDF says its size alone.
    assert.match(
      html,
      /data-media="2">.*?Schloss-Test\.pdf.*?12\.12\.2026, 21:05<\/small>.*?<\/li><li class="media-file" data-media="5">/,
    );
    assert.match(
      html,
      /<small class="media-size">\d+ KB · 01\.12\.2026, 07:03<\/small>/,
    );
    assert.equal(html.match(/<details>/g)?.length, 1);
    // Each version downloads on its own.
    assert.equal(html.match(/media-file-download/g)?.length, 5);
    // Two names made once each: nothing to unfold.
    const once = mediaHtml(guides.slice(2, 4), english);
    assert.match(once, /PDFs and files \(2\)/);
    assert.doesNotMatch(once, /<details>/);
    const two = mediaHtml([guides[0], guides[3]] as ChatMedia[], english);
    assert.match(two, /PDFs and files \(1\)/);
    assert.match(two, /<summary>1 older version<\/summary>/);
    assert.match(two, /13\/12\/2026, 09:46/);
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
    assert.match(one, /data-media-act="draw">Draw on It</);
    assert.match(one, /data-media-act="vector">Turn into vectors</);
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

  it("follows the newest message until the chat is scrolled up", () => {
    // At its end, the chat follows, wherever it came from.
    assert.equal(followsEnd(at(1500), 0, false), true);
    assert.equal(followsEnd(at(1500 - AT_END + 1), 1500, false), true);
    // Scrolled up, it no longer follows.
    assert.equal(followsEnd(at(1400), 1500, true), false);
    // Scrolled down short of its end, it follows only where it followed before.
    assert.equal(followsEnd(at(1400), 1300, true), true);
    assert.equal(followsEnd(at(1400), 1300, false), false);
    // A scroll to the end whose event comes after the list got 10 pixels shorter, as
    // the answers to send next show below it: it still follows.
    assert.equal(
      followsEnd(
        { scrollHeight: 2000, clientHeight: 490, scrollTop: 1500 },
        1200,
        true,
      ),
      true,
    );
  });

  it("goes there smoothly, unless the system asks for less motion", () => {
    assert.equal(toEndBehavior(false), "smooth");
    assert.equal(toEndBehavior(true), "auto");
  });
});
