import { NextResponse } from "next/server";

/**
 * GET /api/push/vapid
 *
 * Returns the VAPID public key the browser needs to create a push subscription,
 * or null if push isn't configured (so the client can hide the enable button).
 */
export async function GET(): Promise<NextResponse> {
  return NextResponse.json({ publicKey: process.env.VAPID_PUBLIC_KEY ?? null });
}
