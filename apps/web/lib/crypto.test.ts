import { describe, expect, it } from "vitest";
import {
  CRYPTO_VERSION,
  decryptIfEncrypted,
  decryptSecret,
  encryptSecret,
  ensureEncrypted,
  isEncrypted
} from "./crypto";

describe("crypto", () => {
  const secret = "ghp_ExampleToken_abcdefghijklmnopqrstuvwxyz";

  it("round-trips a secret", () => {
    const enc = encryptSecret(secret);
    expect(decryptSecret(enc)).toBe(secret);
  });

  it("produces the versioned format and hides the plaintext", () => {
    const enc = encryptSecret(secret);
    expect(enc.startsWith(`${CRYPTO_VERSION}:`)).toBe(true);
    expect(enc.split(":")).toHaveLength(4);
    expect(enc.includes(secret)).toBe(false);
  });

  it("uses a fresh IV each time (non-deterministic ciphertext)", () => {
    expect(encryptSecret(secret)).not.toBe(encryptSecret(secret));
  });

  it("detects tampering via the auth tag", () => {
    const enc = encryptSecret(secret);
    const parts = enc.split(":");
    const flipped = parts[3][0] === "A" ? "B" : "A";
    const tampered = [parts[0], parts[1], parts[2], flipped + parts[3].slice(1)].join(":");
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it("rejects an unknown version", () => {
    expect(() => decryptSecret("v2:aaaa:bbbb:cccc")).toThrow(/version/i);
  });

  it("rejects a malformed payload", () => {
    expect(() => decryptSecret("not-a-valid-payload")).toThrow();
  });

  it("isEncrypted distinguishes ciphertext from plaintext", () => {
    expect(isEncrypted(encryptSecret(secret))).toBe(true);
    expect(isEncrypted(secret)).toBe(false);
    expect(isEncrypted(123)).toBe(false);
  });

  it("ensureEncrypted is idempotent", () => {
    const enc = encryptSecret(secret);
    expect(ensureEncrypted(enc)).toBe(enc);
    expect(isEncrypted(ensureEncrypted(secret))).toBe(true);
  });

  it("decryptIfEncrypted passes plaintext through and decrypts ciphertext", () => {
    expect(decryptIfEncrypted(secret)).toBe(secret);
    expect(decryptIfEncrypted(encryptSecret(secret))).toBe(secret);
  });
});
