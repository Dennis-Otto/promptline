/**
 * Fakes for the tests of the link to SolidCraft: a small box of 3 mm parts as the plates
 * hold it, a link that answers as SolidCraft does and records what it was asked, and a
 * codec of pictures that stands in for Electron's nativeImage.
 */
import { strToU8, zipSync } from "fflate";
import {
  SolidcraftError,
  type SolidcraftReply,
} from "../src/main/solidcraft/link.ts";
import type { ViewCodec, ViewImage } from "../src/main/solidcraft/views.ts";
import type { Assembly } from "../src/shared/document/assembly.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";

/** A PNG of one pixel, as a data URL. */
export const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAwS2OUAAAAABJRU5ErkJggg==";

/** A JPEG as a data URL, which only its kind matters for. */
export const JPEG = "data:image/jpeg;base64,/9j/4AAQ";

/** A picture of a kind that SolidCraft doesn't take. */
export const WEBP = "data:image/webp;base64,UklGRg==";

export function rect(
  id: string,
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
): DrawObject {
  return {
    id,
    kind: "rect",
    name,
    transform: [1, 0, 0, 1, x, y],
    style: DEFAULT_STYLE,
    process: null,
    width,
    height,
    cornerRadius: 0,
  };
}

function circle(id: string, x: number, y: number, radius: number): DrawObject {
  return {
    id,
    kind: "ellipse",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: DEFAULT_STYLE,
    process: null,
    radiusX: radius,
    radiusY: radius,
  };
}

function picture(
  id: string,
  src: string,
  x: number,
  y: number,
  size: number,
): DrawObject {
  return {
    id,
    kind: "image",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: DEFAULT_STYLE,
    process: null,
    width: size,
    height: size,
    src,
  };
}

/**
 * A box of 100 × 60 × 40 mm of 3 mm wood, as one plate of 300 × 200 mm holds it: its
 * bottom and its lid of 100 × 60, the lid with two holes for a hinge, and its front of
 * 100 × 40 with a mark, a PNG, a JPEG and a picture that SolidCraft can't take on it.
 */
export function boxDocument(): Document {
  return {
    ...createDocument({ width: 300, height: 200 }),
    layers: [
      {
        id: "cut",
        name: "Cut",
        visible: true,
        locked: false,
        process: "cut",
        objects: ["bottom", "lid", "front", "hinge-1", "hinge-2"],
      },
      {
        id: "engrave",
        name: "Engrave",
        visible: true,
        locked: false,
        process: "engrave-vector",
        objects: ["mark", "photo", "snap", "odd"],
      },
    ],
    objects: {
      bottom: rect("bottom", "Bottom", 10, 10, 100, 60),
      lid: rect("lid", "Lid", 120, 10, 100, 60),
      "hinge-1": circle("hinge-1", 125, 15, 2),
      "hinge-2": circle("hinge-2", 215, 15, 2),
      front: rect("front", "Front", 10, 100, 100, 40),
      mark: rect("mark", "Mark", 20, 110, 10, 10),
      photo: picture("photo", PNG, 40, 110, 10),
      snap: picture("snap", JPEG, 60, 110, 10),
      odd: picture("odd", WEBP, 80, 110, 10),
    },
    material: { id: "plywood-3", name: "Plywood 3 mm" },
  };
}

/** The box assembled: its bottom on the floor, its front standing, its lid on top. */
export const BOX_PARTS: Assembly["parts"] = {
  bottom: { at: [0, 60, 3], facing: "up", turn: 0 },
  front: { at: [0, 0, 43], facing: "front", turn: 0 },
  lid: { at: [0, 60, 46], facing: "up", turn: 0 },
};

/** The box with its parts placed and a lid that opens on a hinge by 110°, or other joints, or none. */
export function assembledBox(
  joints: Assembly["joints"] | null = LID_JOINT,
): Document {
  return {
    ...boxDocument(),
    assembly: { parts: BOX_PARTS, ...(joints ? { joints } : {}) },
  };
}

/** The hinge of the lid, along its back edge. */
export const LID_JOINT: NonNullable<Assembly["joints"]> = {
  Lid: {
    kind: "hinge",
    part: "lid",
    base: null,
    from: [100, 58, 44.5],
    to: [0, 58, 44.5],
    min: 0,
    max: 110,
  },
};

/** A design file of SolidCraft that keeps some pictures, as a zip with its document.json. */
export function designZip(canvases: readonly unknown[] = []): Uint8Array {
  // At a time of its own: one of the clock changes its bytes every two seconds, as if
  // the user had saved the design again between two looks at it.
  return zipSync(
    { "document.json": strToU8(JSON.stringify({ canvases })) },
    { mtime: new Date(2026, 0, 1) },
  );
}

/** What a fake of SolidCraft answers a step, or throws. */
export type Answer = (
  args: Readonly<Record<string, unknown>>,
) => unknown | Promise<unknown>;

/** A step that the fake link was asked: a tool, or a command by its id. */
export interface Asked {
  readonly tool: string;
  readonly args: Readonly<Record<string, unknown>>;
}

/**
 * A link to SolidCraft that answers as SolidCraft does and records each call: a tool by
 * its name, and a command (call_command) by its id. An answer gives the data of the
 * reply, or a reply with pictures; one that throws makes SolidCraft refuse the step with
 * its words, as the link tells a refusal.
 */
export function fakeLink(
  answers: Readonly<Record<string, Answer>> = {},
  status = { installed: true, running: true },
) {
  const asked: Asked[] = [];
  const reply = async (
    key: string,
    args: Readonly<Record<string, unknown>>,
  ): Promise<SolidcraftReply> => {
    const answer = answers[key];
    let data: unknown;
    try {
      data = answer ? await answer(args) : null;
    } catch (error) {
      throw error instanceof SolidcraftError
        ? error
        : new SolidcraftError("failed", (error as Error).message);
    }
    return data !== null &&
      typeof data === "object" &&
      "pictures" in (data as object)
      ? {
          text: "",
          data: null,
          ...(data as { pictures: readonly Uint8Array[] }),
        }
      : { text: "", data, pictures: [] };
  };
  const link = {
    status: async () => status,
    call: async (
      tool: string,
      args: Readonly<Record<string, unknown>> = {},
    ): Promise<SolidcraftReply> => {
      asked.push({ tool, args });
      return reply(tool, args);
    },
    command: async (
      id: string,
      params: Readonly<Record<string, unknown>> = {},
    ): Promise<SolidcraftReply> => {
      asked.push({ tool: id, args: params });
      return reply(id, params);
    },
  };
  /** The names of the steps asked, in order. */
  const names = () => asked.map((each) => each.tool);
  return { link, asked, names };
}

/** A tab of the fake SolidCraft with tabs: its id, its file once saved, whether changed since, whether in front. */
export interface FakeTab {
  readonly document_id: string;
  path: string | null;
  dirty: boolean;
  active: boolean;
}

/** The steps that only read a design or the tabs; any other marks the design in front changed. */
const READING =
  /^(?:document\.|file\.|doc\.|inspect\.|model\.|joint\.sweep$|screenshot$|agent_cursor$)/;

/**
 * A link to SolidCraft that keeps its tabs as SolidCraft does: file.new opens a new tab
 * in front, document.activate brings one to the front, document.close closes one, whose
 * neighbour then shows, file.save gives the tab in front its file and marks it saved,
 * document.list lists them all, and selection.delete says what went; a tab that it
 * doesn't have is refused. Any step that changes the design in front marks it changed
 * until it is saved, a view too, which moves the camera and hides parts though it puts
 * all back, as decision 0384 says. An answer given for one of these comes after what the
 * tabs do, and gives the reply or throws; the others come from those given, as fakeLink
 * takes them. A test marks a tab changed by the user itself.
 */
export function tabbedLink(answers: Readonly<Record<string, Answer>> = {}) {
  const tabs: FakeTab[] = [];
  let opened = 0;
  const front = () => tabs.find((tab) => tab.active);
  const at = (args: Readonly<Record<string, unknown>>) => {
    const found = tabs.findIndex((tab) => tab.document_id === args.document_id);
    if (found < 0) {
      throw new Error(`No tab ${String(args.document_id)}.`);
    }
    return found;
  };
  const show = (shown: FakeTab | undefined) => {
    for (const tab of tabs) {
      tab.active = tab === shown;
    }
  };
  const own: Record<string, Answer> = {
    "document.list": () => ({
      documents: tabs.map((tab) => ({ ...tab })),
    }),
    "file.new": () => {
      opened += 1;
      tabs.push({
        document_id: `tab-${opened}`,
        path: null,
        dirty: false,
        active: true,
      });
      show(tabs.at(-1));
      return {};
    },
    "document.activate": (args) => {
      show(tabs[at(args)]);
      return {};
    },
    "document.close": (args) => {
      const [closed] = tabs.splice(at(args), 1);
      if (closed?.active) {
        show(tabs.at(-1));
      }
      return {};
    },
    // What it took away, what it couldn't, and what it didn't find, as it lists them.
    "selection.delete": (args) => ({
      deleted: [args.canvases ?? [], args.components ?? []].flat(),
      deleted_joints: args.joints ?? [],
      would_fail: [],
      skipped: [],
    }),
    "file.save": (args) => {
      const tab = front() as FakeTab;
      tab.path = args.path as string;
      tab.dirty = false;
      return {};
    },
  };
  const handled: Record<string, Answer> = { ...own };
  for (const [key, answer] of Object.entries(answers)) {
    const tabbed = own[key];
    handled[key] = tabbed
      ? async (args) => {
          await tabbed(args);
          return answer(args);
        }
      : answer;
  }
  const fake = fakeLink(handled);
  /** Marks the design in front changed once a step changed it. */
  const changing = (step: string) => {
    const tab = front();
    if (tab && !READING.test(step)) {
      tab.dirty = true;
    }
  };
  const link: typeof fake.link = {
    ...fake.link,
    call: async (tool, args) => {
      const reply = await fake.link.call(tool, args);
      changing(tool);
      return reply;
    },
    command: async (id, params) => {
      const reply = await fake.link.command(id, params);
      changing(id);
      return reply;
    },
  };
  return { ...fake, link, tabs };
}

/** A picture of the fake codec: its size and its pixels, blue, green, red and alpha. */
export class FakeImage implements ViewImage {
  readonly width: number;
  readonly height: number;
  readonly pixels: Buffer;
  /** What was done to it: crops and resizes, in order. */
  readonly made: string[];

  constructor(width: number, height: number, pixels: Buffer, made: string[]) {
    this.width = width;
    this.height = height;
    this.pixels = pixels;
    this.made = made;
  }

  getSize() {
    return { width: this.width, height: this.height };
  }

  toBitmap() {
    return Buffer.from(this.pixels);
  }

  crop(rect: { x: number; y: number; width: number; height: number }) {
    const pixels = Buffer.alloc(rect.width * rect.height * 4);
    for (let y = 0; y < rect.height; y += 1) {
      this.pixels.copy(
        pixels,
        y * rect.width * 4,
        ((rect.y + y) * this.width + rect.x) * 4,
        ((rect.y + y) * this.width + rect.x + rect.width) * 4,
      );
    }
    return new FakeImage(rect.width, rect.height, pixels, [
      ...this.made,
      `crop ${rect.x},${rect.y} ${rect.width}x${rect.height}`,
    ]);
  }

  resize(options: { width: number; height: number }) {
    // The nearest pixel, as small pictures need no more.
    const pixels = Buffer.alloc(options.width * options.height * 4);
    for (let y = 0; y < options.height; y += 1) {
      for (let x = 0; x < options.width; x += 1) {
        const from =
          (Math.floor((y * this.height) / options.height) * this.width +
            Math.floor((x * this.width) / options.width)) *
          4;
        this.pixels.copy(pixels, (y * options.width + x) * 4, from, from + 4);
      }
    }
    return new FakeImage(options.width, options.height, pixels, [
      ...this.made,
      `resize ${options.width}x${options.height}`,
    ]);
  }

  /** A "JPEG" that says what was made of the picture, so that a test reads it back. */
  toJPEG(quality: number) {
    return Buffer.from(
      JSON.stringify({
        quality,
        width: this.width,
        height: this.height,
        made: this.made,
      }),
    );
  }
}

/**
 * A picture of SolidCraft's window as the fake codec reads it: "width x height" and
 * the boxes of the model, each with its colour, over a grey window.
 */
export function windowShot(
  width: number,
  height: number,
  boxes: readonly {
    x: number;
    y: number;
    width: number;
    height: number;
    bgr?: readonly [number, number, number];
  }[] = [],
): Uint8Array {
  return strToU8(JSON.stringify({ width, height, boxes }));
}

/** The codec of the fake pictures, which draws each shot of windowShot. */
export const fakeCodec: ViewCodec & { read: number } = {
  read: 0,
  createFromBuffer(buffer: Buffer): ViewImage {
    fakeCodec.read += 1;
    const { width, height, boxes } = JSON.parse(buffer.toString("utf8")) as {
      width: number;
      height: number;
      boxes: {
        x: number;
        y: number;
        width: number;
        height: number;
        bgr?: [number, number, number];
      }[];
    };
    const pixels = Buffer.alloc(width * height * 4);
    for (let at = 0; at < width * height; at += 1) {
      pixels.set([200, 200, 200, 255], at * 4);
    }
    for (const box of boxes) {
      for (let y = box.y; y < box.y + box.height; y += 1) {
        for (let x = box.x; x < box.x + box.width; x += 1) {
          pixels.set([...(box.bgr ?? [40, 90, 160]), 255], (y * width + x) * 4);
        }
      }
    }
    return new FakeImage(width, height, pixels, []);
  },
  createFromBitmap(buffer: Buffer, size: { width: number; height: number }) {
    return new FakeImage(size.width, size.height, Buffer.from(buffer), [
      "outlined",
    ]);
  },
};
