import type { Metadata } from "next";
import LoginPage from "./page.client";

export const metadata: Metadata = {
  title: "Sign in — Fezy"
};

export default function LoginRoute(): JSX.Element {
  return <LoginPage />;
}
