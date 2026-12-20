import { describe, expect, it } from "vitest";
import { buildDelivery, lengthClass, outsideBoundary, predictArrival, stepFlight } from "../src/game/physics";
import { classifyTiming, resolveShot } from "../src/game/shots";
import { mulberry32 } from "../src/game/rng";

describe("deliveries", () => {
  it("lands a fast ball near the requested length", () => {
    const d = buildDelivery("fast", mulberry32(4));
    const ball = {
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
    let bounceZ = -1;
    for (let i = 0; i < 400; i++) {
      const note = stepFlight(ball, 1 / 120, d.restitution, d.seam, d.spin);
      if (note.bounced) {
        bounceZ = note.bounceZ;
        break;
      }
    }
    expect(bounceZ).toBeGreaterThan(d.lengthZ - 1.2);
    expect(bounceZ).toBeLessThan(d.lengthZ + 1.2);
  });

  it("turns a leg spinner toward the leg side after the bounce", () => {
    const d = buildDelivery("legspin", () => 0.4);
    const ball = {
      x: d.release.x,
      y: d.release.y,
      z: d.release.z,
      vx: d.velocity.x,
      vy: d.velocity.y,
      vz: d.velocity.z,
      swingAx: 0,
      bounced: false,
      bounceCount: 0,
      rolling: false,
    };
    let vxBefore = 0;
    for (let i = 0; i < 500; i++) {
      vxBefore = ball.vx;
      const note = stepFlight(ball, 1 / 120, d.restitution, d.seam, d.spin);
      if (note.bounced) break;
    }
    expect(ball.bounced).toBe(true);
    expect(ball.vx).toBeLessThan(vxBefore);
  });

  it("classifies yorker and bouncer lengths", () => {
    expect(lengthClass(1.1)).toBe("yorker");
    expect(lengthClass(12.2)).toBe("bouncer");
  });

  it("predicts the ball reaching the batter", () => {
    const d = buildDelivery("yorker", () => 0.5);
    const ball = {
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
    const arrival = predictArrival(ball, 1.15, d.restitution, d.seam, d.spin);
    expect(arrival.time).toBeGreaterThan(0.3);
    expect(arrival.time).toBeLessThan(1.3);
    expect(arrival.pos.y).toBeLessThan(1.2);
  });
});

describe("shots and timing", () => {
  it("maps direction and length onto distinct shots", () => {
    expect(resolveShot("off", false, "full")).toBe("coverDrive");
    expect(resolveShot("off", false, "short")).toBe("squareCut");
    expect(resolveShot("leg", false, "bouncer")).toBe("pull");
    expect(resolveShot("leg", false, "full")).toBe("flick");
    expect(resolveShot("straight", true, "good")).toBe("loftStraight");
    expect(resolveShot("defend", false, "good")).toBe("defend");
  });

  it("labels the timing window", () => {
    expect(classifyTiming(0)).toBe("PERFECT!");
    expect(classifyTiming(-0.05)).toBe("GOOD");
    expect(classifyTiming(0.11)).toBe("LATE");
    expect(classifyTiming(-0.2)).toBe("TOO EARLY");
    expect(classifyTiming(0.2)).toBe("TOO LATE");
  });

  it("treats the rope as an ellipse", () => {
    expect(outsideBoundary(0, 10)).toBe(false);
    expect(outsideBoundary(80, 10)).toBe(true);
  });
});
