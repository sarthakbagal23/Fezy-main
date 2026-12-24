import { NextResponse } from "next/server";
import { sendEmail } from "../../../../lib/email";
import {
  generateCode,
  isValidEmail,
  isWithinCooldown,
  normalizeEmail,
  renderOtpEmail,
  storeCode,
  type OtpRow
} from "../../../../lib/otp";
import { enforceIpRateLimit } from "../../../../lib/rate-limit";
import { getSupabaseServiceClient } from "../../../../lib/supabase";
import { getOrCreateDefaultWorkspace } from "../../../../lib/workspaces";
import { parseJsonBody, RequestBodyError } from "../../../../lib/request-body";
import { verifyTurnstile } from "../../../../lib/turnstile";

type SignUpBody = {
  email?: unknown;
  password?: unknown;
  /** Resending a code for an account that already exists but isn't confirmed. */
  resend?: unknown;
  captchaToken?: unknown;
};

/**
 * POST /api/auth/signup
 *
 * Creates the account and emails a Fezy-branded verification code.
 *
 * The user is created through the admin API with `email_confirm: false`, which
 * deliberately sends nothing — Supabase's own confirmation email (and its
 * template) is bypassed entirely so verification is a code from Resend.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const rate = await enforceIpRateLimit(request, { bucket: "signup", limit: 10 });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many attempts from this network. Try again later." },
        { status: 429 }
      );
    }

    const body = await parseJsonBody<SignUpBody>(request, 8_000);
    if (!(await verifyTurnstile(request, body.captchaToken, body.resend === true ? "email_verification" : "signup"))) {
      return NextResponse.json(
        { error: "Bot protection could not be verified. Please try again." },
        { status: 400 }
      );
    }
    const email = normalizeEmail(body.email);
    const password = typeof body.password === "string" ? body.password : "";
    const isResend = body.resend === true;

    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }

    if (!isResend && password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServiceClient();

    // Throttle resends per address, independent of the IP limit.
    const { data: existingOtp } = await supabase
      .from("email_otps")
      .select("email, code_hash, expires_at, attempts, last_sent_at")
      .eq("email", email)
      .maybeSingle<OtpRow>();

    if (isWithinCooldown(existingOtp)) {
      return NextResponse.json(
        { error: "A code was just sent. Wait a moment before requesting another." },
        { status: 429 }
      );
    }

    if (!isResend) {
      const { data: created, error: createError } = await supabase.auth.admin.createUser({
        email,
        password,
        // No email is sent by the admin API — Fezy owns verification.
        email_confirm: false
      });

      if (createError) {
        const message = createError.message.toLowerCase();

        // Don't confirm or deny that an address is registered.
        if (!message.includes("already") && !message.includes("registered")) {
          return NextResponse.json({ error: createError.message }, { status: 400 });
        }
      } else if (created.user) {
        try {
          await getOrCreateDefaultWorkspace(supabase, created.user.id, email);
        } catch (workspaceError) {
          console.error(
            "Failed to create default workplace at signup:",
            workspaceError instanceof Error ? workspaceError.message : workspaceError
          );
        }
      }
    }

    const code = generateCode();
    await storeCode(supabase, email, code);

    const sent = await sendEmail({
      to: email,
      subject: "Your Fezy verification code",
      html: renderOtpEmail(code)
    });

    if (!sent) {
      return NextResponse.json(
        { error: "Could not send the verification email. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Signup failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not create your account." }, { status: 500 });
  }
}
