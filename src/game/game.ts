import { createAudio, type AudioBus } from "./audio";
import { createInput, type InputController } from "./input";
import { createMatch, type Match } from "./match";
import { createRenderer, type Renderer } from "./renderer";
import type { Mode, PublicState, ShotDir } from "./types";

export type GameHandle = {
  start: (mode: Mode, seed?: number) => void;
  toMenu: () => void;
  setMuted: (muted: boolean) => void;
  isMuted: () => boolean;
  queueShot: (dir: ShotDir) => void;
  queueStart: () => void;
  toggleLoft: () => void;
  setLoft: (on: boolean) => void;
  isLoft: () => boolean;
  getState: () => PublicState;
  forceDelivery: Match["forceDelivery"];
  dispose: () => void;
};

declare global {
  interface Window {
    __CREASE__?: {
      getState: () => PublicState;
      start: (mode: Mode, seed?: number) => void;
      forceDelivery: Match["forceDelivery"];
      queueShot: (dir: ShotDir) => void;
      queueStart: () => void;
    };
  }
}

export function createGame(canvas: HTMLCanvasElement, onSummary: (state: PublicState) => void): GameHandle {
  const maybeCtx = canvas.getContext("2d");
  if (!maybeCtx) throw new Error("Canvas unsupported");
  const ctx = maybeCtx;
  const renderer: Renderer = createRenderer(ctx);
  const audio: AudioBus = createAudio();
  const input: InputController = createInput(window);
  let match: Match = createMatch("blitz", 7);
  let raf = 0;
  let last = performance.now();
  let running = true;
  let summarySent = false;
  let cssW = 1;
  let cssH = 1;

  function resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cssW = canvas.clientWidth || window.innerWidth;
    cssH = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function handleEvents(state: PublicState): void {
    for (const ev of state.events) {
      if (ev.type === "release") audio.release();
      if (ev.type === "bounce") audio.bounce();
      if (ev.type === "bat") audio.bat(ev.perfect);
      if (ev.type === "stumps") audio.stumps();
      if (ev.type === "appeal") audio.howzat();
      if (ev.type === "four") audio.four();
      if (ev.type === "six") audio.six();
    }
  }

  function frame(now: number): void {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    resize();
    const raw = input.consume();
    const phase = match.state.phase;
    const playShot = phase === "flight" ? raw.shot : null;
    const start = raw.start && (phase === "intro" || phase === "result" || phase === "overbreak" || phase === "summary");
    match.step(dt, { shot: playShot, loft: raw.loft, start });
    handleEvents(match.state);
    audio.crowdBed(match.state.phase !== "menu" && match.state.phase !== "summary");
    ctx.setTransform(Math.min(2, window.devicePixelRatio || 1), 0, 0, Math.min(2, window.devicePixelRatio || 1), 0, 0);
    renderer.draw(match.state, cssW, cssH, dt);
    if (match.state.phase === "summary" && !summarySent) {
      summarySent = true;
      onSummary(match.state);
    }
    raf = requestAnimationFrame(frame);
  }

  resize();
  raf = requestAnimationFrame(frame);

  const handle: GameHandle = {
    start(mode, seed = (Math.random() * 1e9) | 0) {
      audio.unlock();
      match = createMatch(mode, seed);
      match.start();
      summarySent = false;
    },
    toMenu() {
      match = createMatch("blitz", 3);
      summarySent = false;
    },
    setMuted(muted) {
      audio.setMuted(muted);
    },
    isMuted() {
      return audio.isMuted();
    },
    queueShot(dir) {
      input.queueShot(dir);
    },
    queueStart() {
      input.queueStart();
    },
    toggleLoft() {
      input.toggleLoft();
    },
    setLoft(on) {
      input.setLoft(on);
    },
    isLoft() {
      return input.isLoft();
    },
    getState() {
      return match.state;
    },
    forceDelivery(spec) {
      match.forceDelivery(spec);
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      input.dispose();
      audio.crowdBed(false);
    },
  };

  window.__CREASE__ = {
    getState: () => match.state,
    start: (mode, seed) => handle.start(mode, seed),
    forceDelivery: (spec) => match.forceDelivery(spec),
    queueShot: (dir) => input.queueShot(dir),
    queueStart: () => input.queueStart(),
  };

  return handle;
}
