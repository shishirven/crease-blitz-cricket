import type { Fielder } from "./types";

function fielder(
  id: string,
  role: string,
  x: number,
  z: number,
  kit: Fielder["kit"],
): Fielder {
  return { id, role, x, z, homeX: x, homeZ: z, vx: 0, vz: 0, state: "idle", dive: 0, kit };
}

export function defaultField(): { fielders: Fielder[]; keeper: Fielder; umpire: Fielder; bowler: Fielder } {
  return {
    keeper: fielder("keep", "WK", 0.05, -1.35, "keep"),
    umpire: fielder("ump", "UMP", 0.0, 22.3, "ump"),
    bowler: fielder("bowl", "BOWL", 0.35, 24.2, "bowl"),
    fielders: [
      fielder("slip", "SLIP", 1.35, -0.35, "field"),
      fielder("point", "POINT", 16, 6.5, "field"),
      fielder("cover", "COVER", 18, 16, "field"),
      fielder("midwicket", "MID-W", -17, 15, "field"),
      fielder("square", "SQ LEG", -15, 5.5, "field"),
      fielder("fine", "FINE", -12, -1.5, "field"),
      fielder("midoff", "MID-OFF", 8, 28, "field"),
      fielder("midon", "MID-ON", -8, 28, "field"),
      fielder("longon", "LONG-ON", -6, 46, "field"),
    ],
  };
}

export function resetField(fielders: Fielder[], keeper: Fielder, bowler: Fielder, umpire: Fielder): void {
  for (const f of [...fielders, keeper, bowler, umpire]) {
    f.x = f.homeX;
    f.z = f.homeZ;
    f.vx = 0;
    f.vz = 0;
    f.state = "idle";
    f.dive = 0;
  }
}
