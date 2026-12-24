import type { Metadata } from "next";
import SignUpPage from "./page.client";

export const metadata: Metadata = {
  title: "Sign up — Fezy",
};

export default function SignUpRoute(): JSX.Element {
  return <SignUpPage />;
}
