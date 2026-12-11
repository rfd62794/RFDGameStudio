// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
export * from './types';
export { PALETTE, resolveColour } from './palette';
export { evaluate, countFor, layerEnd, layerStart, primBounds, unionRect, maxFlashesPerSecond, FlashGovernor } from './evaluate';
export { EFFECTS, REQUIRED_EFFECTS, getEffect, parseEffects } from './registry';
export { bake, unbakeFrame, OP, type BakedEffect, type BakedFrame } from './bake';
export { drawPrims, type Canvas2DLike } from './canvasRenderer';
export { primsToSvg } from './svgRenderer';
export { standInContext, standInSvg, VIEW } from './standIn';
