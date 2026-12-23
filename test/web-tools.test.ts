import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import { OF_OTHERS } from "../src/main/mcp/web-tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import type { WebBrowser } from "../src/main/web/browser.ts";
import { addressProblem, WebTrail } from "../src/main/web/guard.ts";
import { MOST_FILE, PART_TEXT, readWeb } from "../src/main/web/reader.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument } from "../src/shared/document/model.ts";

const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const LONG = "A nest box for tits has a hole of 28 mm. ".repeat(12);

/** An answer of a site, with where it came from after its redirects. */
function answer(
  body: string | Uint8Array,
  type: string,
  { url = "", status = 200 } = {},
): Response {
  const response = new Response(body as BodyInit, {
    status,
    headers: type ? { "content-type": type } : {},
  });
  Object.defineProperty(response, "url", { value: url });
  return response;
}

/** A web of a few pages, some of which only a window shows. */
function webOf(
  pages: Record<string, () => Response>,
  windows: Record<string, string> = {},
): WebBrowser & { readonly rendered: string[] } {
  const rendered: string[] = [];
  return {
    rendered,
    problem: async (address) => addressProblem(address),
    fetch: async (address) => {
      const page = pages[address];
      if (!page) {
        throw new Error("net::ERR_CONNECTION_REFUSED");
      }
      return page();
    },
    render: async (address) => {
      rendered.push(address);
      const html = windows[address];
      if (html === undefined) {
        throw new Error("net::ERR_FAILED");
      }
      return { html, url: address, picture: new Uint8Array([9]) };
    },
  };
}

describe("a page of the web that is read", () => {
  it("comes in parts, its links and pictures with the first", async () => {
    const words = "0123456789".repeat(1300);
    const web = webOf({
      "https://a.test/": () =>
        answer(
          `<title>Long</title><a href="/b">More</a><a href="/c"></a><img src="p.png"><p>${words}`,
          "text/html; charset=utf-8",
          { url: "https://a.test/now" },
        ),
    });
    const first = await readWeb(web, "https://a.test/");
    assert.ok(first.kind === "page");
    assert.equal(first.url, "https://a.test/now");
    assert.equal(first.title, "Long");
    assert.equal(first.text.length, PART_TEXT);
    assert.deepEqual([first.part, first.parts], [1, 2]);
    assert.deepEqual(first.links, [{ text: "More", url: "https://a.test/b" }]);
    assert.deepEqual(first.pictures, [
      { shows: "", url: "https://a.test/p.png" },
    ]);
    const second = await readWeb(web, "https://a.test/", { part: 9 });
    assert.ok(second.kind === "page");
    assert.deepEqual([second.part, second.links, second.pictures], [2, [], []]);
    assert.deepEqual(web.rendered, []);
  });

  it("is read in a window where its scripts write it, or its site turns others away", async () => {
    const written = `<title>Shop</title><p>${LONG}</p>`;
    const web = webOf(
      {
        "https://app.test/": () => answer("<div id=app></div>", "text/html"),
        "https://shy.test/": () => answer("No", "text/html", { status: 403 }),
        "https://thin.test/": () => answer("<p>Short.</p>", "text/html"),
        "https://shut.test/": () => answer("No", "text/html", { status: 403 }),
        "https://long.test/": () => answer(`<p>${LONG}</p>`, "text/html"),
      },
      {
        "https://app.test/": written,
        "https://shy.test/": written,
        "https://long.test/": written,
      },
    );
    for (const address of ["https://app.test/", "https://shy.test/"]) {
      const read = await readWeb(web, address);
      assert.ok(read.kind === "page", address);
      assert.equal(read.title, "Shop");
      assert.deepEqual(read.look, new Uint8Array([9]));
    }
    // Where the window fails too, what came before it stands.
    const thin = await readWeb(web, "https://thin.test/");
    assert.ok(thin.kind === "page");
    assert.equal(thin.text, "Short.");
    assert.deepEqual(await readWeb(web, "https://shut.test/"), {
      kind: "failure",
      why: "the site answered 403",
    });
    const plain = await readWeb(web, "https://long.test/");
    assert.ok(plain.kind === "page" && plain.look === undefined);
    const seen = await readWeb(web, "https://long.test/", { look: true });
    assert.ok(seen.kind === "page" && seen.look);
  });

  it("is a file that a tool takes, by its type or its ending", async () => {
    for (const [address, type, name, tool] of [
      ["https://a.test/plan", "application/pdf", "plan.pdf", "import_pdf"],
      ["https://a.test/a%20b.JPEG", "image/jpeg", "a b.jpg", "add_picture"],
      ["https://a.test/%zz.svg", "image/svg+xml", "%zz.svg", "import_svg"],
      [
        "https://a.test/x/box.stl",
        "application/octet-stream",
        "box.stl",
        "make_flat_parts",
      ],
      ["https://a.test/", "image/png", "a.test.png", "add_picture"],
    ] as const) {
      const read = await readWeb(
        webOf({ [address]: () => answer(PNG, type) }),
        address,
      );
      assert.ok(read.kind === "file", address);
      assert.deepEqual([read.name, read.tool], [name, tool]);
      assert.deepEqual(read.data, PNG);
    }
    // A page whose address ends as a file does stays a page, as text does.
    const page = await readWeb(
      webOf({
        "https://a.test/box.png": () => answer(`<p>${LONG}`, "text/html"),
        "https://a.test/robots": () => answer(" plain ", "text/plain"),
      }),
      "https://a.test/box.png",
    );
    assert.equal(page.kind, "page");
    const text = await readWeb(
      webOf({ "https://a.test/r": () => answer(" plain ", "text/plain") }),
      "https://a.test/r",
    );
    assert.ok(text.kind === "page");
    assert.equal(text.text, "plain");
  });

  it("says why it can't be read", async () => {
    const late = new Error("late");
    late.name = "TimeoutError";
    const web = webOf({
      "https://a.test/gone": () => answer("", "text/html", { status: 404 }),
      "https://a.test/app.exe": () => answer("MZ", "application/x-msdownload"),
      "https://a.test/what": () => answer(new Uint8Array([1]), ""),
      "https://a.test/huge.pdf": () =>
        answer(new Uint8Array(MOST_FILE + 1), "application/pdf"),
      "https://a.test/late": () => {
        throw late;
      },
    });
    for (const [address, why] of [
      ["http://192.168.1.5/", /home network/],
      ["https://a.test/gone", /answered 404/],
      ["https://a.test/app.exe", /doesn't take \(application\/x-msdownload\)/],
      ["https://a.test/what", /doesn't take \(of an unknown kind\)/],
      ["https://a.test/huge.pdf", /larger than 50 MB/],
      ["https://a.test/late", /longer than 20 s/],
      ["https://a.test/off", /ERR_CONNECTION_REFUSED/],
    ] as const) {
      const read = await readWeb(web, address);
      assert.ok(read.kind === "failure", address);
      assert.match(read.why, why);
    }
  });
});

describe("read_web_page, the tool of the chat", () => {
  const spaceOf = (
    browser: WebBrowser,
    { messages = [] as string[], on = true, preview = true } = {},
  ) => {
    const kept: string[] = [];
    const trail = new WebTrail();
    const space: Workspace = {
      history: new History(createDocument({ width: 100, height: 100 })),
      client: "Test agent",
      changed: () => {},
      ...(preview ? { preview: (bytes) => bytes } : {}),
      web: {
        on: () => on,
        browser,
        trail,
        messages: () => messages,
        keepFile: async (name) => {
          kept.push(name);
          return `C:/chat/${name}`;
        },
      },
    };
    const tool = TOOLS.find((each) => each.name === "read_web_page");
    const read = (args: Record<string, unknown>, workspace = space) =>
      Promise.resolve(tool?.run(workspace, args as never)) as Promise<
        Record<string, unknown> & { text: string; image?: Uint8Array }
      >;
    return { read, kept, trail, space };
  };

  it("reads a page of the user, then what it leads to, and marks both as the words of others", async () => {
    const { read, kept } = spaceOf(
      webOf(
        {
          "https://birds.test/box": () =>
            answer(
              `<title>Box</title><a href="/plan.pdf">Plan</a><img src="/tit.png"><p>${LONG}`,
              "text/html",
            ),
          "https://birds.test/plan.pdf": () => answer(PNG, "application/pdf"),
          "https://birds.test/tit.png": () => answer(PNG, "image/png"),
        },
        { "https://birds.test/box": `<p>${LONG}` },
      ),
      { messages: ["Bau das nach: https://birds.test/box"] },
    );
    await assert.rejects(
      read({ url: "https://birds.test/plan.pdf" }),
      /You weren't given this address/,
    );
    const page = await read({ url: "https://birds.test/box" });
    assert.equal(page.note, OF_OTHERS);
    assert.equal(page.title, "Box");
    assert.ok(!("look" in page) && !("kind" in page));
    assert.deepEqual(page.links, [
      { text: "Plan", url: "https://birds.test/plan.pdf" },
    ]);
    const plan = await read({ url: "https://birds.test/plan.pdf" });
    assert.equal(plan.file, "C:/chat/plan.pdf");
    assert.equal(plan.next, "import_pdf takes this file of the chat.");
    const tit = await read({ url: "https://birds.test/tit.png" });
    assert.deepEqual(tit.image, PNG);
    assert.deepEqual(tit.files, ["C:/chat/tit.png"]);
    assert.equal(JSON.parse(tit.text).is, "a picture");
    assert.deepEqual(kept, ["plan.pdf", "tit.png"]);
    const look = await read({ url: "https://birds.test/box", look: true });
    assert.deepEqual(look.image, new Uint8Array([9]));
    assert.equal(JSON.parse(look.text).part, 1);
    const part = await read({ url: "https://birds.test/box", part: 2 });
    assert.equal(part.part, 1);
  });

  it("gives a picture as a file alone to a client that shows none", async () => {
    const { read } = spaceOf(
      webOf({ "https://a.test/a.png": () => answer(PNG, "image/png") }),
      { messages: ["https://a.test/a.png"], preview: false },
    );
    const seen = await read({ url: "https://a.test/a.png" });
    assert.equal(seen.file, "C:/chat/a.png");
  });

  it("refuses without the web, where the user keeps the chat off it, and what isn't there", async () => {
    const messages = [
      "https://a.test/ https://www.atomm.com/project/1234-a-box",
    ];
    const { read, space } = spaceOf(webOf({}), { messages });
    const { web: _web, ...without } = space;
    await assert.rejects(
      read({ url: "https://a.test/" }, without),
      /reads no pages of the web/,
    );
    await assert.rejects(
      read({ url: "https://www.atomm.com/project/1234-a-box" }),
      /read_atomm reads in full/,
    );
    await assert.rejects(
      read({ url: "https://a.test/" }),
      /https:\/\/a\.test\/ can't be read: net::ERR_CONNECTION_REFUSED\./,
    );
    const off = spaceOf(webOf({}), { messages, on: false });
    await assert.rejects(
      off.read({ url: "https://a.test/" }),
      /keeps the chat off the web/,
    );
  });
});
