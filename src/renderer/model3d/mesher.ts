/**
 * The meshes of the 3D view, made off the page: a worker (src/renderer/mesher/index.ts)
 * makes the triangles of each shape and hands them back as they are done, a few at a
 * time, without copying them, so that the page draws while a large model fills in. A
 * wheel of 2,000 points takes a few ms, a design of a thousand of them seconds, which
 * the page stood still for. Where no worker starts, or one fails, the page makes them
 * itself, a few at a time between its frames, so that it still answers the user.
 */
import {
  type MeshColours,
  type PartMesh,
  type ShapeInput,
  shapeMesh,
} from "./mesh.ts";

/** A shape to make, for a mesh of its own or for the batch of plain parts, which has colours. */
export interface MeshShape extends ShapeInput {
  readonly coloured: boolean;
}

/** What the page asks of the worker: to make the meshes of shapes, or to stop making those of a job. */
export type MeshMessage =
  | {
      readonly kind: "make";
      readonly id: number;
      readonly thickness: number;
      readonly colours: MeshColours;
      readonly shapes: readonly MeshShape[];
    }
  | { readonly kind: "cancel"; readonly id: number };

/** Meshes made of a job: those from a place in its list on, and whether they were its last. */
export interface MeshAnswer {
  readonly id: number;
  readonly at: number;
  readonly meshes: readonly PartMesh[];
  readonly done: boolean;
}

/** How long the maker works before it hands on what it made and hears what came, in ms. */
export const MESH_SLICE_MS = 12;

/** The arrays of meshes, which the worker hands on without copying them. */
export function meshBuffers(meshes: readonly PartMesh[]): ArrayBuffer[] {
  return meshes.flatMap((mesh) =>
    [
      mesh.positions,
      mesh.normals,
      mesh.uvs,
      mesh.indices,
      ...(mesh.colours ? [mesh.colours] : []),
    ].map((array) => array.buffer as ArrayBuffer),
  );
}

/**
 * Makes the meshes of the jobs that come, one after the other, in slices of time: after
 * each it hands on what it made and lets the next message in, which may end a job.
 */
export class MeshQueue {
  readonly #jobs: (Extract<MeshMessage, { kind: "make" }> & {
    next: number;
  })[] = [];
  #waiting = false;
  readonly #post: (answer: MeshAnswer) => void;
  readonly #later: (run: () => void) => void;
  readonly #now: () => number;
  readonly #slice: number;

  constructor(
    post: (answer: MeshAnswer) => void,
    later: (run: () => void) => void,
    now: () => number = () => performance.now(),
    slice = MESH_SLICE_MS,
  ) {
    this.#post = post;
    this.#later = later;
    this.#now = now;
    this.#slice = slice;
  }

  /** Takes a message of the page. */
  take(message: MeshMessage): void {
    if (message.kind === "cancel") {
      const at = this.#jobs.findIndex((job) => job.id === message.id);
      if (at >= 0) {
        this.#jobs.splice(at, 1);
      }
      return;
    }
    this.#jobs.push({ ...message, next: 0 });
    this.#wait();
  }

  #wait(): void {
    if (!this.#waiting && this.#jobs.length > 0) {
      this.#waiting = true;
      this.#later(() => {
        this.#waiting = false;
        this.#work();
      });
    }
  }

  /** Makes meshes of the first job for a slice of time, and hands them on. */
  #work(): void {
    const job = this.#jobs[0];
    if (!job) {
      return;
    }
    const started = this.#now();
    const at = job.next;
    const meshes: PartMesh[] = [];
    do {
      const shape = job.shapes[job.next] as MeshShape;
      meshes.push(
        shapeMesh(shape, job.thickness, shape.coloured ? job.colours : null),
      );
      job.next += 1;
    } while (
      job.next < job.shapes.length &&
      this.#now() - started < this.#slice
    );
    const done = job.next >= job.shapes.length;
    if (done) {
      this.#jobs.shift();
    }
    this.#post({ id: job.id, at, meshes, done });
    this.#wait();
  }
}

/** What the page needs of a worker that makes meshes. */
export interface MeshWorker {
  postMessage(message: MeshMessage): void;
  onmessage: ((event: { readonly data: MeshAnswer }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate(): void;
}

/** A job of the page, as the maker answers it. */
export interface MeshJob {
  /** Stops it: no more of its meshes come. */
  cancel(): void;
}

/** What makes the meshes of the view, off the page where it can. */
export interface Mesher {
  /**
   * Makes the meshes of shapes, giving each as it is made with its place in the list,
   * in the order of the list; done once the last came.
   */
  make(
    shapes: readonly MeshShape[],
    thickness: number,
    colours: MeshColours,
    each: (at: number, mesh: PartMesh) => void,
    done: () => void,
  ): MeshJob;
  /** Whether a worker makes them, rather than the page. */
  readonly offPage: boolean;
  dispose(): void;
}

/** What the page waits for between its slices of meshes: the next turn of its loop. */
function nextTurn(run: () => void): void {
  setTimeout(run, 0);
}

/**
 * The maker of the view's meshes: in a worker that it starts at once, if it can; else,
 * or once the worker fails, on the page in slices, the jobs not yet done made again
 * there from the first mesh that didn't come.
 */
export function mesher(
  start: (() => MeshWorker) | null,
  later: (run: () => void) => void = nextTurn,
): Mesher {
  interface Running {
    readonly shapes: readonly MeshShape[];
    readonly thickness: number;
    readonly colours: MeshColours;
    readonly each: (at: number, mesh: PartMesh) => void;
    readonly done: () => void;
    /** Where the meshes that came end. */
    next: number;
  }
  const running = new Map<number, Running>();
  let next = 1;
  const answer = ({ id, at, meshes, done }: MeshAnswer) => {
    const job = running.get(id);
    if (!job) {
      return;
    }
    meshes.forEach((mesh, step) => {
      job.each(at + step, mesh);
    });
    job.next = at + meshes.length;
    if (done) {
      running.delete(id);
      job.done();
    }
  };
  let page: MeshQueue | null = null;
  const onPage = (): MeshQueue => {
    page ??= new MeshQueue(answer, later);
    return page;
  };
  let worker: MeshWorker | null = null;
  try {
    worker = start?.() ?? null;
  } catch {
    worker = null;
  }
  const send = (message: MeshMessage) => {
    if (worker) {
      worker.postMessage(message);
    } else {
      onPage().take(message);
    }
  };
  if (worker) {
    const own = worker;
    own.onmessage = ({ data }) => answer(data);
    own.onerror = () => {
      own.terminate();
      worker = null;
      // What the worker had yet to make, made on the page.
      for (const [id, job] of running) {
        const rest = job.next;
        const each = job.each;
        running.set(id, {
          ...job,
          shapes: job.shapes.slice(rest),
          each: (at, mesh) => each(rest + at, mesh),
          next: 0,
        });
        onPage().take({
          kind: "make",
          id,
          thickness: job.thickness,
          colours: job.colours,
          shapes: job.shapes.slice(rest),
        });
      }
    };
  }
  return {
    get offPage() {
      return worker !== null;
    },
    make(shapes, thickness, colours, each, done) {
      const id = next;
      next += 1;
      if (shapes.length === 0) {
        done();
        return { cancel() {} };
      }
      running.set(id, { shapes, thickness, colours, each, done, next: 0 });
      send({ kind: "make", id, thickness, colours, shapes });
      return {
        cancel() {
          if (running.delete(id)) {
            send({ kind: "cancel", id });
          }
        },
      };
    },
    dispose() {
      for (const id of running.keys()) {
        page?.take({ kind: "cancel", id });
      }
      running.clear();
      worker?.terminate();
      worker = null;
      page = null;
    },
  };
}
