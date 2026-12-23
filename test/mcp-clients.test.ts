import assert from "node:assert/strict";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  AllowedClients,
  claudeCommand,
  NAME_LIMIT,
  TOKEN_PREFIX,
  USE_INTERVAL,
} from "../src/main/mcp/clients.ts";
import { startMcp } from "../src/main/mcp/server.ts";
import { filesPutAside } from "../src/main/write-whole.ts";
import { mcpClientsHtml, whenText } from "../src/renderer/mcp-clients-view.ts";
import { History } from "../src/shared/document/history.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { tempFolder } from "./temp.ts";

function folder(): string {
  return tempFolder("promptline-clients-");
}

describe("the clients that the user allows", () => {
  it("each get a token of their own, which the file keeps only as its hash", () => {
    const file = path.join(folder(), "mcp-clients.json");
    let time = Date.parse("2026-12-06T02:00:00Z");
    const clients = new AllowedClients(file, () => new Date(time));
    const made = clients.allow("  Claude Code im Terminal ");
    assert.ok("token" in made);
    assert.equal(made.client.name, "Claude Code im Terminal");
    assert.equal(made.client.created, "2026-12-06T02:00:00.000Z");
    assert.ok(made.token.startsWith(TOKEN_PREFIX));
    assert.ok(made.token.length > 40);
    const text = readFileSync(file, "utf8");
    assert.equal(text.includes(made.token), false);
    assert.match(text, /"hash": "[0-9a-f]{64}"/);
    // A token of its own for the second, and the name of each found by its token.
    const other = clients.allow("Cursor");
    assert.ok("token" in other);
    assert.notEqual(other.token, made.token);
    assert.equal(clients.get(made.token), "Claude Code im Terminal");
    assert.equal(clients.get(other.token), "Cursor");
    assert.equal(clients.get("pl_wrong"), undefined);
    // The last use, written again only after a while.
    assert.equal(clients.list()[0]?.lastUsed, "2026-12-06T02:00:00.000Z");
    time += USE_INTERVAL - 1;
    clients.get(made.token);
    assert.equal(clients.list()[0]?.lastUsed, "2026-12-06T02:00:00.000Z");
    time += 1;
    clients.get(made.token);
    assert.equal(clients.list()[0]?.lastUsed, "2026-12-06T02:01:00.000Z");
    // The next start reads them again, without their hashes in the list.
    const again = new AllowedClients(file);
    assert.deepEqual(
      again.list().map((each) => [each.name, Object.keys(each).sort()]),
      [
        ["Claude Code im Terminal", ["created", "id", "lastUsed", "name"]],
        ["Cursor", ["created", "id", "lastUsed", "name"]],
      ],
    );
    assert.equal(again.get(other.token), "Cursor");
  });

  it("refuse a name that is empty, too long or taken, and take a client back", () => {
    const clients = new AllowedClients(null);
    assert.deepEqual(clients.allow("   "), { refused: "name" });
    assert.deepEqual(clients.allow("x".repeat(NAME_LIMIT + 1)), {
      refused: "name",
    });
    const made = clients.allow("Cursor");
    assert.ok("token" in made);
    assert.deepEqual(clients.allow("cursor"), { refused: "taken" });
    // The steps of the chat's agents and of the app carry their names.
    for (const own of ["Claude Code", " codex ", "PROMPTLINE"]) {
      assert.deepEqual(clients.allow(own), { refused: "taken" });
    }
    assert.ok("token" in clients.allow("Claude Code in the terminal"));
    assert.equal(clients.revoke("gone"), false);
    assert.equal(clients.revoke(made.client.id), true);
    assert.equal(clients.get(made.token), undefined);
    assert.deepEqual(
      clients.list().map((client) => client.name),
      ["Claude Code in the terminal"],
    );
    assert.equal(
      claudeCommand("http://127.0.0.1:47321/mcp", "pl_abc"),
      'claude mcp add --transport http promptline http://127.0.0.1:47321/mcp --header "Authorization: Bearer pl_abc"',
    );
  });

  it("start with none from a file that is missing or broken, and leave out what isn't a client", () => {
    const where = folder();
    const file = path.join(where, "mcp-clients.json");
    assert.deepEqual(new AllowedClients(file).list(), []);
    filesPutAside();
    writeFileSync(file, "{");
    assert.deepEqual(new AllowedClients(file).list(), []);
    // Put aside, not written over, and the window says so once.
    assert.deepEqual(readdirSync(where), filesPutAside());
    writeFileSync(file, JSON.stringify({ not: "a list" }));
    assert.deepEqual(new AllowedClients(file).list(), []);
    const good = {
      id: "a",
      name: "A",
      created: "2026-12-06T00:00:00.000Z",
      hash: "0".repeat(64),
    };
    writeFileSync(
      file,
      JSON.stringify([
        good,
        null,
        "text",
        { ...good, id: 1 },
        { ...good, name: 2 },
        { ...good, created: 3 },
        { ...good, hash: "short" },
        { ...good, hash: 4 },
        { ...good, lastUsed: 5 },
        { ...good, id: "b", lastUsed: "2026-12-06T01:00:00.000Z" },
      ]),
    );
    assert.deepEqual(
      new AllowedClients(file).list().map((each) => each.id),
      ["a", "b"],
    );
  });

  it("keep a call allowed when the file can't be written", () => {
    const where = folder();
    const clients = new AllowedClients(path.join(where, "mcp-clients.json"));
    const made = clients.allow("Agent");
    assert.ok("token" in made);
    rmSync(where, { recursive: true });
    assert.equal(clients.get(made.token), "Agent");
    assert.ok(clients.list()[0]?.lastUsed);
    // A new one isn't allowed then, as nobody sees its token; one taken back is gone.
    assert.throws(() => clients.allow("Another"), /ENOENT/);
    assert.deepEqual(
      clients.list().map((client) => client.name),
      ["Agent"],
    );
    assert.throws(() => clients.revoke(made.client.id), /ENOENT/);
    assert.equal(clients.get(made.token), undefined);
  });

  it("call the server by their token, and get 401 once taken back", async () => {
    const clients = new AllowedClients(null);
    const made = clients.allow("Terminal");
    assert.ok("token" in made);
    const history = new History(welcomeDocument());
    const running = await startMcp({
      history,
      clients: new Map(),
      allowed: clients,
      changed: () => {},
    });
    try {
      const client = new Client({ name: "test", version: "1.0.0" });
      await client.connect(
        new StreamableHTTPClientTransport(new URL(running.url), {
          requestInit: {
            headers: { authorization: `Bearer ${made.token}` },
          },
        }),
      );
      await client.callTool({
        name: "add_shape",
        arguments: { kind: "rect", x: 1, y: 2, width: 3, height: 4 },
      });
      assert.deepEqual(history.steps.at(-1)?.author, {
        kind: "agent",
        client: "Terminal",
      });
      await client.close();
      clients.revoke(made.client.id);
      const refused = await fetch(running.url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${made.token}`,
          "content-type": "application/json",
        },
        body: "{}",
      });
      assert.equal(refused.status, 401);
    } finally {
      await running.close();
    }
  });
});

describe("the MCP clients in the settings", () => {
  const clients = [
    {
      id: "a",
      name: "Claude <Code>",
      created: "2026-12-06T02:00:00.000Z",
      lastUsed: "2026-12-06T03:00:00.000Z",
    },
    { id: "b", name: "Cursor", created: "2026-12-06T02:30:00.000Z" },
  ];

  it("list each client with its times and a button that takes it back", () => {
    const html = mcpClientsHtml(
      { clients, url: "http://127.0.0.1:47321/mcp" },
      "de",
    );
    assert.match(html, /<h3>MCP-Clients<\/h3>/);
    assert.match(html, /<span class="name">Claude &lt;Code&gt;<\/span>/);
    assert.match(
      html,
      /data-revoke="a" title="Claude &lt;Code&gt; zurücknehmen: sein Token gilt nicht mehr"><svg[\s\S]*?<span>Zurücknehmen<\/span>/,
    );
    assert.ok(
      html.includes(
        `Erlaubt ${whenText(clients[0]?.created as string, "de")} · zuletzt ${whenText(clients[0]?.lastUsed as string, "de")}`,
      ),
    );
    assert.ok(html.includes("· zuletzt nie"));
    assert.match(html, /placeholder="Claude Code im Terminal">/);
    assert.match(html, /<p class="refusal" hidden><\/p><\/form>$/);
    assert.equal(html.includes("mcp-made"), false);
    assert.equal(html.includes("mcp-no-server"), false);
  });

  it("show the token of a new client once, with the command, and say why a name is refused", () => {
    const made = mcpClientsHtml({
      clients: [],
      url: "http://127.0.0.1:47321/mcp",
      made: {
        name: "Terminal",
        token: "pl_abc",
        command: 'claude mcp add --header "Authorization: Bearer pl_abc"',
      },
    });
    assert.match(made, /The token of Terminal, shown only this once:/);
    assert.match(
      made,
      /<code class="token">pl_abc<\/code><button type="button" class="copy" data-copy="pl_abc" title="Copy"/,
    );
    assert.match(
      made,
      /<code class="command">claude mcp add --header &quot;Authorization: Bearer pl_abc&quot;<\/code>/,
    );
    assert.match(made, /No client allowed yet\./);
    const bare = mcpClientsHtml({
      clients: [],
      url: null,
      made: { name: "Agent", token: "pl_x", command: null },
      refused: "taken",
    });
    assert.equal(bare.includes("Claude Code in a terminal:"), false);
    assert.match(bare, /The MCP server didn&#39;t start/);
    assert.match(bare, /aria-invalid="true"/);
    assert.match(
      bare,
      /<p class="refusal">Another client has this name already\.<\/p>/,
    );
  });
});
