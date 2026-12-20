import {
  BALL_R,
  BOUND_X,
  BOUND_Z,
  GRAVITY,
  PITCH_CENTER_Z,
  PITCH_LEN,
} from "./constants";
import type { Ball, Delivery, DeliveryKind, LengthClass, Vec3 } from "./types";
import { randRange } from "./rng";
import { clamp } from "./vec";

export function cloneBall(b: Ball): Ball {
  return { ...b };
}

export function lengthClass(lengthZ: number): LengthClass {
  if (lengthZ < 2.1) return "yorker";
  if (lengthZ < 4.6) return "full";
  if (lengthZ < 8.2) return "good";
  if (lengthZ < 11.4) return "short";
  return "bouncer";
}

export function onPitch(x: number, z: number): boolean {
  return Math.abs(x) < 1.7 && z > -0.4 && z < PITCH_LEN + 0.6;
}

export function outsideBoundary(x: number, z: number): boolean {
  const dx = x / BOUND_X;
  const dz = (z - PITCH_CENTER_Z) / BOUND_Z;
  return dx * dx + dz * dz > 1;
}

export function boundaryPoint(x: number, z: number): Vec3 {
  const dx = x;
  const dz = z - PITCH_CENTER_Z;
  const dxn = dx / BOUND_X;
  const dzn = dz / BOUND_Z;
  const m = Math.hypot(dxn, dzn) || 1;
  return {
    x: (dxn / m) * BOUND_X,
    y: 0,
    z: PITCH_CENTER_Z + (dzn / m) * BOUND_Z,
  };
}

function applyDrag(b: Ball, dt: number, k: number): void {
  const sp = Math.hypot(b.vx, b.vy, b.vz);
  if (sp < 0.001) return;
  const f = Math.max(0, 1 - k * sp * dt);
  b.vx *= f;
  b.vy *= f;
  b.vz *= f;
}

export type FlightNote = { bounced: boolean; bounceX: number; bounceZ: number };

export function stepFlight(b: Ball, dt: number, restitution: number, seam: number, spin: number): FlightNote {
  const note: FlightNote = { bounced: false, bounceX: 0, bounceZ: 0 };
  b.vx += b.swingAx * dt;
  applyDrag(b, dt, 0.012);
  b.vy -= GRAVITY * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;

  if (!b.bounced && b.y <= BALL_R && b.vy < 0 && onPitch(b.x, b.z)) {
    b.y = BALL_R;
    b.vy = -b.vy * restitution;
    b.vz *= 0.9;
    b.vx += seam + spin;
    b.vx *= 0.96;
    b.swingAx = 0;
    b.bounced = true;
    b.bounceCount = 1;
    note.bounced = true;
    note.bounceX = b.x;
    note.bounceZ = b.z;
  } else if (b.y < BALL_R) {
    b.y = BALL_R;
    if (b.vy < 0) b.vy = -b.vy * 0.35;
  }
  return note;
}

export function stepPlay(b: Ball, dt: number): FlightNote {
  const note: FlightNote = { bounced: false, bounceX: 0, bounceZ: 0 };
  applyDrag(b, dt, b.rolling ? 0.004 : b.y > 1.4 ? 0.008 : 0.015);
  if (!b.rolling) b.vy -= GRAVITY * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;

  const pitch = onPitch(b.x, b.z);
  const rest = pitch ? 0.48 : 0.4;
  if (b.y <= BALL_R && b.vy <= 0) {
    b.y = BALL_R;
    if (Math.abs(b.vy) > 0.55) {
      b.vy = -b.vy * rest;
      b.vx *= pitch ? 0.86 : 0.78;
      b.vz *= pitch ? 0.86 : 0.78;
      b.bounceCount += 1;
      b.bounced = true;
      note.bounced = true;
      note.bounceX = b.x;
      note.bounceZ = b.z;
    } else {
      b.vy = 0;
      b.rolling = true;
    }
  }

  if (b.rolling || (b.y <= BALL_R + 0.01 && Math.abs(b.vy) < 0.2)) {
    b.rolling = true;
    b.y = BALL_R;
    b.vy = 0;
    const sp = Math.hypot(b.vx, b.vz);
    const friction = pitch ? 3.4 : 2.5;
    if (sp > 0.04) {
      const dec = Math.min(sp, friction * dt);
      b.vx -= (b.vx / sp) * dec;
      b.vz -= (b.vz / sp) * dec;
    } else {
      b.vx = 0;
      b.vz = 0;
    }
  }
  return note;
}

export function predictArrival(ball: Ball, contactZ: number, restitution: number, seam: number, spin: number): { time: number; pos: Vec3 } {
  const b = cloneBall(ball);
  let t = 0;
  const dt = 1 / 240;
  while (t < 2.4 && b.z > contactZ) {
    stepFlight(b, dt, restitution, seam, spin);
    t += dt;
  }
  return { time: t, pos: { x: b.x, y: b.y, z: b.z } };
}

export function predictAtTime(ball: Ball, time: number, restitution: number, seam: number, spin: number): Vec3 {
  const b = cloneBall(ball);
  let t = 0;
  const dt = 1 / 240;
  while (t < time) {
    const step = Math.min(dt, time - t);
    stepFlight(b, step, restitution, seam, spin);
    t += step;
  }
  return { x: b.x, y: b.y, z: b.z };
}

function kindLabel(kind: DeliveryKind): string {
  switch (kind) {
    case "fast":
      return "PACE";
    case "swing":
      return "SWING";
    case "seam":
      return "SEAM";
    case "yorker":
      return "YORKER";
    case "bouncer":
      return "BOUNCER";
    case "offspin":
      return "OFF-SPIN";
    case "legspin":
      return "LEG-SPIN";
  }
}

export function buildDelivery(kind: DeliveryKind, rng: () => number): Delivery {
  const release: Vec3 = { x: randRange(rng, 0.18, 0.42), y: kind === "bouncer" ? 2.22 : 2.08, z: 18.35 };
  let lengthZ = 6;
  let line = randRange(rng, -0.16, 0.22);
  let speed = 31;
  let swingAx = 0;
  let seam = 0;
  let spin = 0;
  let restitution = 0.56;

  switch (kind) {
    case "fast":
      lengthZ = randRange(rng, 5.2, 8.4);
      speed = randRange(rng, 31.5, 35.5);
      line = randRange(rng, -0.12, 0.2);
      seam = randRange(rng, -0.12, 0.12);
      break;
    case "swing":
      lengthZ = randRange(rng, 4.8, 7.6);
      speed = randRange(rng, 29.5, 33);
      swingAx = (rng() < 0.5 ? -1 : 1) * randRange(rng, 1.6, 2.8);
      line = swingAx > 0 ? randRange(rng, -0.18, 0.02) : randRange(rng, 0.02, 0.22);
      break;
    case "seam":
      lengthZ = randRange(rng, 5.4, 8.8);
      speed = randRange(rng, 29, 33);
      seam = (rng() < 0.5 ? -1 : 1) * randRange(rng, 0.28, 0.55);
      break;
    case "yorker":
      lengthZ = randRange(rng, 0.55, 1.55);
      speed = randRange(rng, 32, 36);
      line = randRange(rng, -0.08, 0.12);
      restitution = 0.38;
      release.y = 1.95;
      break;
    case "bouncer":
      lengthZ = randRange(rng, 11.2, 13.4);
      speed = randRange(rng, 30.5, 34.5);
      line = randRange(rng, -0.18, 0.16);
      restitution = 0.68;
      break;
    case "offspin":
      lengthZ = randRange(rng, 3.8, 6.8);
      speed = randRange(rng, 19.5, 23);
      line = randRange(rng, -0.05, 0.18);
      spin = randRange(rng, 0.42, 0.78);
      restitution = 0.5;
      release.y = 2.15;
      break;
    case "legspin":
      lengthZ = randRange(rng, 3.6, 6.6);
      speed = randRange(rng, 18.8, 22.4);
      line = randRange(rng, -0.12, 0.1);
      spin = -randRange(rng, 0.48, 0.86);
      restitution = 0.5;
      release.y = 2.15;
      break;
  }

  const vz = -speed;
  const flightT = (release.z - lengthZ) / speed;
  const vy = (BALL_R - release.y + 0.5 * GRAVITY * flightT * flightT) / flightT;
  const vx = (line - release.x) / flightT - 0.5 * swingAx * flightT;

  return calibrateDelivery({
    kind,
    line,
    lengthZ,
    speed,
    swingAx,
    seam,
    spin,
    restitution,
    release,
    velocity: { x: vx, y: vy, z: vz },
    label: kindLabel(kind),
    bounceX: line,
    bounceZ: lengthZ,
  });
}

function arrivalHeight(lengthZ: number): number {
  const length = lengthClass(lengthZ);
  if (length === "yorker") return 0.32;
  if (length === "full") return 0.5;
  if (length === "good") return 0.74;
  if (length === "short") return 1.18;
  return 1.68;
}

function simulateTo(delivery: Delivery, stopZ: number): { ball: Ball; bounceX: number; bounceZ: number; bounced: boolean } {
  const ball: Ball = {
    x: delivery.release.x,
    y: delivery.release.y,
    z: delivery.release.z,
    vx: delivery.velocity.x,
    vy: delivery.velocity.y,
    vz: delivery.velocity.z,
    swingAx: delivery.swingAx,
    bounced: false,
    bounceCount: 0,
    rolling: false,
  };
  let bounceX = delivery.line;
  let bounceZ = delivery.lengthZ;
  let bounced = false;
  for (let i = 0; i < 800 && ball.z > stopZ; i++) {
    const note = stepFlight(ball, 1 / 240, delivery.restitution, delivery.seam, delivery.spin);
    if (note.bounced) {
      bounced = true;
      bounceX = note.bounceX;
      bounceZ = note.bounceZ;
    }
  }
  return { ball, bounceX, bounceZ, bounced };
}

export function calibrateDelivery(delivery: Delivery): Delivery {
  const next = { ...delivery, release: { ...delivery.release }, velocity: { ...delivery.velocity } };
  const targetY = arrivalHeight(next.lengthZ);

  for (let i = 0; i < 16; i++) {
    const flightT = Math.max(0.08, (next.release.z - next.lengthZ) / Math.max(12, next.speed));
    next.velocity.z = -next.speed;
    next.velocity.y = (BALL_R - next.release.y + 0.5 * GRAVITY * flightT * flightT) / flightT;
    const bounceSim = simulateTo(next, next.lengthZ - 0.02);
    const bounceErr = bounceSim.bounceZ - next.lengthZ;
    next.velocity.y += bounceErr * 2.4;
    const atBat = simulateTo(next, 1.15);
    next.velocity.x += (next.line - atBat.ball.x) * 1.6;
    if (atBat.bounced) {
      const heightErr = targetY - atBat.ball.y;
      next.restitution = clamp(next.restitution + heightErr * 0.12, 0.28, 0.78);
    } else {
      next.velocity.y += (targetY - atBat.ball.y) * 0.8;
    }
  }

  const finalSim = simulateTo(next, 1.15);
  next.bounceX = finalSim.bounced ? finalSim.bounceX : finalSim.ball.x;
  next.bounceZ = finalSim.bounced ? finalSim.bounceZ : Math.max(0.4, finalSim.ball.z);
  return next;
}

export function aimVelocity(delivery: Delivery): Delivery {
  const speed = Math.max(16, Math.hypot(delivery.velocity.x, delivery.velocity.z) || delivery.speed);
  const vz = -speed;
  const flightT = (delivery.release.z - delivery.lengthZ) / speed;
  const vy = (BALL_R - delivery.release.y + 0.5 * GRAVITY * flightT * flightT) / flightT;
  const vx = (delivery.line - delivery.release.x) / flightT - 0.5 * delivery.swingAx * flightT;
  return {
    ...delivery,
    speed,
    velocity: { x: vx, y: vy, z: vz },
  };
}

export function deliveryFromSpec(spec: Partial<Delivery> & { kind: DeliveryKind }): Delivery {
  const base = buildDelivery(spec.kind, () => 0.5);
  const merged: Delivery = {
    ...base,
    ...spec,
    release: spec.release ?? base.release,
    velocity: spec.velocity ?? base.velocity,
    label: spec.label ?? base.label,
  };
  if (!spec.velocity) {
    const aimed = aimVelocity(merged);
    return calibrateDelivery(aimed);
  }
  return calibrateDelivery(merged);
}

export function closestOnSegment(p: Vec3, a: Vec3, b: Vec3): { point: Vec3; t: number; dist: number } {
  const ab = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const ap = { x: p.x - a.x, y: p.y - a.y, z: p.z - a.z };
  const ab2 = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z || 1;
  const t = clamp((ap.x * ab.x + ap.y * ab.y + ap.z * ab.z) / ab2, 0, 1);
  const point = { x: a.x + ab.x * t, y: a.y + ab.y * t, z: a.z + ab.z * t };
  const dist = Math.hypot(p.x - point.x, p.y - point.y, p.z - point.z);
  return { point, t, dist };
}

export function sweetSpot(handle: Vec3, toe: Vec3): Vec3 {
  return {
    x: handle.x + (toe.x - handle.x) * 0.62,
    y: handle.y + (toe.y - handle.y) * 0.62,
    z: handle.z + (toe.z - handle.z) * 0.62,
  };
}

export function bladeEnds(handle: Vec3, toe: Vec3): { heel: Vec3; toe: Vec3 } {
  const dir = {
    x: toe.x - handle.x,
    y: toe.y - handle.y,
    z: toe.z - handle.z,
  };
  const l = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const ux = dir.x / l;
  const uy = dir.y / l;
  const uz = dir.z / l;
  return {
    heel: { x: handle.x + ux * 0.32, y: handle.y + uy * 0.32, z: handle.z + uz * 0.32 },
    toe,
  };
}
