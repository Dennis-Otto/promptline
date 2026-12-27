/**
 * The user's library of materials in a file of the user's data, materials.json,
 * readable and writable by the user alone, which holds for every project: read at the
 * start, where a missing file gives Promptline's materials, as a broken one does, which
 * is put aside, and written after each change, which the windows hear of. Without a file, the library stays in memory.
 * Its example photos are made here, by the codec of the main process, from the photo
 * of the bed under the drawing or from a picture file, for the window and the agents
 * alike.
 */
import {
  type Box,
  bedRegion,
  FILE_SCALE,
  fileRegion,
  type SampleRegion,
  sampleOf,
} from "../shared/camera/samples.ts";
import type { Bed } from "../shared/document/bed.ts";
import { isWebp } from "../shared/document/image.ts";
import {
  EMPTY_LIBRARY,
  freeName,
  type LibraryView,
  libraryFrom,
  libraryMaterials,
  libraryView,
  materialFrom,
  newMaterial,
  restoredLibrary,
  type StoredLibrary,
  withMaterial,
  withoutMaterial,
  withSample,
} from "../shared/document/material-library.ts";
import type { Material } from "../shared/document/materials.ts";
import { DocumentError } from "../shared/document/model.ts";
import { readKept, writeWholeSync } from "./write-whole.ts";
import type { Codec } from "./x1/laser.ts";

/** The most bytes of a picture file that an example photo is made from. */
export const MAX_SAMPLE_FILE = 25 * 1024 * 1024;

/** What the file of the library says that it is. */
const FORMAT = "promptline-materials";

/** A box in mm that the page marked, such as that of the selection; null for none or a wrong one. */
export function markedBox(raw: unknown): Box | null {
  const box = (raw ?? {}) as Record<string, unknown>;
  const { x, y, width, height } = box;
  return typeof x === "number" &&
    Number.isFinite(x) &&
    typeof y === "number" &&
    Number.isFinite(y) &&
    typeof width === "number" &&
    width > 0 &&
    width < 1e6 &&
    typeof height === "number" &&
    height > 0 &&
    height < 1e6
    ? { x, y, width, height }
    : null;
}

/** The library of a file; Promptline's materials where it is missing or broken. */
export function readMaterialLibrary(file: string): StoredLibrary {
  return readKept(file, (text) => libraryFrom(JSON.parse(text)), EMPTY_LIBRARY);
}

/** Writes the library, readable and writable by the user alone. */
export function writeMaterialLibrary(
  file: string,
  stored: StoredLibrary,
): void {
  writeWholeSync(
    file,
    `${JSON.stringify({ format: FORMAT, version: 1, ...stored }, null, 2)}\n`,
  );
}

export class MaterialStore {
  #stored: StoredLibrary;
  readonly #file: string | null;
  readonly #codec: Pick<Codec, "decode" | "jpeg"> | null;
  readonly #now: () => Date;
  readonly #listeners = new Set<(view: LibraryView) => void>();

  constructor(
    file: string | null,
    codec: Pick<Codec, "decode" | "jpeg"> | null = null,
    now: () => Date = () => new Date(),
  ) {
    this.#file = file;
    this.#codec = codec;
    this.#now = now;
    this.#stored = file ? readMaterialLibrary(file) : EMPTY_LIBRARY;
  }

  /** The materials of the library: Promptline's, as the user edited them, then the user's own. */
  list(): Material[] {
    return libraryMaterials(this.#stored);
  }

  /** The library as the window shows it. */
  view(): LibraryView {
    return libraryView(this.#stored);
  }

  /** What the user changed of the library, as its file keeps it, for the computers that share it. */
  stored(): StoredLibrary {
    return this.#stored;
  }

  /** Keeps a library that another computer changed, checked by who gives it. */
  keep(stored: StoredLibrary): void {
    this.#change(stored);
  }

  /** A material of the library by its id; a DocumentError where it has none. */
  find(id: string): Material {
    const material = this.list().find((each) => each.id === id);
    if (!material) {
      throw new DocumentError(
        `The library has no material ${id}: list_materials names those it has.`,
      );
    }
    return material;
  }

  /** Hears of each change of the library, with the library after it. */
  onChange(listener: (view: LibraryView) => void): void {
    this.#listeners.add(listener);
  }

  #change(stored: StoredLibrary): void {
    // Written first: where the disk takes no more, nothing changed, neither here nor in
    // the windows, so that trying again doesn't make a second material.
    if (this.#file) {
      writeMaterialLibrary(this.#file, stored);
    }
    this.#stored = stored;
    const view = this.view();
    for (const listener of this.#listeners) {
      listener(view);
    }
  }

  /** Keeps a material in place of the one of its id, or as a new one; a DocumentError says why not. */
  save(raw: unknown): Material {
    const material = materialFrom(raw);
    if (!material) {
      throw new DocumentError(
        "A material needs an id of lower case letters, digits and dashes, a name and a thickness above 0 and at most 60 mm.",
      );
    }
    this.#change(withMaterial(this.#stored, material));
    return material;
  }

  /**
   * A new material of the user's under a name that no other has, with the values
   * given, such as those of the material it starts from.
   */
  add(
    name: string,
    values: Pick<Material, "thickness" | "laser" | "kerf">,
  ): Material {
    const all = this.list();
    const material = newMaterial(
      freeName(name.trim(), all),
      values,
      // The ids of Promptline's deleted ones stay theirs.
      [...all.map((each) => each.id), ...this.#stored.hidden],
    );
    return this.save(material);
  }

  /** Deletes a material: one of the user's own goes, one of Promptline's is hidden. */
  remove(id: string): void {
    this.find(id);
    this.#change(withoutMaterial(this.#stored, id));
  }

  /** Brings Promptline's materials back as they came, those of some ids alone where any are given; the user's own stay. */
  restore(ids?: readonly string[]): void {
    this.#change(restoredLibrary(this.#stored, ids));
  }

  /**
   * Adds an example photo to a material from the photo of the bed: the box on the
   * artboard that the user marked, else the zone where material lies, else the whole
   * photo. A DocumentError says why not.
   */
  sampleFromBed(
    id: string,
    bed: Bed | undefined,
    marked?: Box | null,
  ): Material {
    const photo = bed?.photo;
    if (!photo) {
      throw new DocumentError(
        "The drawing has no photo of the bed: take one with the X1 first.",
      );
    }
    const region = bedRegion(photo, bed.zone, marked);
    if (!region) {
      throw new DocumentError(
        "What is marked lies beyond the photo of the bed.",
      );
    }
    const bytes = Buffer.from(
      photo.src.slice(photo.src.indexOf(",") + 1),
      "base64",
    );
    const picture = this.#decode(bytes);
    return this.#sample(
      id,
      picture,
      picture.width / photo.width,
      region,
      "bed",
    );
  }

  /**
   * Adds an example photo to a material from the middle of a picture file of PNG or
   * JPEG, which a WebP becomes as it comes in.
   */
  sampleFromFile(id: string, bytes: Uint8Array): Material {
    if (bytes.length > MAX_SAMPLE_FILE) {
      throw new DocumentError("The picture is larger than 25 MB.");
    }
    const picture = this.#decode(bytes);
    return this.#sample(id, picture, FILE_SCALE, fileRegion(picture), "file");
  }

  /** The pixels of a picture; a DocumentError where they can't be read. */
  #decode(bytes: Uint8Array) {
    const picture = this.#codec?.decode(bytes) ?? null;
    if (!picture) {
      throw new DocumentError(
        !this.#codec
          ? "This takes the window of Promptline, which reads pictures."
          : isWebp(bytes)
            ? "The picture is a WebP that the window of Promptline couldn't make a PNG or a JPEG: send it again, or as a PNG or a JPEG."
            : "The picture is no PNG, JPEG or WebP that Promptline reads.",
      );
    }
    return picture;
  }

  #sample(
    id: string,
    picture: NonNullable<ReturnType<Codec["decode"]>>,
    scale: number,
    region: SampleRegion,
    source: "bed" | "file",
  ): Material {
    const material = this.find(id);
    const taken = new Set((material.samples ?? []).map((each) => each.id));
    let number = 1;
    while (taken.has(`sample-${number}`)) {
      number += 1;
    }
    const codec = this.#codec as Pick<Codec, "jpeg">;
    const sample = sampleOf(
      picture,
      scale,
      region,
      {
        id: `sample-${number}`,
        source,
        taken: this.#now().toISOString(),
      },
      (small) =>
        `data:image/jpeg;base64,${Buffer.from(codec.jpeg(small)).toString("base64")}`,
    );
    if (!sample) {
      throw new DocumentError(
        "Too little of the material shows there to tell how it looks: mark a larger part of it.",
      );
    }
    return this.save(withSample(material, sample));
  }
}
