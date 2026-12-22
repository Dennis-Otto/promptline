/**
 * The step of the end-to-end test for the web: the agent reads the page that the user
 * linked, a page that its scripts write, and a drawing that it leads to, in the real
 * session of Electron. Another server on this computer stands in for an X1 in the home
 * network, which no page and no redirect may reach.
 */
import { createServer } from "node:http";

/** A server on this computer that answers by `pages`, and counts what it was asked. */
async function serve(pages) {
  const asked = [];
  const server = createServer((request, response) => {
    asked.push(request.url);
    const page = pages(request.url);
    response.writeHead(page?.status ?? (page ? 200 : 404), page?.headers);
    response.end(page?.body ?? "");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    asked,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

const HTML = { "content-type": "text/html; charset=utf-8" };

export async function webSteps(
  page,
  app,
  { expect, mcpClient, callTool, useFakeClaude },
) {
  const started = Date.now();
  const device = await serve(() => ({ headers: HTML, body: "moved" }));
  const words = "Ein Nistkasten für Blaumeisen hat ein Loch von 28 mm. ";
  const web = await serve((url) => {
    const pages = {
      "/kasten": {
        headers: HTML,
        body: `<title>Nistkasten</title><p>${words.repeat(12)}</p>
          <a href="/plan.svg">Der Plan</a> <a href="/laden">Der Laden</a>
          <a href="/weiter">Weiter</a>
          <img src="/meise.png" alt="Eine Meise" width="400" height="300">`,
      },
      // A page that is empty until its scripts ran, which also ask for the device.
      "/laden": {
        headers: HTML,
        body: `<title>Laden</title><div id="app"></div><script>
          setTimeout(() => {
            document.querySelector("#app").innerHTML =
              "<h1>Geschrieben</h1><p>${words.repeat(3)}</p>";
          }, 100);
          fetch("${device.origin}/move", { mode: "no-cors" }).catch(() => {});
          new Image().src = "${device.origin}/move?x=1";
          new WebSocket("${device.origin.replace("http", "ws")}/live");
        </script>`,
      },
      "/plan.svg": {
        headers: { "content-type": "image/svg+xml" },
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="40mm" height="20mm" viewBox="0 0 40 20"><path d="M0 0H40V20H0Z" fill="none" stroke="#f00"/></svg>',
      },
      "/weiter": {
        status: 302,
        headers: { location: `${device.origin}/move?redirect` },
      },
    };
    return pages[url];
  });
  const done = await useFakeClaude(page);
  const client = await mcpClient(page, "e2e-web");
  try {
    if (!client) {
      return;
    }
    await app.evaluate((_electron, origin) => {
      process.env.PROMPTLINE_WEB_STAND_IN = origin;
    }, web.origin);
    const refusal = async (url) => {
      const answer = await client.callTool({
        name: "read_web_page",
        arguments: { url },
      });
      return answer.isError ? answer.content[0].text : "none";
    };
    expect(
      (await refusal(`${web.origin}/kasten`)).startsWith(
        "You weren't given this address",
      ),
      "The agent opened an address that nobody gave it.",
    );
    // The user's message gives the address.
    await page.click('[data-panel="chat"]');
    const prompt = '.composer textarea[name="prompt"]';
    await page.fill(prompt, `Bau das nach: ${web.origin}/kasten`);
    await page.press(prompt, "Enter");
    // The stand-in works until it is stopped; the message stays in the chat.
    await page.waitForFunction(
      () => document.body.classList.contains("thinking"),
      null,
      { timeout: 30_000 },
    );
    await page.waitForSelector("#messages .message.user");
    await page.evaluate(() => window.app.stopChat());
    await page.waitForFunction(
      () => !document.body.classList.contains("thinking"),
      null,
      { timeout: 30_000 },
    );
    const box = await callTool(client, "read_web_page", {
      url: `${web.origin}/kasten`,
    });
    expect(
      box.title === "Nistkasten" &&
        box.text.includes("Loch von 28 mm") &&
        box.links.length === 3 &&
        box.pictures[0]?.shows === "Eine Meise",
      `The page of the user reads ${JSON.stringify(box)}.`,
    );
    const shop = await client.callTool({
      name: "read_web_page",
      arguments: { url: `${web.origin}/laden`, look: true },
    });
    const read = JSON.parse(
      shop.content.find((each) => each.type === "text").text,
    );
    expect(
      read.text.startsWith("Geschrieben") &&
        shop.content.some(
          (each) => each.type === "image" && each.data.length > 1000,
        ),
      `A page that its scripts write reads ${JSON.stringify(read)}.`,
    );
    const plan = await callTool(client, "read_web_page", {
      url: `${web.origin}/plan.svg`,
    });
    const placed = await callTool(client, "import_svg", { files: [plan.file] });
    expect(
      plan.next.startsWith("import_svg") && placed,
      `The drawing of the page gives ${JSON.stringify({ plan, placed })}.`,
    );
    await page.evaluate(() => window.app.undo());
    const redirected = await refusal(`${web.origin}/weiter`);
    expect(
      redirected.includes("can't be read") && device.asked.length === 0,
      `A page reached the device: ${JSON.stringify({ redirected, asked: device.asked })}.`,
    );
    // Off the web, as the settings say.
    await page.evaluate(() => window.app.setSettings({ webAccess: false }));
    const off = await refusal(`${web.origin}/kasten`);
    await page.evaluate(() => window.app.setSettings({ webAccess: true }));
    expect(
      off.startsWith("The user keeps the chat off the web"),
      `Off the web, the tool says "${off}".`,
    );
  } finally {
    await app.evaluate(() => {
      delete process.env.PROMPTLINE_WEB_STAND_IN;
    });
    await client?.close();
    await done();
    await Promise.all([web.close(), device.close()]);
  }
  console.log(`the web: ${Date.now() - started} ms`);
}
