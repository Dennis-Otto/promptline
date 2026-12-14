// An assembly guide of the chat step by step on the phone, as the server of the phone
// gives it: its steps and parts, its pictures and the outlines of its parts, by the key
// in the link of its PDF, to a paired phone only.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import type { ReadGuide } from "../src/main/guide-pdf.ts";
import type { GuideSource } from "../src/shared/assembly-guide.ts";
import { call, served } from "./phone-helpers.ts";

const ONE = `${"a".repeat(24)}.png`;
const TWO = `${"b".repeat(24)}.jpg`;
const OUTLINE = '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]);

const SOURCE: GuideSource = {
  title: "Box",
  language: "en",
  tools: [],
  cover: null,
  design: "<svg>design</svg>",
  parts: [
    {
      letter: "A",
      name: "Base",
      count: 1,
      picture: OUTLINE,
      width: 100,
      height: 20,
    },
  ],
  steps: [
    { text: "Lay A.", parts: ["A"], pictures: [ONE] },
    { text: "Done.", parts: [], pictures: [TWO] },
  ],
};

const keyOf = (file: string) =>
  createHash("sha256").update(file).digest("hex").slice(0, 24);

describe("a guide step by step on the phone", () => {
  it("is given by the key of its PDF, with its pictures and outlines, to a paired phone only", async () => {
    const read: string[] = [];
    const guide = (file: string): ReadGuide | null => {
      read.push(file);
      return file === "/guides/Box.pdf"
        ? {
            source: SOURCE,
            picture: (name) => (name === ONE ? PNG : null),
          }
        : null;
    };
    const { running, pair, set } = await served({ guide });
    try {
      set.chat({
        log: {
          session: "s",
          entries: [
            {
              type: "download",
              file: "/guides/Box.pdf",
              name: "Box.pdf",
              size: 10,
              guide: true,
            },
            {
              type: "download",
              file: "/guides/Gone.pdf",
              name: "Gone.pdf",
              size: 10,
              guide: true,
            },
            {
              type: "download",
              file: "/guides/Plain.pdf",
              name: "Plain.pdf",
              size: 10,
            },
          ],
        },
        working: false,
      });
      const box = keyOf("/guides/Box.pdf");
      assert.equal(
        (await call(running.port, "GET", `/api/guide?key=${box}`)).status,
        401,
      );
      const cookie = await pair();
      const get = (at: string) =>
        call(running.port, "GET", at, { headers: { cookie } });
      const steps = await get(`/api/guide?key=${box}`);
      assert.equal(steps.status, 200);
      const shown = JSON.parse(steps.body.toString());
      assert.deepEqual(shown, {
        title: "Box",
        language: "en",
        tools: [],
        parts: [
          { letter: "A", name: "Base", count: 1, width: 100, height: 20 },
        ],
        steps: SOURCE.steps,
      });
      // Its pictures by their names; one that it hasn't is none.
      const picture = await get(`/api/guide/picture?key=${box}&name=${ONE}`);
      assert.equal(picture.status, 200);
      assert.equal(picture.headers["content-type"], "image/png");
      assert.deepEqual(new Uint8Array(picture.body), PNG);
      assert.equal(
        (await get(`/api/guide/picture?key=${box}&name=${TWO}`)).status,
        404,
      );
      assert.equal((await get(`/api/guide/picture?key=${box}`)).status, 404);
      // The outline of a part, as a picture that runs nothing.
      const part = await get(`/api/guide/part?key=${box}&letter=A`);
      assert.equal(part.status, 200);
      assert.equal(
        part.headers["content-type"],
        "image/svg+xml; charset=utf-8",
      );
      assert.match(
        String(part.headers["content-security-policy"]),
        /^default-src 'none'/,
      );
      assert.equal(part.headers["x-content-type-options"], "nosniff");
      assert.equal(part.body.toString(), OUTLINE);
      const none = await get(`/api/guide/part?key=${box}&letter=B`);
      assert.equal(none.status, 404);
      assert.deepEqual(JSON.parse(none.body.toString()), { error: "part" });
      // A guide whose files are gone, a PDF that keeps no steps, or a key of nothing.
      for (const at of [
        `/api/guide?key=${keyOf("/guides/Gone.pdf")}`,
        `/api/guide?key=${keyOf("/guides/Plain.pdf")}`,
        "/api/guide?key=nothing",
        "/api/guide",
        `/api/guide/part?key=${keyOf("/guides/Gone.pdf")}&letter=A`,
      ]) {
        const answer = await get(at);
        assert.equal(answer.status, 404, at);
        assert.deepEqual(JSON.parse(answer.body.toString()), {
          error: "guide",
        });
      }
      assert.deepEqual([...new Set(read)].sort(), [
        "/guides/Box.pdf",
        "/guides/Gone.pdf",
      ]);
    } finally {
      await running.close();
    }
  });

  it("is none where the app shows no guides on the phone", async () => {
    const { running, pair, set } = await served();
    try {
      set.chat({
        log: {
          session: "s",
          entries: [
            {
              type: "download",
              file: "/guides/Box.pdf",
              name: "Box.pdf",
              size: 10,
              guide: true,
            },
          ],
        },
        working: false,
      });
      const cookie = await pair();
      const answer = await call(
        running.port,
        "GET",
        `/api/guide?key=${keyOf("/guides/Box.pdf")}`,
        { headers: { cookie } },
      );
      assert.equal(answer.status, 404);
    } finally {
      await running.close();
    }
  });
});
