# What the user says to the chat is written here, by Whisper

- Status: accepted
- Date: 2026-12-26

## Context

A design is often easier to say than to type, and the user asked for a dictation in the chat. The words go to an agent that acts on them, so they have to be right, with the terms of the trade, sizes and names. A microphone in an app also asks for trust: nobody should wonder who hears what they say in their workshop. What runs here comes before a service ([decision 0640](0640-what-runs-here-comes-before-a-model-that-the-user-pays-for.md)).

## Options

1. **The dictation of the system,** which Windows and macOS have for any field. It costs nothing to build, but it knows no word of the trade, Linux has none, and the voice typing of Windows is an online service of Microsoft.
2. **The Web Speech API of Chromium.** Electron has no key for the service of Google behind it, and the voice would go there.
3. **A service of an AI provider.** It hears well, but it needs a key, costs money and gets the voice of the user.
4. **Whisper small alone,** in the ONNX Runtime that the window has anyway. It runs everywhere, but it took eleven seconds for a sentence on one thread and wrote *Leser* for *Laser*.
5. **Two Whispers,** the larger where the graphics card runs it, the smaller otherwise.

## Decision

Option 5. Whisper large v3 turbo, in 4 bits with numbers of 16 bits, runs on WebGPU where the graphics card has `shader-f16`; Whisper small in 8 bits runs in WebAssembly on any other computer, and also where the larger one fails twice. OpenAI gives the weights away under the MIT License; both are exports by the makers of Transformers.js, pinned to a revision and checked by SHA-256 as the other models are. As they are large, Promptline asks before it downloads one, with its size, and it downloads only the one that the computer runs.

- **No new package.** The spectrogram, the tokens and the search for the likeliest text are plain functions in `src/shared/speech`, which the tests run without a model. The sessions run in the worker of the other models, and end two minutes after the last dictation, which gives more than 2 GB back.
- **The user stays in charge.** The microphone starts only by the user, shows while it hears, and the text goes into the field, never on to the agent. The recording stays in the memory of the window.
- **Whisper invents text where nobody speaks.** Only stretches of speech reach it, a text that it is unsure of goes, and so do the lines of subtitles that it learned from.
- **Long dictations** are cut in the pauses between the words into parts of at most 29 seconds, the length that Whisper hears at once, and each part goes on from the one before. They are written while the user speaks.
- **Words of the trade** and the texts of the drawing go before each part as if they had been said, so that Whisper writes them as they are written.
- **The phone has no microphone of Promptline.** A browser gives one only to pages over HTTPS, which the page in the home network isn't; the keyboard of the phone dictates there.

## Consequences

On a graphics card of the last years, a sentence stands in the field after a second or two, and a minute of speech about three seconds after its end. On the processor, a sentence takes ten seconds or more and a minute of speech about a minute, as a page without cross-origin isolation has no threads. The app may now hear the microphone: `src/main/microphone.ts` grants it to the page of the window alone, never with a camera, and the installer for macOS says what it is for. Another language of the window needs its words in `src/shared/speech/words.ts` and its place among the languages of Whisper.
