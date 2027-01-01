// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Pure shared House of Kings rules (tiers, reward multiplier, upgrade cost) with zero Firebase/network imports.

export const TASK_TIERS = {
  quick: { seconds: 90, kingdomContribution: 5, baseGold: 10 },
  standard: { seconds: 240, kingdomContribution: 15, baseGold: 30 },
  extended: { seconds: 480, kingdomContribution: 35, baseGold: 75 },
} as const;

export type TaskTierKey = keyof typeof TASK_TIERS;

export function multiplierForLevel(level: number): number {
  return 1 + level * 0.1; // +10% per level
}

export function costForLevel(level: number): number {
  return Math.floor(50 * Math.pow(1.15, level));
}
