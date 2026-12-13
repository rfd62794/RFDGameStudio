// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Manifest discovery: a Studio game enrolls by adding ts/src/games/<gameId>/studio-ui.ts (or examples/<name>/src/studio-ui.ts for example apps) that exports STUDIO_UI.
// No registry to edit, so enrollment PRs never conflict with each other. GameShell looks the manifest up by its gameId.
import type { StudioUiManifest } from './enroll';

type Mod = { STUDIO_UI?: StudioUiManifest };
const mods = import.meta.glob<Mod>(['../games/*/studio-ui.ts', '../../../examples/*/src/studio-ui.ts'], { eager: true });

const byId: Record<string, StudioUiManifest> = {};
for (const m of Object.values(mods)) if (m.STUDIO_UI) byId[m.STUDIO_UI.gameId] = m.STUDIO_UI;

/** the enrolled manifest for a registry game id, if the game has one */
export function manifestFor(gameId: string | undefined): StudioUiManifest | undefined {
  return gameId ? byId[gameId] : undefined;
}

export function enrolledGameIds(): string[] {
  return Object.keys(byId).sort();
}
