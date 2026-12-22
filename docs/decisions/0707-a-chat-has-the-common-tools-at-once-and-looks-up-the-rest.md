# A chat has the common tools at once and looks up the rest

- Status: accepted
- Date: 2026-12-22

## Context

Promptline has more than 200 tools for its agents, since everything that the window does, an agent can do too. The two agents of the chat took them in opposite ways, and both badly.

- **Claude Code** got all of them at once, as a search for them cost a round at every message while it had none loaded. With their schemas they take 155,000 tokens of each request, measured with Claude Sonnet 5.5: more than half of a window of 200,000. A long chat is summed up early and forgets, and it costs the user's plan.
- **Codex** shows its model no tool of a server with so many and lets it look each up. In the real chats of a user, 1,132 requests in 106 messages, 217 looked up tools, most of them for how to call what nearly every chat calls, such as `update_object`: a round of the model and some 600 tokens each time.

In those 106 messages 88 of the tools were used at all, and 28 did most of the work.

## Options

1. Fewer tools, each with more to it. The model picks worse among tools that do several things, and a tool that does all is no smaller.
2. A tool of Promptline that lists others, and one that calls them by their names. It works with every agent, but the model calls them without their schemas, and the chat has to show what lies behind.
3. A core of tools that each agent has at once, in the way that it takes them, and its own search for the others.

## Decision

Option 3, with one core of some 50 tools (`src/main/mcp/core.ts`): what nearly every chat needs to read, draw, arrange, check and show a design, chosen by what the real chats used and by what the first rules name.

- **Claude Code** gets them marked with `anthropic/alwaysLoad` in the list of the tools, and its search for tools for the others, whose names it shows its model. The rules of the server name them too, so that the model takes a rare one by its name. What it looked up stays in the chat behind the part that is cached, so that nothing before it is read anew.
- **Codex** gets them in short after the rules that it reads as the instructions of a project (`src/main/mcp/signatures.ts`): a line for each, with its values as TypeScript writes them and what it is for, some 16 KB.

Other agents that the user connects get the list without the marks: how much of a server is loaded at once is theirs to say.

## Consequences

| Measured on 2026-12-22 | Before | After |
| --- | ---: | ---: |
| Claude Sonnet 5.5, a plate with a hole: tokens of the first request | 155,000 | 53,000 |
| The same: time | 16 to 17 s | 13 s |
| Codex (gpt-6.3-astra), a plate with a hole: requests, time | 7, 30 s | 5, 22 s |
| Codex, a cake topper with a quote after it | 13, 63 s | 6, 34 s |
| Codex, a box with fingers and a name on its lid, twice | 13 and 15, 62 and 67 s | 8 and 9, 40 and 44 s |
| Codex, a change to that box, twice | 7 and 9, 32 and 44 s | 7 and 10, 35 and 37 s |

A rare tool costs Claude one short round the first time in a chat. A Claude Code that doesn't know the mark puts every tool behind the search: it works, with a round more now and then. A tool that many chats need belongs into the core, and one that few use out of it, by its count and its size: a test holds the core below a third of the whole.
