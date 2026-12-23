import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  oneWork,
  SOLIDCRAFT_PORT,
  Solidcraft,
  type SolidcraftDeps,
  SolidcraftError,
  type SolidcraftReply,
  type SolidcraftSession,
  START_TIME,
  solidcraftPrograms,
} from "../src/main/solidcraft/link.ts";

/** A reply of SolidCraft with its words alone. */
const said = (text: string): SolidcraftReply => ({
  text,
  data: null,
  pictures: [],
});

/** A talk with SolidCraft that answers each tool by a function and notes whether it closed. */
function fakeSession(
  answer: (
    tool: string,
    args: Readonly<Record<string, unknown>>,
  ) => Promise<SolidcraftReply>,
  close: () => Promise<void> = async () => {},
) {
  const calls: [string, Readonly<Record<string, unknown>>][] = [];
  let closed = 0;
  const session: SolidcraftSession = {
    call: (tool, args) => {
      calls.push([tool, args]);
      return answer(tool, args);
    },
    close: () => {
      closed += 1;
      return close();
    },
  };
  return { session, calls, closed: () => closed };
}

/**
 * The computer as the link sees it: SolidCraft installed or not, its window listening
 * from a moment on, and the talks that it opens, each noted.
 */
function fakeDeps(
  options: {
    installed?: boolean;
    /** From which look at the port on it listens; never where null. */
    listensFrom?: number | null;
    sessions?: SolidcraftSession[];
  } = {},
) {
  const { installed = true, listensFrom = 0, sessions = [] } = options;
  let looks = 0;
  const launched: [string, readonly string[]][] = [];
  const opened: [string, readonly string[]][] = [];
  const waited: number[] = [];
  const ports: number[] = [];
  const deps: SolidcraftDeps = {
    programs: () =>
      installed ? { app: "/opt/SolidCraft/solidcraft", cli: "/opt/cli" } : null,
    listening: async (port) => {
      ports.push(port);
      looks += 1;
      return listensFrom !== null && looks > listensFrom;
    },
    launch: (program, args) => launched.push([program, args]),
    open: async (cli, args) => {
      opened.push([cli, args]);
      const next = sessions.shift();
      if (!next) {
        throw new Error("no more sessions");
      }
      return next;
    },
    wait: async (ms) => {
      waited.push(ms);
    },
  };
  return { deps, launched, opened, waited, ports };
}

describe("where SolidCraft's programs are", () => {
  const all = () => true;

  it("finds them in the programs of Windows, for all users first, then for one", () => {
    const env = {
      ProgramFiles: "C:\\Program Files",
      LOCALAPPDATA: "C:\\Users\\a\\AppData\\Local",
    };
    assert.deepEqual(solidcraftPrograms("win32", env, all), {
      app: "C:\\Program Files\\SolidCraft\\solidcraft.exe",
      cli: "C:\\Program Files\\SolidCraft\\solidcraft-cli.exe",
    });
    // Only where both programs are, here those of the one user.
    const forOne = (file: string) => file.startsWith("C:\\Users");
    assert.deepEqual(solidcraftPrograms("win32", env, forOne), {
      app: "C:\\Users\\a\\AppData\\Local\\Programs\\SolidCraft\\solidcraft.exe",
      cli: "C:\\Users\\a\\AppData\\Local\\Programs\\SolidCraft\\solidcraft-cli.exe",
    });
    assert.equal(solidcraftPrograms("win32", {}, all), null);
  });

  it("finds them in the applications of macOS, of all users or of one", () => {
    assert.deepEqual(solidcraftPrograms("darwin", {}, all), {
      app: "/Applications/SolidCraft.app/Contents/MacOS/solidcraft",
      cli: "/Applications/SolidCraft.app/Contents/MacOS/solidcraft-cli",
    });
    const mine = (file: string) => file.startsWith("/Users/a/");
    assert.deepEqual(solidcraftPrograms("darwin", { HOME: "/Users/a" }, mine), {
      app: "/Users/a/Applications/SolidCraft.app/Contents/MacOS/solidcraft",
      cli: "/Users/a/Applications/SolidCraft.app/Contents/MacOS/solidcraft-cli",
    });
    assert.equal(solidcraftPrograms("darwin", {}, mine), null);
  });

  it("finds them on Linux in /opt or on the path, the app and its command line together", () => {
    assert.deepEqual(solidcraftPrograms("linux", {}, all), {
      app: "/opt/SolidCraft/solidcraft",
      cli: "/opt/SolidCraft/solidcraft-cli",
    });
    const onPath = (file: string) => file.startsWith("/usr/local/bin/");
    assert.deepEqual(
      solidcraftPrograms("linux", { PATH: "/usr/bin::/usr/local/bin" }, onPath),
      {
        app: "/usr/local/bin/solidcraft",
        cli: "/usr/local/bin/solidcraft-cli",
      },
    );
    // The window without its command line is no SolidCraft that agents can drive.
    const appAlone = (file: string) => !file.endsWith("-cli");
    assert.equal(solidcraftPrograms("linux", { PATH: "/bin" }, appAlone), null);
  });
});

describe("the link to SolidCraft", () => {
  it("says whether SolidCraft is installed and whether its window listens", async () => {
    const missing = fakeDeps({ installed: false });
    assert.deepEqual(await new Solidcraft(missing.deps).status(), {
      installed: false,
      running: false,
    });
    // Without SolidCraft, nothing looks at the port.
    assert.deepEqual(missing.ports, []);
    const there = fakeDeps();
    assert.deepEqual(await new Solidcraft(there.deps, 4242).status(), {
      installed: true,
      running: true,
    });
    assert.deepEqual(there.ports, [4242]);
    const closed = fakeDeps({ listensFrom: null });
    assert.deepEqual(await new Solidcraft(closed.deps).status(), {
      installed: true,
      running: false,
    });
  });

  it("talks to the window that runs, through the command line, once", async () => {
    const { session } = fakeSession(async () => said("ok"));
    const fake = fakeDeps({ sessions: [session] });
    const link = new Solidcraft(fake.deps);
    assert.equal(await link.session(), session);
    assert.equal(await link.session(), session);
    assert.deepEqual(fake.launched, []);
    assert.deepEqual(fake.opened, [
      [
        "/opt/cli",
        [
          "mcp",
          "--connect",
          `127.0.0.1:${SOLIDCRAFT_PORT}`,
          "--structured",
          "--all-tools",
          "--allow-any-path",
        ],
      ],
    ]);
  });

  it("starts the window with its port where it doesn't run, and waits until it listens", async () => {
    const { session } = fakeSession(async () => said("ok"));
    const fake = fakeDeps({ listensFrom: 3, sessions: [session] });
    const link = new Solidcraft(fake.deps, 5000);
    assert.equal(await link.session(), session);
    assert.deepEqual(fake.launched, [
      ["/opt/SolidCraft/solidcraft", ["--control", "5000"]],
    ]);
    assert.deepEqual(fake.waited, [500, 500]);
    assert.equal(fake.opened[0]?.[1][2], "127.0.0.1:5000");
  });

  it("gives up on a window that doesn't open in time, and tries again on the next call", async () => {
    const fake = fakeDeps({ listensFrom: null });
    const link = new Solidcraft(fake.deps);
    await assert.rejects(
      link.session(),
      (error: unknown) =>
        error instanceof SolidcraftError &&
        error.problem === "start" &&
        error.name === "SolidcraftError" &&
        /didn't open its window within 60 seconds/.test(error.message),
    );
    assert.equal(fake.waited.length, START_TIME / 500);
    // The failed start isn't kept: the next call starts the window again.
    await assert.rejects(link.session(), /didn't open its window/);
    assert.equal(fake.launched.length, 2);
  });

  it("says that SolidCraft isn't installed", async () => {
    const link = new Solidcraft(fakeDeps({ installed: false }).deps);
    await assert.rejects(
      link.call("measure"),
      (error: unknown) =>
        error instanceof SolidcraftError &&
        error.problem === "missing" &&
        /isn't installed/.test(error.message),
    );
  });

  it("calls a tool, and a command by its id with its parameters", async () => {
    const { session, calls } = fakeSession(async (tool) => said(tool));
    const link = new Solidcraft(fakeDeps({ sessions: [session] }).deps);
    assert.equal((await link.call("inspect_design")).text, "inspect_design");
    await link.call("measure", { body: "Lid" });
    await link.command("file.save", { path: "/a/Box.sc" });
    await link.command("inspect.measure");
    assert.deepEqual(calls, [
      ["inspect_design", {}],
      ["measure", { body: "Lid" }],
      ["call_command", { id: "file.save", params: { path: "/a/Box.sc" } }],
      ["call_command", { id: "inspect.measure", params: {} }],
    ]);
  });

  it("passes on SolidCraft's refusal as it is, without a new talk", async () => {
    const refusal = new SolidcraftError("failed", "No body is named Lid.");
    const { session, closed } = fakeSession(async () => {
      throw refusal;
    });
    const fake = fakeDeps({ sessions: [session] });
    const link = new Solidcraft(fake.deps);
    await assert.rejects(link.call("measure"), (error) => error === refusal);
    assert.equal(fake.opened.length, 1);
    assert.equal(closed(), 0);
  });

  it("starts a talk that broke once more, and the window with it where the user closed it", async () => {
    const broken = fakeSession(
      async () => {
        throw new Error("pipe closed");
      },
      async () => {
        throw new Error("already closed");
      },
    );
    const fresh = fakeSession(async () => said("built"));
    const fake = fakeDeps({ sessions: [broken.session, fresh.session] });
    const link = new Solidcraft(fake.deps);
    assert.equal((await link.call("batch", { commands: [] })).text, "built");
    // The broken talk was closed, its error of closing swallowed.
    assert.equal(broken.closed(), 1);
    assert.equal(fake.opened.length, 2);
    assert.deepEqual(fresh.calls, [["batch", { commands: [] }]]);
    // A command as well as a tool.
    const again = fakeDeps({ sessions: [broken.session, fresh.session] });
    const other = new Solidcraft(again.deps);
    assert.equal((await other.command("file.new")).text, "built");
    assert.equal(again.opened.length, 2);
  });

  it("fails rather than go on in a new window once a work began, and so does each step after it", async () => {
    let open = true;
    const taken = fakeSession(async (tool) => {
      if (!open) {
        throw new Error("Connection closed");
      }
      return said(tool);
    });
    const next = fakeSession(async () => said("anew"));
    const { deps, opened } = fakeDeps({
      sessions: [taken.session, next.session],
    });
    const link = new Solidcraft(deps);
    const work = oneWork(link);
    assert.equal((await work.command("file.new")).text, "call_command");
    assert.equal((await work.call("batch", {})).text, "batch");
    open = false;
    const closed = { problem: "closed", message: /in the middle of its work/ };
    await assert.rejects(work.call("batch", {}), closed);
    await assert.rejects(work.command("file.save"), closed);
    assert.equal(taken.closed(), 1);
    assert.equal(opened.length, 1);
    // The next work starts SolidCraft again.
    assert.equal((await oneWork(link).call("batch", {})).text, "anew");
    assert.equal(opened.length, 2);
  });

  it("starts SolidCraft again for the first step of a work, whose window the user closed since the last", async () => {
    let open = true;
    const taken = fakeSession(async (tool) => {
      if (!open) {
        throw new Error("Connection closed");
      }
      return said(tool);
    });
    const next = fakeSession(async () => {
      throw new SolidcraftError("failed", "No such tab.");
    });
    const { deps } = fakeDeps({ sessions: [taken.session, next.session] });
    const link = new Solidcraft(deps);
    await oneWork(link).command("document.list");
    open = false;
    const work = oneWork(link);
    // A refusal is an answer: the work goes on after it.
    for (const step of [0, 1]) {
      await assert.rejects(
        work.command("document.activate"),
        { problem: "failed", message: "No such tab." },
        `step ${step}`,
      );
    }
    assert.equal(next.calls.length, 2);
  });

  it("fails with SolidCraft's words where the new talk breaks too", async () => {
    const first = fakeSession(async () => {
      throw new Error("pipe closed");
    });
    const second = fakeSession(async () => {
      throw new Error("pipe closed again");
    });
    const link = new Solidcraft(
      fakeDeps({ sessions: [first.session, second.session] }).deps,
    );
    await assert.rejects(
      link.call("measure"),
      (error: unknown) =>
        error instanceof SolidcraftError &&
        error.problem === "failed" &&
        error.message === "pipe closed again",
    );
    // A throw of something that is no error says what it is.
    const odd = fakeSession(async () => {
      throw "gone";
    });
    const odder = fakeSession(async () => {
      throw "gone again";
    });
    const plain = new Solidcraft(
      fakeDeps({ sessions: [odd.session, odder.session] }).deps,
    );
    await assert.rejects(plain.call("measure"), {
      name: "SolidcraftError",
      message: "gone again",
    });
  });

  it("ends the talk and leaves the window open; a talk that never started needs no end", async () => {
    const nothing = new Solidcraft(fakeDeps().deps);
    await nothing.close();
    const { session, closed } = fakeSession(async () => said("ok"));
    const fake = fakeDeps({ sessions: [session] });
    const link = new Solidcraft(fake.deps);
    await link.session();
    await link.close();
    assert.equal(closed(), 1);
    // After the end, the next call opens a new talk.
    await assert.rejects(link.session(), /no more sessions/);
    assert.equal(fake.opened.length, 2);
    // A talk that fails to start while it ends is simply gone.
    const failing = new Solidcraft(fakeDeps({ installed: false }).deps);
    const starting = failing.session();
    starting.catch(() => undefined);
    await failing.close();
    await assert.rejects(starting, /isn't installed/);
  });
});
