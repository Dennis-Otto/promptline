# The chat searches by its agent, and Promptline reads the pages

- Status: accepted
- Date: 2026-12-22

## Context

The agents of the chat had no web. Promptline loaded the text of a page that the user linked, and nothing else of it: no picture, no plan as a PDF, no page that it leads to, and next to nothing of a page that its scripts write. A question such as what a Raspberry Pi measures got an answer from memory, which is sometimes wrong, and a wrong measure costs a sheet of wood. The user asked for a chat that looks things up.

A web page is written by others and can ask the agent for anything. Two things make that worse here than elsewhere: the X1, the C1 and the O1 stand in the same home network and answer whoever calls them, and the agent knows the drawing and the words of the user.

## Options

1. The tools of the agents: WebSearch and WebFetch of Claude Code, and the live search of Codex. Nothing to build. But WebFetch asks from this computer for any address that the model writes, in the home network too, and gives back a summary without pictures; the live search opens any address from OpenAI's servers, with whatever the model puts in it.
2. A search of Promptline's own, by an API such as that of Brave or Google, with a key of the user, and a reader of its own. Each agent gets the same. It costs the user a key and an account.
3. The search of the agents, and the pages by a tool of Promptline.

## Decision

Option 3.

- **Search:** WebSearch of Claude Code, and `web_search=cached` of Codex, which asks OpenAI's index and opens no address itself. Both are part of the user's plan. In a comparison, the index found the same mechanical drawing as the live search.
- **Pages:** `read_web_page` reads the text in parts, the links and the pictures, and keeps a picture, an SVG, a PDF or a model of 3D as a file of the chat, which the other tools take. A page that holds next to nothing before its scripts ran, or that turns away what is no browser, is laid out in a window that never shows.
- **Only given addresses:** the tool opens an address that stands in a message of the user, in the results of a search or on a page that it read. An address that the model makes up could carry the drawing or the chat to whoever reads it. Where the user only names a site, its pages open without a query.
- **Never the home network:** the pages have a session of their own, whose every request goes out only where each address behind its name is public. The check is on the session, not on the tool, so that it holds for redirects, pictures and scripts too.
- **On unless the user turns it off,** as a chat that guesses where it could look is the worse default. The agent is told to search where the user asks, sends a link, or a fact decides the design, never with anything private in the query, and to name its source.

## Consequences

The chat gets a measure right that it would have guessed, and builds from a page as from a file. A turn with research takes longer and more of the plan: two searches and a page took Codex 25 seconds. A page behind a sign-in stays closed, as the session has none of the user's. An address of an earlier run of the app has to come up again, in a message or a search, before the agent opens it. What Codex shows of a search has no details where it only looks through a page, so the chat leaves such steps out.
