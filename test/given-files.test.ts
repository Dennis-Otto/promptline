import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { GivenFiles, projectArgs } from "../src/main/given-files.ts";

describe("the projects that a double click gives the app", () => {
  it("reads the projects off a command line, absolute from its folder", () => {
    const folder = path.resolve("/Users/probe/Projekte");
    assert.deepEqual(
      projectArgs(
        [
          path.resolve("/Programme/Promptline/Promptline.exe"),
          ".",
          "--allow-file-access-from-files",
          "-psn_0_12345",
          "Schild.promptline",
          path.resolve("/Daten/Muster.PROMPTLINE"),
          "Studio.xs",
          "Alt.XCS",
          "Bild.svg",
          "--flag=Fake.promptline",
        ],
        folder,
      ),
      [
        path.join(folder, "Schild.promptline"),
        path.resolve("/Daten/Muster.PROMPTLINE"),
        path.join(folder, "Studio.xs"),
        path.join(folder, "Alt.XCS"),
      ],
    );
    assert.deepEqual(projectArgs([], folder), []);
    // Some desktops of Linux give the address of a file in place of its path.
    const spaced = path.resolve("/Daten/Mein Schild.promptline");
    assert.deepEqual(
      projectArgs(
        [
          pathToFileURL(spaced).href,
          pathToFileURL(path.resolve("/Daten/Bild.svg")).href,
          "file:///%ZZ.promptline",
        ],
        folder,
      ),
      [spaced, path.resolve(folder, "file:///%ZZ.promptline")],
    );
  });

  it("keeps the projects until the window can open them, then opens them in turn", async () => {
    const given = new GivenFiles();
    const opened: string[] = [];
    let running = 0;
    const open = async (file: string) => {
      running += 1;
      assert.equal(running, 1, "one project opens at a time");
      await new Promise((resolve) => setTimeout(resolve, 5));
      opened.push(file);
      running -= 1;
      return true;
    };
    given.give(["a.promptline"]);
    given.give(["b.promptline", "c.promptline"]);
    await given.settled();
    assert.deepEqual(opened, []);
    given.ready(open);
    // Given while the first ones open, it waits for them.
    given.give(["d.promptline"]);
    await given.settled();
    assert.deepEqual(opened, [
      "a.promptline",
      "b.promptline",
      "c.promptline",
      "d.promptline",
    ]);
    given.give(["e.promptline"]);
    await given.settled();
    assert.equal(opened.at(-1), "e.promptline");
  });

  it("goes on with the next project where one fails, and says which failed", async (context) => {
    const warned: unknown[][] = [];
    context.mock.method(console, "warn", (...args: unknown[]) =>
      warned.push(args),
    );
    const given = new GivenFiles();
    const opened: string[] = [];
    given.ready(async (file) => {
      if (file === "kaputt.promptline") {
        throw new Error("unreadable");
      }
      opened.push(file);
    });
    given.give(["kaputt.promptline", "gut.promptline"]);
    await given.settled();
    assert.deepEqual(opened, ["gut.promptline"]);
    assert.equal(warned.length, 1);
    assert.match(
      String(warned[0]?.[0]),
      /kaputt\.promptline couldn't be opened/,
    );
  });
});
