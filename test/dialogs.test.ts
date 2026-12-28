import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type * as Electron from "electron";
import {
  electronDialogs,
  moveQuestion,
  pageAlerts,
} from "../src/main/dialogs.ts";
import { textOf } from "../src/shared/i18n.ts";

/** A fake of Electron's dialog, which answers as the test says and records the calls. */
function fakeDialog(answers: {
  save?: { canceled: boolean; filePath?: string };
  open?: { canceled: boolean; filePaths: string[] };
  response?: number;
}) {
  const calls: unknown[][] = [];
  const record =
    <R>(answer: R) =>
    async (...args: unknown[]) => {
      calls.push(args);
      return answer;
    };
  const dialog = {
    showSaveDialog: record(answers.save ?? { canceled: true }),
    showOpenDialog: record(answers.open ?? { canceled: true, filePaths: [] }),
    showMessageBox: record({ response: answers.response ?? 0 }),
  } as unknown as Pick<
    typeof Electron.dialog,
    "showSaveDialog" | "showOpenDialog" | "showMessageBox"
  >;
  return { dialog, calls };
}

const window = { id: 1 } as unknown as Electron.BrowserWindow;

describe("the dialogs of the project", () => {
  it("attach to the window, and give the path that the user chose", async () => {
    const { dialog, calls } = fakeDialog({
      save: { canceled: false, filePath: "/a/B.promptline" },
      open: { canceled: false, filePaths: ["/a/C.promptline"] },
    });
    const dialogs = electronDialogs(dialog, () => window);
    assert.equal(await dialogs.save("B.promptline"), "/a/B.promptline");
    assert.equal(await dialogs.open(), "/a/C.promptline");
    assert.equal(calls[0]?.[0], window);
    assert.deepEqual(calls[0]?.[1], {
      defaultPath: "B.promptline",
      filters: [{ name: "Promptline project", extensions: ["promptline"] }],
    });
  });

  it("give nothing when the user cancels, and work without a window", async () => {
    const { dialog, calls } = fakeDialog({
      save: { canceled: false },
      open: { canceled: false, filePaths: [] },
    });
    const dialogs = electronDialogs(dialog, () => null);
    assert.equal(await dialogs.save("x"), null);
    assert.equal(await dialogs.open(), null);
    assert.equal(calls[0]?.length, 1);
    const cancelled = electronDialogs(fakeDialog({}).dialog, () => null);
    assert.equal(await cancelled.save("x"), null);
    assert.equal(await cancelled.open(), null);
  });

  it("ask what to do with changes, and say why a file failed", async () => {
    for (const [response, answer] of [
      [0, "save"],
      [1, "discard"],
      [2, "cancel"],
      [7, "cancel"],
    ] as const) {
      const { dialog, calls } = fakeDialog({ response });
      const dialogs = electronDialogs(dialog, () => window);
      assert.equal(await dialogs.unsaved("Box"), answer);
      const [, options] = calls[0] ?? [];
      assert.match(
        (options as { message: string }).message,
        /save the changes to Box\?/,
      );
    }
    // Restore what a crash left, or not.
    for (const [response, restore] of [
      [0, true],
      [1, false],
    ] as const) {
      const { dialog: asking, calls: asked } = fakeDialog({ response });
      assert.equal(
        await electronDialogs(asking, () => window).recover(),
        restore,
      );
      const options = asked[0]?.[1] as { message: string } | undefined;
      assert.match(String(options?.message), /Restore the changes/);
    }
    const { dialog, calls } = fakeDialog({});
    await electronDialogs(dialog, () => null).failed("No", "Why");
    assert.deepEqual(calls[0], [
      {
        type: "error",
        message: "No",
        detail: "Why",
        buttons: ["OK"],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      },
    ]);
  });

  it("ask where to export an SVG, and tell what a file lacks", async () => {
    const { dialog, calls } = fakeDialog({
      save: { canceled: false, filePath: "/a/B.svg" },
    });
    const told: unknown[] = [];
    const dialogs = electronDialogs(
      dialog,
      () => window,
      undefined,
      async (_w, request) => {
        told.push(request);
        return 0;
      },
    );
    assert.equal(await dialogs.exportTo("B.svg"), "/a/B.svg");
    const opening = electronDialogs(
      fakeDialog({ open: { canceled: false, filePaths: ["/a/C.svg"] } }).dialog,
      () => null,
    );
    assert.equal(await opening.importFrom(), "/a/C.svg");
    assert.equal(
      await electronDialogs(fakeDialog({}).dialog, () => null).importFrom(),
      null,
    );
    assert.equal(
      await electronDialogs(
        fakeDialog({ open: { canceled: false, filePaths: [] } }).dialog,
        () => null,
      ).importFrom(),
      null,
    );
    assert.deepEqual(calls[0]?.[1], {
      defaultPath: "B.svg",
      filters: [
        { name: "SVG for xTool Studio", extensions: ["svg"] },
        { name: "DXF for laser software", extensions: ["dxf"] },
        { name: "PNG picture, 300 dpi", extensions: ["png"] },
      ],
    });
    const cancelled = electronDialogs(fakeDialog({}).dialog, () => null);
    assert.equal(await cancelled.exportTo("B.svg"), null);
    const unnamed = electronDialogs(
      fakeDialog({ save: { canceled: false } }).dialog,
      () => null,
    );
    assert.equal(await unnamed.exportTo("B.svg"), null);
    await dialogs.warned("Lacks", "Why");
    assert.deepEqual(told[0], {
      kind: "warning",
      message: "Lacks",
      detail: "Why",
      buttons: ["OK"],
      defaultId: 0,
      cancelId: 0,
    });
  });

  it("ask before Whisper downloads, with its size and that nothing said leaves the computer", async () => {
    for (const [response, answer] of [
      [0, true],
      [1, false],
    ] as const) {
      const { dialog, calls } = fakeDialog({ response });
      const dialogs = electronDialogs(dialog, () => null, textOf("de"));
      assert.equal(await dialogs.speechModel(565), answer);
      const asked = calls[0]?.[0] as { detail: string; buttons: string[] };
      assert.match(asked.detail, /565 MB von huggingface\.co/);
      assert.match(asked.detail, /verlässt den Computer/);
      assert.deepEqual(asked.buttons, ["Herunterladen", "Abbrechen"]);
    }
  });

  it("ask outside of the page before an agent deletes for good, Cancel first", async () => {
    for (const [response, answer] of [
      [0, true],
      [1, false],
    ] as const) {
      const { dialog, calls } = fakeDialog({ response });
      const dialogs = electronDialogs(
        dialog,
        () => null,
        textOf("de"),
        () => assert.fail("The page answers no such question."),
      );
      assert.equal(await dialogs.mayDelete("1 · Schild"), answer);
      const asked = calls[0]?.[0] as Record<string, unknown>;
      assert.equal(asked.message, "„1 · Schild“ löschen?");
      assert.match(String(asked.detail), /Kein Rückgängig/);
      assert.deepEqual(asked.buttons, ["Löschen", "Abbrechen"]);
      assert.equal(asked.defaultId, 1);
    }
  });

  it("ask before a job without power and speed goes to xTool Studio, Cancel first", async () => {
    for (const [saving, button] of [
      [false, "Open All the Same"],
      [true, "Save All the Same"],
    ] as const) {
      for (const [response, goes] of [
        [0, false],
        [1, true],
      ] as const) {
        const { dialog, calls } = fakeDialog({ response });
        const dialogs = electronDialogs(dialog, () => window);
        assert.equal(await dialogs.withoutValues("Lacks", "Why", saving), goes);
        const asked = calls[0]?.[1] as Record<string, unknown>;
        assert.deepEqual(asked.buttons, ["Cancel", button]);
        assert.equal(asked.defaultId, 0);
        assert.equal(asked.cancelId, 0);
      }
    }
  });

  it("ask what to do with a file that was changed elsewhere, and cancel where nothing was answered", async () => {
    for (const [response, answer] of [
      [0, "save-as"],
      [1, "over"],
      [2, "cancel"],
      [7, "cancel"],
    ] as const) {
      const { dialog, calls } = fakeDialog({ response });
      const dialogs = electronDialogs(dialog, () => window);
      assert.equal(await dialogs.over("Box"), answer);
      const [box] = calls;
      assert.ok(box);
      const asked = box[1] as Record<string, unknown>;
      assert.match(String(asked.message), /^Box was changed elsewhere since/);
      assert.deepEqual(asked.buttons, ["Save As…", "Save Over It", "Cancel"]);
      assert.deepEqual([asked.defaultId, asked.cancelId], [0, 2]);
    }
  });

  it("offer what is left of a damaged project, and the version kept of it before", async () => {
    for (const [earlier, response, answer] of [
      [false, 0, true],
      [false, 1, false],
      [true, 0, "earlier"],
      [true, 1, true],
      [true, 2, false],
    ] as const) {
      const { dialog, calls } = fakeDialog({ response });
      const dialogs = electronDialogs(dialog, () => null);
      assert.equal(await dialogs.rest("No", "Why", earlier), answer);
      const asked = calls[0]?.[0] as Record<string, unknown>;
      assert.deepEqual(asked.buttons, [
        ...(earlier ? ["Open Earlier Version"] : []),
        "Open What Is Left",
        "Cancel",
      ]);
      assert.deepEqual([asked.defaultId, asked.cancelId], [0, earlier ? 2 : 1]);
    }
  });

  it("offer the version kept of a project that doesn't open", async () => {
    for (const [response, opens] of [
      [0, true],
      [1, false],
    ] as const) {
      const { dialog, calls } = fakeDialog({ response });
      const dialogs = electronDialogs(dialog, () => null);
      assert.equal(await dialogs.earlier("No", "Why"), opens);
      assert.deepEqual(calls[0]?.[0], {
        type: "error",
        noLink: true,
        message: "No",
        detail: "Why",
        buttons: ["Open Earlier Version", "Cancel"],
        defaultId: 0,
        cancelId: 1,
      });
    }
  });

  it("ask in the page where it can, and in a message box where it can't", async () => {
    const asked: unknown[] = [];
    const inPage =
      (answer: number | null) => async (_window: unknown, request: unknown) => {
        asked.push(request);
        return answer;
      };
    const { dialog, calls } = fakeDialog({ response: 2 });
    const page = electronDialogs(dialog, () => window, undefined, inPage(1));
    assert.equal(await page.unsaved("Box"), "discard");
    await page.failed("No", "Why");
    assert.equal(calls.length, 0);
    assert.deepEqual(asked[0], {
      kind: "warning",
      message: "Do you want to save the changes to Box?",
      detail: "Your changes are lost if you don't save them.",
      buttons: ["Save", "Don't Save", "Cancel"],
      defaultId: 0,
      cancelId: 2,
    });
    const gone = electronDialogs(dialog, () => window, undefined, inPage(null));
    assert.equal(await gone.unsaved("Box"), "cancel");
    assert.equal(calls.length, 1);
    const alone = electronDialogs(dialog, () => null, undefined, inPage(0));
    assert.equal(await alone.unsaved("Box"), "cancel");
    assert.equal(calls.length, 2);
  });

  it("ask the system before the red dot of the X1 measures where no window of the app's own can, never the page", async () => {
    const asked: unknown[] = [];
    const inPage = async (_window: unknown, request: unknown) => {
      asked.push(request);
      return 0;
    };
    const go = fakeDialog({ response: 0 });
    assert.equal(
      await electronDialogs(
        go.dialog,
        () => window,
        undefined,
        inPage,
      ).measure(),
      true,
    );
    assert.deepEqual(go.calls[0], [
      window,
      {
        type: "warning",
        message: "Measure with the red dot?",
        detail:
          "The X1 moves its laser head to each point and back, and may raise its bed for a moment, then lowers it again. Close the lid, keep your hands out, and leave nothing on the bed that stands higher than the material at the point.",
        buttons: ["Measure", "Cancel"],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      },
    ]);
    const stop = fakeDialog({ response: 1 });
    assert.equal(
      await electronDialogs(
        stop.dialog,
        () => window,
        undefined,
        inPage,
      ).measure(),
      false,
    );
    // A detail photo says how many stops and about how long, in whole minutes.
    const mosaic = fakeDialog({ response: 0 });
    const dialogs = electronDialogs(
      mosaic.dialog,
      () => window,
      textOf("de"),
      inPage,
    );
    assert.equal(
      await dialogs.measure({ kind: "mosaic", stops: 15, seconds: 93 }),
      true,
    );
    await dialogs.measure({ kind: "mosaic", stops: 2, seconds: 15 });
    assert.deepEqual(
      mosaic.calls.map(([, options]) => options),
      [
        {
          type: "warning",
          message: "Detailfoto mit der Nahkamera aufnehmen?",
          detail:
            "Der X1 fährt seinen Laserkopf über 15 Stellen des Betts und nimmt an jeder ein Foto auf, insgesamt etwa 2 Min., danach fährt der Kopf zurück. Schließe den Deckel und halte die Hände fern.",
          buttons: ["Fotos aufnehmen", "Abbrechen"],
          defaultId: 0,
          cancelId: 1,
          noLink: true,
        },
        {
          type: "warning",
          message: "Detailfoto mit der Nahkamera aufnehmen?",
          detail:
            "Der X1 fährt seinen Laserkopf über 2 Stellen des Betts und nimmt an jeder ein Foto auf, insgesamt etwa 1 Min., danach fährt der Kopf zurück. Schließe den Deckel und halte die Hände fern.",
          buttons: ["Fotos aufnehmen", "Abbrechen"],
          defaultId: 0,
          cancelId: 1,
          noLink: true,
        },
      ],
    );
    assert.deepEqual(asked, []);
  });

  it("ask before the red dot of the X1 measures in a window of the app's own, the page never answering", async () => {
    const inPage: unknown[] = [];
    const page = async (_window: unknown, request: unknown) => {
      inPage.push(request);
      return 0;
    };
    const confirmed: unknown[][] = [];
    const inWindow =
      (answer: number | null) => async (owner: unknown, request: unknown) => {
        confirmed.push([owner, request]);
        return answer;
      };
    const system = fakeDialog({ response: 1 });
    // The window of the app's own answers, and the system asks nothing.
    assert.equal(
      await electronDialogs(
        system.dialog,
        () => window,
        undefined,
        page,
        inWindow(0),
      ).measure(),
      true,
    );
    assert.deepEqual(confirmed, [
      [
        window,
        {
          kind: "warning",
          message: "Measure with the red dot?",
          detail:
            "The X1 moves its laser head to each point and back, and may raise its bed for a moment, then lowers it again. Close the lid, keep your hands out, and leave nothing on the bed that stands higher than the material at the point.",
          buttons: ["Measure", "Cancel"],
          defaultId: 0,
          cancelId: 1,
        },
      ],
    ]);
    assert.equal(
      await electronDialogs(
        system.dialog,
        () => window,
        undefined,
        page,
        inWindow(1),
      ).measure({ kind: "mosaic", stops: 4, seconds: 27 }),
      false,
    );
    assert.equal(system.calls.length, 0);
    // A window that can't open leaves the question to the system.
    assert.equal(
      await electronDialogs(
        system.dialog,
        () => window,
        undefined,
        page,
        inWindow(null),
      ).measure(),
      false,
    );
    assert.equal(system.calls.length, 1);
    assert.equal(system.calls[0]?.[0], window);
    // Without a window of the app's, the system asks too, unattached.
    assert.equal(
      await electronDialogs(
        system.dialog,
        () => null,
        undefined,
        page,
        inWindow(0),
      ).measure(),
      false,
    );
    assert.equal(system.calls.length, 2);
    assert.equal(system.calls[1]?.length, 1);
    assert.equal(confirmed.length, 3);
    assert.deepEqual(inPage, []);
  });
});

/** A fake window with its page, and the channel of IPC that the page answers on. */
function fakePage(
  state: { destroyed?: boolean; loading?: boolean; crashed?: boolean } = {},
) {
  type Listener = (...args: unknown[]) => void;
  const sent: unknown[][] = [];
  const windowListeners = new Map<string, Listener>();
  const pageListeners = new Map<string, Listener>();
  const answers = new Set<Listener>();
  const listening = new Set<Listener>();
  const webContents = {
    isLoading: () => state.loading ?? false,
    isCrashed: () => state.crashed ?? false,
    send: (...args: unknown[]) => sent.push(args),
    once: (event: string, listener: Listener) =>
      pageListeners.set(event, listener),
    removeListener: (event: string) => pageListeners.delete(event),
  };
  const page = {
    isDestroyed: () => state.destroyed ?? false,
    get webContents() {
      // As Electron has it, once the window is closed.
      if (state.destroyed) {
        throw new TypeError("Object has been destroyed");
      }
      return webContents;
    },
    once: (event: string, listener: Listener) =>
      windowListeners.set(event, listener),
    removeListener: (event: string) => windowListeners.delete(event),
  } as unknown as Electron.BrowserWindow;
  const ipc = {
    on: (channel: string, listener: Listener) =>
      (channel === "alert-listens" ? listening : answers).add(listener),
    removeListener: (_channel: string, listener: Listener) =>
      answers.delete(listener),
  } as unknown as Pick<Electron.IpcMain, "on" | "removeListener">;
  const answer = (sender: unknown, ...args: unknown[]) => {
    for (const listener of [...answers]) {
      listener({ sender }, ...args);
    }
  };
  /** The page of a sender says that it listens to the alerts now. */
  const listens = (sender: unknown) => {
    for (const listener of listening) {
      listener({ sender });
    }
  };
  return {
    page,
    webContents,
    ipc,
    sent,
    listens,
    answer,
    answers,
    windowListeners,
    pageListeners,
  };
}

const request = {
  kind: "warning",
  message: "Save?",
  detail: "Or lose it.",
  buttons: ["Save", "Don't Save", "Cancel"],
  defaultId: 0,
  cancelId: 2,
} as const;

describe("the alerts in the page", () => {
  it("send the alert to the page, and take the answer of that page to it", async () => {
    const fake = fakePage();
    const alert = pageAlerts(fake.ipc);
    const first = alert(fake.page, request);
    assert.deepEqual(fake.sent, [["alert", { id: 1, ...request }]]);
    // Another page, another alert, or an answer of the wrong shape changes nothing yet.
    fake.answer({}, 1, 1);
    fake.answer(fake.webContents, 2, 1);
    assert.equal(fake.answers.size, 1);
    fake.answer(fake.webContents, 1, 1);
    assert.equal(await first, 1);
    assert.equal(fake.answers.size, 0);
    assert.equal(fake.windowListeners.size, 0);
    assert.equal(fake.pageListeners.size, 0);
    // A button that isn't there counts as Cancel.
    for (const wrong of [7, -1, 0.5, "0"]) {
      const next = alert(fake.page, request);
      const [, sent] = fake.sent.at(-1) as [string, { id: number }];
      fake.answer(fake.webContents, sent.id, wrong);
      assert.equal(await next, 2);
    }
  });

  it("come again to a page that listens only after the first", async () => {
    const fake = fakePage();
    const alert = pageAlerts(fake.ipc);
    const asked = alert(fake.page, request);
    // Another page of the app, such as that of a crystal, changes nothing.
    fake.listens({});
    assert.equal(fake.sent.length, 1);
    fake.listens(fake.webContents);
    assert.deepEqual(fake.sent, [
      ["alert", { id: 1, ...request }],
      ["alert", { id: 1, ...request }],
    ]);
    fake.answer(fake.webContents, 1, 0);
    assert.equal(await asked, 0);
    // Answered, it never comes again, as where the page loads anew after a crash.
    fake.listens(fake.webContents);
    assert.equal(fake.sent.length, 2);
  });

  it("give null where the page can't answer, so that the system asks", async () => {
    for (const state of [{ destroyed: true }, { loading: true }]) {
      const fake = fakePage(state);
      assert.equal(await pageAlerts(fake.ipc)(fake.page, request), null);
      assert.equal(fake.sent.length, 0);
    }
    const fake = fakePage();
    const asked = pageAlerts(fake.ipc)(fake.page, request);
    fake.pageListeners.get("render-process-gone")?.();
    assert.equal(await asked, null);
    assert.equal(fake.answers.size, 0);
    assert.equal(fake.windowListeners.size, 0);
  });

  it("take the window that the user closes over one for Cancel, without an error", async () => {
    const state = { destroyed: false };
    const fake = fakePage(state);
    const asked = pageAlerts(fake.ipc)(fake.page, request);
    state.destroyed = true;
    fake.windowListeners.get("closed")?.();
    assert.equal(await asked, request.cancelId);
    assert.equal(fake.answers.size, 0);
  });
});

describe("the folder of the files of an order", () => {
  it("is asked for, with a new one allowed, and nothing where the user cancels", async () => {
    const { dialog, calls } = fakeDialog({
      open: { canceled: false, filePaths: ["/a/Orders"] },
    });
    assert.equal(
      await electronDialogs(dialog, () => window, textOf("de")).folder(),
      "/a/Orders",
    );
    assert.deepEqual(calls[0]?.[1], {
      title: "Ordner für die xTool-Dateien wählen",
      properties: ["openDirectory", "createDirectory"],
    });
    assert.equal(
      await electronDialogs(fakeDialog({}).dialog, () => null).folder(),
      null,
    );
    assert.equal(
      await electronDialogs(
        fakeDialog({ open: { canceled: false, filePaths: [] } }).dialog,
        () => null,
      ).folder(),
      null,
    );
  });
});

describe("the question before a device scans", () => {
  it("says which board the O1 scans and for how long, and what the C1 does", () => {
    const de = textOf("de");
    assert.deepEqual(moveQuestion({ kind: "o1-scan", board: "o1" }, de), {
      message: "Die Platte im O1 scannen?",
      detail:
        "Der O1 fährt in die Ausgangsposition, misst, wie hoch die große Platte steht, und fährt mit dem Scanner darüber, etwa 2 Min. Gedruckt wird nichts. Halte die Hände von der Platte fern.",
      buttons: ["Scannen", "Abbrechen"],
    });
    assert.match(
      moveQuestion({ kind: "o1-scan", board: "o1-small" }, textOf("en")).detail,
      /how high the small board stands .* about 1 min\. Nothing is printed/,
    );
    assert.deepEqual(moveQuestion({ kind: "c1-scan" }, textOf("en")), {
      message: "Scan the mat in the C1?",
      detail:
        "The C1 pulls the loaded mat through its scanner, about a minute. Nothing is cut. Keep your hands off the mat.",
      buttons: ["Scan", "Cancel"],
    });
  });

  it("says how many marks the X1's head stops over, and for how long", () => {
    assert.deepEqual(
      moveQuestion({ kind: "marks", stops: 3, seconds: 18 }, textOf("de")),
      {
        message: "Marken mit der Nahkamera suchen?",
        detail:
          "Der X1 fährt seinen Laserkopf über die 3 Marken des Drucks und fotografiert jede aus der Nähe, insgesamt etwa 18 s, dann fährt der Kopf zurück. Schließe den Deckel und halte die Hände fern.",
        buttons: ["Fotos aufnehmen", "Abbrechen"],
      },
    );
  });
});
