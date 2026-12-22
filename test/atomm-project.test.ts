import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strToU8, zipSync } from "fflate";
import { atommLink } from "../src/main/atomm.ts";
import {
  ATOMM_TIMEOUT,
  atommComments,
  atommDownload,
  atommPicture,
  checkUnpacked,
  MAX_ANSWER,
  MAX_FILE,
  projectOf,
  readAtomm,
} from "../src/main/atomm-project.ts";
import { DocumentError } from "../src/shared/document/model.ts";
import {
  answer,
  comments,
  commentsOf,
  DETAIL,
  detail,
  fakeFetch,
  ID,
  JPEG,
  LINK,
  PNG,
  picture,
  projectRoutes,
  shrunk,
  stored,
} from "./atomm-fixtures.ts";

const link = atommLink(LINK) as NonNullable<ReturnType<typeof atommLink>>;

describe("a project of Atomm, read", () => {
  it("gives the agent its texts, machines, materials, license, files, settings and steps", () => {
    const read = projectOf(link, detail());
    assert.deepEqual(read.project, {
      link: `https://www.atomm.com/project/${ID}`,
      kind: "project",
      title: "Test box with a sliding lid",
      creator: "Maker One @maker1",
      published: "2026-01-01",
      updated: "2026-01-02",
      summary: "A box for the tests.\nIt has a lid.",
      description: "Cut the sides first.\nThen the lid & the base.",
      tags: ["box", "test", "Customizable"],
      machines: ["X1 (CO2 40W)", "C1"],
      materials: ["Plywood 3 mm", "Acrylic 2 mm"],
      parts: "4 magnets of 5 mm",
      license: {
        name: "Standard Digital File License",
        terms: "For personal use only.",
      },
      downloadable: true,
      files: [
        { name: "Test box.xs", size: 2048, tool: "import_xs" },
        { name: "Test box.svg", size: 100, tool: "import_svg" },
        { name: "Notes.dxf", size: 0, tool: null },
      ],
      settings: [
        {
          file: "Test box.xs",
          device: "X1",
          laser: "CO2",
          process: "VECTOR_CUTTING",
          power: 80,
          speed: 15,
          passes: 1,
          dpi: 300,
        },
        {
          device: "X1",
          laser: "Blue light 20W",
          process: "engrave (fill)",
          power: 30,
          speed: 200,
          passes: 1,
          lines: 100,
          dither: "Jarvis",
          material: "Plywood",
          note: "Lid engraving; Mask it first",
        },
      ],
      steps: [
        {
          step: 1,
          title: "Cut",
          text: "Cut all the parts.",
          settings: [
            { process: "cut", power: 90, speed: 12, passes: 2 },
            { speed: 5 },
          ],
          pictures: 2,
        },
        { step: 2, text: "Glue it, 2 < 3.", pictures: 0 },
      ],
      stats: { views: 120, likes: 7, favorites: 3, downloads: 9 },
    });
    // Each picture once, of Atomm's hosts alone, without the videos.
    assert.deepEqual(read.pictures, [
      { of: "cover", url: picture("cover.jpg") },
      { of: "picture", url: picture("one.webp") },
      { of: "picture", url: picture("two.jpg") },
      { of: "step 1", url: picture("step-1.jpg") },
    ]);
    // The links of the files only where they are Atomm's.
    assert.deepEqual(
      read.files.map((file) => [file.name, file.url, file.encrypted]),
      [
        ["Test box.xs", stored("box.xs"), false],
        ["Test box.svg", stored("box.svg"), false],
        ["Notes.dxf", null, false],
      ],
    );
  });

  it("makes do with what a project leaves out, and cuts long texts", () => {
    const bare = projectOf(link, null);
    assert.deepEqual(bare.project, {
      link: `https://www.atomm.com/project/${ID}`,
      kind: "project",
      title: `Atomm project ${ID}`,
      creator: "someone",
      downloadable: false,
      files: [],
      stats: {},
    });
    assert.deepEqual(bare.pictures, []);
    const long = "x".repeat(25_000);
    const sold = projectOf(link, {
      title: "A box",
      createdByName: "",
      userHandle: "maker1",
      publishedAt: 0,
      editedAt: -5,
      summary: "",
      summaryHtml: `<p>${long}</p>`,
      forSale: true,
      origPrice: 2.5,
      hasRight: false,
      machines: [{ name: "F1", powers: [] }, { powers: [{ name: "20W" }] }],
      license: { extra: { copywriting: "Ignored without a name" } },
      attachFiles: [{ name: "README", url: stored("readme"), isEncrypt: true }],
    }).project;
    assert.equal(sold.creator, "@maker1");
    assert.equal(sold.published, undefined);
    assert.equal(sold.updated, undefined);
    assert.equal(sold.summary, `${"x".repeat(20_000)} […]`);
    assert.equal(sold.price, 2.5);
    assert.deepEqual(sold.machines, ["F1"]);
    assert.equal(sold.license, undefined);
    assert.equal(sold.downloadable, false);
    assert.deepEqual(sold.files, [{ name: "README", size: 0, tool: null }]);
    for (const price of [{ origPrice: 0 }, {}]) {
      assert.equal(
        projectOf(link, { forSale: true, ...price }).project.price,
        undefined,
      );
    }
  });

  it("cuts no emoji in half, and reads a project whose date no calendar has", () => {
    // The API of an agent refuses a whole message for half a character.
    const fires = "🔥".repeat(150);
    const { project } = projectOf(link, {
      title: "A box",
      createdByName: `x${fires}`,
      publishedAt: 1e13,
      editedAt: 253_402_214_400,
    });
    assert.equal(project.creator, `x${"🔥".repeat(99)} […]`);
    assert.equal(project.published, undefined);
    assert.equal(project.updated, "9999-12-31");
  });

  it("asks Atomm's API without a cookie, by the user's sign-in where given", async () => {
    const fetcher = fakeFetch(projectRoutes());
    const read = await readAtomm(fetcher, link);
    assert.equal(read.project.title, "Test box with a sliding lid");
    const [call] = fetcher.calls;
    assert.equal(call?.url, DETAIL);
    assert.equal(call?.init.credentials, "omit");
    assert.equal(call?.init.redirect, "error");
    assert.deepEqual(call?.init.headers, {
      "User-Agent": "Mozilla/5.0 (compatible; Promptline)",
    });
    await readAtomm(fetcher, link, "token-of-a-test");
    assert.deepEqual(fetcher.calls[1]?.init.headers, {
      "User-Agent": "Mozilla/5.0 (compatible; Promptline)",
      utoken: "token-of-a-test",
    });
  });

  it("says why Atomm gave no project", async () => {
    const refused = async (
      route: () => Response | Promise<Response>,
      pattern: RegExp,
    ) =>
      assert.rejects(
        readAtomm(fakeFetch({ [DETAIL]: route }), link),
        (error: unknown) =>
          error instanceof DocumentError && pattern.test(error.message),
      );
    await refused(
      () => answer(null, 404, "record missing"),
      /^Atomm has no such project, or keeps it private \(record missing\)\.$/,
    );
    await refused(
      () => answer(null, 1),
      /^Atomm has no such project, or keeps it private\.$/,
    );
    await refused(() => new Response("[1]"), /no such project/);
    await refused(() => new Response("<html>"), /other than JSON/);
    await refused(
      () => new Response(null, { status: 429 }),
      /too many requests/,
    );
    await refused(
      () => new Response("gone", { status: 404 }),
      /^Atomm answered 404\.$/,
    );
    await refused(
      () =>
        new Response("{}", {
          headers: { "content-length": String(MAX_ANSWER + 1) },
        }),
      /larger than the 8 MB/,
    );
    await refused(
      () =>
        new Response(null, {
          headers: { "content-length": String(MAX_ANSWER + 1) },
        }),
      /larger than the 8 MB/,
    );
    // Without a length, the bytes count as they come.
    await refused(
      () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new Uint8Array(MAX_ANSWER));
              controller.enqueue(new Uint8Array(1));
              controller.close();
            },
          }),
        ),
      /larger than the 8 MB/,
    );
    await refused(
      () => {
        const error = new Error("late");
        error.name = "TimeoutError";
        throw error;
      },
      new RegExp(`within ${ATOMM_TIMEOUT / 1000} s`),
    );
    await refused(() => {
      throw new Error("offline");
    }, /couldn't be reached: offline\.$/);
    await refused(() => {
      throw "no network";
    }, /couldn't be reached: no network\.$/);
  });
});

describe("the comments of a project of Atomm", () => {
  it("are the newest, with their authors, dates, ratings and replies", async () => {
    const fetcher = fakeFetch(projectRoutes());
    assert.deepEqual(await atommComments(fetcher, link, 20), {
      total: 3,
      comments: [
        {
          by: "Maker Two",
          date: "2026-01-03",
          rating: 5,
          text: "Made it on my X1, works well.",
          pictures: 1,
          replies: [{ by: "Maker One", date: "2026-01-04", text: "Thanks!" }],
        },
        { by: "someone" },
      ],
    });
    assert.equal(fetcher.calls[0]?.url, commentsOf(20));
  });

  it("count by the pages without a total, and stop at a length of text", async () => {
    const count = async (data: unknown) =>
      atommComments(
        fakeFetch({ [commentsOf(30)]: () => answer(data) }),
        link,
        30,
      );
    assert.equal(
      (await count(comments({ countCommentDetails: undefined }))).total,
      2,
    );
    const many = Array.from({ length: 30 }, (_, at) => ({
      createdByName: `Maker ${at}`,
      content: "y".repeat(2_000),
    }));
    const read = await count({ list: many });
    assert.equal(read.total, read.comments.length);
    assert.ok(read.comments.length > 5 && read.comments.length < 20);
    assert.equal(read.comments[0]?.text, `${"y".repeat(1_500)} […]`);
  });
});

describe("a picture of a project of Atomm", () => {
  it("comes as a JPEG or a PNG of a size, else not at all", async () => {
    const fetcher = fakeFetch(projectRoutes());
    assert.deepEqual(await atommPicture(fetcher, picture("cover.jpg")), {
      bytes: JPEG,
      type: "image/jpeg",
    });
    assert.equal(fetcher.calls[0]?.url, shrunk(picture("cover.jpg")));
    assert.deepEqual(await atommPicture(fetcher, picture("one.webp")), {
      bytes: PNG,
      type: "image/png",
    });
    assert.equal(await atommPicture(fetcher, picture("two.jpg")), null);
    assert.equal(await atommPicture(fetcher, picture("gone.jpg")), null);
  });
});

describe("a file of a project of Atomm", () => {
  const file = {
    name: "Test box.xs",
    size: 2048,
    tool: "import_xs" as const,
    url: stored("box.xs"),
    encrypted: false,
  };

  it("downloads by its link, within the size that Promptline loads", async () => {
    const fetcher = fakeFetch({
      [stored("box.xs")]: () => new Response(new Uint8Array([1, 2, 3])),
    });
    assert.deepEqual(
      await atommDownload(fetcher, file),
      new Uint8Array([1, 2, 3]),
    );
    assert.deepEqual(fetcher.calls[0]?.init.headers, {
      "User-Agent": "Mozilla/5.0 (compatible; Promptline)",
    });
    await assert.rejects(
      atommDownload(fetcher, { ...file, url: null }),
      /Atomm gives no link to Test box\.xs\./,
    );
    await assert.rejects(
      atommDownload(fetcher, { ...file, size: MAX_FILE + 1 }),
      /larger than the 100 MB that Promptline loads/,
    );
    assert.equal(fetcher.calls.length, 1);
  });

  it("unpacks as a zip only within its limits", () => {
    const zip = zipSync({
      "project.json": strToU8("{}"),
      "canvases/c1.json": strToU8("x".repeat(1000)),
    });
    checkUnpacked("Box.xs", zip);
    assert.throws(
      () => checkUnpacked("Box.xs", zip, 500),
      /^DocumentError: Box\.xs would unpack to more than Promptline reads \(0 MB or 20000 files\), so Promptline left it\.$/,
    );
    assert.throws(() => checkUnpacked("Box.xs", zip, 10_000, 1), /or 1 files/);
    assert.throws(
      () => checkUnpacked("Box.xs", new Uint8Array([1, 2, 3])),
      /Box\.xs is no project of xTool Studio that Promptline reads/,
    );
  });
});
