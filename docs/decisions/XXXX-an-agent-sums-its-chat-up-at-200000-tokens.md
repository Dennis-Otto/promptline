# An agent sums its chat up at 200,000 tokens

- Status: accepted
- Date: 2026-12-26

## Context

Every step of an agent, each round of tool calls and each answer, reads the whole conversation again: from the cache of the provider, but at a tenth of the full price and against the limits of the user's plan. The models of today take a million tokens, and Claude Code and Codex sum a conversation up only shortly before that end. In a chat of one evening about a sign of names, the conversation grew from some 60,000 tokens, which the rules and the tools of Promptline take, to more than 800,000. From then on every message was expensive, however small: *Open in xTool Studio*, six short rounds, read 4.9 million tokens and cost a dollar, and the weekly limit was used up before the sign was finished. The answers of the tools were not to blame, as each of them is a few hundred to a few thousand characters; the length of the chat was.

## Options

1. Leave it to the agents. Nothing is ever lost from the conversation, and a long chat stops at the limit of the plan.
2. Ask the user to begin a new chat now and then. It costs nothing to build, but the user would have to know why, and lose what was agreed on in the chat.
3. Tell both agents to sum up earlier, at a size that a design fits into many times over.

## Decision

Option 3, at 200,000 tokens: Claude Code gets `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, and Codex `model_auto_compact_token_limit`. A user who sets the variable of Claude Code themselves keeps their own number. The summary keeps what was agreed on, and everything else of the design is in the drawing, which the agent reads again whole once, as the rules now say. The chat in the window stays as it is and says while an agent sums up.

## Consequences

A step costs at most a quarter of what it cost at the end of such a chat, and the limits of the plan last longer. An agent that summed up may ask once for something said long before, or look at a picture again. Summing up takes a minute now and then, which came once in a long chat before, if at all. The number is one constant, `COMPACT_AT`, for both agents.
