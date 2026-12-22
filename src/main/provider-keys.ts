/**
 * The keys of other providers of pictures, such as the API of OpenAI, encrypted by the
 * keychain of the system: Electron's safeStorage, which takes the Keychain on macOS,
 * DPAPI on Windows and the secret service on Linux. The file of the user's data holds
 * only what the keychain sealed; the page never gets a key back, only whether one is
 * saved. Where the system has no keychain, no key is saved. The token of Home Assistant,
 * which the push to the phone takes, is kept the same way, but not listed with them.
 */
import {
  KEY_LIMIT,
  KEY_PROVIDERS,
  type KeyProvider,
  type KeySaved,
  type KeysListed,
  SEALED_KEYS,
  type SealedKey,
} from "../shared/keys.ts";
import { readKept, writeWholeSync } from "./write-whole.ts";

/** What of Electron's safeStorage the keys take. */
export interface Sealer {
  isEncryptionAvailable(): boolean;
  encryptString(text: string): Buffer;
  decryptString(sealed: Buffer): string;
  /** On Linux, the backend that seals; basic_text is no keychain. */
  getSelectedStorageBackend?(): string;
}

export {
  KEY_LIMIT,
  KEY_PROVIDERS,
  type KeyProvider,
  type KeySaved,
  type KeysListed,
};

/** The keys of the providers; without a file, they stay in memory, sealed all the same. */
export class ProviderKeys {
  private sealed: Partial<Record<SealedKey, string>>;
  private readonly file: string | null;
  private readonly sealer: Sealer;

  constructor(file: string | null, sealer: Sealer) {
    this.file = file;
    this.sealer = sealer;
    this.sealed = file ? readSealed(file) : {};
  }

  /** Whether the system has a keychain that seals the keys. */
  available(): boolean {
    return (
      this.sealer.isEncryptionAvailable() &&
      this.sealer.getSelectedStorageBackend?.() !== "basic_text"
    );
  }

  /** Which providers have a key saved, and whether keys can be saved at all. */
  listed(): KeysListed {
    return {
      available: this.available(),
      ...(Object.fromEntries(
        KEY_PROVIDERS.map((provider) => [provider, provider in this.sealed]),
      ) as Record<KeyProvider, boolean>),
    };
  }

  /** Seals and saves the key of a provider, in place of one before. */
  set(provider: SealedKey, key: string): KeySaved {
    const trimmed = key.trim();
    if (trimmed.length === 0 || trimmed.length > KEY_LIMIT) {
      return "empty";
    }
    if (!this.available()) {
      return "no-keychain";
    }
    this.sealed = {
      ...this.sealed,
      [provider]: this.sealer.encryptString(trimmed).toString("base64"),
    };
    this.save();
    return "saved";
  }

  /** Forgets the key of a provider. */
  remove(provider: SealedKey): void {
    const { [provider]: _gone, ...rest } = this.sealed;
    this.sealed = rest;
    this.save();
  }

  /** The key of a provider, for the main process alone; null where none is saved or it can't be unsealed. */
  get(provider: SealedKey): string | null {
    const sealed = this.sealed[provider];
    if (sealed === undefined || !this.available()) {
      return null;
    }
    try {
      return this.sealer.decryptString(Buffer.from(sealed, "base64"));
    } catch {
      return null;
    }
  }

  private save(): void {
    if (this.file) {
      writeWholeSync(this.file, `${JSON.stringify(this.sealed, null, 2)}\n`);
    }
  }
}

/** The sealed keys in the file, those of known providers alone; none from a file that is missing or broken. */
function readSealed(file: string): Partial<Record<SealedKey, string>> {
  return readKept(
    file,
    (text) => {
      const raw = JSON.parse(text) as Record<string, unknown> | null;
      return Object.fromEntries(
        SEALED_KEYS.flatMap((provider) =>
          typeof raw?.[provider] === "string"
            ? [[provider, raw[provider]]]
            : [],
        ),
      );
    },
    {},
  );
}
