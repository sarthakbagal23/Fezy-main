import type { Metadata } from "next";
import ForgotPasswordPage from "./page.client";

export const metadata: Metadata = {
  title: "Reset password — Fezy",
};

export default function ForgotPasswordRoute(): JSX.Element {
  return <ForgotPasswordPage />;
}
