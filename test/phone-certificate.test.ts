import assert from "node:assert/strict";
import { createPrivateKey, X509Certificate } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { request } from "node:https";
import path from "node:path";
import { describe, it } from "node:test";
import { connect } from "node:tls";
import {
  CERTIFICATE_DAYS,
  madeCertificate,
  phoneCertificate,
  RENEW_DAYS,
} from "../src/main/phone/certificate.ts";
import { PORT_TRIES } from "../src/main/phone/server.ts";
import { call, folder, served } from "./phone-helpers.ts";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-10T09:00:00Z");

/**
 * A request to the HTTPS bridge that trusts Promptline's own certificate, as Safari
 * does once the user visits the site past its warning; any other is refused.
 */
function secure(
  port: number,
  address: string,
  trusted: string | null,
  method = "GET",
): Promise<{
  status: number;
  headers: Record<string, string | string[] | undefined>;
  certificate: string;
}> {
  return new Promise((resolve, reject) => {
    const asked = request(
      {
        host: "127.0.0.1",
        port,
        path: address,
        method,
        // Only the certificate that the test made, for 127.0.0.1; none at all where
        // it trusts nothing but the computer's own authorities.
        ...(trusted ? { ca: trusted } : {}),
      },
      (answer) => {
        const certificate = (
          answer.socket as unknown as {
            getPeerCertificate(): { subject: { CN: string } };
          }
        ).getPeerCertificate().subject.CN;
        answer.resume();
        answer.on("end", () =>
          resolve({
            status: answer.statusCode as number,
            headers: answer.headers,
            certificate,
          }),
        );
      },
    );
    asked.on("error", reject);
    asked.end();
  });
}

describe("the certificate of the HTTPS bridge", () => {
  it("is one that iOS takes for a server: its own key, P-256, 397 days, serverAuth, the addresses", () => {
    const { key, cert } = madeCertificate(["192.168.1.20", "10.0.0.5"], NOW);
    const certificate = new X509Certificate(cert);
    assert.equal(certificate.subject, "CN=Promptline");
    assert.equal(certificate.issuer, "CN=Promptline");
    assert.equal(certificate.ca, false);
    assert.ok(certificate.verify(certificate.publicKey));
    assert.ok(certificate.checkPrivateKey(createPrivateKey(key)));
    assert.equal(
      certificate.publicKey.asymmetricKeyDetails?.namedCurve,
      "prime256v1",
    );
    assert.deepEqual(certificate.keyUsage, ["1.3.6.1.5.5.7.3.1"]);
    assert.equal(
      certificate.subjectAltName,
      "DNS:promptline.local, IP Address:192.168.1.20, IP Address:10.0.0.5",
    );
    assert.equal(Date.parse(certificate.validFrom), NOW - DAY);
    assert.equal(Date.parse(certificate.validTo), NOW + CERTIFICATE_DAYS * DAY);
    // Below what browsers take of a certificate, and positive serials, new each time.
    assert.ok(CERTIFICATE_DAYS < 398);
    assert.match(certificate.serialNumber, /^[0-7][0-9A-F]{31}$/);
    assert.notEqual(
      new X509Certificate(madeCertificate([], NOW).cert).serialNumber,
      certificate.serialNumber,
    );
    assert.equal(
      new X509Certificate(madeCertificate([]).cert).subjectAltName,
      "DNS:promptline.local",
    );
  });

  it("has a serial of 16 bytes that OpenSSL reads each time, as DER wants it", () => {
    for (let made = 0; made < 600; made += 1) {
      const serial = new X509Certificate(madeCertificate([], NOW).cert)
        .serialNumber;
      assert.match(serial, /^[4-7][0-9A-F]{31}$/);
    }
  });

  it("is kept with the user's data, for new addresses too, and made anew before it ends or for a key that isn't its own", () => {
    const file = path.join(folder(), "phone-certificate.json");
    const first = phoneCertificate(file, ["192.168.1.20"], NOW);
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), first);
    // The same, later, and for other addresses, such as WSL's after a start of
    // Windows: Safari, which knows it, warns no more.
    assert.deepEqual(phoneCertificate(file, [], NOW + 100 * DAY), first);
    assert.deepEqual(phoneCertificate(file, ["192.168.1.20"]), first);
    assert.deepEqual(
      phoneCertificate(file, ["192.168.1.20", "172.28.80.1"], NOW),
      first,
    );
    // The end near: a new one, for the addresses as they are now.
    const later = NOW + (CERTIFICATE_DAYS - RENEW_DAYS) * DAY;
    const third = phoneCertificate(file, ["10.0.0.5"], later);
    assert.notDeepEqual(third, first);
    const renewed = new X509Certificate(third.cert);
    assert.equal(Date.parse(renewed.validTo), later + CERTIFICATE_DAYS * DAY);
    assert.match(String(renewed.subjectAltName), /IP Address:10\.0\.0\.5$/);
    // A key of another one, a file that is no certificate, and none at all.
    writeFileSync(
      file,
      JSON.stringify({ ...third, key: madeCertificate([], NOW).key }),
    );
    assert.notEqual(phoneCertificate(file, [], later).key, third.key);
    for (const kept of [
      "no json",
      "{}",
      JSON.stringify({ key: "", cert: "" }),
    ]) {
      writeFileSync(file, kept);
      const fresh = phoneCertificate(file, [], NOW);
      assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), fresh);
    }
    // Without a file, or one that can't be written: a new one, each time.
    assert.notDeepEqual(
      phoneCertificate(null, [], NOW),
      phoneCertificate(null, [], NOW),
    );
    const nowhere = path.join(folder(), "missing", "phone-certificate.json");
    assert.ok(phoneCertificate(nowhere, [], NOW).cert.includes("CERTIFICATE"));
  });
});

describe("the HTTPS bridge to Safari", () => {
  it("sends a link to Safari on to the page over HTTP, at the address that the phone reached", async () => {
    const certificate = madeCertificate(["127.0.0.1"]);
    const { running } = await served({ certificate });
    try {
      const port = running.securePort as number;
      assert.ok(port > 0 && port !== running.port);
      const code = "A".repeat(32);
      // Nobody signed it: a browser that doesn't know it refuses it, as Safari warns.
      await assert.rejects(
        secure(port, `/handover?c=${code}`, null),
        /self[- ]signed/,
      );
      const sent = await secure(port, `/handover?c=${code}`, certificate.cert);
      assert.equal(sent.status, 302);
      assert.equal(sent.certificate, "Promptline");
      assert.equal(
        sent.headers.location,
        `http://127.0.0.1:${running.port}/handover?c=${code}`,
      );
      assert.equal(sent.headers["cache-control"], "no-store");
      assert.equal(sent.headers["referrer-policy"], "no-referrer");
      // Nothing else: another path, a code that isn't one, none, or another method.
      for (const [address, method] of [
        ["/", "GET"],
        ["/api/hello", "GET"],
        ["/handover", "GET"],
        ["/handover?c=short", "GET"],
        [`/handover?c=${"A".repeat(31)}%2F`, "GET"],
        [`/handover?c=${code}`, "POST"],
      ] as const) {
        const other = await secure(port, address, certificate.cert, method);
        assert.equal(other.status, 404, `${method} ${address}`);
        assert.equal(other.headers.location, undefined);
      }
      // The page itself stays plain HTTP, as before.
      assert.equal((await call(running.port, "GET", "/api/hello")).status, 401);
    } finally {
      await running.close();
    }
  });

  it("answers a request whose address is none, and goes on, as any device of the network may send one", async () => {
    const certificate = madeCertificate(["127.0.0.1"]);
    const { running } = await served({ certificate });
    /** The first line that the bridge answers a line of a request, as it came. */
    const answered = (line: string) =>
      new Promise<string>((resolve, reject) => {
        const socket = connect(
          {
            host: "127.0.0.1",
            port: running.securePort as number,
            ca: certificate.cert,
          },
          () => socket.write(`${line} HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n`),
        );
        socket.once("data", (data: Buffer) => {
          socket.destroy();
          resolve(data.toString().split("\r\n")[0] as string);
        });
        socket.once("error", reject);
      });
    try {
      // What no URL can be made of threw in the main process, where nobody caught it.
      for (const line of ["GET //[", "GET http://[", "OPTIONS *"]) {
        assert.equal(await answered(line), "HTTP/1.1 404 Not Found", line);
      }
      // A link to Safari goes on after it, whatever a browser puts behind its code.
      assert.equal(
        await answered(`GET /handover?c=${"A".repeat(32)}&from=app`),
        "HTTP/1.1 302 Found",
      );
    } finally {
      await running.close();
    }
  });

  it("is none where its certificate fails, and the page runs as before", async () => {
    const { running } = await served({
      certificate: { key: "no key", cert: "no certificate" },
    });
    try {
      assert.equal(running.securePort, null);
      assert.equal((await call(running.port, "GET", "/api/hello")).status, 401);
    } finally {
      await running.close();
    }
  });

  it("takes the port after the page's, and none without a certificate", async () => {
    const certificate = madeCertificate([], NOW);
    const { running: first } = await served();
    assert.equal(first.securePort, null);
    const { running: second } = await served({
      port: first.port,
      certificate,
    });
    try {
      // The next free port after the page's: the one after it, unless a test file that
      // runs beside this one has that one now, as Windows gives out free ports in order.
      assert.ok(
        second.port > first.port && second.port < first.port + PORT_TRIES,
        `${second.port} after ${first.port}`,
      );
      assert.ok((second.securePort as number) > second.port);
    } finally {
      await second.close();
      await first.close();
    }
  });
});
