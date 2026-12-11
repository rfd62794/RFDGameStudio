// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
type StreamState = 'off-stream' | 'on-stream';

const STREAM_DURATION_SECONDS = 60;

let state: StreamState = 'off-stream';
let secondsRemaining = STREAM_DURATION_SECONDS;
let countdownId: number | undefined;
let deadlineMs = 0;

function offStreamUi(): HTMLElement {
  return document.getElementById('off-stream-ui') as HTMLElement;
}

function onStreamUi(): HTMLElement {
  return document.getElementById('on-stream-ui') as HTMLElement;
}

function timerDisplay(): HTMLElement {
  return document.getElementById('stream-timer') as HTMLElement;
}

function renderState(): void {
  offStreamUi().classList.toggle('hidden', state === 'on-stream');
  onStreamUi().classList.toggle('hidden', state === 'off-stream');
}

function renderTimer(): void {
  timerDisplay().textContent = String(secondsRemaining);
}

function stopCountdown(): void {
  if (countdownId !== undefined) {
    window.clearInterval(countdownId);
    countdownId = undefined;
  }
}

function endStream(): void {
  stopCountdown();
  state = 'off-stream';
  renderState();
}

function tick(): void {
  // Derive the remaining time from a wall-clock deadline so throttled timers
  // (background tabs, mobile browsers) cannot stretch the 60-second stream.
  secondsRemaining = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
  renderTimer();
  if (secondsRemaining <= 0) {
    endStream();
  }
}

function goLive(): void {
  if (state === 'on-stream') {
    return;
  }
  stopCountdown();
  secondsRemaining = STREAM_DURATION_SECONDS;
  deadlineMs = Date.now() + STREAM_DURATION_SECONDS * 1000;
  state = 'on-stream';
  renderState();
  renderTimer();
  countdownId = window.setInterval(tick, 1000);
}

function init(): void {
  document.getElementById('go-live-button')?.addEventListener('click', goLive);
  document.getElementById('end-stream-button')?.addEventListener('click', endStream);
  renderState();
  renderTimer();
}

init();
