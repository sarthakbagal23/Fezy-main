import type { Metadata } from "next";
import ResetPasswordPage from "./page.client";

export const metadata: Metadata = {
  title: "Set new password — Fezy",
};

export default function ResetPasswordRoute(): JSX.Element {
  return <ResetPasswordPage />;
}
