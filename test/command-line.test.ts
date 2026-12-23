import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { notStarted, throughCmd } from "../src/main/agents/command-line.ts";
import { tempFolder } from "./temp.ts";

/** The line of cmd.exe for some words, one after the other, without its options. */
const lineOf = (...words: readonly string[]) => {
  const { args, env } = throughCmd((word) => words.map(word).join(" "));
  return { line: args.at(-1), env };
};

/** Folders as users of Windows have them, whose names hold letters that mean something to cmd.exe. */
const FOLDERS = [
  "C:\\Users\\Jörg Müller",
  "C:\\Users\\R&D (Berlin) [neu]",
  "C:\\Users\\Ann O'Hara",
  "C:\\Users\\a^b, c;d=e!",
];

describe("a start by way of cmd.exe", () => {
  it("puts each word into quotes, which hold what the folders of a user are called", () => {
    const { program, args, env } = throughCmd(
      (word) => `${word("claude")} ${word("-p")}`,
    );
    assert.equal(program, "cmd.exe");
    assert.deepEqual(args, ["/d", "/v:off", "/s", "/c", '""claude" "-p""']);
    assert.deepEqual(env, {});
    for (const folder of FOLDERS) {
      assert.deepEqual(lineOf("claude", folder), {
        line: `""claude" "${folder}""`,
        env: {},
      });
    }
    // The backslash at the end doesn't take the closing quote with it.
    assert.equal(lineOf("C:\\a b\\").line, '""C:\\a b\\\\""');
  });

  it("brings a word with a percent sign by the environment, where nothing reads it again", () => {
    assert.deepEqual(lineOf("C:\\50 %\\claude.cmd", "-p", "C:\\%TEMP%\\x"), {
      line: '""%PROMPTLINE_WORD_0%" "-p" "%PROMPTLINE_WORD_1%""',
      env: {
        PROMPTLINE_WORD_0: "C:\\50 %\\claude.cmd",
        PROMPTLINE_WORD_1: "C:\\%TEMP%\\x",
      },
    });
  });

  it("refuses a word that no quotes hold together", () => {
    for (const word of ['a "b" c', "a\nb", "a\rb", "a\0b", "a\u001bb"]) {
      assert.throws(
        () => lineOf("claude", word),
        /an argument has a quote, a line break or another character that the command line of Windows can't hold/,
      );
    }
  });

  it("gives a .cmd each word as it was, on Windows", (t) => {
    if (process.platform !== "win32") {
      t.diagnostic("only Windows has cmd.exe");
      return;
    }
    const folder = path.join(
      tempFolder("promptline-cmd-"),
      "50 %PATH% a^b!&'ä(x)",
    );
    mkdirSync(folder);
    const script = path.join(folder, "words.mjs");
    writeFileSync(
      script,
      "console.log(JSON.stringify(process.argv.slice(2)));",
    );
    // As npm writes the .cmd of a program.
    const command = path.join(folder, "words.cmd");
    writeFileSync(
      command,
      `@ECHO off\r\nSETLOCAL\r\n"${process.execPath}" "%~dp0\\words.mjs" %*\r\n`,
    );
    const words = [...FOLDERS, folder, "%PATH%", "C:\\a b\\", "-p", "a^^b"];
    const { program, args, env } = throughCmd((word) =>
      [command, ...words].map(word).join(" "),
    );
    const run = spawnSync(program, [...args], {
      env: { ...process.env, ...env },
      windowsVerbatimArguments: true,
      encoding: "utf8",
    });
    assert.equal(run.stderr, "");
    assert.deepEqual(JSON.parse(run.stdout), words);
  });
});

describe("a process that never started", () => {
  it("tells why, says nothing and ends its streams", async () => {
    const child = notStarted(new Error("no such line"));
    child.on("close", () => assert.fail("it closes"));
    const why = await new Promise<Error>((resolve) => {
      child.on("error", resolve);
    });
    assert.equal(why.message, "no such line");
    assert.equal(child.stdin.write("a"), false);
    child.stdin.end();
    child.kill();
    for await (const _ of child.stdout) {
      assert.fail("it says something");
    }
    for await (const _ of child.stderr) {
      assert.fail("it says something");
    }
  });
});
