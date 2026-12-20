import type { LengthClass, ShotDir, ShotId, TimingLabel, Vec3 } from "./types";
import { clamp } from "./vec";

export type ShotDef = {
  id: ShotId;
  name: string;
  loft: boolean;
  ref: Vec3;
  reach: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number };
  face: Vec3;
  exitSpeed: number;
  launch: number;
  defend: boolean;
};

export const SHOTS: Record<ShotId, ShotDef> = {
  coverDrive: {
    id: "coverDrive",
    name: "Cover Drive",
    loft: false,
    ref: { x: 0.34, y: 0.58, z: 1.92 },
    reach: { x0: -0.02, x1: 0.78, y0: 0.04, y1: 1.08, z0: 0.7, z1: 2.35 },
    face: { x: 0.72, y: 0.16, z: 0.68 },
    exitSpeed: 33,
    launch: 0.14,
    defend: false,
  },
  straightDrive: {
    id: "straightDrive",
    name: "Straight Drive",
    loft: false,
    ref: { x: 0.06, y: 0.55, z: 2.02 },
    reach: { x0: -0.32, x1: 0.36, y0: 0.04, y1: 1.05, z0: 0.65, z1: 2.45 },
    face: { x: 0.04, y: 0.14, z: 0.99 },
    exitSpeed: 34,
    launch: 0.13,
    defend: false,
  },
  pull: {
    id: "pull",
    name: "Pull Shot",
    loft: false,
    ref: { x: -0.28, y: 1.32, z: 1.02 },
    reach: { x0: -0.95, x1: 0.28, y0: 0.95, y1: 2.15, z0: 0.45, z1: 1.55 },
    face: { x: -0.86, y: 0.22, z: 0.18 },
    exitSpeed: 32,
    launch: 0.18,
    defend: false,
  },
  squareCut: {
    id: "squareCut",
    name: "Square Cut",
    loft: false,
    ref: { x: 0.58, y: 1.02, z: 0.82 },
    reach: { x0: 0.12, x1: 1.05, y0: 0.7, y1: 1.85, z0: 0.35, z1: 1.35 },
    face: { x: 0.92, y: 0.16, z: -0.18 },
    exitSpeed: 31,
    launch: 0.11,
    defend: false,
  },
  flick: {
    id: "flick",
    name: "Flick",
    loft: false,
    ref: { x: -0.18, y: 0.52, z: 1.78 },
    reach: { x0: -0.68, x1: 0.16, y0: 0.03, y1: 1.02, z0: 0.7, z1: 2.2 },
    face: { x: -0.62, y: 0.12, z: 0.72 },
    exitSpeed: 30,
    launch: 0.13,
    defend: false,
  },
  sweep: {
    id: "sweep",
    name: "Sweep",
    loft: false,
    ref: { x: -0.38, y: 0.34, z: 1.7 },
    reach: { x0: -0.8, x1: 0.05, y0: 0.04, y1: 0.7, z0: 0.65, z1: 2.15 },
    face: { x: -0.78, y: 0.08, z: 0.42 },
    exitSpeed: 29,
    launch: 0.09,
    defend: false,
  },
  loftCover: {
    id: "loftCover",
    name: "Lofted Cover",
    loft: true,
    ref: { x: 0.32, y: 0.7, z: 1.85 },
    reach: { x0: -0.04, x1: 0.8, y0: 0.03, y1: 1.18, z0: 0.7, z1: 2.3 },
    face: { x: 0.62, y: 0.55, z: 0.52 },
    exitSpeed: 41,
    launch: 0.68,
    defend: false,
  },
  loftStraight: {
    id: "loftStraight",
    name: "Lofted Straight",
    loft: true,
    ref: { x: 0.04, y: 0.68, z: 1.95 },
    reach: { x0: -0.34, x1: 0.38, y0: 0.03, y1: 1.15, z0: 0.65, z1: 2.4 },
    face: { x: 0.02, y: 0.58, z: 0.8 },
    exitSpeed: 43,
    launch: 0.66,
    defend: false,
  },
  loftPull: {
    id: "loftPull",
    name: "Lofted Pull",
    loft: true,
    ref: { x: -0.26, y: 1.28, z: 1.0 },
    reach: { x0: -0.95, x1: 0.28, y0: 0.95, y1: 2.2, z0: 0.4, z1: 1.55 },
    face: { x: -0.72, y: 0.52, z: 0.16 },
    exitSpeed: 40,
    launch: 0.64,
    defend: false,
  },
  loftCut: {
    id: "loftCut",
    name: "Upper Cut",
    loft: true,
    ref: { x: 0.55, y: 1.15, z: 0.78 },
    reach: { x0: 0.1, x1: 1.08, y0: 0.8, y1: 2.05, z0: 0.3, z1: 1.3 },
    face: { x: 0.7, y: 0.55, z: -0.28 },
    exitSpeed: 39,
    launch: 0.66,
    defend: false,
  },
  slogSweep: {
    id: "slogSweep",
    name: "Slog Sweep",
    loft: true,
    ref: { x: -0.34, y: 0.42, z: 1.68 },
    reach: { x0: -0.82, x1: 0.08, y0: 0.1, y1: 0.78, z0: 1.2, z1: 2.15 },
    face: { x: -0.7, y: 0.48, z: 0.38 },
    exitSpeed: 40,
    launch: 0.64,
    defend: false,
  },
  slog: {
    id: "slog",
    name: "Slog",
    loft: true,
    ref: { x: -0.12, y: 0.62, z: 1.72 },
    reach: { x0: -0.7, x1: 0.28, y0: 0.18, y1: 1.15, z0: 1.25, z1: 2.2 },
    face: { x: -0.35, y: 0.58, z: 0.68 },
    exitSpeed: 42,
    launch: 0.66,
    defend: false,
  },
  defend: {
    id: "defend",
    name: "Forward Defence",
    loft: false,
    ref: { x: 0.08, y: 0.42, z: 1.58 },
    reach: { x0: -0.28, x1: 0.38, y0: 0.04, y1: 0.95, z0: 0.65, z1: 1.95 },
    face: { x: 0.05, y: 0.04, z: 0.98 },
    exitSpeed: 7,
    launch: 0.04,
    defend: true,
  },
};

export function resolveShot(dir: ShotDir, loft: boolean, length: LengthClass): ShotId {
  if (dir === "defend") return "defend";
  if (dir === "straight") return loft ? "loftStraight" : "straightDrive";
  if (dir === "off") {
    if (length === "short" || length === "bouncer") return loft ? "loftCut" : "squareCut";
    return loft ? "loftCover" : "coverDrive";
  }
  if (length === "short" || length === "bouncer") return loft ? "loftPull" : "pull";
  if (length === "yorker" || length === "full") return loft ? "slogSweep" : length === "yorker" ? "sweep" : "flick";
  return loft ? "slog" : "flick";
}

export function classifyTiming(error: number): TimingLabel {
  if (error < -0.155) return "TOO EARLY";
  if (error < -0.07) return "EARLY";
  if (error < -0.038) return "GOOD";
  if (error <= 0.038) return "PERFECT!";
  if (error <= 0.075) return "GOOD";
  if (error <= 0.145) return "LATE";
  return "TOO LATE";
}

export function timingPower(label: TimingLabel): number {
  switch (label) {
    case "PERFECT!":
      return 1;
    case "GOOD":
      return 0.82;
    case "EARLY":
    case "LATE":
      return 0.52;
    case "TOO EARLY":
    case "TOO LATE":
      return 0.28;
    default:
      return 0;
  }
}

export function clampAim(shot: ShotDef, ball: Vec3): Vec3 {
  return {
    x: clamp(ball.x, shot.reach.x0, shot.reach.x1),
    y: clamp(ball.y, shot.reach.y0, shot.reach.y1),
    z: clamp(ball.z, shot.reach.z0, shot.reach.z1),
  };
}

export function aimError(shot: ShotDef, ball: Vec3): number {
  const a = clampAim(shot, ball);
  return Math.hypot(a.x - ball.x, a.y - ball.y, a.z - ball.z);
}

export function needleFromTimes(now: number, ideal: number): number {
  const start = ideal - 0.28;
  const end = ideal + 0.2;
  return clamp((now - start) / (end - start), 0, 1);
}
