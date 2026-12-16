// Round-3 browser QA: real screenshots of the running app at 720x1280 through the ?qa=1 bridge
// (window.__NAIL_SPA_QA__). Needs `pnpm dev:server` (hub on :4000) and the nail-spa client dev server on :8040 (pnpm dev:nail:client).
//
//   cd apps/nail-spa/scripts/qa && npm install
//   node shoot_web.mjs [all|overview|nail|wash|spa|pedicure|hud|crowd] [outDir]
//
// Writes web_1_overview.png, web_2_nail_live.png, web_3_wash_live.png, web_3_spa_live.png and
// web_3_spa_camera.png (360° orbit + max zoom-out), web_4_pedicure_live.png and web_5_hud_layout.png into outDir (default: client/public/assets/models/_previews),
// prints telemetry after each shot and fails (exit 1) on console errors, page errors or HTTP >= 400.
// WebGL runs on SwiftShader, so expect 3-10 FPS; the waits below are sized for that.
import { chromium } from 'playwright-core';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [mode = 'all', outArg] = process.argv.slice(2);
const OUT_DIR = outArg ?? path.resolve(HERE, '../../client/public/assets/models/_previews');
const APP_URL = process.env.NAIL_SPA_URL ?? 'http://localhost:8040/?qa=1';
// Plain headless Chrome hangs on this WebGL scene; the Playwright chromium build with SwiftShader works.
const CHROMIUM = process.env.PW_CHROMIUM ?? path.join(os.homedir(), 'AppData/Local/ms-playwright/chromium-1140/chrome-win/chrome.exe');
const VIEWPORT = { width: 720, height: 1280 };
const OVERVIEW_FOV_MIN = 70;

const browser = await chromium.launch({
  executablePath: CHROMIUM,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: VIEWPORT });
const problems = [];
page.on('console', (m) => {
  if (m.type() === 'error') problems.push(`[console] ${m.text().slice(0, 200)}`);
});
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
page.on('response', (r) => {
  if (r.status() >= 400) problems.push(`[http ${r.status()}] ${r.url()}`);
});

await page.goto(APP_URL, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__NAIL_SPA_QA__, null, { timeout: 60000 });

const qa = (fn, ...args) => page.evaluate(([name, list]) => window.__NAIL_SPA_QA__[name](...list), [fn, args]);
const telemetry = () => qa('getTelemetry');
const wait = (ms) => page.waitForTimeout(ms);
const log = async (tag) => console.log(tag, JSON.stringify(await telemetry()));
const shot = async (name) => {
  await page.screenshot({ path: path.join(OUT_DIR, name) });
  await log(name);
};
/** Unique nicknames: the hub drops repeated gift/comment event ids. */
const book = (text, tag) => qa('bookComment', text, `QA ${tag} ${Date.now()}`);

/** Finishes the active service and empties the queue (the hub may replay an opening cast). */
async function clearSalon() {
  for (let i = 0; i < 30; i += 1) {
    await qa('completeNow');
    await qa('reset');
    await wait(1000);
    const t = await telemetry();
    if (!t.activeServiceId && !t.queueLength) return t;
  }
  return telemetry();
}

async function waitForService(idPrefix) {
  for (let i = 0; i < 60; i += 1) {
    await wait(1000);
    const t = await telemetry();
    if (t.activeServiceId?.startsWith(idPrefix) && t.activeStepId) return t;
  }
  throw new Error(`service ${idPrefix}* never started`);
}

async function overview() {
  await clearSalon();
  for (let i = 0; i < 20 && (await telemetry()).cameraFov < OVERVIEW_FOV_MIN; i += 1) await wait(500);
  await wait(2500);
  await shot('web_1_overview.png');
}

async function nail() {
  await clearSalon();
  await book('nail hong', 'Nail');
  await waitForService('nail');
  await qa('resetPeakErrors');
  // The technician walks over and sits down after the service starts
  await wait(17000);
  await shot('web_2_nail_live.png');
}

async function wash() {
  await clearSalon();
  await book('goi dau', 'Wash');
  await waitForService('hair');
  await wait(9000);
  await shot('web_3_wash_live.png');
}

/** Drags the canvas (OrbitControls) about 360° in four strokes, then wheels out to the zoom limit. */
async function orbitAndZoomOut() {
  const cx = VIEWPORT.width / 2;
  const cy = 700;
  for (let stroke = 0; stroke < 4; stroke += 1) {
    await page.mouse.move(cx - 160, cy);
    await page.mouse.down();
    for (let step = 1; step <= 16; step += 1) {
      await page.mouse.move(cx - 160 + step * 20, cy);
      await wait(30);
    }
    await page.mouse.up();
    await wait(500);
    await log(`orbit${stroke}`);
  }
  await page.mouse.move(cx, cy);
  for (let tick = 0; tick < 25; tick += 1) {
    await page.mouse.wheel(0, 400);
    await wait(60);
  }
  await wait(800);
}

async function spa() {
  await clearSalon();
  await book('spa mat na', 'Spa');
  await waitForService('facial');
  await wait(5000);
  await shot('web_3_spa_live.png');
  await orbitAndZoomOut();
  await shot('web_3_spa_camera.png');
}

async function pedicure() {
  await clearSalon();
  await book('nail chan', 'Pedi');
  await waitForService('pedi');
  // Walk over, sit on the low stool, soak + scrub under way
  await wait(17000);
  await shot('web_4_pedicure_live.png');
}

/** 3-tier HUD with every slot filled: a guest in the chair, four in the queue, finished sets on the showcase. */
async function hud() {
  await clearSalon();
  for (const [keyword, prefix] of [['nail hong', 'nail'], ['nail chan', 'pedi'], ['nail tim', 'nail']]) {
    await book(keyword, `Set ${prefix}`);
    await waitForService(prefix);
    await qa('completeNow');
    await wait(1200);
  }
  await book('duong sinh', 'Herbal');
  await waitForService('herbal');
  await qa('addFourGuests');
  await wait(6000);
  await shot('web_5_hud_layout.png');
}

/**
 * Crowd walk test: four stations booked back to back plus four walk-ins, every service cut short so
 * guests keep crossing (walking in, to a station, out of the door) while the technician moves.
 * Prints the walk metrics: step reversals (back-and-forth), turn flips (body shaking) and the
 * closest gap between a walking agent and anyone else.
 */
async function crowd() {
  await clearSalon();
  await qa('resetPeakErrors');
  for (const keyword of ['1', '2', '3', '5']) await book(keyword, `Crowd ${keyword}`);
  await qa('addFourGuests');
  const shots = ['web_6_crowd_a.png', 'web_6_crowd_b.png'];
  for (let round = 0; round < 6; round += 1) {
    await wait(9000);
    if (round === 1 || round === 4) await shot(shots[round === 1 ? 0 : 1]);
    await qa('completeNow');
    if (round === 2) await qa('addFourGuests');
  }
  const t = await telemetry();
  console.log('CROWD_METRICS', JSON.stringify({
    walkingFrames: t.walkingFrames,
    walkStepReversals: t.walkStepReversals,
    reversalRatePct: t.walkingFrames ? Math.round((t.walkStepReversals / t.walkingFrames) * 10000) / 100 : 0,
    yawJitterFlips: t.yawJitterFlips,
    yawShakeFlips: t.yawShakeFlips,
    minAgentGapM: t.minAgentGapM,
  }));
}

const STEPS = { overview, nail, wash, spa, pedicure, hud, crowd };
const selected = mode === 'all' ? Object.keys(STEPS) : [mode];
for (const name of selected) {
  if (!STEPS[name]) throw new Error(`unknown mode ${name}; use all|${Object.keys(STEPS).join('|')}`);
  await STEPS[name]();
}

await browser.close();
console.log(problems.length ? `PROBLEMS (${problems.length})\n${problems.slice(0, 40).join('\n')}` : 'console: 0 errors');
process.exit(problems.length ? 1 : 0);
