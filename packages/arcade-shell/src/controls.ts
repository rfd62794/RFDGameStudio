// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)

import { holder } from "../vendor/elderichor/ctl-scheme/src/index.mjs";

export const ARCADE_SCHEME_SPEC = {
  gestures: ["tap", "doubleTap", "twoFingerTap", "hold", "swipe"],
  actions: ["confirm", "pause", "action", "menu"],
  defaults: {
    bindings: {
      tap: "none",
      doubleTap: "action",
      twoFingerTap: "pause",
      hold: "menu",
      swipe: "none",
    },
    sensitivity: { turn: 1, pitch: 1, aim: 1 },
  },
};

export function schemeKey(gameId: string) {
  return `rfd:${gameId.replace(/-/g, "_")}:controls:v1`;
}

export function loadScheme(gameId: string, storage: Storage | null = typeof localStorage === "undefined" ? null : localStorage) {
  return holder(ARCADE_SCHEME_SPEC, schemeKey(gameId), storage);
}

export function bindGesture(gameId: string, gesture: string, action: string) {
  const h = loadScheme(gameId);
  const problems = h.bind(gesture, action);
  if (!problems.length) h.save();
  return { holder: h, problems };
}
