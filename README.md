# Crease Blitz

Arcade 2.5D cricket for the browser. Time the ball, pick a shot, and clear the rope.

```bash
npm install
npm run dev
```

## Controls

Desktop:

- Arrow keys or WASD choose the shot. Left / A is leg side, right / D is off side, up / W is straight.
- Down or S plays a defensive block.
- Shift lofts the shot. Space starts the innings or plays a lofted straight drive.
- Enter starts or continues.

Phone:

- Use the LEG, STRAIGHT, OFF, and DEFEND pads.
- Toggle LOFT, or swipe in the shot direction.

## Modes

- **2-Over Blitz**: twelve balls, chase a high score.
- **5-Over Chase**: thirty balls to hunt a target.
- **Super Over**: six balls, two wickets.

High scores stay in the browser. Sound is synthesized in the page and can be muted.

The project is a Vite + React + TypeScript canvas game. `capacitor.config.ts` points a native wrap at the `dist` build.
