"use client";

import { Github } from "lucide-react";
import { Button } from "../ui/Button";

type GitHubConnectButtonProps = {
  workspaceId: string | null;
  children?: string;
};

/**
 * Navigates to the GitHub OAuth flow via the server-side route.
 * No tokens are ever passed through the browser.
 */
export function GitHubConnectButton({
  workspaceId,
  children = "Connect GitHub"
}: GitHubConnectButtonProps): JSX.Element {
  function handleClick(): void {
    const params = new URLSearchParams();

    if (workspaceId) {
      params.set("workspaceId", workspaceId);
    }

    window.location.href = `/api/auth/github?${params.toString()}`;
  }

  return (
    <Button onClick={handleClick}>
      <Github size={16} />
      {children}
    </Button>
  );
}
