// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const MARKUP = `
  <div id="off-stream-ui"></div>
  <div id="on-stream-ui" class="hidden">
    <span id="stream-timer">60</span>
  </div>
  <button id="go-live-button"></button>
  <button id="end-stream-button"></button>
`;

async function loadController(): Promise<void> {
  document.body.innerHTML = MARKUP;
  vi.resetModules();
  await import('../../examples/break-streamer/src/main');
}

const offStream = () => document.getElementById('off-stream-ui') as HTMLElement;
const onStream = () => document.getElementById('on-stream-ui') as HTMLElement;
const timer = () => document.getElementById('stream-timer') as HTMLElement;
const goLiveButton = () => document.getElementById('go-live-button') as HTMLElement;
const endStreamButton = () => document.getElementById('end-stream-button') as HTMLElement;

describe('break-streamer FSM', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('starts off-stream: back office visible, overlay hidden', async () => {
    await loadController();
    expect(offStream().classList.contains('hidden')).toBe(false);
    expect(onStream().classList.contains('hidden')).toBe(true);
  });

  it('the .hidden class really hides a screen once the real stylesheet applies', async () => {
    await loadController();
    const style = document.createElement('style');
    style.textContent = readFileSync(
      resolve(process.cwd(), '../examples/break-streamer/src/style.css'),
      'utf8',
    );
    document.head.appendChild(style);
    try {
      expect(getComputedStyle(offStream()).display).not.toBe('none');
      expect(getComputedStyle(onStream()).display).toBe('none');
      goLiveButton().click();
      expect(getComputedStyle(offStream()).display).toBe('none');
      expect(getComputedStyle(onStream()).display).not.toBe('none');
    } finally {
      style.remove();
    }
  });

  it('GO LIVE hides the back office and reveals the stream overlay', async () => {
    await loadController();
    goLiveButton().click();
    expect(offStream().classList.contains('hidden')).toBe(true);
    expect(onStream().classList.contains('hidden')).toBe(false);
    expect(timer().textContent).toBe('60');
  });

  it('counts down once per second while live', async () => {
    vi.useFakeTimers();
    await loadController();
    goLiveButton().click();
    vi.advanceTimersByTime(1000);
    expect(timer().textContent).toBe('59');
    vi.advanceTimersByTime(9000);
    expect(timer().textContent).toBe('50');
    expect(onStream().classList.contains('hidden')).toBe(false);
  });

  it('returns to the back office when the 60-second timer expires', async () => {
    vi.useFakeTimers();
    await loadController();
    goLiveButton().click();
    vi.advanceTimersByTime(60000);
    expect(onStream().classList.contains('hidden')).toBe(true);
    expect(offStream().classList.contains('hidden')).toBe(false);
  });

  it('END STREAM returns to the back office before the timer expires', async () => {
    vi.useFakeTimers();
    await loadController();
    goLiveButton().click();
    vi.advanceTimersByTime(5000);
    endStreamButton().click();
    expect(onStream().classList.contains('hidden')).toBe(true);
    expect(offStream().classList.contains('hidden')).toBe(false);
    vi.advanceTimersByTime(60000);
    expect(offStream().classList.contains('hidden')).toBe(false);
  });

  it('a second GO LIVE restarts the 60-second timer cleanly', async () => {
    vi.useFakeTimers();
    await loadController();
    goLiveButton().click();
    vi.advanceTimersByTime(30000);
    endStreamButton().click();
    goLiveButton().click();
    expect(timer().textContent).toBe('60');
    vi.advanceTimersByTime(60000);
    expect(offStream().classList.contains('hidden')).toBe(false);
  });
});
