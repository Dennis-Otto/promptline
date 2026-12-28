import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import {
  type Grown,
  grownStep,
  lastBlank,
} from "../src/renderer/chat-stream.ts";
import { markdownHtml } from "../src/renderer/page.ts";

/**
 * What the chat shows of words that came in pieces, drawn as index.ts draws them: the
 * finished blocks kept, the last one drawn again; and how many of the finished blocks'
 * HTML it drew in all, and how much at most at once.
 */
function streamed(pieces: readonly string[]) {
  let grown: Grown | undefined;
  let kept = "";
  let tail = "";
  let source = "";
  let drawn = 0;
  for (const piece of pieces) {
    source += piece;
    const step = grownStep(grown, source);
    kept = step.whole ? step.finished : kept + step.finished;
    tail = step.tail;
    drawn += step.finished.length + step.tail.length;
    grown = { source, cut: step.cut, blocks: 0 };
  }
  return { html: kept + tail, drawn };
}

describe("the words of the agent as they stream", () => {
  it("finds the last blank line and where the last block starts", () => {
    assert.deepEqual(lastBlank(""), { start: 0, cut: 0 });
    assert.deepEqual(lastBlank("One line"), { start: 0, cut: 0 });
    assert.deepEqual(lastBlank("One\ntwo"), { start: 0, cut: 0 });
    assert.deepEqual(lastBlank("One\n\nTwo"), { start: 3, cut: 5 });
    assert.deepEqual(lastBlank("One\n \n\nTwo\n\nThree"), {
      start: 10,
      cut: 12,
    });
    // The blank lines before the first word and after the last close no block.
    assert.deepEqual(lastBlank("One\n\nTwo\n\n"), { start: 3, cut: 5 });
    assert.deepEqual(lastBlank("\n\nOne"), { start: 0, cut: 0 });
    // Nor those within lines of code, once a line closes them.
    assert.deepEqual(lastBlank("A\n\n```\nb\n\nc"), { start: 8, cut: 10 });
    assert.deepEqual(lastBlank("A\n\n```\nb\n\nc\n```"), { start: 1, cut: 3 });
  });

  it("draws no empty paragraph for a message of spaces alone", () => {
    assert.deepEqual(grownStep(undefined, " \n\n "), {
      whole: true,
      kept: 0,
      finished: "",
      tail: "",
      cut: 0,
    });
    assert.deepEqual(grownStep(undefined, "\n\n Hi\n\n"), {
      whole: true,
      kept: 0,
      finished: "",
      tail: "<p>Hi</p>",
      cut: 0,
    });
  });

  it("keeps the finished blocks and draws the last one again", () => {
    const first = grownStep(undefined, "A list:\n\n- one");
    assert.deepEqual(first, {
      whole: true,
      kept: 0,
      finished: "<p>A list:</p>",
      tail: "<ul><li>one</li></ul>",
      cut: 9,
    });
    const next = grownStep(
      { source: "A list:\n\n- one", cut: 9, blocks: 1 },
      "A list:\n\n- one\n- two\n\nDone",
    );
    assert.deepEqual(next, {
      whole: false,
      kept: 1,
      finished: "<ul><li>one</li><li>two</li></ul>",
      tail: "<p>Done</p>",
      cut: 22,
    });
  });

  it("draws all of it anew where the words before changed", () => {
    // The answers at the end of a message leave it once their block closes.
    const step = grownStep(
      { source: "Done.\n\n<replies>\nYes", cut: 7, blocks: 1 },
      "Other\n\nwords",
    );
    assert.equal(step.whole, true);
    assert.equal(step.kept, 0);
    assert.equal(step.finished, "<p>Other</p>");
    assert.equal(step.tail, "<p>words</p>");
  });

  it("draws all of it anew where the last block turns out to start within lines of code", () => {
    // The second line of three marks closes the code, whose blank line parted two blocks
    // before; the blank line after it comes with the same piece.
    const pieces = ["Lid\n```\n\n`", "``\n\n`", "``\n"];
    const text = pieces.join("");
    assert.equal(
      streamed(pieces.slice(0, 1)).html,
      "<p>Lid<br>```</p><p>`</p>",
    );
    assert.equal(markdownHtml(text), "<p>Lid</p><pre></pre><p>```</p>");
    assert.equal(streamed(pieces).html, markdownHtml(text));
    const step = grownStep(
      { source: pieces[0] as string, cut: 9, blocks: 1 },
      pieces.slice(0, 2).join(""),
    );
    assert.equal(step.whole, true);
    assert.equal(step.kept, 0);
  });

  it("shows what the whole message shows, in whatever pieces it comes", async () => {
    const word = fc.constantFrom(
      "Lid",
      " the",
      " **slot**",
      " `3 mm`",
      "\n",
      "\n\n",
      "\n \n",
      "- ",
      "1. ",
      "\n2. ",
      "\n   ",
      "\n```\n",
      "# ",
      "| a | b |",
      "\n|---|:-:|\n",
      "| 1 | 2 |",
      "  ",
      "<",
    );
    await fc.assert(
      fc.property(
        fc.array(word, { maxLength: 60 }),
        fc.nat(),
        (words, seed) => {
          const text = words.join("");
          // Cut the words into pieces at places of the seed.
          const pieces: string[] = [];
          let at = 0;
          let step = seed;
          while (at < text.length) {
            step = (step * 1103515245 + 12345) % 2147483648;
            const size = 1 + (step % 7);
            pieces.push(text.slice(at, at + size));
            at += size;
          }
          assert.equal(
            streamed(pieces).html,
            text.trim() ? markdownHtml(text) : "",
          );
        },
      ),
      { numRuns: 1000 },
    );
  });

  it("draws each finished block once, so that a long answer costs what is new", () => {
    const paragraph = "The lid fits into the slot of the box. ".repeat(4);
    const text = `${paragraph}\n\n`.repeat(100);
    const pieces = text.match(/.{1,8}/gs) as string[];
    const { drawn, html } = streamed(pieces);
    assert.equal(html, markdownHtml(text));
    // Drawn whole at each piece, it would be the sum of all lengths so far: some
    // thousand times the answer; drawn by blocks, a few times.
    assert.ok(
      drawn < 20 * html.length,
      `drew ${drawn} characters for ${html.length}`,
    );
  });
});
