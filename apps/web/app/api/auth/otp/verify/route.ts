import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { consumeCode, isValidEmail, normalizeEmail } from "../../../../../lib/otp";
import { enforceIpRateLimit } from "../../../../../lib/rate-limit";
import { getSupabaseServiceClient } from "../../../../../lib/supabase";
import { getOrCreateDefaultWorkspace } from "../../../../../lib/workspaces";
import { parseJsonBody, RequestBodyError } from "../../../../../lib/request-body";
import { verifyTurnstile } from "../../../../../lib/turnstile";

type VerifyBody = {
  email?: unknown;
  code?: unknown;
  captchaToken?: unknown;
};

function isFormSubmission(request: Request): boolean {
  return request.headers.get("content-type")?.includes("application/x-www-form-urlencoded") ?? false;
}

async function readVerifyBody(request: Request): Promise<VerifyBody> {
  if (!isFormSubmission(request)) return parseJsonBody<VerifyBody>(request, 4_000);
  const form = await request.formData();
  return {
    email: form.get("email"),
    code: form.get("code"),
    captchaToken: form.get("cf-turnstile-response")
  };
}

function formFailure(request: Request, email: string, error: string): NextResponse {
  const url = new URL("/verify-email", request.url);
  if (email) url.searchParams.set("email", email);
  url.searchParams.set("error", error);
  return NextResponse.redirect(url, 303);
}

const FAILURE_MESSAGES: Record<string, string> = {
  missing: "No code is pending for this address. Request a new one.",
  expired: "That code has expired. Request a new one.",
  too_many_attempts: "Too many incorrect attempts. Request a new code.",
  mismatch: "That code isn't right."
};

/**
 * Establish a cookie-backed session only after Fezy's emailed code has been
 * consumed and the matching Supabase user has been confirmed. The generated
 * magic-link token stays on the server and is redeemed immediately, so the
 * password never has to be retained in browser storage for this handoff.
 */
async function createVerifiedSession(
  request: Request,
  email: string,
  expectedUserId: string
): Promise<NextResponse | null> {
  const service = getSupabaseServiceClient();
  const { data: link, error: linkError } = await service.auth.admin.generateLink({
    type: "magiclink",
    email
  });
  const tokenHash = link.properties?.hashed_token;

  if (linkError || !tokenHash) {
    console.error("Could not generate post-verification session:", linkError?.message ?? "missing token");
    return null;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    console.error("Could not create post-verification session: Supabase public credentials are unavailable.");
    return null;
  }

  const cookieStore = await cookies();
  const response = NextResponse.redirect(new URL("/onboarding", request.url), 303);
  const sessionClient = createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      }
    }
  });

  const { data: sessionData, error: sessionError } = await sessionClient.auth.verifyOtp({
    token_hash: tokenHash,
    type: "magiclink"
  });

  if (sessionError || sessionData.user?.id !== expectedUserId || !sessionData.session) {
    console.error(
      "Could not establish post-verification session:",
      sessionError?.message ?? "unexpected session user"
    );
    return null;
  }

  return response;
}

/**
 * POST /api/auth/otp/verify
 *
 * Validates the emailed code, marks the account confirmed, and starts a
 * cookie-backed Supabase session for the same confirmed account.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const formSubmission = isFormSubmission(request);
  let email = "";
  try {
    const rate = await enforceIpRateLimit(request, { bucket: "otp_verify", limit: 12 });
    if (!rate.allowed) {
      return formSubmission ? formFailure(request, email, "Too many attempts from this network. Try again later.") : NextResponse.json(
        { error: "Too many attempts from this network. Try again later." },
        { status: 429 }
      );
    }

    const body = await readVerifyBody(request);
    email = normalizeEmail(body.email);
    if (!(await verifyTurnstile(request, body.captchaToken, "email_verification"))) {
      return formSubmission ? formFailure(request, email, "Bot protection could not be verified. Please try again.") : NextResponse.json(
        { error: "Bot protection could not be verified. Please try again." },
        { status: 400 }
      );
    }
    const code = typeof body.code === "string" ? body.code.trim() : "";

    if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
      return formSubmission ? formFailure(request, email, "Enter the 6-digit code.") : NextResponse.json({ error: "Enter the 6-digit code." }, { status: 400 });
    }

    // Codes are only issued to invited addresses, but confirming is the step
    // that actually activates an account — so check the list here too.
    const supabase = getSupabaseServiceClient();
    const outcome = await consumeCode(supabase, email, code);

    if (!outcome.ok) {
      return formSubmission ? formFailure(request, email, FAILURE_MESSAGES[outcome.reason] ?? "That code isn't right.") : NextResponse.json(
        { error: FAILURE_MESSAGES[outcome.reason] ?? "That code isn't right." },
        { status: 400 }
      );
    }

    // Find the account and mark its email confirmed. listUsers() is paginated
    // (50/page) — walk the pages, or the lookup silently fails past 50 users.
    let user: { id: string } | undefined;

    for (let page = 1; page <= 40 && !user; page += 1) {
      const { data: list, error: listError } = await supabase.auth.admin.listUsers({
        page,
        perPage: 50
      });

      if (listError) {
        return NextResponse.json({ error: listError.message }, { status: 500 });
      }

      user = list.users.find((u) => u.email?.toLowerCase() === email);

      if (list.users.length < 50) {
        break;
      }
    }

    if (!user) {
      return NextResponse.json({ error: "No account found for this email." }, { status: 404 });
    }

    const { error: updateError } = await supabase.auth.admin.updateUserById(user.id, {
      email_confirm: true
    });

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    try {
      await getOrCreateDefaultWorkspace(supabase, user.id, email);
    } catch (workspaceError) {
      console.error(
        "Failed to create default workplace at verify:",
        workspaceError instanceof Error ? workspaceError.message : workspaceError
      );
    }

    // Browser form submissions receive the session cookies and go directly
    // into the product. Preserve the JSON API's existing response contract
    // for any programmatic callers.
    if (!formSubmission) return NextResponse.json({ ok: true });

    const sessionResponse = await createVerifiedSession(request, email, user.id);
    if (sessionResponse) return sessionResponse;

    // The account is confirmed even if Supabase cannot issue the immediate
    // session. Preserve the old sign-in fallback rather than stranding the
    // person after their one-time code was consumed.
    return NextResponse.redirect(new URL("/login?verified=1", request.url), 303);
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("OTP verify failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not verify that code." }, { status: 500 });
  }
}
