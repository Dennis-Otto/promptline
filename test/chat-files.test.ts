import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import {
  chatFolders,
  GUIDE_FOLDER,
  relocatedChat,
  TOOL_FOLDER,
} from "../src/main/chat-files.ts";
import type { ChatLog } from "../src/shared/chat-log.ts";

/** A temporary folder as the system has one, and the app's data beside it. */
function places() {
  const base = mkdtempSync(path.join(tmpdir(), "promptline-chat-files-test-"));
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
    assert.equal(folders.isToolPicture(kept), true);
    // Nothing else of the app's data, nor a file beside the folders of the tools.
    assert.equal(
      folders.isToolPicture(path.join(root, "settings.json")),
      false,
    );
    assert.equal(
      folders.isToolPicture(path.join(root, "tool-pictures", "loose.png")),
      false,
    );
    assert.throws(
      () => again.read(path.join(root, "settings.json")),
      /Only a file sent with a message of the chat/,
    );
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

  it("leaves every other file where it is", () => {
    const { temp, folders } = places();
    const other = path.join(temp, "promptline-export-1", "Box.svg");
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
