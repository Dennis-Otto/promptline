import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import type { ElectronApi } from "../src/main/app/host.ts";
import {
  approvalAsked,
  saveApproval,
  windowApproval,
} from "../src/main/approval.ts";
import { approvalOf } from "../src/main/mcp/approval-tools.ts";
import {
  previewFromWindow,
  productFromWindow,
} from "../src/main/mcp/product-pictures.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { ToolImage, Workspace } from "../src/main/mcp/workspace.ts";
import {
  type PaperElectron,
  type PaperFormat,
  paperFile,
} from "../src/main/paper-print.ts";
import type { AskProduct } from "../src/main/product.ts";
import { inlineWork } from "../src/main/work/jobs.ts";
import { History } from "../src/shared/document/history.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";
import { DEFAULT_SETTINGS } from "../src/shared/settings.ts";
import {
  crystal,
  drawing,
  mug,
  mugs,
  nightLight,
  print,
  shape,
  sign,
  square,
  tumbler,
  twoSided,
  words,
} from "./goods-fixtures.ts";
import { assembledBox, boxDocument } from "./solidcraft-fakes.ts";
import { tempFolder } from "./temp.ts";

type Request = Parameters<AskProduct>[0];

const FILE = new Uint8Array([0xff, 0xd8, 1]);
const SMALL = new Uint8Array([0xff, 0xd8, 9]);

/** A workspace of a drawing whose window draws pictures and prints pages, and notes what it was asked. */
function workspace(document: Document, more: Partial<Workspace> = {}) {
  const asked: Request[] = [];
  const pages: { html: string; format: PaperFormat }[] = [];
  const offered: string[] = [];
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    product: async (request) => {
      asked.push(request);
      return {
        bytes: FILE,
        type: "image/jpeg",
        preview: SMALL,
        frames: request.plan.frames.length,
      };
    },
    printPaper: async (html, format) => {
      pages.push({ html, format });
      return Buffer.from(format);
    },
    offerFile: async (_bytes, name) => {
      offered.push(name);
      return `/chat/${name}`;
    },
    ...more,
  };
  const call = (name: string, args: Record<string, unknown>) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool);
    return tool.run(space, args as never) as Promise<ToolImage>;
  };
  return {
    space,
    asked,
    pages,
    offered,
    sheet: (args: Record<string, unknown> = {}) =>
      call("make_approval_sheet", args),
    picture: (args: Record<string, unknown> = {}) =>
      call("render_product", { title: "Probe", ...args }),
  };
}

/** A drawing in a plywood that Promptline knows. */
const onPlywood = (document: Document): Document => ({
  ...document,
  material: { id: "plywood-3", name: "Birch plywood 3 mm" },
});

/** The prices of a workshop, of which the quote needs nothing more for a plywood. */
const PRICED = {
  materials: {
    list: () =>
      MATERIALS.map((material) =>
        material.id === "plywood-3"
          ? { ...material, price: { per: "m2" as const, amount: 50 } }
          : material,
      ),
    save: async () => MATERIALS,
  },
  quoteRates: () => ({
    ...DEFAULT_SETTINGS,
    machineRate: 30,
    labourRate: 20,
    jobMinutes: 0,
    quoteMargin: 0,
    vatRate: 19,
  }),
  work: inlineWork,
} as unknown as Partial<Workspace>;

const heading = ({ plan }: Request) =>
  Math.round(((plan.frames[0]?.yaw ?? Number.NaN) * -180) / Math.PI) + 0;

/** The scene of a request, which is of the kind that the test names. */
function sceneOf<K extends Request["scene"]["kind"]>(
  request: Request | undefined,
  kind: K,
) {
  assert.ok(request?.scene.kind === kind);
  return request.scene as Request["scene"] & { readonly kind: K };
}

describe("product pictures of everything that is sold, from the chat", () => {
  it("draw a mug with a second one behind it that shows the handle", async () => {
    const { picture, asked } = workspace(mug());
    const { text } = await picture();
    assert.equal(JSON.parse(text).made_into, "mug");
    assert.equal(sceneOf(asked[0], "vessel").second, 72);
    // One camera on one side, a turn, or as the user says: the mug alone.
    await picture({ second: false });
    await picture({ turn: 90 });
    await picture({ motion: "turntable", frames: 12 });
    assert.deepEqual(
      asked.slice(1).map((each) => sceneOf(each, "vessel").second),
      [null, null, null],
    );
  });

  it("take the size, the material and the colours that the user says", async () => {
    const { picture, asked } = workspace(crystal());
    await picture({ stand: "black", light: "warm" });
    const block = sceneOf(asked[0], "crystal");
    assert.ok(block.points.length > 0);
    assert.equal(block.base?.light, "#ffd9a0");
    await picture({ stand: "wood", light: "blau" });
    // The light of a lamp, clearer than the blue of a thing.
    assert.equal(sceneOf(asked[1], "crystal").base?.light, "#3d76ff");
    await picture({ made_into: "flat", color: "#AA0000", light: "kalt" });
    assert.equal(sceneOf(asked[2], "plates").look.wood, "#aa0000");
    await assert.rejects(
      picture({ color: "dunno", light: "hm" }),
      /"dunno" is no colour[\s\S]*"hm" is no colour/,
    );
    await assert.rejects(
      picture({ background: "wall" }),
      /A crystal doesn't hang on a wall/,
    );
  });

  it("leave the marks away for a bare blank, of each kind", async () => {
    const why = "The blank as it was bought";
    for (const [document, kind] of [
      [mug(), "vessel"],
      [print(), "panel"],
      [crystal(), "crystal"],
      [sign(), "plates"],
      [nightLight(), "night-light"],
    ] as const) {
      const { picture, asked } = workspace(document, { said: () => true });
      await picture({ bare: why });
      const scene = sceneOf(asked[0], kind);
      const marks =
        "face" in scene
          ? scene.face.layers.length
          : "points" in scene
            ? scene.points.length
            : (scene.model.parts[0]?.front?.length ?? 0);
      assert.equal(marks, 0, kind);
    }
  });

  it("show the front of a night light that is mirrored for an engraving from behind", async () => {
    const plain = nightLight();
    const behind = {
      ...plain,
      objects: Object.fromEntries(
        Object.entries(plain.objects).map(([id, object]) => [
          id,
          {
            ...object,
            transform: [
              -1,
              0,
              0,
              1,
              200 - object.transform[4],
              object.transform[5],
            ],
          },
        ]),
      ),
    } as unknown as Document;
    const [first, second] = [workspace(plain), workspace(behind)];
    await first.picture();
    await second.picture();
    assert.deepEqual(
      sceneOf(second.asked[0], "night-light").model,
      sceneOf(first.asked[0], "night-light").model,
    );
    await second.picture({ from_behind: false });
    assert.notDeepEqual(
      sceneOf(second.asked[1], "night-light").model,
      sceneOf(first.asked[0], "night-light").model,
    );
    const { approval } = await approvalOf(second.space, {});
    assert.deepEqual(
      approval.texts.map(({ text }) => text),
      ["Jonathan", "14.03.2026"],
    );
  });

  it("show the front of clear plates that aren't put together, too", async () => {
    // Two tags of clear acrylic, whose names are engraved from behind.
    const tags = (mirrored: boolean) =>
      drawing(
        { width: 200, height: 100, machine: "x1" },
        ["Anna", "Ben"].map((name, at) =>
          words(name, name, 0, 0, {
            transform: mirrored
              ? [-1, 0, 0, 1, 70 + at * 100, 50]
              : [1, 0, 0, 1, 130 - at * 100, 50],
          } as Partial<DrawObject>),
        ),
        {
          cut: [
            shape("first", square(20, 20, 60)),
            shape("second", square(120, 20, 60)),
          ],
          material: "Acryl klar 3 mm",
        },
      );
    const seen = async (document: Document, args = {}) => {
      const { picture, asked } = workspace(document);
      await picture(args);
      const { model } = sceneOf(asked[0], "plates");
      return model.parts
        .map(({ front }) => JSON.stringify(front))
        .sort()
        .join();
    };
    const front = await seen(tags(false));
    assert.equal(await seen(tags(true)), front);
    assert.notEqual(await seen(tags(true), { from_behind: false }), front);
    assert.equal(await seen(tags(false), { from_behind: false }), front);
  });

  it("show the parts of a piece where the user asks for them", async () => {
    const { picture, asked } = workspace(boxDocument());
    await picture({ apart: true });
    assert.equal(sceneOf(asked[0], "plates").alone, false);
    // A mug has none, whatever it is asked for.
    await assert.rejects(workspace(mug()).picture({ apart: true }), /parts/);
  });
});

describe("the small picture of the sheet of the window", () => {
  it("comes with what the design is made into and the backgrounds that fit", async () => {
    const { space, asked, offered } = workspace(nightLight());
    assert.deepEqual(await previewFromWindow(space, { title: "Preview" }), {
      picture: `data:image/jpeg;base64,${Buffer.from(SMALL).toString("base64")}`,
      kind: "night-light",
      count: 1,
      lying: false,
      background: "dark",
      backgrounds: ["white", "grey", "dark"],
    });
    assert.equal(asked[0]?.width, 768);
    assert.deepEqual(offered, []);
    // Plates that nothing puts together take the side that they are drawn on.
    const lying = async (document: Document) => {
      const shown = await previewFromWindow(workspace(document).space, {
        title: "Preview",
      });
      return "error" in shown ? shown.error : shown.lying;
    };
    assert.equal(await lying(boxDocument()), true);
    assert.equal(await lying(assembledBox()), false);
  });

  it("says in the words of the window why there is none", async () => {
    const reason = async (document: Document, asked: unknown = {}) => {
      const shown = await previewFromWindow(
        workspace(document).space,
        asked === null ? null : { title: "Preview", ...(asked as object) },
        "de",
      );
      return "error" in shown ? shown.error : "";
    };
    const text = textOf("de");
    assert.equal(await reason(mug([])), text("product.empty"));
    assert.match(await reason(mug(), null), /can't make/);
    assert.match(await reason(mug(), { color: "dunno" }), /no colour/);
    assert.equal(
      await reason(drawing({}, []), { made_into: "piece" }),
      text("model3d.empty"),
    );
    // What isn't a refusal is no answer to a user.
    await assert.rejects(
      previewFromWindow(
        workspace(mug(), {
          product: async () => {
            throw new Error("The window is gone.");
          },
        }).space,
        { title: "Preview" },
      ),
      /window is gone/,
    );
    const { space } = workspace(mug());
    assert.deepEqual(await productFromWindow(space, { title: "Tasse" }), {
      file: "/chat/Tasse.jpg",
      name: "Tasse.jpg",
    });
  });
});

describe("the sheet to approve, from the chat", () => {
  it("makes a PDF with the picture and the names of the drawing, and shows the agent the page", async () => {
    const { sheet, asked, pages, offered } = workspace(mug());
    const answer = await sheet();
    assert.deepEqual(offered, ["Preview to approve Mug.pdf"]);
    assert.deepEqual(answer.files, ["/chat/Preview to approve Mug.pdf"]);
    assert.equal(answer.type, "image/jpeg");
    assert.equal(Buffer.from(answer.image as Uint8Array).toString(), "jpeg");
    assert.deepEqual(
      pages.map(({ format }) => format),
      ["jpeg", "pdf"],
    );
    assert.ok(pages[1]?.html.includes("<li>Emma</li>"));
    // One picture has the whole width of the page.
    assert.equal(asked.length, 1);
    assert.deepEqual([asked[0]?.width, asked[0]?.height], [1400, 933]);
    const says = JSON.parse(answer.text);
    assert.equal(says.product, "Mug");
    assert.equal(says.workshop, "");
    assert.equal(says.pictures, undefined);
    assert.equal(says.files[0].name, "Preview to approve Mug.pdf");
  });

  it("takes what the user says of the order, and what a picture says beside the texts", async () => {
    const { sheet, asked, pages, offered } = workspace(nightLight(), {
      workshop: () => ({ name: "Werkstatt Winter", logo: "" }),
      preview: () => SMALL,
      quoteRates: () => ({ ...DEFAULT_SETTINGS, currency: "CHF" }),
    });
    const answer = await sheet({
      title: "Nachtlicht mit Mond",
      language: "de",
      customer: " Familie Muster ",
      quantity: 2,
      texts: ["Jonathan", " Für immer ", "Für immer"],
      price: 49.9,
      due: "2027-01-15",
      note: " Bitte prüfen ",
      formats: ["jpeg", "png", "jpeg"],
    });
    assert.equal(answer.image, SMALL);
    assert.deepEqual(offered, [
      "Vorschau zur Freigabe Nachtlicht mit Mond.jpg",
      "Vorschau zur Freigabe Nachtlicht mit Mond.png",
    ]);
    assert.deepEqual(
      pages.map(({ format }) => format),
      ["jpeg", "png"],
    );
    const says = JSON.parse(answer.text);
    assert.deepEqual(
      says.texts.map(({ text }: { text: string }) => text),
      ["Jonathan", "14.03.2026", "Für immer"],
    );
    assert.deepEqual(
      [says.customer, says.quantity, says.due, says.toCustomer, says.workshop],
      [
        "Familie Muster",
        2,
        "15. Januar 2027",
        "Bitte prüfen",
        "Werkstatt Winter",
      ],
    );
    assert.deepEqual(says.price, { cents: 4990, currency: "CHF", vat: null });
    // With its light on in the dark, then off by day.
    assert.deepEqual(
      asked.map((each) => [
        each.background,
        sceneOf(each, "night-light").base.lit,
        each.width,
      ]),
      [
        ["dark", true, 1400],
        ["grey", false, 900],
      ],
    );
  });

  it("shows the side that the first picture hides, and draws each only once", async () => {
    const { space, asked } = workspace(mug());
    const now = new Date(2026, 11, 27);
    const { approval } = await approvalOf(space, { turn: 180 }, now);
    assert.equal(approval.pictures.length, 2);
    assert.equal(approval.date, "27 December 2026");
    assert.equal(heading(asked[0] as Request), 180);
    assert.ok(Math.abs(heading(asked[1] as Request)) < 40);
    const again = await approvalOf(space, { turn: 180, note: "Neu" }, now);
    assert.equal(asked.length, 2);
    assert.equal(again.approval.pictures, approval.pictures);
    await approvalOf(space, { color: "black" });
    assert.equal(asked.length, 3);
  });

  it("shows the back of a sheet beside its front, with the texts of both", async () => {
    const { space, asked } = workspace(twoSided("sideways"));
    const { approval } = await approvalOf(space, {});
    assert.deepEqual(
      approval.texts.map(({ text }) => text),
      ["Anna", "Ben"],
    );
    assert.equal(approval.pictures.length, 3);
    const [angled, front, back] = asked.map((request) =>
      JSON.stringify(sceneOf(request, "plates").model.parts[0]?.front),
    );
    assert.equal(front, angled);
    assert.notEqual(back, front);
    assert.notEqual(back, "[]");
    // Of a sheet of one side there is no such picture.
    assert.equal(
      (await approvalOf(workspace(sign()).space, {})).approval.pictures.length,
      2,
    );
  });

  it("is for all pieces that the drawing gives, unless the user chose one", async () => {
    const three = workspace(mugs("Anna", "Ben", "Mia"));
    const { text } = await three.sheet({ quantity: 3 });
    const says = JSON.parse(text);
    assert.deepEqual(
      says.texts.map(({ text }: { text: string }) => text),
      ["Anna", "Ben", "Mia"],
    );
    assert.match(
      three.pages[0]?.html ?? "",
      /These are the texts of all 3 pieces together\. The picture shows one of them\./,
    );
    const one = await approvalOf(three.space, { piece: 2 });
    assert.deepEqual(
      one.approval.texts.map(({ text }) => text),
      ["Ben"],
    );
    // An open name on a piece that no picture shows.
    await assert.rejects(
      workspace(mugs("Anna", "{Name}")).sheet(),
      /still hold \{Name\}/,
    );
  });

  it("tries a picture again that failed", async () => {
    let fails = true;
    const { space, asked } = workspace(mug());
    const { product } = space;
    const flaky: Workspace = {
      ...space,
      product: async (request) =>
        fails
          ? { unavailable: "the window is busy" }
          : (product as AskProduct)(request),
    };
    await assert.rejects(approvalOf(flaky, {}), /the window is busy/);
    fails = false;
    assert.equal((await approvalOf(flaky, {})).approval.product, "Mug");
    assert.equal(asked.length, 1);
  });

  it("gives the words of a day that is no date as they are", async () => {
    const day = async (due: string) =>
      (await approvalOf(workspace(mug()).space, { due })).approval.due;
    assert.equal(await day(" vor Ostern "), "vor Ostern");
    assert.equal(await day("2027-13-40"), "2027-13-40");
  });

  it("gives the price of the quote, or says what the quote lacks", async () => {
    const board = onPlywood(sign());
    const { space } = workspace(board, PRICED);
    const { approval, needs, quoted } = await approvalOf(space, {
      price: "quote",
      quantity: 3,
    });
    assert.deepEqual(needs, []);
    assert.deepEqual(quoted, { times: 3, pieces: 1 });
    assert.equal(approval.price?.vat, 19);
    assert.ok((approval.price?.cents ?? 0) > 100);
    // The minutes that putting it together takes, by its newest guide.
    const more = await approvalOf(
      {
        ...space,
        guides: {
          list: () => [{ name: "Schild.pdf", file: "/chat/Schild.pdf" }],
          read: () => ({ source: { time: "60 min" } }),
        },
      } as unknown as Workspace,
      { price: "quote", quantity: 3 },
    );
    assert.ok(
      (more.approval.price?.cents ?? 0) > (approval.price?.cents ?? 0) + 5000,
    );
    await assert.rejects(
      workspace(board).sheet({ price: "quote" }),
      /The quote gives no price yet, as it needs/,
    );
  });

  it("quotes the drawing as often as it takes for the quantity, and never a price that may be a wrong one", async () => {
    const coasters = onPlywood(
      drawing({ width: 300, height: 100, machine: "x1" }, [], {
        cut: [0, 1, 2].map((at) =>
          shape(`coaster-${at}`, square(10 + at * 90, 10, 80)),
        ),
      }),
    );
    const { space, sheet, pages } = workspace(coasters, PRICED);
    const of = async (args: object) => {
      const { approval, quoted } = await approvalOf(space, {
        price: "quote",
        ...args,
      });
      return { cents: approval.price?.cents, quoted };
    };
    const flat = { made_into: "flat" as const };
    const once = await of(flat);
    assert.deepEqual(once.quoted, { times: 1, pieces: 3 });
    // Three of them are the drawing once, not three times.
    assert.equal((await of({ ...flat, quantity: 3 })).cents, once.cents);
    const seven = await of({ ...flat, quantity: 7 });
    assert.deepEqual(seven.quoted, { times: 3, pieces: 3 });
    assert.ok(
      Math.abs((seven.cents ?? 0) - 3 * (once.cents ?? Number.NaN)) <= 3,
    );
    // Whether these are one product or three, the drawing doesn't say.
    for (const args of [
      { quantity: 3 },
      { ...flat, quantity: 2 },
      { ...flat, piece: 1 },
    ]) {
      const unclear = await of(args);
      assert.equal(unclear.cents, undefined);
      assert.equal(unclear.quoted?.times, null);
      await assert.rejects(
        sheet({ price: "quote", ...args }),
        /may be a wrong one: ask the user/,
      );
    }
    pages.splice(0);
    const says = JSON.parse(
      (await sheet({ ...flat, price: "quote", quantity: 7 })).text,
    );
    assert.match(says.priceFor, /made 3 times, which gives 9 pieces/);
    // The customer reads the price alone.
    assert.ok(!pages[0]?.html.includes("which gives"));
    // The user's own price is what they say it is.
    const own = JSON.parse((await sheet({ price: 60, quantity: 3 })).text);
    assert.equal(own.priceFor, undefined);
    assert.equal(own.price.cents, 6000);
  });

  it("refuses a page with an open placeholder, or where nothing can be drawn", async () => {
    const open = workspace(mug([words("name", "{Name}", 92, 50)]));
    await assert.rejects(
      open.sheet(),
      /still hold \{Name\}.*update_object.*make_series/,
    );
    await assert.rejects(workspace(mug([])).sheet(), /nothing/i);
    for (const none of ["offerFile", "printPaper"]) {
      await assert.rejects(
        workspace(mug(), { [none]: undefined }).sheet(),
        /This client makes no pages/,
      );
    }
  });
});

describe("the sheet to approve, from the window", () => {
  it("takes only what a field can hold", () => {
    assert.deepEqual(approvalAsked({ title: "Tasse", other: 1 }), {
      title: "Tasse",
    });
    assert.equal(approvalAsked({ quantity: "viele" }), null);
  });

  it("shows the page with its warnings, or says why there is none", async () => {
    const { space } = workspace(mug([words("name", "{Name}", 92, 50)]));
    const shown = await windowApproval(space, { language: "de" }, "de");
    assert.ok("approval" in shown);
    assert.deepEqual(shown.approval.open, ["Name"]);
    const text = textOf("de");
    assert.deepEqual(await windowApproval(space, null, "de"), {
      error: text("approval.failed"),
    });
    assert.deepEqual(await windowApproval(workspace(mug([])).space, {}, "de"), {
      error: text("product.empty"),
    });
  });

  it("saves the page where the user chooses, as the file of its ending", async () => {
    const folder = tempFolder("promptline-approval-");
    const text = textOf("de");
    const dialogs: unknown[] = [];
    let answer: object = {
      canceled: false,
      filePath: path.join(folder, "Freigabe.pdf"),
    };
    const electron = {
      dialog: {
        showSaveDialog: async (options: unknown) => {
          dialogs.push(options);
          return answer;
        },
      },
    } as unknown as Pick<ElectronApi, "dialog">;
    const { space, pages } = workspace(tumbler());
    const save = (asked: unknown, format: unknown, from = space) =>
      saveApproval(electron, from, asked, format, text);
    assert.deepEqual(await save({ language: "de" }, "pdf"), {
      file: path.join(folder, "Freigabe.pdf"),
    });
    assert.equal(
      readFileSync(path.join(folder, "Freigabe.pdf"), "utf8"),
      "pdf",
    );
    assert.deepEqual(dialogs, [
      {
        defaultPath: "Vorschau zur Freigabe Thermobecher.pdf",
        filters: [{ name: "PDF", extensions: ["pdf"] }],
      },
    ]);
    answer = { canceled: true };
    assert.equal(await save({ title: "Becher" }, "jpeg"), null);
    assert.deepEqual(dialogs[1], {
      defaultPath: "Preview to approve Becher.jpg",
      filters: [{ name: "JPG", extensions: ["jpg"] }],
    });
    // Cancelled, the page isn't even made.
    assert.equal(pages.length, 1);
    for (const [asked, format] of [
      [null, "pdf"],
      [{}, "docx"],
    ]) {
      assert.deepEqual(await save(asked, format), {
        problem: text("approval.failed"),
      });
    }
    const refused = await save({}, "pdf", workspace(mug([])).space);
    assert.ok(refused && "problem" in refused);
    await assert.rejects(
      save(
        {},
        "pdf",
        workspace(mug(), {
          product: async () => {
            throw new Error("The window is gone.");
          },
        }).space,
      ),
      /window is gone/,
    );
  });
});

describe("a page of HTML as a file", () => {
  it("prints a PDF or takes a picture of the whole page, in a window that runs no script", async () => {
    const folder = tempFolder("promptline-paper-");
    const sent: [string, unknown][] = [];
    let attached = 0;
    let height = 900;
    let breaks = false;
    const offscreen: boolean[] = [];
    class BrowserWindow {
      loaded = "";
      constructor({
        webPreferences,
      }: {
        webPreferences: { javascript: boolean; offscreen: boolean };
      }) {
        assert.equal(webPreferences.javascript, false);
        offscreen.push(webPreferences.offscreen);
      }
      async loadFile(file: string) {
        this.loaded = readFileSync(file, "utf8");
        assert.equal(this.loaded, "<p>Page</p>");
      }
      webContents = {
        printToPDF: async () => Buffer.from("%PDF"),
        debugger: {
          attach: () => {
            attached += 1;
          },
          detach: () => {
            attached -= 1;
          },
          sendCommand: async (command: string, params: unknown) => {
            sent.push([command, params]);
            if (breaks) {
              throw new Error("No picture.");
            }
            return command === "Page.getLayoutMetrics"
              ? { cssContentSize: { height } }
              : { data: Buffer.from("picture").toString("base64") };
          },
        },
      };
      destroy() {}
    }
    const electron = { BrowserWindow } as unknown as PaperElectron;
    const made = async (format: PaperFormat) =>
      Buffer.from(
        await paperFile(electron, "<p>Page</p>", format, folder),
      ).toString();
    assert.equal(await made("pdf"), "%PDF");
    assert.equal(await made("jpeg"), "picture");
    // A picture of a hidden window often never comes: its page is drawn into memory.
    assert.deepEqual(offscreen, [false, true]);
    const [size, , shot] = sent.splice(0);
    assert.deepEqual(size, [
      "Emulation.setDeviceMetricsOverride",
      { width: 794, height: 1123, deviceScaleFactor: 2, mobile: false },
    ]);
    // A whole page at least, and as high as a longer one is.
    assert.deepEqual(shot, [
      "Page.captureScreenshot",
      {
        format: "jpeg",
        quality: 92,
        captureBeyondViewport: true,
        clip: { x: 0, y: 0, width: 794, height: 1123, scale: 1 },
      },
    ]);
    height = 2246.4;
    assert.equal(await made("png"), "picture");
    assert.deepEqual(sent.at(-1), [
      "Page.captureScreenshot",
      {
        format: "png",
        captureBeyondViewport: true,
        clip: { x: 0, y: 0, width: 794, height: 2247, scale: 1 },
      },
    ]);
    breaks = true;
    await assert.rejects(made("png"), /No picture/);
    assert.equal(attached, 0);
    // Nothing of the pages stays.
    assert.ok(existsSync(folder));
    assert.deepEqual(readdirSync(folder), []);
  });
});
