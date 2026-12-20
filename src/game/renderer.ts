import { BOUND_X, BOUND_Z, PITCH_CENTER_Z, PITCH_LEN, STUMP_H } from "./constants";
import { modeTitle } from "./constants";
import { oversText, runRate, needText } from "./match";
import type { Fielder, Pose, PublicState, Vec3 } from "./types";
import { clamp, cross, dot, len, norm, sub } from "./vec";

type Proj = { x: number; y: number; s: number; d: number };

type Cam = { pos: Vec3; look: Vec3; fov: number };

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  kind: "confetti" | "spark" | "firework";
};

export type Renderer = {
  draw: (state: PublicState, w: number, h: number, dt: number) => void;
};

export function createRenderer(ctx: CanvasRenderingContext2D): Renderer {
  const particles: Particle[] = [];
  let camPos: Vec3 = { x: 3.1, y: 2.35, z: -5.4 };
  let camLook: Vec3 = { x: 0.05, y: 1.05, z: 10 };
  let lastImpact = -1;
  let lastSix = 0;
  let crowdWave = 0;

  function desiredCam(w: number, h: number, state: PublicState): Cam {
    const portrait = h > w * 1.05;
    if (state.sixShow > 0.15) {
      return {
        pos: { x: 3.4, y: 3.5, z: -6.4 },
        look: {
          x: state.ball.x * 0.22,
          y: Math.min(5.2, Math.max(1.4, state.ball.y * 0.32)),
          z: Math.min(28, Math.max(10, state.ball.z * 0.72)),
        },
        fov: portrait ? 0.92 : 0.8,
      };
    }
    if (portrait) {
      return { pos: { x: 0.35, y: 2.85, z: -6.6 }, look: { x: 0, y: 0.9, z: 8.4 }, fov: 1.02 };
    }
    return { pos: { x: 1.05, y: 2.55, z: -6.3 }, look: { x: 0.0, y: 0.95, z: 8.8 }, fov: 0.9 };
  }

  function project(p: Vec3, cam: Cam, w: number, h: number): Proj | null {
    const forward = norm(sub(cam.look, cam.pos));
    let right = cross(forward, { x: 0, y: 1, z: 0 });
    if (len(right) < 0.001) right = { x: 1, y: 0, z: 0 };
    right = norm(right);
    const up = norm(cross(right, forward));
    const rel = sub(p, cam.pos);
    const cz = dot(rel, forward);
    if (cz < 0.08) return null;
    const cx = dot(rel, right);
    const cy = dot(rel, up);
    const f = (h * 0.5) / Math.tan(cam.fov * 0.5);
    return { x: w * 0.5 + (cx / cz) * f, y: h * 0.52 - (cy / cz) * f, s: f / cz, d: cz };
  }

  function spawnConfetti(w: number, h: number, gold: boolean, n: number): void {
    for (let i = 0; i < n; i++) {
      particles.push({
        x: w * (0.2 + Math.random() * 0.6),
        y: h * 0.18,
        vx: (Math.random() - 0.5) * 180,
        vy: 40 + Math.random() * 120,
        life: 1.4 + Math.random(),
        max: 2.2,
        color: gold
          ? ["#ffe08a", "#f5c542", "#fff6d8", "#ff9f1c"][i % 4]!
          : ["#2ee6d6", "#f5c542", "#ff5d8f", "#ffffff"][i % 4]!,
        size: 3 + Math.random() * 4,
        kind: "confetti",
      });
    }
  }

  function spawnFireworks(w: number, h: number): void {
    for (let b = 0; b < 5; b++) {
      const cx = w * (0.15 + Math.random() * 0.7);
      const cy = h * (0.12 + Math.random() * 0.22);
      const color = ["#ffe08a", "#ff6b6b", "#7af0ff", "#ffffff"][b % 4]!;
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        const sp = 40 + Math.random() * 90;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 0.7 + Math.random() * 0.5,
          max: 1.2,
          color,
          size: 2 + Math.random() * 2,
          kind: "firework",
        });
      }
    }
  }

  function drawSky(w: number, h: number, t: number, horizonY: number): void {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#070b18");
    g.addColorStop(0.38, "#14203a");
    g.addColorStop(0.62, "#1c3148");
    g.addColorStop(1, "#0d1a14");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // floodlights
    for (const lx of [0.12, 0.88]) {
      const grd = ctx.createRadialGradient(w * lx, h * 0.08, 4, w * lx, h * 0.2, h * 0.42);
      grd.addColorStop(0, "rgba(255, 236, 190, 0.55)");
      grd.addColorStop(1, "rgba(255, 236, 190, 0)");
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#f4efe2";
      ctx.beginPath();
      ctx.arc(w * lx, h * 0.07, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // stands sit on the projected horizon so portrait play does not leave a dead sky band
    const standTop = horizonY - h * 0.16;
    const standBot = horizonY + h * 0.02;
    ctx.fillStyle = "#10182b";
    ctx.beginPath();
    ctx.moveTo(0, standTop + h * 0.06);
    ctx.quadraticCurveTo(w * 0.5, standTop - h * 0.08, w, standTop + h * 0.06);
    ctx.lineTo(w, standBot);
    ctx.quadraticCurveTo(w * 0.5, standBot - h * 0.1, 0, standBot);
    ctx.closePath();
    ctx.fill();

    const wave = crowdWave;
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i < 46; i++) {
        const u = i / 45;
        const x = u * w;
        const y = standTop + row * (h * 0.022) - Math.sin(u * Math.PI) * h * 0.055;
        const bob = Math.sin(t * 3 + i * 0.4 + row) * (1.2 + wave * 3);
        const colors = ["#e8b15a", "#d7263d", "#2ee6d6", "#f4f1ea", "#7aa2ff", "#f0a0c0"];
        ctx.fillStyle = colors[(i + row * 3) % colors.length]!;
        ctx.globalAlpha = 0.75;
        ctx.fillRect(x, y + bob, 3.2, 4.2);
      }
    }
    ctx.globalAlpha = 1;
  }

  function poly(points: Array<Proj | null>, fill: string, stroke?: string): void {
    const pts = points.filter((p): p is Proj => !!p);
    if (pts.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]!.x, pts[i]!.y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function line3(a: Vec3, b: Vec3, cam: Cam, w: number, h: number, color: string, width: number): void {
    const pa = project(a, cam, w, h);
    const pb = project(b, cam, w, h);
    if (!pa || !pb) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }

  function drawGround(cam: Cam, w: number, h: number, state: PublicState): void {
    const ring: Proj[] = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const p = project(
        { x: Math.cos(a) * BOUND_X, y: 0, z: PITCH_CENTER_Z + Math.sin(a) * BOUND_Z },
        cam,
        w,
        h,
      );
      if (p) ring.push(p);
    }
    if (ring.length > 3) {
      ctx.beginPath();
      ctx.moveTo(ring[0]!.x, ring[0]!.y);
      for (const p of ring) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      const grass = ctx.createRadialGradient(w * 0.5, h * 0.62, 20, w * 0.5, h * 0.7, h * 0.55);
      grass.addColorStop(0, "#2f9a4e");
      grass.addColorStop(1, "#146338");
      ctx.fillStyle = grass;
      ctx.fill();
    }

    // mowing bands
    for (let i = 0; i < 10; i++) {
      const z0 = -8 + i * 8;
      const z1 = z0 + 4;
      poly(
        [
          project({ x: -BOUND_X, y: 0.01, z: z0 }, cam, w, h),
          project({ x: BOUND_X, y: 0.01, z: z0 }, cam, w, h),
          project({ x: BOUND_X, y: 0.01, z: z1 }, cam, w, h),
          project({ x: -BOUND_X, y: 0.01, z: z1 }, cam, w, h),
        ],
        i % 2 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.05)",
      );
    }

    // rope
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const p = project(
        { x: Math.cos(a) * BOUND_X, y: 0.04, z: PITCH_CENTER_Z + Math.sin(a) * BOUND_Z },
        cam,
        w,
        h,
      );
      if (!p) continue;
      if (!started) {
        ctx.moveTo(p.x, p.y);
        started = true;
      } else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = state.fourPulse > 0 ? `rgba(255, 220, 120, ${0.55 + state.fourPulse})` : "rgba(244, 240, 230, 0.9)";
    ctx.lineWidth = state.fourPulse > 0 ? 5 : 2.5;
    ctx.stroke();

    // pitch
    poly(
      [
        project({ x: -1.52, y: 0.015, z: -0.3 }, cam, w, h),
        project({ x: 1.52, y: 0.015, z: -0.3 }, cam, w, h),
        project({ x: 1.52, y: 0.015, z: PITCH_LEN + 0.3 }, cam, w, h),
        project({ x: -1.52, y: 0.015, z: PITCH_LEN + 0.3 }, cam, w, h),
      ],
      "#c9a36a",
      "rgba(90, 60, 30, 0.35)",
    );
    poly(
      [
        project({ x: -0.28, y: 0.02, z: 1.2 }, cam, w, h),
        project({ x: 0.28, y: 0.02, z: 1.2 }, cam, w, h),
        project({ x: 0.28, y: 0.02, z: 18.8 }, cam, w, h),
        project({ x: -0.28, y: 0.02, z: 18.8 }, cam, w, h),
      ],
      "rgba(120, 78, 40, 0.18)",
    );

    const crease = (z: number) => {
      line3({ x: -1.32, y: 0.03, z }, { x: 1.32, y: 0.03, z }, cam, w, h, "rgba(255,255,255,0.92)", 2);
    };
    crease(1.22);
    crease(0);
    crease(PITCH_LEN - 1.22);
    crease(PITCH_LEN);
    line3({ x: -1.32, y: 0.03, z: 0 }, { x: -1.32, y: 0.03, z: 1.22 }, cam, w, h, "rgba(255,255,255,0.8)", 1.5);
    line3({ x: 1.32, y: 0.03, z: 0 }, { x: 1.32, y: 0.03, z: 1.22 }, cam, w, h, "rgba(255,255,255,0.8)", 1.5);
  }

  function drawMarker(state: PublicState, cam: Cam, w: number, h: number): void {
    const m = state.bounceMarker;
    if (!m || (state.phase !== "flight" && state.phase !== "runup")) return;
    const colors: Record<string, string> = {
      yorker: "#ff4d6d",
      full: "#ffb703",
      good: "#7dffb3",
      short: "#4cc9f0",
      bouncer: "#c77dff",
    };
    const c = project({ x: m.x, y: 0.03, z: m.z }, cam, w, h);
    if (!c) return;
    const pulse = 1 + Math.sin(state.time * 8) * 0.08;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(1, 0.42);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(12, 0.38 * c.s) * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = colors[m.length] ?? "#fff";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = colors[m.length] ?? "#fff";
    ctx.globalAlpha = 0.22;
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.font = `700 ${Math.max(11, Math.min(16, c.s * 0.012))}px "DM Sans", sans-serif`;
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    const spin = m.kind === "offspin" || m.kind === "legspin" ? (m.kind === "offspin" ? " ↻" : " ↺") : "";
    const cue = m.kind === "offspin" || m.kind === "legspin" ? "SPIN" : m.kind === "swing" ? "SWING" : m.kind === "seam" ? "SEAM" : "PACE";
    const label = `${cue} · ${m.length.toUpperCase()}${spin}`;
    ctx.font = `700 ${Math.max(11, Math.min(15, c.s * 0.011))}px "DM Sans", sans-serif`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = "rgba(6, 10, 20, 0.62)";
    roundRect(c.x - tw / 2 - 6, c.y - 34, tw + 12, 18, 6);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(label, c.x, c.y - 21);
  }

  function shadow(x: number, z: number, cam: Cam, w: number, h: number, rx: number, alpha = 0.28): void {
    const p = project({ x, y: 0.02, z }, cam, w, h);
    if (!p) return;
    ctx.fillStyle = `rgba(0,0,0,${alpha})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, Math.max(6, rx * 0.01 * p.s), Math.max(2.5, rx * 0.004 * p.s), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function limb(a: Proj | null, b: Proj | null, width: number, color: string): void {
    if (!a || !b) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2.2, width * 0.012 * ((a.s + b.s) * 0.5));
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  function joint(p: Proj | null, r: number, color: string): void {
    if (!p) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2.4, r * 0.012 * p.s), 0, Math.PI * 2);
    ctx.fill();
  }

  function elbowToward(shoulder: Vec3, hand: Vec3, upper: number, lower: number, sideSign: number): Vec3 {
    const to = sub(hand, shoulder);
    const d = clamp(len(to), 0.05, upper + lower - 0.02);
    const dir = norm(to);
    const a = (upper * upper - lower * lower + d * d) / (2 * d);
    const hh = Math.sqrt(Math.max(0.0001, upper * upper - a * a));
    const mid = { x: shoulder.x + dir.x * a, y: shoulder.y + dir.y * a, z: shoulder.z + dir.z * a };
    return { x: mid.x + sideSign * hh, y: mid.y + hh * 0.15, z: mid.z };
  }

  function drawBatter(pose: Pose, cam: Cam, w: number, h: number, appealDrop: boolean): void {
    shadow((pose.frontFootX + pose.backFootX) * 0.5, (pose.frontFootZ + pose.backFootZ) * 0.5, cam, w, h, 46, 0.32);
    const hip: Vec3 = { x: pose.rootX, y: pose.hipY, z: pose.rootZ };
    const chest: Vec3 = {
      x: pose.rootX + Math.sin(pose.yaw) * 0.05,
      y: pose.hipY + 0.5 - pose.headDrop * 0.08,
      z: pose.rootZ + pose.lean * 0.18,
    };
    const head: Vec3 = {
      x: chest.x + 0.03,
      y: chest.y + 0.23 - pose.headDrop * 0.16,
      z: chest.z + 0.08,
    };
    const leadS: Vec3 = { x: chest.x + 0.03, y: chest.y + 0.02, z: chest.z + 0.17 };
    const rearS: Vec3 = { x: chest.x - 0.05, y: chest.y + 0.0, z: chest.z - 0.15 };
    const handle: Vec3 = { x: pose.handleX, y: pose.handleY, z: pose.handleZ };
    const toe: Vec3 = { x: pose.toeX, y: pose.toeY, z: pose.toeZ };
    const dir = norm(sub(toe, handle));
    const topHand = handle;
    const botHand = { x: handle.x + dir.x * 0.12, y: handle.y + dir.y * 0.12, z: handle.z + dir.z * 0.12 };
    const leadE = elbowToward(leadS, topHand, 0.32, 0.3, 1);
    const rearE = elbowToward(rearS, botHand, 0.32, 0.3, 1);

    const frontHip: Vec3 = { x: hip.x - 0.02, y: hip.y, z: hip.z + 0.08 };
    const backHip: Vec3 = { x: hip.x + 0.04, y: hip.y, z: hip.z - 0.08 };
    const frontFoot: Vec3 = { x: pose.frontFootX, y: 0.04, z: pose.frontFootZ };
    const backFoot: Vec3 = { x: pose.backFootX, y: 0.04, z: pose.backFootZ };
    const frontK = elbowToward(frontHip, frontFoot, 0.44, 0.44, 1);
    const backK = elbowToward(backHip, backFoot, 0.44, 0.44, 1);

    const P = (v: Vec3) => project(v, cam, w, h);
    const skin = "#c68642";
    const pad = "#f3efe4";
    const jersey = "#0f8f86";
    const pants = "#f7f4ec";

    // back leg then front
    limb(P(backHip), P(backK), 11, pants);
    limb(P(backK), P(backFoot), 13, pad);
    limb(P(frontHip), P(frontK), 11, pants);
    limb(P(frontK), P(frontFoot), 13.5, pad);
    joint(P(frontFoot), 5, "#f7f4ec");
    joint(P(backFoot), 5, "#f7f4ec");

    // filled torso so the batter reads as a player, not a wire figure
    const torso = [
      P({ x: chest.x - 0.16, y: chest.y + 0.08, z: chest.z }),
      P({ x: chest.x + 0.16, y: chest.y + 0.08, z: chest.z }),
      P({ x: hip.x + 0.13, y: hip.y - 0.02, z: hip.z }),
      P({ x: hip.x - 0.13, y: hip.y - 0.02, z: hip.z }),
    ];
    poly(torso, jersey, "#0b6e68");
    limb(P(hip), P(chest), 16, jersey);
    limb(P(leadS), P(rearS), 12, jersey);
    // gold sash
    limb(P({ x: chest.x, y: chest.y - 0.05, z: chest.z }), P({ x: hip.x, y: hip.y + 0.08, z: hip.z }), 3.2, "#f0c14a");
    // pads with a knee roll
    const frontPad = P({ x: pose.frontFootX, y: 0.38, z: pose.frontFootZ });
    const backPad = P({ x: pose.backFootX, y: 0.36, z: pose.backFootZ });
    if (frontPad) {
      ctx.fillStyle = "#f7f4ec";
      ctx.beginPath();
      ctx.ellipse(frontPad.x, frontPad.y, Math.max(5, 0.07 * frontPad.s), Math.max(10, 0.16 * frontPad.s), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (backPad) {
      ctx.fillStyle = "#efeae0";
      ctx.beginPath();
      ctx.ellipse(backPad.x, backPad.y, Math.max(5, 0.065 * backPad.s), Math.max(10, 0.15 * backPad.s), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // rear arm
    limb(P(rearS), P(rearE), 7, jersey);
    limb(P(rearE), P(botHand), 6, skin);
    joint(P(botHand), 4.5, "#f4f1ea");

    // head + helmet
    const hp = P(head);
    if (hp) {
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, Math.max(7, 0.125 * hp.s), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e0b03a";
      ctx.beginPath();
      ctx.arc(hp.x, hp.y - 1, Math.max(9, 0.165 * hp.s), Math.PI * 1.02, Math.PI * 2.08);
      ctx.fill();
      ctx.fillStyle = "#c4922a";
      ctx.fillRect(hp.x - Math.max(8, 0.14 * hp.s), hp.y - 2, Math.max(16, 0.28 * hp.s), Math.max(3, 0.035 * hp.s));
      ctx.strokeStyle = "#2a2418";
      ctx.lineWidth = 1.5;
      for (let g = 0; g < 3; g++) {
        ctx.beginPath();
        ctx.moveTo(hp.x - 4 + g * 4, hp.y + 1);
        ctx.lineTo(hp.x - 3 + g * 4, hp.y + Math.max(6, 0.08 * hp.s));
        ctx.stroke();
      }
      if (appealDrop || pose.headDrop > 0.3) {
        ctx.fillStyle = "rgba(20,16,12,0.35)";
        ctx.beginPath();
        ctx.arc(hp.x, hp.y + 3, Math.max(6, 0.12 * hp.s), 0, Math.PI);
        ctx.fill();
      }
    }

    // lead arm
    limb(P(leadS), P(leadE), 7.2, jersey);
    limb(P(leadE), P(topHand), 6.2, skin);
    joint(P(topHand), 4.6, "#f7f4ec");

    drawBat(handle, toe, pose, cam, w, h);
  }

  function drawBat(handle: Vec3, toe: Vec3, pose: Pose, cam: Cam, w: number, h: number): void {
    const dir = norm(sub(toe, handle));
    const heel = { x: handle.x + dir.x * 0.3, y: handle.y + dir.y * 0.3, z: handle.z + dir.z * 0.3 };
    const ph = project(handle, cam, w, h);
    const pheel = project(heel, cam, w, h);
    const pt = project(toe, cam, w, h);
    if (!ph || !pheel || !pt) return;
    // handle
    ctx.strokeStyle = "#d9c7a2";
    ctx.lineWidth = Math.max(2.5, 0.034 * ph.s);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ph.x, ph.y);
    ctx.lineTo(pheel.x, pheel.y);
    ctx.stroke();

    const face = norm({ x: pose.faceX, y: pose.faceY, z: pose.faceZ });
    let side = cross(dir, face);
    if (len(side) < 0.001) side = { x: 1, y: 0, z: 0 };
    side = norm(side);
    const hw = 0.072;
    const corners = [
      { x: heel.x + side.x * hw, y: heel.y + side.y * hw, z: heel.z + side.z * hw },
      { x: heel.x - side.x * hw, y: heel.y - side.y * hw, z: heel.z - side.z * hw },
      { x: toe.x - side.x * hw * 0.92, y: toe.y - side.y * hw * 0.92, z: toe.z - side.z * hw * 0.92 },
      { x: toe.x + side.x * hw * 0.92, y: toe.y + side.y * hw * 0.92, z: toe.z + side.z * hw * 0.92 },
    ].map((c) => project(c, cam, w, h));
    if (corners.some((c) => !c)) return;
    ctx.beginPath();
    ctx.moveTo(corners[0]!.x, corners[0]!.y);
    for (let i = 1; i < 4; i++) ctx.lineTo(corners[i]!.x, corners[i]!.y);
    ctx.closePath();
    ctx.fillStyle = "#e7c98a";
    ctx.fill();
    ctx.strokeStyle = "#8a6232";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // sweet spot hint
    const sweet = {
      x: handle.x + (toe.x - handle.x) * 0.62,
      y: handle.y + (toe.y - handle.y) * 0.62,
      z: handle.z + (toe.z - handle.z) * 0.62,
    };
    const ps = project(sweet, cam, w, h);
    if (ps) {
      ctx.fillStyle = "rgba(180, 40, 40, 0.55)";
      ctx.beginPath();
      ctx.arc(ps.x, ps.y, Math.max(2, 0.028 * ps.s), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFigure(f: Fielder, cam: Cam, w: number, h: number, t: number): void {
    const run = f.state === "run" ? Math.sin(t * 14 + f.x) * 0.08 : 0;
    const crouch = f.kit === "keep" ? 0.28 : f.dive > 0 ? 0.35 : 0;
    const height = f.kit === "ump" ? 1.78 : 1.72;
    shadow(f.x, f.z, cam, w, h, f.kit === "keep" ? 28 : 22, 0.25);
    const hip: Vec3 = { x: f.x, y: 0.86 - crouch, z: f.z };
    const chest: Vec3 = { x: f.x, y: hip.y + 0.48, z: f.z };
    const head: Vec3 = { x: f.x, y: chest.y + 0.22, z: f.z };
    const footL: Vec3 = { x: f.x - 0.1, y: 0.03, z: f.z + run };
    const footR: Vec3 = { x: f.x + 0.1, y: 0.03, z: f.z - run };
    const kit = f.kit === "bowl" ? "#c81d4a" : f.kit === "ump" ? "#1a1a1a" : f.kit === "keep" ? "#0f8f86" : "#123c69";
    const P = (v: Vec3) => project(v, cam, w, h);
    limb(P(hip), P(footL), 9, "#efeae0");
    limb(P(hip), P(footR), 9, "#efeae0");
    const shirt = [
      P({ x: chest.x - 0.14, y: chest.y + 0.06, z: chest.z }),
      P({ x: chest.x + 0.14, y: chest.y + 0.06, z: chest.z }),
      P({ x: hip.x + 0.11, y: hip.y, z: hip.z }),
      P({ x: hip.x - 0.11, y: hip.y, z: hip.z }),
    ];
    poly(shirt, kit);
    limb(P(hip), P(chest), 11, kit);
    const hp = P(head);
    if (hp) {
      ctx.fillStyle = "#c68642";
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, Math.max(3, 0.105 * hp.s), 0, Math.PI * 2);
      ctx.fill();
      if (f.kit !== "ump") {
        ctx.fillStyle = f.kit === "bowl" ? "#8d1234" : "#0b2a4a";
        ctx.beginPath();
        ctx.arc(hp.x, hp.y - 1, Math.max(3.4, 0.115 * hp.s), Math.PI, Math.PI * 2);
        ctx.fill();
      }
    }
    const armsUp = f.state === "appeal" || f.state === "celebrate" || f.state === "catch";
    const handY = armsUp ? head.y + 0.18 : chest.y - 0.05;
    limb(P({ x: chest.x - 0.16, y: chest.y, z: chest.z }), P({ x: f.x - 0.22, y: handY, z: f.z }), 5, kit);
    limb(P({ x: chest.x + 0.16, y: chest.y, z: chest.z }), P({ x: f.x + 0.22, y: handY, z: f.z }), 5, kit);
    if (f.kit === "ump" && f.state === "appeal") {
      line3({ x: f.x + 0.16, y: chest.y, z: f.z }, { x: f.x + 0.2, y: head.y + 0.42, z: f.z }, cam, w, h, "#f4f1ea", 5);
      const finger = project({ x: f.x + 0.2, y: head.y + 0.5, z: f.z }, cam, w, h);
      if (finger) {
        ctx.fillStyle = "#f4f1ea";
        ctx.beginPath();
        ctx.arc(finger.x, finger.y, Math.max(3.5, 0.04 * finger.s), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    void height;
  }

  function drawStumps(state: PublicState, cam: Cam, w: number, h: number, z: number, fallen: boolean): void {
    if (z === 0 && fallen) {
      for (const s of state.stumps) {
        const tip = {
          x: s.x + Math.sin(s.ang) * STUMP_H,
          y: s.y + Math.cos(s.ang) * STUMP_H,
          z: s.z + Math.sin(s.ang * 0.7) * 0.18,
        };
        const base = project({ x: s.x, y: s.y, z: s.z }, cam, w, h);
        const top = project(tip, cam, w, h);
        if (!base || !top) continue;
        ctx.strokeStyle = "#3a2a16";
        ctx.lineWidth = Math.max(8, 0.08 * base.s);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(base.x, base.y);
        ctx.lineTo(top.x, top.y);
        ctx.stroke();
        ctx.strokeStyle = "#ffe7b0";
        ctx.lineWidth = Math.max(5.5, 0.055 * base.s);
        ctx.stroke();
      }
      for (const b of state.bails) {
        const a = project({ x: b.x - 0.05, y: b.y, z: b.z }, cam, w, h);
        const c = project({ x: b.x + 0.05, y: b.y + Math.sin(b.ang) * 0.04, z: b.z }, cam, w, h);
        if (!a || !c) continue;
        ctx.strokeStyle = "#fff4d2";
        ctx.lineWidth = Math.max(3, 0.03 * a.s);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(c.x, c.y);
        ctx.stroke();
      }
      return;
    }
    for (const x of [-0.114, 0, 0.114]) {
      line3({ x, y: 0, z }, { x, y: STUMP_H, z }, cam, w, h, "#f6e2b4", 3.4);
    }
    line3({ x: -0.13, y: STUMP_H, z }, { x: 0.13, y: STUMP_H + 0.01, z }, cam, w, h, "#fff4d2", 2.6);
  }

  function drawBall(state: PublicState, cam: Cam, w: number, h: number): void {
    const trail = state.trail;
    for (let i = 0; i < trail.length; i++) {
      const p = project(trail[i]!, cam, w, h);
      if (!p) continue;
      const a = (i + 1) / trail.length;
      ctx.fillStyle = state.sixShow > 0 ? `rgba(255, 210, 90, ${a * 0.7})` : `rgba(255, 80, 90, ${a * 0.45})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2, (state.sixShow > 0 ? 0.08 : 0.032) * p.s * a), 0, Math.PI * 2);
      ctx.fill();
    }
    const b = state.ball;
    shadow(b.x, b.z, cam, w, h, 10 + b.y * 8, clamp(0.34 - b.y * 0.06, 0.08, 0.34));
    const p = project({ x: b.x, y: b.y, z: b.z }, cam, w, h);
    if (!p) return;
      const r = Math.max(state.sixShow > 0 ? 7 : 4.2, (state.sixShow > 0 ? 0.08 : 0.05) * p.s);
    const grd = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.2, p.x, p.y, r);
    grd.addColorStop(0, "#ff6b7a");
    grd.addColorStop(1, "#b1122c");
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 230, 210, 0.85)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.72, -0.6, 0.8);
    ctx.stroke();
    if (state.sixShow > 0) {
      ctx.strokeStyle = `rgba(255, 220, 120, ${Math.min(1, state.sixShow + 0.2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 236, 170, ${0.28 * state.sixShow})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawImpact(state: PublicState, cam: Cam, w: number, h: number): void {
    if (!state.impact) return;
    const p = project(state.impact, cam, w, h);
    if (!p) return;
    const u = 1 - state.impact.life / 0.28;
    ctx.strokeStyle = state.impact.perfect ? `rgba(255, 230, 140, ${1 - u})` : `rgba(255,255,255,${0.8 - u})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 8 + u * 28, 0, Math.PI * 2);
    ctx.stroke();
    if (state.impact.perfect) {
      ctx.fillStyle = `rgba(255, 244, 200, ${0.35 * (1 - u)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 16 + u * 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTiming(state: PublicState, w: number, h: number): void {
    if (state.phase !== "flight" && state.phase !== "runup") return;
    if (!state.timingVisible && !state.lastTiming) return;
    const portrait = h > w * 1.05;
    const x = Math.max(14, w * 0.03);
    const top = portrait ? h * 0.22 : h * 0.28;
    const bot = portrait ? h * 0.52 : h * 0.68;
    const bh = bot - top;
    ctx.fillStyle = "rgba(6, 10, 20, 0.55)";
    roundRect(x - 8, top - 16, 28, bh + 32, 10);
    ctx.fill();
    const zones: Array<[number, number, string]> = [
      [0, 0.22, "#ff4d6d"],
      [0.22, 0.4, "#ffb703"],
      [0.4, 0.48, "#7dffb3"],
      [0.48, 0.62, "#f5c542"],
      [0.62, 0.72, "#7dffb3"],
      [0.72, 0.86, "#ffb703"],
      [0.86, 1, "#ff4d6d"],
    ];
    for (const [a, b, c] of zones) {
      ctx.fillStyle = c;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x, top + a * bh, 12, (b - a) * bh);
    }
    ctx.globalAlpha = 1;
    if (state.timingVisible) {
      const ny = top + state.timingNeedle * bh;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.moveTo(x + 16, ny);
      ctx.lineTo(x + 26, ny - 6);
      ctx.lineTo(x + 26, ny + 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "#f5c542";
    ctx.font = '700 10px "DM Sans", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText("TIME", x - 2, top - 4);
    ctx.fillStyle = "#d5deee";
    ctx.font = '700 9px "DM Sans", sans-serif';
    ctx.fillText("EARLY", x + 30, top + 10);
    ctx.fillStyle = "#f5c542";
    ctx.fillText("HIT", x + 30, top + bh * 0.55);
    ctx.fillStyle = "#d5deee";
    ctx.fillText("LATE", x + 30, bot - 4);
  }

  function roundRect(x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawHud(state: PublicState, w: number, h: number): void {
    if (state.phase === "menu") return;
    const pad = Math.max(10, w * 0.015);
    const boardW = Math.min(430, w - pad * 2 - (w < 720 ? 92 : 0));
    ctx.fillStyle = "rgba(6, 10, 20, 0.72)";
    roundRect(pad, pad, boardW, 62, 12);
    ctx.fill();
    ctx.fillStyle = "#f5c542";
    ctx.font = '700 13px "DM Sans", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText("HARBOUR HAWKS", pad + 12, pad + 18);
    ctx.fillStyle = "#ffffff";
    ctx.font = '700 26px "Bebas Neue", sans-serif';
    ctx.fillText(`${state.stats.runs}/${state.stats.wickets}`, pad + 12, pad + 46);
    ctx.font = '600 13px "DM Sans", sans-serif';
    ctx.fillStyle = "#d5deee";
    ctx.fillText(`${oversText(state.stats.balls)} OV`, pad + 92, pad + 44);
    if (w >= 520) ctx.fillText(`RR ${runRate(state.stats.runs, state.stats.balls)}`, pad + 158, pad + 44);
    const need = needText(state);
    if (need && w >= 720) {
      ctx.fillStyle = "#2ee6d6";
      ctx.fillText(need, pad + 230, pad + 44);
    } else if (need) {
      ctx.fillStyle = "#2ee6d6";
      ctx.font = '700 12px "DM Sans", sans-serif';
      ctx.textAlign = "right";
      ctx.fillText(need, pad + boardW - 10, pad + 44);
      ctx.textAlign = "left";
    }
    ctx.fillStyle = "#9fb0c9";
    ctx.font = '600 11px "DM Sans", sans-serif';
    ctx.fillText(modeTitle(state.mode), pad + 150, pad + 18);

    // pills
    let px = pad;
    const py = pad + 70;
    for (const pill of state.overBalls) {
      ctx.fillStyle = pill === "W" ? "#ff4d6d" : pill === "4" || pill === "6" ? "#f5c542" : "rgba(255,255,255,0.14)";
      roundRect(px, py, 22, 22, 6);
      ctx.fill();
      ctx.fillStyle = pill === "4" || pill === "6" ? "#1a1408" : "#fff";
      ctx.font = '700 12px "DM Sans", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(pill, px + 11, py + 15);
      px += 26;
    }

    // batter chip
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(6,10,20,0.65)";
    if (w >= 720) roundRect(w - pad - 168, pad + 46, 168, 36, 10);
    if (w >= 720) ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = '700 13px "DM Sans", sans-serif';
    if (w >= 720) ctx.fillText(state.batterName, w - pad - 12, pad + 62);
    ctx.fillStyle = "#9fb0c9";
    ctx.font = '600 11px "DM Sans", sans-serif';
    if (w >= 720) ctx.fillText(`vs ${state.bowlerName}`, w - pad - 12, pad + 76);

    if (state.commentary && state.phase !== "summary") {
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(6,10,20,0.55)";
      const tw = Math.min(w - 24, 520);
      const commentaryY = h > w * 1.05 ? h - 196 : h - 148;
      roundRect(w * 0.5 - tw / 2, commentaryY, tw, 28, 8);
      ctx.fill();
      ctx.fillStyle = "#f4f7fb";
      ctx.font = '600 12px "DM Sans", sans-serif';
      ctx.fillText(state.commentary, w * 0.5, commentaryY + 19, tw - 16);
    }

    if (state.banner && state.banner.kind !== "timing") {
      const b = state.banner;
      ctx.textAlign = "center";
      ctx.fillStyle = b.kind === "six" ? "rgba(40, 28, 4, 0.78)" : b.kind === "wicket" ? "rgba(50, 8, 16, 0.78)" : "rgba(6, 12, 24, 0.72)";
      roundRect(w * 0.5 - 170, h * 0.16, 340, 78, 14);
      ctx.fill();
      ctx.fillStyle = "#f5c542";
      ctx.font = '700 12px "DM Sans", sans-serif';
      ctx.fillText(b.kicker, w * 0.5, h * 0.16 + 18);
      ctx.fillStyle = "#fff";
      ctx.font = '700 34px "Bebas Neue", sans-serif';
      ctx.fillText(b.title, w * 0.5, h * 0.16 + 50);
      ctx.fillStyle = "#d5deee";
      ctx.font = '600 12px "DM Sans", sans-serif';
      ctx.fillText(b.sub, w * 0.5, h * 0.16 + 68, 320);
    } else if (state.banner && state.banner.kind === "timing") {
      ctx.textAlign = "center";
      ctx.fillStyle = state.banner.kicker === "PERFECT!" ? "#f5c542" : "#ffffff";
      ctx.font = '700 28px "Bebas Neue", sans-serif';
      ctx.fillText(state.banner.kicker, w * 0.5, h * 0.2);
    }

    if (state.appeal) {
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffdf6b";
      ctx.font = '700 42px "Bebas Neue", sans-serif';
      ctx.fillText("HOWZAT!", w * 0.5, h * 0.34);
    }
    if (state.finger) {
      ctx.textAlign = "center";
      ctx.fillStyle = "#ff4d6d";
      ctx.font = '700 54px "Bebas Neue", sans-serif';
      ctx.fillText("OUT!", w * 0.62, h * 0.3);
    }
  }

  function drawParticles(dt: number): void {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]!;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.kind === "confetti" ? 90 : 20) * dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size * (p.kind === "confetti" ? 0.6 : 1));
    }
    ctx.globalAlpha = 1;
  }

  return {
    draw(state, w, h, dt) {
      const want = desiredCam(w, h, state);
      const k = 1 - Math.pow(0.001, dt);
      camPos = {
        x: camPos.x + (want.pos.x - camPos.x) * k,
        y: camPos.y + (want.pos.y - camPos.y) * k,
        z: camPos.z + (want.pos.z - camPos.z) * k,
      };
      camLook = {
        x: camLook.x + (want.look.x - camLook.x) * k,
        y: camLook.y + (want.look.y - camLook.y) * k,
        z: camLook.z + (want.look.z - camLook.z) * k,
      };
      const cam: Cam = { pos: camPos, look: camLook, fov: want.fov };
      const horizon = project({ x: 0, y: 0, z: 72 }, cam, w, h);
      if (state.shake > 0) {
        cam.pos = {
          x: cam.pos.x + (Math.random() - 0.5) * state.shake * 0.4,
          y: cam.pos.y + (Math.random() - 0.5) * state.shake * 0.25,
          z: cam.pos.z,
        };
      }

      if (state.impact && state.impact.life > 0.26 && lastImpact !== state.time) {
        lastImpact = state.time;
        if (state.impact.perfect) {
          for (let i = 0; i < 10; i++) {
            particles.push({
              x: w * 0.5,
              y: h * 0.62,
              vx: (Math.random() - 0.5) * 160,
              vy: -40 - Math.random() * 80,
              life: 0.35,
              max: 0.35,
              color: "#ffe7a3",
              size: 3,
              kind: "spark",
            });
          }
        }
      }
      if (state.fourPulse > 0.85 && lastSix !== 4) {
        lastSix = 4;
        spawnConfetti(w, h, false, 46);
        crowdWave = 1;
      }
      if (state.sixShow > 0.85 && lastSix !== 6) {
        lastSix = 6;
        spawnConfetti(w, h, true, 70);
        spawnFireworks(w, h);
        crowdWave = 1.6;
      }
      if (state.fourPulse <= 0 && state.sixShow <= 0) lastSix = 0;
      crowdWave = Math.max(0, crowdWave - dt * 0.6);

      drawSky(w, h, state.time, horizon ? horizon.y : h * 0.48);
      drawGround(cam, w, h, state);
      drawMarker(state, cam, w, h);

      const fallen = state.stumps.some((s) => s.fallen);
      drawStumps(state, cam, w, h, PITCH_LEN, false);

      const people = [...state.fielders, state.bowler, state.umpire, state.keeper].sort((a, b) => b.z - a.z);
      for (const f of people) {
        if (f.z > state.pose.rootZ + 0.4) drawFigure(f, cam, w, h, state.time);
      }

      const ballBehind = state.ball.z > state.pose.rootZ + 0.15 && !state.impact;
      if (ballBehind) drawBall(state, cam, w, h);

      drawBatter(state.pose, cam, w, h, !!state.dismissal || state.appeal);
      drawStumps(state, cam, w, h, 0, fallen);

      for (const f of people) {
        if (f.z <= state.pose.rootZ + 0.4) drawFigure(f, cam, w, h, state.time);
      }
      if (!ballBehind) drawBall(state, cam, w, h);
      drawImpact(state, cam, w, h);

      // vignette
      const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.2, w * 0.5, h * 0.55, h * 0.75);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(0,0,0,0.28)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      drawTiming(state, w, h);
      drawHud(state, w, h);
      drawParticles(dt);
    },
  };
}
