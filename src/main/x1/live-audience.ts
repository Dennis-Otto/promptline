/**
 * Who watches the X1's live video: the window, and the phones whose page shows it or
 * holds it in picture-in-picture. The video runs while any of them watches and stops
 * when the last one goes. The X1 sends one camera at a time to Promptline, so the camera
 * is everyone's: the last one chosen, in the window or on a phone, is the one that all
 * of them see. The window's wish also says the thickness that the picture lies straight
 * at on the canvas, which the phones, showing the whole picture, don't need.
 */
import type { BedCamera } from "../../shared/document/bed.ts";
import type { LiveStatus } from "../../shared/live.ts";
import type { LiveVideo, LiveWish } from "./live.ts";

/** The thickness that the video lies at while only phones watch it, in mm. */
export const PHONE_THICKNESS = 3;

export class LiveAudience {
  #window: LiveWish | null = null;
  #phones = false;
  #camera: BedCamera = "far";
  #thickness = PHONE_THICKNESS;
  #height: number | undefined;

  private readonly video: Pick<
    LiveVideo,
    "want" | "watch" | "status" | "onStatus" | "end"
  >;

  constructor(
    video: Pick<LiveVideo, "want" | "watch" | "status" | "onStatus" | "end">,
  ) {
    this.video = video;
  }

  /** The camera that everyone watches, or will once the video runs. */
  get camera(): BedCamera {
    return this.#camera;
  }

  get status(): LiveStatus {
    return this.video.status;
  }

  onStatus(listener: (status: LiveStatus) => void): () => void {
    return this.video.onStatus(listener);
  }

  watch(send: Parameters<LiveVideo["watch"]>[0]): () => void {
    return this.video.watch(send);
  }

  /**
   * What the window wants to watch, or null for nothing, with `again` for the user's
   * "Try again": its camera becomes everyone's.
   */
  want(wish: LiveWish | null, again = false): Promise<LiveStatus> {
    this.#window = wish;
    if (wish) {
      this.#camera = wish.camera;
      this.#thickness = wish.thickness;
      this.#height = wish.height;
    }
    return this.#apply(again);
  }

  /**
   * Whether a phone watches; the camera that a phone chose, which becomes everyone's;
   * `again` for "Try again" on a phone.
   */
  phones(on: boolean, camera?: BedCamera, again = false): Promise<LiveStatus> {
    this.#phones = on;
    if (camera) {
      this.#camera = camera;
    }
    return this.#apply(again);
  }

  /** The video that everyone together wants, or null where nobody watches. */
  wanted(): LiveWish | null {
    return this.#window || this.#phones
      ? {
          camera: this.#camera,
          thickness: this.#window?.thickness ?? this.#thickness,
          height: this.#window ? this.#window.height : this.#height,
        }
      : null;
  }

  /** Ends the video for everyone, as the app quits. */
  end(): void {
    this.#window = null;
    this.#phones = false;
    this.video.end();
  }

  #apply(again: boolean): Promise<LiveStatus> {
    return this.video.want(this.wanted(), again);
  }
}
