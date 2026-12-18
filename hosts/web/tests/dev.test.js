#!/usr/bin/env node
// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Step-3 check for the web harness page (ADR-035), in headless Chromium:
//  - live reload: with ?dev=1, changing one line of the screen script in the served
//    files changes the running page with no Rust build (the host reloads via
//    its own marker);
//  - save transfer: exported saves are the device's own <kind>.save files, the
//    PC-equivalent host (the step-1 WASI build) starts on them without
//    complaint, and importing them into a fresh browser restores them.
// Works on a temporary copy of the served folders, so the repository is never
// edited. Screenshots go to $WEB_SHOTS (default hosts/web/out/shots).

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { chromium, devices } = require('playwright');
const { createServer, SHARED_ROOTS } = require('../scripts/serve.js');
const { runWasi } = require('../scripts/run-wasi.js');

const WEB = path.resolve(__dirname, '..');
const REPO = path.resolve(WEB, '..', '..');
const OUT = path.join(WEB, 'out');
const SHOTS = process.env.WEB_SHOTS || path.join(OUT, 'shots');
const GAME = 'chimera_scrapyard';

function copyServed() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-dev-'));
  for (const rel of [...SHARED_ROOTS, path.join('games', GAME)]) {
    fs.cpSync(path.join(REPO, rel), path.join(dir, rel), { recursive: true });
  }
  return dir;
}

async function canvasHash(page) {
  return page.evaluate(() => {
    const d = document.getElementById('screen').getContext('2d').getImageData(0, 0, 640, 480).data;
    let h = 2166136261;
    for (let i = 0; i < d.length; i++) h = Math.imul(h ^ d[i], 16777619) >>> 0;
    return h;
  });
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const root = copyServed();
  const server = createServer({ wasm: path.join(OUT, 'web-host-browser.wasm'), root });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const report = {};
  try {
    // ---- live reload, on a phone profile ----
    const { defaultBrowserType, ...phone } = devices['Pixel 7'];
    const ctx = await browser.newContext({ ...phone, acceptDownloads: true });
    const page = await ctx.newPage();
    const logs = [];
    page.on('console', (m) => logs.push(m.text()));
    await page.goto(`${base}/?game=${GAME}&seed=7&autostart=1&dev=1`);
    await page.waitForFunction(() => window.__harness.frames >= 1, null, { timeout: 30000 });
    await page.waitForTimeout(300);
    const before = await canvasHash(page);
    await page.screenshot({ path: path.join(SHOTS, 'dev-before-edit.png') });
    // One line of the screen script: the prompt the title screen shows.
    const ui = path.join(root, 'hosts', 'miyoo', 'screens', GAME + '.lua');
    const text = fs.readFileSync(ui, 'utf8');
    const line = text.split('\n').find((l) => /^local TITLE_PROMPT = "/.test(l));
    assert(line, 'TITLE_PROMPT line not found in the screen script');
    fs.writeFileSync(ui, text.replace(line, 'local TITLE_PROMPT = "LIVE RELOAD WORKS"'));
    const t0 = Date.now();
    await page.waitForFunction(() => window.__harness.reloads >= 1, null, { timeout: 15000 });
    await page.waitForFunction(() => window.__harness.frames >= 2, null, { timeout: 15000 });
    await page.waitForTimeout(300);
    const after = await canvasHash(page);
    report.reload_ms = Date.now() - t0;
    report.reload_logged = logs.some((l) => l.includes('reload ok'));
    report.frame_changed = before !== after;
    await page.screenshot({ path: path.join(SHOTS, 'dev-after-edit.png') });
    assert(report.reload_logged, 'host did not log "reload ok": ' + logs.filter((l) => /reload/.test(l)).join(' | '));
    assert(report.frame_changed, 'page did not change after the edit');

    // ---- save export -> PC-equivalent host -> import ----
    await page.tap('#btn-a');
    await page.waitForTimeout(400);
    const downloads = [];
    page.on('download', (d) => downloads.push(d));
    const names = await page.evaluate(() => window.__harnessTools.exportSaves());
    await page.waitForTimeout(800);
    assert(names.length > 0, 'no saves to export');
    const saveDir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-saves-'));
    fs.mkdirSync(path.join(saveDir, GAME));
    for (const d of downloads) await d.saveAs(path.join(saveDir, GAME, d.suggestedFilename()));
    report.exported = fs.readdirSync(path.join(saveDir, GAME)).sort();
    const stored = await page.evaluate((g) => {
      const out = {};
      for (const k of Object.keys(localStorage)) if (k.startsWith('rfd-web-harness:save:' + g + '/')) out[k.split('/').pop()] = localStorage.getItem(k);
      return out;
    }, GAME);
    for (const name of report.exported) {
      assert.strictEqual(fs.readFileSync(path.join(saveDir, GAME, name)).toString('base64'), stored[name], name + ' bytes differ');
    }
    // The step-1 WASI command is the PC host's build of host-core (pixel-identical).
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'web-pc-'));
    const origLog = console.log;
    const lines = [];
    console.log = (...a) => lines.push(a.join(' '));
    let code;
    try {
      code = await runWasi(path.join(OUT, 'web-host.wasm'), ['--root', '/repo', '--headless', '--seed', '7', '--script', 'confirm', '--saves', '/saves', '--frames', '/work/f'],
        { preopens: { '/repo': root, '/work': work, '/saves': saveDir } });
    } finally {
      console.log = origLog;
    }
    report.pc_host_exit = code;
    report.pc_host_complaints = lines.filter((l) => /not read|damaged|error/i.test(l));
    assert.strictEqual(code, 0);
    assert.strictEqual(report.pc_host_complaints.length, 0);

    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page2 = await ctx2.newPage();
    await page2.goto(`${base}/?game=${GAME}&seed=7`);
    await page2.waitForFunction(() => window.__harness.ready, null, { timeout: 30000 });
    await page2.setInputFiles('#import-saves', report.exported.map((n) => path.join(saveDir, GAME, n)));
    await page2.waitForTimeout(500);
    const imported = await page2.evaluate((g) => Object.keys(localStorage).filter((k) => k.startsWith('rfd-web-harness:save:' + g + '/')).map((k) => k.split('/').pop()).sort(), GAME);
    report.imported = imported;
    assert.deepStrictEqual(imported, report.exported);
    await page2.screenshot({ path: path.join(SHOTS, 'dev-import-desktop.png') });
    await ctx2.close();
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
  console.log(JSON.stringify(report));
  console.log('dev check: live reload and save export/import passed');
}

main().catch((e) => { console.error(e && e.message || e); process.exitCode = 1; });
