import { describe, expect, it } from "vitest";
import { createLedge, edgeAt, fall, MAX_DEPTH, moveLedge, relax, settle, surfaceAt, type Flake } from "./snow";

const box = { left: 100, top: 500, width: 600, height: 48, radius: 24 };

function flakeAt(x: number, y: number, speed = 60): Flake {
  return { x, y, radius: 2, speed, sway: 12, swaySpeed: 1, phase: 0, opacity: 1 };
}

describe("snow", () => {
  it("never lets a flake pass through the bar, however long the frame", () => {
    for (const seconds of [0.008, 0.016, 0.05, 2]) {
      for (let x = 60; x < 740; x += 7) {
        const ledge = createLedge(box);
        const flake = flakeAt(x, 380, 90);
        for (let step = 0; step < 4000 && flake.y < 700; step += 1) {
          if (fall(flake, [ledge], seconds)) break;
          const edge = edgeAt(ledge, flake.x);
          const insideBar = edge !== null && flake.y > edge && flake.y < ledge.top + ledge.height;
          expect(insideBar).toBe(false);
        }
        if (x > 130 && x < 670) expect(flake.y).toBeLessThanOrEqual(ledge.top);
      }
    }
  });

  it("falls freely beside the bar", () => {
    const flake = flakeAt(20, 480);
    for (let step = 0; step < 200; step += 1) expect(fall(flake, [createLedge(box)], 0.016)).toBeNull();
    expect(flake.y).toBeGreaterThan(600);
  });

  it("builds a drift that later flakes land on top of, up to a limit", () => {
    const ledge = createLedge(box);
    settle(ledge, 400, 2);
    expect(surfaceAt(ledge, 400)).toBeLessThan(500);
    for (let i = 0; i < 500; i += 1) settle(ledge, 400, 2);
    expect(500 - (surfaceAt(ledge, 400) as number)).toBeLessThanOrEqual(MAX_DEPTH);
  });

  it("keeps the steep rounded ends clear", () => {
    const ledge = createLedge(box);
    for (let i = 0; i < 200; i += 1) settle(ledge, 101, 2);
    expect(ledge.drift[0]).toBe(0);
  });

  it("melts away and carries the drift along when the bar moves or resizes", () => {
    const ledge = createLedge(box);
    for (let i = 0; i < 40; i += 1) settle(ledge, 400, 2);
    moveLedge(ledge, { ...box, top: 300, width: 300 });
    expect(Math.max(...ledge.drift)).toBeGreaterThan(1);
    expect(ledge.drift).toHaveLength(100);
    relax(ledge, 1000);
    expect(Math.max(...ledge.drift)).toBe(0);
  });
});
