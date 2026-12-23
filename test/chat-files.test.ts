import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import { keptDownload } from "../src/main/chat-download.ts";
import {
  chatFolders,
  EXPORT_FOLDER,
  GUIDE_FOLDER,
  PICTURES_FOLDER,
  relocatedChat,
  TOOL_FOLDER,
  VIEW_FOLDER,
} from "../src/main/chat-files.ts";
import { keptView } from "../src/main/solidcraft/views.ts";
import type { ChatLog } from "../src/shared/chat-log.ts";
import { tempFolder } from "./temp.ts";

/** A temporary folder as the system has one, and the app's data beside it. */
function places() {
  const base = tempFolder("promptline-chat-files-test-");
  const temp = path.join(base, "temp");
  const root = path.join(base, "data", "chat-files");
  mkdirSync(temp, { recursive: true });
  return { temp, root, folders: chatFolders(root, temp) };
}

describe("the files that the chat makes for itself", () => {
  it("keeps new pictures of the tools in the app's data, which the chat reads after a start too", () => {
    const { root, folders } = places();
    const attached = attachedFiles(undefined, folders.toolPictures, folders);
    const kept = attached.keep(new Uint8Array([7]), "image/png");
    assert.equal(path.relative(root, kept).split(path.sep)[0], "tool-pictures");
    assert.match(
      path.basename(path.dirname(kept)),
      /^promptline-tool-pictures-/,
    );
    // A new start knows none of its files, yet reads the pictures of its tools.
    const again = attachedFiles(undefined, folders.toolPictures, folders);
    assert.deepEqual([...again.read(kept)], [7]);
    assert.equal(folders.isKept(kept), true);
    // Nothing else of the app's data, nor a file beside the folders of the tools.
    for (const other of [
      path.join(root, "settings.json"),
      path.join(root, "tool-pictures", "loose.png"),
      path.join(root, "tool-pictures", "elsewhere-1", "picture-1.png"),
      path.join(root, "views", `${TOOL_FOLDER}1`, "picture-1.png"),
      path.join(root, "tool-pictures", `${TOOL_FOLDER}1`, "deeper", "a.png"),
      path.join(
        path.dirname(root),
        "tool-pictures",
        `${TOOL_FOLDER}1`,
        "a.png",
      ),
    ]) {
      assert.equal(folders.isKept(other), false, other);
    }
    assert.throws(
      () => again.read(path.join(root, "settings.json")),
      /Only a file sent with a message of the chat/,
    );
  });

  it("keeps the files sent with each message in a folder of its own, over a start, under names that a file can have", () => {
    const { root, temp, folders } = places();
    const sketch = (byte: number) => ({
      name: "Sketch.png",
      data: new Uint8Array([byte]),
    });
    const first = folders.sent([sketch(1), sketch(2), sketch(3)]);
    assert.deepEqual(
      first.map((file) => path.basename(file)),
      ["Sketch.png", "Sketch (2).png", "Sketch (3).png"],
    );
    // The next start sends one of the same name, which gets no path of before.
    const again = chatFolders(root, temp);
    const [second] = again.sent([sketch(4)]);
    assert.ok(second && !first.includes(second));
    const attached = attachedFiles(undefined, again.toolPictures, again);
    assert.deepEqual([...attached.read(first[0] as string)], [1]);
    assert.deepEqual([...attached.read(second)], [4]);
  });

  it("copies a guide and the pictures of a temporary folder of before into the app's data, and its old path reads the copy", () => {
    const { temp, root, folders } = places();
    const guideFolder = path.join(temp, `${GUIDE_FOLDER}abc`);
    mkdirSync(path.join(guideFolder, "pictures"), { recursive: true });
    const guide = path.join(guideFolder, "Box.pdf");
    writeFileSync(guide, "%PDF-1.4");
    writeFileSync(path.join(guideFolder, "pictures", "a.png"), "png");
    const made = new Date("2026-12-01T10:00:00Z");
    utimesSync(guide, made, made);
    const moved = folders.relocated(guide);
    assert.equal(
      moved,
      path.join(root, "guides", `${GUIDE_FOLDER}abc`, "Box.pdf"),
    );
    assert.equal(readFileSync(moved, "utf8"), "%PDF-1.4");
    assert.ok(existsSync(path.join(path.dirname(moved), "pictures", "a.png")));
    // It keeps the time when it was made, which tells the newest guide.
    assert.equal(statSync(moved).mtimeMs, made.getTime());
    // Once the temporary folder is emptied, the old path still finds the copy.
    rmSync(guideFolder, { recursive: true });
    assert.equal(folders.relocated(guide), moved);
    // A picture of the tools of before, read by its old path.
    const toolFolder = path.join(temp, `${TOOL_FOLDER}xyz`);
    mkdirSync(toolFolder);
    const picture = path.join(toolFolder, "picture-1.png");
    writeFileSync(picture, new Uint8Array([1, 2]));
    const attached = attachedFiles(undefined, folders.toolPictures, folders);
    assert.deepEqual([...attached.read(picture)], [1, 2]);
    rmSync(toolFolder, { recursive: true });
    assert.deepEqual([...attached.read(picture)], [1, 2]);
  });

  it("keeps the exports, the views of the 3D model and the new pictures in the app's data, each in a folder of its own", () => {
    const { root, folders } = places();
    const exported = keptDownload(
      new Uint8Array([1, 2, 3]),
      "Box.svg",
      folders.exports(),
    );
    assert.equal(exported.size, 3);
    const view = keptView(
      {
        kind: "animation",
        bytes: new Uint8Array([0x47]),
        still: new Uint8Array([0xff]),
        frames: 2,
      },
      folders.views(),
    );
    const pictures = folders.pictures();
    const drawn = path.join(pictures, "picture.png");
    writeFileSync(drawn, new Uint8Array([9]));
    for (const [file, kind, prefix] of [
      [exported.file, "exports", EXPORT_FOLDER],
      [view.file, "views", VIEW_FOLDER],
      [view.still, "views", VIEW_FOLDER],
      [drawn, "pictures", PICTURES_FOLDER],
    ] as const) {
      const [first, folder] = path.relative(root, file).split(path.sep);
      assert.equal(first, kind);
      assert.ok(folder?.startsWith(prefix), file);
      // A start of the app reads each, though the chat names some nowhere.
      assert.equal(folders.isKept(file), true);
    }
    const again = attachedFiles(undefined, folders.toolPictures, folders);
    assert.deepEqual([...again.read(view.still)], [0xff]);
    assert.deepEqual([...again.read(exported.file)], [1, 2, 3]);
    // The folders are made once, and each request of pictures gets one of its own.
    assert.equal(folders.exports(), path.dirname(path.dirname(exported.file)));
    assert.notEqual(folders.pictures(), pictures);
  });

  it("copies an export, a view and new pictures of a temporary folder of before, read by their old paths", () => {
    const { temp, root, folders } = places();
    const attached = attachedFiles(undefined, folders.toolPictures, folders);
    for (const [prefix, kind, name] of [
      [EXPORT_FOLDER, "exports", "Box.svg"],
      [VIEW_FOLDER, "views", "still.jpg"],
      [PICTURES_FOLDER, "pictures", "picture-2-clear.png"],
    ] as const) {
      const folder = path.join(temp, `${prefix}old`);
      mkdirSync(folder);
      const file = path.join(folder, name);
      writeFileSync(file, kind);
      assert.equal(
        folders.relocated(file),
        path.join(root, kind, `${prefix}old`, name),
      );
      rmSync(folder, { recursive: true });
      assert.equal(Buffer.from(attached.read(file)).toString(), kind);
    }
  });

  it("reads a file where it lies while its folder can't be copied, and copies it whole once it can", () => {
    const { temp, root } = places();
    const folder = path.join(temp, `${GUIDE_FOLDER}full`);
    mkdirSync(folder, { recursive: true });
    const guide = path.join(folder, "Box.pdf");
    writeFileSync(guide, "%PDF-1.4");
    const full = chatFolders(root, temp, {
      exists: existsSync,
      copy: () => {
        throw new Error("ENOSPC: no space left on device");
      },
    });
    assert.equal(full.relocated(guide), guide);
    // What a copy that was cut off left beside its place is no copy, and goes.
    const copy = path.join(root, "guides", `${GUIDE_FOLDER}full`);
    mkdirSync(`${copy}.part`, { recursive: true });
    writeFileSync(path.join(`${copy}.part`, "half.png"), "ha");
    assert.equal(
      chatFolders(root, temp).relocated(guide),
      path.join(copy, "Box.pdf"),
    );
    assert.deepEqual(readdirSync(copy), ["Box.pdf"]);
    assert.equal(existsSync(`${copy}.part`), false);
  });

  it("leaves every other file where it is", () => {
    const { temp, folders } = places();
    const other = path.join(temp, "promptline-solidcraft", "part-1.svg");
    assert.equal(folders.relocated(other), other);
    // A folder of a guide itself, without a file in it, isn't one of its files.
    const bare = path.join(temp, `${GUIDE_FOLDER}abc`);
    assert.equal(folders.relocated(bare), bare);
    // Gone before it was copied: the path stays as it was, which reads nothing.
    const gone = path.join(temp, `${GUIDE_FOLDER}gone`, "Box.pdf");
    assert.equal(folders.relocated(gone), gone);
    const outside = path.join(path.dirname(temp), "elsewhere.png");
    assert.equal(folders.relocated(outside), outside);
  });

  it("gives the chat its downloads where they lie now, and leaves the rest of it as it was", () => {
    const log: ChatLog = {
      session: "s",
      entries: [
        { type: "text", text: "Here" },
        {
          type: "download",
          file: "/tmp/promptline-guide-1/Box.pdf",
          name: "Box.pdf",
          size: 8,
          guide: true,
        },
        { type: "download", file: "/kept/Box.svg", name: "Box.svg", size: 3 },
      ],
    };
    const moved = relocatedChat(log, (file) =>
      file.startsWith("/tmp/") ? `/data${file.slice(4)}` : file,
    );
    assert.deepEqual(moved.entries[1], {
      ...log.entries[1],
      file: "/data/promptline-guide-1/Box.pdf",
    });
    assert.equal(moved.entries[0], log.entries[0]);
    assert.equal(moved.entries[2], log.entries[2]);
    assert.equal(moved.session, "s");
  });
});
