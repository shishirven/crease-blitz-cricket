import {
  beatenCommentary,
  fourCommentary,
  shotCall,
  sixCommentary,
  wicketCommentary,
} from "./commentary";
import {
  BALL_R,
  BATTERS,
  BOWLERS,
  CONTACT_PHASE,
  CONTACT_Z,
  CREASE_Z,
  STEP,
  STUMP_H,
  STUMP_HALF,
  SWING_DURATION,
  WINDUP,
  modeBalls,
  modeTitle,
  modeWickets,
} from "./constants";
import { defaultField, resetField } from "./field";
import {
  bladeEnds,
  boundaryPoint,
  buildDelivery,
  closestOnSegment,
  deliveryFromSpec,
  lengthClass,
  outsideBoundary,
  predictArrival,
  predictAtTime,
  stepFlight,
  stepPlay,
  sweetSpot,
} from "./physics";
import { backliftPose, dismissedPose, lerpPose, sampleShotPose, stancePose } from "./poses";
import { pick, randRange } from "./rng";
import { mulberry32 } from "./rng";
import {
  SHOTS,
  aimError,
  clampAim,
  classifyTiming,
  needleFromTimes,
  resolveShot,
  timingPower,
} from "./shots";
import type {
  Ball,
  BallPill,
  ContactQuality,
  Delivery,
  DeliveryKind,
  Dismissal,
  Fielder,
  FrameInput,
  GameEvent,
  Mode,
  Pose,
  PublicState,
  ShotDir,
  StumpBody,
  Swing,
  Vec3,
  WagonShot,
} from "./types";
import { clamp, horiz, lerp } from "./vec";


const KINDS: DeliveryKind[] = ["fast", "swing", "seam", "yorker", "bouncer", "offspin", "legspin"];

function freshBall(): Ball {
  return {
    x: 0.3,
    y: 2.05,
    z: 18.3,
    vx: 0,
    vy: 0,
    vz: 0,
    swingAx: 0,
    bounced: false,
    bounceCount: 0,
    rolling: false,
  };
}

function stumpBodies(): { stumps: StumpBody[]; bails: StumpBody[] } {
  const xs = [-STUMP_HALF, 0, STUMP_HALF];
  return {
    stumps: xs.map((x) => ({
      x,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      ang: 0,
      spin: 0,
      fallen: false,
    })),
    bails: [-0.057, 0.057].map((x) => ({
      x,
      y: STUMP_H,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      ang: 0,
      spin: 0,
      fallen: false,
    })),
  };
}

function pillFor(runs: number, wicket: boolean): BallPill {
  if (wicket) return "W";
  if (runs === 0) return "·";
  if (runs === 1) return "1";
  if (runs === 2) return "2";
  if (runs === 3) return "3";
  if (runs === 4) return "4";
  return "6";
}

export type Match = {
  state: PublicState;
  start: () => void;
  step: (dt: number, input: FrameInput) => void;
  forceDelivery: (spec: Partial<Delivery> & { kind: DeliveryKind }) => void;
};

export function createMatch(mode: Mode, seed = 1): Match {
  const rng = mulberry32(seed);
  const field = defaultField();
  const wood = stumpBodies();
  let forced: (Partial<Delivery> & { kind: DeliveryKind }) | null = null;
  let acc = 0;
  let pending: FrameInput = { shot: null, loft: false, start: false };
  let padHit = false;
  let padPos: Vec3 | null = null;
  let leaveResolved = false;
  let playTime = 0;
  let fielderHasBall = false;
  let throwTimer = 0;
  let contactPoint: Vec3 | null = null;
  let boundaryKind: 0 | 4 | 6 = 0;
  let landed = false;
  let landDist = 0;
  let chaseTarget = 0;
  let introLeft = 0;
  let resultLeft = 0;
  let overLeft = 0;
  let walk = 0;
  let appealLeft = 0;
  let pendingDismissal: Dismissal | null = null;
  let pendingGiven = true;
  let lastShot: Swing | null = null;
  let deliveryIndex = 0;

  const state: PublicState = {
    mode,
    phase: "menu",
    time: 0,
    seed,
    target: null,
    maxWickets: modeWickets(mode),
    maxBalls: modeBalls(mode),
    stats: { runs: 0, wickets: 0, balls: 0, fours: 0, sixes: 0, dots: 0 },
    overBalls: [],
    batterName: BATTERS[0]!,
    batterIndex: 0,
    bowlerName: BOWLERS[0]!,
    delivery: null,
    ball: freshBall(),
    trail: [],
    pose: stancePose(),
    backlift: 0,
    swing: null,
    swingPhase: 0,
    fielders: field.fielders,
    bowler: field.bowler,
    keeper: field.keeper,
    umpire: field.umpire,
    stumps: wood.stumps,
    bails: wood.bails,
    bounceMarker: null,
    idealPressTime: 0,
    timingNeedle: 0,
    timingVisible: false,
    lastTiming: null,
    lastQuality: "none",
    lastContactDist: 99,
    minBatBallDist: 99,
    struck: false,
    dismissal: null,
    banner: null,
    commentary: "Harbour Hawks need a fast start.",
    wagon: [],
    hitStop: 0,
    slowMo: 0,
    shake: 0,
    impact: null,
    fourPulse: 0,
    sixShow: 0,
    sixMeters: 0,
    appeal: false,
    finger: false,
    won: null,
    events: [],
    resultHold: 0,
    creaseFlash: 0,
  };

  function emit(ev: GameEvent): void {
    state.events.push(ev);
  }

  function banner(kicker: string, title: string, sub: string, kind: PublicState["banner"] extends infer B ? B extends { kind: infer K } ? K : never : never, life: number): void {
    state.banner = { kicker, title, sub, kind, life };
  }

  function resetWood(): void {
    const next = stumpBodies();
    state.stumps = next.stumps;
    state.bails = next.bails;
  }

  function prepareDelivery(): void {
    const kind = forced?.kind ?? pick(rng, KINDS);
    const delivery = forced ? deliveryFromSpec(forced) : buildDelivery(kind, rng);
    forced = null;
    state.delivery = delivery;
    state.ball = {
      ...freshBall(),
      x: delivery.release.x,
      y: delivery.release.y,
      z: delivery.release.z,
    };
    state.trail = [];
    state.struck = false;
    state.swing = null;
    state.swingPhase = 0;
    state.lastTiming = null;
    state.lastQuality = "none";
    state.lastContactDist = 99;
    state.minBatBallDist = 99;
    state.dismissal = null;
    state.bounceMarker = {
      x: delivery.bounceX,
      z: delivery.bounceZ,
      kind: delivery.kind,
      length: lengthClass(delivery.lengthZ),
    };
    state.bowlerName = BOWLERS[deliveryIndex % BOWLERS.length]!;
    deliveryIndex += 1;
    state.bowler.x = 0.4;
    state.bowler.z = 24.4;
    state.bowler.state = "run";
    state.timingVisible = true;
    state.timingNeedle = 0;
    state.keeper.x = delivery.line * 0.4;
    state.keeper.z = -1.35;
    state.keeper.state = "idle";
    state.umpire.state = "idle";
    state.appeal = false;
    state.finger = false;
    state.pose = stancePose();
    state.backlift = 0;
    state.timingVisible = false;
    padHit = false;
    padPos = null;
    leaveResolved = false;
    playTime = 0;
    fielderHasBall = false;
    throwTimer = 0;
    contactPoint = null;
    boundaryKind = 0;
    landed = false;
    landDist = 0;
    lastShot = null;
    pendingDismissal = null;
    walk = 0;
    resetWood();
    resetField(state.fielders, state.keeper, state.bowler, state.umpire);
    state.bowler.z = 24.4;
    state.phase = "runup";
    state.commentary = `${state.bowlerName} into the wind-up · ${delivery.label}`;
  }

  function releaseBall(): void {
    const d = state.delivery!;
    state.ball = {
      x: d.release.x,
      y: d.release.y,
      z: d.release.z,
      vx: d.velocity.x,
      vy: d.velocity.y,
      vz: d.velocity.z,
      swingAx: d.swingAx,
      bounced: false,
      bounceCount: 0,
      rolling: false,
    };
    const arrival = predictArrival(state.ball, CONTACT_Z, d.restitution, d.seam, d.spin);
    state.idealPressTime = state.time + arrival.time - WINDUP;
    state.phase = "flight";
    state.timingVisible = true;
    state.bowler.state = "idle";
    state.bowler.z = 16.6;
    emit({ type: "release", kind: d.kind });
    state.commentary = `${d.label} · ${lengthClass(d.lengthZ).toUpperCase()} · watch the marker`;
  }

  function beginSwing(dir: ShotDir, loft: boolean): void {
    if (state.swing || state.phase !== "flight" || !state.delivery) return;
    const error = state.time - state.idealPressTime;
    const timing = classifyTiming(error);
    const length = lengthClass(state.delivery.lengthZ);
    const shot = resolveShot(dir, loft, length);
    const predicted = predictAtTime(
      state.ball,
      WINDUP,
      state.delivery.restitution,
      state.delivery.seam,
      state.delivery.spin,
    );
    const aim = clampAim(SHOTS[shot], predicted);
    const swing: Swing = {
      shot,
      dir,
      loft,
      start: state.time,
      contactAt: state.time + WINDUP,
      duration: SWING_DURATION,
      contactPhase: CONTACT_PHASE,
      aim,
      error,
      timing,
    };
    state.swing = swing;
    lastShot = swing;
    state.lastTiming = timing;
    state.timingVisible = false;
    banner(timing, SHOTS[shot].name.toUpperCase(), length.toUpperCase(), "timing", 0.7);
  }

  function currentPose(): Pose {
    if (state.dismissal && state.phase !== "flight") {
      return dismissedPose(state.pose, walk);
    }
    if (state.appeal) {
      const hurt = stancePose();
      hurt.headDrop = 0.32;
      hurt.lean = 0.12;
      return hurt;
    }
    if (state.swing) {
      const phase = clamp((state.time - state.swing.start) / state.swing.duration, 0, 1);
      state.swingPhase = phase;
      let aim = state.swing.aim;
      const good = state.swing.timing === "PERFECT!" || state.swing.timing === "GOOD";
      if (good && !state.struck) {
        const live = { x: state.ball.x, y: state.ball.y, z: state.ball.z };
        const reach = SHOTS[state.swing.shot];
        const target = clampAim(reach, live);
        const pull = phase < 0.18 ? 0 : clamp((phase - 0.18) / 0.12, 0, 1);
        aim = {
          x: aim.x + (target.x - aim.x) * pull,
          y: aim.y + (target.y - aim.y) * pull,
          z: aim.z + (target.z - aim.z) * pull,
        };
      }
      return sampleShotPose(state.swing.shot, phase, aim);
    }
    const tIdeal = state.idealPressTime;
    const lift = state.phase === "flight" ? clamp(1 - (tIdeal - state.time) / 0.36, 0, 1) : 0;
    state.backlift = lift;
    return lerpPose(stancePose(), backliftPose(), lift);
  }

  function smashStumps(ball: Ball): void {
    for (const s of state.stumps) {
      s.fallen = true;
      s.ang = randRange(rng, 0.55, 1.15) * (rng() < 0.5 ? -1 : 1);
      s.vx = ball.vx * 0.12 + randRange(rng, -2.6, 2.6);
      s.vy = randRange(rng, 2.8, 4.6);
      s.vz = randRange(rng, 0.6, 2.4);
      s.spin = randRange(rng, -6, 6);
    }
    for (const b of state.bails) {
      b.fallen = true;
      b.ang = randRange(rng, -0.8, 0.8);
      b.vx = randRange(rng, -2.2, 2.2);
      b.vy = randRange(rng, 2.8, 4.4);
      b.vz = randRange(rng, 0.3, 1.6);
      b.spin = randRange(rng, -14, 14);
    }
    emit({ type: "stumps" });
  }

  function stepWood(dt: number): void {
    for (const s of [...state.stumps, ...state.bails]) {
      if (!s.fallen) continue;
      s.vy -= 9.81 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.ang += s.spin * dt;
      if (s.y < 0.04) {
        s.y = 0.04;
        s.vy *= -0.22;
        s.vx *= 0.62;
        s.vz *= 0.62;
        s.spin *= 0.35;
        // Keep broken timber lying down instead of spinning back upright.
        const lie = s.ang >= 0 ? 1.22 : -1.22;
        s.ang += (lie - s.ang) * Math.min(1, dt * 8);
        if (Math.abs(s.vy) < 0.35) s.vy = 0;
      }
    }
  }

  function tryBatContact(): void {
    if (!state.swing || state.struck || !state.delivery) return;
    const phase = state.swingPhase;
    const cp = state.swing.contactPhase;
    if (phase < cp - 0.03 || phase > cp + 0.055) return;
    const pose = state.pose;
    const handle = { x: pose.handleX, y: pose.handleY, z: pose.handleZ };
    const toe = { x: pose.toeX, y: pose.toeY, z: pose.toeZ };
    const blade = bladeEnds(handle, toe);
    const ballPos = { x: state.ball.x, y: state.ball.y, z: state.ball.z };
    const hit = closestOnSegment(ballPos, blade.heel, blade.toe);
    const sweet = sweetSpot(handle, toe);
    const sweetDist = Math.hypot(ballPos.x - sweet.x, ballPos.y - sweet.y, ballPos.z - sweet.z);
    state.minBatBallDist = Math.min(state.minBatBallDist, sweetDist);
    const reach = 0.16;
    if (hit.dist > reach) return;

    const def = SHOTS[state.swing.shot];
    const missAim = aimError(def, ballPos);
    const along = Math.abs(hit.t - 0.55);
    let quality: ContactQuality = "middled";
    const power = timingPower(state.swing.timing);
    if (def.defend && power >= 0.5 && missAim < 0.22) quality = "defended";
    else if (along > 0.38 || missAim > 0.28 || power < 0.35) quality = along > 0.42 ? "thickEdge" : "mishit";
    else if (state.swing.timing === "EARLY" || state.swing.timing === "LATE") quality = hit.point.y > sweet.y + 0.08 ? "topEdge" : "mishit";
    else if (power < 0.8) quality = "mishit";

    state.struck = true;
    state.lastQuality = quality;
    state.lastContactDist = sweetDist;
    // Seat the ball on the blade so the contact frame is the sweet spot, not a near miss.
    state.ball.x = hit.point.x;
    state.ball.y = hit.point.y;
    state.ball.z = hit.point.z;
    contactPoint = { x: hit.point.x, y: hit.point.y, z: hit.point.z };
    const perfect = state.swing.timing === "PERFECT!" && quality === "middled";
    state.impact = { x: hit.point.x, y: hit.point.y, z: hit.point.z, life: 0.34, perfect };
    state.shake = perfect ? 0.22 : 0.08;
    state.hitStop = perfect ? 0.16 : 0.07;
    emit({ type: "bat", perfect, quality });

    const face = { x: pose.faceX, y: pose.faceY, z: pose.faceZ };
    const fl = Math.hypot(face.x, face.y, face.z) || 1;
    const nx = face.x / fl;
    const nz = face.z / fl;
    let speed = def.exitSpeed * (0.35 + 0.65 * power);
    let launch = def.launch;
    if (quality === "defended") {
      speed = 6.5;
      launch = 0.02;
    } else if (quality === "thickEdge" || quality === "topEdge") {
      speed = 14 + power * 6;
      launch = quality === "topEdge" ? 0.85 : 0.55;
    } else if (quality === "mishit") {
      speed *= 0.62;
      launch += 0.12;
    }
    if (perfect) speed *= 1.06;

    const horizSpeed = Math.cos(launch) * speed;
    const up = Math.sin(launch) * speed;
    let dirX = nx;
    let dirZ = nz;
    if (quality === "thickEdge" || quality === "topEdge") {
      dirX = nx * 0.35 + (rng() - 0.5) * 0.8;
      dirZ = -0.35 - rng() * 0.4;
    }
    const dl = Math.hypot(dirX, dirZ) || 1;
    state.ball.vx = (dirX / dl) * horizSpeed;
    state.ball.vz = (dirZ / dl) * horizSpeed;
    state.ball.vy = Math.max(up, quality === "defended" ? 0.4 : 1.2);
    state.ball.swingAx = 0;
    state.ball.rolling = false;
    state.ball.bounced = false;
    state.ball.bounceCount = 0;
    state.phase = "inplay";
    state.timingVisible = false;
    playTime = 0;
    assignChase();
    state.commentary = shotCall(state.swing.shot, quality, state.swing.timing, 0);
  }

  function assignChase(): void {
    const b = state.ball;
    let best: Fielder | null = null;
    let bestScore = 1e9;
    const all = [...state.fielders, state.keeper, state.bowler];
    for (const f of all) {
      const score = Math.hypot(f.x - b.x, f.z - b.z) - (f.kit === "keep" ? 1 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = f;
      }
    }
    if (best) best.state = "run";
  }

  function moveFielder(f: Fielder, tx: number, tz: number, dt: number, speed: number): void {
    const dx = tx - f.x;
    const dz = tz - f.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.08) {
      f.vx = 0;
      f.vz = 0;
      return;
    }
    const step = Math.min(d, speed * dt);
    f.x += (dx / d) * step;
    f.z += (dz / d) * step;
    f.vx = (dx / d) * speed;
    f.vz = (dz / d) * speed;
  }

  function updateFielders(dt: number): void {
    const b = state.ball;
    const chasing = state.phase === "inplay" && !fielderHasBall;
    let primary: Fielder | null = null;
    let best = 1e9;
    const all = [...state.fielders, state.keeper, state.bowler];
    if (chasing) {
      for (const f of all) {
        if (f.kit === "ump") continue;
        const d = Math.hypot(f.x - b.x, f.z - b.z);
        if (d < best) {
          best = d;
          primary = f;
        }
      }
    }
    for (const f of all) {
      if (f.state === "celebrate" || f.state === "appeal") {
        f.dive = Math.max(0, f.dive - dt);
        continue;
      }
      if (chasing && f === primary) {
        const lead = b.rolling ? 0.15 : 0.35;
        moveFielder(f, b.x + b.vx * lead, b.z + b.vz * lead, dt, f.kit === "keep" ? 6.8 : 8.8);
        f.state = "run";
        const dist = Math.hypot(f.x - b.x, f.z - b.z);
        const risky = state.lastQuality === "thickEdge" || state.lastQuality === "topEdge" || state.lastQuality === "mishit";
        const lofted = !!lastShot && SHOTS[lastShot.shot].loft;
        const aerial = !b.bounced && b.vy < 1.2 && b.y > 0.7 && b.y < 2.35 && playTime > 0.42;
        const catchable = aerial && (risky || (lofted && state.lastQuality !== "middled") || (lofted && playTime > 0.85 && b.y < 1.8));
        if (catchable && dist < 1.15 && state.struck && state.lastQuality !== "defended") {
          f.state = "catch";
          f.dive = 0.45;
          fielderHasBall = true;
          b.vx = 0;
          b.vy = 0;
          b.vz = 0;
          b.x = f.x;
          b.y = clamp(b.y, 0.8, 1.8);
          b.z = f.z;
          beginAppeal("caught", true);
          return;
        }
        if ((b.rolling || b.y < 0.28) && dist < 1.2) {
          fielderHasBall = true;
          f.state = "throw";
          throwTimer = 0.55;
          b.vx = 0;
          b.vy = 0;
          b.vz = 0;
          b.y = 0.9;
        }
      } else if (chasing && f.kit !== "ump") {
        moveFielder(f, lerp(f.x, b.x, 0.08), lerp(f.z, b.z, 0.05), dt, 3.2);
      } else if (!chasing && f.state !== "throw") {
        moveFielder(f, f.homeX, f.homeZ, dt, 4.2);
        if (Math.hypot(f.x - f.homeX, f.z - f.homeZ) < 0.2) f.state = "idle";
      }
      if (f.dive > 0) f.dive -= dt;
    }
  }

  function wagonAngle(from: Vec3, to: Vec3): number {
    return Math.atan2(to.x - from.x, to.z - from.z);
  }

  function recordWagon(runs: number, boundary: 0 | 4 | 6, wicket: boolean, label: string): void {
    const from = contactPoint ?? { x: 0, y: 0, z: CREASE_Z };
    const to = { x: state.ball.x, y: 0, z: state.ball.z };
    const dist = horiz(from, to);
    const shot: WagonShot = {
      runs,
      angle: wagonAngle(from, to),
      dist: Math.max(8, dist),
      boundary,
      wicket,
      label,
    };
    state.wagon.push(shot);
  }

  function finishBall(runs: number, wicket: boolean, dismissal: Dismissal | null, text: string): void {
    if (state.phase === "result" || state.phase === "summary") return;
    state.stats.balls += 1;
    if (wicket) {
      state.stats.wickets += 1;
      state.dismissal = dismissal;
      recordWagon(0, 0, true, dismissal ?? "out");
    } else {
      state.stats.runs += runs;
      if (runs === 4) state.stats.fours += 1;
      if (runs === 6) state.stats.sixes += 1;
      if (runs === 0) state.stats.dots += 1;
      if (state.struck || runs > 0) {
        recordWagon(runs, runs === 4 ? 4 : runs === 6 ? 6 : 0, false, lastShot ? SHOTS[lastShot.shot].name : "leave");
      }
    }
    state.overBalls.push(pillFor(runs, wicket));
    state.commentary = text;
    state.phase = "result";
    state.resultHold = wicket ? 2.5 : runs >= 6 ? 2.7 : runs >= 4 ? 2.15 : 1.15;
    resultLeft = state.resultHold;
    state.timingVisible = false;

    if (!wicket && runs === 4) {
      state.fourPulse = 1;
      state.banner = {
        kicker: "BOUNDARY",
        title: "FOUR!",
        sub: text,
        kind: "four",
        life: 2.1,
      };
      emit({ type: "four", text });
    } else if (!wicket && runs === 6) {
      state.sixShow = 1;
      state.slowMo = 0.55;
      state.banner = {
        kicker: `${state.sixMeters || landDist || 78}m`,
        title: "MAXIMUM SIX!",
        sub: text,
        kind: "six",
        life: 2.6,
      };
      emit({ type: "six", text, meters: state.sixMeters });
    } else if (wicket) {
      state.banner = {
        kicker: "WICKET",
        title: "OUT!",
        sub: text,
        kind: "wicket",
        life: 2.4,
      };
      emit({ type: "wicket", dismissal: dismissal ?? "bowled", text });
    } else {
      state.banner = {
        kicker: state.lastTiming ?? "BALL",
        title: runs === 0 ? "DOT" : `${runs} RUN${runs === 1 ? "" : "S"}`,
        sub: text,
        kind: "info",
        life: 1.05,
      };
    }

    if (state.target != null && state.stats.runs >= state.target) {
      state.won = true;
    }
  }

  function beginAppeal(kind: Dismissal, given: boolean): void {
    pendingDismissal = kind;
    pendingGiven = given;
    appealLeft = given ? 1.15 : 0.85;
    state.appeal = true;
    state.phase = "inplay";
    state.commentary = given ? "HOWZAT!" : "HOWZAT? ... not out";
    emit({ type: "appeal", given });
    for (const f of state.fielders) f.state = "appeal";
    state.keeper.state = "appeal";
    state.bowler.state = "appeal";
    if (kind === "bowled") smashStumps(state.ball);
  }

  function resolveAppeal(): void {
    state.appeal = false;
    if (pendingGiven && pendingDismissal) {
      state.finger = true;
      state.umpire.state = "appeal";
      finishBall(0, true, pendingDismissal, wicketCommentary(pendingDismissal));
    } else {
      finishBall(0, false, null, "NOT OUT · umpire shakes his head");
    }
    pendingDismissal = null;
  }

  function checkLeave(): void {
    if (leaveResolved || state.struck || state.phase !== "flight") return;
    const b = state.ball;
    const pose = state.pose;
    const stumpCorridor = Math.abs(b.x) <= STUMP_HALF + 0.02 && b.y <= STUMP_H + 0.02;
    if (!padHit && !stumpCorridor && b.z < pose.rootZ + 0.32 && b.z > pose.rootZ - 0.08 && b.y < 0.7 && b.y > 0.05) {
      if (Math.abs(b.x - pose.rootX) < 0.22) {
        padHit = true;
        padPos = { x: b.x, y: b.y, z: b.z };
        b.vx *= 0.2;
        b.vz *= 0.35;
        b.vy = Math.min(b.vy, 0.4);
      }
    }

    if (b.z > 0.05) return;
    leaveResolved = true;
    const inStumps = Math.abs(b.x) <= STUMP_HALF + 0.03 && b.y <= STUMP_H + 0.04 && b.y >= 0;
    if (inStumps) {
      beginAppeal("bowled", true);
      return;
    }
    if (padHit && padPos) {
      const inLine = Math.abs(padPos.x) < STUMP_HALF + 0.05;
      const pitchedInLine = state.delivery ? Math.abs(state.delivery.line) < 0.2 || state.ball.bounced : true;
      const wouldHit = inLine && padPos.y < STUMP_H && pitchedInLine;
      if (wouldHit && Math.abs(padPos.x) < 0.2) {
        beginAppeal("lbw", true);
        return;
      }
      if (inLine) {
        beginAppeal("lbw", false);
        return;
      }
      finishBall(0, false, null, beatenCommentary("pad"));
      return;
    }
    state.keeper.state = "catch";
    finishBall(0, false, null, state.swing ? beatenCommentary("beat") : "LEFT ALONE · keeper takes it");
  }

  function checkBoundaryAndEnd(): void {
    const b = state.ball;
    if (boundaryKind === 0 && outsideBoundary(b.x, b.z) && state.struck) {
      const aerial = b.bounceCount === 0 && !b.rolling;
      boundaryKind = aerial ? 6 : 4;
      const edge = boundaryPoint(b.x, b.z);
      const from = contactPoint ?? { x: 0, y: 0, z: CREASE_Z };
      landDist = Math.round(horiz(from, edge));
      if (boundaryKind === 6) {
        state.sixMeters = landDist;
        state.slowMo = Math.max(state.slowMo, 0.7);
      } else {
        state.fourPulse = 1;
      }
    }

    if (boundaryKind === 6 && b.y <= BALL_R + 0.02 && !landed) {
      landed = true;
      const from = contactPoint ?? { x: 0, y: 0, z: CREASE_Z };
      landDist = Math.round(horiz(from, b));
      state.sixMeters = Math.max(state.sixMeters, landDist);
    }

    if (boundaryKind === 4) {
      const shot = lastShot?.shot ?? "coverDrive";
      finishBall(4, false, null, fourCommentary(shot, rng));
      return;
    }
    if (boundaryKind === 6 && (landed || playTime > 2.4)) {
      const shot = lastShot?.shot ?? "loftStraight";
      const meters = state.sixMeters || landDist || 80;
      state.sixMeters = meters;
      finishBall(6, false, null, sixCommentary(shot, meters, rng));
      return;
    }

    if (fielderHasBall && throwTimer <= 0 && state.lastQuality !== "none") {
      const from = contactPoint ?? { x: 0, y: 0, z: CREASE_Z };
      const dist = horiz(from, b);
      let runs = 0;
      if (state.lastQuality === "defended") runs = dist > 18 ? 1 : 0;
      else if (dist < 16) runs = 0;
      else if (dist < 30) runs = 1;
      else if (dist < 46) runs = 2;
      else runs = 3;
      if (state.lastQuality === "thickEdge" || state.lastQuality === "topEdge") runs = Math.min(runs, 1);
      const text = lastShot
        ? shotCall(lastShot.shot, state.lastQuality, lastShot.timing, runs)
        : `${runs} run`;
      finishBall(runs, false, null, text);
      return;
    }

    const stopped = state.ball.rolling && Math.hypot(state.ball.vx, state.ball.vz) < 0.15;
    if ((stopped && playTime > 0.8) || playTime > 5.5) {
      const from = contactPoint ?? { x: 0, y: 0, z: CREASE_Z };
      const dist = horiz(from, state.ball);
      let runs = dist < 18 ? 1 : dist < 34 ? 2 : 3;
      if (state.lastQuality === "defended") runs = 0;
      finishBall(runs, false, null, lastShot ? shotCall(lastShot.shot, state.lastQuality, lastShot.timing, runs) : `${runs} runs`);
    }
  }

  function nextAfterResult(): void {
    const oversDone = state.stats.balls >= state.maxBalls;
    const allOut = state.stats.wickets >= state.maxWickets;
    const chased = state.target != null && state.stats.runs >= state.target;
    if (oversDone || allOut || chased) {
      state.phase = "summary";
      if (state.target != null) state.won = state.stats.runs >= state.target;
      else state.won = null;
      state.banner = {
        kicker: modeTitle(mode),
        title: chased ? "CHASE COMPLETE" : allOut ? "ALL OUT" : "INNINGS OVER",
        sub: `${state.stats.runs}/${state.stats.wickets}`,
        kind: "info",
        life: 3,
      };
      return;
    }
    if (state.dismissal) {
      state.batterIndex = Math.min(BATTERS.length - 1, state.batterIndex + 1);
      state.batterName = BATTERS[state.batterIndex]!;
    }
    if (state.stats.balls > 0 && state.stats.balls % 6 === 0) {
      state.phase = "overbreak";
      overLeft = 0.9;
      state.overBalls = [];
      state.commentary = "END OF OVER";
      state.banner = { kicker: "OVER", title: "END OF OVER", sub: `${state.stats.runs}/${state.stats.wickets}`, kind: "info", life: 0.9 };
      return;
    }
    prepareDelivery();
  }

  function tickFx(dt: number): void {
    if (state.banner) {
      state.banner.life -= dt;
      if (state.banner.life <= 0) state.banner = null;
    }
    if (state.impact) {
      state.impact.life -= dt;
      if (state.impact.life <= 0) state.impact = null;
    }
    state.shake = Math.max(0, state.shake - dt);
    state.fourPulse = Math.max(0, state.fourPulse - dt * 0.7);
    state.sixShow = Math.max(0, state.sixShow - dt * 0.35);
    state.creaseFlash = Math.max(0, state.creaseFlash - dt);
    if (state.slowMo > 0) state.slowMo = Math.max(0, state.slowMo - dt);
  }

  function simulate(dt: number, input: FrameInput): void {
    state.time += dt;
    tickFx(dt);
    stepWood(dt);

    if (state.phase === "menu" || state.phase === "summary") {
      state.pose = stancePose();
      return;
    }

    if (state.phase === "intro") {
      introLeft -= dt;
      state.pose = stancePose();
      if (introLeft <= 0 || input.start) prepareDelivery();
      return;
    }

    if (state.phase === "overbreak") {
      overLeft -= dt;
      if (overLeft <= 0 || input.start) prepareDelivery();
      return;
    }

    if (state.phase === "result") {
      resultLeft -= dt;
      state.resultHold = resultLeft;
      if (state.dismissal) {
        walk = clamp(walk + dt * 0.55, 0, 1);
        state.pose = dismissedPose(stancePose(), walk);
      }
      updateFielders(dt);
      if (resultLeft <= 0 || (input.start && resultLeft < state.resultHold - 0.35)) nextAfterResult();
      return;
    }

    if (state.phase === "runup") {
      const u = clamp((24.4 - state.bowler.z) / 6.2, 0, 1);
      state.bowler.z -= 7.4 * dt;
      state.bowler.x = 0.35 + Math.sin(state.time * 14) * 0.04;
      state.pose = stancePose();
      if (state.bowler.z <= 18.15 || u >= 1) releaseBall();
      return;
    }

    if (state.phase === "flight") {
      if (input.shot) beginSwing(input.shot, input.loft);
      state.pose = currentPose();
      if (state.delivery) {
        const note = stepFlight(
          state.ball,
          dt,
          state.delivery.restitution,
          state.delivery.seam,
          state.delivery.spin,
        );
        if (note.bounced) {
          emit({ type: "bounce" });
          state.creaseFlash = 0.25;
        }
      }
      state.trail.push({ x: state.ball.x, y: state.ball.y, z: state.ball.z });
      if (state.trail.length > 18) state.trail.shift();
      state.timingNeedle = needleFromTimes(state.time, state.idealPressTime);
      tryBatContact();
      if (state.phase === "flight") checkLeave();
      if (appealLeft > 0 && state.appeal) {
        appealLeft -= dt;
        if (appealLeft <= 0) resolveAppeal();
      }
      return;
    }

    if (state.phase === "inplay") {
      if (state.appeal) {
        appealLeft -= dt;
        state.pose = currentPose();
        stepWood(dt);
        if (appealLeft <= 0) resolveAppeal();
        return;
      }
      playTime += dt;
      state.pose = currentPose();
      if (!fielderHasBall) stepPlay(state.ball, dt);
      state.trail.push({ x: state.ball.x, y: state.ball.y, z: state.ball.z });
      if (state.trail.length > 28) state.trail.shift();
      if (fielderHasBall) throwTimer -= dt;
      updateFielders(dt);
      if (state.phase === "inplay" && !state.appeal) checkBoundaryAndEnd();
    }
  }

  function start(): void {
    state.stats = { runs: 0, wickets: 0, balls: 0, fours: 0, sixes: 0, dots: 0 };
    state.overBalls = [];
    state.wagon = [];
    state.batterIndex = 0;
    state.batterName = BATTERS[0]!;
    state.won = null;
    state.dismissal = null;
    if (mode === "chase") {
      chaseTarget = 36 + Math.floor(rng() * 19);
      state.target = chaseTarget;
    } else if (mode === "super") {
      chaseTarget = 10 + Math.floor(rng() * 9);
      state.target = chaseTarget;
    } else {
      state.target = null;
    }
    state.phase = "intro";
    introLeft = 1.35;
    state.banner = {
      kicker: "HARBOUR HAWKS",
      title: modeTitle(mode),
      sub: state.target != null ? `CHASE ${state.target}` : "SET A SCORE",
      kind: "info",
      life: 1.35,
    };
    state.commentary = state.target != null ? `Target ${state.target}. Time the ball.` : "Two overs. Hit out.";
    resetField(state.fielders, state.keeper, state.bowler, state.umpire);
    state.pose = stancePose();
  }

  function step(dt: number, input: FrameInput): void {
    state.events = [];
    if (input.shot || input.start) pending = input;
    const use = pending;
    pending = { shot: null, loft: input.loft, start: false };

    if (state.hitStop > 0) {
      state.hitStop = Math.max(0, state.hitStop - dt);
      if (state.impact) state.impact.life = Math.max(state.impact.life, 0.2);
      tickFx(dt * 0.2);
      return;
    }
    let scaled = dt;
    if (state.slowMo > 0) scaled = dt * 0.34;
    acc += Math.min(0.05, scaled);
    let first = true;
    while (acc >= STEP) {
      simulate(STEP, first ? use : { shot: null, loft: use.loft, start: false });
      acc -= STEP;
      first = false;
      if (state.hitStop > 0) {
        acc = 0;
        break;
      }
    }
  }

  function forceDelivery(spec: Partial<Delivery> & { kind: DeliveryKind }): void {
    forced = spec;
  }

  return { state, start, step, forceDelivery };
}

export function oversText(balls: number): string {
  const o = Math.floor(balls / 6);
  const b = balls % 6;
  return `${o}.${b}`;
}

export function runRate(runs: number, balls: number): string {
  if (balls <= 0) return "0.00";
  return ((runs * 6) / balls).toFixed(2);
}

export function needText(state: PublicState): string | null {
  if (state.target == null) return null;
  const need = Math.max(0, state.target - state.stats.runs);
  const left = Math.max(0, state.maxBalls - state.stats.balls);
  return `NEED ${need} OFF ${left}`;
}