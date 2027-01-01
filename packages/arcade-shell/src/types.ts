// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)

export type ArcadeProgress = {
  plays: number;
  bestScore: number;
  unlocks: string[];
  progress: Record<string, number>;
};

export type ArcadePrefs = {
  volume: number;
  scanlines: boolean;
  pauseKey: string;
  confirmKey: string;
};

export type ArcadeShellOptions = {
  gameId: string;
  title: string;
  lcdScanlines?: boolean;
  enableOffline?: boolean;
};
