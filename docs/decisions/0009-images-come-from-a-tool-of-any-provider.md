# Images come from a tool of any provider

- Status: accepted
- Date: 2026-11-30

## Context

A design often starts from an image: a motif to trace, a photo to engrave. Claude has no image model of its own; the image generation of Codex, `$imagegen`, works with the ChatGPT plan of the user, and OpenAI and Google offer image models through API keys.

## Options

1. Generate images only in a chat with Codex.
2. A tool of the app, `generate_image`, that every agent can call, with providers behind an interface of their own.

## Decision

Option 2. The MCP server offers `generate_image`, which takes a prompt, a size and a style, and returns an image that becomes an object of the document. Its first provider runs Codex with `$imagegen`; providers with API keys follow as plugins, each with its key in the keychain of the system. A chat with Claude generates images through the same tool, and can trace them next with `trace_image`.

## Consequences

Generating an image needs Codex signed in, or a key of a provider, and the app says which. The tool keeps the prompt and the provider with the image, so that a design can say where its images came from.
