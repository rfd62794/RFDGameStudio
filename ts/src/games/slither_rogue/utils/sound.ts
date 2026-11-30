/**
 * Web Audio API Procedural Sound Synthesizer
 * Instant tactile sound effects for eating, stealing, shield breaks,
 * evolution picks, and the end-of-run sting.
 *
 * Migrated to engine/shared/sfx (Polish_Shared_Sfx): the per-game class
 * is now a thin facade over the shared SfxEngine — same public API and
 * note parameters, no duplicated engine internals. The AudioContext is
 * still created lazily inside the first play call, which a browser only
 * honours after a user gesture, so the game stays silent until the
 * player first interacts.
 */
import { SfxEngine, SLITHER_ROGUE_SFX_EVENTS } from '../../../engine/shared/sfx';

class SlitherRogueSound extends SfxEngine {
  constructor() {
    super();
    // This game defaults sound ON; the context is still created lazily
    // inside the first play call (a user gesture by construction).
    this.setMuted(false);
    // Event data: studio/music/sfx/slither_rogue.yaml -> events.generated.ts
    for (const [name, def] of Object.entries(SLITHER_ROGUE_SFX_EVENTS)) {
      this.register(name, def);
    }
  }

  /** Call from a user-gesture handler so the context can start running. */
  public unlock() {
    if (this.isMuted()) return;
    super.unlock();
  }

  public setEnabled(enabled: boolean) {
    this.setMuted(!enabled);
  }

  public isSoundEnabled(): boolean {
    return !this.isMuted();
  }

  /** Fruit eaten — quick rising blip; golden fruit adds a sparkle note. */
  public playEat(isGolden: boolean = false) {
    this.play(isGolden ? 'sr_eat_golden' : 'sr_eat');
  }

  /** Player bit an NPC joint and stole its tail — rising confirmation. */
  public playSteal() {
    this.play('sr_steal');
  }

  /** An NPC head hit the player's joints — descending hurt sting. */
  public playStolen() {
    this.play('sr_stolen');
  }

  /** Shield charge absorbed a joint hit — hard square ping. */
  public playShieldBreak() {
    this.play('sr_shield_break');
  }

  /** Evolution modal opened — soft two-note chime. */
  public playEvolveOffer() {
    this.play('sr_evolve_offer');
  }

  /** Evolution card picked — ascending three-note arpeggio. */
  public playEvolve() {
    this.play('sr_evolve');
  }

  /** Run concluded — descending three-note sting. */
  public playGameOver() {
    this.play('sr_game_over');
  }

  /** Launch-run confirmation — short bright tick. */
  public playUiConfirm() {
    this.play('sr_ui_confirm');
  }
}

export const sound = new SlitherRogueSound();
