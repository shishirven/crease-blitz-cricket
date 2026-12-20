import type { Mode } from "./types";

const KEY = "crease-blitz-scores-v1";

export type Scores = {
  blitz: number;
  chase: number;
  super: number;
  chaseWins: number;
};

const EMPTY: Scores = { blitz: 0, chase: 0, super: 0, chaseWins: 0 };

export function loadScores(): Scores {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw) as Partial<Scores>;
    return {
      blitz: Number(parsed.blitz) || 0,
      chase: Number(parsed.chase) || 0,
      super: Number(parsed.super) || 0,
      chaseWins: Number(parsed.chaseWins) || 0,
    };
  } catch {
    return { ...EMPTY };
  }
}

export function recordScore(mode: Mode, runs: number, won: boolean | null): Scores {
  const scores = loadScores();
  if (mode === "blitz") scores.blitz = Math.max(scores.blitz, runs);
  if (mode === "chase") {
    scores.chase = Math.max(scores.chase, runs);
    if (won) scores.chaseWins += 1;
  }
  if (mode === "super") scores.super = Math.max(scores.super, runs);
  try {
    localStorage.setItem(KEY, JSON.stringify(scores));
  } catch {
    /* private mode */
  }
  return scores;
}
