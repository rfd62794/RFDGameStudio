// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal 3D step S3D-1 -- headless entry for the Shoal sim.
/**
 * Headless Shoal simulation entry point.
 *
 * This is the single file the headless bundle (vite.shoal-sim.config.ts) is built from.
 * It re-exports the production sim and its public types with NO behaviour change:
 * no DOM, no React, no canvas, no storage. Contract: docs/demos/shoal/SIM_EXPORT.md.
 */
export { createShoalSimulation } from './shoalSimulation';
export type { ShoalSimulation } from './shoalSimulation';
export type {
  RenderState,
  ShoalCreature,
  AlgaeCore,
  Nodule,
  FleshChunk,
  Stats,
  World,
  InputState,
  ToolMode,
} from '../types';

/** Version of the headless contract: initGame(seed, spawn), tickGame(dt, input), getState. */
export const SIM_API = 1;
