/**
 * The machines that a design is made for: the X1, the O1 and the C1 of xTool, which
 * Promptline knows, and those of the user's own, which the settings keep. Each has its
 * working area, the finest detail that it makes and the lines per mm at which it
 * engraves a picture. An artboard names the machine whose working area it is, so that
 * the export and the check of the design know it.
 */

import type { Artboard, Process } from "./model.ts";

export interface Machine {
  /**
   * "x1", "x1-rotary" and "x1-crystal", "c1" and the O1's "o1", "o1-small" and
   * "o1-rotary" for those of xTool, "own-…" for one of the user's own.
   */
  readonly id: string;
  readonly name: string;
  /** The working area, in mm, as the machine lies before the user: its width from left to right. */
  readonly width: number;
  readonly height: number;
  /**
   * The narrowest detail that it makes, in mm: the kerf of its laser, which burns away
   * what is narrower, or what its blade still cuts. The check of a design warns of
   * anything finer, where its layer names no kerf of its own.
   */
  readonly finest: number;
  /** The lines per mm at which it engraves a picture, unless the picture says otherwise. */
  readonly linesPerMm: number;
  /** What it does: the processes that it offers, as xTool Studio maps them for it. */
  readonly processes: readonly Process[];
  /**
   * Whether it prints or engraves round an object that turns, such as a cup: its working
   * area is then the surface of that object unrolled, which the artboard takes, so that
   * no size of an artboard says that machine.
   */
  readonly rotary?: true;
  /**
   * Whether it engraves inside a block of crystal, whose front face the artboard is, as
   * crystal.ts says: the artboard then takes the size of the block, so that no size of
   * an artboard says that machine either.
   */
  readonly crystal?: true;
}

/** Whether the artboard of a machine takes a size of its own, round a cup or as a crystal. */
export function sizesItself(machine: Machine): boolean {
  return machine.rotary === true || machine.crystal === true;
}

/** Every process that a machine of the user's own offers: all, as Promptline can't tell. */
export const ALL_PROCESSES: readonly Process[] = [
  "cut",
  "score",
  "engrave-vector",
  "engrave-raster",
  "print-and-cut",
];

/** What the O1 does: it prints, in colour and white; it cuts nothing. */
export const O1_PROCESSES: readonly Process[] = [
  "engrave-vector",
  "engrave-raster",
  "print-and-cut",
];

/** The O1 on each of its boards, as xTool Studio sizes them, and on its rotary attachment. */
const O1_BOARDS: readonly Machine[] = [
  ["o1", "xTool O1", 330, 420],
  ["o1-small", "xTool O1 · small board", 330, 122],
  ["o1-rotary", "xTool O1 · rotary", 314.16, 150],
].map(([id, name, width, height]) => ({
  id: id as string,
  name: name as string,
  width: width as number,
  height: height as number,
  finest: 0.1,
  // 720 dpi, as xTool Studio prints by default.
  linesPerMm: 28,
  processes: O1_PROCESSES,
  ...(id === "o1-rotary" ? { rotary: true as const } : {}),
}));

/** Whether a machine is the O1, on any of its boards. */
export function isO1(machine: string | undefined): boolean {
  return machine === "o1" || machine === "o1-small" || machine === "o1-rotary";
}

/**
 * Whether the X1 runs each layer on one of its modules, which the user chooses: flat and
 * round a cup, not inside a crystal, where only its UV laser works.
 */
export function takesModules(machine: string | undefined): boolean {
  return machine === "x1" || machine === "x1-rotary";
}

/**
 * Whether the time of a laser tells how long a plate takes: for every machine but the O1,
 * which prints, and the C1, whose blade cuts, also for one of the user's own or none.
 */
export function runsLaser(machine: string | undefined): boolean {
  return machine !== "c1" && !isO1(machine);
}

/** Whether a machine of xTool works with a laser: the X1, round a cup and inside a crystal too. */
export function isLaserMachine(machine: string | undefined): boolean {
  return takesModules(machine) || machine === "x1-crystal";
}

/**
 * The machines of xTool that Promptline is made for, with their working areas as
 * xTool gives them: the X1's; the O1's on its large board, on its small board and round
 * a cup on its rotary attachment, there a straight cup of 100 mm unrolled, about the
 * size that xTool Studio starts with before it measures the cup; the 12-inch mat of the
 * C1; and the X1 round a cup, there a straight one of 80 mm, as xTool Studio draws one
 * that it hasn't measured, and inside a crystal. The finest details are starting values: the kerf of the X1's CO2 laser of about
 * 0.1 mm, the O1's ink at 720 dpi and about 0.5 mm that the C1's blade still cuts
 * cleanly. A test of the material tells better.
 */
export const MACHINES: readonly Machine[] = [
  {
    id: "x1",
    name: "xTool X1",
    width: 615,
    height: 320,
    finest: 0.1,
    linesPerMm: 10,
    // A laser alone: nothing printed.
    processes: ["cut", "score", "engrave-vector", "engrave-raster"],
  },
  {
    id: "c1",
    name: "xTool C1",
    width: 304.8,
    height: 304.8,
    finest: 0.5,
    linesPerMm: 10,
    // A blade, a pen that presses a line, and ink.
    processes: ALL_PROCESSES,
  },
  ...O1_BOARDS,
  {
    id: "x1-rotary",
    name: "xTool X1 · rotary",
    width: 251.33,
    height: 150,
    finest: 0.1,
    linesPerMm: 10,
    // xTool Studio engraves round a cup and offers no cut there.
    processes: ["score", "engrave-vector", "engrave-raster"],
    rotary: true,
  },
  {
    id: "x1-crystal",
    name: "xTool X1 · inside crystal",
    // xTool's rectangle of K9 of 5 × 5 × 8 cm, stood up; the artboard is its front.
    width: 50,
    height: 80,
    finest: 0.07,
    linesPerMm: 14,
    // Points inside the glass, of pictures and of shapes alike; nothing cut.
    processes: ["engrave-vector", "engrave-raster"],
    crystal: true,
  },
];

/** The most machines of the user's own that the settings keep. */
export const MAX_OWN_MACHINES = 20;

/** The ranges of the numbers of a machine. */
export const MACHINE_RANGES = {
  width: [1, 5000],
  height: [1, 5000],
  finest: [0.01, 10],
  linesPerMm: [1, 50],
} as const;

/** What an id of a machine looks like: lower case letters, digits and dashes. */
const MACHINE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** What an id of one of the user's own machines looks like. */
const OWN_ID = /^own-[a-z0-9-]{1,60}$/;

/** Why the id of a machine that an artboard names is wrong, or null where it is right. */
export function machineIdProblem(id: unknown): string | null {
  return typeof id === "string" && MACHINE_ID.test(id)
    ? null
    : "it is the id of a machine, such as x1, of lower case letters, digits and dashes";
}

/** Why one of the user's own machines is wrong, or null where it is right. */
export function machineProblem(raw: unknown): string | null {
  const machine = (raw ?? {}) as Record<string, unknown>;
  if (typeof machine.id !== "string" || !OWN_ID.test(machine.id)) {
    return "its id begins with own-, then lower case letters, digits and dashes";
  }
  if (
    typeof machine.name !== "string" ||
    machine.name.trim() === "" ||
    machine.name.length > 60
  ) {
    return "its name has 1 to 60 characters";
  }
  for (const [key, [low, high]] of Object.entries(MACHINE_RANGES)) {
    const value = machine[key];
    if (!(typeof value === "number" && value >= low && value <= high)) {
      return `its ${key} is ${low} to ${high}`;
    }
  }
  return null;
}

/** The machines of the user's own as the settings keep them: the right ones, at most so many. */
export function ownMachines(raw: unknown): Machine[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_OWN_MACHINES) {
    return null;
  }
  const ids = new Set<string>();
  const machines: Machine[] = [];
  for (const each of raw) {
    if (machineProblem(each) !== null) {
      return null;
    }
    const machine = each as Machine;
    if (ids.has(machine.id)) {
      return null;
    }
    ids.add(machine.id);
    machines.push({
      id: machine.id,
      name: machine.name.trim(),
      width: machine.width,
      height: machine.height,
      finest: machine.finest,
      linesPerMm: machine.linesPerMm,
      processes: ALL_PROCESSES,
    });
  }
  return machines;
}

/** Every machine to choose: those of xTool, then those of the user's own. */
export function allMachines(own: readonly Machine[] = []): Machine[] {
  return [...MACHINES, ...own];
}

/**
 * The machine whose working area the artboard is: the one that it names, or, for an
 * artboard of an older Promptline that names none, the machine of xTool whose working
 * area it is, as the export to xTool Studio takes it; undefined for any other.
 */
export function machineOf(
  artboard: Artboard,
  own: readonly Machine[] = [],
): Machine | undefined {
  if (artboard.machine !== undefined) {
    return allMachines(own).find((each) => each.id === artboard.machine);
  }
  return MACHINES.find(
    (each) =>
      !sizesItself(each) &&
      each.width === artboard.width &&
      each.height === artboard.height,
  );
}

/**
 * A new machine of the user's own with the size of the artboard: its id the next
 * that is free, its name from the size, and the finest detail and the lines of a laser.
 */
export function newOwnMachine(
  artboard: Artboard,
  own: readonly Machine[],
  name: string,
): Machine {
  let number = own.length + 1;
  while (own.some((each) => each.id === `own-${number}`)) {
    number += 1;
  }
  return {
    id: `own-${number}`,
    name: name.trim().slice(0, 60),
    width: Math.min(MACHINE_RANGES.width[1], artboard.width),
    height: Math.min(MACHINE_RANGES.height[1], artboard.height),
    finest: 0.1,
    linesPerMm: 10,
    processes: ALL_PROCESSES,
  };
}
