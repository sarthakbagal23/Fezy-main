import { redirect } from "next/navigation";

/** The desktop agent is retired — Muse runs in the cloud, nothing to install. */
export default function DownloadRedirect(): never {
  redirect("/dashboard");
}
