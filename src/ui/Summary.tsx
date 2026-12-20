import { oversText, runRate } from "../game/match";
import type { PublicState } from "../game/types";
import { WagonWheel } from "./WagonWheel";

export function Summary({
  state,
  best,
  onAgain,
  onMenu,
}: {
  state: PublicState;
  best: number;
  onAgain: () => void;
  onMenu: () => void;
}) {
  const balls = Math.max(1, state.stats.balls);
  const sr = ((state.stats.runs / balls) * 100).toFixed(1);
  const result =
    state.won === true ? "CHASE COMPLETE" : state.won === false ? "TARGET MISSED" : "INNINGS OVER";
  return (
    <div className="summary">
      <div className="summary-card">
        <p className="eyebrow">{result}</p>
        <h2>
          {state.stats.runs}/{state.stats.wickets}
        </h2>
        <p className="summary-sub">
          {oversText(state.stats.balls)} overs · RR {runRate(state.stats.runs, state.stats.balls)}
          {state.target != null ? ` · Target ${state.target}` : ""}
        </p>
        <div className="stat-row">
          <div><b>{sr}</b><span>Strike rate</span></div>
          <div><b>{state.stats.fours}</b><span>Fours</span></div>
          <div><b>{state.stats.sixes}</b><span>Sixes</span></div>
          <div><b>{best}</b><span>Best</span></div>
        </div>
        <WagonWheel shots={state.wagon} />
        <p className="wagon-caption">Wagon wheel · gold sixes, teal fours, red wickets</p>
        <div className="summary-actions">
          <button type="button" onClick={onAgain}>PLAY AGAIN</button>
          <button type="button" className="ghost" onClick={onMenu}>MODES</button>
        </div>
      </div>
    </div>
  );
}
