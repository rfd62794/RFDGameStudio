// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import yaml from 'js-yaml';
import movesRaw from './data/moves.yaml?raw';
import skillsRaw from './data/skills.yaml?raw';
import eventsRaw from './data/events.yaml?raw';
import { EffectFileSchema, type Effect } from './types';
import { layerEnd, layerStart } from './evaluate';

export const REQUIRED_EFFECTS = [
  'move/headbutt', 'move/target_lock', 'move/brace', 'move/rake', 'move/piston_slam', 'move/pinch',
  'move/hold', 'move/kick', 'move/stomp', 'move/dash', 'move/ram', 'move/chest_guard', 'move/chest_repair',
  'skill/patch', 'skill/overclock',
  'event/hit', 'event/glancing', 'event/miss', 'event/part_damage', 'event/core_damage',
  'event/part_destroyed', 'event/core_exposed', 'event/status_applied', 'event/faint', 'event/victory',
] as const;

export function parseEffects(raw: string): Effect[] {
  return EffectFileSchema.parse(yaml.load(raw)).effects;
}

function checkTimes(effect: Effect): void {
  for (const layer of effect.layers) {
    if (layerStart(effect, { anchors: undefined } as never, layer) < 0) {
      throw new Error(`fx: ${effect.effect} has a ${layer.type} layer starting before 0s`);
    }
    const end = layerEnd(effect, layer);
    if (end > effect.duration + 1e-9) {
      throw new Error(`fx: ${effect.effect} has a ${layer.type} layer ending at ${end}s, after duration ${effect.duration}s`);
    }
  }
}

function load(): Map<string, Effect> {
  const map = new Map<string, Effect>();
  for (const raw of [movesRaw, skillsRaw, eventsRaw]) {
    for (const e of parseEffects(raw)) {
      if (map.has(e.effect)) throw new Error(`fx: duplicate effect ${e.effect}`);
      checkTimes(e);
      map.set(e.effect, e);
    }
  }
  return map;
}

export const EFFECTS: ReadonlyMap<string, Effect> = load();

export function getEffect(id: string): Effect {
  const e = EFFECTS.get(id);
  if (!e) throw new Error(`fx: unknown effect "${id}"`);
  return e;
}
