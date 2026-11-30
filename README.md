# Promptline

[![CI](https://github.com/Dennis-Otto/promptline/actions/workflows/ci.yml/badge.svg)](https://github.com/Dennis-Otto/promptline/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Dennis-Otto/promptline/actions/workflows/codeql.yml/badge.svg)](https://github.com/Dennis-Otto/promptline/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Dennis-Otto/promptline/badge)](https://scorecard.dev/viewer/?uri=github.com/Dennis-Otto/promptline)
[![REUSE](https://api.reuse.software/badge/github.com/Dennis-Otto/promptline)](https://api.reuse.software/info/github.com/Dennis-Otto/promptline)
[![License: AGPL-3.0-or-later](https://img.shields.io/badge/license-AGPL--3.0--or--later-blue)](LICENSE)
[![Documentation](https://img.shields.io/badge/docs-website-526cfe?logo=materialformkdocs&logoColor=white)](https://dennis-otto.github.io/promptline/)
[![issues: triaged by issue assistant](https://img.shields.io/badge/issues-triaged%20by%20issue%20assistant-blue)](https://dennis-otto.github.io/issue-assistant/)
[![Sponsor](https://img.shields.io/badge/sponsor-%E2%99%A5-db61a2?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/Dennis-Otto)

An AI-first vector editor whose chat with Claude Code or Codex draws on the canvas, for graphics that a laser, a printer or a cutter makes.

The documentation is on the [website](https://dennis-otto.github.io/promptline/).

<sub>💛 If Promptline is useful to you, you can [support its development](https://github.com/sponsors/Dennis-Otto).</sub>

## Installation

Download the installer of your system from the [latest release](https://github.com/Dennis-Otto/promptline/releases/latest): the `.exe` for Windows, the `.dmg` for macOS or the `.AppImage` for Linux. The installed app updates itself from every new release; [docs/releases.md](docs/releases.md) says what each file is for and how to open an unsigned installer.

To run it from the code, in a window of Electron:

```sh
npm ci --ignore-scripts
npm start
```

## Development

Every change goes through a pull request whose title follows [Conventional Commits](https://www.conventionalcommits.org/), with commits that are signed off (`git commit -s`) and signed (`git commit -S`). The checks of the CI run locally with

```sh
bash scripts/check.sh
```

[CONTRIBUTING.md](CONTRIBUTING.md) explains the set-up and the rules.

## Releases

The release bot keeps a pull request for the next release open, with the version and the changelog from the merged pull requests. Merging it publishes the release, with its SBOM and a signed provenance; [CHANGELOG.md](CHANGELOG.md) lists every change.

## Support and security

Questions and problems: see [SUPPORT.md](SUPPORT.md). Report vulnerabilities privately, as [SECURITY.md](SECURITY.md) describes.

## License

AGPL-3.0-or-later; see [LICENSE](LICENSE). Every file names its license in the machine-readable form of [REUSE](https://reuse.software).
