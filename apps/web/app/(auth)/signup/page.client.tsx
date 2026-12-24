"use client";

import { Button, Spinner } from "glisse";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthDivider, AuthPill, AuthSplit, GoogleButton } from "../../../components/auth/AuthSplit";
import { Turnstile } from "../../../components/auth/Turnstile";
import { isTurnstileEnabled } from "../../../lib/turnstile-config";

type PasswordStrength = {
  score: number; // 0–4
  label: string;
  color: string;
};

function assessPassword(pw: string): PasswordStrength {
  if (!pw) return { score: 0, label: "", color: "" };

  let score = 0;
  if (pw.length >= 8)  score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;

  // Cap at 4
  score = Math.min(score, 4);

  const labels = ["", "Weak", "Fair", "Good", "Strong"];
  const colors = ["", "#ef4444", "#f59e0b", "#3b82f6", "#22c55e"];

  return { score, label: labels[score], color: colors[score] };
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export default function SignUpPage(): JSX.Element {
  const router = useRouter();
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm]   = useState("");
  const [error, setError]       = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  const strength = assessPassword(password);
  const passwordsMatch = confirm === "" || password === confirm;
  const canSubmit =
    isValidEmail(email) &&
    strength.score >= 2 &&
    password === confirm &&
    confirm.length > 0;
  const captchaRequired = isTurnstileEnabled();

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!canSubmit) return;

    setError(null);
    if (captchaRequired && !captchaToken) {
      setError("Please complete the bot protection check.");
      return;
    }
    setSubmitting(true);

    // Muse creates the account and emails a 6-digit code itself, so Supabase
    // never sends a confirmation link. Verification happens on /verify-email.
    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password, captchaToken }),
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? "Could not create your account.");
        return;
      }

      router.push(`/verify-email?email=${encodeURIComponent(email)}`);
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
      setCaptchaToken(null);
      setCaptchaReset((value) => value + 1);
    }
  }

  return (
    <AuthSplit subtitle="Create your account and start texting Fezy in a minute." title="Sign up">
      <GoogleButton label="Sign up with Google" />

      <AuthDivider>or sign up with email</AuthDivider>

      <form className="authx-form" onSubmit={handleSubmit} noValidate>
        <AuthPill icon="mail">
          <input
            aria-label="Email"
            autoComplete="email"
            id="email"
            placeholder="Email"
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </AuthPill>

        <div className="authx-field">
          <AuthPill icon="lock">
            <input
              aria-label="Password"
              autoComplete="new-password"
              id="password"
              minLength={8}
              placeholder="Password"
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </AuthPill>

          {password.length > 0 ? (
            <div className="auth2-strength authx-strength">
              <div className="auth2-strength__bar">
                {[1, 2, 3, 4].map((n) => (
                  <span
                    key={n}
                    className="auth2-strength__segment"
                    style={{
                      background: n <= strength.score ? strength.color : undefined,
                    }}
                  />
                ))}
              </div>
              {strength.label ? (
                <span className="auth2-strength__label" style={{ color: strength.color }}>
                  {strength.label}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="authx-field">
          <AuthPill icon="lock" invalid={confirm.length > 0 && !passwordsMatch}>
            <input
              aria-label="Confirm password"
              autoComplete="new-password"
              id="confirm"
              placeholder="Confirm password"
              required
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </AuthPill>
          {confirm.length > 0 && !passwordsMatch ? (
            <p className="auth2-hint auth2-hint--error authx-hint">Passwords don&rsquo;t match.</p>
          ) : null}
        </div>

        <Turnstile action="signup" onTokenChange={setCaptchaToken} resetKey={captchaReset} />

        {error ? <p className="auth2-error" role="alert">{error}</p> : null}

        <Button
          aria-busy={submitting || undefined}
          className="authx-submit"
          disabled={submitting || !canSubmit}
          size="lg"
          type="submit"
          variant="filled"
        >
          {submitting ? <Spinner size="sm" aria-label="Creating account" /> : "Create account"}
        </Button>
      </form>

      <p className="authx-footer">
        Already have an account?{" "}
        <Link className="authx-accent" href="/login">Sign in</Link>
      </p>

      <p className="authx-footer authx-footer--legal">
        By creating an account you agree to Fezy&rsquo;s{" "}
        <Link className="auth2-link auth2-link--legal" href="/terms">Terms of Service</Link>{" "}
        and{" "}
        <Link className="auth2-link auth2-link--legal" href="/privacy">Privacy Policy</Link>.
      </p>
    </AuthSplit>
  );
}
