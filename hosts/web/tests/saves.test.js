#!/usr/bin/env node
// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Save-storage check for the web harness page (ADR-035 steps 2 and 3), in
// headless Chromium. Browser storage can be damaged, full, or hold a save the
// host has set aside; none of that may stop play or lose a save:
//  - a stored save survives a reload byte for byte and is handed to the host;
//  - a stored value that is not base64 is ignored and the game still starts;
//  - when localStorage refuses writes (quota), play goes on drawing frames;
//  - a damaged run save is dropped once the host sets it aside, while the
//    host's <kind>.save.bad copy is kept and comes back on reload;
//  - after a quit, an imported save is exported again unchanged.
//
//   node hosts/web/tests/saves.test.js   (after scripts/build-browser.sh)

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { chromium } = require('playwright');
const { createServer } = require('../scripts/serve.js');

const WEB = path.resolve(__dirname, '..');
const REPO = path.resolve(WEB, '..', '..');
const OUT = path.join(WEB, 'out');
const GAME = 'chimera_scrapyard';
const PREFIX = 'rfd-web-harness:save:' + GAME + '/';
const SAVED = path.join(REPO, 'hosts', 'miyoo', 'tests', 'saved_runs');

async function main() {
  const server = createServer({ wasm: path.join(OUT, 'web-host-browser.wasm') });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  const report = {};
  const url = (extra = '') => base + '/?game=' + GAME + '&seed=7' + extra;

  const open = async (init) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    return { ctx, page, errors };
  };
  const stored = (page) => page.evaluate((P) => {
    const out = {};
    for (const k of Object.keys(localStorage)) if (k.startsWith(P)) out[k.slice(P.length)] = localStorage.getItem(k);
    return out;
  }, PREFIX);
  const frames = (page) => page.evaluate(() => window.__harness.frames);
  const press = async (page, sel, n = 1) => { for (let i = 0; i < n; i++) { await page.click(sel); await page.waitForTimeout(500); } };
  const firstFrame = (page) => page.waitForFunction(() => window.__harness && (window.__harness.frames >= 1 || window.__harness.lastError), null, { timeout: 30000 });

  try {
    // 1. A stored save survives a reload byte for byte.
    {
      const { ctx, page } = await open();
      await page.goto(url('&autostart=1'));
      await firstFrame(page);
      await press(page, '#btn-a', 2);
      const before = await stored(page);
      assert(Object.keys(before).length > 0, 'the host wrote no save');
      await page.reload();
      await firstFrame(page);
      await page.waitForTimeout(300);
      const after = await stored(page);
      for (const [name, text] of Object.entries(before)) assert.strictEqual(after[name], text, name + ' changed across reload');
      report.reload_kept_bytes = Object.keys(before).sort();
      await ctx.close();
    }

    // 2. A stored value that is not base64 is ignored; the game still starts.
    {
      const { ctx, page } = await open();
      await page.goto(url());
      await page.evaluate((P) => localStorage.setItem(P + 'run.save', '!!!not base64!!!'), PREFIX);
      await page.goto(url('&autostart=1'));
      await firstFrame(page);
      await page.waitForTimeout(300);
      report.corrupt_frames = await frames(page);
      report.corrupt_error = await page.evaluate(() => window.__harness.lastError);
      assert(report.corrupt_frames >= 1, 'corrupt stored save stopped the first frame');
      assert.strictEqual(report.corrupt_error, '');
      await ctx.close();
    }

    // 3. Storage refusing writes does not stop play.
    {
      const { ctx, page } = await open(() => {
        const orig = Storage.prototype.setItem;
        window.__quota = false;
        Storage.prototype.setItem = function (k, v) {
          if (window.__quota && String(k).startsWith('rfd-web-harness:save:')) throw new DOMException('quota', 'QuotaExceededError');
          return orig.call(this, k, v);
        };
      });
      await page.goto(url('&autostart=1'));
      await firstFrame(page);
      await page.evaluate(() => { window.__quota = true; });
      const before = await frames(page);
      await press(page, '#btn-a', 2);
      report.quota_frames = [before, await frames(page)];
      report.quota_playing = await page.evaluate(() => window.__harness.playing);
      report.quota_warning = await page.evaluate(() => window.__harness.storageWarning);
      assert(report.quota_frames[1] > before, 'play stopped when storage refused writes');
      assert(report.quota_playing, 'game stopped playing when storage refused writes');
      assert(/QuotaExceededError/.test(report.quota_warning), 'storage failure was not noted');
      await ctx.close();
    }

    // 4. A damaged run save the host sets aside does not come back on reload.
    {
      const { ctx, page } = await open();
      const record = fs.readFileSync(path.join(SAVED, 'seed-7', GAME, 'record.save')).toString('base64');
      const broken = Buffer.from('{"magic":"rfdsave","payload":"broken').toString('base64');
      await page.goto(url());
      await page.evaluate(([P, record, broken]) => {
        localStorage.setItem(P + 'record.save', record);
        localStorage.setItem(P + 'run.save', broken);
      }, [PREFIX, record, broken]);
      await page.goto(url('&autostart=1'));
      await firstFrame(page);
      await press(page, '#btn-a'); // PRESS START -> title, which reports the broken save
      await press(page, '.down');
      await press(page, '#btn-a'); // Continue -> the run save proves damaged and is set aside
      await page.waitForTimeout(500);
      const after = await stored(page);
      await page.reload();
      await firstFrame(page);
      await page.waitForTimeout(500);
      const reloaded = await stored(page);
      report.damaged_after_continue = Object.keys(after).sort();
      report.damaged_after_reload = Object.keys(reloaded).sort();
      assert(!('run.save' in after), 'damaged run.save still stored after the host set it aside');
      assert(!('run.save' in reloaded), 'damaged run.save came back on reload');
      assert('run.save.bad' in after, 'set-aside run.save.bad was not kept');
      assert('run.save.bad' in reloaded, 'run.save.bad did not survive reload');
      assert('record.save' in reloaded, 'record.save was lost');
      await ctx.close();
    }

    // 5. After a quit, an imported save is exported again unchanged.
    {
      const { ctx, page } = await open();
      await page.goto(url('&autostart=1&dev=1'));
      await firstFrame(page);
      await press(page, '#btn-a', 2);
      await press(page, '#btn-menu');
      await press(page, '.down', 2);
      await press(page, '#btn-a'); // pause menu: Quit
      assert.strictEqual(await page.evaluate(() => window.__harness.quits), 1, 'did not reach the start panel');
      const imported = fs.readFileSync(path.join(SAVED, 'seed-151', GAME, 'record.save'));
      const file = path.join(OUT, 'import-record.save');
      fs.mkdirSync(OUT, { recursive: true });
      const tmp = path.join(path.dirname(file), 'record.save');
      fs.writeFileSync(tmp, imported);
      await page.setInputFiles('#import-saves', [tmp]);
      await page.waitForTimeout(600);
      assert.strictEqual((await stored(page))['record.save'], imported.toString('base64'), 'import did not store the file');
      const downloads = [];
      page.on('download', (d) => downloads.push(d));
      await page.evaluate(() => window.__harnessTools.exportSaves());
      await page.waitForTimeout(800);
      const rec = downloads.find((d) => d.suggestedFilename() === 'record.save');
      assert(rec, 'record.save was not exported');
      const exported = fs.readFileSync(await rec.path());
      report.export_after_import_same = exported.equals(imported);
      assert(report.export_after_import_same, 'export after quit overwrote the imported save');
      assert.strictEqual((await stored(page))['record.save'], imported.toString('base64'), 'export changed the stored import');
      fs.rmSync(tmp, { force: true });
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(JSON.stringify(report));
  console.log('saves check: corrupt, full, set-aside and imported saves handled');
}

main().catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });
