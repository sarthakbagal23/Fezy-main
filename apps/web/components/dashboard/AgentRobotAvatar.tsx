"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { AgentRobotAvatarAction, AgentRobotAvatar as AgentRobotAvatarElement } from "agent-robot-avatar";

type AgentRobotAvatarProps = {
  action: AgentRobotAvatarAction;
  className?: string;
};

/**
 * React bridge for the package's native Web Component. The component owns its
 * SVG, interactions, idle animation, and reduced-motion behavior.
 */
export function AgentRobotAvatar({ action, className }: AgentRobotAvatarProps): JSX.Element {
  const avatar = useRef<AgentRobotAvatarElement>(null);
  const previousAction = useRef<AgentRobotAvatarAction | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void import("agent-robot-avatar").then(() => setLoaded(true));
  }, []);

  useEffect(() => {
    const element = avatar.current;
    if (!element || !loaded || previousAction.current === action) return;
    previousAction.current = action;

    if (action === "waiting") {
      void element.startWaiting();
      return;
    }

    element.stopWaiting();
    if (action === "idle") {
      element.reset();
      return;
    }

    void element.play(action);
  }, [action, loaded]);

  return (
    <agent-robot-avatar
      aria-label="Fez's interactive assistant avatar"
      auto-sleep="0"
      className={className}
      color="#08090b"
      motion="auto"
      ref={avatar}
      size="92"
      style={{ "--avatar-shadow": "none" } as CSSProperties}
      wake-on="activity"
    />
  );
}

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "agent-robot-avatar": React.DetailedHTMLProps<
        React.HTMLAttributes<AgentRobotAvatarElement>,
        AgentRobotAvatarElement
      > & {
        "auto-sleep"?: string;
        color?: string;
        motion?: "auto" | "reduce" | "full";
        size?: string;
        "wake-on"?: "activity" | "interaction" | "manual";
      };
    }
  }
}
