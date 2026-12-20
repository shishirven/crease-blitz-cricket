export const GRAVITY = 9.81;
export const BALL_R = 0.036;
export const PITCH_LEN = 20.12;
export const CREASE_Z = 1.22;
export const STUMP_H = 0.711;
export const STUMP_HALF = 0.114;
export const CONTACT_Z = 1.15;
export const WINDUP = 0.2;
export const SWING_DURATION = 0.64;
export const CONTACT_PHASE = WINDUP / SWING_DURATION;
export const STEP = 1 / 120;

export const BOUND_X = 54;
export const BOUND_Z = 60;
export const PITCH_CENTER_Z = PITCH_LEN / 2;

export const BATTERS = [
  "S. SHISHIR",
  "R. VOSS",
  "K. ADEYEMI",
  "M. CHEN",
  "L. PEREIRA",
  "N. OKAFOR",
  "J. HALE",
  "A. RAHMAN",
  "T. BERG",
  "P. SINGH",
  "C. DIALLO",
];

export const BOWLERS = ["M. VOLT", "D. KEENE", "S. ORTEGA", "R. NKOMO", "L. PARK"];

export function modeBalls(mode: "blitz" | "chase" | "super"): number {
  if (mode === "blitz") return 12;
  if (mode === "chase") return 30;
  return 6;
}

export function modeWickets(mode: "blitz" | "chase" | "super"): number {
  return mode === "super" ? 2 : 10;
}

export function modeTitle(mode: "blitz" | "chase" | "super"): string {
  if (mode === "blitz") return "2-OVER BLITZ";
  if (mode === "chase") return "5-OVER CHASE";
  return "SUPER OVER";
}
