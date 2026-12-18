#!/usr/bin/env node
// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Preload resilience and Play smoke test for the web harness page:
//  - fetchRepoFile retries transient network/5xx errors and fails fast on 404;
//  - loadRepo bounds concurrent fetches and stops workers on a fatal error;
//  - clicking Play (including rapid double-click) boots the game with zero 404s,
//    zero uncaught errors, and renders live non-blank frames on the canvas.
//
//   node hosts/web/tests/preload.test.js   (after scripts/build-browser.sh)

const path = require('path');
const assert = require('assert');
const { chromium } = require('playwright');
const { createServer } = require('../scripts/serve.js');

const WEB = path.resolve(__dirname, '..');
const OUT = path.join(WEB, 'out');
const GAME = 'chimera_scrapyard';

async function main() {
  const server = createServer({ wasm: path.join(OUT, 'web-host-browser.wasm') });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const pageErrors = [];
    const failedResponses = [];
    const requestFailures = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('response', (res) => {
      if (res.status() >= 400) failedResponses.push(`${res.status()} ${res.url()}`);
    });
    page.on('requestfailed', (req) => {
      requestFailures.push(`${req.url()} (${req.failure()?.errorText})`);
    });

    await page.goto(`${base}/?game=${GAME}&seed=7`);
    await page.waitForFunction(() => window.__harness && window.__harness.ready === true, null, { timeout: 30000 });

    // 1. Unit-level checks of fetchRepoFile retry & loadRepo bounded concurrency.
    const unitResult = await page.evaluate(async () => {
      const mod = await import('/page/harness.js');

      // 1a. Retries transient network errors (e.g. ERR_QUIC_PROTOCOL_ERROR) and 503, then succeeds.
      let netCalls = 0;
      const bytes1 = await mod.fetchRepoFile('transient.png', {
        retryBaseMs: 1,
        maxAttempts: 4,
        fetchImpl: async () => {
          netCalls++;
          if (netCalls === 1) throw new TypeError('Failed to fetch');
          if (netCalls === 2) return { ok: false, status: 503 };
          return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
        },
      });

      // 1b. Fails immediately on permanent 404 without retrying.
      let notFoundCalls = 0;
      let notFoundErr = '';
      try {
        await mod.fetchRepoFile('missing.png', {
          retryBaseMs: 1,
          maxAttempts: 4,
          fetchImpl: async () => {
            notFoundCalls++;
            return { ok: false, status: 404 };
          },
        });
      } catch (e) {
        notFoundErr = e.message;
      }

      // 1c. Bounded concurrency: never exceeds requested limit.
      let inFlight = 0;
      let maxInFlight = 0;
      const fakeManifest = {
        game: 'test',
        games: ['test'],
        files: Array.from({ length: 24 }, (_, i) => ({ path: `sprites/f${i}.png`, size: 1, mtime: 1 })),
      };
      await mod.loadRepo('test', {
        manifest: fakeManifest,
        concurrency: 6,
        fetchFile: async () => {
          inFlight++;
          if (inFlight > maxInFlight) maxInFlight = inFlight;
          await new Promise((r) => setTimeout(r, 5));
          inFlight--;
          return new Uint8Array([9]);
        },
      });

      // 1d. Fatal error aborts remaining queued files instead of firing all of them.
      let started = 0;
      let abortErr = '';
      try {
        await mod.loadRepo('test', {
          manifest: fakeManifest,
          concurrency: 4,
          fetchFile: async (p) => {
            started++;
            await new Promise((r) => setTimeout(r, 5));
            if (p === 'sprites/f0.png') throw new Error('sprites/f0.png: 404');
            return new Uint8Array([9]);
          },
        });
      } catch (e) {
        abortErr = e.message;
      }

      return {
        netCalls,
        bytesLen: bytes1.length,
        notFoundCalls,
        notFoundErr,
        maxInFlight,
        started,
        abortErr,
      };
    });

    assert.strictEqual(unitResult.netCalls, 3, 'should retry network + 503 and succeed on 3rd attempt');
    assert.strictEqual(unitResult.bytesLen, 3);
    assert.strictEqual(unitResult.notFoundCalls, 1, '404 must fail immediately without retrying');
    assert(unitResult.notFoundErr.includes('404'), `expected 404 error, got ${unitResult.notFoundErr}`);
    assert(unitResult.maxInFlight <= 6 && unitResult.maxInFlight >= 2, `expected concurrency 2..6, got ${unitResult.maxInFlight}`);
    assert(unitResult.started < 12, `expected early abort on fatal error, started ${unitResult.started}/24`);
    assert(unitResult.abortErr.includes('404'));

    // 2. Real Play click (rapid double-click) boots cleanly with zero 404s and live canvas pixels.
    await page.click('#play');
    await page.evaluate(() => document.getElementById('play').click());
    await page.waitForFunction(
      () => window.__harness && (window.__harness.frames >= 1 || window.__harness.lastError),
      null,
      { timeout: 30000 }
    );
    const playState = await page.evaluate(() => {
      const ctx2d = document.getElementById('screen').getContext('2d');
      const data = ctx2d.getImageData(0, 0, 640, 480).data;
      let nonBlack = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] || data[i + 1] || data[i + 2]) nonBlack++;
      }
      return {
        playing: window.__harness.playing,
        loading: window.__harness.loading,
        frames: window.__harness.frames,
        lastError: window.__harness.lastError,
        nonBlack,
      };
    });

    assert.strictEqual(playState.lastError, '', `unexpected harness error: ${playState.lastError}`);
    assert.strictEqual(playState.playing, true, 'game should be playing after clicking Play');
    assert.strictEqual(playState.loading, false, 'loading flag should clear after start');
    assert(playState.frames >= 1, `expected >=1 rendered frame, got ${playState.frames}`);
    assert(playState.nonBlack > 1000, `expected non-blank canvas, got ${playState.nonBlack} lit pixels`);
    assert.deepStrictEqual(pageErrors, [], `uncaught page errors: ${pageErrors.join('; ')}`);
    assert.deepStrictEqual(failedResponses, [], `HTTP >=400 responses: ${failedResponses.join('; ')}`);
    assert.deepStrictEqual(requestFailures, [], `failed requests: ${requestFailures.join('; ')}`);

    // Verify input advances frames.
    const beforeFrames = playState.frames;
    await page.click('#btn-a');
    await page.waitForFunction((n) => window.__harness.frames > n, beforeFrames, { timeout: 10000 });

    console.log(`preload check: retries ok, bounded concurrency (max=${unitResult.maxInFlight}), early abort (${unitResult.started}/24), Play booted (${playState.frames} frame, ${playState.nonBlack} lit px), 0 errors`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });
