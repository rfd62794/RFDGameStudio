/**
 * Web Audio API Procedural Sound Synthesizer
 * Instant tactile effects for the encounter loop — no audio files.
 * The AudioContext is created lazily inside the first play call, which
 * only ever runs from a click handler, so audio stays silent until a
 * user gesture.
 *
 * Migrated to engine/shared/sfx (Polish_Shared_Sfx): the per-game class
 * is now a thin facade over the shared SfxEngine — same public API and
 * note parameters, no duplicated engine internals.
 */
import { SfxEngine, CHIMERA_WILDS_SFX_EVENTS } from '../../../engine/shared/sfx';

class ChimeraWildsSound extends SfxEngine {
  constructor() {
    super();
    // This game defaults sound ON; the context is still created lazily
    // inside the first play call (a user gesture by construction).
    this.setMuted(false);
    // Event data: studio/music/sfx/chimera_wilds.yaml -> events.generated.ts
    for (const [name, def] of Object.entries(CHIMERA_WILDS_SFX_EVENTS)) {
      this.register(name, def);
    }
  }

  public setEnabled(enabled: boolean) {
    this.setMuted(!enabled);
  }

  public isSoundEnabled(): boolean {
    return !this.isMuted();
  }

  /** D20 rattle — three descending square ticks. */
  public playRoll() {
    this.play('cw_roll');
  }

  /** Encounter won — ascending three-note chime. */
  public playWin() {
    this.play('cw_win');
  }

  /** Encounter lost — descending sawtooth sting. */
  public playLoss() {
    this.play('cw_loss');
  }
}

export const sound = new ChimeraWildsSound();
