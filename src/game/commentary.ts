import type { ContactQuality, Dismissal, ShotId, TimingLabel } from "./types";
import { SHOTS } from "./shots";

const FOUR_LINES: Record<string, string[]> = {
  coverDrive: ["CLASSY COVER DRIVE", "CRUNCHED THROUGH THE COVERS", "TEXTBOOK COVER DRIVE"],
  straightDrive: ["STRAIGHT AND TRUE", "DOWN THE GROUND", "PURE STRAIGHT DRIVE"],
  pull: ["PULLED AWAY", "SHORT AND PUNISHED", "MUSCLED TO THE ROPE"],
  squareCut: ["SQUARE CUT, FOUR", "SLASHED THROUGH POINT", "LATE CUT RACED AWAY"],
  flick: ["FLICKED OFF THE PADS", "WHIPPED TO THE FENCE", "WRISTY AND AWAY"],
  sweep: ["SWEPT FINE", "SWEEP SHOT RACES", "DOWN ON ONE KNEE"],
  defend: ["DEFENDED AND IT RAN", "SOFT HANDS, HARD LUCK"],
};

const SIX_LINES = [
  "THAT IS ENORMOUS",
  "INTO THE SECOND TIER",
  "CLEAN AS YOU LIKE",
  "MONSTER HIT",
  "OUT OF THE GROUND",
];

export function fourCommentary(shot: ShotId, rng: () => number): string {
  const pool = FOUR_LINES[shot] ?? ["CRACKED TO THE ROPE", "BEAUTIFUL TIMING"];
  const line = pool[Math.floor(rng() * pool.length)]!;
  return `${line} — FOUR!`;
}

export function sixCommentary(_shot: ShotId, meters: number, rng: () => number): string {
  const line = SIX_LINES[Math.floor(rng() * SIX_LINES.length)]!;
  const tag = meters >= 90 ? "MONSTER SIX" : "MAXIMUM SIX";
  return `${line} — ${meters}m ${tag}!`;
}

export function shotCall(shot: ShotId, quality: ContactQuality, timing: TimingLabel, runs: number): string {
  const name = SHOTS[shot].name.toUpperCase();
  if (quality === "defended") return "SOLID DEFENCE";
  if (quality === "thickEdge" || quality === "topEdge") return `${timing} · EDGE`;
  if (quality === "mishit") return `${timing} · MISHIT`;
  if (runs === 0) return `${name} · ${timing}`;
  if (runs === 1) return `${name} · TUCKED FOR ONE`;
  if (runs === 2) return `${name} · PUSHED FOR TWO`;
  if (runs === 3) return `${name} · THREE RUNS`;
  return `${name} · ${timing}`;
}

export function wicketCommentary(kind: Dismissal): string {
  if (kind === "bowled") return "BOWLED HIM! TIMBER!";
  if (kind === "lbw") return "GIVEN! PLUMB IN FRONT";
  return "CAUGHT! TAKEN CLEANLY";
}

export function beatenCommentary(kind: "bowled" | "lbw" | "beat" | "pad"): string {
  if (kind === "bowled") return "THROUGH THE GATE!";
  if (kind === "lbw") return "STRUCK ON THE PAD";
  if (kind === "pad") return "PADDED AWAY";
  return "BEATEN! PAST THE BAT";
}
