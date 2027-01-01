// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)

import { Component, type ComponentType, type ErrorInfo, type ReactNode } from "react";
import { ArcadeShell } from "./ArcadeShell";
import type { ArcadeShellOptions } from "./types";

class ShellGuard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(_error: Error, _info: ErrorInfo) {
    /* the demo keeps running without the shell */
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function wrapWithArcadeShell<P extends object>(
  Game: ComponentType<P>,
  options: ArcadeShellOptions,
): ComponentType<P> {
  function Wrapped(props: P) {
    return (
      <ShellGuard fallback={<Game {...props} />}>
        <ArcadeShell {...options}>
          <Game {...props} />
        </ArcadeShell>
      </ShellGuard>
    );
  }
  Wrapped.displayName = `ArcadeShell(${options.gameId})`;
  return Wrapped;
}

export async function loadArcadeShellWrap(): Promise<typeof wrapWithArcadeShell | null> {
  try {
    return wrapWithArcadeShell;
  } catch {
    return null;
  }
}
