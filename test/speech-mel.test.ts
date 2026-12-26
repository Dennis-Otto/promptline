import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  HEARD_SECONDS,
  logMel,
  MEL_FRAMES,
  melBands,
  SPEECH_RATE,
} from "../src/shared/speech/mel.ts";

/** A tone of so many Hz over some seconds. */
const tone = (hertz: number, seconds: number) =>
  Float32Array.from(
    { length: seconds * SPEECH_RATE },
    (_, at) => 0.5 * Math.sin((2 * Math.PI * hertz * at) / SPEECH_RATE),
  );

/** The band that is loudest in a column of a spectrogram. */
function loudest(mel: Float32Array, bands: number, column: number): number {
  const column_ = Array.from(
    { length: bands },
    (_, band) => mel[band * MEL_FRAMES + column] as number,
  );
  return column_.indexOf(Math.max(...column_));
}

describe("the bands of the spectrogram", () => {
  it("are as many as the model hears, each a triangle of the same area above the one before", () => {
    for (const count of [80, 128]) {
      const bands = melBands(count);
      assert.equal(bands.length, count);
      const starts = bands.map(({ from }) => from);
      assert.deepEqual(
        starts,
        [...starts].sort((a, b) => a - b),
      );
      // The high bands are wide enough for their area in bins of 40 Hz to tell.
      for (const { weights } of bands.slice(-20)) {
        const area = weights.reduce((sum, weight) => sum + weight, 0) * 40;
        assert.ok(Math.abs(area - 1) < 0.03, `${area}`);
      }
    }
  });
});

describe("the spectrogram", () => {
  it("shows a tone in the band of its frequency for as long as it sounds", () => {
    const bands = 80;
    const mel = logMel(tone(1000, 1), bands);
    assert.equal(mel.length, bands * MEL_FRAMES);
    assert.equal(MEL_FRAMES, HEARD_SECONDS * 100);
    // 1,000 Hz is 15 on the scale of mels, whose 80 bands end at 8,000 Hz, 45.2.
    assert.equal(loudest(mel, bands, 50), 26);
    assert.ok(loudest(logMel(tone(3000, 1), bands), bands, 50) > 40);
    const band = mel.subarray(26 * MEL_FRAMES, 27 * MEL_FRAMES);
    const most = Math.max(...band);
    assert.ok(Math.abs((band[10] as number) - most) < 0.05);
    // Silent after the end, at most 8 powers of ten, two of its units, below the loudest.
    assert.ok(Math.abs(most - (band[150] as number) - 2) < 1e-6);
    assert.equal(band[150], band[2999]);
  });

  it("hears 30 seconds at most, and nothing in silence", () => {
    const long = logMel(tone(500, 31), 80);
    assert.equal(long.length, 80 * MEL_FRAMES);
    assert.ok(new Set(logMel(new Float32Array(0), 80)).size === 1);
    assert.deepEqual([...new Set(logMel(new Float32Array(1600), 128))], [-1.5]);
  });
});
