import { NextResponse } from "next/server";

const GONE = {
  error: "Agent pairing has been retired. Fezy runs your skills in the cloud now."
};

/** PARKED — pairing is gone; there is no local agent to pair. */
export async function POST(): Promise<NextResponse> {
  return NextResponse.json(GONE, { status: 410 });
}

export async function DELETE(): Promise<NextResponse> {
  return NextResponse.json(GONE, { status: 410 });
}
