import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SPEECH_RATE } from "../src/shared/speech/mel.ts";
import {
  cutOf,
  loudness,
  PART_MOST,
  speechIn,
  spokenOf,
} from "../src/shared/speech/sound.ts";
import { soundOf } from "./speech.ts";

const seconds = (samples: number) => samples / SPEECH_RATE;

describe("what of a recording is speech", () => {
  it("measures how loud it is in decibels", () => {
    assert.equal(Math.round(loudness(new Float32Array(100).fill(1))), 0);
    assert.equal(Math.round(loudness(new Float32Array(100).fill(0.1))), -20);
    assert.equal(loudness(new Float32Array(100)), -80);
    assert.equal(loudness(new Float32Array(0)), -80);
  });

  it("finds where someone speaks, with a little around it, and leaves a long pause out", () => {
    const sound = soundOf([1, 0], [2, 0.2], [3, 0], [1, 0.2], [1, 0]);
    const found = speechIn(sound);
    assert.equal(found.length, 2);
    const [first, second] = found as [
      { from: number; to: number },
      { from: number; to: number },
    ];
    assert.ok(seconds(first.from) > 0.6 && seconds(first.from) < 1.1);
    assert.ok(seconds(first.to) > 2.9 && seconds(first.to) < 3.4);
    assert.ok(seconds(second.from) > 5.6 && seconds(second.from) < 6.1);
    const spoken = spokenOf(sound);
    assert.ok(spoken);
    assert.equal(
      spoken.length,
      first.to - first.from + (second.to - second.from),
    );
    assert.equal(spoken[0], sound[first.from]);
    assert.equal(spoken.at(-1), sound[second.to - 1]);
  });

  it("finds nobody in silence, in an even noise, in a click and in nothing", () => {
    assert.equal(spokenOf(new Float32Array(SPEECH_RATE)), null);
    assert.equal(spokenOf(new Float32Array(0)), null);
    const noise = Float32Array.from(
      { length: 3 * SPEECH_RATE },
      (_, at) => 0.1 * Math.sin(at * at),
    );
    assert.equal(spokenOf(noise), null);
    const click = soundOf([1, 0], [1, 0]);
    click.fill(0.9, SPEECH_RATE, SPEECH_RATE + 800);
    assert.equal(spokenOf(click), null);
  });
});

describe("where a long recording is cut", () => {
  it("leaves one whole that Whisper hears at once", () => {
    assert.equal(cutOf(soundOf([PART_MOST, 0.2])), null);
  });

  it("cuts the longer in the last quiet pause that fits", () => {
    const sound = soundOf(
      [8, 0.2],
      [0.6, 0],
      [8, 0.2],
      [0.6, 0],
      [7, 0.2],
      [0.6, 0],
      [9, 0.2],
    );
    const cut = seconds(cutOf(sound) as number);
    assert.ok(cut > 16.6 && cut < 24.9, `${cut}`);
    // In a pause, in which nobody speaks.
    const at = Math.round(cut * SPEECH_RATE);
    assert.ok(loudness(sound.subarray(at - 800, at + 800)) < -50);
  });
});
