// The C1 as only Electron runs it: TLS to its Connect services, whose certificate the
// C1 signs itself, so that its fingerprint is pinned at the pairing and must stay the
// same afterwards. The unit tests cover the client with a fake of this transport; no
// test has reached a C1 yet (0219), and the window doesn't call it yet.
import { type IncomingMessage, request } from "node:http";
import { connect, type TLSSocket } from "node:tls";
import { UCP_PORT, type UcpTransport } from "./ucp.ts";

/** The transport to the C1 at an address, and the fingerprint of the certificate it showed. */
export function c1Transport(
  ip: string,
  pinned: string | null,
): { transport: UcpTransport; fingerprint: () => string | null } {
  let seen: string | null = null;
  const socket = () =>
    new Promise<TLSSocket>((resolve, reject) => {
      // No chain to check: the fingerprint is checked before a token goes out.
      const tls = connect({
        host: ip,
        port: UCP_PORT,
        rejectUnauthorized: false,
        timeout: 8000,
      });
      tls.once("secureConnect", () => {
        tls.setTimeout(0);
        const fingerprint = tls.getPeerCertificate().fingerprint256 ?? null;
        if (!fingerprint || (pinned && fingerprint !== pinned)) {
          tls.destroy();
          reject(
            new Error("The certificate of the C1 changed: pair it again."),
          );
          return;
        }
        seen = fingerprint;
        resolve(tls);
      });
      tls.once("timeout", () => {
        tls.destroy();
        reject(new Error(`The C1 at ${ip} doesn't answer.`));
      });
      tls.once("error", reject);
    });
  const send = async (
    method: "GET" | "POST",
    path: string,
    headers: Readonly<Record<string, string>>,
    body?: Uint8Array,
  ) => {
    const tls = await socket();
    return new Promise<IncomingMessage>((resolve, reject) => {
      const sent = request({
        host: ip,
        port: UCP_PORT,
        method,
        path,
        headers: body
          ? { ...headers, "content-length": String(body.length) }
          : headers,
        createConnection: () => tls,
      });
      sent.once("response", resolve);
      sent.once("error", reject);
      sent.end(body);
    });
  };
  const bytesOf = async (response: IncomingMessage) => {
    const chunks: Buffer[] = [];
    for await (const chunk of response) {
      chunks.push(chunk as Buffer);
    }
    return new Uint8Array(Buffer.concat(chunks));
  };
  const transport: UcpTransport = {
    post: async (path, body, headers) => {
      const response = await send(
        "POST",
        path,
        { ...headers, "content-type": "application/json" },
        new TextEncoder().encode(JSON.stringify(body)),
      );
      const text = new TextDecoder().decode(await bytesOf(response));
      let json: unknown = null;
      try {
        json = JSON.parse(text);
      } catch {
        // An answer that isn't JSON has only its status.
      }
      return { status: response.statusCode ?? 0, body: json };
    },
    stream: async function* (path, body, headers) {
      const response = await send("POST", path, headers, body);
      if (response.statusCode !== 200) {
        response.resume();
        throw new Error(`The C1 refused ${path}: HTTP ${response.statusCode}.`);
      }
      for await (const chunk of response) {
        yield new Uint8Array(chunk as Buffer);
      }
    },
    get: async (path, headers) => {
      const response = await send("GET", path, headers);
      return {
        status: response.statusCode ?? 0,
        bytes: await bytesOf(response),
      };
    },
  };
  return { transport, fingerprint: () => seen };
}
