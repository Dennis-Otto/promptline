/**
 * A project of Atomm as Promptline reads it for the agent: its texts, steps, settings
 * of the machine, files and comments from the API of Atomm's community, its pictures
 * from Atomm's hosts of pictures as JPEGs, and one of its files downloaded, from the
 * links that the API gives the user signed in. Everything that comes from Atomm is the
 * data of others: each request has a time limit and each answer a size, a project of
 * xTool Studio is a zip whose files may unpack to no more than MAX_UNPACKED, and no
 * request carries anything of the user, no cookie and nothing but the token of the
 * user's own sign-in at Atomm where a file is downloaded.
 */
import { unzipSync } from "fflate";
import { cutText } from "../shared/cut-text.ts";
import { DocumentError } from "../shared/document/model.ts";
import { MAX_XS } from "../shared/document/xs-import.ts";
import {
  ATOMM_API,
  type AtommLink,
  atommAddress,
  pictureAddress,
} from "./atomm.ts";
import { bytesOf, pageText } from "./links.ts";

/** What a request to Atomm takes: its time limit, its headers, no redirect and no cookie. */
export interface AtommInit {
  readonly signal: AbortSignal;
  readonly headers: Readonly<Record<string, string>>;
  readonly redirect: "error";
  readonly credentials: "omit";
}

/** What loads an address of Atomm: Electron's net.fetch, or a fake in the tests. */
export type AtommFetch = (url: string, init: AtommInit) => Promise<Response>;

/**
 * Atomm as the tools reach it: its addresses, the user's own sign-in in a window of
 * Promptline, and the files of the chat that its downloads become.
 */
export interface AtommHost {
  readonly fetch: AtommFetch;
  /** The token of the user's sign-in at Atomm, from the window of Atomm's cookies; null where there is none. */
  token(): Promise<string | null>;
  /**
   * Opens a page of Atomm in Promptline's window of Atomm, where the user signs in
   * themselves: the token once they did, null where they closed the window first.
   */
  signIn(page: string): Promise<string | null>;
  /** Keeps a file downloaded from Atomm as a file of the chat, which the tools of files take: its path. */
  keepFile(bytes: Uint8Array, name: string): string;
}

/** How long a request to Atomm may take, in ms, and the download of a file. */
export const ATOMM_TIMEOUT = 20_000;
export const DOWNLOAD_TIMEOUT = 180_000;

/** The largest answer of the API, a picture and a file of a project, in bytes. */
export const MAX_ANSWER = 8 * 1024 * 1024;
export const MAX_PICTURE_BYTES = 8 * 1024 * 1024;
export const MAX_FILE = MAX_XS;

/** How much the files of a zip may unpack to, in bytes, and how many it may hold. */
export const MAX_UNPACKED = 512 * 1024 * 1024;
export const MAX_ENTRIES = 20_000;

/** The most pictures of a project that Promptline loads, and of comments it reads. */
export const MOST_PICTURES = 12;
export const MOST_COMMENTS = 50;

/** The most characters of a text, of a step, of a comment, and of all comments. */
const MOST_TEXT = 20_000;
const MOST_STEP = 4_000;
const MOST_COMMENT = 1_500;
const MOST_COMMENTS_TEXT = 20_000;
/** The most steps, settings and replies of a comment that a project gives. */
const MOST_STEPS = 40;
const MOST_SETTINGS = 40;
const MOST_REPLIES = 10;

/** How Promptline names itself to Atomm, as a program rather than a browser. */
const AGENT = "Mozilla/5.0 (compatible; Promptline)";

/** The processes that Atomm's older settings name by their numbers, as its pages name them. */
const PROCESSES: Readonly<Record<number, string>> = {
  60: "cut",
  61: "score",
  62: "engrave (fill)",
  63: "engrave (picture)",
  64: "knife cut",
};

/** The tool that takes a file of a project by its ending; none for the others. */
const TAKEN: Readonly<Record<string, AtommTool>> = {
  xs: "import_xs",
  xcs: "import_xs",
  svg: "import_svg",
  pdf: "import_pdf",
  ai: "import_pdf",
  png: "add_picture",
  jpg: "add_picture",
  jpeg: "add_picture",
};

export type AtommTool =
  "import_xs" | "import_svg" | "import_pdf" | "add_picture";

type Json = Readonly<Record<string, unknown>>;

/** A value as an object of JSON; an empty one for anything else. */
function record(value: unknown): Json {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Json)
    : {};
}

/** A value as a list; an empty one for anything else. */
function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

/** A text that isn't empty, at most `most` characters, or undefined. */
function words(value: unknown, most = 200): string | undefined {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > most ? `${cutText(trimmed, most)} […]` : trimmed;
}

/** A finite number, or undefined. */
function amount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

/** A text of HTML as a reader sees it, a plain text as it is, at most `most` characters. */
function plain(value: unknown, most: number): string | undefined {
  const given = typeof value === "string" ? value : "";
  return words(
    /<\/?[a-z][^>]*>/i.test(given) ? pageText(given).text : given,
    most,
  );
}

/** The last second that is a day of a year of four digits. */
const LAST_SECOND = Date.UTC(9999, 11, 31) / 1000;

/** A day of seconds since 1970, as YYYY-MM-DD; undefined for none, or one that no calendar has. */
function day(value: unknown): string | undefined {
  const seconds = amount(value);
  return seconds && seconds > 0 && seconds <= LAST_SECOND
    ? new Date(seconds * 1000).toISOString().slice(0, 10)
    : undefined;
}

/** An object without the fields that have no value. */
function given<T extends object>(
  fields: T,
): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as { [K in keyof T]?: Exclude<T[K], undefined> };
}

/** Texts without the empty ones, each once. */
function distinct(values: readonly unknown[], most = 200): string[] {
  return [
    ...new Set(
      values.flatMap((value) => {
        const text = words(value, most);
        return text ? [text] : [];
      }),
    ),
  ];
}

/** The ending of a file's name, in small letters. */
function endingOf(name: string): string {
  return /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";
}

/**
 * The bytes of an address of Atomm, in time and at most `most` of them; a
 * DocumentError that says why not, as the agent tells the user.
 */
async function loaded(
  fetcher: AtommFetch,
  url: string,
  most: number,
  headers: Readonly<Record<string, string>> = {},
  timeout: number = ATOMM_TIMEOUT,
): Promise<Uint8Array> {
  let bytes: Uint8Array | null;
  try {
    const response = await fetcher(url, {
      signal: AbortSignal.timeout(timeout),
      headers: { "User-Agent": AGENT, ...headers },
      redirect: "error",
      credentials: "omit",
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new DocumentError(
        response.status === 429
          ? "Atomm asks Promptline to wait, as it had too many requests: try again in a while."
          : `Atomm answered ${response.status}.`,
      );
    }
    const declared = Number(response.headers.get("content-length"));
    if (declared > most) {
      await response.body?.cancel();
      bytes = null;
    } else {
      bytes = await bytesOf(response, most);
    }
  } catch (error) {
    if (error instanceof DocumentError) {
      throw error;
    }
    throw new DocumentError(
      error instanceof Error && error.name === "TimeoutError"
        ? `Atomm didn't answer within ${timeout / 1000} s.`
        : `Atomm couldn't be reached: ${error instanceof Error ? error.message : String(error)}.`,
    );
  }
  if (!bytes) {
    throw new DocumentError(
      `It is larger than the ${Math.round(most / 1024 / 1024)} MB that Promptline loads.`,
    );
  }
  return bytes;
}

/** The data of an answer of Atomm's API; a DocumentError where it has none. */
async function asked(
  fetcher: AtommFetch,
  path: string,
  token: string | null,
): Promise<unknown> {
  const bytes = await loaded(
    fetcher,
    `${ATOMM_API}${path}`,
    MAX_ANSWER,
    token ? { utoken: token } : {},
  );
  let answer: Json;
  try {
    answer = record(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    throw new DocumentError("Atomm answered with something other than JSON.");
  }
  if (answer.code !== 0) {
    throw new DocumentError(
      `Atomm has no such project, or keeps it private${words(answer.message) ? ` (${words(answer.message)})` : ""}.`,
    );
  }
  return answer.data;
}

/** A file of a project, as Atomm lists it. */
export interface AtommFile {
  readonly name: string;
  readonly size: number;
  /** The tool that takes it, or null for a file that Promptline takes none of. */
  readonly tool: AtommTool | null;
  /** The link that downloads it, signed for a while; null where Atomm gives the user none. */
  readonly url: string | null;
  /** Whether Atomm keeps it encrypted, for xTool Studio alone. */
  readonly encrypted: boolean;
}

/** What a project's settings of the machine give: the numbers of a layer or a step. */
export interface AtommSetting {
  readonly file?: string;
  readonly device?: string;
  readonly laser?: string;
  readonly process?: string;
  readonly power?: number;
  readonly speed?: number;
  readonly passes?: number;
  readonly dpi?: number;
  readonly lines?: number;
  readonly dither?: string;
  readonly material?: string;
  readonly note?: string;
}

/** A setting as Atomm keeps it, in its older or its newer form. */
function settingOf(raw: unknown, file?: string): AtommSetting {
  const setting = record(raw);
  const parameter = record(setting.parameter);
  return given({
    file,
    device: words(setting.deviceName) ?? words(setting.deviceId),
    laser: words(setting.powerName) ?? words(setting.laserType),
    process:
      words(setting.processingTypeName) ??
      words(setting.processingType) ??
      PROCESSES[amount(setting.processType) ?? 0],
    power: amount(parameter.power) ?? amount(setting.power),
    speed: amount(parameter.speed) ?? amount(setting.speed),
    passes: amount(parameter.repeat) ?? amount(setting.pass),
    dpi: amount(parameter.dpi),
    lines: amount(setting.lines),
    dither: words(parameter.bitmapMode) ?? words(setting.bitmapMode),
    material: distinct(list(setting.materials)).join(", ") || undefined,
    note:
      distinct([setting.title, setting.custom, setting.other], 500).join(
        "; ",
      ) || undefined,
  });
}

/** A step of a project's instructions. */
export interface AtommStep {
  readonly step: number;
  readonly title?: string;
  readonly text?: string;
  readonly settings?: readonly AtommSetting[];
  readonly pictures: number;
}

/** A comment on a project, with the replies to it. */
export interface AtommComment {
  readonly by: string;
  readonly date?: string;
  /** The stars of a rating of the result, 1 to 5. */
  readonly rating?: number;
  readonly text?: string;
  readonly pictures?: number;
  readonly replies?: readonly AtommComment[];
}

/** A project of Atomm as the agent reads it. */
export interface AtommProject {
  readonly link: string;
  readonly kind: AtommLink["kind"];
  readonly title: string;
  readonly creator: string;
  readonly published?: string;
  readonly updated?: string;
  readonly summary?: string;
  readonly description?: string;
  readonly tags?: readonly string[];
  readonly machines?: readonly string[];
  readonly materials?: readonly string[];
  readonly parts?: string;
  readonly license?: { readonly name: string; readonly terms?: string };
  readonly price?: number;
  /** Whether Atomm gives the files to the user as the request was made: signed in or not. */
  readonly downloadable: boolean;
  readonly files: readonly Omit<AtommFile, "url" | "encrypted">[];
  readonly settings?: readonly AtommSetting[];
  readonly steps?: readonly AtommStep[];
  readonly stats: {
    readonly views?: number;
    readonly likes?: number;
    readonly favorites?: number;
    readonly downloads?: number;
  };
}

/** A project read: what the agent reads, its pictures to load, and its files with their links. */
export interface AtommRead {
  readonly project: AtommProject;
  /** Its pictures in order, each with what it shows: the project's own, then those of its steps. */
  readonly pictures: readonly { readonly of: string; readonly url: string }[];
  readonly files: readonly AtommFile[];
}

/** The files of a project's data. */
function filesOf(data: Json): AtommFile[] {
  return list(data.attachFiles).flatMap((raw) => {
    const file = record(raw);
    const name = words(file.name, 255);
    if (!name) {
      return [];
    }
    const url = words(file.url, 4096);
    return [
      {
        name,
        size: amount(file.fileSize) ?? 0,
        tool: TAKEN[endingOf(name)] ?? null,
        url: url && atommAddress(url) ? url : null,
        encrypted: file.isEncrypt === true,
      },
    ];
  });
}

/** The pictures of a project's data, each once, at most MOST_PICTURES. */
function picturesOf(data: Json): AtommRead["pictures"] {
  const seen = new Set<string>();
  const all: { of: string; url: string }[] = [];
  const add = (of: string, value: unknown) => {
    const url = words(value, 4096);
    if (url && pictureAddress(url) && !seen.has(url)) {
      seen.add(url);
      all.push({ of, url });
    }
  };
  add("cover", data.cover);
  for (const url of list(data.images)) {
    add("picture", url);
  }
  for (const media of list(record(data.extra).medias)) {
    if (record(media).type !== "video") {
      add("picture", record(media).url);
    }
  }
  list(data.steps).forEach((step, at) => {
    for (const url of list(record(step).images)) {
      add(`step ${at + 1}`, url);
    }
  });
  return all;
}

/** The settings of the machine that a project gives: of its files, and of the project. */
function settingsOf(data: Json): AtommSetting[] {
  return [
    ...list(data.attachFiles).flatMap((raw) => {
      const file = record(raw);
      return list(record(file.extra).allDisplay).map((setting) =>
        settingOf(setting, words(file.name, 255)),
      );
    }),
    ...list(data.paraSettings).map((setting) => settingOf(setting)),
  ]
    .filter((setting) => Object.keys(setting).some((key) => key !== "file"))
    .slice(0, MOST_SETTINGS);
}

/** The steps of a project's instructions. */
function stepsOf(data: Json): AtommStep[] {
  return list(data.steps)
    .slice(0, MOST_STEPS)
    .map((raw, at) => {
      const step = record(raw);
      const settings = list(step.paraSettings)
        .map((setting) => settingOf(setting))
        .filter((setting) => Object.keys(setting).length > 0);
      return given({
        step: at + 1,
        title: words(step.title),
        text: plain(step.content, MOST_STEP),
        settings: settings.length > 0 ? settings : undefined,
        pictures: list(step.images).length,
      }) as AtommStep;
    });
}

/** The machines of a project by their names, with their modules. */
function machinesOf(data: Json): string[] {
  const machines = [
    ...list(data.machines),
    ...list(record(data.extra).machines),
  ].map((raw) => {
    const machine = record(raw);
    const powers = distinct(
      list(machine.powers).map((power) => record(power).name),
    );
    const name = words(machine.name);
    return name && powers.length > 0 ? `${name} (${powers.join(", ")})` : name;
  });
  const all = distinct([
    ...machines,
    record(data.device).name,
    data.deviceName,
  ]);
  // A machine named alone that is named with its modules too goes once.
  return all.filter(
    (name) => !all.some((other) => other.startsWith(`${name} (`)),
  );
}

/** A project of Atomm as its API gives it, read for the agent. */
export function projectOf(link: AtommLink, raw: unknown): AtommRead {
  const data = record(raw);
  const files = filesOf(data);
  const license = record(data.license);
  const terms = record(license.extra);
  const stats = record(data.actionSum);
  const settings = settingsOf(data);
  const steps = stepsOf(data);
  const tags = distinct([...list(data.contentTags), ...list(data.tags)]);
  const materials = distinct([
    ...list(data.materials),
    ...list(data.materialInfos).map((material) => record(material).name),
    data.materialInfo,
  ]);
  const machines = machinesOf(data);
  const name = words(license.name);
  const price = amount(data.origPrice);
  const project: AtommProject = given({
    link: link.page,
    kind: link.kind,
    title: words(data.title, 500) ?? `Atomm ${link.kind} ${link.id}`,
    creator:
      [
        words(data.createdByName),
        words(data.userHandle) ? `@${words(data.userHandle)}` : undefined,
      ]
        .filter(Boolean)
        .join(" ") || "someone",
    published: day(data.publishedAt),
    updated: day(data.editedAt),
    summary:
      plain(data.summary, MOST_TEXT) ?? plain(data.summaryHtml, MOST_TEXT),
    description: plain(data.content, MOST_TEXT),
    tags: tags.length > 0 ? tags : undefined,
    machines: machines.length > 0 ? machines : undefined,
    materials: materials.length > 0 ? materials : undefined,
    parts: words(record(data.bom).otherParts, 2000),
    license: name
      ? given({
          name,
          terms: words(terms.copywriting, 2000),
        })
      : undefined,
    price: data.forSale === true && (price ?? 0) > 0 ? price : undefined,
    downloadable: data.hasRight === true && files.some((file) => file.url),
    files: files.map(({ name, size, tool }) => ({ name, size, tool })),
    settings: settings.length > 0 ? settings : undefined,
    steps: steps.length > 0 ? steps : undefined,
    stats: given({
      views: amount(stats.view),
      likes: amount(stats.like),
      favorites: amount(stats.favorite),
      downloads: amount(stats.download),
    }),
  }) as AtommProject;
  return { project, pictures: picturesOf(data), files };
}

/**
 * A project of Atomm from its API: anonymous, or with the token of the user's sign-in,
 * as which Atomm gives the links of its files.
 */
export async function readAtomm(
  fetcher: AtommFetch,
  link: AtommLink,
  token: string | null = null,
): Promise<AtommRead> {
  return projectOf(link, await asked(fetcher, `/making/${link.id}`, token));
}

/** A comment of Atomm's API, read for the agent, with at most `replies` of its replies. */
function commentOf(raw: unknown, replies: number): AtommComment {
  const comment = record(raw);
  const answers = list(comment.subComments)
    .slice(0, replies)
    .map((reply) => commentOf(reply, 0));
  const rating = amount(comment.processingRating);
  return given({
    by: words(comment.createdByName) ?? "someone",
    date: day(comment.createdAt),
    rating: rating && rating > 0 ? rating : undefined,
    text: plain(comment.content, MOST_COMMENT),
    pictures: list(comment.images).length || undefined,
    replies: answers.length > 0 ? answers : undefined,
  }) as AtommComment;
}

/** The newest comments of a project, at most `count`, and how many it has with their replies. */
export async function atommComments(
  fetcher: AtommFetch,
  link: AtommLink,
  count: number,
): Promise<{ total: number; comments: AtommComment[] }> {
  const data = record(
    await asked(
      fetcher,
      `/comments?objectType=making&objectId=${link.id}&sorter=updatedAt&current=1&pageSize=${count}`,
      null,
    ),
  );
  let room = MOST_COMMENTS_TEXT;
  const comments = list(data.list)
    .slice(0, count)
    .map((raw) => commentOf(raw, MOST_REPLIES))
    .filter((comment) => {
      room -= JSON.stringify(comment).length;
      return room >= 0;
    });
  return {
    total:
      amount(data.countCommentDetails) ??
      amount(record(data.pagination).total) ??
      comments.length,
    comments,
  };
}

/** Whether bytes are a JPEG or a PNG, which the chat keeps and shows. */
function readablePicture(bytes: Uint8Array): "image/jpeg" | "image/png" | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  return bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
    ? "image/png"
    : null;
}

/** A picture of a project as a JPEG or a PNG, at most PICTURE_SIDE on its longer side; null where it can't be loaded or read. */
export async function atommPicture(
  fetcher: AtommFetch,
  url: string,
): Promise<{ bytes: Uint8Array; type: "image/jpeg" | "image/png" } | null> {
  try {
    const bytes = await loaded(
      fetcher,
      pictureAddress(url) as string,
      MAX_PICTURE_BYTES,
    );
    const type = readablePicture(bytes);
    return type ? { bytes, type } : null;
  } catch {
    return null;
  }
}

/**
 * Whether a project of xTool Studio unpacks within the limits: a zip whose files unpack
 * to at most MAX_UNPACKED, as their sizes say, which the reader of the project takes
 * as the most that it makes of each, and at most MAX_ENTRIES of them. A DocumentError
 * for one that doesn't, or that is no zip.
 */
export function checkUnpacked(
  name: string,
  bytes: Uint8Array,
  most: number = MAX_UNPACKED,
  count: number = MAX_ENTRIES,
): void {
  let size = 0;
  let entries = 0;
  try {
    // Nothing is unpacked: the filter reads the sizes alone.
    unzipSync(bytes, {
      filter: (file) => {
        size += file.originalSize;
        entries += 1;
        return false;
      },
    });
  } catch {
    throw new DocumentError(
      `${name} is no project of xTool Studio that Promptline reads: a file .xs is a zip, and this one is none or is damaged.`,
    );
  }
  if (size > most || entries > count) {
    throw new DocumentError(
      `${name} would unpack to more than Promptline reads (${Math.round(most / 1024 / 1024)} MB or ${count} files), so Promptline left it.`,
    );
  }
}

/** The bytes of a file of a project, by its link from Atomm, at most MAX_FILE. */
export async function atommDownload(
  fetcher: AtommFetch,
  file: AtommFile,
): Promise<Uint8Array> {
  if (!file.url) {
    throw new DocumentError(`Atomm gives no link to ${file.name}.`);
  }
  if (file.size > MAX_FILE) {
    throw new DocumentError(
      `${file.name} is larger than the ${MAX_FILE / 1024 / 1024} MB that Promptline loads.`,
    );
  }
  return loaded(fetcher, file.url, MAX_FILE, {}, DOWNLOAD_TIMEOUT);
}
