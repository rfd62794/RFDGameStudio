// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE DODGE (L2): the opt-in dodge, a quick turn, so a player can slip away from a slower follower that has to turn round. Left or
// right: a fast turn to that side by `turnAngle` (default a half turn, 180 degrees; the SURVIVAL preset uses a quarter turn, 90 degrees).
// Up or down: always a half loop that way, ending level, upright and facing the opposite way. The turn leaves with a short push, turned a
// little back against the turn, and a hunter that was chasing close behind keeps its line, swims past or is cut across, and then has to
// turn round at a limited rate (see ai.ts). All the numbers are here, in one place. Pure maths: no
// randomness, no DOM, no clock. Without the `dodge` option nothing in this file runs and the core behaves as before (the golden vectors stay
// byte-identical).
import type { DodgeKind, DodgeTuning } from './types'

/**
 * STARTING VALUES from the controller (2026-12-20), NOT play-tested yet. Expect to retune.
 *   cost 25 stamina   a dash costs 30 and stamina refills at 20 per second (30 with Swift Fins): a dodge is a little cheaper than a dash
 *   cooldownS 1.5     about one dodge per 1.5 s at most, so it is an escape move and not a way to steer
 *   turnAngle PI / 2  (owner, after a phone playtest: "a 90 degree turn instead") left and right end exactly 90 degrees from where they began
 *   durationS 0.25    a quarter turn in 0.25 s is 360 degrees per second on average (540 at the peak of the ease); the old half turn in 0.35 s was 514
 *                     (771 at the peak). Over the old 0.35 s a quarter turn would only be 257, which feels slow; much below 0.2 s a camera that follows
 *                     behind cannot show it (a dash lasts 0.42 s)
 * A dodge adds NO invulnerability: it only turns the player and moves it out of the line.
 * The rest were tuned against tools/shoal-dodge-report.ts (half turn) and tools/shoal-dodge-angle-report.ts (quarter turn): the quarter turn
 * moves the player AWAY from a hunter behind it (the half turn swapped ends and moved it toward it), so at the old flip and push numbers dodging
 * over and over while standing still made the player uncatchable. flipSpeed 1.5 (was 2) and a push of 0.2 s at 0.9 times (was 0.3 s at 1.2) bring
 * the travel back down so that a hunter that gives up as usual still catches a standing, dodging player in most runs (see docs/SHOAL_DODGE_ANGLE_REPORT.md).
 */
export const DODGE: DodgeTuning = {
  cost: 25, cooldownS: 1.5, durationS: 0.25,
  // left and right: a quarter turn (90 degrees, exactly). Up and down stay half loops. Leave this out for a half turn.
  turnAngle: Math.PI / 2,
  // the flip swims at one and a half times the top speed (a dash: 2.3 times)
  flipSpeed: 1.5,
  // the exit: a 0.2 s push at 0.9 times the top speed, 0.5 rad (about 29 degrees) back against the turn (toward the heading the player had)
  push: { s: 0.2, boost: 0.9, angle: 0.5 },
  // a hunter in a chase within 4 units keeps its line for 0.9 s, then turns at most 0.9 rad/s for 1.5 s, and cannot be fooled again for 4 s
  hunters: { range: 4, commitS: 0.9, recoverS: 1.5, turnRate: 0.9, waryS: 4 },
}

/** the dodge as PR 444 and 445 shipped it (a half turn in 0.35 s, flip at 2 times, push 0.3 s at 1.2 times), for a game that wants the old move back: `dodge: DODGE_HALF_TURN` */
export const DODGE_HALF_TURN: DodgeTuning = {
  cost: 25, cooldownS: 1.5, durationS: 0.35, turnAngle: Math.PI, flipSpeed: 2, push: { s: 0.3, boost: 1.2, angle: 0.5 },
  hunters: { range: 4, commitS: 0.9, recoverS: 1.5, turnRate: 0.9, waryS: 4 },
}

export const DODGE_KINDS: readonly DodgeKind[] = ['left', 'right', 'up', 'down']
export const isDodgeKind = (v: unknown): v is DodgeKind => typeof v === 'string' && (DODGE_KINDS as readonly string[]).includes(v)

/** 0..1 -> 0..1, slow in and out */
export const dodgeEase = (t: number): number => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u) }

/** +1 for right and up, -1 for left and down (right = increasing yaw, up = increasing pitch) */
export const dodgeSign = (k: DodgeKind): 1 | -1 => (k === 'right' || k === 'up' ? 1 : -1)
export const isLoop = (k: DodgeKind): boolean => k === 'up' || k === 'down'

/** the angle of a left or right dodge: `turnAngle`, or a half turn when the tuning does not say */
export const dodgeTurnAngle = (t: { turnAngle?: number } | undefined): number => t?.turnAngle ?? Math.PI

/**
 * the turn rate of a left or right dodge in degrees per second: the average over the flip, and the peak (the ease in and out peaks at 1.5 times
 * the average). A half turn in 0.35 s: 514 average, 771 peak.
 */
export function dodgeTurnRate(t: { turnAngle?: number; durationS: number }): { avgDegPerS: number; peakDegPerS: number } {
  const avg = (dodgeTurnAngle(t) * 180 / Math.PI) / t.durationS
  return { avgDegPerS: avg, peakDegPerS: 1.5 * avg }
}

/**
 * roll (radians) a renderer adds at progress t: a bank for a turn (0.6 rad at the top for a half turn, in proportion to the angle, so 0.3 for a
 * quarter turn), a half roll over the top of a loop (so it ends upright). `turn` is the angle of the turn (default a half turn).
 */
export function dodgeRoll(k: DodgeKind, t: number, turn: number = Math.PI): number {
  const s = dodgeSign(k)
  if (!isLoop(k)) return s * 0.6 * (turn / Math.PI) * Math.sin(Math.PI * Math.min(1, Math.max(0, t)))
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
  if (t.turnAngle !== undefined) bad('turnAngle', t.turnAngle, 0, Math.PI, true)
  if (t.push) { bad('push.s', t.push.s, 0, 5); bad('push.boost', t.push.boost, 0, 5); bad('push.angle', t.push.angle, 0, Math.PI / 2) }
  const h = t.hunters
  if (h) { bad('hunters.range', h.range, 0, 50); bad('hunters.commitS', h.commitS, 0, 10); bad('hunters.recoverS', h.recoverS, 0, 10); bad('hunters.turnRate', h.turnRate, 0, 20, true); bad('hunters.waryS', h.waryS, 0, 30) }
}
