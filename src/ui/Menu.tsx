import type { Mode } from "../game/types";
import type { Scores } from "../game/storage";

const MODES: Array<{ id: Mode; title: string; blurb: string; meta: string }> = [
  { id: "blitz", title: "2-Over Blitz", blurb: "Twelve balls. No target. Chase a high score.", meta: "HIGH SCORE" },
  { id: "chase", title: "5-Over Chase", blurb: "Thirty balls to hunt down a set target.", meta: "BEST CHASE" },
  { id: "super", title: "Super Over", blurb: "Six balls. Two wickets. Pure drama.", meta: "BEST SUPER" },
];

export function Menu({
  scores,
  muted,
  onPlay,
  onMute,
}: {
  scores: Scores;
  muted: boolean;
  onPlay: (mode: Mode) => void;
  onMute: () => void;
}) {
  const best = (mode: Mode) => (mode === "blitz" ? scores.blitz : mode === "chase" ? scores.chase : scores.super);
  return (
    <div className="menu">
      <div className="menu-top">
        <p className="eyebrow">HARBOUR HAWKS · NIGHT MATCH</p>
        <h1>CREASE BLITZ</h1>
        <p className="tag">Time it. Middle it. Send it.</p>
      </div>
      <div className="mode-grid">
        {MODES.map((mode) => (
          <button key={mode.id} className="mode-card" onClick={() => onPlay(mode.id)} type="button">
            <span className="mode-kicker">{mode.meta}</span>
            <strong>{mode.title}</strong>
            <span>{mode.blurb}</span>
            <em>{best(mode.id)} runs</em>
          </button>
        ))}
      </div>
      <div className="legend">
        <span><b>← → ↑</b> or <b>A D W</b> shot direction</span>
        <span><b>↓</b> or <b>S</b> defend</span>
        <span><b>Shift</b> loft / power</span>
        <span><b>Space</b> lofted straight · <b>Enter</b> start</span>
        <span>Phone: pads or swipe</span>
      </div>
      <button className="mute" type="button" onClick={onMute}>
        {muted ? "SOUND OFF" : "SOUND ON"}
      </button>
    </div>
  );
}
