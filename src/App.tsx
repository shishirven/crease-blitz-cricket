import { useEffect, useRef, useState } from "react";
import { createGame, type GameHandle } from "./game/game";
import { loadScores, recordScore, type Scores } from "./game/storage";
import type { Mode, PublicState, ShotDir } from "./game/types";
import { Menu } from "./ui/Menu";
import { Summary } from "./ui/Summary";
import { TouchControls } from "./ui/TouchControls";

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameHandle | null>(null);
  const [screen, setScreen] = useState<"menu" | "play" | "summary">("menu");
  const [mode, setMode] = useState<Mode>("blitz");
  const [summary, setSummary] = useState<PublicState | null>(null);
  const [scores, setScores] = useState<Scores>(() => loadScores());
  const [muted, setMuted] = useState(false);
  const [loft, setLoft] = useState(false);
  const screenRef = useRef(screen);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = createGame(canvas, (state) => {
      const next = recordScore(state.mode, state.stats.runs, state.won);
      setScores(next);
      setSummary({ ...state, wagon: [...state.wagon], stats: { ...state.stats } });
      setScreen("summary");
    });
    gameRef.current = game;
    return () => game.dispose();
  }, []);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (screenRef.current === "menu" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        play("blitz");
      }
      if (screenRef.current === "summary" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        play(mode);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

  function play(next: Mode) {
    setMode(next);
    setSummary(null);
    setScreen("play");
    gameRef.current?.start(next);
  }

  function swipe(dir: ShotDir) {
    gameRef.current?.queueShot(dir);
  }

  return (
    <div
      className="app"
      onPointerDown={() => gameRef.current && undefined}
      onTouchStart={(e) => {
        const t = e.changedTouches[0];
        if (!t) return;
        (e.currentTarget as HTMLDivElement).dataset.sx = String(t.clientX);
        (e.currentTarget as HTMLDivElement).dataset.sy = String(t.clientY);
      }}
      onTouchEnd={(e) => {
        if (screen !== "play") return;
        const t = e.changedTouches[0];
        const host = e.currentTarget as HTMLDivElement;
        const sx = Number(host.dataset.sx || 0);
        const sy = Number(host.dataset.sy || 0);
        if (!t) return;
        const dx = t.clientX - sx;
        const dy = t.clientY - sy;
        if (Math.hypot(dx, dy) < 28) return;
        if (Math.abs(dx) > Math.abs(dy)) swipe(dx > 0 ? "off" : "leg");
        else swipe(dy < 0 ? "straight" : "defend");
      }}
    >
      <canvas ref={canvasRef} className="stage" />
      {screen === "menu" && (
        <Menu
          scores={scores}
          muted={muted}
          onPlay={play}
          onMute={() => {
            const next = !muted;
            setMuted(next);
            gameRef.current?.setMuted(next);
          }}
        />
      )}
      {screen === "play" && (
        <>
          <button
            className="mute floating"
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              gameRef.current?.setMuted(next);
            }}
          >
            {muted ? "MUTED" : "SOUND"}
          </button>
          <div className="keybar">
            <span>← LEG</span>
            <span>↑ STRAIGHT</span>
            <span>→ OFF</span>
            <span>↓ DEFEND</span>
            <span>SHIFT LOFT</span>
            <span>SPACE POWER</span>
          </div>
          <TouchControls
            loft={loft}
            onLoft={() => {
              gameRef.current?.toggleLoft();
              setLoft((v) => !v);
            }}
            onShot={(dir) => gameRef.current?.queueShot(dir)}
          />
        </>
      )}
      {screen === "summary" && summary && (
        <Summary
          state={summary}
          best={mode === "blitz" ? scores.blitz : mode === "chase" ? scores.chase : scores.super}
          onAgain={() => play(mode)}
          onMenu={() => {
            gameRef.current?.toMenu();
            setScreen("menu");
          }}
        />
      )}
    </div>
  );
}
