# Releases and installers

**Promptline** is a desktop app of [Electron](https://www.electronjs.org/). Every release carries its installers for Windows, macOS and Linux, which the release builds on each system and attests with the rest of the release, and an installed app learns of the next release from it and updates itself.

## What a release carries

| Asset | For |
| --- | --- |
| `promptline-X.Y.Z-win-x64.exe` | Windows 10 or newer, 64-bit: the installer, which asks where to install the app for its user |
| `promptline-X.Y.Z-mac-arm64.dmg`, `promptline-X.Y.Z-mac-x64.dmg` | macOS 13 or newer, on Apple silicon and on Intel: the disk image to drag the app from |
| `promptline-X.Y.Z-mac-arm64.zip`, `promptline-X.Y.Z-mac-x64.zip` | macOS: the app from which an installed one updates |
| `promptline-X.Y.Z-linux-x86_64.AppImage` | Linux on an x86-64 processor: the app in one file, to make executable and start |
| `latest.yml`, `latest-mac.yml`, `latest-linux.yml` and the `.blockmap` files | the installed app: which version is the latest, its files and their checksums, and the blocks that an update downloads |

The SBOMs, the licenses of the third-party components and the signed provenance of SLSA Build Level 3 come with every asset, as [SECURITY.md](https://github.com/Dennis-Otto/promptline/blob/main/SECURITY.md#verify-a-release) shows: `gh attestation verify` checks each installer before you start it.

A beta, such as `2.0.0-beta.1`, carries its installers as well; it is marked as a prerelease, so an installed app takes it only when its code allows prereleases (`autoUpdater.allowPrerelease`).

## The same build again

`npm run build` writes the same bytes for the same commit, in every file of `dist/`, the built app that the installers pack with the few packages that it loads as they are, such as pdf.js and the updater, the sample project in both languages, `dist/examples/Promptline.promptline` and `Promptline.de.promptline`, included: its entries carry the time of `SOURCE_DATE_EPOCH`, else of the commit, never of the build, as a test of `test/sample.test.ts` checks in two time zones a day apart. The installers themselves have not been compared byte for byte.

## Versions and your files

From 1.0.0 on, the version says what a release changes, as [Semantic Versioning](https://semver.org) asks: a patch fixes, a minor version adds, and only a major version takes something away or changes how you work with the app.

- **Your projects stay readable.** Each project file names the format of its document. A newer Promptline opens the files of every older format, raised step by step to its own, as `src/shared/document/migrations.ts` does and the fixtures in `test/fixtures/formats` prove, and saves them in its own. A file of a newer format than the app knows is refused with a message that a newer Promptline reads it; the file stays as it is.
- **Experimental is marked.** A feature that has not run on a real device yet carries a flask and the word *Experimental*, and may still change in a minor version. [xTool devices](xtool-devices.md#a-checklist-for-the-first-tests) leads you through a test of each on your own device, after which its mark is gone there.

## How an installed app updates

An installed app looks for a newer release with [electron-updater](https://www.electron.build/docs/features/auto-update/) once it is ready and every six hours, as long as the setting *Check for updates* is on. `src/main/updates.ts` holds the logic; the menu also has *Check for Updates…*.

1. It reads `latest*.yml` of the latest release on GitHub. If there is a newer version, the title bar shows an **Update** button.
2. The button opens a sheet with the notes of the release, which come from its changelog. Nothing downloads until the user clicks *Download and install*.
3. The download shows its progress. The installer is checked against the sha512 in `latest*.yml`.
4. Once it is downloaded, the sheet offers *Restart now*. With *Later*, the update installs when the app quits.
5. If the update fails, the sheet says why and offers the download page of the release.

- **Windows and Linux** update without a signature.
- **macOS** installs an update only into an app signed with a certificate of Apple, which needs the Apple Developer Program. Until the secrets of a signature are set, the app still finds the update and shows its notes. The install fails with an error about the signature, and the sheet offers the download page, where the user gets the new `.dmg`.

## Open an unsigned installer

The installers carry no signature of Microsoft or Apple yet, so the system asks before it opens one from the internet:

- **Windows** warns of an unsigned installer from an unknown publisher with *Windows protected your PC*: *More info*, then *Run anyway*.
- **macOS** opens no unsigned app by a double click. Try it once, then allow it under *System Settings → Privacy & Security* with *Open Anyway*; up to macOS 14, a right click on the app and *Open* does it too. A disk image downloaded with a browser may be marked as damaged; `xattr -dr com.apple.quarantine "/Applications/Promptline.app"` removes the mark.
- **Linux:** `chmod +x promptline-*.AppImage`, then start it. An AppImage needs FUSE 2, which Ubuntu lacks from 22.04 on: `sudo apt install libfuse2t64`, on Ubuntu 22.04 `sudo apt install libfuse2`.

## Try the installers once

This is for those who change Promptline. The check *installers* of every pull request builds the installers on Windows, macOS and Linux and starts the installed app there; its run keeps them for a week as artifacts. On your machine, `bash scripts/build-installers.sh` builds those of its own system into `release/installers`, and `node scripts/e2e-app.mjs --installed` starts the app that it unpacked.

## Sign the installers later

The installers are unsigned until the secrets of a signature exist: electron-builder signs when it finds them in its environment. To sign, a later release of the blueprint passes them to the build of the installers from the environment `signing`:

- **macOS:** a certificate *Developer ID Application* of the [Apple Developer Program](https://developer.apple.com/programs/) as a `.p12` in base64 (`CSC_LINK`) with its password (`CSC_KEY_PASSWORD`), and for the notarization by Apple `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID`.
- **Windows:** a certificate of code signing, which today lives in a hardware module or a service such as [Azure Artifact Signing](https://learn.microsoft.com/azure/artifact-signing/), with the settings of `win.azureSignOptions` in `electron-builder.yml`.

## When the build of a release fails

The release stays a draft with its signed tag until each installer is built and attested, and the PR coach explains the failed job *installers of the release*. Re-run the failed jobs when GitHub or npm had a hiccup; otherwise fix the build in a pull request with a `fix:` title, whose check *installers* builds them first, and delete the old draft once the fix is out with `gh release delete vX.Y.Z --yes`, which keeps the tag.
