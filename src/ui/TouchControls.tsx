import type { ShotDir } from "../game/types";

export function TouchControls({
  loft,
  onShot,
  onLoft,
}: {
  loft: boolean;
  onShot: (dir: ShotDir) => void;
  onLoft: () => void;
}) {
  return (
    <div className="touch">
      <button type="button" onClick={() => onShot("leg")}>LEG</button>
      <button type="button" onClick={() => onShot("straight")}>STRAIGHT</button>
      <button type="button" onClick={() => onShot("off")}>OFF</button>
      <button type="button" onClick={() => onShot("defend")}>DEFEND</button>
      <button type="button" className={loft ? "loft on" : "loft"} onClick={onLoft}>
        {loft ? "LOFT ON" : "LOFT"}
      </button>
    </div>
  );
}
