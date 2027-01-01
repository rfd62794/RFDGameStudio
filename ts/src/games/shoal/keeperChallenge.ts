// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Shoal keeper challenge: keep fish alive and restore algae beds for three minutes.

export const KEEPER_SECONDS = 180;
export const KEEPER_SEED = 1803;
export const TWIN_HREF = 'https://games.rfditservices.com/games/shoal/';

export interface KeeperSnapshot {
  fish: number;
  algae: number;
  algaeStart: number;
  elapsed: number;
}

export interface KeeperResult {
  ended: boolean;
  won: boolean;
  score: number;
  reason: 'time' | 'collapse' | 'running';
}

export function keeperScore(fish: number, algae: number, algaeStart: number): number {
  const restored = Math.max(0, algae - algaeStart);
  return Math.max(0, fish) * 10 + Math.max(0, algae) * 15 + restored * 25;
}

export function evaluateKeeper(snap: KeeperSnapshot): KeeperResult {
  const score = keeperScore(snap.fish, snap.algae, snap.algaeStart);
  if (snap.fish <= 0) return { ended: true, won: false, score, reason: 'collapse' };
  if (snap.elapsed >= KEEPER_SECONDS) {
    const restored = snap.algae >= snap.algaeStart;
    return { ended: true, won: snap.fish > 0 && restored, score, reason: 'time' };
  }
  return { ended: false, won: false, score, reason: 'running' };
}

/** Headless clock used by the deterministic ending test. */
export function runKeeperClock(seconds: number, fishAt: (t: number) => number, algaeAt: (t: number) => number, algaeStart: number): KeeperResult {
  let last = evaluateKeeper({ fish: fishAt(0), algae: algaeAt(0), algaeStart, elapsed: 0 });
  for (let t = 1; t <= seconds; t++) {
    last = evaluateKeeper({ fish: fishAt(t), algae: algaeAt(t), algaeStart, elapsed: t });
    if (last.ended) return last;
  }
  return last;
}
