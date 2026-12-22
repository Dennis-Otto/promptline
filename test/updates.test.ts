import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  appUpdates,
  releaseNotes,
  type Updater,
  type UpdateState,
} from "../src/main/updates.ts";
import {
  downloadShown,
  megabytes,
  updateBadge,
  updateSheetHtml,
} from "../src/renderer/update-view.ts";

/** A fake of electron-updater's autoUpdater, which records what it is asked. */
function fakeUpdater(check: () => Promise<unknown> = async () => null) {
  const listeners = new Map<string, (...args: never[]) => void>();
  const calls: string[] = [];
  let download: () => Promise<unknown> = async () => [];
  const updater: Updater = {
    autoDownload: true,
    autoInstallOnAppQuit: false,
    on: (event, listener) => listeners.set(event, listener),
    checkForUpdates: () => {
      calls.push("check");
      return check();
    },
    downloadUpdate: () => {
      calls.push("download");
      return download();
    },
    quitAndInstall: () => calls.push("install"),
  };
  const emit = (event: string, ...args: unknown[]) =>
    listeners.get(event)?.(...(args as never[]));
  return {
    updater,
    calls,
    emit,
    failDownload: (error: unknown) => {
      download = async () => {
        throw error;
      };
    },
  };
}

describe("the notes of a release", () => {
  it("become Markdown that the window shows escaped", () => {
    assert.equal(
      releaseNotes(
        '<h3 id="x">Features</h3>\n<ul>\n<li><strong>Box</strong> &amp; <code>lid</code>&nbsp;now</li>\n<li>Tabs &#8211; &#39;new&#39; &quot;and&quot; &unknown;</li>\n</ul><p>Thanks<br>all</p>',
      ),
      "**Features**\n\n- **Box** & `lid` now\n\n- Tabs – 'new' \"and\" &unknown;\n\nThanks\nall",
    );
    assert.equal(
      releaseNotes([
        { version: "0.2.0", note: "<p>Two</p>" },
        { note: "<p>One</p>" },
        null,
      ]),
      "**0.2.0**\n\nTwo\n\nOne",
    );
    assert.equal(releaseNotes(null), "");
    // No part of a tag stays, however it is nested, and a tag that never closes takes the rest.
    assert.equal(
      releaseNotes("<<script>script>alert(1)</script>"),
      "script>alert(1)",
    );
    assert.equal(releaseNotes("a <!-- note --> b<p>c<b"), "a  bc");
    assert.equal(releaseNotes("<b>New</b> &amp; more"), "**New** & more");
    assert.equal(releaseNotes("<li>One</li><li>Two</li></ul>"), "- One\n- Two");
  });
});

describe("the updates of the app", () => {
  it("do nothing in development", async () => {
    const fake = fakeUpdater();
    const sent: UpdateState[] = [];
    const updates = appUpdates(fake.updater, false, (state) =>
      sent.push(state),
    );
    assert.deepEqual(updates.state(), { state: "off" });
    assert.deepEqual(await updates.check(), { state: "off" });
    assert.deepEqual(await updates.download(), { state: "off" });
    updates.install();
    assert.deepEqual(fake.calls, []);
    assert.equal(fake.updater.autoDownload, true);
  });

  it("find one, download it with its progress, and restart into it", async () => {
    const fake = fakeUpdater();
    const sent: UpdateState[] = [];
    const updates = appUpdates(fake.updater, true, (state) => sent.push(state));
    // Nothing downloads unasked; one that is ready installs as the app quits.
    assert.equal(fake.updater.autoDownload, false);
    assert.equal(fake.updater.autoInstallOnAppQuit, true);
    assert.deepEqual(updates.state(), { state: "idle" });
    // Nothing found yet: nothing to download, nothing to install.
    assert.deepEqual(await updates.download(), { state: "idle" });
    updates.install();
    await updates.check();
    fake.emit("checking-for-update");
    assert.deepEqual(updates.state(), { state: "checking" });
    // Busy, it doesn't look again.
    await updates.check();
    assert.deepEqual(fake.calls, ["check"]);
    fake.emit("update-not-available", { version: "0.1.0" });
    assert.deepEqual(updates.state(), { state: "current", version: "0.1.0" });
    fake.emit("update-not-available", undefined);
    assert.deepEqual(updates.state(), { state: "current", version: "" });
    fake.emit("update-available", {
      version: "0.2.0",
      releaseNotes: "<p>New</p>",
    });
    assert.deepEqual(updates.state(), {
      state: "available",
      version: "0.2.0",
      notes: "New",
    });
    await updates.download();
    assert.deepEqual(fake.calls, ["check", "download"]);
    fake.emit("download-progress", {
      percent: 130,
      transferred: 9,
      total: 10,
    });
    assert.deepEqual(updates.state(), {
      state: "downloading",
      version: "0.2.0",
      notes: "New",
      percent: 100,
      transferred: 9,
      total: 10,
    });
    fake.emit("download-progress", undefined);
    assert.equal((updates.state() as { percent: number }).percent, 0);
    // Downloading, it neither looks nor downloads again.
    await updates.check();
    await updates.download();
    assert.deepEqual(fake.calls, ["check", "download"]);
    fake.emit("update-downloaded");
    assert.deepEqual(updates.state(), {
      state: "ready",
      version: "0.2.0",
      notes: "New",
    });
    await updates.check();
    updates.install();
    assert.deepEqual(fake.calls, ["check", "download", "install"]);
    assert.ok(sent.length >= 6);
  });

  it("say why it failed, and offer the download again", async () => {
    const fake = fakeUpdater(async () => {
      throw new Error("offline");
    });
    const updates = appUpdates(fake.updater, true, () => {});
    assert.deepEqual(await updates.check(), {
      state: "error",
      message: "offline",
    });
    fake.emit("update-available", { version: "0.2.0" });
    fake.failDownload("disk full");
    assert.deepEqual(await updates.download(), {
      state: "error",
      message: "disk full",
      version: "0.2.0",
      notes: "",
    });
    // With the release known, the download is offered again.
    fake.failDownload(new Error("signature"));
    await updates.download();
    fake.emit("error", new Error("Code signature is not valid"));
    assert.deepEqual(updates.state(), {
      state: "error",
      message: "Code signature is not valid",
      version: "0.2.0",
      notes: "",
    });
    fake.emit("error", "plain");
    assert.equal((updates.state() as { message: string }).message, "plain");
    // Events before any release is known.
    const early = fakeUpdater();
    const fresh = appUpdates(early.updater, true, () => {});
    early.emit("update-available", undefined);
    assert.deepEqual(fresh.state(), {
      state: "available",
      version: "",
      notes: "",
    });
    const other = fakeUpdater();
    const quiet = appUpdates(other.updater, true, () => {});
    other.emit("download-progress", { percent: 5 });
    other.emit("update-downloaded");
    assert.deepEqual(quiet.state(), { state: "ready", version: "", notes: "" });
    other.emit("error", new Error("x"));
    assert.deepEqual(quiet.state(), { state: "error", message: "x" });
  });
});

describe("the updates in the window", () => {
  const notes = "**Features**\n\n- <New>";

  it("show a button while there is one to get or to restart into", () => {
    assert.equal(updateBadge({ state: "off" }), null);
    assert.equal(updateBadge({ state: "current", version: "1" }), null);
    assert.equal(
      updateBadge({ state: "available", version: "2", notes }, "de"),
      "Update",
    );
    assert.equal(
      updateBadge({
        state: "downloading",
        version: "2",
        notes,
        percent: 41.6,
        transferred: 1,
        total: 2,
      }),
      "42 %",
    );
    assert.equal(
      updateBadge({ state: "ready", version: "2", notes }, "de"),
      "Jetzt neu starten",
    );
    assert.equal(updateBadge({ state: "error", message: "x" }), null);
    assert.equal(
      updateBadge({ state: "error", message: "x", version: "2" }),
      "Update",
    );
    assert.equal(megabytes(101_600_000, "de"), "101,6 MB");
  });

  it("say what is new, the progress, and the restart", () => {
    assert.match(
      updateSheetHtml({ state: "off" }, "de"),
      /Nur ein installiertes Promptline/,
    );
    assert.match(
      updateSheetHtml({ state: "checking" }),
      /Looking for updates…<\/p><progress/,
    );
    assert.match(updateSheetHtml({ state: "idle" }), /Looking for updates/);
    assert.match(
      updateSheetHtml({ state: "current", version: "0.1.0" }),
      /0\.1\.0 is the newest version/,
    );
    const available = updateSheetHtml(
      { state: "available", version: "0.2.0", notes },
      "de",
    );
    assert.match(available, /Promptline 0\.2\.0 kann geladen werden/);
    assert.match(
      available,
      /<div class="update-notes">.*<strong>Features<\/strong>.*&lt;New&gt;/s,
    );
    assert.match(
      available,
      /data-update="download" class="primary">Laden und installieren/,
    );
    const downloading = updateSheetHtml(
      {
        state: "downloading",
        version: "0.2.0",
        notes: "",
        percent: 37.42,
        transferred: 1,
        total: 101_600_000,
      },
      "de",
    );
    assert.match(downloading, /37 % von 101,6 MB/);
    // The progress alone, which goes into the sheet that shows already.
    const further = {
      state: "downloading",
      version: "0.2.0",
      notes: "",
      percent: 58.08,
      transferred: 2,
      total: 101_600_000,
    } as const;
    const shown = downloadShown(further, "de");
    assert.match(shown.line, /58 % von 101,6 MB/);
    assert.equal(shown.percent, "58.1");
    const whole = updateSheetHtml(further, "de");
    assert.ok(whole.includes(`>${shown.line}</p>`));
    assert.ok(whole.includes(`value="${shown.percent}"`));
    assert.match(downloadShown(further).line, /58 % of 101\.6 MB/);
    assert.match(downloading, /<progress max="100" value="37\.4"/);
    assert.ok(!downloading.includes("update-notes"));
    assert.match(
      updateSheetHtml({ state: "ready", version: "0.2.0", notes }, "de"),
      /data-update="install" class="primary">Jetzt neu starten/,
    );
    const failed = updateSheetHtml(
      { state: "error", message: "offline", version: "0.2.0", notes },
      "de",
    );
    assert.match(failed, /Das Update hat nicht geklappt: offline/);
    assert.match(
      failed,
      /data-update="download">Laden und installieren[\s\S]*data-update="page" class="primary">Downloadseite öffnen/,
    );
    assert.ok(
      !updateSheetHtml({ state: "error", message: "x" }).includes(
        'data-update="download"',
      ),
    );
  });
});
