/**
 * Tesseract.js in the window: the picture on white at a size that Tesseract reads well,
 * read by a worker of Tesseract.js from the app's own files, its script, its core in
 * WebAssembly with SIMD and the LSTM alone, and the language data that the main process
 * downloaded, kept nowhere else. The page imports it only at the first text read; what
 * it reads, src/renderer/read-text.ts takes, whose tests cover it.
 */
import { createWorker, OEM } from "tesseract.js";
import { dataUrlBytes } from "../../shared/base64.ts";
import { TEXT_LANGUAGES } from "../../shared/document/text-read.ts";
import { canvasFile } from "../canvas-file/index.ts";
import { type Recognized, withItsWorker } from "../read-text.ts";

/** The pixels of the longer side that a picture is read at, at least, as small letters read badly. */
const LEAST_SIDE = 2000;

/** The pixels of the longer side that a picture is read at, at most. */
const MOST_SIDE = 4000;

/** The most that a picture is made larger for Tesseract. */
const MOST_ENLARGED = 4;

/** The picture of src, on white where it is clear, at the size that Tesseract reads it at. */
async function prepared(src: string): Promise<{
  readonly png: Blob;
  readonly width: number;
  readonly height: number;
}> {
  // The bytes of the data URL, as the page may fetch nothing but its own files.
  const bytes = dataUrlBytes(src) as Uint8Array<ArrayBuffer>;
  const picture = await createImageBitmap(new Blob([bytes]));
  const longer = Math.max(picture.width, picture.height, 1);
  const scale =
    longer < LEAST_SIDE
      ? Math.min(MOST_ENLARGED, LEAST_SIDE / longer)
      : Math.min(1, MOST_SIDE / longer);
  const width = Math.max(1, Math.round(picture.width * scale));
  const height = Math.max(1, Math.round(picture.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = "high";
  context.drawImage(picture, 0, 0, width, height);
  picture.close();
  // In a worker: on the page, it would wait until the page rests.
  const png = await canvasFile(canvas, "image/png");
  if (!png) {
    throw new Error("The page made no PNG of the picture.");
  }
  return {
    png: new Blob([png as Uint8Array<ArrayBuffer>]),
    width,
    height,
  };
}

/** The blocks of the text of a picture, as Tesseract.js reads them with the language data of a folder. */
export async function recognize(
  src: string,
  folder: string,
): Promise<Recognized> {
  const { png, width, height } = await prepared(src);
  const here = (file: string) =>
    new URL(`tesseract/${file}`, location.href).href;
  // Without the language data, or where they don't start, Tesseract.js never says that it
  // isn't ready, and throws at the page: the failure of any of its jobs ends the read.
  let fail: (why: unknown) => void = () => {};
  const failed = new Promise<never>((_ready, reject) => {
    fail = (why) => reject(new Error(String(why)));
  });
  const { made, worker } = withItsWorker(window, () =>
    createWorker([...TEXT_LANGUAGES], OEM.LSTM_ONLY, {
      workerPath: here("worker.min.js"),
      corePath: here("tesseract-core-simd-lstm.js"),
      langPath: folder,
      cacheMethod: "none",
      gzip: true,
      workerBlobURL: false,
      errorHandler: fail,
    }),
  );
  try {
    const reader = await Promise.race([made, failed]);
    const { data } = await Promise.race([
      reader.recognize(png, {}, { blocks: true, text: false }),
      failed,
    ]);
    return { blocks: data.blocks, width, height };
  } finally {
    worker?.terminate();
  }
}
