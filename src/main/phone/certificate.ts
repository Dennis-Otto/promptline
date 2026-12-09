/**
 * The certificate of the phone server's HTTPS bridge, which only sends Safari on to the
 * page over plain HTTP: iOS hands an x-safari-https link to Safari, but no x-safari-http
 * one, so the app on the home screen opens Safari by HTTPS. Nobody signed it, so Safari
 * warns about it once; it is made here, a key of P-256 and a certificate of its own, as
 * iOS takes a server's certificate: at most 825 days, here 397, for serverAuth, and the
 * addresses of the computer as it is made in its subjectAltName. Kept with the user's
 * data, so that Safari keeps knowing it, and made anew only before it ends: a new
 * address, such as that of WSL after each start of Windows, would make Safari warn
 * again, and Safari warns about a certificate that nobody signed whatever it names.
 * docs/decisions/0357-the-home-screen-app-opens-safari-by-https-which-promptline-answers-with-a-certificate-of-its-own.md
 */
import {
  createPrivateKey,
  generateKeyPairSync,
  randomBytes,
  sign,
  X509Certificate,
} from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

/** A key and its certificate, both PEM, as the HTTPS server takes them. */
export interface PhoneCertificate {
  readonly key: string;
  readonly cert: string;
}

/** How long a certificate holds, in days: below the 398 that browsers take of one. */
export const CERTIFICATE_DAYS = 397;
/** How long before its end a certificate is made anew, in days. */
export const RENEW_DAYS = 30;
const DAY = 86_400_000;

const joined = (parts: readonly Uint8Array[]): Uint8Array => {
  const whole = new Uint8Array(
    parts.reduce((sum, part) => sum + part.length, 0),
  );
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
};

/** The length of a DER value, short or long as it needs. */
function lengthOf(length: number): Uint8Array {
  if (length < 0x80) {
    return Uint8Array.of(length);
  }
  const bytes: number[] = [];
  for (let rest = length; rest > 0; rest = Math.floor(rest / 256)) {
    bytes.unshift(rest % 256);
  }
  return Uint8Array.of(0x80 | bytes.length, ...bytes);
}

/** A DER value of a tag. */
const tlv = (tag: number, ...parts: Uint8Array[]): Uint8Array => {
  const body = joined(parts);
  return joined([Uint8Array.of(tag), lengthOf(body.length), body]);
};
const sequence = (...parts: Uint8Array[]) => tlv(0x30, ...parts);
const text = (value: string) => new TextEncoder().encode(value);

/** An object identifier from its numbers. */
function oid(dotted: string): Uint8Array {
  const [first, second, ...rest] = dotted.split(".").map(Number) as [
    number,
    number,
    ...number[],
  ];
  const bytes = [40 * first + second];
  for (const arc of rest) {
    const base128 = [arc % 128];
    for (
      let left = Math.floor(arc / 128);
      left > 0;
      left = Math.floor(left / 128)
    ) {
      base128.unshift(0x80 | (left % 128));
    }
    bytes.push(...base128);
  }
  return tlv(0x06, Uint8Array.from(bytes));
}

/** A time as UTCTime, YYMMDDHHMMSSZ, as certificates write the years to 2049. */
function utcTime(time: number): Uint8Array {
  const iso = new Date(time).toISOString();
  const digits = iso.slice(2, 19).replace(/[-T:]/g, "");
  return tlv(0x17, text(`${digits}Z`));
}

const ECDSA_SHA256 = sequence(oid("1.2.840.10045.4.3.2"));
const NAME = sequence(
  tlv(0x31, sequence(oid("2.5.4.3"), tlv(0x0c, text("Promptline")))),
);

/** An extension: its identifier and its value, DER in an octet string. */
const extension = (id: string, value: Uint8Array) =>
  sequence(oid(id), tlv(0x04, value));

/**
 * A new key and its certificate, signed by itself, for the addresses of the computer
 * and promptline.local, from a day before `now` for CERTIFICATE_DAYS.
 */
export function madeCertificate(
  addresses: readonly string[],
  now: number = Date.now(),
): PhoneCertificate {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const serial = randomBytes(16);
  // A positive number, without the bit of a sign, and of 16 bytes: a first byte of 0
  // before one under 0x80 is no DER, which OpenSSL then refused, one time in 256.
  serial[0] = ((serial[0] as number) & 0x7f) | 0x40;
  const names = [
    tlv(0x82, text("promptline.local")),
    ...addresses.map((address) =>
      tlv(0x87, Uint8Array.from(address.split(".").map(Number))),
    ),
  ];
  const tbs = sequence(
    tlv(0xa0, tlv(0x02, Uint8Array.of(2))),
    tlv(0x02, serial),
    ECDSA_SHA256,
    NAME,
    sequence(utcTime(now - DAY), utcTime(now + CERTIFICATE_DAYS * DAY)),
    NAME,
    publicKey.export({ type: "spki", format: "der" }),
    tlv(
      0xa3,
      sequence(
        extension("2.5.29.17", sequence(...names)),
        extension("2.5.29.37", sequence(oid("1.3.6.1.5.5.7.3.1"))),
        extension("2.5.29.19", sequence()),
      ),
    ),
  );
  const signature = sign("sha256", tbs, privateKey);
  const der = sequence(
    tbs,
    ECDSA_SHA256,
    tlv(0x03, Uint8Array.of(0), signature),
  );
  return {
    key: privateKey.export({ type: "pkcs8", format: "pem" }) as string,
    // PEM, as the certificate read back writes itself.
    cert: new X509Certificate(der).toString(),
  };
}

/** Whether a kept certificate still holds a while, with its own key. */
function stillGood(kept: PhoneCertificate, now: number): boolean {
  const certificate = new X509Certificate(kept.cert);
  return (
    Date.parse(certificate.validTo) - now > RENEW_DAYS * DAY &&
    certificate.checkPrivateKey(createPrivateKey(kept.key))
  );
}

/**
 * The certificate kept in a file, or a new one for the addresses where there is none,
 * where it can't be read or ends within RENEW_DAYS, kept there; without a file, a new
 * one each time.
 */
export function phoneCertificate(
  file: string | null,
  addresses: readonly string[],
  now: number = Date.now(),
): PhoneCertificate {
  if (file) {
    try {
      const kept = JSON.parse(readFileSync(file, "utf8")) as PhoneCertificate;
      if (stillGood(kept, now)) {
        return { key: kept.key, cert: kept.cert };
      }
    } catch {
      // None yet, or not one: a new one.
    }
  }
  const made = madeCertificate(addresses, now);
  if (file) {
    try {
      writeFileSync(file, JSON.stringify(made), { mode: 0o600 });
    } catch {
      // Not kept: Safari warns once more at the next start.
    }
  }
  return made;
}
