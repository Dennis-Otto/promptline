import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ALL_PROCESSES,
  allMachines,
  isLaserMachine,
  isO1,
  MACHINES,
  MAX_OWN_MACHINES,
  machineIdProblem,
  machineOf,
  machineProblem,
  newOwnMachine,
  O1_PROCESSES,
  ownMachines,
  sizesItself,
  takesModules,
} from "../src/shared/document/machines.ts";

const shop = {
  id: "own-1",
  name: "Shop laser",
  width: 400,
  height: 300,
  finest: 0.15,
  linesPerMm: 12,
};

describe("the machines that a design is made for", () => {
  it("knows the X1, the C1 and the O1 of xTool on its boards and round a cup, with what each offers", () => {
    assert.deepEqual(
      MACHINES.map(({ id, width, height }) => [id, width, height]),
      [
        ["x1", 615, 320],
        ["c1", 304.8, 304.8],
        ["o1", 330, 420],
        ["o1-small", 330, 122],
        ["o1-rotary", 314.16, 150],
        ["x1-rotary", 251.33, 150],
        ["x1-crystal", 50, 80],
      ],
    );
    const [x1, c1, o1, small, rotary] = MACHINES;
    assert.equal(x1?.processes.includes("print-and-cut"), false);
    assert.deepEqual(c1?.processes, ALL_PROCESSES);
    // The O1 prints and cuts nothing.
    for (const each of [o1, small, rotary]) {
      assert.deepEqual(each?.processes, O1_PROCESSES);
      assert.equal(each?.linesPerMm, 28);
    }
    assert.deepEqual(
      MACHINES.filter((each) => each.rotary).map((each) => each.id),
      ["o1-rotary", "x1-rotary"],
    );
    assert.deepEqual(
      MACHINES.map((each) => isO1(each.id)),
      [false, false, true, true, true, false, false],
    );
    assert.equal(isO1(undefined), false);
    // Round a cup, the X1 engraves and cuts nothing, on the modules that it has flat too.
    const round = MACHINES.find((each) => each.id === "x1-rotary");
    assert.deepEqual(round?.processes, [
      "score",
      "engrave-vector",
      "engrave-raster",
    ]);
    assert.deepEqual(
      MACHINES.filter((each) => takesModules(each.id)).map((each) => each.id),
      ["x1", "x1-rotary"],
    );
    assert.deepEqual(
      MACHINES.filter((each) => isLaserMachine(each.id)).map((each) => each.id),
      ["x1", "x1-rotary", "x1-crystal"],
    );
    // Inside a crystal, the X1 makes points with its UV laser, the artboard the front of
    // the block, which sizes itself as round a cup.
    const crystal = MACHINES.at(-1);
    assert.equal(crystal?.crystal, true);
    assert.deepEqual(crystal?.processes, ["engrave-vector", "engrave-raster"]);
    assert.equal(sizesItself(crystal as never), true);
    assert.equal(sizesItself(x1 as never), false);
    assert.equal(sizesItself(rotary as never), true);
  });

  it("tells a right id of a machine from a wrong one", () => {
    assert.equal(machineIdProblem("x1"), null);
    assert.equal(machineIdProblem("own-12"), null);
    for (const wrong of ["", "X1", "-x1", "x_1", 1, undefined]) {
      assert.match(machineIdProblem(wrong) as string, /lower case/);
    }
  });

  it("says why one of the user's own machines is wrong", () => {
    assert.equal(machineProblem(shop), null);
    assert.match(machineProblem(null) as string, /own-/);
    assert.match(machineProblem({ ...shop, id: "x1" }) as string, /own-/);
    assert.match(machineProblem({ ...shop, name: " " }) as string, /name/);
    assert.match(machineProblem({ ...shop, name: 7 }) as string, /name/);
    assert.match(
      machineProblem({ ...shop, name: "x".repeat(61) }) as string,
      /name/,
    );
    assert.equal(
      machineProblem({ ...shop, width: 0 }),
      "its width is 1 to 5000",
    );
    assert.equal(
      machineProblem({ ...shop, finest: "0.1" }),
      "its finest is 0.01 to 10",
    );
    assert.equal(
      machineProblem({ ...shop, linesPerMm: 51 }),
      "its linesPerMm is 1 to 50",
    );
  });

  it("keeps the right machines of the user's own, at most so many, each once", () => {
    assert.deepEqual(
      ownMachines([{ ...shop, name: "  Shop laser ", extra: 1 }]),
      [{ ...shop, processes: ALL_PROCESSES }],
    );
    assert.deepEqual(ownMachines([]), []);
    assert.equal(ownMachines("x1"), null);
    assert.equal(ownMachines([{ ...shop, width: -1 }]), null);
    assert.equal(ownMachines([shop, shop]), null);
    assert.equal(
      ownMachines(
        Array.from({ length: MAX_OWN_MACHINES + 1 }, (_, at) => ({
          ...shop,
          id: `own-${at}`,
        })),
      ),
      null,
    );
  });

  it("finds the machine of an artboard by its name, or by the size of an older one", () => {
    const [own] = ownMachines([shop]) ?? [];
    assert.deepEqual(
      allMachines([own as never]).map((each) => each.id),
      [
        "x1",
        "c1",
        "o1",
        "o1-small",
        "o1-rotary",
        "x1-rotary",
        "x1-crystal",
        "own-1",
      ],
    );
    assert.deepEqual(
      allMachines().map((each) => each.id),
      ["x1", "c1", "o1", "o1-small", "o1-rotary", "x1-rotary", "x1-crystal"],
    );
    assert.equal(
      machineOf({ width: 615, height: 320 })?.id,
      "x1",
      "the X1's area without a name",
    );
    assert.equal(machineOf({ width: 320, height: 615 }), undefined);
    // The O1 by its name or the size of a board; round a cup by its name alone, as
    // the cup gives the size.
    assert.equal(machineOf({ width: 330, height: 420 })?.id, "o1");
    assert.equal(machineOf({ width: 330, height: 122 })?.id, "o1-small");
    assert.equal(machineOf({ width: 314, height: 150 }), undefined);
    // A crystal by its name alone, as its block gives the size: one of 50 × 80 mm is no
    // X1 of its own.
    assert.equal(machineOf({ width: 50, height: 80 }), undefined);
    assert.equal(
      machineOf({ width: 60, height: 60, machine: "x1-crystal" })?.id,
      "x1-crystal",
    );
    assert.equal(
      machineOf({ width: 251.3, height: 95, machine: "o1-rotary" })?.id,
      "o1-rotary",
    );
    assert.equal(
      machineOf({ width: 100, height: 100, machine: "c1" })?.id,
      "c1",
    );
    assert.equal(
      machineOf({ width: 400, height: 300, machine: "own-1" }, [own as never])
        ?.name,
      "Shop laser",
    );
    assert.equal(
      machineOf({ width: 400, height: 300, machine: "own-1" }),
      undefined,
      "a machine of the user's own that the settings no longer keep",
    );
  });

  it("makes a new machine of the user's own with the next free id", () => {
    const [own] = ownMachines([{ ...shop, id: "own-2" }]) ?? [];
    assert.deepEqual(
      newOwnMachine({ width: 7000, height: 250 }, [own as never], "  Mine  "),
      {
        id: "own-3",
        name: "Mine",
        width: 5000,
        height: 250,
        finest: 0.1,
        linesPerMm: 10,
        processes: ALL_PROCESSES,
      },
    );
    assert.equal(newOwnMachine({ width: 1, height: 1 }, [], "A").id, "own-1");
    assert.equal(
      newOwnMachine({ width: 1, height: 1 }, [], "x".repeat(70)).name.length,
      60,
    );
  });
});
