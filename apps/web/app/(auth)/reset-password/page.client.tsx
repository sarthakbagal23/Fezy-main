"use client";

import { Button, Spinner } from "glisse";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthShell } from "../../../components/auth/AuthShell";
import { createBrowserClient } from "../../../lib/supabase";

type PasswordStrength = { score: number; label: string; color: string };

function assessPassword(pw: string): PasswordStrength {
  if (!pw) return { score: 0, label: "", color: "" };
  let score = 0;
  if (pw.length >= 8)  score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  score = Math.min(score, 4);
  const labels = ["", "Weak", "Fair", "Good", "Strong"];
  const colors = ["", "#ef4444", "#f59e0b", "#3b82f6", "#22c55e"];
  return { score, label: labels[score], color: colors[score] };
}

export default function ResetPasswordPage(): JSX.Element {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm]   = useState("");
  const [error, setError]       = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone]         = useState(false);
  const [ready, setReady]       = useState(false);

  const strength = assessPassword(password);
  const passwordsMatch = confirm === "" || password === confirm;
  const canSubmit = strength.score >= 2 && password === confirm && confirm.length > 0;

  // The password-reset email first passes through /api/auth/callback, which
  // exchanges Supabase's one-time code and writes the recovery session to
  // cookies. Direct navigation cannot update a password safely.
  useEffect(() => {
    const supabase = createBrowserClient();

    void supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        setError("This password-reset link is invalid or expired. Request a new one.");
      }
      setReady(true);
    });
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!canSubmit) return;

    setError(null);
    setSubmitting(true);

    const supabase = createBrowserClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });

    setSubmitting(false);

    if (updateError) {
      if (updateError.message.toLowerCase().includes("same password")) {
        setError("Please choose a different password from your current one.");
      } else {
        setError(updateError.message);
      }
      return;
    }

    setDone(true);
    setTimeout(() => {
      router.push("/dashboard/agent");
      router.refresh();
    }, 2000);
  }

  if (done) {
    return (
      <AuthShell title="Password updated">
        <div className="auth2-verify">
          <p className="auth2-verify__body">
            Your password has been updated. Redirecting you to your dashboard&hellip;
          </p>
        </div>
      </AuthShell>
    );
  }

  if (!ready) return <AuthShell title="Set new password"><div /></AuthShell>;

  return (
    <AuthShell
      subtitle="Choose a strong password for your account."
      title="Set new password"
    >
      <form className="auth2-form" onSubmit={handleSubmit} noValidate>
        <div className="auth2-field">
          <label className="auth2-label" htmlFor="password">
            New password
          </label>
          <input
            autoComplete="new-password"
            className="auth2-input"
            id="password"
            minLength={8}
            required
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {password.length > 0 ? (
            <div className="auth2-strength">
              <div className="auth2-strength__bar">
                {[1, 2, 3, 4].map((n) => (
                  <span
                    key={n}
                    className="auth2-strength__segment"
                    style={{ background: n <= strength.score ? strength.color : undefined }}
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

        <div className="auth2-field">
          <label className="auth2-label" htmlFor="confirm">
            Confirm new password
          </label>
          <input
            autoComplete="new-password"
            className={`auth2-input${confirm.length > 0 && !passwordsMatch ? " auth2-input--error" : ""}`}
            id="confirm"
            required
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
          {confirm.length > 0 && !passwordsMatch ? (
            <p className="auth2-hint auth2-hint--error">Passwords don&rsquo;t match.</p>
          ) : null}
        </div>

        {error ? <p className="auth2-error" role="alert">{error}</p> : null}

        <Button aria-busy={submitting || undefined} className="auth2-btn" disabled={submitting || !canSubmit} type="submit" variant="filled">
          {submitting ? <Spinner size="sm" aria-label="Updating password" /> : "Update password"}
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
