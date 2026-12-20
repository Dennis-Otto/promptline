/**
 * Made-up projects of Atomm in the form of its API, and a fake of the fetch that
 * answers them: nothing of anyone's real project, only the fields as Atomm names them.
 */
import { ATOMM_API, ATOMM_STORE, pictureAddress } from "../src/main/atomm.ts";
import type { AtommFetch, AtommInit } from "../src/main/atomm-project.ts";

/** The number of the made-up project, and its link. */
export const ID = 4321;
export const LINK = `https://www.atomm.com/project/${ID}-a-test-box`;

/** A picture of Atomm's store of pictures, by its name, and a file of its store of files. */
export const picture = (name: string) =>
  `https://storage-public.atomm.com/xtool/community/attachment/test/${name}`;
export const stored = (name: string) =>
  `https://${ATOMM_STORE}/atomm-resource-private/test/${name}?X-Amz-Signature=made-up`;

/** The start of a JPEG and of a PNG, as Promptline tells them apart. */
export const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
export const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);

/** A made-up project of Atomm, as its API gives it, with the fields given. */
export function detail(fields: Record<string, unknown> = {}) {
  return {
    id: ID,
    type: "project",
    title: "Test box with a sliding lid",
    createdByName: "Maker One",
    userHandle: "maker1",
    publishedAt: 1767225600,
    editedAt: 1767312000,
    summary: "A box for the tests.\nIt has a lid.",
    summaryHtml: "",
    content:
      "<p>Cut the <b>sides</b> first.</p><p>Then the lid &amp; the base.</p>",
    contentTags: ["box", "test"],
    tags: ["Customizable", "box"],
    machines: [{ name: "X1", powers: [{ name: "CO2 40W" }] }],
    extra: {
      machines: [{ name: "C1" }],
      medias: [
        { type: "image", url: picture("two.jpg") },
        { type: "video", url: picture("film.mp4") },
      ],
    },
    device: { name: "X1" },
    deviceName: "",
    materials: ["Plywood 3 mm"],
    materialInfos: [{ name: "Plywood 3 mm" }, { name: "Acrylic 2 mm" }],
    materialInfo: "",
    bom: { otherParts: "4 magnets of 5 mm" },
    license: {
      name: "Standard Digital File License",
      extra: { copywriting: "For personal use only." },
    },
    forSale: false,
    origPrice: 0,
    hasRight: true,
    cover: picture("cover.jpg"),
    images: [
      picture("one.webp"),
      picture("cover.jpg"),
      "https://pictures.example.test/elsewhere.jpg",
      42,
    ],
    attachFiles: [
      {
        name: "Test box.xs",
        fileSize: 2048,
        url: stored("box.xs"),
        isEncrypt: false,
        extra: {
          allDisplay: [
            {
              deviceId: "X1",
              laserType: "CO2",
              processingType: "VECTOR_CUTTING",
              parameter: { power: 80, speed: 15, repeat: 1, dpi: 300 },
            },
            { parameter: {} },
          ],
        },
      },
      { name: "Test box.svg", fileSize: 100, url: stored("box.svg") },
      { name: "Notes.dxf", url: "https://files.example.test/notes.dxf" },
      { name: "", url: stored("nameless") },
    ],
    paraSettings: [
      {
        deviceName: "X1",
        powerName: "Blue light 20W",
        processType: 62,
        power: 30,
        speed: 200,
        pass: 1,
        lines: 100,
        bitmapMode: "Jarvis",
        materials: ["Plywood"],
        title: "Lid engraving",
        custom: "",
        other: "Mask it first",
      },
      { title: "" },
    ],
    steps: [
      {
        title: "Cut",
        content: "<p>Cut all the parts.</p>",
        images: [picture("step-1.jpg"), picture("cover.jpg")],
        paraSettings: [
          { processType: 60, power: 90, speed: 12, pass: 2 },
          { speed: 5 },
          {},
        ],
      },
      { title: "", content: "Glue it, 2 < 3.", images: [] },
    ],
    actionSum: { view: 120, like: 7, favorite: 3, download: 9, comment: 2 },
    ...fields,
  };
}

/** Made-up comments of Atomm's API, with the fields given. */
export function comments(fields: Record<string, unknown> = {}) {
  return {
    list: [
      {
        createdByName: "Maker Two",
        createdAt: 1767398400,
        processingRating: 5,
        content: "Made it on my X1, works well.",
        images: [picture("made.jpg")],
        subComments: [
          {
            createdByName: "Maker One",
            createdAt: 1767484800,
            content: "<p>Thanks!</p>",
            images: [],
          },
        ],
      },
      { createdByName: "", content: "", processingRating: 0 },
    ],
    pagination: { total: 2, current: 1, pageSize: 20 },
    countCommentDetails: 3,
    ...fields,
  };
}

/** An answer of Atomm's API with its data. */
export function answer(data: unknown, code = 0, message = ""): Response {
  return new Response(JSON.stringify({ code, data, message }), {
    headers: { "content-type": "application/json" },
  });
}

/** The address of the project's data and of its comments, as Promptline asks them. */
export const DETAIL = `${ATOMM_API}/making/${ID}`;
export const commentsOf = (count: number) =>
  `${ATOMM_API}/comments?objectType=making&objectId=${ID}&sorter=updatedAt&current=1&pageSize=${count}`;

/** The address that a picture of the project loads from. */
export const shrunk = (url: string) => pictureAddress(url) as string;

/** A fake of the fetch of Atomm: each address answered as the test says, the rest offline. */
export function fakeFetch(
  routes: Record<string, (init: AtommInit) => Response | Promise<Response>>,
): AtommFetch & { calls: { url: string; init: AtommInit }[] } {
  const calls: { url: string; init: AtommInit }[] = [];
  const fetcher = (async (url: string, init: AtommInit) => {
    calls.push({ url, init });
    const route = routes[url];
    if (!route) {
      throw new Error("offline");
    }
    return route(init);
  }) as AtommFetch & { calls: { url: string; init: AtommInit }[] };
  fetcher.calls = calls;
  return fetcher;
}

/** The routes of the made-up project: its data, its comments and its pictures. */
export function projectRoutes(
  data: unknown = detail(),
  talk: unknown = comments(),
): Record<string, () => Response> {
  return {
    [DETAIL]: () => answer(data),
    [commentsOf(20)]: () => answer(talk),
    [shrunk(picture("cover.jpg"))]: () => new Response(JPEG),
    [shrunk(picture("one.webp"))]: () => new Response(PNG),
    // Atomm gives back a WebP, which the chat doesn't read.
    [shrunk(picture("two.jpg"))]: () =>
      new Response(new Uint8Array([82, 73, 70, 70])),
    [shrunk(picture("step-1.jpg"))]: () => new Response(JPEG),
  };
}
