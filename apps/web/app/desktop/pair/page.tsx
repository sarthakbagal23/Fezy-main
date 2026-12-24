import { redirect } from "next/navigation";

/** Pairing is retired — Muse runs in the cloud, no computer to connect. */
export default function PairRedirect(): never {
  redirect("/dashboard");
}
