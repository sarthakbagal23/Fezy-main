"use client";

import { Button } from "glisse";
import { Mail } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";
import { AuthShell } from "../../../components/auth/AuthShell";
import { Turnstile } from "../../../components/auth/Turnstile";
import { isTurnstileEnabled } from "../../../lib/turnstile-config";

const CODE_LENGTH = 6;

export default function VerifyEmailClient({ email, error }: { email: string; error?: string }): JSX.Element {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [digits, setDigits] = useState<string[]>(() => Array.from({ length: CODE_LENGTH }, () => ""));
  const [clientError, setClientError] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const captchaRequired = isTurnstileEnabled();
  const code = digits.join("");

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  function updateDigits(nextDigits: string[], focusIndex?: number): void {
    setDigits(nextDigits);
    setClientError(null);
    if (typeof focusIndex === "number") inputRefs.current[focusIndex]?.focus();
  }

  function handleDigitChange(index: number, value: string): void {
    const numericValue = value.replace(/\D/g, "");
    if (!numericValue) {
      const nextDigits = [...digits];
      nextDigits[index] = "";
      updateDigits(nextDigits);
      return;
    }

    const nextDigits = [...digits];
    for (let offset = 0; offset < numericValue.length && index + offset < CODE_LENGTH; offset += 1) {
      nextDigits[index + offset] = numericValue[offset];
    }
    updateDigits(nextDigits, Math.min(index + numericValue.length, CODE_LENGTH - 1));
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>, index: number): void {
    event.preventDefault();
    const pastedDigits = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, CODE_LENGTH - index);
    if (!pastedDigits) return;

    const nextDigits = [...digits];
    for (let offset = 0; offset < pastedDigits.length; offset += 1) {
      nextDigits[index + offset] = pastedDigits[offset];
    }
    updateDigits(nextDigits, Math.min(index + pastedDigits.length, CODE_LENGTH - 1));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number): void {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      event.preventDefault();
      const nextDigits = [...digits];
      nextDigits[index - 1] = "";
      updateDigits(nextDigits, index - 1);
      return;
    }

    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      inputRefs.current[index - 1]?.focus();
    }

    if (event.key === "ArrowRight" && index < CODE_LENGTH - 1) {
      event.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    if (code.length === CODE_LENGTH) return;
    event.preventDefault();
    setClientError("Enter the 6-digit code.");
    inputRefs.current[digits.findIndex((digit) => !digit) || 0]?.focus();
  }

  async function resendCode(): Promise<void> {
    if (!email) return;
    if (captchaRequired && !captchaToken) {
      setClientError("Please complete the bot protection check first.");
      return;
    }

    setResending(true);
    setClientError(null);
    setResendMessage(null);
    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, resend: true, captchaToken })
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setClientError(payload.error ?? "Could not resend the code. Please try again.");
        return;
      }
      setResendMessage("A new code is on its way.");
    } catch {
      setClientError("Could not resend the code. Please try again.");
    } finally {
      setResending(false);
      setCaptchaToken(null);
      setCaptchaReset((current) => current + 1);
    }
  }

  return (
    <AuthShell cardClassName="auth2-card--otp">
      <form action="/api/auth/otp/verify" className="auth2-otp-card" method="post" onSubmit={handleSubmit}>
        <header className="auth2-otp-card__header">
          <div className="auth2-otp-card__halo" aria-hidden="true">
            <span className="auth2-otp-card__icon"><Mail size={29} strokeWidth={1.65} /></span>
          </div>
          <div className="auth2-otp-card__copy">
            <h1>Enter your one-time password</h1>
            <p>We sent a {CODE_LENGTH}-digit code to <strong>{email || "your email"}</strong>. Enter it below to continue.</p>
          </div>
        </header>

        <div className="auth2-otp-card__divider" aria-hidden="true" />

        <input name="email" type="hidden" value={email} />
        <input name="code" type="hidden" value={code} />

        <div className="auth2-otp-card__fields" role="group" aria-label="Six-digit verification code">
          {digits.map((digit, index) => (
            <input
              aria-label={`Digit ${index + 1} of ${CODE_LENGTH}`}
              autoComplete={index === 0 ? "one-time-code" : "off"}
              className="auth2-otp-slot"
              inputMode="numeric"
              key={index}
              maxLength={CODE_LENGTH}
              pattern="[0-9]*"
              ref={(element) => { inputRefs.current[index] = element; }}
              type="text"
              value={digit}
              onChange={(event) => handleDigitChange(index, event.target.value)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              onPaste={(event) => handlePaste(event, index)}
            />
          ))}
        </div>

        <div className="auth2-otp-card__captcha">
          <Turnstile action="email_verification" onTokenChange={setCaptchaToken} resetKey={captchaReset} />
        </div>

        {error || clientError ? <p className="auth2-error" role="alert">{clientError ?? error}</p> : null}
        {resendMessage ? <p className="auth2-otp-card__success" role="status">{resendMessage}</p> : null}

        <Button className="auth2-btn" type="submit" variant="filled">Continue</Button>

        <div className="auth2-otp-card__footer">
          <p>Didn&rsquo;t receive a code?</p>
          <button className="auth2-link auth2-linkbtn" disabled={resending || !email} type="button" onClick={() => void resendCode()}>
            {resending ? "Sending…" : "Resend code"}
          </button>
        </div>
        <Link className="auth2-link auth2-otp-card__back" href="/login">Back to sign in</Link>
      </form>
    </AuthShell>
  );
}
