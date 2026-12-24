"use client";

import { Button, Spinner } from "glisse";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthShell } from "../../../components/auth/AuthShell";
import { Turnstile } from "../../../components/auth/Turnstile";
import { createBrowserClient } from "../../../lib/supabase";
import { isTurnstileEnabled } from "../../../lib/turnstile-config";

export default function ForgotPasswordPage(): JSX.Element {
  const [email, setEmail]   = useState("");
  const [sent, setSent]     = useState(false);
  const [error, setError]   = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const captchaRequired = isTurnstileEnabled();

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    if (captchaRequired && !captchaToken) {
      setError("Please complete the bot protection check.");
      return;
    }
    setSubmitting(true);

    const supabase = createBrowserClient();
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      // The server callback exchanges Supabase's one-time PKCE code and
      // writes the recovery session to cookies before rendering the form.
      redirectTo: `${window.location.origin}/api/auth/callback?next=/reset-password`,
      ...(captchaToken ? { captchaToken } : {})
    });

    setSubmitting(false);

    if (resetError) {
      setError(resetError.message);
      setCaptchaToken(null);
      setCaptchaReset((value) => value + 1);
      return;
    }

    // Always show the success state — don't reveal whether the email exists
    setSent(true);
  }

  if (sent) {
    return (
      <AuthShell title="Check your inbox">
        <div className="auth2-verify">
          <p className="auth2-verify__body">
            If an account exists for <strong>{email}</strong>, you&rsquo;ll receive a
            password reset link shortly.
          </p>
          <p className="auth2-verify__hint">Check your spam folder if it doesn&rsquo;t arrive.</p>
          <Link className="auth2-link" href="/login">
            Back to sign in
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      subtitle="Enter your email and we'll send you a reset link."
      title="Forgot your password?"
    >
      <form className="auth2-form" onSubmit={handleSubmit}>
        <div className="auth2-field">
          <label className="auth2-label" htmlFor="email">
            Email
          </label>
          <input
            autoComplete="email"
            className="auth2-input"
            id="email"
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <Turnstile action="password_reset" onTokenChange={setCaptchaToken} resetKey={captchaReset} />

        {error ? <p className="auth2-error" role="alert">{error}</p> : null}

        <Button aria-busy={submitting || undefined} className="auth2-btn" disabled={submitting} type="submit" variant="filled">
          {submitting ? <Spinner size="sm" aria-label="Sending reset link" /> : "Send reset link"}
        </Button>
      </form>

      <p className="auth2-footer-text">
        <Link className="auth2-link" href="/login">
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}
