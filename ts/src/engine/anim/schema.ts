// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import yaml from 'js-yaml';
import {
  CHANNELS, PROFILES, isValidRole,
  type Clip, type ClipSet, type Rig, type Profile, type Keyframe, type Wave,
} from './types';

const EASES = ['linear', 'in', 'out', 'inOut', 'hold', 'overshoot'];

export class AnimSchemaError extends Error {
  constructor(public readonly problems: string[]) {
    super(`animation schema: ${problems.join('; ')}`);
    this.name = 'AnimSchemaError';
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function checkClip(raw: unknown): string[] {
  const p: string[] = [];
  if (!isObj(raw)) return ['clip must be a mapping'];
  const name = typeof raw.clip === 'string' ? raw.clip : '';
  if (!name) p.push('clip: name required');
  const at = name || '?';
  if (!isNum(raw.duration) || raw.duration <= 0) p.push(`${at}: duration must be > 0`);
  if (typeof raw.loop !== 'boolean') p.push(`${at}: loop must be boolean`);
  if (raw.tracks !== undefined) {
    if (!isObj(raw.tracks)) p.push(`${at}: tracks must be a mapping`);
    else for (const [role, kfs] of Object.entries(raw.tracks)) {
      if (!isValidRole(role)) p.push(`${at}: unknown role '${role}'`);
      if (!Array.isArray(kfs) || kfs.length === 0) { p.push(`${at}.${role}: keyframes required`); continue; }
      let last = -1;
      for (const k of kfs as unknown[]) {
        if (!isObj(k) || !isNum(k.t) || k.t < 0 || k.t > 1) { p.push(`${at}.${role}: keyframe t must be 0..1`); continue; }
        if (k.t < last) p.push(`${at}.${role}: keyframes must be sorted by t`);
        last = k.t;
        if (k.ease !== undefined && !EASES.includes(k.ease as string)) p.push(`${at}.${role}: bad ease '${String(k.ease)}'`);
        for (const [key, val] of Object.entries(k)) {
          if (key === 't' || key === 'ease') continue;
          if (!(CHANNELS as readonly string[]).includes(key)) p.push(`${at}.${role}: unknown channel '${key}'`);
          else if (!isNum(val)) p.push(`${at}.${role}.${key}: must be a number`);
        }
      }
    }
  }
  if (raw.waves !== undefined) {
    if (!isObj(raw.waves)) p.push(`${at}: waves must be a mapping`);
    else for (const [role, ws] of Object.entries(raw.waves)) {
      if (!isValidRole(role)) p.push(`${at}: unknown wave role '${role}'`);
      if (!isObj(ws)) { p.push(`${at}.${role}: wave set must be a mapping`); continue; }
      for (const [ch, w] of Object.entries(ws)) {
        if (!(CHANNELS as readonly string[]).includes(ch)) { p.push(`${at}.${role}: unknown channel '${ch}'`); continue; }
        if (!isObj(w) || !isNum(w.amp) || !isNum(w.cycles)) p.push(`${at}.${role}.${ch}: amp and cycles required`);
        else if (raw.loop === true && !Number.isInteger(w.cycles)) p.push(`${at}.${role}.${ch}: looping clips need whole cycles`);
      }
    }
  }
  if (raw.events !== undefined) {
    if (!Array.isArray(raw.events)) p.push(`${at}: events must be a list`);
    else for (const e of raw.events as unknown[]) {
      if (!isObj(e) || !isNum(e.t) || e.t < 0 || e.t > 1 || typeof e.name !== 'string') p.push(`${at}: bad event`);
    }
  }
  return p;
}

export function parseClip(raw: unknown): Clip {
  const problems = checkClip(raw);
  if (problems.length) throw new AnimSchemaError(problems);
  const c = raw as Clip;
  return {
    ...c,
    tracks: c.tracks as Record<string, Keyframe[]> | undefined,
    waves: c.waves as Record<string, Record<string, Wave>> | undefined,
  } as Clip;
}

export function loadClipYaml(text: string): Clip {
  return parseClip(yaml.load(text));
}

export function checkRig(raw: unknown): string[] {
  const p: string[] = [];
  if (!isObj(raw)) return ['rig must be a mapping'];
  if (typeof raw.id !== 'string' || !raw.id) p.push('rig: id required');
  if (!PROFILES.includes(raw.profile as Profile)) p.push(`rig: unknown profile '${String(raw.profile)}'`);
  const box = raw.box;
  if (!isObj(box) || !isNum(box.w) || !isNum(box.h) || box.w <= 0 || box.h <= 0) p.push('rig: box {w,h} required');
  if (!Array.isArray(raw.joints) || raw.joints.length === 0) return [...p, 'rig: joints required'];
  const seen = new Set<string>();
  const roles = new Set<string>();
  for (const j of raw.joints as unknown[]) {
    if (!isObj(j) || typeof j.id !== 'string' || typeof j.role !== 'string') { p.push('rig: joint needs id and role'); continue; }
    if (seen.has(j.id)) p.push(`rig: duplicate joint '${j.id}'`);
    if (!isValidRole(j.role)) p.push(`rig: unknown role '${j.role}'`);
    if (roles.has(j.role)) p.push(`rig: role '${j.role}' used twice`);
    roles.add(j.role);
    if (j.parent !== null && (typeof j.parent !== 'string' || !seen.has(j.parent))) p.push(`rig: joint '${j.id}' parent must be listed before it`);
    if (!isObj(j.pivot) || !isNum(j.pivot.x) || !isNum(j.pivot.y)) p.push(`rig: joint '${j.id}' pivot {x,y} required`);
    seen.add(j.id);
  }
  return p;
}

export function parseRig(raw: unknown): Rig {
  const problems = checkRig(raw);
  if (problems.length) throw new AnimSchemaError(problems);
  return raw as Rig;
}

export function loadRigYaml(text: string): Rig {
  return parseRig(yaml.load(text));
}

export function loadSetYaml(profile: Profile, text: string): ClipSet {
  const doc = yaml.load(text);
  const list = Array.isArray(doc) ? doc : isObj(doc) && Array.isArray(doc.clips) ? doc.clips : null;
  if (!list) throw new AnimSchemaError(['set: expected a list of clips']);
  const clips: Record<string, Clip> = {};
  for (const c of list) {
    const clip = parseClip(c);
    clips[clip.clip.split('/').pop() as string] = clip;
  }
  const aliases = isObj(doc) && isObj(doc.aliases) ? (doc.aliases as Record<string, string>) : undefined;
  return { profile, clips, aliases };
}

export function resolveClip(set: ClipSet, name: string): Clip | undefined {
  const seen = new Set<string>();
  let n = name;
  while (!set.clips[n] && set.aliases?.[n] && !seen.has(n)) { seen.add(n); n = set.aliases[n]; }
  return set.clips[n];
}
