/**
 * Transactional email via Resend. Used as the Guardian notification fallback
 * when Web Push isn't set up. No-ops cleanly if RESEND_API_KEY isn't set.
 */

import { Resend } from "resend";

export type EmailInput = {
  to: string;
  subject: string;
  html: string;
};

/** Sends an email. Returns true if it was dispatched, false if not configured. */
export async function sendEmail(input: EmailInput): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    return false;
  }

  const from = process.env.RESEND_FROM ?? "Fezy <alerts@usemuse.dev>";

  try {
    const resend = new Resend(apiKey);
    await resend.emails.send({
      from,
      to: input.to,
      subject: input.subject,
      html: input.html
    });
    return true;
  } catch (err) {
    console.error("Email send failed:", err instanceof Error ? err.message : err);
    return false;
  }
}
