/**
 * The turn of an agent: Claude Code and Codex with their setup, the message that runs, what is
 * written meanwhile, how it stops, and the heads of the devices that move for it.
 */

import type * as Electron from "electron";
import {
  type Attachment,
  attachmentsOf,
  referencesOf,
  withAttachments,
  withReferences,
  withShownAttachments,
} from "../../shared/attachments.ts";
import {
  CHAT_AGENTS,
  type LoggedChip,
  logged,
  sessionOf,
  thumbOf,
  withoutResume,
} from "../../shared/chat-log.ts";
import { needsWindow } from "../../shared/document/image.ts";
import { limitAtEnd } from "../../shared/limit-stop.ts";
import {
  slideOf,
  withChoice,
  withChosen,
} from "../../shared/picture-choice.ts";
import { REPLIES_NOTE } from "../../shared/replies.ts";
import { withSketches } from "../../shared/sketch.ts";
import { STRONG_MODEL } from "../agents/auto-model.ts";
import {
  ClaudeChat,
  type ClaudeTurn,
  claudeEnvironment,
  mcpConfig,
} from "../agents/claude.ts";
import { type CodexModel, codexModels } from "../agents/codex-chat.ts";
import { readiness } from "../agents/readiness.ts";
import { CODEX_PAGE, SETUP_STEPS } from "../agents/setup.ts";
import { isPicture, messageBlocks, STEER_PIXELS } from "../agents/steer.ts";
import { fileKey } from "../chat-pictures.ts";
import { languageNote, messageLanguage } from "../language.ts";
import { readableFiles } from "../webp.ts";
import type { HeadMove } from "../x1/laser.ts";
import type { AsksPart } from "./asks.ts";
import type { ChatLogPart } from "./chat-log.ts";
import type { AgentHost, AppHost } from "./host.ts";
import type { PictureWorkPart } from "./picture-work.ts";
import type { PicturesPart } from "./pictures.ts";
import type { ServerPart } from "./server.ts";
import type { SettingsPart } from "./settings.ts";

/**
 * How long the app waits at most, before it closes, for a device that moves its head to
 * finish and bring it home, in ms: a measurement at several points takes some minutes.
 */
const DEVICE_WAIT = 5 * 60_000;

export function startTurn(
  {
    electron,
    paths,
    environment,
    agents,
    laser,
    printer,
    problems,
    live,
    current,
  }: AppHost,
  { text }: SettingsPart,
  { chatToken, convertWebp }: AsksPart,
  {
    pictureHost,
    pictureJobs,
    processes,
    attached,
    shownPictures,
    shrink,
  }: PicturesPart,
  { keepStyle }: PictureWorkPart,
  { served }: ServerPart,
  { sketchesOf, userChanges }: ChatLogPart,
) {
  const { ipcMain, app } = electron;
  // The models of Codex that the chat offers, read from its catalog once it has any.
  let models: Promise<CodexModel[]> | null = null;
  // Whether Claude Code and Codex are there and signed in, for the setup of the first start.
  ipcMain.handle("agent-readiness", async () =>
    agents
      ? readiness(
          (args, program) => agents.spawn(args, program),
          current.settings.claudeCommand,
          await pictureHost.program(),
        )
      : { claude: "missing", codex: "missing" },
  );
  // A step of the setup of an agent, in a terminal where the user sees it; false where
  // none opens. Codex, which isn't there, has a page that says how it is installed.
  ipcMain.handle("agent-setup", async (_event, agent, step) => {
    if (
      !CHAT_AGENTS.includes(agent) ||
      !SETUP_STEPS.includes(step) ||
      !agents?.setUp
    ) {
      return false;
    }
    if (agent === "codex" && step === "install") {
      await electron.shell.openExternal(CODEX_PAGE);
      return true;
    }
    const program =
      agent === "codex"
        ? await pictureHost.program()
        : current.settings.claudeCommand;
    return program !== null && agents.setUp(step, agent, program, text);
  });
  ipcMain.handle("chat-models", async () => {
    const program = await pictureHost.program();
    if (!(program && agents)) {
      return { codex: null };
    }
    models ??= codexModels(agents.spawn(["debug", "models"], program));
    const known = await models;
    // None where Codex isn't signed in yet: asked again the next time.
    if (known.length === 0) {
      models = null;
    }
    return { codex: known };
  });
  current.turn = null;
  // Whether the user let a device move its head, for the window or an agent: it brings
  // the head home and its bed down at the end, which the end of the app would cut off.
  let headMoves = false;
  const mayMove = async (move: HeadMove): Promise<boolean> => {
    const may = await current.dialogs.measure(move);
    // The C1 pulls its mat through by itself. A no to one device leaves another moving.
    headMoves = moving() || (may && move.kind !== "c1-scan");
    return may;
  };
  current.mayMove = mayMove;
  /** Whether the head of a device moves for Promptline now. */
  const moving = () =>
    headMoves &&
    [laser, printer].some((device) => device?.status().busy === true);
  current.claude = agents
    ? new ClaudeChat(
        (args, command) =>
          agents.spawn(args, command, claudeEnvironment(environment)),
        undefined,
        agents.usage === true,
      )
    : null;
  const chatting = current.claude;
  // The app goes once the processes of the agents ended, or a few seconds after.
  app.on("will-quit", (event: { preventDefault(): void }) => {
    // The server of the phone ends with the app; the user's choice stays for the next start.
    void current.phone.close();
    // A sign-in at OpenRouter that waits for the browser ends, and its server with it.
    current.signingIn?.abort();
    // The live video of the X1 ends with the app too.
    live?.live.end();
    // No agent works on once the app is gone: the turn and the pictures that it makes
    // stop, and their processes with them.
    current.turn?.abort();
    for (const { id } of pictureJobs.running()) {
      pictureJobs.cancel(id);
    }
    if (chatting?.running || processes.any || moving()) {
      event.preventDefault();
      void Promise.all([chatting?.end(), processes.end(), headHome()]).then(
        () => app.quit(),
      );
    }
  });
  // The stop button of the chat, in the window or on the phone.
  const stopTurn = () => {
    current.turn?.abort();
  };
  /** Settles once something is over, which it looks for every moment, or after the time given. */
  const over = async (works: () => boolean, most: number) => {
    const since = Date.now();
    while (works() && Date.now() - since < most) {
      await new Promise((resolve) => setTimeout(resolve, 50).unref());
    }
  };
  /** Settles once no agent works in the chat, or after the time given. */
  const atRest = (most = Number.POSITIVE_INFINITY) =>
    over(() => current.turn !== null, most);
  /** Settles once the device whose head moves brought it home; a detail photo ends early. */
  const headHome = async () => {
    if (moving()) {
      laser?.cancelMosaic();
      await over(moving, DEVICE_WAIT);
      headMoves = false;
    }
  };
  ipcMain.handle("chat-stop", stopTurn);
  // What a message of the chat asks of Claude Code: its process, session, model and pace.
  const claudeTurn = (
    url: string,
    read: boolean,
    model: string,
  ): ClaudeTurn => ({
    command: current.settings.claudeCommand,
    configFile: (agents as AgentHost).configFile(mcpConfig(url, chatToken)),
    session: sessionOf(current.chatLog, "claude"),
    read,
    folder: paths.chatFiles,
    web: current.settings.webAccess,
    model,
    effort: current.settings.chatEffort,
  });
  // The user starts to write: Claude Code starts for the message ahead of it, as its
  // start and its tools take seconds that the message would wait for. With files, it
  // reads them; the model is the one the chat chose, the strong one where it chooses.
  ipcMain.on("chat-warm", (_event, files: unknown) => {
    void served.then((running) => {
      if (
        chatting &&
        current.settings.chatAgent === "claude" &&
        !current.turn &&
        !(running instanceof Error)
      ) {
        chatting.warm(
          claudeTurn(
            running.url,
            files === true,
            current.settings.claudeModel === "auto"
              ? STRONG_MODEL
              : current.settings.claudeModel,
          ),
        );
      }
    });
  });
  current.attempt = null;
  ipcMain.handle("chat-retry", () => {
    if (current.attempt) {
      current.attempt.retry = true;
      current.attempt.stop.abort();
    }
  });
  // The task that a limit stopped no longer goes on by itself, as the user cancelled it.
  ipcMain.handle("chat-limit-cancel", () => {
    current.chatLog = withoutResume(
      current.chatLog,
      limitAtEnd(current.chatLog.entries),
    );
  });
  current.steering = null;
  current.waiting = [];
  current.writing = "";
  // A message written while the agent works, for it to read at its next step; false
  // where no message runs, which the page then sends as one of its own.
  // The picture that the user chose of a slideshow, as the chat shows it, with the
  // chip of the message; the agent gets its file, or where the app no longer has it,
  // as after a restart, its preview saved as a file of the chat. Null for a picture
  // that the chat doesn't show, so that no other file reaches the agent.
  const chosenPicture = (raw: unknown) => {
    const wanted = (raw ?? {}) as { path?: unknown; thumb?: unknown };
    const choice =
      typeof wanted.path === "string"
        ? slideOf(current.chatLog, { path: wanted.path })
        : null;
    if (!choice || !agents) {
      return null;
    }
    let file = choice.path;
    try {
      attached.read(file);
    } catch {
      if (choice.thumb) {
        // A JPEG or a PNG, as its data URL says.
        const type = choice.thumb.slice(11, choice.thumb.indexOf(";"));
        [file] = agents.attachments([
          {
            name: `picture-${choice.number}.${type}`,
            data: new Uint8Array(
              Buffer.from(
                choice.thumb.slice(choice.thumb.indexOf(",") + 1),
                "base64",
              ),
            ),
          },
        ]) as [string];
        attached.add(file);
      }
    }
    const thumb = thumbOf(wanted.thumb);
    const chip: LoggedChip = {
      name: text("chat.choiceChip", { number: choice.number }),
      ...(thumb ? { thumb } : {}),
      key: choice.key,
    };
    return { choice, file, chip };
  };
  ipcMain.handle(
    "chat-steer",
    (
      _event,
      id: unknown,
      prompt: unknown,
      pointed: unknown,
      picked: unknown,
      raw: unknown,
    ) => {
      // A WebP among them, or a photo to be turned, as the window writes it first,
      // and the message to the agent where it still works then.
      const sent = attachmentsOf(raw, text);
      return typeof sent !== "string" &&
        sent.some((file) => needsWindow(file.data))
        ? readableFiles(sent, convertWebp).then((files) =>
            steer(id, prompt, pointed, picked, files),
          )
        : steer(id, prompt, pointed, picked, sent);
    },
  );
  /** Gives a message written meanwhile to the agent that works, false where none does. */
  function steer(
    id: unknown,
    prompt: unknown,
    pointed: unknown,
    picked: unknown,
    files: readonly Attachment[] | string,
  ): boolean {
    if (
      !(current.steering && agents) ||
      typeof id !== "string" ||
      typeof prompt !== "string" ||
      typeof files === "string" ||
      (!prompt.trim() && files.length === 0)
    ) {
      return false;
    }
    const references = referencesOf(pointed);
    const chosen = chosenPicture(picked);
    // The files, kept for the agent and the chat as those of a message are, the
    // pictures by their keys, which the phone loads them by.
    const paths = files.length > 0 ? agents.attachments(files) : [];
    const keys = files.map((file) =>
      isPicture(file.name) ? fileKey(file.data) : null,
    );
    paths.forEach((saved, at) => {
      attached.add(saved);
      const key = keys[at];
      if (key) {
        shownPictures.add(key, saved);
      }
    });
    const said = {
      prompt: prompt.trim(),
      chips: [
        ...references.map(({ name, kind }) => ({ name, kind })),
        ...files.map(({ name, thumb }, at) => ({
          name,
          ...(thumb ? { thumb } : {}),
          ...(keys[at] ? { key: keys[at] } : {}),
        })),
        ...(chosen ? [chosen.chip] : []),
      ],
    };
    current.steering.shown.set(id, said);
    current.waiting = [...current.waiting, { id, ...said }];
    // Claude Code sees the pictures, the PDFs and the texts with the message, as
    // the tool Read may not be there; Codex reads them as those of a message, and
    // gets the pictures as it goes on.
    const blocks =
      current.steering.agent === "claude"
        ? messageBlocks(files, (bytes) => shrink(bytes, STEER_PIXELS))
        : [];
    const referred = withReferences(prompt.trim(), references);
    const asked = withSketches(
      current.steering.agent === "claude"
        ? withShownAttachments(referred, paths, blocks.length)
        : withAttachments(referred, paths),
      sketchesOf(files, paths),
    );
    const pictures = paths.filter(isPicture);
    current.steering.steers.add({
      id,
      prompt:
        (chosen ? withChoice(asked, chosen.choice, chosen.file) : asked) +
        userChanges.note() +
        languageNote(messageLanguage(prompt, current.locale)) +
        REPLIES_NOTE,
      ...(blocks.length > 0 ? { blocks } : {}),
      ...(pictures.length > 0 ? { images: pictures } : {}),
    });
    if (chosen) {
      keepStyle(chosen.file);
      current.chatLog = withChosen(current.chatLog, chosen.choice);
    }
    return true;
  }
  /**
   * Ends a turn, unless it ended before: the ids of the messages written meanwhile that
   * its agent didn't read.
   */
  const endTurn = (of: AbortController): string[] => {
    if (current.turn !== of) {
      return [];
    }
    current.turn = null;
    current.attempt = null;
    current.writing = "";
    current.steering = null;
    const unread = current.waiting.map((each) => each.id);
    current.waiting = [];
    return unread;
  };
  /**
   * Runs a message of the chat as the turn, from its first step on, so that Stop ends
   * it and the tab stays. The turn ends with it whatever breaks, such as a file that
   * can't be written, which the chat says: the tabs and the chat stayed locked before.
   */
  const inTurn =
    (
      run: (
        stopping: AbortController,
        tell: (chat: unknown) => void,
        ...asked: unknown[]
      ) => Promise<readonly string[] | undefined>,
    ) =>
    async (
      event: { readonly sender: Pick<Electron.WebContents, "send"> },
      ...asked: unknown[]
    ) => {
      const tell = (chat: unknown) => {
        try {
          event.sender.send("chat-event", chat);
        } catch {
          // Its window closed meanwhile, as on macOS, where the app goes on.
        }
      };
      // One after the other, as where the page loaded again while an agent worked.
      while (current.turn !== null) {
        await atRest();
      }
      const stopping = new AbortController();
      current.turn = stopping;
      try {
        const unread = await run(stopping, tell, ...asked);
        endTurn(stopping);
        return unread;
      } catch (error) {
        problems.record("app", error);
        const unread = endTurn(stopping);
        const chat = {
          type: "error",
          message: text("chat.brokeOff", { why: (error as Error).message }),
        };
        current.chatLog = logged(current.chatLog, chat);
        tell(chat);
        current.phones?.update();
        return unread;
      }
    };
  return {
    mayMove,
    moving,
    stopTurn,
    atRest,
    headHome,
    claudeTurn,
    chosenPicture,
    endTurn,
    inTurn,
  };
}

/** What the other parts of the app take from this one. */
export type TurnPart = ReturnType<typeof startTurn>;
