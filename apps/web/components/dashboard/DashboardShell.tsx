"use client";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  TabBar,
  useSidebar,
} from "glisse";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type CSSProperties, type ReactNode } from "react";
import type { DashboardTheme } from "../../lib/theme";
import { WorkspaceProvider } from "../workspace/WorkspaceProvider";
import { AgentUsage } from "./AgentUsage";
import type { ChatBackground } from "./chatBackgrounds";
import { SnowField } from "./SnowField";
import { ShellBackgroundContext } from "./ShellBackground";
import { DashboardThemeProvider, useDashboardTheme } from "./DashboardThemeProvider";
import { Tutorial } from "./Tutorial";

type DashboardShellProps = {
  children: ReactNode;
  userEmail: string;
  initialTheme?: DashboardTheme;
};

/** SF Symbols-style line icon on an 18px grid. */
function Icon({ d }: { d: string }): JSX.Element {
  return (
    <svg
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  drafts: "M4.5 2.5h6l3 3v10h-9zM10.5 2.5v3h3M6.5 9h5M6.5 12h5",
  agent:
    "M3 4.5A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5v6.5a1.5 1.5 0 0 1-1.5 1.5H8.2L5 15v-2.5h-.5A1.5 1.5 0 0 1 3 11z",
  updates: "M2.5 10.5h3.6l1.1 2h3.6l1.1-2h3.6M4.4 3.5h9.2l1.9 7v4h-13v-4z",
  sites:
    "M9 2.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM2.5 9h13M9 2.5c1.7 1.8 2.6 4 2.6 6.5s-.9 4.7-2.6 6.5C7.3 13.7 6.4 11.5 6.4 9S7.3 4.3 9 2.5z",
  skills:
    "M8 2.5 9.3 6l3.5 1.3-3.5 1.3L8 12.1 6.7 8.6 3.2 7.3 6.7 6zM13.5 11l.6 1.6 1.6.6-1.6.6-.6 1.7-.6-1.7-1.6-.6 1.6-.6z",
  account: "M9 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 15.5c.6-2.8 2.8-4.5 5.5-4.5s4.9 1.7 5.5 4.5",
} as const;

const NAV = [
  { href: "/dashboard/agent", label: "Agent", icon: ICONS.agent },
  { href: "/dashboard/drafts", label: "Drafts", icon: ICONS.drafts },
  { href: "/dashboard/updates", label: "Updates", icon: ICONS.updates },
  { href: "/dashboard/sites", label: "Sites", icon: ICONS.sites },
  { href: "/dashboard/skills", label: "Skills", icon: ICONS.skills, prefix: true },
] as const;

/** On phones the sidebar is gone; the tab bar carries the same places plus the account. */
const TABS = [...NAV, { href: "/dashboard/settings", label: "Account", icon: ICONS.account }];

function isActive(pathname: string, href: string, prefix = false): boolean {
  if (prefix) return pathname === href || pathname.startsWith(`${href}/`);
  return pathname === href;
}

export function DashboardShell({ children, userEmail, initialTheme = "light" }: DashboardShellProps): JSX.Element {
  return (
    <WorkspaceProvider>
      <DashboardThemeProvider initialTheme={initialTheme}>
        <ThemedShell userEmail={userEmail}>{children}</ThemedShell>
      </DashboardThemeProvider>
    </WorkspaceProvider>
  );
}

function ThemedShell({ children, userEmail }: DashboardShellProps): JSX.Element {
  const { theme } = useDashboardTheme();
  // Set by the page in view (the chat) so its background fills the window.
  const [background, setBackground] = useState<ChatBackground | null>(null);
  return (
    <ShellBackgroundContext.Provider value={setBackground}>
      {/* data-theme drives glisse's own light/dark and the dashboard's dark palette. */}
      <SidebarProvider
        breakpoint={768}
        className="dashboard-shell"
        data-chat-bg={background ?? undefined}
        data-theme={theme}
      >
        {background === "snow" ? (
          <SnowField className="shell-snow" landsOn=".imessage-composer .imessage-plus, .imessage-composer .lg-input" />
        ) : null}
        <DashboardShellInner userEmail={userEmail}>{children}</DashboardShellInner>
      </SidebarProvider>
    </ShellBackgroundContext.Provider>
  );
}

function DashboardShellInner({ children, userEmail }: DashboardShellProps): JSX.Element {
  const pathname = usePathname();
  const { open, isMobile } = useSidebar();

  // Fixed elements inside the content (the chat composer) line up with
  // whatever room the sidebar leaves.
  const offset = !isMobile && open ? "248px" : "0px";
  const activeTab = TABS.find((tab) => isActive(pathname, tab.href, "prefix" in tab))?.href ?? null;

  return (
    <>
      {/* Desktop only: CSS hides it below 768px, where the tab bar takes over. */}
      <Sidebar aria-label="Fezy">
        {/* Logo and hide button share one row (glisse leaves a slot for the button). */}
        <SidebarHeader className="shell-header">
          <SidebarTrigger />
          <Link className="shell-brand" href="/dashboard">
            <img alt="" src="/logo.png" width={24} height={24} />
            <span>Fezy</span>
          </Link>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {NAV.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      isActive={isActive(pathname, item.href, "prefix" in item)}
                      render={<Link href={item.href} />}
                      tooltip={item.label}
                    >
                      <Icon d={item.icon} />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <AgentUsage compact />
          <SidebarMenu>
            <SidebarMenuItem>
              {/* The account row is the way into Settings. */}
              <SidebarMenuButton
                title="Settings"
                isActive={isActive(pathname, "/dashboard/settings")}
                render={<Link href="/dashboard/settings" />}
                size="lg"
              >
                <span className="shell-user__avatar" aria-hidden="true">
                  {userEmail.trim().charAt(0).toUpperCase() || "F"}
                </span>
                <span className="shell-user__email">{userEmail}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset style={{ "--shell-offset": offset } as CSSProperties}>
        <main className="main-panel">{children}</main>

        <Tutorial userKey={userEmail} />

        {/* Phones: an iOS 26-style glass tab bar, floating above the content. */}
        <nav aria-label="Sections" className="mobile-tabbar">
          <TabBar
            aria-label="Sections"
            items={TABS.map((tab) => ({
              value: tab.href,
              label: tab.label,
              href: tab.href,
              icon: <Icon d={tab.icon} />,
            }))}
            link={Link}
            value={activeTab}
          />
        </nav>
      </SidebarInset>
    </>
  );
}
