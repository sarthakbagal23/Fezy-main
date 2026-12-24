/**
 * Email verification codes, owned by Muse rather than Supabase.
 *
 * Only a SHA-256 hash of each code is persisted, comparisons are
 * timing-safe, codes expire, and attempts are capped — so a stolen database
 * row is useless and a code can't be brute-forced.
 */

import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export const CODE_LENGTH = 6;
export const CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const MAX_ATTEMPTS = 5;
export const RESEND_COOLDOWN_MS = 30 * 1000;

export type OtpRow = {
  email: string;
  code_hash: string;
  expires_at: string;
  attempts: number;
  last_sent_at: string;
};

/** A cryptographically random 6-digit code (leading zeros preserved). */
export function generateCode(): string {
  const max = 10 ** CODE_LENGTH;
  return String(crypto.randomInt(0, max)).padStart(CODE_LENGTH, "0");
}

export function hashCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

/** Constant-time comparison so a wrong code leaks nothing via timing. */
export function codeMatches(code: string, storedHash: string): boolean {
  const candidate = Buffer.from(hashCode(code), "hex");
  const stored = Buffer.from(storedHash, "hex");

  if (candidate.length !== stored.length) {
    return false;
  }

  return crypto.timingSafeEqual(candidate, stored);
}

export function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

/**
 * Stores a freshly issued code for an email, replacing any previous one and
 * resetting the attempt counter.
 */
export async function storeCode(
  supabase: SupabaseClient,
  email: string,
  code: string
): Promise<void> {
  const now = new Date();

  const { error } = await supabase.from("email_otps").upsert(
    {
      email,
      code_hash: hashCode(code),
      expires_at: new Date(now.getTime() + CODE_TTL_MS).toISOString(),
      attempts: 0,
      last_sent_at: now.toISOString()
    },
    { onConflict: "email" }
  );

  if (error) {
    throw new Error(`Could not store verification code: ${error.message}`);
  }
}

/** True if a new code was sent too recently to send another. */
export function isWithinCooldown(row: OtpRow | null): boolean {
  if (!row) return false;
  const last = new Date(row.last_sent_at).getTime();
  return Number.isFinite(last) && Date.now() - last < RESEND_COOLDOWN_MS;
}

export type VerifyOutcome =
  | { ok: true }
  | { ok: false; reason: "missing" | "expired" | "too_many_attempts" | "mismatch" };

/**
 * Checks a submitted code, consuming the stored record on success and
 * incrementing the attempt counter on failure.
 */
export async function consumeCode(
  supabase: SupabaseClient,
  email: string,
  code: string
): Promise<VerifyOutcome> {
  const { data, error } = await supabase
    .from("email_otps")
    .select("email, code_hash, expires_at, attempts, last_sent_at")
    .eq("email", email)
    .maybeSingle<OtpRow>();

  if (error || !data) {
    return { ok: false, reason: "missing" };
  }

  if (new Date(data.expires_at).getTime() < Date.now()) {
    await supabase.from("email_otps").delete().eq("email", email);
    return { ok: false, reason: "expired" };
  }

  if (data.attempts >= MAX_ATTEMPTS) {
    return { ok: false, reason: "too_many_attempts" };
  }

  if (!codeMatches(code, data.code_hash)) {
    await supabase
      .from("email_otps")
      .update({ attempts: data.attempts + 1 })
      .eq("email", email);
    return { ok: false, reason: "mismatch" };
  }

  // Single-use: remove it so the same code can't be replayed.
  await supabase.from("email_otps").delete().eq("email", email);
  return { ok: true };
}

/** The verification email body. Plain, branded, and code-forward. */
export function renderOtpEmail(code: string): string {
  return `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#0a0a0a">
  <h1 style="font-size:20px;font-weight:650;margin:0 0 8px">Confirm your email</h1>
  <p style="font-size:14px;line-height:1.6;color:#525252;margin:0 0 24px">
    Enter this code in Fezy to finish setting up your account.
  </p>
  <div style="font-size:32px;font-weight:700;letter-spacing:10px;text-align:center;padding:18px;border:1px solid #e5e5e5;border-radius:10px;background:#fafafa">
    ${code}
  </div>
  <p style="font-size:13px;line-height:1.6;color:#737373;margin:24px 0 0">
    This code expires in 10 minutes. If you didn&rsquo;t create a Fezy account, you can ignore this email.
  </p>
  <p style="font-size:12px;color:#a3a3a3;margin:28px 0 0">— Fezy</p>
</div>`.trim();
}
