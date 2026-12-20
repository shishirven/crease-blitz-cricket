import { chromium } from "playwright";
import fs from "node:fs";

const out = process.argv[2] || "/tmp/crease-shots";
const base = process.argv[3] || "http://127.0.0.1:5173/";
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on("pageerror", (err) => console.log("PAGEERROR", err.message));
page.on("console", (msg) => {
  if (msg.type() === "error") console.log("CONSOLE", msg.text());
});

await page.goto(base, { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/01-menu.png` });

await page.getByRole("button", { name: /2-Over Blitz/i }).click();
await page.waitForTimeout(200);

async function state() {
  return page.evaluate(() => window.__CREASE__.getState());
}

async function waitPhase(phase, ms = 8000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    const s = await state();
    if (s.phase === phase) return s;
    await page.waitForTimeout(30);
  }
  throw new Error(`timeout waiting for ${phase}, now ${(await state()).phase}`);
}

await waitPhase("flight", 10000);
await page.screenshot({ path: `${out}/02-delivery-marker.png` });

const log = [];
const shots = { four: false, six: false, wicket: false, contact: false };
let ballsPlayed = 0;

async function playBall(preferLoft) {
  const s0 = await waitPhase("flight", 8000);
  const ideal = s0.idealPressTime;
  while (true) {
    const s = await state();
    if (s.phase !== "flight") return s;
    if (s.time >= ideal - 0.012) break;
    await page.waitForTimeout(8);
  }
  const s = await state();
  const d = s.delivery;
  const length = d.lengthZ < 2.1 ? "yorker" : d.lengthZ < 4.6 ? "full" : d.lengthZ < 8.2 ? "good" : d.lengthZ < 11.4 ? "short" : "bouncer";
  let key = "ArrowUp";
  if (length === "short" || length === "bouncer") key = d.line >= 0.05 ? "ArrowRight" : "ArrowLeft";
  else if (d.line > 0.08) key = "ArrowRight";
  else if (d.line < -0.08) key = "ArrowLeft";
  if (preferLoft) await page.keyboard.down("Shift");
  await page.keyboard.press(key);
  if (preferLoft) await page.keyboard.up("Shift");

  const contactDeadline = Date.now() + 900;
  while (Date.now() < contactDeadline) {
    const now = await state();
    if (now.struck && !shots.contact) {
      await page.screenshot({ path: `${out}/03-contact-${now.swing?.shot || "shot"}.png` });
      shots.contact = true;
      log.push({
        event: "contact",
        dist: now.lastContactDist,
        timing: now.lastTiming,
        shot: now.swing?.shot,
        quality: now.lastQuality,
        ball: { x: now.ball.x, y: now.ball.y, z: now.ball.z },
      });
    }
    if (now.phase === "result" || now.phase === "summary" || now.appeal) break;
    await page.waitForTimeout(16);
  }
  const end = Date.now() + 7000;
  while (Date.now() < end) {
    const now = await state();
    if (now.banner?.kind === "four" && !shots.four) {
      await page.waitForTimeout(180);
      await page.screenshot({ path: `${out}/04-four.png` });
      shots.four = true;
    }
    if (now.banner?.kind === "six" && !shots.six) {
      await page.waitForTimeout(220);
      await page.screenshot({ path: `${out}/05-six.png` });
      shots.six = true;
    }
    if ((now.appeal || now.banner?.kind === "wicket" || now.dismissal) && !shots.wicket) {
      await page.waitForTimeout(280);
      await page.screenshot({ path: `${out}/06-wicket.png` });
      shots.wicket = true;
    }
    if (now.phase === "result" || now.phase === "overbreak" || now.phase === "summary" || now.phase === "runup") {
      log.push({
        ball: now.stats.balls,
        score: `${now.stats.runs}/${now.stats.wickets}`,
        timing: now.lastTiming,
        quality: now.lastQuality,
        dist: now.lastContactDist,
        commentary: now.commentary,
        phase: now.phase,
      });
      ballsPlayed++;
      return now;
    }
    await page.waitForTimeout(30);
  }
  return state();
}

for (let i = 0; i < 12; i++) {
  const s = await state();
  if (s.phase === "summary") break;
  if (s.phase === "result" || s.phase === "intro" || s.phase === "overbreak") {
    await page.keyboard.press("Enter");
    await page.waitForTimeout(80);
  }
  try {
    await playBall(i % 2 === 0);
  } catch (err) {
    log.push({ error: String(err), state: await state() });
    break;
  }
}

for (let i = 0; i < 20; i++) {
  const s = await state();
  if (s.phase === "summary") break;
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
}
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/07-summary-desktop.png` });

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await mobile.goto(base, { waitUntil: "networkidle" });
await mobile.waitForTimeout(300);
await mobile.screenshot({ path: `${out}/08-menu-mobile.png` });
await mobile.getByRole("button", { name: /Super Over/i }).click();
const mobileStart = Date.now();
while (Date.now() - mobileStart < 8000) {
  const phase = await mobile.evaluate(() => window.__CREASE__.getState().phase);
  if (phase === "flight") break;
  await mobile.waitForTimeout(40);
}
await mobile.screenshot({ path: `${out}/09-play-mobile.png` });

if (!shots.wicket) {
  await page.getByRole("button", { name: /MODES/i }).click();
  await page.getByRole("button", { name: /Super Over/i }).click();
  await page.evaluate(() => window.__CREASE__.forceDelivery({ kind: "yorker", line: 0, lengthZ: 1.6 }));
  const start = Date.now();
  while (Date.now() - start < 8000) {
    const s = await state();
    if (s.phase === "flight") break;
    await page.waitForTimeout(30);
  }
  const end = Date.now() + 5000;
  while (Date.now() < end) {
    const s = await state();
    if (s.appeal || s.stumps.some((st) => st.fallen)) {
      await page.waitForTimeout(320);
      await page.screenshot({ path: `${out}/06-wicket.png` });
      shots.wicket = true;
      const outEnd = Date.now() + 2500;
      while (Date.now() < outEnd) {
        const later = await state();
        if (later.finger || later.banner?.kind === "wicket") {
          await page.waitForTimeout(120);
          await page.screenshot({ path: `${out}/06b-out.png` });
          break;
        }
        await page.waitForTimeout(30);
      }
      break;
    }
    if (s.phase === "result") break;
    await page.waitForTimeout(30);
  }
}

fs.writeFileSync(`${out}/log.json`, JSON.stringify({ shots, ballsPlayed, log }, null, 2));
console.log(JSON.stringify({ shots, ballsPlayed, log }, null, 2));
await browser.close();
