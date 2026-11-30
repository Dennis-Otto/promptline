# A project is one file with its chats

- Status: accepted
- Date: 2026-11-30

## Context

The agent works best when it knows how a design came to be. A design also has images inside it, and is handed on or kept as one thing.

## Options

1. The document as SVG, its images beside it, and the chats in a database of the app.
2. One file, a zip, with the document as JSON, its images, and its chats.

## Decision

Option 2. A project file of Promptline is a zip: the document as versioned JSON, the images it uses, and the chats with their messages and the operations that they made. Opening it brings the chats back, so the agent can go on where it stopped. The export writes the formats for the machines; the project file is only for Promptline.

## Consequences

A project file that is handed on carries its chats; the app says so when it saves, and can save without them. The JSON of the document has a version of its format, and every version that a release reads stays readable by the later ones, with a test for each.
