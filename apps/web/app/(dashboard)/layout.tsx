import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DashboardShell } from "../../components/dashboard/DashboardShell";
import { getCurrentUser } from "../../lib/auth";
import { parseTheme, THEME_COOKIE } from "../../lib/theme";
import {
  isOnboardedCookieForUser,
  isOnboardingComplete,
  ONBOARDED_COOKIE
} from "../../lib/onboarding";
import { getSupabaseServiceClient } from "../../lib/supabase";

export const dynamic = "force-dynamic";

type DashboardLayoutProps = {
  children: ReactNode;
};

export default async function DashboardLayout({
  children
}: DashboardLayoutProps): Promise<JSX.Element> {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  // Route first-time users through onboarding. The cookie is checked first so a
  // workspace row that can't record completion still can't trap anyone here.
  const alreadyMarked = isOnboardedCookieForUser(
    (await cookies()).get(ONBOARDED_COOKIE)?.value,
    user.id
  );
  const onboarded =
    alreadyMarked || (await isOnboardingComplete(getSupabaseServiceClient(), user.id));

  if (!onboarded) {
    redirect("/onboarding");
  }

  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <DashboardShell initialTheme={theme} userEmail={user.email ?? "Signed in"}>
      {children}
    </DashboardShell>
  );
}
