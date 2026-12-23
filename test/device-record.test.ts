/**
 * The record of a paired device in its file, the token of the pairing sealed where the
 * system can.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { recordStore, type Sealing } from "../src/main/device-record.ts";
import { tempFolder } from "./temp.ts";

interface Kept {
  readonly ip: string;
  readonly token: string;
}

const RECORD: Kept = { ip: "192.0.2.10", token: "token-1" };

/** A keychain that turns a token round, and counts what it opened. */
function keychain() {
  const turned = (text: string) => [...text].reverse().join("");
  const opened: string[] = [];
  const sealing: Sealing = {
    seal: turned,
    open: (sealed) => {
      opened.push(sealed);
      return turned(sealed);
    },
  };
  return { sealing, opened };
}

/** A system without a keychain, as a Linux without a keyring. */
const NONE: Sealing = { seal: () => null, open: () => "" };

describe("the record of a paired device", () => {
  it("keeps the token sealed in its file, which it reads once", () => {
    const file = path.join(tempFolder("promptline-record-"), "x1.json");
    const { sealing, opened } = keychain();
    const store = recordStore<Kept>(file, sealing);
    assert.equal(store.read(), null);
    store.write(RECORD);
    assert.deepEqual(store.read(), RECORD);
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), {
      ip: "192.0.2.10",
      secret: "1-nekot",
    });
    // The next start of the app opens it once, however often the status asks.
    const next = recordStore<Kept>(file, sealing);
    assert.deepEqual(next.read(), RECORD);
    assert.deepEqual(next.read(), RECORD);
    assert.deepEqual(opened, ["1-nekot"]);
    next.write(null);
    assert.equal(next.read(), null);
    assert.equal(recordStore<Kept>(file, sealing).read(), null);
  });

  it("keeps the token while the app runs where the system can't seal it, and never in the file", () => {
    const file = path.join(tempFolder("promptline-record-"), "x1.json");
    const store = recordStore<Kept>(file, NONE);
    store.write(RECORD);
    // Paired, the device is asked with its token, not to be paired again at once.
    assert.deepEqual(store.read(), RECORD);
    assert.equal(readFileSync(file, "utf8").includes("token-1"), false);
    // After the next start it asks for its button.
    assert.deepEqual(recordStore<Kept>(file, NONE).read(), {
      ip: "192.0.2.10",
      token: "",
    });
  });

  it("keeps a device without a token, and none where the file or the keychain fails", () => {
    const file = path.join(tempFolder("promptline-record-"), "x1.json");
    const { sealing } = keychain();
    recordStore<Kept>(file, sealing).write({ ...RECORD, token: "" });
    assert.deepEqual(recordStore<Kept>(file, sealing).read(), {
      ip: "192.0.2.10",
      token: "",
    });
    recordStore<Kept>(file, sealing).write(RECORD);
    const locked: Sealing = {
      ...sealing,
      open: () => {
        throw new Error("The keychain is another's.");
      },
    };
    assert.equal(recordStore<Kept>(file, locked).read(), null);
    // A keychain that doesn't open it leaves the file, for the start on which it does.
    assert.deepEqual(recordStore<Kept>(file, sealing).read(), RECORD);
    // A file cut off is put aside rather than written over.
    writeFileSync(file, '{ "ip": "192.0');
    const broken = recordStore<Kept>(file, sealing);
    assert.equal(broken.read(), null);
    broken.write(RECORD);
    const [record, aside] = readdirSync(path.dirname(file)).sort();
    assert.equal(record, "x1.json");
    assert.match(String(aside), /^x1\.json\.broken-/);
  });
});
