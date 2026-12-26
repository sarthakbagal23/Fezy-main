"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { OPEN_TUTORIAL_EVENT } from "./Tutorial";

/** Opens the hands-on tutorial again from the top. */
export function ReplayIntro(): JSX.Element {
  function replay(): void {
    window.dispatchEvent(new Event(OPEN_TUTORIAL_EVENT));
  }

  return (
    <Card className="replay-intro" padding="md">
      <div>
        <h2>Tutorial</h2>
        <p className="muted">Go through the hands-on tour again.</p>
      </div>
      <Button
        aria-label="Replay tutorial"
        className="replay-intro__button"
        title="Replay tutorial"
        variant="secondary"
        onClick={replay}
      >
        <RotateCcw size={16} />
      </Button>
    </Card>
  );
}
