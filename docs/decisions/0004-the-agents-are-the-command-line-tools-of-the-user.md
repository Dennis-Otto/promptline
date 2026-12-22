# The agents are the command-line tools of the user

- Status: accepted; that Promptline holds no key changed for pictures and 3D models by [0009](0009-images-come-from-a-tool-of-any-provider.md), [0633](0633-a-picture-becomes-a-model-of-3d-by-triposr-here-or-by-fal-ai-where-the-user-asks.md) and [0663](0663-pictures-of-openrouter-come-by-a-sign-in-in-the-browser.md)
- Date: 2026-11-30

## Context

The chat of Promptline needs an AI agent that plans and draws over many steps. Its user already has plans of Claude and of ChatGPT, signed in to Claude Code and Codex on the same machine, and wants to use those, not pay for an API key on top. Anthropic doesn't let other products sign their users in with a plan of claude.ai through its Agent SDK; the user's own Claude Code, started on the user's own machine, uses the user's own sign-in. Codex offers its sign-in with ChatGPT to its command-line tool as well. Both tools speak to programs through a mode without a terminal: Claude Code with `claude -p --output-format stream-json`, Codex with `codex exec --json` and its app server.

## Options

1. The SDKs of Anthropic and OpenAI inside the app, with API keys that the user enters.
2. The Agent SDK of Claude inside the app, with the sign-in of the user's plan.
3. The command-line tools that the user installed, started by the app as processes of their own, each with its own sign-in.

## Decision

Option 3. The main process starts `claude` or `codex` for a chat, as the user chose for it, with the MCP server of Promptline as its tools, and reads its stream of events. Promptline holds no key and no token of an AI service, and links no AI library into its code, which keeps the code free of licences that the AGPL can't take in. An interface of its own hides the two tools from the chat, so that a third, or an API key, can follow as another implementation.

## Consequences

Promptline works only where the user installed and signed in to one of the tools; the app says so and how, when neither is there. The formats of the events of both tools can change with their releases, so the bridge parses them defensively and its tests run against recorded streams. A plan's limits are the user's, and the app shows when a tool reports one.
