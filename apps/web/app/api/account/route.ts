import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireAuth } from "../../../lib/auth";
import { getSupabaseServiceClient } from "../../../lib/supabase";
import { isTurnstileEnabled } from "../../../lib/turnstile-config";

type DeleteBody = {
  password?: string;
  confirm?: string;
  captchaToken?: string | null;
};

/**
 * DELETE /api/account
 *
 * Permanently deletes the signed-in user. Everything they own — workspaces,
 * connections, tasks, findings, push subscriptions — is removed by the
 * `on delete cascade` chain from auth.users.
 *
 * Requires the account password in the body: a session cookie alone is not
 * enough authorisation for an irreversible, unrecoverable action.
 */
export async function DELETE(request: Request): Promise<NextResponse> {
  try {
    const { user } = await requireAuth(request);
    const body = (await request.json().catch(() => ({}))) as DeleteBody;

    if (body.confirm !== "DELETE") {
      return NextResponse.json(
        { error: 'Type DELETE to confirm.' },
        { status: 400 }
      );
    }

    if (!body.password) {
      return NextResponse.json({ error: "Your password is required." }, { status: 400 });
    }

    const captchaToken = typeof body.captchaToken === "string" ? body.captchaToken : null;
    if (isTurnstileEnabled() && !captchaToken) {
      return NextResponse.json(
        { error: "Please complete the bot protection check." },
        { status: 400 }
      );
    }

    if (!user.email) {
      return NextResponse.json(
        { error: "This account has no email address and cannot be deleted here." },
        { status: 400 }
      );
    }

    // Re-verify the password against Supabase Auth. A separate client is used
    // so this sign-in attempt never touches the caller's session cookies.
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!url || !anonKey) {
      return NextResponse.json({ error: "Auth is not configured." }, { status: 500 });
    }

    const verifier = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const { error: signInError } = await verifier.auth.signInWithPassword({
      email: user.email,
      password: body.password,
      options: captchaToken ? { captchaToken } : {}
    });

    if (signInError) {
      const code = signInError.code?.toLowerCase();
      const message = signInError.message.toLowerCase();
      if (code === "captcha_failed" || message.includes("captcha")) {
        return NextResponse.json(
          { error: "Bot protection could not be verified. Please try again." },
          { status: 400 }
        );
      }
      if (code !== "invalid_credentials" && !message.includes("invalid login") && !message.includes("invalid credentials")) {
        return NextResponse.json(
          { error: "Could not verify your password right now. Please try again." },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
    }

    // Deleting the auth user cascades to workspaces → connections, agents,
    // tasks, findings, push_subscriptions.
    const admin = getSupabaseServiceClient();
    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }

    // Clear the now-orphaned session cookies.
    const cookieStore = await cookies();
    for (const cookie of cookieStore.getAll()) {
      if (cookie.name.startsWith("sb-")) {
        cookieStore.delete(cookie.name);
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Response) {
      return error as NextResponse;
    }

    return NextResponse.json({ error: "Failed to delete account." }, { status: 500 });
  }
}
