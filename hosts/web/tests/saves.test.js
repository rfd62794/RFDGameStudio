#!/usr/bin/env node
// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Save handling in page/harness.js, run in Node: the real page script, with the
// DOM, fetch, the WASI shim and the wasm module stubbed. No browser or build.
//  - a corrupt stored save does not block startup, and is not thrown away;
//  - a full storage quota is reported and the game keeps playing;
//  - a save the host deletes stays deleted after a restart;
//  - saves come back byte for byte.
//
//   node hosts/web/tests/saves.test.js

const assert = require('assert');
const { boot, until, PREFIX } = require('./fake-page.js');

const bytes = (...v) => new Uint8Array(v);
const b64 = (v) => Buffer.from(v).toString('base64');

async function corruptSave() {
  const page = await boot({ [PREFIX + 'bad.save']: '%%% not base64', [PREFIX + 'good.save']: b64(bytes(1, 2, 3)) });
  await page.h.begin();
  await until(() => page.h.state.frames > 0, 'first frame with a corrupt save');
  assert.deepStrictEqual([...page.saves().keys()], ['good.save']);
  page.h.press('select');
  await until(() => page.h.state.frames > 1, 'second frame');
  assert.strictEqual(page.store.get(PREFIX + 'bad.save'), '%%% not base64', 'the unreadable save was discarded');
  page.stop();
}

async function quota() {
  const page = await boot();
  await page.h.begin();
  await until(() => page.h.state.frames > 0, 'first frame');
  page.storage.full = true;
  page.write('a.save', bytes(9));
  page.h.press('select');
  await until(() => page.h.state.frames > 1, 'frame after a quota error');
  page.h.press('select');
  await until(() => page.h.state.frames > 2, 'input still handled after a quota error');
  assert(/save/i.test(page.h.state.lastError), 'the player was not told: ' + page.h.state.lastError);
  page.storage.full = false;
  page.h.press('select');
  await until(() => page.store.get(PREFIX + 'a.save') === b64(bytes(9)), 'save stored once there is room');
  await until(() => page.h.state.lastError === '', 'message cleared');
  page.stop();
}

async function refusedStore() {
  const page = await boot();
  page.storage.full = true;
  assert.strictEqual(page.h.storeSave('chimera_scrapyard', 'a.save', bytes(1)), false);
  assert(/save/i.test(page.h.state.lastError), 'the player was not told');
}

async function deletedSave() {
  const page = await boot({ [PREFIX + 'old.save']: b64(bytes(4)) });
  await page.h.begin();
  await until(() => page.h.state.frames > 0, 'first frame');
  page.saves().delete('old.save');
  page.h.press('select');
  await until(() => page.h.state.frames > 1, 'frame after delete');
  assert.strictEqual(page.store.has(PREFIX + 'old.save'), false, 'a deleted save would return on reload');
  page.stop();
}

async function damagedSaveKept() {
  const page = await boot({ [PREFIX + 'run.save']: b64(bytes(5, 5)) });
  await page.h.begin();
  await until(() => page.h.state.frames > 0, 'first frame');
  // What the host does with a save it cannot read: rename it to .save.bad.
  const setAside = () => {
    page.write('run.save.bad', page.saves().get('run.save').data);
    page.saves().delete('run.save');
  };
  page.storage.full = true;
  setAside();
  page.h.press('select');
  await until(() => page.h.state.frames > 1, 'frame after set aside');
  assert.strictEqual(page.store.get(PREFIX + 'run.save'), b64(bytes(5, 5)), 'dropped before .bad was stored');
  page.storage.full = false;
  page.h.press('select');
  await until(() => page.h.state.frames > 2, 'frame with room again');
  assert.strictEqual(page.store.get(PREFIX + 'run.save.bad'), b64(bytes(5, 5)), 'the damaged save was lost');
  assert.strictEqual(page.store.has(PREFIX + 'run.save'), false, 'the damaged save would return on reload');
  page.stop();
}

async function roundTrip() {
  const data = Uint8Array.from({ length: 70000 }, (_, i) => (i * 7) & 255);
  const first = await boot();
  await first.h.begin();
  await until(() => first.h.state.frames > 0, 'first frame');
  first.write('run.save', data);
  first.h.press('select');
  await until(() => first.h.state.frames > 1, 'frame after write');
  first.stop();
  const second = await boot(Object.fromEntries(first.store));
  await second.h.begin();
  await until(() => second.h.state.frames > 0, 'first frame after reload');
  assert(Buffer.from(second.saves().get('run.save').data).equals(Buffer.from(data)), 'restored bytes differ');
  assert.strictEqual(second.h.state.restored['run.save'], b64(data), 'state.restored does not show the restored save');
  second.stop();
}

async function main() {
  let failed = 0;
  for (const test of [corruptSave, quota, refusedStore, deletedSave, damagedSaveKept, roundTrip]) {
    try {
      await test();
      console.log('ok ' + test.name);
    } catch (e) {
      failed++;
      console.log(`FAIL ${test.name}: ${String((e && e.message) || e).split('\n')[0]}`);
    }
  }
  console.log(failed ? `saves check: ${failed} FAILED` : 'saves check: 6 passed');
  process.exit(failed ? 1 : 0);
}

main();
