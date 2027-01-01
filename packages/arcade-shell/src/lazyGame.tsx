// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)

import React from "react";
import type { ArcadeShellOptions } from "./types";

type GameModule = { default: React.ComponentType<any> };

export function lazyArcadeComponent(
  loader: () => Promise<GameModule>,
  options: ArcadeShellOptions,
) {
  return React.lazy(async () => {
    const mod = await loader();
    try {
      const { wrapWithArcadeShell } = await import("./wrap");
      return { default: wrapWithArcadeShell(mod.default, options) };
    } catch {
      return mod;
    }
  });
}

export async function resolveArcadeApp<P>(
  App: React.ComponentType<P>,
  options: ArcadeShellOptions,
): Promise<React.ComponentType<P>> {
  try {
    const { wrapWithArcadeShell } = await import("./wrap");
    return wrapWithArcadeShell(App, options);
  } catch {
    return App;
  }
}
