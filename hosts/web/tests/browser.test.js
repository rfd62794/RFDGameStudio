#!/usr/bin/env node
// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Browser check for the web harness page (ADR-035 step 2), in headless Chromium
// via Playwright, on phone, tablet-sized phone and desktop profiles:
//  - the page loads and draws the first frame;
//  - touch (phones) or the profile's keys (desktop) drive frames;
//  - the frames match the step-1 WASI build's headless frames pixel for pixel
//    for the same seed and script (step 1 proves those equal the PC host's);
//  - nothing overflows the viewport and every button is on screen;
//  - the host's save files persist in the browser across a reload.
// Screenshots go to $WEB_SHOTS (default hosts/web/out/shots).
//
//   node hosts/web/tests/browser.test.js   (after scripts/build-browser.sh)

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { chromium, devices } = require('playwright');
const { createServer } = require('../scripts/serve.js');
const { runWasi } = require('../scripts/run-wasi.js');

const WEB = path.resolve(__dirname, '..');
const REPO = path.resolve(WEB, '..', '..');
const OUT = path.join(WEB, 'out');
const SHOTS = process.env.WEB_SHOTS || path.join(OUT, 'shots');
const SEED = 7;
const SCRIPT = ['confirm', 'confirm'];
const PROFILES = [
  { name: 'iphone-13', device: devices['iPhone 13'], touch: true },
  { name: 'pixel-7', device: devices['Pixel 7'], touch: true },
  { name: 'ipad-mini-landscape', device: devices['iPad Mini landscape'], touch: true },
  { name: 'desktop', device: { viewport: { width: 1366, height: 820 } }, touch: false },
  // A phone held sideways: the screen and every button must fit without scrolling.
  { name: 'iphone-13-landscape', device: devices['iPhone 13 landscape'], touch: true, landscape: true },
  { name: 'pixel-7-landscape', device: devices['Pixel 7 landscape'], touch: true, landscape: true },
  { name: 'iphone-se-landscape', device: devices['iPhone SE landscape'], touch: true, landscape: true },
];

async function referenceFrames() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'web-ref-'));
  const code = await runWasi(path.join(OUT, 'web-host.wasm'), [
    '--root', '/repo', '--headless', '--seed', String(SEED), '--script', SCRIPT.join(','), '--frames', '/work/f',
  ], { preopens: { '/repo': REPO, '/work': work } });
  assert.strictEqual(code, 0, 'headless WASI run failed');
  return fs.readdirSync(path.join(work, 'f')).sort().map((f) => fs.readFileSync(path.join(work, 'f', f)).toString('base64'));
}

// Decodes a PNG in the page and compares it with the canvas, pixel for pixel.
async function sameAsCanvas(page, pngB64) {
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    const want = x.getImageData(0, 0, c.width, c.height).data;
    const got = document.getElementById('screen').getContext('2d').getImageData(0, 0, 640, 480).data;
    if (want.length !== got.length) return { ok: false, why: 'size' };
    let diff = 0;
    for (let i = 0; i < want.length; i += 4) {
      if (want[i] !== got[i] || want[i + 1] !== got[i + 1] || want[i + 2] !== got[i + 2]) diff++;
    }
    return { ok: diff === 0, diff };
  }, pngB64);
}

async function waitFrames(page, n) {
  await page.waitForFunction((k) => window.__harness && window.__harness.frames >= k && !window.__harness.lastError, n, { timeout: 30000 });
  // Let a reveal (if any) finish: frames counts settled frames only.
  await page.waitForTimeout(50);
}

async function layoutProblems(page, landscape) {
  return page.evaluate((landscape) => {
    const problems = [];
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (document.documentElement.scrollWidth > vw + 1) problems.push('horizontal overflow ' + document.documentElement.scrollWidth + '>' + vw);
    if (landscape && document.documentElement.scrollHeight > vh + 1) problems.push('vertical scroll ' + document.documentElement.scrollHeight + '>' + vh);
    if (landscape && document.getElementById('screen').getBoundingClientRect().width < 250) problems.push('screen too small');
    for (const el of [document.getElementById('screen'), ...document.querySelectorAll('#pad button')]) {
      const r = el.getBoundingClientRect();
      if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) problems.push((el.id || el.textContent) + ' off screen');
      if (el.tagName === 'BUTTON' && (r.width < 28 || r.height < 28)) problems.push((el.id || el.textContent) + ' too small');
    }
    return problems;
  }, !!landscape);
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const refs = await referenceFrames();
  assert.strictEqual(refs.length, SCRIPT.length + 1);
  const server = createServer({ wasm: path.join(OUT, 'web-host-browser.wasm') });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const results = [];
  let failed = 0;
  try {
    for (const prof of PROFILES) {
      const { defaultBrowserType, ...device } = prof.device;
      const context = await browser.newContext({ ...device });
      const page = await context.newPage();
      const logs = [];
      page.on('console', (m) => logs.push(m.text()));
      page.on('pageerror', (e) => logs.push('pageerror ' + e.message));
      const row = { profile: prof.name, input: prof.touch ? 'touch' : 'keyboard' };
      try {
        await page.goto(`${base}/?game=chimera_scrapyard&seed=${SEED}&autostart=1`);
        await waitFrames(page, 1);
        row.first = (await sameAsCanvas(page, refs[0])).ok;
        await page.screenshot({ path: path.join(SHOTS, `${prof.name}-start.png`) });
        for (let i = 0; i < SCRIPT.length; i++) {
          if (prof.touch) await page.tap('#btn-a');
          else await page.keyboard.press('Space');
          await waitFrames(page, i + 2);
          const same = await sameAsCanvas(page, refs[i + 1]);
          row['after' + (i + 1)] = same.ok ? 'same' : 'diff ' + same.diff;
        }
        await page.screenshot({ path: path.join(SHOTS, `${prof.name}-after-script.png`) });
        row.layout = await layoutProblems(page, prof.landscape);
        // Saves: the host's own .save files land in localStorage and survive a reload.
        await page.reload();
        await waitFrames(page, 1);
        row.saves = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('rfd-web-harness:save:') && k.endsWith('.save')).length);
        const ok = row.first && row.after1 === 'same' && row.after2 === 'same' && row.layout.length === 0 && row.saves > 0;
        row.ok = ok;
        if (!ok) failed++;
      } catch (e) {
        row.ok = false;
        row.error = String(e.message || e).split('\n')[0];
        row.logs = logs.slice(-8);
        failed++;
      }
      results.push(row);
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  for (const r of results) console.log(JSON.stringify(r));
  console.log(failed ? `browser check: ${failed} profile(s) FAILED` : `browser check: ${results.length} profiles passed (touch/keys drive frames; pixels match the WASI headless run)`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
