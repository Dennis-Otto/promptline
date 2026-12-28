/**
 * A message of the chat from its sending to the end of its answer.
 */

import {
  type AgentLimits,
  addTokens,
  type LimitWindow,
  type TokenCount,
  taskCost,
  usedAt,
  WEEK,
} from "../../shared/agent-usage.ts";
import {
  attachmentsOf,
  referencesOf,
  withAttachments,
  withReferences,
} from "../../shared/attachments.ts";
import { blankFrom } from "../../shared/blanks/blank-record.ts";
import {
  type ChatAgent,
  type LoggedChip,
  logged,
  missedTurns,
  sessionOf,
  withSession,
} from "../../shared/chat-log.ts";
import { leanDocument } from "../../shared/document/check.ts";
import {
  drawingState,
  goOnText,
  hasQuota,
  limitAtEnd,
  limitNote,
  lowWindow,
  resumeTime,
  stepNames,
  warnKey,
  warnsOf,
} from "../../shared/limit-stop.ts";
import { writingAfter } from "../../shared/phone.ts";
import { withChoice, withChosen } from "../../shared/picture-choice.ts";
import { REPLIES_NOTE, withReplies } from "../../shared/replies.ts";
import { withSketches } from "../../shared/sketch.ts";
import { stockFrom } from "../../shared/stock/stock-record.ts";
import { percentText, resetText } from "../../shared/usage-text.ts";
import {
  autoModel,
  FAST_MODEL,
  offeredReplies,
  quickReply,
} from "../agents/auto-model.ts";
import type { ChatEvent, ClaudeChat } from "../agents/claude.ts";
import {
  askCodex,
  CODEX_RULES_FILE,
  CODEX_TOKEN_VARIABLE,
} from "../agents/codex-chat.ts";
import { agentReadiness } from "../agents/readiness.ts";
import { sessionLost, setupNeed } from "../agents/setup.ts";
import {
  isPicture,
  type MessageBlock,
  Steering,
  steerPrompt,
} from "../agents/steer.ts";
import { retryMessage, STALL_AFTER, watchdog } from "../agents/watchdog.ts";
import { keptDownload } from "../chat-download.ts";
import { fileKey } from "../chat-pictures.ts";
import { languageNote, messageLanguage } from "../language.ts";
import { linksOf, loadLinks, withLinks } from "../links.ts";
import { blankRequestOf } from "../local-blank.ts";
import { mirrorRequestOf } from "../local-mirror.ts";
import { nameListRequestOf } from "../local-names.ts";
import { orderRequestOf, ordersKept } from "../local-orders.ts";
import { productRequestOf } from "../local-product.ts";
import { resultRequestOf } from "../local-results.ts";
import { stockRequestOf } from "../local-stock.ts";
import {
  type LocalRequest,
  localAnswer,
  localInput,
  localRequestOf,
  namedTemplate,
  nameRequestOf,
  sentName,
  sentPlace,
  untilStopped,
} from "../local-turn.ts";
import { askedNow } from "../mcp/asked.ts";
import type { ToolImage, Workspace } from "../mcp/workspace.ts";
import { reviewPrompt } from "../review.ts";
import { readableFiles } from "../webp.ts";
import { withoutRim } from "../without-rim.ts";
import type { AsksPart } from "./asks.ts";
import type { ChatLogPart } from "./chat-log.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { ModelsPart } from "./models.ts";
import type { NameListsPart } from "./name-lists.ts";
import type { PictureWorkPart } from "./picture-work.ts";
import type { PicturesPart } from "./pictures.ts";
import type { ProductsPart } from "./products.ts";
import type { ServerPart } from "./server.ts";
import type { SettingsPart } from "./settings.ts";
import type { TurnPart } from "./turn.ts";

/** How long the chat asks whether the other agent is ready, where a limit stopped one, in ms. */
const OTHER_WAIT = 5000;

export function startChat(
  {
    electron,
    history,
    environment,
    agents,
    work,
    materials,
    shelves,
    current,
  }: AppHost,
  { text }: SettingsPart,
  { nesting, showTitles, showTurns }: DrawingPart,
  { convertWebp, codexToken }: AsksPart,
  {
    webTrail,
    pictureHost,
    pictureJobs,
    attached,
    shownPictures,
    processes,
    folders,
    offered: offerCard,
  }: PicturesPart,
  { keepStyle, templates, generate, nameOf, named }: PictureWorkPart,
  { lists: nameLists }: NameListsPart,
  { workHere }: ModelsPart,
  { products }: ProductsPart,
  { served, modules }: ServerPart,
  {
    warned,
    rollouts,
    sketchesOf,
    keepLimits,
    told,
    limitedUntil,
    saveLimits,
    userChanges,
  }: ChatLogPart,
  { inTurn, chosenPicture, claudeTurn, endTurn }: TurnPart,
) {
  const { ipcMain, net } = electron;
  const blanks = shelves.open("blanks", blankFrom);
  const stock = shelves.open("stock", stockFrom);
  // A message of the chat: the agent that the chat chose works on it, Claude Code or
  // Codex, and the page shows each event.
  ipcMain.handle(
    "chat",
    inTurn(async (stopping, tell, prompt, raw, pointed, picked) => {
      const files = attachmentsOf(raw, text);
      if (
        !agents ||
        typeof prompt !== "string" ||
        (!prompt.trim() && !(Array.isArray(files) && files.length > 0))
      ) {
        return;
      }
      const references = referencesOf(pointed);
      const chosen = chosenPicture(picked);
      // What the agent says, its answers to send next beside its message.
      const emit = (raw: unknown) => {
        webTrail.follow(raw);
        const chat = withReplies(raw);
        current.chatLog = logged(current.chatLog, chat);
        tell(chat);
        current.writing = writingAfter(current.writing, raw);
        current.phones?.update();
      };
      // A short, clear request about one picture, of the drawing or sent with the
      // message, runs here first, as the button would, without the agent and its quota;
      // where its tool fails, the agent reads why with the message, and where it works,
      // the agent reads of it with the next.
      const [sent, ...more] = Array.isArray(files) ? files : [];
      const alone =
        more.length === 0 && !(sent && (chosen || !isPicture(sent.name)));
      // The files of the order of this project that went to xTool Studio.
      const runsHere = () => {
        const order = current.orderHere();
        return order
          ? current.orders.book.find(order.id).runs.map(({ id }) => id)
          : [];
      };
      const askedHere = (): LocalRequest | null => {
        if (chosen?.choice.lettering) {
          // A picture of another name that the user took goes into its design at once;
          // with more than that asked, the agent reads what the picture is for.
          return prompt.trim() === text("chat.choicePromptOne") ||
            prompt.trim() ===
              text("chat.choicePrompt", { number: chosen.choice.number })
            ? {
                tool: "change_name",
                input: { picture: chosen.file },
                picture: null,
              }
            : null;
        }
        return (
          localRequestOf(
            prompt,
            history.document,
            references,
            sent ? sentName(sent.name) : (chosen?.chip.name ?? null),
          ) ??
          (sent || chosen
            ? null
            : (mirrorRequestOf(
                prompt,
                history.document,
                references,
                current.opened.plate,
              ) ??
              nameListRequestOf(prompt, history.document, references, () =>
                templates.list().map(namedTemplate),
              ) ??
              blankRequestOf(prompt, () => blanks.list()) ??
              stockRequestOf(
                prompt,
                () => stock.list(),
                () => ({
                  blanks: blanks.list(),
                  library: materials.list(),
                  locale: current.locale,
                }),
              ) ??
              nameRequestOf(prompt, history.document, references, () =>
                templates.list().map(namedTemplate),
              ) ??
              orderRequestOf(prompt, current.orderHere()) ??
              resultRequestOf(
                prompt,
                current.orderHere(),
                current.results.book.waiting(runsHere()),
              ) ??
              productRequestOf(
                prompt,
                history.document,
                references,
                current.locale,
              )))
        );
      };
      const local =
        Array.isArray(files) && alone && limitAtEnd(current.chatLog.entries) < 0
          ? askedHere()
          : null;
      let triedNote = "";
      if (local) {
        current.openTurn = null;
        const { TOOLS } = await import("../mcp/tools.ts");
        const { argumentsOf } = await import("../mcp/arguments.ts");
        const before = new Set(history.steps);
        // The cards of the files that it makes, which follow the message in the chat.
        const cards: (() => void)[] = [];
        const { drawing } = history;
        // On the drawing that is open now, also where the user goes to another tab.
        const workspace = askedNow<Workspace>(
          {
            ...products(),
            ...workHere(stopping.signal),
            offerFile: async (bytes, name) => {
              const kept = keptDownload(bytes, name, folders.exports());
              cards.push(() => offerCard(kept, name, false, drawing));
              return kept.file;
            },
            machines: () => current.settings.machines,
            bedCell: () => current.settings.bedCell,
            attachment: attached.read,
            origin: attached.origin,
            openInXtool: (plate, ids, print) =>
              current.opened.openInXtool(plate, ids, print),
            generate,
            pictureJobs,
            // A blank brings its material and the values of the laser along.
            materials,
            modules,
            blanks,
            stock,
            nesting,
            templates,
            orders: current.orders,
            results: current.results,
            nameOf,
            named,
            nameLists,
            pictureModel: () => current.settings.pictureModel,
          },
          stopping.signal,
        );
        const run = async (name: string, input: object) => {
          const tool = TOOLS.find(
            (each) => each.name === name,
          ) as (typeof TOOLS)[number];
          // As the server reads a call, with what the tool takes where nothing is said.
          return tool.run(
            workspace,
            argumentsOf(tool.input).parse(input) as never,
          );
        };
        // The picture sent or chosen lies on the drawing first: its id there.
        let placed: string | undefined;
        const place = async (file: string) => {
          // The size asked is that of what it shows, as add_picture places it.
          const { bytes } = await withoutRim(
            work,
            history.document,
            attached.read(file),
            {},
          );
          const spot = sentPlace(history.document, file, bytes, local);
          ({ id: placed } = (await run("add_picture", spot)) as { id: string });
          return placed;
        };
        const sentFile = async () => {
          if (!sent) {
            return chosen?.file;
          }
          const [saved] = agents.attachments(
            await readableFiles([sent], convertWebp),
          ) as [string];
          attached.add(saved);
          return saved;
        };
        const saidHere = () => {
          current.chatLog = logged(current.chatLog, {
            type: "user",
            local: true,
            prompt: prompt.trim(),
            chips: [
              ...references.map(({ name, kind }) => ({ name, kind })),
              ...(sent
                ? [
                    {
                      name: sent.name,
                      thumb: sent.thumb,
                      key: fileKey(sent.data),
                    },
                  ]
                : []),
              ...(chosen ? [chosen.chip] : []),
            ],
          });
          if (chosen) {
            keepStyle(chosen.file);
            current.chatLog = withChosen(current.chatLog, chosen.choice);
          }
          showTitles();
        };
        try {
          const here = async () => {
            const file =
              local.picture && !local.picture.id ? await sentFile() : undefined;
            const input = localInput(
              local,
              file ? await place(file) : local.picture?.id,
            );
            const result = await run(local.tool, input);
            return {
              input,
              // Of a picture or a page, what it says of it, without its bytes.
              result: ("image" in (result as object)
                ? JSON.parse((result as ToolImage).text)
                : result) as unknown,
            };
          };
          const { input, result } = await untilStopped(here(), stopping.signal);
          saidHere();
          const id = `local-${Date.now().toString(36)}`;
          emit({ type: "tool", id, name: local.tool, input });
          emit({
            type: "tool-result",
            id,
            ok: true,
            text: JSON.stringify(result),
          });
          for (const card of cards) {
            card();
          }
          emit({
            type: "text",
            text: localAnswer(current.locale, local, result),
            kept: ordersKept(current.locale, local, result),
          });
          // What the user drew meanwhile is no step of the answer.
          const made = history.steps.filter(
            (step) => !before.has(step) && step.author.kind === "agent",
          );
          if (made.length > 0) {
            current.answers += 1;
            const turn = `turn-${Date.now().toString(36)}-${current.answers}`;
            history.markTurn(turn, made);
            current.openTurn = { turn, count: made.length };
            showTurns();
            emit({ type: "changes", turn, count: made.length });
          }
          emit({ type: "done", ok: true, text: "" });
          return;
        } catch (error) {
          if (stopping.signal.aborted) {
            saidHere();
            emit({ type: "done", ok: false, text: "" });
            return;
          }
          triedNote = `\n\nPromptline ran ${local.tool}${local.picture ? ` on ${local.picture.name}` : ""} here on the computer first, for this message, which failed: ${(error as Error).message}${placed ? ` The picture lies on the drawing already, as ${placed}.` : ""}`;
        }
      }
      // The agent of this message, and what it missed while the other answered.
      const agent: ChatAgent = current.settings.chatAgent;
      current.openTurn = null;
      const missed = missedTurns(current.chatLog, agent);
      // A task that a limit of the plan stopped goes on with this message: in the same
      // session, or with the other agent, which reads where it stands.
      const stopAt = limitAtEnd(current.chatLog.entries);
      const goOn =
        stopAt >= 0
          ? goOnText(
              current.chatLog.entries,
              stopAt,
              agent,
              drawingState(history.document, history.checkpoints),
            )
          : "";
      // The pictures sent, by their keys, which the phone loads them by.
      const keys = (Array.isArray(files) ? files : []).map((file) =>
        /\.(png|jpe?g|gif|webp)$/i.test(file.name) ? fileKey(file.data) : null,
      );
      // The answers that the agent offered last, which a click sends as they are.
      const offered = offeredReplies(current.chatLog);
      // What the task costs, from the message of the user to the end of its last
      // turn: the tokens and dollars of its turns, and the limits at its start and end.
      const started = Date.now();
      let spent: TokenCount | null = null;
      let usd: number | null = null;
      let opening: AgentLimits | null = null;
      let closing: AgentLimits | null = null;
      // That a limit of the plan stopped the agent, and when it starts anew, if it said.
      let hit: { readonly resets: number | null } | null = null;
      // The chat before the message, which an agent that lost its session reads anew.
      const chatBefore = current.chatLog;
      current.chatLog = logged(current.chatLog, {
        type: "user",
        agent,
        prompt: prompt.trim(),
        chips: [
          ...references.map(({ name, kind }) => ({ name, kind })),
          ...(Array.isArray(files) ? files : []).map(({ name, thumb }, at) => ({
            name,
            thumb,
            key: keys[at],
          })),
          ...(chosen ? [chosen.chip] : []),
        ],
      });
      showTitles();
      // The slideshow of a picture chosen folds, in the window and on the phone.
      if (chosen) {
        keepStyle(chosen.file);
        current.chatLog = withChosen(current.chatLog, chosen.choice);
      }
      if (typeof files === "string") {
        emit({ type: "error", message: files });
        return;
      }
      const running = await served;
      if (running instanceof Error) {
        emit({
          type: "error",
          message: text("chat.noServer", { reason: running.message }),
        });
        return;
      }
      const codex = agent === "codex" ? await pictureHost.program() : null;
      if (agent === "codex" && !codex) {
        emit({
          type: "error",
          message: text("chat.noCodexApp"),
          setup: true,
        });
        return;
      }
      if (codex) {
        // The rules of the server, of which Codex reads only the first line, and the
        // common tools in short, which it would look up one by one.
        const { RULES, toolList } = await import("../mcp/server.ts");
        const { codexRules } = await import("../mcp/signatures.ts");
        agents.configFile(
          codexRules(RULES, (await toolList()).tools),
          CODEX_RULES_FILE,
        );
      }
      const steers = new Steering();
      // A window of the limits that runs short, which the chat says once, and the note
      // that the agent reads of it: to keep its state and note what is left.
      const warnLow = (window: LimitWindow): string => {
        warned.set(warnKey(agent, window), window.resets);
        const now = Date.now();
        const open = window.resets !== null && window.resets > now;
        emit({
          type: "note",
          text: text(open ? "limit.low" : "limit.lowOpen", {
            share: percentText(Math.max(0, 100 - usedAt(window, now)), text),
            window: text(
              window.minutes === WEEK
                ? "limit.window.10080"
                : "limit.window.300",
            ),
            agent: agent === "codex" ? "Codex" : "Claude Code",
            time: open ? resetText(window.resets as number, now, text) : "",
          }),
        });
        return limitNote(window, now);
      };
      // Those that ran short before the message: the agent reads the note with it.
      const lowFirst = lowWindow(current.knownLimits[agent], Date.now());
      const lowNote =
        lowFirst && warnsOf(warned, agent, lowFirst)
          ? `\n\n${warnLow(lowFirst)}`
          : "";
      // The notes for Claude Code that it reads while it works, by their ids.
      let notes = 0;
      const shown = new Map<string, { prompt: string; chips: LoggedChip[] }>();
      current.steering = { steers, shown, agent };
      // A message that the user wrote meanwhile, in the chat where the agent read it.
      const steered = (id: string) => {
        const said = shown.get(id);
        current.waiting = current.waiting.filter((each) => each.id !== id);
        if (said) {
          current.chatLog = logged(current.chatLog, {
            type: "user",
            agent,
            prompt: said.prompt,
            chips: said.chips,
            steered: true,
          });
          showTitles();
          tell({ type: "steered", id, ...said });
        }
      };
      // The addresses that the user wrote, loaded for the agent.
      const links = await loadLinks(
        linksOf(prompt),
        (url, init) => net.fetch(url, init),
        stopping.signal,
      );
      const linked = links.flatMap((link) => ("file" in link ? [link] : []));
      // A WebP among them as the PNG or the JPEG that the window makes of it.
      const all = await readableFiles(
        [...files, ...linked.map((link) => link.file)],
        convertWebp,
      );
      const paths = all.length > 0 ? agents.attachments(all) : [];
      for (const saved of paths) {
        attached.add(saved);
      }
      const own = paths.slice(0, files.length);
      own.forEach((file, at) => {
        const key = keys[at];
        if (key) {
          shownPictures.add(key, file);
        }
      });
      const linkPaths = new Map(
        linked.map((link, at) => [
          link.url,
          paths[files.length + at] as string,
        ]),
      );
      const resumed = sessionOf(current.chatLog, agent);
      const before = new Set(history.steps);
      const drawn = history.document;
      let done = false;
      // Whether a turn of the agent ended well, which shows that no limit stops it.
      let went = false;
      // The model of the message, where the chat leaves it to the message. A click on
      // an answer that only goes on with what is there goes fast, where the process
      // takes another model without a restart: the default of Claude Code has no
      // alias to go back to, and a new process takes longer than the fast model saves.
      const asked = { prompt, followUp: resumed !== null, files: all.length };
      const quick = quickReply(asked, offered);
      const usual =
        current.settings.claudeModel === "auto"
          ? autoModel(asked)
          : current.settings.claudeModel;
      const model = quick && usual !== "" ? FAST_MODEL : usual;
      // The files written meanwhile that go with the message of a turn after, as
      // parts of it for Claude Code.
      let blocks: MessageBlock[] = [];
      // The pictures of the message go with its first turn only.
      let images = [
        ...paths.filter((file) => /\.(png|jpe?g|gif|webp)$/i.test(file)),
        ...(chosen ? [chosen.file] : []),
      ];
      // A turn of the agent of this message, in its session as it is now.
      const ask = (message: string, signal: AbortSignal) =>
        agent === "codex"
          ? askCodex(
              (args) =>
                processes.kept(
                  agents.spawn(args, codex as string, {
                    [CODEX_TOKEN_VARIABLE]: codexToken,
                  }),
                ),
              message,
              {
                url: running.url,
                session: sessionOf(current.chatLog, agent),
                model: current.settings.codexModel,
                effort: quick ? "low" : current.settings.chatEffort,
                images,
                web: current.settings.webAccess,
              },
              text,
              signal,
              steers,
              rollouts ?? undefined,
            )
          : (current.claude as ClaudeChat).turn(
              message,
              claudeTurn(running.url, paths.length > 0, model),
              text,
              signal,
              steers,
              blocks,
            );
      // Every message of the turn in the language that the user writes in, the last
      // with answers for the user to send next.
      const language =
        languageNote(messageLanguage(prompt, current.locale)) + REPLIES_NOTE;
      // The sketches drawn in the chat, with where each lies on the artboard or
      // which picture of the chat it marks up.
      const sketches = sketchesOf(files, own);
      const asks =
        goOn +
        withLinks(
          withSketches(
            withAttachments(
              chosen
                ? withChoice(
                    withReferences(prompt.trim(), references),
                    chosen.choice,
                    chosen.file,
                  )
                : withReferences(prompt.trim(), references),
              own,
            ),
            sketches,
          ),
          links,
          linkPaths,
          current.settings.webAccess,
        ) +
        // What the user did to the drawing since the last message, which an agent that
        // begins the chat finds in the drawing.
        userChanges.note(resumed === null && missed === "") +
        lowNote +
        triedNote +
        language;
      let message = missed + asks;
      // Whether the agent began anew, as it no longer had the session of the chat.
      let anew = false;
      // What the setup has to do before the agent can answer, if anything.
      let need: Awaited<ReturnType<typeof setupNeed>> = null;
      // The turn, once more with what the user wrote after its end, and once more
      // where Promptline's check finds new problems in it, which the agent fixes or
      // explains, as the settings allow.
      let checked = false;
      for (;;) {
        done = false;
        // A try of its own, which the user may end to try again where it hangs.
        const tried = { stop: new AbortController(), retry: false };
        current.attempt = tried;
        const steps = history.steps.length;
        // How it failed, said once it is known whether the setup helps, and whether it
        // did anything before, as one that isn't signed in never does.
        let failure: Extract<ChatEvent, { type: "done" | "error" }> | null =
          null;
        let worked = false;
        for await (const chat of watchdog(
          ask(message, AbortSignal.any([stopping.signal, tried.stop.signal])),
          // How long it may say nothing before the chat offers to try again;
          // shorter for the walks of the tests, read at each try.
          Number(environment.PROMPTLINE_STALL_MS) || STALL_AFTER,
        )) {
          // That it says nothing goes to the window alone, as what a try that the
          // user ended says as it ends; not once the user stopped it or tries again,
          // while its program still ends: that row would stay in the chat for good.
          if (chat.type === "stalled") {
            if (!(stopping.signal.aborted || tried.stop.signal.aborted)) {
              tell(chat);
            }
            continue;
          }
          // What a turn cost counts for the task, that of a try ended too.
          if (chat.type === "usage") {
            spent = addTokens(spent, chat.tokens);
            usd = chat.usd === null ? usd : (usd ?? 0) + chat.usd;
            continue;
          }
          // The limits before the task are those that the agent told before anything
          // else of it; those after, the last.
          if (chat.type === "limits") {
            if (chat.start && !(opening || closing)) {
              opening = chat.limits;
            } else {
              closing = chat.limits;
            }
            keepLimits(chat.limits);
            // One that runs short meanwhile: Claude Code reads the note at its next
            // step; Codex tells its limits only after its turn, for the next message.
            const low =
              agent === "claude" && chat.limits.agent === agent
                ? lowWindow(chat.limits, Date.now())
                : null;
            if (low && warnsOf(warned, agent, low)) {
              notes += 1;
              steers.add({
                id: `limit-note-${notes}`,
                prompt: warnLow(low),
                note: true,
              });
            }
            continue;
          }
          // A limit of the plan stopped it: the chat says so once the turn ended.
          if (chat.type === "limit-hit") {
            const before = hit as { readonly resets: number | null } | null;
            hit = { resets: chat.resets ?? before?.resets ?? null };
            continue;
          }
          if (tried.retry) {
            continue;
          }
          // What it waits for goes to the window alone, and not once the user stopped
          // it, as nothing of the turn would take it away again.
          if (chat.type === "status") {
            if (!stopping.signal.aborted) {
              tell({ ...chat, agent });
            }
            continue;
          }
          if (chat.type === "steered") {
            steered(chat.id);
            continue;
          }
          if (chat.type === "session") {
            current.chatLog = withSession(current.chatLog, agent, chat.id);
          }
          done ||= chat.type === "done";
          went ||= chat.type === "done" && chat.ok;
          if (chat.type === "error" || (chat.type === "done" && !chat.ok)) {
            failure = chat;
            continue;
          }
          worked ||= chat.type === "text" || chat.type === "tool";
          emit(chat);
        }
        current.attempt = null;
        const failed = failure as Extract<
          ChatEvent,
          { type: "done" | "error" }
        > | null;
        if (failed) {
          const said = failed.type === "done" ? failed.text : failed.message;
          const open =
            !(stopping.signal.aborted || worked) &&
            (hit as { readonly resets: number | null } | null) === null;
          // The agent no longer has the session, as after a month or on another
          // computer: it reads the chat so far with the message, in a new one.
          if (open && !anew && resumed && sessionLost(said)) {
            anew = true;
            current.chatLog = withSession(current.chatLog, agent, null);
            emit({
              type: "note",
              text: text("chat.sessionAnew", {
                agent: agent === "codex" ? "Codex" : "Claude Code",
              }),
            });
            message =
              missedTurns(withSession(chatBefore, agent, null), agent) + asks;
            continue;
          }
          need = open
            ? await setupNeed(said, async () =>
                agentReadiness(
                  agent,
                  (args, program) => agents.spawn(args, program),
                  current.settings.claudeCommand,
                  codex,
                  OTHER_WAIT,
                ),
              )
            : null;
          emit(
            need
              ? {
                  type: "error",
                  message: text(`chat.need.${agent}.${need}`),
                  // The setup brings Claude Code up to date, Codex only its own command.
                  ...(agent === "codex" && need === "outdated"
                    ? {}
                    : { setup: true }),
                }
              : failed,
          );
        }
        if (stopping.signal.aborted) {
          break;
        }
        if (tried.retry) {
          message = retryMessage(message, history.steps.length !== steps);
          continue;
        }
        // A limit of the plan stopped it: no other turn and no check, which the limit
        // would stop again; what the user wrote meanwhile goes back into the field.
        if ((hit as { readonly resets: number | null } | null) !== null) {
          break;
        }
        // A note for the agent that it didn't read before its turn ended starts none.
        const late = steers.take().filter((steer) => !steer.note);
        if (late.length > 0) {
          for (const steer of late) {
            steered(steer.id);
          }
          message = steerPrompt(late.map((steer) => steer.prompt));
          images = late.flatMap((steer) => steer.images ?? []);
          blocks = late.flatMap((steer) => steer.blocks ?? []);
          continue;
        }
        // Off the main process, as the check of a large design takes long.
        const after = history.document;
        const problems =
          !checked && done && current.settings.selfCheck && drawn !== after
            ? await work.run("newProblems", {
                before: leanDocument(drawn),
                after: leanDocument(after),
                machines: current.settings.machines,
                told: [...told],
                cell: current.settings.bedCell,
              })
            : [];
        checked = true;
        if (problems.length === 0) {
          break;
        }
        for (const problem of problems) {
          for (const place of problem.places) {
            told.add(place.key);
          }
        }
        tell({ type: "review", count: problems.length });
        message = reviewPrompt(problems, history.document) + language;
        images = [];
        blocks = [];
      }
      // Where a limit stopped it: when the task goes on, and whether the other agent may
      // take it over, asked while the turn keeps its tab, as the chat says it last. Asked
      // after it, the answer came seconds later into the chat of a tab chosen meanwhile.
      const stopped = hit as { readonly resets: number | null } | null;
      let goesOn: { resets: number | null; other?: ChatAgent } | null = null;
      if (went && !stopped) {
        limitedUntil.delete(agent);
      }
      if (stopped && !stopping.signal.aborted) {
        const now = Date.now();
        const resets = resumeTime(
          stopped.resets,
          current.knownLimits[agent],
          now,
        );
        limitedUntil.set(agent, resets ?? Number.POSITIVE_INFINITY);
        const other: ChatAgent = agent === "claude" ? "codex" : "claude";
        const takes =
          (limitedUntil.get(other) ?? 0) <= now &&
          hasQuota(current.knownLimits[other], now) &&
          (await untilStopped(
            pictureHost
              .program()
              .then((program) =>
                agentReadiness(
                  other,
                  (args, program) => agents.spawn(args, program),
                  current.settings.claudeCommand,
                  program,
                  OTHER_WAIT,
                ),
              ),
            stopping.signal,
          ).catch(() => null)) === "ready";
        goesOn = { resets, ...(takes ? { other } : {}) };
      }
      // What the agent didn't read, as the turn was stopped, goes back into the field
      // of the window, which learns it by the answer: what the agent read may reach
      // the window only after it.
      const unread = endTurn(stopping);
      current.pushTurn();
      // What the task cost, under its last answer, once, where the agent told any of
      // it, not after one that didn't start; and the limits for the next start. A fixed
      // time for the pictures of the README, which come out the same each run.
      saveLimits();
      if (spent !== null || usd !== null || closing !== null) {
        emit({
          type: "cost",
          ...taskCost(
            agent,
            Number(environment.PROMPTLINE_TASK_MS) || Date.now() - started,
            spent,
            usd,
            opening,
            closing,
          ),
        });
      }
      // The steps of the agent in this turn, which the chat keeps or takes back.
      const client = agent === "codex" ? "Codex" : "Claude Code";
      const made = history.steps.filter(
        (step) =>
          !before.has(step) &&
          step.author.kind === "agent" &&
          step.author.client === client,
      );
      if (made.length > 0) {
        // The steps of the answer, marked by its id, which the chat keeps with it and
        // takes back as one.
        current.answers += 1;
        const id = `turn-${Date.now().toString(36)}-${current.answers}`;
        history.markTurn(id, made);
        current.openTurn = { turn: id, count: made.length };
        showTurns();
        emit({ type: "changes", turn: id, count: made.length });
      }
      // A session that the agent no longer has, such as one of a file from another
      // computer, isn't asked for again: the next message starts a new one. One that a
      // limit stopped goes on after it.
      if (
        !done &&
        !stopping.signal.aborted &&
        hit === null &&
        need === null &&
        resumed &&
        sessionOf(current.chatLog, agent) === resumed
      ) {
        current.chatLog = withSession(current.chatLog, agent, null);
      }
      // The stop at the limit, last under the task: when it goes on, by itself where
      // the settings say so, and the other agent where it is set up and has quota.
      if (goesOn && !stopping.signal.aborted) {
        emit({
          type: "limit",
          agent,
          resume: current.settings.limitResume && goesOn.resets !== null,
          steps: stepNames(made.map((step) => step.label)),
          ...goesOn,
        });
      }
      return unread;
    }),
  );
}
