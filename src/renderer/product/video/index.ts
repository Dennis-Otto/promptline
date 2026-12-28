/**
 * The encoder of the videos of product pictures: each frame of the canvas encoded with
 * its time in the page, whose frames src/shared/solid/video.ts makes into a WebM or an
 * MP4. It needs the page, as the e2e test covers it.
 */
import { VIDEO_FPS } from "../../../shared/solid/product.ts";
import {
  type EncodedFrame,
  KEY_EVERY,
  mp4Of,
  VIDEO_CODECS,
  webmOf,
} from "../../../shared/solid/video.ts";

/** Makes a video of the frames of a canvas, one after another, and gives its file. */
export interface VideoMaker {
  /** Encodes the canvas as the frame of a place, at its time in the video. */
  readonly add: (canvas: HTMLCanvasElement, at: number) => Promise<void>;
  /** The file of the video of so many frames, once each is encoded. */
  readonly done: (frames: number) => Promise<Uint8Array>;
  /** Lets the encoder go, where the video stopped half way. */
  readonly close: () => void;
}

/** How many frames may wait for the encoder, so that a long video doesn't fill the memory. */
const ENCODE_QUEUE = 4;

/**
 * The maker of a video in a format, by the first of its codecs that the encoder of this
 * page takes (WebCodecs); null for none. Each frame carries its time, so that the video
 * comes out the same however fast the page draws, and whether anybody sees the window:
 * a MediaRecorder, which takes the frames as they play, got none while nobody was at
 * the computer, as Windows then hands the page no frames to show.
 */
export async function videoMaker(
  format: "webm" | "mp4",
  width: number,
  height: number,
): Promise<VideoMaker | null> {
  if (typeof VideoEncoder === "undefined") {
    return null;
  }
  for (const codec of VIDEO_CODECS[format]) {
    const config: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate: Math.min(
        40_000_000,
        Math.round(width * height * VIDEO_FPS * 0.15),
      ),
      framerate: VIDEO_FPS,
      ...(format === "mp4" ? { avc: { format: "avc" as const } } : {}),
    };
    const { supported } = await VideoEncoder.isConfigSupported(config).catch(
      () => ({ supported: false }),
    );
    if (!supported) {
      continue;
    }
    const frames: EncodedFrame[] = [];
    // The parameter sets of H.264, which an MP4 keeps apart from the frames.
    let description: Uint8Array | null = null;
    // Why the encoder stopped, which its next call says only as its state.
    let stopped: DOMException | null = null;
    const encoder = new VideoEncoder({
      output: (chunk, metadata) => {
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        frames.push({
          data,
          timestamp: chunk.timestamp,
          key: chunk.type === "key",
        });
        const made = metadata?.decoderConfig?.description;
        if (made) {
          description = ArrayBuffer.isView(made)
            ? new Uint8Array(
                made.buffer,
                made.byteOffset,
                made.byteLength,
              ).slice()
            : new Uint8Array(made).slice();
        }
      },
      error: (error) => {
        stopped = error;
      },
    });
    encoder.configure(config);
    const close = () => {
      if (encoder.state !== "closed") {
        encoder.close();
      }
    };
    return {
      add: async (canvas, at) => {
        while (encoder.encodeQueueSize > ENCODE_QUEUE) {
          await new Promise((resolve) =>
            encoder.addEventListener("dequeue", resolve, { once: true }),
          );
        }
        if (stopped) {
          throw stopped;
        }
        const frame = new VideoFrame(canvas, {
          timestamp: Math.round((at * 1e6) / VIDEO_FPS),
          duration: Math.round(1e6 / VIDEO_FPS),
        });
        encoder.encode(frame, { keyFrame: at % KEY_EVERY === 0 });
        frame.close();
      },
      done: async (count) => {
        await encoder.flush().catch((error: unknown) => {
          throw stopped ?? error;
        });
        close();
        const track = {
          width,
          height,
          duration: Math.round((count * 1e6) / VIDEO_FPS),
        };
        if (frames.length !== count) {
          throw new Error(
            `the encoder made ${frames.length} of the ${count} frames of the video`,
          );
        }
        if (format === "webm") {
          return webmOf(
            frames,
            codec.startsWith("vp09") ? "vp9" : "vp8",
            track,
          );
        }
        if (!description) {
          throw new Error("the encoder gave no parameter sets of the MP4");
        }
        return mp4Of(frames, description, track);
      },
      close,
    };
  }
  return null;
}
