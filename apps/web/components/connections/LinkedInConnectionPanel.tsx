"use client";

import { ArrowUpRight } from "lucide-react";
import { useEffect, useState } from "react";
import { getErrorMessage } from "../../lib/api-error";
import { Button } from "../ui/Button";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";

type State =
  | { status: "loading" }
  | { status: "disconnected" }
  | { status: "connected"; name: string | null; expired: boolean };

/** LinkedIn connection: lets Fezy post, but only after you approve a preview. */
export function LinkedInConnectionPanel({
  workspaceId,
  refreshKey
}: {
  workspaceId: string | null;
  refreshKey?: string | null;
}): JSX.Element {
  const { toast } = useToast();
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let current = true;
    async function load(): Promise<void> {
      if (!workspaceId) return setState({ status: "disconnected" });
      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/connections`, { cache: "no-store" });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as {
          connections: Array<{ provider: string; config: { name?: string | null; expiresAt?: string } }>;
        };
        const found = data.connections.find((c) => c.provider === "linkedin");
        if (!current) return;
        if (!found) return setState({ status: "disconnected" });
        const at = found.config.expiresAt ? new Date(found.config.expiresAt).getTime() : NaN;
        setState({
          status: "connected",
          name: found.config.name ?? null,
          expired: !Number.isNaN(at) && at <= Date.now()
        });
      } catch {
        if (current) setState({ status: "disconnected" });
      }
    }
    setState({ status: "loading" });
    void load();
    return () => {
      current = false;
    };
  }, [workspaceId, refreshKey]);

  function connect(): void {
    window.location.href = `/api/auth/linkedin${workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : ""}`;
  }

  async function disconnect(): Promise<void> {
    if (!workspaceId) return;
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/connections?provider=linkedin`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to disconnect.");
      setState({ status: "disconnected" });
      toast({ variant: "success", message: "LinkedIn disconnected." });
    } catch (err) {
      toast({ variant: "error", message: getErrorMessage(err, "Failed to disconnect.") });
    }
  }

  return (
    <div className="integration-item">
      <span aria-hidden="true" className="integration-icon" style={{ fontWeight: 800, color: "#0a66c2", fontSize: 22 }}>
        in
      </span>
      <h3 className="integration-title">LinkedIn</h3>
      {state.status === "loading" ? (
        <Skeleton height={28} width={80} />
      ) : state.status === "connected" ? (
        <>
          <Button className="integration-manage-btn" size="sm" variant="ghost" onClick={state.expired ? connect : () => void disconnect()}>
            {state.expired ? "Reconnect (expired)" : "Disconnect"}
          </Button>
          <span className="integration-connected-badge">{state.name ? `Connected · ${state.name}` : "Connected"}</span>
        </>
      ) : (
        <Button className="integration-connect-btn" size="sm" variant="secondary" onClick={connect}>
          Connect <ArrowUpRight size={14} />
        </Button>
      )}
    </div>
  );
}
