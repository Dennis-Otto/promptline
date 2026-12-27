import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { LetteringDone } from "../src/main/lettering-job.ts";
import { letteringAsk } from "../src/main/lettering-job.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { PictureJobs } from "../src/main/picture-jobs.ts";
import { TemplateLibrary } from "../src/main/templates.ts";
import { History } from "../src/shared/document/history.ts";
import type { LetteringDraft } from "../src/shared/document/lettering.ts";
import { letteringLaid } from "../src/shared/document/lettering-picture.ts";
import type { Document, Path } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  JOINED,
  LOOSE,
  MARKED,
  painter,
  SIGN,
  type Strip,
  signDocument,
} from "./lettering-fixtures.ts";

const run = async (space: Workspace, name: string, input: unknown) =>
  (await (
    TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number]
  ).run(space, input as never)) as Record<string, unknown>;

const laid = (
  edit: Parameters<Parameters<typeof painter>[2]>[0],
  made: Parameters<typeof letteringLaid>[2],
) => letteringLaid(edit.original, edit.region, made);

/** The chat of Promptline on a sign, whose picture model draws these strips as the names. */
function chat(
  sets: readonly (readonly Strip[])[],
  document: Document = signDocument(),
) {
  const files = new Map<string, Uint8Array>();
  const { asked, generate } = painter(sets, files, laid);
  const told: (LetteringDone | null)[] = [];
  const names = new Map<string, LetteringDraft>();
  const jobs = new PictureJobs(() => {}, 60_000);
  const space: Workspace = {
    history: new History(document),
    client: "Claude Code",
    changed: () => {},
    templates: new TemplateLibrary(null),
    generate: async (...ask) => {
      const made = await generate(...(ask as Parameters<typeof generate>));
      for (const file of "files" in made ? made.files : []) {
        names.set(file, ask[4]?.lettering as LetteringDraft);
      }
      return made;
    },
    attachment: (file) => files.get(file) as Uint8Array,
    pictureJobs: jobs,
    nameOf: (file) => names.get(file),
    named: (done) => told.push(done),
  };
  return { space, asked, told, files, jobs };
}

const sign = (space: Workspace, id = "sign") =>
  space.history.document.objects[id] as Path;

/** The design has the name that was asked for, once the job of an answer has ended. */
async function ended(jobs: PictureJobs, answer: Record<string, unknown>) {
  await jobs.wait(answer.job as string);
}

describe("mark_name", () => {
  it("marks the name where it stands on the artboard as one step, and takes the mark away", async () => {
    const { space } = chat([], signDocument(null));
    assert.deepEqual(
      await run(space, "mark_name", {
        id: "Schild Muster",
        text: " Muster",
        x: 30,
        y: 82,
        width: 80,
        height: 12,
      }),
      { id: "sign", name: "Muster" },
    );
    assert.deepEqual(sign(space).lettering, MARKED);
    const steps = space.history.steps.length;
    assert.equal(space.history.steps.at(-1)?.label, "Mark the name Muster");
    await run(space, "mark_name", {
      id: "sign",
      text: "Muster",
      x: 30,
      y: 82,
      width: 80,
      height: 12,
    });
    assert.equal(space.history.steps.length, steps);
    assert.deepEqual(
      await run(space, "mark_name", { id: "sign", remove: true }),
      { id: "sign", removed: true },
    );
    assert.equal(sign(space).lettering, undefined);
    assert.deepEqual(
      await run(space, "mark_name", { id: "sign", remove: true }),
      { id: "sign", removed: false },
    );
  });

  it("asks for one outline, and for the name with its box", async () => {
    const two = signDocument(null);
    const { space } = chat(
      [],
      applyAll(two, [
        {
          type: "add-object",
          layer: two.layers[0]?.id as string,
          index: 0,
          object: { ...(two.objects.sign as Path), id: "other" },
        },
        { type: "add-group", group: { id: "both", name: "Beide" } },
        { type: "update-object", id: "sign", patch: { group: "both" } },
        { type: "update-object", id: "other", patch: { group: "both" } },
      ]).document,
    );
    await assert.rejects(
      run(space, "mark_name", { id: "Beide", text: "Muster" }),
      /A name is marked in one outline/,
    );
    const box = { x: 30, y: 82, width: 80, height: 12 };
    for (const missing of ["text", "x", "y", "width", "height"]) {
      await assert.rejects(
        run(space, "mark_name", {
          id: "sign",
          text: "Muster",
          ...box,
          [missing]: undefined,
        }),
        /Say which name stands there, as text, and where/,
      );
    }
  });
});

describe("change_name", () => {
  it("draws the name as a job, whose best picture takes its place by itself", async () => {
    const { space, asked, told, jobs } = chat([[LOOSE], [JOINED]]);
    const answer = await run(space, "change_name", { name: "Sommer" });
    assert.deepEqual(answer, {
      id: "sign",
      name: "Sommer",
      job: "pictures-1",
      drafts: 2,
    });
    await ended(jobs, answer);
    assert.equal(asked[0]?.count, 2);
    assert.match(asked[0]?.prompt ?? "", /"Sommer" in place of "Muster"/);
    assert.equal(asked[0]?.options.lettering?.id, "sign");
    assert.equal(asked[0]?.options.region?.lettering, true);
    // The one that hangs together, though it came second.
    assert.deepEqual(told, [
      { id: "sign", text: "Sommer", pieces: 1, before: 1 },
    ]);
    assert.equal(sign(space).lettering?.text, "Sommer");
    assert.equal(sign(space).name, "Schild Sommer");
    assert.notEqual(sign(space).d, SIGN);
    assert.equal(
      space.history.steps.at(-1)?.label,
      "Change the name to Sommer",
    );
    // Undone, the design is the one that it was.
    space.history.undo();
    assert.equal(sign(space).d, SIGN);
  });

  it("puts another of its pictures in its place once the user takes it", async () => {
    const { space, files, jobs } = chat([[JOINED], [LOOSE]]);
    const answer = await run(space, "change_name", {
      id: "sign",
      name: "Sommer",
      count: 1,
    });
    assert.equal(answer.drafts, 1);
    await ended(jobs, answer);
    const best = sign(space).d;
    const [, second] = [...files.keys()];
    assert.deepEqual(await run(space, "change_name", { picture: second }), {
      id: "sign",
      text: "Sommer",
      pieces: 2,
    });
    assert.notEqual(sign(space).d, best);
    // A picture without a shape, one of no name, and one whose design is gone.
    files.set(second as string, files.get(second as string) as Uint8Array);
    await assert.rejects(
      run(space, "change_name", { picture: "C:/chat/other.png" }),
      /The chat has no such picture of a name/,
    );
    space.history.commit({
      label: "Clear",
      author: { kind: "user" },
      operations: [{ type: "remove-object", id: "sign" }],
    });
    await assert.rejects(
      run(space, "change_name", { picture: second }),
      /The design that this picture was made for isn't in the drawing any more/,
    );
    await assert.rejects(
      run({ ...space, nameOf: undefined }, "change_name", { picture: second }),
      /The chat has no such picture of a name/,
    );
  });

  it("answers with the pictures where the client has no jobs, or why there are none", async () => {
    const { space, files } = chat([[JOINED]]);
    const alone = { ...space, pictureJobs: undefined, named: undefined };
    assert.deepEqual(await run(alone, "change_name", { name: "Sommer" }), {
      id: "sign",
      name: "Sommer",
      files: [...files.keys()],
    });
    assert.equal(sign(alone).lettering?.text, "Sommer");
    await assert.rejects(
      run(
        { ...alone, generate: async () => ({ why: "The plan is used up." }) },
        "change_name",
        { name: "Winter" },
      ),
      /The picture model made no picture: The plan is used up\./,
    );
    assert.equal(sign(alone).lettering?.text, "Sommer");
    await assert.rejects(
      run({ ...alone, generate: undefined }, "change_name", { name: "Winter" }),
      /This client makes no pictures/,
    );
    await assert.rejects(
      run({ ...alone, attachment: undefined }, "change_name", {
        name: "Winter",
      }),
      /This client makes no pictures/,
    );
  });

  it("takes a name or a picture, and says which designs hold one", async () => {
    const { space } = chat([[JOINED]]);
    for (const both of [{}, { name: "Sommer", picture: "a.png" }]) {
      await assert.rejects(
        run(space, "change_name", both),
        /Give the new name, or a picture of a name/,
      );
    }
    const two = signDocument();
    const several = chat(
      [[JOINED]],
      applyAll(two, [
        {
          type: "add-object",
          layer: two.layers[0]?.id as string,
          index: 0,
          object: { ...(two.objects.sign as Path), id: "other" },
        },
      ]).document,
    );
    await assert.rejects(
      run(several.space, "change_name", { name: "Sommer" }),
      /Several designs hold a name to change: .*sign \(Schild Muster, Muster\).*Say which with id\./,
    );
    const bare = chat([[JOINED]], signDocument(null));
    await assert.rejects(
      run(bare.space, "change_name", { name: "Sommer" }),
      /No design here holds a name to change/,
    );
  });
});

describe("the job of a name", () => {
  it("tells where no picture could be laid into the design, or it went meanwhile", async () => {
    const white = {
      width: 30,
      height: 30,
      rgba: new Uint8Array(3600).fill(255),
    };
    const files = new Map<string, Uint8Array>();
    const { generate } = painter([[]], files, () => white);
    const history = new History(signDocument());
    const told: unknown[] = [];
    const host = {
      document: () => history.document,
      generate,
      read: (file: string) => files.get(file) as Uint8Array,
      step: () => assert.fail("Nothing takes the place of the design."),
    };
    const { make, hooks } = await letteringAsk(
      host,
      { id: "sign", text: "Sommer" },
      { done: (done) => told.push(done) },
    );
    hooks.ready(await make());
    assert.deepEqual(told, [null]);
    // Without anyone to tell, it is as quiet.
    const quiet = await letteringAsk(host, { id: "sign", text: "Sommer" });
    quiet.hooks.ready(await quiet.make());
    await assert.rejects(
      letteringAsk(host, { id: "gone", text: "Sommer" }),
      /That object holds no name to change/,
    );
    const space: Workspace = {
      history,
      client: "Claude Code",
      changed: () => {},
      generate,
      attachment: host.read,
      nameOf: () => ({
        id: "sign",
        text: "Sommer",
        area: { x: 0, y: 0, width: 1, height: 1 },
        frame: { x: 0, y: 0, width: 1, height: 1 },
      }),
    };
    await assert.rejects(
      run(space, "change_name", { picture: [...files.keys()][0] }),
      /That picture shows no shape/,
    );
  });
});

describe("a template with a name within its outline", () => {
  it("lists the name as a field, and draws another where one is given", async () => {
    const { space, jobs } = chat([[JOINED]]);
    assert.deepEqual(await run(space, "save_template", { name: "Schild" }), {
      name: "Schild",
      texts: [],
      names: [{ name: "Name", value: "Muster" }],
      parameters: [],
    });
    const listed = await run(space, "list_templates", {});
    assert.deepEqual(listed.templates, [
      {
        name: "Schild",
        objects: 1,
        texts: [],
        names: [{ name: "Name", value: "Muster" }],
        parameters: [],
      },
    ]);
    // With the name that it has, it comes in as it is, and draws nothing.
    const same = await run(space, "insert_template", {
      name: "Schild",
      values: { Name: "Muster" },
    });
    assert.equal(same.names, undefined);
    const answer = await run(space, "insert_template", {
      name: "Schild",
      values: { Name: " Sommer " },
      x: 150,
    });
    const [id] = answer.ids as [string];
    assert.deepEqual(answer.names, [
      { id, name: "Sommer", job: "pictures-1", drafts: 2 },
    ]);
    await ended(jobs, { job: "pictures-1" });
    assert.equal(sign(space, id).lettering?.text, "Sommer");
    assert.equal(sign(space, id).transform[4], 150);
    // The first one is untouched.
    assert.equal(sign(space).lettering?.text, "Muster");
    await assert.rejects(
      run(space, "insert_template", {
        name: "Schild",
        values: { Name: "M".repeat(61) },
      }),
      /Name: a name has at most 60 characters\./,
    );
    const steps = space.history.steps.length;
    await assert.rejects(
      run({ ...space, generate: undefined }, "insert_template", {
        name: "Schild",
        values: { Name: "Winter" },
      }),
      /This client makes no pictures/,
    );
    assert.equal(space.history.steps.length, steps);
  });
});
