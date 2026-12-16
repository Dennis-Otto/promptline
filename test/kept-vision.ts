/**
 * The laser's vision for its tests: the camera's own onBed and straightened, which keep
 * what they made for the same photo and arguments in the process of a test file and give
 * a copy of it again, and the camera's own detail photo, which makes its photos straight
 * by them. The same photo of the same bed always comes out the same, and the
 * tests of the laser take many such, each with a laser of its own: the material on a
 * photo of the whole bed takes seconds where the tests count every step of it. Each
 * photo that a test file sees first still goes through the camera's own code.
 */
import { createHash } from "node:crypto";
import { VISION, type Vision } from "../src/main/x1/laser.ts";
import { onBed } from "../src/shared/camera/found.ts";
import { type Rgba, straightened } from "../src/shared/camera/lens.ts";
import { laidPhoto } from "../src/shared/camera/mosaic.ts";

/** Whether an argument is a photo, whose pixels go into the key as bytes. */
const isPhoto = (value: unknown): value is Rgba =>
  typeof value === "object" &&
  value !== null &&
  (value as Rgba).data instanceof Uint8ClampedArray;

/** A key of a call: its function's name, the bytes of each photo and the rest as JSON. */
function keyOf(name: string, args: readonly unknown[]): string {
  const hash = createHash("sha256").update(name);
  for (const arg of args) {
    if (isPhoto(arg)) {
      hash.update(`\nphoto ${arg.width} × ${arg.height}\n`).update(arg.data);
    } else {
      hash.update(`\n${JSON.stringify(arg) ?? "nothing"}`);
    }
  }
  return hash.digest("hex");
}

/** What each call made, by its key. */
const made = new Map<string, unknown>();

/** What a call makes, made once for its key, and a copy of it each time, so that none is shared. */
function kept<T>(
  name: string,
  args: readonly unknown[],
  make: () => T,
  copy: (value: T) => T,
): T {
  const key = keyOf(name, args);
  if (!made.has(key)) {
    made.set(key, make());
  }
  return copy(made.get(key) as T);
}

/** A photo made straight, given as it came out the first time. */
const keptStraightened = (...args: Parameters<typeof straightened>): Rgba =>
  kept(
    "straightened",
    args,
    () => straightened(...args),
    (image) => ({ ...image, data: image.data.slice() }),
  );

/** The camera's vision, each photo seen again given as it came out the first time. */
export const keptVision: Vision = {
  onBed: (...args) =>
    kept(
      "onBed",
      args,
      () => onBed(...args),
      (found) => structuredClone(found),
    ),
  straightened: keptStraightened,
  laid: (ask) => laidPhoto(ask, keptStraightened),
  fit: VISION.fit,
  image: VISION.image,
};
