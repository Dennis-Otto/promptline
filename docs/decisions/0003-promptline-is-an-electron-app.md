# Promptline is an Electron app

- Status: accepted
- Date: 2026-11-30

## Context

Promptline has to run as a real desktop app on Windows and on macOS, from one code base, and draw a canvas that looks the same on both. Its agents are command-line tools of Node, and its tools for them an MCP server.

## Options

1. Electron: Chromium and Node in every installer, the same engine on every system, large installers.
2. Tauri: the web view of each system and a core in Rust, small installers, but WebView2 on Windows and WebKit on macOS draw differently, and the agents would need a process of Node beside it.
3. A native toolkit of its own for each system.

## Decision

Option 1, made with the kind *Electron app* of the [Repo Blueprint](https://github.com/Dennis-Otto/repo-blueprint): the checks start the app in Electron, every pull request builds the installers on Windows, macOS and Linux, and every release attests them and updates the installed app. The defaults of Electron's security checklist hold: a sandboxed page without Node, the pages from `app://bundle/`, and no navigation, window or permission that the app didn't ask for.

## Consequences

An installer weighs about 100 MB, and the app keeps the Chromium of its Electron, so an update of Electron is a release of its own. The installers are unsigned until the certificates of Apple and of Windows are set; until then, macOS installs no update by itself.
