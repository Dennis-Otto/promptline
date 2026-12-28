import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { RecordStore } from "../src/main/library/record-store.ts";
import { orderRequestOf, ordersKept } from "../src/main/local-orders.ts";
import { localAnswer } from "../src/main/local-turn.ts";
import { argumentsOf } from "../src/main/mcp/arguments.ts";
import { ORDER_TOOLS } from "../src/main/mcp/order-tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { OrderBook } from "../src/main/orders/order-book.ts";
import { History } from "../src/shared/document/history.ts";
import { DEFAULT_MODULES } from "../src/shared/document/materials.ts";
import { createDocument } from "../src/shared/document/model.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { type BookedOrder, orderFrom } from "../src/shared/orders/book.ts";
import { dayOf } from "../src/shared/orders/list.ts";
import { tempFolder } from "./temp.ts";

const day = (after: number) => dayOf(new Date(Date.now() + after * 86_400_000));

/** The tools on a book of their own, with a project that has a file. */
function made() {
  const folder = tempFolder("promptline-order-tools-");
  const project = path.join(folder, "Sign.promptline");
  const xs = path.join(folder, "Sign.xs");
  writeFileSync(project, "project");
  writeFileSync(xs, "job");
  const said = {
    open: project as string | null,
    refused: null as string | null,
    picture: undefined as string | undefined,
    material: true,
  };
  let id = 0;
  const book = new OrderBook({
    store: new RecordStore<BookedOrder>("orders", null, orderFrom),
    folder: () => folder,
    platform: process.platform,
    now: () => new Date(),
    newId: () => {
      id += 1;
      return `id-${id}`;
    },
    materialOf: () =>
      said.material ? { id: "birch-3", name: "Birch" } : undefined,
    readXs: async () => createDocument(),
    openXtool: async () => said.refused,
    projectFile: () => said.open,
    openProject: async () => true,
    designsNow: async () => ["d1"],
    offsets: () => ({}),
    failed: (error) => assert.fail(String(error)),
  });
  const workspace: Workspace = {
    history: new History(createDocument()),
    client: "Test agent",
    changed: () => {},
    orders: {
      book,
      projectFile: () => said.open,
      saved: async () => project,
      picture: async () => said.picture,
      currency: () => "EUR",
    },
  };
  const call = async (name: string, args: object = {}, space = workspace) => {
    const tool = ORDER_TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return (await tool.run(
      space,
      argumentsOf(tool.input).parse(args) as never,
      // biome-ignore lint/suspicious/noExplicitAny: each answer has a shape of its own.
    )) as any;
  };
  const sent = (plate = 0) =>
    book.note([
      {
        plate,
        file: xs,
        name: `Sign ${plate}`,
        design: "d1",
        made: true,
        project,
        document: welcomeDocument(),
        modules: DEFAULT_MODULES,
        own: {},
      },
    ]);
  return { said, book, call, sent, xs, project, workspace };
}

describe("the tools for the orders", () => {
  it("add one for the project that shows, with what the user said", async () => {
    const { said, book, call } = made();
    said.picture = "data:image/jpeg;base64,AA==";
    const added = await call("add_order", {
      title: "Door sign",
      customer: "Muster",
      contact: "Musterweg 1",
      due: day(-1),
      quantity: 2,
      price: 45.5,
      note: "Two holes",
    });
    assert.deepEqual(
      [added.order, added.title, added.price, added.project, added.dueIs],
      ["1", "Door sign", 45.5, "Sign", "late"],
    );
    assert.equal(added.note, "Two holes");
    assert.equal(added.hasContact, true);
    assert.ok(!JSON.stringify(added).includes("Musterweg"));
    const [order] = book.list();
    assert.equal(order?.price, 4550);
    assert.ok(order?.picture);
    // One of no project, without what nobody said.
    const bare = await call("add_order", { title: "Idea", project: false });
    assert.deepEqual(
      ["project", "price", "due", "customer", "note"].filter(
        (key) => key in bare,
      ),
      [],
    );
    said.picture = undefined;
    assert.equal((await call("add_order", { title: "B" })).order, "3");
  });

  it("list them without contact data, late ones and a search too", async () => {
    const { said, call } = made();
    await call("add_order", {
      title: "Late",
      due: day(-2),
      contact: "Musterweg 1",
    });
    await call("add_order", { title: "Today", due: day(0), project: false });
    await call("add_order", { title: "Soon", due: day(3), project: false });
    await call("add_order", {
      title: "Later",
      due: day(30),
      project: false,
      paid: true,
    });
    const all = await call("list_orders");
    assert.deepEqual(
      all.orders.map((each: { title: string; dueIs?: string }) => [
        each.title,
        each.dueIs,
      ]),
      [
        ["Late", "late"],
        ["Today", "today"],
        ["Soon", "soon"],
        ["Later", undefined],
      ],
    );
    assert.equal(all.ofThisProject, "1");
    assert.equal(all.today, day(0));
    assert.ok(!JSON.stringify(all).includes("Musterweg"));
    assert.equal((await call("list_orders", { filter: "late" })).count, 1);
    assert.equal((await call("list_orders", { filter: "unpaid" })).count, 3);
    const one = await call("list_orders", { search: "o", limit: 1 });
    assert.deepEqual([one.count, one.orders.length], [2, 1]);
    said.open = null;
    assert.ok(!("ofThisProject" in (await call("list_orders"))));
  });

  it("read one, with its contact data only where asked", async () => {
    const { said, book, call, sent } = made();
    await call("add_order", { title: "Sign", contact: "Musterweg 1" });
    await sent();
    const read = await call("get_order");
    assert.equal(read.contact, undefined);
    assert.equal(read.runs[0].file, "Sign");
    assert.equal(read.runs[0].material, "Birch");
    assert.match(read.runs[0].values[0], /^[^:]+: \w+/);
    said.material = false;
    assert.equal(
      (await call("get_order", { order: "#1", contact: true })).contact,
      "Musterweg 1",
    );
    // Only the newest files, and how many more there are.
    const order = book.find("1");
    for (let at = 0; at < 14; at += 1) {
      await sent(at);
      await book.ran(order.id);
    }
    const long = await call("get_order");
    assert.deepEqual([long.runs.length, long.olderRuns], [12, 2]);
    assert.ok(!("material" in long.runs[0]));
    await call("add_order", { title: "None", project: false });
    assert.equal(
      (await call("get_order", { order: "2", contact: true })).contact,
      undefined,
    );
    said.open = null;
    await assert.rejects(call("get_order"), /belongs to no order/);
    await assert.rejects(call("get_order", { order: "9" }), /no order 9/);
  });

  it("change one, its price and its project too", async () => {
    const { said, book, call, project } = made();
    await call("add_order", { title: "Sign", price: 5, project: false });
    const changed = await call("update_order", {
      order: "1",
      title: "Door sign",
      state: "approved",
      price: null,
      due: day(1),
    });
    assert.deepEqual(
      [changed.title, changed.state, "price" in changed],
      ["Door sign", "approved", false],
    );
    said.picture = "data:image/jpeg;base64,AA==";
    await call("update_order", { order: "1", project: "current" });
    assert.equal(book.find("1").project?.here, project);
    assert.ok(book.find("1").picture);
    await call("update_order", { project: "none", due: null });
    assert.equal(book.find("1").project, undefined);
    assert.throws(
      () =>
        argumentsOf(
          ORDER_TOOLS.find(({ name }) => name === "update_order")?.input ?? {},
        ).parse({ due: "soon" }),
      /2026-12-24/,
    );
  });

  it("note which file ran, and make it again", async () => {
    const { said, book, call, sent, xs } = made();
    await call("add_order", { title: "Sign" });
    assert.deepEqual(await call("make_again"), {
      result: "never",
      order: "1",
      title: "Sign",
    });
    await sent();
    const ran = await call("mark_run");
    assert.ok(ran.ran);
    const again = await call("make_again");
    assert.deepEqual(
      [again.result, again.sameFile, again.project, again.design],
      ["opened", true, "open", "same"],
    );
    writeFileSync(xs, "changed");
    assert.equal((await call("make_again")).result, "changed");
    const anyway = await call("make_again", { anyway: true });
    assert.equal(anyway.sameFile, false);
    said.refused = "it isn't installed";
    await assert.rejects(
      call("make_again", { anyway: true }),
      /xTool Studio didn't open it: it isn't installed/,
    );
    const marked = await call("mark_run");
    assert.equal(marked.changedInXtoolStudio, true);
    await sent(1);
    await call("mark_run");
    const which = await call("make_again");
    assert.deepEqual([which.result, which.runs.length], ["choose", 2]);
    const back = await call("mark_run", { run: marked.run, ran: false });
    assert.equal(back.ran, undefined);
    rmSync(xs);
    assert.equal(
      (await call("make_again", { run: which.runs[1].run })).result,
      "missing",
    );
    assert.equal(book.list().length, 1);
  });

  it("delete just the one named, and nothing without orders", async () => {
    const { book, call, workspace } = made();
    await call("add_order", { title: "Sign" });
    await call("add_order", { title: "Box" });
    let asked = "";
    const agreed = {
      ...workspace,
      confirmDelete: async (what: string) => {
        asked = what;
        return true;
      },
    };
    await assert.rejects(call("delete_order", { order: "1" }), /they kept it/);
    assert.equal(book.list().length, 2);
    assert.deepEqual(await call("delete_order", { order: "1" }, agreed), {
      deleted: "1",
      title: "Sign",
    });
    assert.deepEqual(
      book.list().map(({ name }) => name),
      ["Box"],
    );
    assert.equal(asked, "1 · Sign");
    const { orders: _orders, ...none } = workspace;
    await assert.rejects(call("list_orders", {}, none), /has no orders/);
  });
});

describe("a short request for the orders", () => {
  const asked = {
    id: "one",
    number: "1",
    name: "Sign",
    state: "making",
    asked: { id: "r1", name: "Sign" },
  } as const;

  it("asks for the open ones, the late ones or those not paid", () => {
    const filter = (prompt: string) =>
      orderRequestOf(prompt, null)?.input.filter;
    assert.equal(filter("Welche Aufträge sind offen?"), "open");
    assert.equal(filter("Zeig mir die offenen Aufträge"), "open");
    assert.equal(filter("Which orders are open?"), "open");
    assert.equal(filter("Was ist überfällig?"), "late");
    assert.equal(filter("Show me all overdue orders"), "late");
    assert.equal(filter("Welche Aufträge sind noch unbezahlt?"), "unpaid");
    for (const other of [
      "Was ist offen?",
      "Welche Aufträge von Muster sind offen?",
      "Welche Aufträge sind offen und unbezahlt?",
      "Aufträge",
      "Öffne den Auftrag 12",
      "Ist der Auftrag noch offen?",
      "Der Auftrag ist unbezahlt",
      "Open the order",
      "Open the orders",
      "We are late",
      "zeig mir bitte jetzt doch mal alle meine offenen Aufträge die es gibt",
      "",
    ]) {
      assert.equal(orderRequestOf(other, null), null, other);
    }
  });

  it("takes that it ran only where a file waits for the answer", () => {
    assert.deepEqual(orderRequestOf("Das ist gelaufen.", asked), {
      tool: "mark_run",
      input: { order: "one", run: "r1" },
      picture: null,
    });
    assert.equal(orderRequestOf("Das ist gelaufen", null), null);
    for (const question of ["Ist gelaufen?", "It ran?"]) {
      assert.equal(orderRequestOf(question, asked), null, question);
    }
    const { asked: _asked, ...none } = asked;
    assert.equal(orderRequestOf("that ran", none), null);
  });

  it("is answered in the user's words", async () => {
    const { call } = made();
    const answer = async (
      filter: string,
      locale: "en" | "de" = "en",
      limit = 50,
    ) =>
      localAnswer(
        locale,
        { tool: "list_orders", input: { filter }, picture: null },
        await call("list_orders", { filter, limit }),
      );
    assert.equal(await answer("open"), "No order is open.");
    assert.equal(await answer("late", "de"), "Kein Auftrag ist überfällig.");
    assert.equal(await answer("unpaid"), "Every order is paid.");
    await call("add_order", {
      title: "Sign",
      customer: "Muster",
      due: day(-2),
      price: 45.5,
    });
    await call("add_order", { title: "Box", project: false });
    await call("add_order", { title: "Cup", due: day(40), project: false });
    const open = await answer("open");
    assert.match(
      open,
      /^3 open orders:\n\n- \*\*No\. 1\*\* Sign, Muster · 2 days late · Enquiry\n/,
    );
    assert.match(open, /- \*\*No\. 3\*\* Cup · due .+ · Enquiry\n/);
    assert.match(open, /- \*\*No\. 2\*\* Box · Enquiry$/);
    assert.match(await answer("open", "de", 1), /\n- und 2 weitere$/);
    assert.match(
      await answer("unpaid", "de"),
      /Sign, Muster · fällig .+ · Anfrage · 45,5 EUR/,
    );
    const ran = { tool: "mark_run", input: {}, picture: null } as const;
    assert.equal(localAnswer("en", ran, { file: "Sign" }), "Noted: Sign ran.");
    // The file of the project and an agent get no customer, only how many there are.
    const list = (filter: string) =>
      ({ tool: "list_orders", input: { filter }, picture: null }) as const;
    assert.equal(
      ordersKept("en", list("open"), { count: 3 }),
      "3 open orders. Only the window showed which.",
    );
    assert.equal(
      ordersKept("de", list("late"), { count: 1 }),
      "1 Auftrag ist überfällig. Welche, stand nur im Fenster.",
    );
    assert.equal(ordersKept("en", list("open"), { count: 0 }), undefined);
    assert.equal(ordersKept("en", ran, { file: "Sign" }), undefined);
  });
});
