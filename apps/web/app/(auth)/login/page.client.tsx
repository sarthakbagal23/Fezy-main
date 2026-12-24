"use client";

import { Button, Spinner } from "glisse";
import Link from "next/link";
import { Suspense, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthDivider, AuthPill, AuthSplit, GoogleButton } from "../../../components/auth/AuthSplit";
import { Turnstile } from "../../../components/auth/Turnstile";
import { createBrowserClient } from "../../../lib/supabase";
import { isTurnstileEnabled } from "../../../lib/turnstile-config";

function LoginForm(): JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const captchaRequired = isTurnstileEnabled();
  const [error, setError] = useState<string | null>(() => {
    const e = searchParams.get("error");
    if (e === "missing_code")        return "The verification link is invalid or has expired.";
    if (e === "verification_failed") return "Email verification failed. Please try again.";
    if (e === "oauth_failed")        return "Google sign-in didn\u2019t finish. Please try again.";
    return null;
  });

  const verified = searchParams.get("verified") === "1";

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    if (captchaRequired && !captchaToken) {
      setError("Please complete the bot protection check.");
      return;
    }
    setIsSubmitting(true);

    const supabase = createBrowserClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: captchaToken ? { captchaToken } : {}
    });

    setIsSubmitting(false);

    if (signInError) {
      const msg = signInError.message.toLowerCase();
      if (msg.includes("invalid login") || msg.includes("invalid credentials")) {
        setError("Incorrect email or password.");
      } else if (msg.includes("email not confirmed")) {
        setError("Please verify your email before signing in.");
      } else {
        setError(signInError.message);
      }
      setCaptchaToken(null);
      setCaptchaReset((value) => value + 1);
      return;
    }

    // Honour a safe relative `next` target (e.g. desktop pairing), else open
    // Fezy where people actually work. Preserve old /dashboard links by
    // treating the overview route as the agent's home too.
    // Must be a same-origin path: "//evil.com" and backslash variants are
    // protocol-relative redirects, not paths.
    const nextParam = searchParams.get("next");
    const destination =
      nextParam &&
      nextParam.startsWith("/") &&
      !nextParam.startsWith("//") &&
      !nextParam.includes("\\")
        ? nextParam === "/dashboard" || nextParam.startsWith("/dashboard?")
          ? nextParam.replace("/dashboard", "/dashboard/agent")
          : nextParam
        : "/dashboard/agent";

    router.push(destination);
    router.refresh();
  }

  return (
    <AuthSplit subtitle="Welcome back! Please sign in to continue." title="Sign in">
      <GoogleButton next={searchParams.get("next")} />

      <AuthDivider>or sign in with email</AuthDivider>

      <form className="authx-form" onSubmit={handleSubmit}>
        {verified ? <p className="auth2-verify__hint">Email verified. Please sign in.</p> : null}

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

        <AuthPill icon="lock">
          <input
            aria-label="Password"
            autoComplete="current-password"
            id="password"
            placeholder="Password"
            required
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </AuthPill>

        <div className="authx-row">
          <Link className="auth2-link auth2-link--sm" href="/forgot-password">
            Forgot password?
          </Link>
        </div>

        {captchaRequired ? (
          <Turnstile action="login" onTokenChange={setCaptchaToken} resetKey={captchaReset} />
        ) : null}

        {error ? <p className="auth2-error" role="alert">{error}</p> : null}

        <Button
          aria-busy={isSubmitting || undefined}
          className="authx-submit"
          disabled={isSubmitting}
          size="lg"
          type="submit"
          variant="filled"
        >
          {isSubmitting ? <Spinner size="sm" aria-label="Signing in" /> : "Sign in"}
        </Button>
      </form>

      <p className="authx-footer">
        Don&rsquo;t have an account?{" "}
        <Link className="authx-accent" href="/signup">Sign up</Link>
      </p>
    </AuthSplit>
  );
}

// useSearchParams requires Suspense
export default function LoginPage(): JSX.Element {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
