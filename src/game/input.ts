import type { FrameInput, ShotDir } from "./types";

export type InputController = {
  consume: () => FrameInput;
  setLoft: (on: boolean) => void;
  toggleLoft: () => void;
  isLoft: () => boolean;
  queueShot: (dir: ShotDir) => void;
  queueStart: () => void;
  dispose: () => void;
};

export function createInput(target: Window): InputController {
  let shot: ShotDir | null = null;
  let start = false;
  let loft = false;
  let loftOnce = false;
  let loftLatch = false;
  let shiftHeld = false;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const k = e.key;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Shift"].includes(k) || k === "Shift") {
      e.preventDefault();
    }
    if (k === "Shift") {
      shiftHeld = true;
      loft = true;
      return;
    }
    if (k === "Enter") {
      start = true;
      return;
    }
    if (k === " " || k === "Spacebar") {
      // Space starts from menus; during play it is a lofted straight shot.
      start = true;
      shot = "straight";
      loftOnce = true;
      loftLatch = true;
      return;
    }
    const dir = dirFromKey(k);
    if (dir) {
      shot = dir;
      if (shiftHeld || loft) loftLatch = true;
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === "Shift") {
      shiftHeld = false;
      loft = false;
    }
  };

  target.addEventListener("keydown", onKeyDown);
  target.addEventListener("keyup", onKeyUp);

  return {
    consume() {
      const frame: FrameInput = { shot, loft: loft || shiftHeld || loftOnce || loftLatch, start };
      shot = null;
      start = false;
      loftOnce = false;
      loftLatch = false;
      return frame;
    },
    setLoft(on: boolean) {
      loft = on;
    },
    toggleLoft() {
      loft = !loft;
    },
    isLoft() {
      return loft || shiftHeld;
    },
    queueShot(dir: ShotDir) {
      shot = dir;
      if (loft || shiftHeld) loftLatch = true;
    },
    queueStart() {
      start = true;
    },
    dispose() {
      target.removeEventListener("keydown", onKeyDown);
      target.removeEventListener("keyup", onKeyUp);
    },
  };
}

function dirFromKey(k: string): ShotDir | null {
  if (k === "ArrowRight" || k === "d" || k === "D") return "off";
  if (k === "ArrowLeft" || k === "a" || k === "A") return "leg";
  if (k === "ArrowUp" || k === "w" || k === "W") return "straight";
  if (k === "ArrowDown" || k === "s" || k === "S") return "defend";
  return null;
}
