import { NextResponse } from "next/server";

/** PARKED — there is no local agent anymore; skills execute in the cloud. */
export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    { error: "The Fezy desktop agent has been retired." },
    { status: 410 }
  );
}
