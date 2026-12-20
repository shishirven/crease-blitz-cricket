import { expect, it } from "vitest";
import { createMatch } from "../src/game/match";
import { lengthClass } from "../src/game/physics";

it("perfect shots produce a mix of boundaries and running", () => {
  const lines: string[] = [];
  let boundaries = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const match = createMatch("blitz", seed);
    match.start();
    const idle = { shot: null, loft: false, start: false };
    for (let i = 0; i < 900; i++) {
      if (match.state.phase === "flight") break;
      match.step(1 / 60, idle);
    }
    const d = match.state.delivery!;
    const length = lengthClass(d.lengthZ);
    const dir = length === "short" || length === "bouncer" ? (d.line >= 0.05 ? "off" : "leg") : Math.abs(d.line) < 0.08 ? "straight" : d.line >= 0 ? "off" : "leg";
    const loft = seed % 3 === 0;
    while (match.state.phase === "flight" && match.state.time < match.state.idealPressTime) match.step(1 / 120, idle);
    match.step(1 / 120, { shot: dir, loft, start: false });
    for (let i = 0; i < 500; i++) {
      if (match.state.phase === "result" || match.state.appeal) break;
      match.step(1 / 60, idle);
    }
    if (match.state.stats.fours + match.state.stats.sixes > 0) boundaries++;
    lines.push(`${seed} loft=${loft} struck=${match.state.struck} ${match.state.stats.runs} ${match.state.commentary}`);
  }
  expect(lines.every((line) => line.includes("struck=true"))).toBe(true);
  expect(boundaries).toBeGreaterThan(2);
  expect(boundaries).toBeLessThan(12);
});
