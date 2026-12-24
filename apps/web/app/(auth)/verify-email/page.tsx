import type { Metadata } from "next";
import VerifyEmailClient from "./page.client";

export const metadata: Metadata = {
  title: "Verify your email — Fezy",
};

type Props = {
  searchParams: Promise<{ email?: string; error?: string }>;
};

export default async function VerifyEmailPage({ searchParams }: Props): Promise<JSX.Element> {
  const params = await searchParams;
  const email = params.email ? decodeURIComponent(params.email) : "";

  return <VerifyEmailClient email={email} error={params.error} />;
}
