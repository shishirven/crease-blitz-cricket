import { describe, expect, it } from "vitest";
import { createMatch } from "../src/game/match";
import { lengthClass } from "../src/game/physics";
import { resolveShot } from "../src/game/shots";
import type { FrameInput, ShotDir } from "../src/game/types";

const idle: FrameInput = { shot: null, loft: false, start: false };

function advance(match: ReturnType<typeof createMatch>, seconds: number, input: FrameInput = idle): void {
  const steps = Math.ceil(seconds / (1 / 60));
  for (let i = 0; i < steps; i++) match.step(1 / 60, input);
}

function waitFor(match: ReturnType<typeof createMatch>, pred: () => boolean, limit = 8): void {
  const steps = Math.ceil(limit / (1 / 60));
  for (let i = 0; i < steps; i++) {
    if (pred()) return;
    match.step(1 / 60, idle);
  }
  throw new Error(`timed out in phase ${match.state.phase}`);
}

function shotForDelivery(match: ReturnType<typeof createMatch>): ShotDir {
  const d = match.state.delivery!;
  const length = lengthClass(d.lengthZ);
  if (length === "short" || length === "bouncer") return d.line >= 0.05 ? "off" : "leg";
  if (Math.abs(d.line) < 0.08) return "straight";
  return d.line >= 0 ? "off" : "leg";
}

describe("match loop", () => {
  it("starts a blitz innings and releases a delivery", () => {
    const match = createMatch("blitz", 11);
    match.start();
    waitFor(match, () => match.state.phase === "flight");
    expect(match.state.delivery).not.toBeNull();
    expect(match.state.bounceMarker).not.toBeNull();
    expect(match.state.idealPressTime).toBeGreaterThan(match.state.time);
  });

  it("meets the ball with the bat on a well-timed shot", () => {
    const match = createMatch("blitz", 21);
    match.start();
    match.forceDelivery({ kind: "fast" });
    waitFor(match, () => match.state.phase === "flight" && !!match.state.delivery);
    const dir = shotForDelivery(match);
    waitFor(match, () => match.state.time >= match.state.idealPressTime - 0.01, 4);
    match.step(1 / 60, { shot: dir, loft: false, start: false });
    waitFor(match, () => match.state.struck || match.state.phase === "result" || match.state.appeal, 3);
    expect(match.state.lastTiming).toBe("PERFECT!");
    expect(match.state.minBatBallDist).toBeLessThan(0.18);
    expect(match.state.struck).toBe(true);
    expect(resolveShot(dir, false, lengthClass(match.state.delivery!.lengthZ))).toBe(match.state.swing?.shot);
  });

  it("bowls the batter when a stump-line ball is left alone", () => {
    const match = createMatch("blitz", 5);
    match.start();
    match.forceDelivery({
      kind: "yorker",
      line: 0,
      lengthZ: 1.6,
    });
    waitFor(match, () => match.state.phase === "flight");
    waitFor(match, () => match.state.appeal || match.state.phase === "result", 6);
    expect(match.state.stumps.some((stump) => stump.fallen)).toBe(true);
    advance(match, 1.4);
    expect(match.state.dismissal === "bowled" || match.state.dismissal === "lbw").toBe(true);
    expect(match.state.stats.wickets).toBe(1);
  });

  it("records wagon data and finishes a short innings", () => {
    const match = createMatch("super", 9);
    match.start();
    let guard = 0;
    while (match.state.phase !== "summary" && guard < 20000) {
      guard++;
      if (match.state.phase === "flight" && !match.state.swing && match.state.time >= match.state.idealPressTime) {
        const dir = match.state.delivery ? shotForDelivery(match) : "straight";
        match.step(1 / 60, { shot: dir, loft: true, start: false });
      } else if (match.state.phase === "result" || match.state.phase === "intro" || match.state.phase === "overbreak") {
        match.step(1 / 60, { shot: null, loft: false, start: true });
      } else {
        match.step(1 / 60, idle);
      }
    }
    expect(match.state.phase).toBe("summary");
    expect(match.state.stats.balls).toBeGreaterThan(0);
    expect(match.state.wagon.length).toBeGreaterThan(0);
  });
});
