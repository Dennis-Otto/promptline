import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strToU8, zipSync } from "fflate";
import type { AtommFetch } from "../src/main/atomm-project.ts";
import { OTHERS, SIGN_IN } from "../src/main/mcp/atomm-tools.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { ToolImage, Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument, DocumentError } from "../src/shared/document/model.ts";
import {
  answer,
  commentsOf,
  DETAIL,
  detail,
  fakeFetch,
  LINK,
  PNG,
  picture,
  projectRoutes,
  stored,
} from "./atomm-fixtures.ts";

/** A made-up project of xTool Studio: one path that the laser cuts. */
const XS = zipSync({
  "project.json": strToU8(JSON.stringify({ activeCanvasId: "c1" })),
  "canvases/c1.json": strToU8(JSON.stringify({ id: "c1", groupData: {} })),
  "canvases/c1/displays-0.json": strToU8(
    JSON.stringify({
      canvasId: "c1",
      displays: [
        {
          id: "d1",
          type: "PATH",
          transform: [1, 0, 0, 1, 10, 20],
          dPath: "M0 0 L10 0 L10 5 Z",
          layerColor: "#FF0000",
          customData: { processingType: "VECTOR_CUTTING" },
        },
      ],
    }),
  ),
});

/** A workspace of the chat with a fake of Atomm, signed in with `token`, and the user's sign-ins to come. */
function workspaceOf(
  fetcher: AtommFetch,
  token: string | null = null,
  signIns: (string | null)[] = [],
  chat: Partial<Workspace> = {},
) {
  const files = new Map<string, Uint8Array>();
  const opened: string[] = [];
  const space: Workspace = {
    history: new History(createDocument()),
    client: "Claude Code",
    changed: () => {},
    attachment: (file) => {
      const bytes = files.get(file);
      if (!bytes) {
        throw new DocumentError(`${file} is no file of the chat.`);
      }
      return bytes;
    },
    keep: (bytes, type) => {
      const file = `/chat/kept-${files.size + 1}.${type === "image/png" ? "png" : "jpg"}`;
      files.set(file, bytes);
      return file;
    },
    // A PNG makes no small picture, as one that can't be read.
    preview: (bytes) =>
      bytes[0] === 0x89 ? null : new Uint8Array([9, bytes[0] as number]),
    atomm: {
      fetch: fetcher,
      token: async () => token,
      signIn: async (page) => {
        opened.push(page);
        return signIns.shift() ?? null;
      },
      keepFile: (bytes, name) => {
        const file = `/chat/downloads/${name}`;
        files.set(file, bytes);
        return file;
      },
    },
    ...chat,
  };
  return { space, files, opened };
}

const tool = (name: string) => {
  const found = TOOLS.find((each) => each.name === name);
  assert.ok(found);
  return found;
};

const read = (space: Workspace, args: Record<string, unknown> = {}) =>
  tool("read_atomm").run(space, { url: LINK, ...args } as never) as Promise<
    ToolImage | Record<string, unknown>
  >;

const importing = (space: Workspace, args: Record<string, unknown> = {}) =>
  tool("import_atomm").run(space, { url: LINK, ...args } as never) as Promise<
    Record<string, unknown>
  >;

/** What a tool's answer says, a picture's or a plain one. */
function saidOf(result: ToolImage | Record<string, unknown>) {
  return (
    "image" in result ? JSON.parse((result as ToolImage).text) : result
  ) as Record<string, unknown>;
}

describe("the tool read_atomm", () => {
  it("reads a project with its comments and shows its pictures, kept as files of the chat", async () => {
    const fetcher = fakeFetch(projectRoutes());
    const { space, files } = workspaceOf(fetcher, "token-of-a-test");
    const result = (await read(space)) as ToolImage;
    assert.deepEqual(result.image, new Uint8Array([9, 0xff]));
    assert.equal(result.type, "image/jpeg");
    assert.deepEqual(result.more, [
      { image: new Uint8Array([9, 0xff]), type: "image/jpeg" },
    ]);
    assert.deepEqual(result.files, [
      "/chat/kept-1.jpg",
      "/chat/kept-2.png",
      "/chat/kept-3.jpg",
    ]);
    assert.deepEqual(files.get("/chat/kept-2.png"), PNG);
    const said = saidOf(result);
    assert.equal(said.note, OTHERS);
    assert.equal(
      (said.project as { title: string }).title,
      "Test box with a sliding lid",
    );
    assert.deepEqual(said.comments, {
      total: 3,
      newest: [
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
    assert.deepEqual(said.pictures, [
      { of: "cover", file: "/chat/kept-1.jpg", seen: true },
      { of: "picture", file: "/chat/kept-2.png", seen: false },
      { of: "picture", failure: "Atomm gave no picture that Promptline reads" },
      { of: "step 1", file: "/chat/kept-3.jpg", seen: true },
    ]);
    assert.equal(said.signedIn, true);
    assert.equal(said.picturesLeft, undefined);
    // The project is read without the user's sign-in, as anyone reads it.
    assert.ok(fetcher.calls.every((call) => !("utoken" in call.init.headers)));
  });

  it("reads no comments where none are asked, and says why where Atomm gave none", async () => {
    const quiet = fakeFetch(projectRoutes());
    const asked = saidOf(await read(workspaceOf(quiet).space, { comments: 0 }));
    assert.equal(asked.comments, undefined);
    assert.equal(asked.signedIn, false);
    assert.ok(quiet.calls.every((call) => !call.url.includes("/comments")));
    const routes = projectRoutes();
    routes[commentsOf(5)] = () => new Response("down", { status: 503 });
    const failed = saidOf(
      await read(workspaceOf(fakeFetch(routes)).space, { comments: 5 }),
    );
    assert.deepEqual(failed.comments, { failure: "Atomm answered 503." });
  });

  it("loads no pictures where the client keeps and shows none, and at most twelve", async () => {
    const fetcher = fakeFetch(projectRoutes());
    const bare = workspaceOf(fetcher, null, [], {
      keep: undefined,
      preview: undefined,
    });
    const said = await read(bare.space);
    assert.ok(!("image" in said));
    assert.deepEqual(said.pictures, []);
    assert.equal(said.picturesLeft, 4);
    assert.ok(fetcher.calls.every((call) => !call.url.includes("x-oss")));
    const many = Array.from({ length: 15 }, (_, at) => picture(`p${at}.jpg`));
    const routes = projectRoutes(
      detail({ cover: "", images: many, extra: {}, steps: [] }),
    );
    const kept = workspaceOf(fakeFetch(routes), null, [], {
      preview: undefined,
    });
    const keptOnly = (await read(kept.space)) as Record<string, unknown>;
    assert.ok(!("image" in keptOnly));
    assert.equal((keptOnly.pictures as unknown[]).length, 12);
    assert.equal(keptOnly.picturesLeft, 3);
    // A client that shows pictures but keeps none shows the one alone.
    const one = projectRoutes(detail({ images: [], extra: {}, steps: [] }));
    const shown = (await read(
      workspaceOf(fakeFetch(one), null, [], { keep: undefined }).space,
    )) as ToolImage;
    assert.equal(shown.more, undefined);
    assert.deepEqual(shown.files, []);
    assert.deepEqual(saidOf(shown).pictures, [{ of: "cover", seen: true }]);
  });

  it("refuses a client without Atomm and a link that isn't one of Atomm", async () => {
    const { space } = workspaceOf(fakeFetch({}), null, [], {
      atomm: undefined,
    });
    await assert.rejects(read(space), /only the app of Promptline does/);
    await assert.rejects(
      read(workspaceOf(fakeFetch({})).space, {
        url: "https://www.example.test/project/1",
      }),
      /is no link of a project or a design of Atomm/,
    );
  });
});

describe("the tool import_atomm", () => {
  /** The routes of the project with its file of xTool Studio, its SVG and a PNG. */
  const withFiles = (data = detail()) => ({
    ...projectRoutes(data),
    [stored("box.xs")]: () => new Response(XS),
    [stored("box.svg")]: () => new Response("<svg/>"),
  });

  it("asks for the user's sign-in at Atomm and downloads nothing without it", async () => {
    const fetcher = fakeFetch(withFiles());
    const { space, opened } = workspaceOf(fetcher);
    await assert.rejects(importing(space), (error: unknown) => {
      assert.ok(error instanceof DocumentError);
      assert.equal(error.message, SIGN_IN);
      return true;
    });
    assert.deepEqual(opened, []);
    await assert.rejects(
      importing(space, { login: true }),
      /closed the window of Atomm without signing in/,
    );
    assert.deepEqual(opened, ["https://www.atomm.com/project/4321"]);
    assert.deepEqual(fetcher.calls, []);
  });

  it("downloads the project of xTool Studio once the user signed in, and imports it as import_xs does", async () => {
    const fetcher = fakeFetch(withFiles());
    const { space, files } = workspaceOf(fetcher, null, ["token-of-a-test"]);
    const result = await importing(space, { login: true });
    assert.deepEqual(result, {
      file: "/chat/downloads/Test box.xs",
      imported: {
        layers: ["layer-2"],
        objects: 1,
        // Each canvas of the project on its plate, as import_xs answers it.
        plates: [{ canvas: "", objects: 1, plate: 1 }],
        skipped: [],
      },
      others: ["Test box.svg", "Notes.dxf"],
      license: {
        name: "Standard Digital File License",
        terms: "For personal use only.",
      },
      note: OTHERS,
    });
    assert.deepEqual(files.get("/chat/downloads/Test box.xs"), XS);
    assert.equal(space.history.steps.at(-1)?.label, "Import Test box");
    // The API hears the user's token, the store of files nothing of the user.
    assert.equal(fetcher.calls[0]?.url, DETAIL);
    assert.equal(fetcher.calls[0]?.init.headers.utoken, "token-of-a-test");
    assert.equal(fetcher.calls[1]?.url, stored("box.xs"));
    assert.equal(fetcher.calls[1]?.init.headers.utoken, undefined);
  });

  it("keeps another file for the tool that places it", async () => {
    const { space, files } = workspaceOf(fakeFetch(withFiles()), "token");
    assert.deepEqual(await importing(space, { file: " test box.SVG " }), {
      file: "/chat/downloads/Test box.svg",
      next: "Place it with import_svg and this file of the chat.",
      others: ["Test box.xs", "Notes.dxf"],
      license: {
        name: "Standard Digital File License",
        terms: "For personal use only.",
      },
      note: OTHERS,
    });
    assert.equal(
      new TextDecoder().decode(files.get("/chat/downloads/Test box.svg")),
      "<svg/>",
    );
    assert.equal(space.history.steps.length, 0);
  });

  it("chooses the file to import, or says which there are", async () => {
    const choose = async (attachFiles: unknown[], file?: string) => {
      const routes = {
        ...projectRoutes(detail({ attachFiles, license: {} })),
        [stored("a.xcs")]: () => new Response("not a project"),
        [stored("a.png")]: () => new Response(PNG),
      };
      const { space } = workspaceOf(fakeFetch(routes), "token");
      return importing(space, file ? { file } : {});
    };
    const xcs = { name: "A.xcs", url: stored("a.xcs") };
    const png = { name: "A.png", url: stored("a.png") };
    const svg = { name: "A.svg", url: stored("a.svg") };
    const dxf = { name: "A.dxf", url: stored("a.dxf") };
    // A project of xTool Creative Space goes to import_xs, which reads it.
    await assert.rejects(choose([png, xcs]), DocumentError);
    assert.deepEqual(await choose([dxf, png]), {
      file: "/chat/downloads/A.png",
      next: "Place it with add_picture and this file of the chat.",
      others: ["A.dxf"],
      note: OTHERS,
    });
    assert.deepEqual(await choose([png]), {
      file: "/chat/downloads/A.png",
      next: "Place it with add_picture and this file of the chat.",
      note: OTHERS,
    });
    await assert.rejects(
      choose([png, svg]),
      /^DocumentError: Name the file to import with file, one of A\.png, A\.svg\.$/,
    );
    await assert.rejects(
      choose([dxf]),
      /imports none of the files of the project \(A\.dxf\)/,
    );
    await assert.rejects(choose([]), /of the project \(none\)/);
    await assert.rejects(
      choose([dxf], "B.svg"),
      /^DocumentError: The project has no file B\.svg; its files are A\.dxf\.$/,
    );
    await assert.rejects(
      choose([dxf], "a.DXF"),
      /Promptline imports no file such as A\.dxf/,
    );
  });

  it("says why Atomm gives no download, and signs in anew where asked", async () => {
    const sold = detail({
      forSale: true,
      origPrice: 2.5,
      hasRight: false,
      attachFiles: [{ name: "Test box.xs", url: "" }],
    });
    const fetcher = fakeFetch(withFiles(sold));
    const { space, opened } = workspaceOf(fetcher, "token");
    await assert.rejects(
      importing(space),
      /^DocumentError: The project is for sale on Atomm \(2\.5\), and Atomm gives Test box\.xs only to whoever bought it/,
    );
    assert.deepEqual(opened, []);
    // A new sign-in where the user closes the window leaves it so.
    await assert.rejects(importing(space, { login: true }), /for sale/);
    assert.equal(opened.length, 1);
    // A new sign-in with the account that bought it downloads it.
    let bought = false;
    const routes = {
      ...withFiles(),
      [DETAIL]: () => answer(bought ? detail() : sold),
    };
    const again = workspaceOf(fakeFetch(routes), "token", ["other-token"]);
    const signIn = again.space.atomm?.signIn;
    assert.ok(signIn);
    (again.space.atomm as { signIn: typeof signIn }).signIn = async (page) => {
      bought = true;
      return signIn(page);
    };
    const result = await importing(again.space, { login: true });
    assert.equal(result.file, "/chat/downloads/Test box.xs");
    const members = fakeFetch(
      withFiles(detail({ hasRight: false, attachFiles: [{ name: "A.svg" }] })),
    );
    await assert.rejects(
      importing(workspaceOf(members, "token").space),
      /as for members or its creator alone/,
    );
  });

  it("refuses a file that Atomm keeps encrypted, and a project that is no zip", async () => {
    const locked = fakeFetch(
      withFiles(
        detail({
          attachFiles: [
            { name: "Test box.xs", url: stored("box.xs"), isEncrypt: true },
          ],
        }),
      ),
    );
    await assert.rejects(
      importing(workspaceOf(locked, "token").space),
      /Atomm keeps Test box\.xs encrypted, for xTool Studio alone/,
    );
    const broken = fakeFetch({
      ...withFiles(),
      [stored("box.xs")]: () => new Response("PK but not a zip"),
    });
    const { space, files } = workspaceOf(broken, "token");
    await assert.rejects(
      importing(space),
      /Test box\.xs is no project of xTool Studio that Promptline reads/,
    );
    assert.equal(files.size, 0);
  });
});
