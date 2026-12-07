// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Guest kingdom: a local, signed-out simulation of the House of Kings core loop for visitors who cannot or should not
// sign in (a phone in a meeting, a recruiter). It uses the same published rules as the server (TASK_TIERS,
// multiplierForLevel, costForLevel) but runs entirely in this tab: nothing is sent to Firebase or the API, and the
// state lives in sessionStorage only. Timers run 10x faster so a visitor sees a full expedition in under a minute.
import { TASK_TIERS, multiplierForLevel, costForLevel, type TaskTierKey } from '../services/api';

export const GUEST_SPEEDUP = 10;
export const GUEST_STORAGE_KEY = 'hok_guest_v1';
export const GUEST_ACTIONS_PER_DAY = 20;

export interface GuestState {
  gold: number;
  multiplierLevel: number;
  kingdomContribution: number;
  actionsRemaining: number;
  expeditions: number;
  task: { tier: TaskTierKey; startTime: number; duration: number } | null;
  log: string[];
}

export function newGuestState(): GuestState {
  // a small canned head start so the treasury and upgrade are visible on the first screen
  return { gold: 40, multiplierLevel: 0, kingdomContribution: 120, actionsRemaining: GUEST_ACTIONS_PER_DAY, expeditions: 0, task: null, log: ['Guest house founded. Progress stays in this tab.'] };
}

export function guestDuration(tier: TaskTierKey): number {
  return Math.max(3, Math.round(TASK_TIERS[tier].seconds / GUEST_SPEEDUP));
}

export function remainingSeconds(s: GuestState, now: number): number {
  if (!s.task) return 0;
  return Math.max(0, Math.ceil(s.task.startTime / 1000 + s.task.duration - now / 1000));
}

const push = (log: string[], line: string) => [line, ...log].slice(0, 6);

export function assign(s: GuestState, tier: TaskTierKey, now: number): GuestState {
  if (s.task) throw new Error('An expedition is already under way.');
  if (s.actionsRemaining <= 0) throw new Error('No actions left today.');
  const duration = guestDuration(tier);
  return { ...s, actionsRemaining: s.actionsRemaining - 1, task: { tier, startTime: now, duration }, log: push(s.log, `Sent a ${tier} expedition (${duration}s).`) };
}

export function collect(s: GuestState, now: number): { state: GuestState; gold: number; contribution: number } {
  if (!s.task) throw new Error('No expedition to collect.');
  const left = remainingSeconds(s, now);
  if (left > 0) throw new Error(`Not back yet: ${left}s remaining. The same check the server makes.`);
  const t = TASK_TIERS[s.task.tier];
  const gold = Math.floor(t.baseGold * multiplierForLevel(s.multiplierLevel));
  const contribution = t.kingdomContribution;
  return {
    gold,
    contribution,
    state: { ...s, gold: s.gold + gold, kingdomContribution: s.kingdomContribution + contribution, expeditions: s.expeditions + 1, task: null, log: push(s.log, `Expedition returned: +${gold} gold, +${contribution} to the kingdom.`) },
  };
}

export function buyMultiplier(s: GuestState): GuestState {
  const cost = costForLevel(s.multiplierLevel);
  if (s.gold < cost) throw new Error(`Needs ${cost} gold.`);
  const lvl = s.multiplierLevel + 1;
  return { ...s, gold: s.gold - cost, multiplierLevel: lvl, log: push(s.log, `Bought reward multiplier level ${lvl} for ${cost} gold (now x${multiplierForLevel(lvl).toFixed(1)}).`) };
}

export function loadGuest(store: Pick<Storage, 'getItem'> | null): GuestState {
  try {
    const raw = store?.getItem(GUEST_STORAGE_KEY);
    if (raw) return { ...newGuestState(), ...JSON.parse(raw) };
  } catch { /* corrupt or blocked storage: start fresh */ }
  return newGuestState();
}

export function saveGuest(store: Pick<Storage, 'setItem'> | null, s: GuestState): void {
  try { store?.setItem(GUEST_STORAGE_KEY, JSON.stringify(s)); } catch { /* storage blocked: keep in memory */ }
}

export function guestRequested(search: string): boolean {
  return new URLSearchParams(search).get('guest') === '1';
}
