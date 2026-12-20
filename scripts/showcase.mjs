import { chromium } from "playwright";
import fs from "node:fs";

const out = process.argv[2] || "/tmp/crease-shots";
const base = process.argv[3] || "http://127.0.0.1:5173/";
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(base, { waitUntil: "networkidle" });
await page.screenshot({ path: `${out}/01-menu.png` });
await page.getByRole("button", { name: /2-Over Blitz/i }).click();

async function state() {
  return page.evaluate(() => window.__CREASE__.getState());
}

async function waitFor(pred, ms = 8000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    const s = await state();
    if (pred(s)) return s;
    await page.waitForTimeout(16);
  }
  throw new Error("timeout " + JSON.stringify(await state()).slice(0, 220));
}

async function swing(key, loft) {
  await waitFor((s) => s.phase === "flight" && s.time >= s.idealPressTime - 0.012, 5000);
  if (loft) await page.keyboard.down("Shift");
  await page.keyboard.press(key);
  if (loft) await page.keyboard.up("Shift");
}

async function stage(seed, spec) {
  await page.evaluate(
    ({ seed, spec }) => {
      window.__CREASE__.start("blitz", seed);
      window.__CREASE__.forceDelivery(spec);
    },
    { seed, spec },
  );
  await waitFor((s) => s.phase === "flight", 10000);
}

await stage(8, { kind: "fast", line: 0.02, lengthZ: 6.4 });
await page.screenshot({ path: `${out}/02-delivery-marker.png` });
await swing("ArrowUp", true);
await waitFor((s) => s.struck, 2000);
await page.screenshot({ path: `${out}/03-contact-loftStraight.png` });
await waitFor((s) => s.banner?.kind === "six" || s.sixShow > 0.2, 5000);
await page.waitForTimeout(120);
await page.screenshot({ path: `${out}/05-six.png` });
console.log("six", (await state()).commentary);

await stage(11, { kind: "fast", line: 0.02, lengthZ: 5.6 });
await swing("ArrowUp", false);
await waitFor((s) => s.struck, 2000);
await page.screenshot({ path: `${out}/03-contact-straightDrive.png` });
console.log("straight", (await state()).swing?.shot, (await state()).lastContactDist);

await stage(12, { kind: "fast", line: 0.28, lengthZ: 4.2 });
await swing("ArrowRight", false);
await waitFor((s) => s.struck, 2000);
await page.screenshot({ path: `${out}/03b-contact-cover.png` });
console.log("cover", (await state()).swing?.shot, (await state()).lastContactDist);
await waitFor((s) => s.banner?.kind === "four" || s.phase === "result", 5000);
if ((await state()).banner?.kind === "four") {
  await page.waitForTimeout(180);
  await page.screenshot({ path: `${out}/04-four.png` });
}

await stage(13, { kind: "bouncer", line: -0.05, lengthZ: 12.4 });
await swing("ArrowLeft", false);
await waitFor((s) => s.struck, 2000);
await page.screenshot({ path: `${out}/03c-contact-pull.png` });
console.log("pull", (await state()).swing?.shot, (await state()).lastContactDist);

await page.evaluate(() => {
  window.__CREASE__.start("super", 4);
  window.__CREASE__.forceDelivery({ kind: "yorker", line: 0.0, lengthZ: 1.6 });
});
await waitFor((s) => s.phase === "flight", 10000);
await waitFor((s) => s.appeal || s.stumps.some((st) => st.fallen), 5000);
await page.waitForTimeout(520);
await page.screenshot({ path: `${out}/06-wicket.png` });
await waitFor((s) => s.finger || s.banner?.kind === "wicket", 3000);
await page.waitForTimeout(80);
await page.screenshot({ path: `${out}/06b-out.png` });
console.log("wicket", (await state()).dismissal, (await state()).commentary);

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await mobile.goto(base, { waitUntil: "networkidle" });
await mobile.screenshot({ path: `${out}/08-menu-mobile.png` });
await mobile.getByRole("button", { name: /Super Over/i }).click();
const mobileStart = Date.now();
while (Date.now() - mobileStart < 8000) {
  const phase = await mobile.evaluate(() => window.__CREASE__.getState().phase);
  if (phase === "flight") break;
  await mobile.waitForTimeout(40);
}
await mobile.screenshot({ path: `${out}/09-play-mobile.png` });

if ((await state()).banner?.kind !== "four") {
  await stage(21, { kind: "fast", line: 0.34, lengthZ: 3.6 });
  await swing("ArrowRight", false);
  const fourDeadline = Date.now() + 5000;
  while (Date.now() < fourDeadline) {
    const s = await state();
    if (s.banner?.kind === "four") {
      await page.waitForTimeout(180);
      await page.screenshot({ path: `${out}/04-four.png` });
      break;
    }
    if (s.phase === "result") break;
    await page.waitForTimeout(30);
  }
}

await page.getByRole("button", { name: /MODES|PLAY AGAIN/i }).click().catch(() => {});
if (await page.getByRole("button", { name: /2-Over Blitz/i }).count()) {
  await page.getByRole("button", { name: /2-Over Blitz/i }).click();
} else {
  await page.evaluate(() => window.__CREASE__.start("blitz", 21));
}
for (let i = 0; i < 40; i++) {
  const s = await state();
  if (s.phase === "summary") break;
  if (s.phase === "flight" && !s.swing) {
    try {
      await swing(i % 2 === 0 ? "ArrowUp" : "ArrowRight", true);
    } catch {
      await page.waitForTimeout(80);
    }
  } else if (s.phase === "result" || s.phase === "intro" || s.phase === "overbreak") {
    await page.keyboard.press("Enter");
    await page.waitForTimeout(160);
  } else {
    await page.waitForTimeout(50);
  }
}
await waitFor((s) => s.phase === "summary", 20000);
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/07-summary-desktop.png` });

await browser.close();
