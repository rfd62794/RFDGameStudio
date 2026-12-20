// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE DODGE (L2): the opt-in dodge, a quick flip to face the other way, so a player can slip away from a slower follower that has to
// turn around. Left or right: a fast 180 degree turn to that side. Up or down: a half loop that way, ending level, upright and facing the
// opposite way. The flip leaves with a short push along the new heading, a little to the side, and a hunter that was chasing close behind
// keeps its line, swims past and then has to turn round at a limited rate (see ai.ts). All the numbers are here, in one place. Pure maths: no
// randomness, no DOM, no clock. Without the `dodge` option nothing in this file runs and the core behaves as before (the golden vectors stay
// byte-identical).
import type { DodgeKind, DodgeTuning } from './types'

/**
 * STARTING VALUES from the controller (2026-12-20), NOT play-tested yet. Expect to retune.
 *   cost 25 stamina   a dash costs 30 and stamina refills at 20 per second (30 with Swift Fins): a dodge is a little cheaper than a dash
 *   cooldownS 1.5     about one flip per 1.5 s at most, so it is an escape move and not a way to steer
 *   durationS 0.35    long enough to read as a turn on a phone, short enough to be an escape (a dash lasts 0.42 s)
 * A dodge adds NO invulnerability: it only turns the player around and moves it out of the line.
 * The rest were tuned once against tools/shoal-dodge-report.ts (hunter 1.5 to 2.5 behind, near a wall, 2 s after, dodging over and over).
 */
export const DODGE: DodgeTuning = {
  cost: 25, cooldownS: 1.5, durationS: 0.35,
  // the flip swims at twice the top speed (a dash: 2.3 times): the player is carried about two units to the side before the hunter arrives
  flipSpeed: 2,
  // the exit: a 0.3 s push at 1.2 times the top speed, 0.5 rad (about 29 degrees) to the side of the turn
  push: { s: 0.3, boost: 1.2, angle: 0.5 },
  // a hunter in a chase within 4 units keeps its line for 0.9 s, then turns at most 0.9 rad/s for 1.5 s, and cannot be fooled again for 4 s
  hunters: { range: 4, commitS: 0.9, recoverS: 1.5, turnRate: 0.9, waryS: 4 },
}

export const DODGE_KINDS: readonly DodgeKind[] = ['left', 'right', 'up', 'down']
export const isDodgeKind = (v: unknown): v is DodgeKind => typeof v === 'string' && (DODGE_KINDS as readonly string[]).includes(v)

/** 0..1 -> 0..1, slow in and out */
export const dodgeEase = (t: number): number => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u) }

/** +1 for right and up, -1 for left and down (right = increasing yaw, up = increasing pitch) */
export const dodgeSign = (k: DodgeKind): 1 | -1 => (k === 'right' || k === 'up' ? 1 : -1)
export const isLoop = (k: DodgeKind): boolean => k === 'up' || k === 'down'

/** roll (radians) a renderer adds at progress t: a bank for a turn, a half roll over the top of a loop (so it ends upright) */
export function dodgeRoll(k: DodgeKind, t: number): number {
  const s = dodgeSign(k)
  if (!isLoop(k)) return s * 0.6 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)))
  return s * Math.PI * dodgeEase((Math.min(1, Math.max(0, t)) - 0.5) * 2)
}

/**
 * A dodge tuning must be sane: a NaN or negative number would make a flip that never ends or a dodge that pays the player. createGame
 * calls this for the `dodge` option (and only then) and throws a RangeError naming the field.
 */
export function checkDodgeTuning(t: DodgeTuning): void {
  const bad = (name: string, v: unknown, lo: number, hi: number, loOpen = false): void => {
    if (typeof v !== 'number' || !Number.isFinite(v) || (loOpen ? v <= lo : v < lo) || v > hi) throw new RangeError(`dodge.${name} must be a finite number ${loOpen ? '>' : '>='} ${lo} and <= ${hi} (got ${String(v)})`)
  }
  bad('cost', t?.cost, 0, 100); bad('cooldownS', t?.cooldownS, 0, 60); bad('durationS', t?.durationS, 0, 5, true)
  if (t.flipSpeed !== undefined) bad('flipSpeed', t.flipSpeed, 0, 5, true)
  if (t.push) { bad('push.s', t.push.s, 0, 5); bad('push.boost', t.push.boost, 0, 5); bad('push.angle', t.push.angle, 0, Math.PI / 2) }
  const h = t.hunters
  if (h) { bad('hunters.range', h.range, 0, 50); bad('hunters.commitS', h.commitS, 0, 10); bad('hunters.recoverS', h.recoverS, 0, 10); bad('hunters.turnRate', h.turnRate, 0, 20, true); bad('hunters.waryS', h.waryS, 0, 30) }
}
