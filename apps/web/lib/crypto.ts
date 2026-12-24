/**
 * Symmetric encryption for connection secrets at rest.
 *
 * Connection credentials (GitHub token, Supabase service-role key, Supabase
 * access/refresh tokens, Vercel token) are stored in the `connections.config`
 * JSONB column. They are encrypted here before they touch the database and
 * decrypted only in memory, as late as possible, to execute a user-initiated
 * task. The plaintext must never be written to disk or returned to the browser.
 *
 * Scheme: AES-256-GCM (authenticated encryption — tampering is detectable).
 * Key:    CREDENTIAL_ENCRYPTION_KEY, a 32-byte value provided as 64 hex chars.
 *
 * Stored format (single string, colon-delimited, version-prefixed):
 *
 *   v1:<base64(iv)>:<base64(authTag)>:<base64(ciphertext)>
 *
 * The `v1:` prefix is deliberate. It lets us (a) detect at a glance whether a
 * value is already encrypted — used by the one-off migration and the read path
 * to stay idempotent — and (b) rotate to a new scheme later without guessing at
 * the old format.
 */

import crypto from "node:crypto";

/** Current scheme version. Bump when the algorithm or packing changes. */
export const CRYPTO_VERSION = "v1";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12; // 96-bit nonce — the standard/recommended size for GCM
const KEY_BYTES = 32; // AES-256

let cachedKey: Buffer | null = null;

/**
 * Resolves and validates the encryption key from the environment. Cached after
 * first use. Throws a clear error if the key is missing or malformed so a
 * misconfiguration fails loudly at first use rather than silently corrupting
 * data.
 */
function getKey(): Buffer {
  if (cachedKey) {
    return cachedKey;
  }

  const raw = process.env.CREDENTIAL_ENCRYPTION_KEY;

  if (!raw) {
    throw new Error(
      "CREDENTIAL_ENCRYPTION_KEY is not set. Generate one with: " +
        `node -e "console.log(require('crypto').randomBytes(${KEY_BYTES}).toString('hex'))"`
    );
  }

  if (!/^[0-9a-fA-F]{64}$/.test(raw)) {
    throw new Error(
      `CREDENTIAL_ENCRYPTION_KEY must be ${KEY_BYTES} bytes as ${KEY_BYTES * 2} hex characters.`
    );
  }

  cachedKey = Buffer.from(raw, "hex");
  return cachedKey;
}

/**
 * Returns true if `value` is a string already produced by `encryptSecret`
 * (i.e. carries a known version prefix). Cheap, allocation-free check used to
 * make encryption idempotent — safe to call on plaintext or ciphertext.
 */
export function isEncrypted(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(`${CRYPTO_VERSION}:`);
}

/** Encrypts a plaintext secret into the versioned stored format. */
export function encryptSecret(plaintext: string): string {
  if (typeof plaintext !== "string") {
    throw new TypeError("encryptSecret expects a string.");
  }

  const key = getKey();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    CRYPTO_VERSION,
    iv.toString("base64"),
    authTag.toString("base64"),
    ciphertext.toString("base64")
  ].join(":");
}

/**
 * Decrypts a value produced by `encryptSecret`. Throws on an unknown version,
 * a malformed payload, or an authentication-tag mismatch (tamper detection).
 */
export function decryptSecret(payload: string): string {
  if (typeof payload !== "string") {
    throw new TypeError("decryptSecret expects a string.");
  }

  const parts = payload.split(":");

  if (parts.length !== 4) {
    throw new Error("Malformed encrypted payload: expected 4 colon-delimited segments.");
  }

  const [version, ivB64, authTagB64, ciphertextB64] = parts;

  if (version !== CRYPTO_VERSION) {
    throw new Error(`Unsupported crypto version: "${version}".`);
  }

  const key = getKey();
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(authTagB64, "base64");
  const ciphertext = Buffer.from(ciphertextB64, "base64");

  if (iv.length !== IV_BYTES) {
    throw new Error("Malformed encrypted payload: bad IV length.");
  }

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  try {
    // .final() throws if the auth tag doesn't verify — i.e. the ciphertext,
    // IV, tag, or key was altered. We surface that as tamper detection.
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Failed to decrypt secret: authentication failed (data may be tampered).");
  }
}

/**
 * Encrypts a value only if it isn't already encrypted. Idempotent — safe to run
 * over a mix of plaintext and already-encrypted values (used by the write path
 * and the backfill migration).
 */
export function ensureEncrypted(value: string): string {
  return isEncrypted(value) ? value : encryptSecret(value);
}

/**
 * Decrypts a value only if it looks encrypted; otherwise returns it unchanged.
 * Tolerates legacy plaintext rows that predate encryption, so reads don't break
 * before the backfill migration has run.
 */
export function decryptIfEncrypted(value: string): string {
  return isEncrypted(value) ? decryptSecret(value) : value;
}
