import { CONTACT_PHASE, CREASE_Z } from "./constants";
import { SHOTS } from "./shots";
import type { Pose, ShotId, Vec3 } from "./types";
import { clamp, lerp, norm, smooth } from "./vec";

export function stancePose(): Pose {
  return {
    rootX: 0,
    rootZ: CREASE_Z,
    hipY: 0.9,
    lean: 0.08,
    yaw: 0.15,
    headDrop: 0,
    frontFootX: 0.02,
    frontFootZ: CREASE_Z + 0.22,
    backFootX: 0.06,
    backFootZ: CREASE_Z - 0.2,
    handleX: 0.3,
    handleY: 0.92,
    handleZ: CREASE_Z + 0.22,
    toeX: 0.34,
    toeY: 0.08,
    toeZ: CREASE_Z + 0.34,
    faceX: 0.15,
    faceY: 0.05,
    faceZ: 0.98,
  };
}

export function backliftPose(): Pose {
  const s = stancePose();
  return {
    ...s,
    lean: 0.04,
    handleX: 0.1,
    handleY: 1.42,
    handleZ: CREASE_Z - 0.12,
    toeX: -0.08,
    toeY: 1.86,
    toeZ: CREASE_Z - 0.48,
    faceX: 0.2,
    faceY: 0.1,
    faceZ: 0.9,
  };
}

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const u = smooth(t);
  return {
    rootX: lerp(a.rootX, b.rootX, u),
    rootZ: lerp(a.rootZ, b.rootZ, u),
    hipY: lerp(a.hipY, b.hipY, u),
    lean: lerp(a.lean, b.lean, u),
    yaw: lerp(a.yaw, b.yaw, u),
    headDrop: lerp(a.headDrop, b.headDrop, u),
    frontFootX: lerp(a.frontFootX, b.frontFootX, u),
    frontFootZ: lerp(a.frontFootZ, b.frontFootZ, u),
    backFootX: lerp(a.backFootX, b.backFootX, u),
    backFootZ: lerp(a.backFootZ, b.backFootZ, u),
    handleX: lerp(a.handleX, b.handleX, u),
    handleY: lerp(a.handleY, b.handleY, u),
    handleZ: lerp(a.handleZ, b.handleZ, u),
    toeX: lerp(a.toeX, b.toeX, u),
    toeY: lerp(a.toeY, b.toeY, u),
    toeZ: lerp(a.toeZ, b.toeZ, u),
    faceX: lerp(a.faceX, b.faceX, u),
    faceY: lerp(a.faceY, b.faceY, u),
    faceZ: lerp(a.faceZ, b.faceZ, u),
  };
}

function batFromSweet(sweet: Vec3, dir: Vec3, face: Vec3): Pick<Pose, "handleX" | "handleY" | "handleZ" | "toeX" | "toeY" | "toeZ" | "faceX" | "faceY" | "faceZ"> {
  const d = norm(dir);
  const f = norm(face);
  const handle = {
    x: sweet.x - d.x * 0.58,
    y: sweet.y - d.y * 0.58,
    z: sweet.z - d.z * 0.58,
  };
  const toe = {
    x: handle.x + d.x * 0.96,
    y: handle.y + d.y * 0.96,
    z: handle.z + d.z * 0.96,
  };
  return {
    handleX: handle.x,
    handleY: handle.y,
    handleZ: handle.z,
    toeX: toe.x,
    toeY: toe.y,
    toeZ: toe.z,
    faceX: f.x,
    faceY: f.y,
    faceZ: f.z,
  };
}

type Key = { phase: number; pose: Pose };

function keysFor(shot: ShotId, aim: Vec3): Key[] {
  const def = SHOTS[shot];
  const back = backliftPose();
  const face = def.face;
  const contactDir = contactDirFor(shot);
  const contactBat = batFromSweet(aim, contactDir, face);
  const followSweet = followSweetFor(shot, aim);
  const followBat = batFromSweet(followSweet, followDirFor(shot), {
    x: face.x,
    y: face.y + (def.loft ? 0.25 : 0.08),
    z: face.z,
  });
  const finishSweet = finishSweetFor(shot, aim);
  const finishBat = batFromSweet(finishSweet, finishDirFor(shot), face);

  const stride = strideFor(shot, aim);
  const down: Pose = {
    ...back,
    ...stride.mid,
    handleX: lerp(back.handleX, contactBat.handleX, 0.45),
    handleY: lerp(back.handleY, contactBat.handleY, 0.45),
    handleZ: lerp(back.handleZ, contactBat.handleZ, 0.45),
    toeX: lerp(back.toeX, contactBat.toeX, 0.55),
    toeY: lerp(back.toeY, contactBat.toeY, 0.62),
    toeZ: lerp(back.toeZ, contactBat.toeZ, 0.55),
    faceX: face.x,
    faceY: face.y,
    faceZ: face.z,
  };

  const contact: Pose = {
    ...back,
    ...stride.plant,
    ...contactBat,
    headDrop: 0.04,
  };
  const follow: Pose = {
    ...contact,
    ...stride.follow,
    ...followBat,
    headDrop: def.loft ? -0.08 : 0.02,
  };
  const finish: Pose = {
    ...follow,
    ...finishBat,
    lean: def.loft ? -0.06 : 0.02,
    headDrop: def.defend ? 0.06 : -0.04,
  };

  return [
    { phase: 0, pose: back },
    { phase: 0.18, pose: down },
    { phase: CONTACT_PHASE - 0.015, pose: contact },
    { phase: CONTACT_PHASE + 0.04, pose: contact },
    { phase: 0.64, pose: follow },
    { phase: 1, pose: finish },
  ];
}

function contactDirFor(shot: ShotId): Vec3 {
  switch (shot) {
    case "coverDrive":
    case "loftCover":
      return { x: 0.34, y: -0.72, z: 0.58 };
    case "straightDrive":
    case "loftStraight":
      return { x: 0.04, y: -0.7, z: 0.7 };
    case "pull":
    case "loftPull":
      return { x: -0.92, y: -0.08, z: 0.28 };
    case "squareCut":
    case "loftCut":
      return { x: 0.94, y: -0.12, z: -0.18 };
    case "flick":
    case "slog":
      return { x: -0.42, y: -0.62, z: 0.62 };
    case "sweep":
    case "slogSweep":
      return { x: -0.78, y: -0.28, z: 0.52 };
    case "defend":
      return { x: 0.06, y: -0.96, z: 0.22 };
  }
}

function followDirFor(shot: ShotId): Vec3 {
  switch (shot) {
    case "coverDrive":
      return { x: 0.72, y: 0.15, z: 0.62 };
    case "straightDrive":
      return { x: 0.08, y: 0.22, z: 0.96 };
    case "pull":
      return { x: -0.7, y: 0.35, z: -0.35 };
    case "squareCut":
      return { x: 0.55, y: 0.28, z: -0.72 };
    case "flick":
      return { x: -0.75, y: 0.2, z: 0.45 };
    case "sweep":
      return { x: -0.85, y: 0.15, z: 0.2 };
    case "loftCover":
      return { x: 0.55, y: 0.7, z: 0.4 };
    case "loftStraight":
      return { x: 0.05, y: 0.78, z: 0.62 };
    case "loftPull":
      return { x: -0.45, y: 0.78, z: -0.2 };
    case "loftCut":
      return { x: 0.4, y: 0.75, z: -0.45 };
    case "slogSweep":
    case "slog":
      return { x: -0.35, y: 0.82, z: 0.35 };
    case "defend":
      return { x: 0.05, y: -0.9, z: 0.28 };
  }
}

function finishDirFor(shot: ShotId): Vec3 {
  const f = followDirFor(shot);
  if (SHOTS[shot].loft) return { x: f.x * 0.6, y: 0.92, z: f.z * 0.4 };
  if (shot === "defend") return { x: 0.04, y: -0.85, z: 0.3 };
  return { x: f.x, y: Math.max(0.35, f.y + 0.15), z: f.z };
}

function followSweetFor(shot: ShotId, aim: Vec3): Vec3 {
  const loft = SHOTS[shot].loft;
  switch (shot) {
    case "coverDrive":
    case "loftCover":
      return { x: aim.x + 0.42, y: aim.y + (loft ? 0.7 : 0.38), z: aim.z + 0.35 };
    case "straightDrive":
    case "loftStraight":
      return { x: aim.x + 0.04, y: aim.y + (loft ? 0.75 : 0.4), z: aim.z + 0.42 };
    case "pull":
    case "loftPull":
      return { x: aim.x - 0.55, y: aim.y + (loft ? 0.55 : 0.22), z: aim.z - 0.15 };
    case "squareCut":
    case "loftCut":
      return { x: aim.x + 0.5, y: aim.y + (loft ? 0.5 : 0.18), z: aim.z - 0.28 };
    case "flick":
    case "slog":
      return { x: aim.x - 0.48, y: aim.y + (loft ? 0.7 : 0.32), z: aim.z + 0.2 };
    case "sweep":
    case "slogSweep":
      return { x: aim.x - 0.55, y: aim.y + (loft ? 0.62 : 0.16), z: aim.z + 0.12 };
    case "defend":
      return { x: aim.x + 0.02, y: aim.y - 0.04, z: aim.z + 0.04 };
  }
}

function finishSweetFor(shot: ShotId, aim: Vec3): Vec3 {
  const f = followSweetFor(shot, aim);
  if (SHOTS[shot].defend) return f;
  return { x: f.x + (f.x - aim.x) * 0.25, y: f.y + (SHOTS[shot].loft ? 0.28 : 0.16), z: f.z + 0.08 };
}

function strideFor(shot: ShotId, aim: Vec3): { mid: Partial<Pose>; plant: Partial<Pose>; follow: Partial<Pose> } {
  const baseZ = CREASE_Z;
  if (shot === "defend" || shot === "straightDrive" || shot === "coverDrive" || shot === "loftCover" || shot === "loftStraight" || shot === "flick") {
    const frontZ = clamp(aim.z - 0.15, baseZ + 0.28, baseZ + 0.85);
    const frontX = clamp(aim.x * 0.45, -0.15, 0.38);
    return {
      mid: {
        rootX: frontX * 0.4,
        rootZ: baseZ + 0.12,
        hipY: 0.86,
        lean: 0.16,
        frontFootX: frontX,
        frontFootZ: lerp(baseZ + 0.22, frontZ, 0.6),
        backFootX: 0.05,
        backFootZ: baseZ - 0.16,
      },
      plant: {
        rootX: frontX * 0.55,
        rootZ: baseZ + 0.22,
        hipY: 0.84,
        lean: 0.22,
        yaw: shot === "coverDrive" || shot === "loftCover" ? 0.35 : 0.08,
        frontFootX: frontX,
        frontFootZ: frontZ,
        backFootX: 0.04,
        backFootZ: baseZ - 0.12,
      },
      follow: {
        rootX: frontX * 0.5,
        rootZ: baseZ + 0.24,
        hipY: 0.88,
        lean: 0.1,
        frontFootX: frontX,
        frontFootZ: frontZ,
        backFootX: 0.02,
        backFootZ: baseZ - 0.08,
      },
    };
  }
  if (shot === "pull" || shot === "loftPull" || shot === "squareCut" || shot === "loftCut") {
    const side = shot === "pull" || shot === "loftPull" ? -1 : 1;
    return {
      mid: {
        rootX: side * 0.06,
        rootZ: baseZ - 0.04,
        hipY: 0.88,
        lean: -0.04,
        yaw: side * 0.4,
        frontFootX: side * 0.08,
        frontFootZ: baseZ + 0.08,
        backFootX: side * 0.16,
        backFootZ: baseZ - 0.22,
      },
      plant: {
        rootX: side * 0.1,
        rootZ: baseZ - 0.08,
        hipY: 0.9,
        lean: -0.08,
        yaw: side * 0.85,
        frontFootX: side * 0.12,
        frontFootZ: baseZ + 0.02,
        backFootX: side * 0.22,
        backFootZ: baseZ - 0.28,
      },
      follow: {
        rootX: side * 0.12,
        rootZ: baseZ - 0.06,
        hipY: 0.92,
        lean: -0.02,
        yaw: side * 1.05,
        frontFootX: side * 0.1,
        frontFootZ: baseZ,
        backFootX: side * 0.18,
        backFootZ: baseZ - 0.24,
      },
    };
  }
  // sweep family
  return {
    mid: {
      rootX: -0.06,
      rootZ: baseZ + 0.1,
      hipY: 0.7,
      lean: 0.28,
      yaw: -0.4,
      frontFootX: -0.08,
      frontFootZ: baseZ + 0.42,
      backFootX: 0.1,
      backFootZ: baseZ - 0.05,
    },
    plant: {
      rootX: -0.1,
      rootZ: baseZ + 0.16,
      hipY: 0.58,
      lean: 0.38,
      yaw: -0.7,
      frontFootX: -0.16,
      frontFootZ: baseZ + 0.55,
      backFootX: 0.12,
      backFootZ: baseZ - 0.02,
    },
    follow: {
      rootX: -0.12,
      rootZ: baseZ + 0.14,
      hipY: 0.64,
      lean: 0.22,
      yaw: -0.95,
      frontFootX: -0.18,
      frontFootZ: baseZ + 0.5,
      backFootX: 0.1,
      backFootZ: baseZ - 0.02,
    },
  };
}

export function sampleShotPose(shot: ShotId, phase: number, aim: Vec3): Pose {
  const keys = keysFor(shot, aim);
  const p = clamp(phase, 0, 1);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]!;
    const b = keys[i + 1]!;
    if (p >= a.phase && p <= b.phase) {
      const t = (p - a.phase) / (b.phase - a.phase || 1);
      return lerpPose(a.pose, b.pose, t);
    }
  }
  return keys[keys.length - 1]!.pose;
}

export function poseSweet(pose: Pose): Vec3 {
  return {
    x: pose.handleX + (pose.toeX - pose.handleX) * 0.62,
    y: pose.handleY + (pose.toeY - pose.handleY) * 0.62,
    z: pose.handleZ + (pose.toeZ - pose.handleZ) * 0.62,
  };
}

export function dismissedPose(base: Pose, walk: number): Pose {
  return {
    ...base,
    headDrop: 0.55,
    lean: 0.18,
    rootZ: base.rootZ - walk * 1.4,
    frontFootZ: base.frontFootZ - walk * 1.4,
    backFootZ: base.backFootZ - walk * 1.4,
    handleY: 0.7,
    toeY: 0.15,
    handleZ: base.handleZ - walk * 1.4,
    toeZ: base.toeZ - walk * 1.4,
  };
}
