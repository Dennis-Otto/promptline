import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { tempFolder } from "./temp.ts";

/** Runs a test file with this text as `npm test` does. */
function ran(text: string) {
  const file = path.join(tempFolder("promptline-network-"), "asks.test.ts");
  writeFileSync(
    file,
    `import dgram from "node:dgram";
import net from "node:net";
import { connect } from "node:tls";
import { it } from "node:test";
${text}`,
  );
  const { NODE_TEST_CONTEXT: _, ...env } = process.env;
  const run = spawnSync(
    process.execPath,
    [path.resolve("scripts", "unit-tests.mjs"), "--test", file],
    { env, encoding: "utf8" },
  );
  return { status: run.status, said: `${run.stdout}${run.stderr}` };
}

describe("the guard of the network", () => {
  it("fails a test file that would ask the network, and names where", () => {
    const { status, said } = ran(`it("asks", async () => {
  const socket = dgram.createSocket("udp4");
  // As the search for the devices of xTool, then with the parts of a buffer.
  socket.send("who is there", 5353, "224.0.0.251", () => {});
  socket.send(new Uint8Array(4), 0, 4, 25353, "192.0.2.9");
  socket.close();
  const refused = (opened) => new Promise((resolve) => opened.once("error", resolve));
  for (const open of [
    () => net.connect({ host: "192.0.2.10", port: 28900 }),
    () => net.connect(80, "192.0.2.11"),
    () => new net.Socket().connect(80, "192.0.2.12"),
    () => connect({ host: "192.0.2.13", port: 443 }),
  ]) {
    const { code } = await refused(open());
    if (code !== "ENETUNREACH") throw new Error(code);
  }
});`);
    assert.match(said, /pass 1/);
    assert.equal(status, 1, said);
    assert.match(
      said,
      /would send beyond this computer: udp 224\.0\.0\.251, udp 192\.0\.2\.9, tcp 192\.0\.2\.10, tcp 192\.0\.2\.11, tcp 192\.0\.2\.12, tcp 192\.0\.2\.13\./,
    );
  });

  it("lets a test talk to itself on this computer", () => {
    const { status, said } = ran(`it("talks", async () => {
  const server = net.createServer((socket) => socket.end("hello"));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  for (const opened of [net.connect(port, "127.0.0.1"), net.connect({ port, host: "localhost", family: 4 })]) {
    let heard = "";
    for await (const chunk of opened) heard += chunk;
    if (heard !== "hello") throw new Error(heard);
  }
  server.close();
  const [one, other] = [dgram.createSocket("udp4"), dgram.createSocket("udp4")];
  await new Promise((resolve) => one.bind(0, "127.0.0.1", resolve));
  const heard = new Promise((resolve) => one.once("message", (bytes) => resolve(String(bytes))));
  other.send("hello", one.address().port, "127.0.0.1");
  if ((await heard) !== "hello") throw new Error("no packet");
  one.close();
  other.close();
});`);
    assert.equal(status, 0, said);
  });
});
