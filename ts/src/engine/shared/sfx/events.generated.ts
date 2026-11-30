/**
 * GENERATED FILE — do not edit by hand.
 *
 * Sound event data lives in studio/music/sfx/*.yaml; regenerate with
 * `uv run python -m studio.music.sfx_ts` (`--check` verifies instead).
 */
import type { SfxEventDef } from './types';

export const BUILTIN_SFX_EVENTS: Record<string, SfxEventDef> = {
  /** Short UI tick — button press, tab switch, launch confirmation. */
  click: [
    { type: 'triangle', from: 660, to: 990, dur: 0.08, vol: 0.1 },
  ],
  /** Two-note soft chime — modal opened, choice offered, selection made. */
  confirm: [
    { type: 'sine', from: 392, dur: 0.18, vol: 0.1 },
    { type: 'sine', from: 588, at: 0.1, dur: 0.22, vol: 0.1 },
  ],
  /** Impact thud — collision, hit landed, damage taken. */
  hit: [
    { type: 'triangle', from: 180, to: 30, dur: 0.18, vol: 0.18 },
  ],
  /** Heavier sawtooth impact — critical hit, breaking blow. */
  crit: [
    { type: 'sawtooth', from: 350, to: 40, dur: 0.35, vol: 0.3 },
  ],
  /** Three bright sine notes — coins, sale, payout, purchase. */
  coin: [
    { type: 'sine', from: 987, dur: 0.2, vol: 0.12 },
    { type: 'sine', from: 1318, at: 0.08, dur: 0.2, vol: 0.12 },
    { type: 'sine', from: 1567, at: 0.16, dur: 0.2, vol: 0.12 },
  ],
  /** Ascending three-note arpeggio — victory, level up, goal scored. */
  win: [
    { type: 'sine', from: 523.25, dur: 0.2, vol: 0.12 },
    { type: 'sine', from: 659.25, at: 0.08, dur: 0.2, vol: 0.12 },
    { type: 'sine', from: 783.99, at: 0.16, dur: 0.24, vol: 0.12 },
  ],
  /** Descending three-note sting — defeat, game over, run ended. */
  lose: [
    { type: 'triangle', from: 392.0, dur: 0.3, vol: 0.12 },
    { type: 'triangle', from: 311.13, at: 0.16, dur: 0.3, vol: 0.12 },
    { type: 'triangle', from: 261.63, at: 0.32, dur: 0.34, vol: 0.12 },
  ],
  /** Rising triangle confirmation — steal, grab, equip, evolve pick. */
  pickup: [
    { type: 'triangle', from: 260, to: 520, dur: 0.15, vol: 0.12 },
  ],
  /** Quick rising blip — eat, collect, small reward. */
  blip: [
    { type: 'sine', from: 480, to: 720, dur: 0.09, vol: 0.12 },
  ],
  /** Hard square ping plus sparkle — shield break, alarm, error. */
  alert: [
    { type: 'square', from: 900, to: 300, dur: 0.12, vol: 0.1 },
    { type: 'sine', from: 1200, to: 1600, at: 0.05, dur: 0.1, vol: 0.08 },
  ],
  /** Low square wobble — malfunction, denied action, invalid input. */
  error: [
    { type: 'square', from: 120, to: 90, dur: 0.2, vol: 0.12 },
    { type: 'square', from: 380, to: 140, at: 0.04, dur: 0.16, vol: 0.06 },
  ],
  /** Slow rising sawtooth — crowd cheer, fanfare swell. */
  cheer: [
    { type: 'sawtooth', from: 220, to: 440, dur: 0.6, vol: 0.08, attack: 0.4 },
  ],
  /** Filtered noise burst — splash, whoosh, explosion body. */
  splash: [
    { kind: 'noise', dur: 0.25, vol: 0.14, filterType: 'lowpass', filterFreq: 900 },
  ],
  /** Short airy noise — swoosh, dash, card flick. */
  whoosh: [
    { kind: 'noise', dur: 0.12, vol: 0.1, filterType: 'bandpass', filterFreq: 1800, filterQ: 1.2 },
  ],
};

export const CHIMERA_SCRAPYARD_SFX_EVENTS: Record<string, SfxEventDef> = {
  /** Picking a part — quick perky tick, a smidge brighter than click. */
  select: [
    { type: 'triangle', from: 700, to: 1050, dur: 0.07, vol: 0.1 },
  ],
  /** Stepping back — soft down-blip, nothing scary. */
  back: [
    { type: 'triangle', from: 520, to: 330, dur: 0.09, vol: 0.1 },
  ],
  /** A bonk on the scrap pile — round triangle thud. */
  hit: [
    { type: 'triangle', from: 220, to: 55, dur: 0.16, vol: 0.16 },
  ],
  /** Junk pops apart — crunchy noise burst with a low wobble. */
  break: [
    { kind: 'noise', dur: 0.14, vol: 0.1, filterType: 'lowpass', filterFreq: 1400 },
    { type: 'square', from: 300, to: 90, dur: 0.2, vol: 0.1 },
  ],
  /** Treasure found — four-note silly-happy climb. */
  win: [
    { type: 'sine', from: 523.25, dur: 0.18, vol: 0.12 },
    { type: 'sine', from: 659.25, at: 0.07, dur: 0.18, vol: 0.12 },
    { type: 'sine', from: 783.99, at: 0.14, dur: 0.18, vol: 0.12 },
    { type: 'sine', from: 1046.5, at: 0.21, dur: 0.24, vol: 0.12 },
  ],
  /** Pile falls over — three-note cartoon womp downhill. */
  lose: [
    { type: 'triangle', from: 349.23, dur: 0.28, vol: 0.12 },
    { type: 'triangle', from: 293.66, at: 0.15, dur: 0.28, vol: 0.12 },
    { type: 'triangle', from: 220.0, at: 0.3, dur: 0.32, vol: 0.12 },
  ],
};

export const CHIMERA_WILDS_SFX_EVENTS: Record<string, SfxEventDef> = {
  /** D20 rattle — three descending square ticks. */
  cw_roll: [
    { type: 'square', from: 900, dur: 0.06, vol: 0.08 },
    { type: 'square', from: 650, at: 0.07, dur: 0.06, vol: 0.08 },
    { type: 'square', from: 400, at: 0.13, dur: 0.06, vol: 0.08 },
  ],
  /** Encounter won — ascending three-note chime. */
  cw_win: [
    { type: 'sine', from: 523, dur: 0.22, vol: 0.12 },
    { type: 'sine', from: 659, at: 0.09, dur: 0.22, vol: 0.12 },
    { type: 'sine', from: 784, at: 0.18, dur: 0.22, vol: 0.12 },
  ],
  /** Encounter lost — descending sawtooth sting. */
  cw_loss: [
    { type: 'sawtooth', from: 220, to: 90, dur: 0.4, vol: 0.12 },
  ],
};

export const SCRAPCRAWL_SFX_EVENTS: Record<string, SfxEventDef> = {
  /** Node traversal — short soft tick. */
  sc_move: [
    { type: 'triangle', from: 320, to: 420, dur: 0.07, vol: 0.08 },
  ],
  /** Combat won — scavenge payout, rising two-note pickup. */
  sc_scavenge: [
    { type: 'triangle', from: 440, to: 660, dur: 0.12, vol: 0.12 },
    { type: 'sine', from: 880, to: 1174, at: 0.09, dur: 0.16, vol: 0.1 },
  ],
  /** Combat lost — hazard sting, descending buzz. */
  sc_hazard: [
    { type: 'sawtooth', from: 220, to: 70, dur: 0.25, vol: 0.14 },
  ],
  /** Equipment life hit zero — harsh malfunction buzz. */
  sc_break: [
    { type: 'square', from: 140, to: 360, dur: 0.08, vol: 0.1 },
    { type: 'square', from: 110, to: 60, at: 0.09, dur: 0.18, vol: 0.12 },
  ],
  /** Workbench craft — metallic two-tone clank. */
  sc_craft: [
    { type: 'square', from: 520, to: 260, dur: 0.08, vol: 0.1 },
    { type: 'sine', from: 1040, to: 780, at: 0.06, dur: 0.12, vol: 0.08 },
  ],
  /** Menu confirmation — short bright tick. */
  sc_ui_confirm: [
    { type: 'triangle', from: 660, to: 990, dur: 0.08, vol: 0.1 },
  ],
};

export const SLITHER_ROGUE_SFX_EVENTS: Record<string, SfxEventDef> = {
  /** Fruit eaten — quick rising blip. */
  sr_eat: [
    { type: 'sine', from: 480, to: 720, dur: 0.09, vol: 0.12 },
  ],
  /** Golden fruit — rising blip plus a sparkle note. */
  sr_eat_golden: [
    { type: 'sine', from: 480, to: 720, dur: 0.09, vol: 0.12 },
    { type: 'sine', from: 960, to: 1440, at: 0.07, dur: 0.14, vol: 0.1 },
  ],
  /** Player bit an NPC joint and stole its tail — rising confirmation. */
  sr_steal: [
    { type: 'triangle', from: 260, to: 520, dur: 0.15, vol: 0.12 },
  ],
  /** An NPC head hit the player's joints — descending hurt sting. */
  sr_stolen: [
    { type: 'sawtooth', from: 200, to: 70, dur: 0.22, vol: 0.16 },
  ],
  /** Shield charge absorbed a joint hit — hard square ping plus sparkle. */
  sr_shield_break: [
    { type: 'square', from: 900, to: 300, dur: 0.12, vol: 0.1 },
    { type: 'sine', from: 1200, to: 1600, at: 0.05, dur: 0.1, vol: 0.08 },
  ],
  /** Evolution modal opened — soft two-note chime. */
  sr_evolve_offer: [
    { type: 'sine', from: 392, dur: 0.18, vol: 0.1 },
    { type: 'sine', from: 588, at: 0.1, dur: 0.22, vol: 0.1 },
  ],
  /** Evolution card picked — ascending three-note arpeggio. */
  sr_evolve: [
    { type: 'sine', from: 523.25, dur: 0.2, vol: 0.12 },
    { type: 'sine', from: 659.25, at: 0.08, dur: 0.2, vol: 0.12 },
    { type: 'sine', from: 783.99, at: 0.16, dur: 0.2, vol: 0.12 },
  ],
  /** Run concluded — descending three-note sting. */
  sr_game_over: [
    { type: 'triangle', from: 392.0, dur: 0.3, vol: 0.12 },
    { type: 'triangle', from: 311.13, at: 0.16, dur: 0.3, vol: 0.12 },
    { type: 'triangle', from: 261.63, at: 0.32, dur: 0.3, vol: 0.12 },
  ],
  /** Launch-run confirmation — short bright tick. */
  sr_ui_confirm: [
    { type: 'triangle', from: 660, to: 990, dur: 0.08, vol: 0.1 },
  ],
};
