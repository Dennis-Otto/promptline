// Pictures and PDFs on the phone, as docs/phone.md describes it: the pictures and the
// files of the whole chat, listed by the server, shown by the sheet of the page.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  downloadCardHtml,
  mediaAwayHtml,
  phoneMediaHtml,
  savedPictureName,
} from "../src/renderer/phone/view.ts";
import type { ChatEntry } from "../src/shared/chat-log.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  PHONE_ENTRIES,
  type PhoneMedia,
  phoneChat,
  phoneMedia,
  pictureSaveAddress,
} from "../src/shared/phone.ts";
import { call, JPEG, served } from "./phone-helpers.ts";

const text = textOf("en");

/** A slide or a view of the chat by its key. */
const slide = (key: string) => ({ path: `/codex/${key}.png`, key });

/** The chat of a project worked on long: the first pictures and the first guide lie further back than the chat of the phone. */
const LONG: ChatEntry[] = [
  { type: "pictures", pictures: [slide("old-1"), slide("old-2")] },
  {
    type: "download",
    file: "/guides/Box.pdf",
    name: "Box.pdf",
    size: 1000,
    made: 1,
  },
  ...Array.from({ length: PHONE_ENTRIES }, (_, at) => ({
    type: "text" as const,
    text: `${at}`,
  })),
  { type: "picture", src: JPEG },
  { type: "views", title: "Box", pictures: [slide("view-1"), slide("old-2")] },
  { type: "download", file: "/guides/Plan.svg", name: "Plan.svg", size: 20 },
  {
    type: "download",
    file: "/guides/Box 2.pdf",
    name: "Box.pdf",
    size: 2000,
    made: 2,
  },
  { type: "pictures", pictures: [slide("new-1"), slide("new-2")], chosen: 1 },
];

describe("Pictures and PDFs of the phone", () => {
  it("lists the pictures and the files of the whole chat, the newest first, each picture once", () => {
    const log = { session: null, entries: LONG };
    // The chat of the phone holds only its newest entries, the sheet all of them.
    assert.equal(
      phoneChat(log, false).entries.some(
        (entry) => entry.type === "pictures" && entry.keys.includes("old-1"),
      ),
      false,
    );
    const media = phoneMedia(log, (file, name) => `/file/${file}/${name}`);
    // The pictures of an entry in their order, a picture of two entries where it is
    // newest; a picture kept in the chat shows where the chat chose it, as in the window.
    assert.deepEqual(media.pictures, [
      "new-1",
      "new-2",
      "view-1",
      "old-2",
      "old-1",
    ]);
    assert.deepEqual(media.files, [
      {
        name: "Box.pdf",
        size: 2000,
        link: "/file//guides/Box 2.pdf/Box.pdf",
        made: 2,
      },
      { name: "Plan.svg", size: 20, link: "/file//guides/Plan.svg/Plan.svg" },
      {
        name: "Box.pdf",
        size: 1000,
        link: "/file//guides/Box.pdf/Box.pdf",
        made: 1,
      },
    ]);
    // Without a server, a file has no link; a chat without any has none of either.
    assert.equal(phoneMedia(log).files[0]?.link, "");
    assert.deepEqual(phoneMedia({ session: null, entries: [] }), {
      pictures: [],
      files: [],
    });
  });

  it("comes from the server only to a paired phone, each file by a link that opens it", async () => {
    const { running, pair, set } = await served({
      picture: (key) =>
        key === "slide-1"
          ? { type: "image/jpeg", data: new Uint8Array([1, 2]) }
          : key === "odd-1"
            ? { type: "application/octet-stream", data: new Uint8Array([3]) }
            : null,
    });
    try {
      set.chat({ log: { session: null, entries: LONG }, working: false });
      assert.equal((await call(running.port, "GET", "/api/media")).status, 401);
      const cookie = await pair();
      const answer = await call(running.port, "GET", "/api/media", {
        headers: { cookie },
      });
      assert.equal(answer.status, 200);
      assert.equal(answer.headers["cache-control"], "no-store");
      const media = JSON.parse(answer.body.toString()) as PhoneMedia;
      assert.equal(media.pictures.length, 5);
      // The guide made first, long before the newest entries, opens by its link.
      const first = media.files[2]?.link as string;
      assert.match(first, /^\/file\/[0-9a-f]{24}\/[\w-]{32}\/Box\.pdf$/);
      const guide = await call(running.port, "GET", first);
      assert.equal(guide.status, 200);
      assert.equal(guide.body.toString(), "%PDF-1.7 /guides/Box.pdf");
      assert.equal(JSON.stringify(media).includes("/guides/"), false);
      // A picture saved goes by the name that the page gives and the ending of its kind.
      const saved = await call(
        running.port,
        "GET",
        pictureSaveAddress("slide-1", "Picture-1"),
        { headers: { cookie } },
      );
      assert.equal(saved.status, 200);
      assert.deepEqual([...saved.body], [1, 2]);
      assert.equal(
        saved.headers["content-disposition"],
        `attachment; filename="Picture-1.jpg"; filename*=UTF-8''Picture-1.jpg`,
      );
      // One of a kind without an ending goes by the name alone, at most 100 letters.
      const odd = await call(
        running.port,
        "GET",
        pictureSaveAddress("odd-1", "x".repeat(150)),
        { headers: { cookie } },
      );
      assert.match(
        String(odd.headers["content-disposition"]),
        new RegExp(`^attachment; filename="${"x".repeat(100)}";`),
      );
      // Shown, not saved, it has no name to go by.
      const shown = await call(
        running.port,
        "GET",
        "/api/picture?key=slide-1",
        {
          headers: { cookie },
        },
      );
      assert.equal(shown.headers["content-disposition"], undefined);
    } finally {
      await running.close();
    }
  });

  it("says why it is empty while Promptline is away, with a button that asks again", () => {
    assert.equal(
      mediaAwayHtml(text),
      '<p class="media-none">Promptline on the computer can&#39;t be reached. Once it runs there again, this page connects by itself.</p><button type="button" class="media-retry">Try Again</button>',
    );
  });

  it("shows the pictures in a grid and the files with the older versions folded", () => {
    const media = phoneMedia(
      { session: null, entries: LONG },
      (_, name) => `/file/k/t/${name}`,
    );
    const html = phoneMediaHtml(media, text);
    assert.match(
      html,
      /^<h3 class="media-heading">Pictures \(5\)<\/h3><ul class="media-grid"><li><button type="button" class="chat-picture" data-picture="new-1" aria-label="Show picture 1"><img src="\/api\/picture\?key=new-1&amp;size=thumb" alt="" loading="lazy"><\/button><\/li>/,
    );
    assert.equal(html.match(/data-picture=/g)?.length, 5);
    // A guide made again shows once, its newest with the older one folded under it.
    assert.match(
      html,
      /<h3 class="media-heading">PDFs and files \(2\)<\/h3><ul class="media-files"><li class="media-file"><div class="download-card">.*?<small class="download-size">PDF · 2 KB · .*?<\/small>.*?<\/li><li class="media-older"><details><summary>1 older version<\/summary><ul class="media-files"><li class="media-file"><div class="download-card">.*?PDF · 1 KB · /,
    );
    assert.match(html, /Plan\.svg/);
    assert.equal(html.match(/download-open/g)?.length, 2);
    // Two older ones say how many.
    const three = phoneMediaHtml(
      {
        pictures: [],
        files: [1, 2, 3].map((size) => ({
          name: "Box <a>.pdf",
          size,
          link: `/file/k/${size}/Box.pdf`,
        })),
      },
      text,
    );
    assert.match(
      three,
      /^<h3 class="media-heading">PDFs and files \(1\)<\/h3>/,
    );
    assert.match(three, /<summary>2 older versions<\/summary>/);
    assert.match(three, /Box &lt;a&gt;\.pdf/);
    assert.equal(three.includes("media-grid"), false);
    // Pictures alone, without a file, have no list of files.
    const alone = phoneMediaHtml({ pictures: ["a-1"], files: [] }, text);
    assert.match(alone, /^<h3 class="media-heading">Pictures \(1\)<\/h3>/);
    assert.equal(alone.includes("media-files"), false);
    // A chat that made none says so.
    assert.equal(
      phoneMediaHtml({ pictures: [], files: [] }, text),
      `<p class="media-none">${text("chat.mediaNone")}</p>`,
    );
    // The card in the chat is the same card.
    const card = downloadCardHtml(
      media.files[1] as PhoneMedia["files"][number],
      text,
    );
    assert.match(
      card,
      /^<li class="message download"><div class="download-card">.*Plan\.svg/,
    );
    assert.equal(
      html.includes(
        card.replace(
          '<li class="message download">',
          '<li class="media-file">',
        ),
      ),
      true,
    );
  });

  it("saves a picture by a name of its own", () => {
    assert.equal(savedPictureName("chat-123-abc9", text), "Picture-abc9");
    assert.equal(savedPictureName("slide1", textOf("de")), "Bild-slide1");
    assert.equal(
      pictureSaveAddress("a b", "Bild 1"),
      "/api/picture?key=a%20b&save=Bild%201",
    );
  });
});
