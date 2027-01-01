// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Two-colony contest: first nest to 100 ants wins.

export const CONTEST_GOAL = 100;
export const CONTEST_SEED = 42;
export const CONTEST_TICK_CAP = 20000;

export interface ContestSnapshot {
  playerAnts: number;
  rivalAnts: number;
  ticks: number;
}

export interface ContestResult {
  ended: boolean;
  winner: 'player' | 'rival' | 'draw' | null;
  playerAnts: number;
  rivalAnts: number;
  ticks: number;
}

export function evaluateContest(snap: ContestSnapshot): ContestResult {
  const playerHit = snap.playerAnts >= CONTEST_GOAL;
  const rivalHit = snap.rivalAnts >= CONTEST_GOAL;
  if (playerHit && rivalHit) {
    const winner = snap.playerAnts === snap.rivalAnts ? 'draw' : snap.playerAnts > snap.rivalAnts ? 'player' : 'rival';
    return { ended: true, winner, playerAnts: snap.playerAnts, rivalAnts: snap.rivalAnts, ticks: snap.ticks };
  }
  if (playerHit) return { ended: true, winner: 'player', playerAnts: snap.playerAnts, rivalAnts: snap.rivalAnts, ticks: snap.ticks };
  if (rivalHit) return { ended: true, winner: 'rival', playerAnts: snap.playerAnts, rivalAnts: snap.rivalAnts, ticks: snap.ticks };
  if (snap.ticks >= CONTEST_TICK_CAP) {
    const winner = snap.playerAnts === snap.rivalAnts ? 'draw' : snap.playerAnts > snap.rivalAnts ? 'player' : 'rival';
    return { ended: true, winner, playerAnts: snap.playerAnts, rivalAnts: snap.rivalAnts, ticks: snap.ticks };
  }
  return { ended: false, winner: null, playerAnts: snap.playerAnts, rivalAnts: snap.rivalAnts, ticks: snap.ticks };
}
