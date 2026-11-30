/**
 * Web Audio API Procedural Sound Synthesizer
 * Instant tactile sound effects for node traversal, D20 combat,
 * equipment breakage, and workbench crafting.
 *
 * Migrated to engine/shared/sfx (Polish_Shared_Sfx): the per-game class
 * is now a thin facade over the shared SfxEngine — same public API and
 * note parameters, no duplicated engine internals. The AudioContext is
 * still created lazily inside the first play call, which a browser only
 * honours after a user gesture, so the game stays silent until the
 * player first interacts.
 */
import { SfxEngine, SCRAPCRAWL_SFX_EVENTS } from '../../../engine/shared/sfx';

class ScrapCrawlSound extends SfxEngine {
  constructor() {
    super();
    // This game defaults sound ON; the context is still created lazily
    // inside the first play call (a user gesture by construction).
    this.setMuted(false);
    // Event data: studio/music/sfx/scrapcrawl.yaml -> events.generated.ts
    for (const [name, def] of Object.entries(SCRAPCRAWL_SFX_EVENTS)) {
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

  /** Node traversal — short soft tick. */
  public playMove() {
    this.play('sc_move');
  }

  /** Combat won — scavenge payout: rising two-note pickup. */
  public playScavenge() {
    this.play('sc_scavenge');
  }

  /** Combat lost — hazard sting: descending buzz. */
  public playHazard() {
    this.play('sc_hazard');
  }

  /** Equipment life hit zero — harsh malfunction buzz. */
  public playBreak() {
    this.play('sc_break');
  }

  /** Workbench craft — metallic two-tone clank. */
  public playCraft() {
    this.play('sc_craft');
  }

  /** Menu confirmation — short bright tick. */
  public playUiConfirm() {
    this.play('sc_ui_confirm');
  }
}

export const sound = new ScrapCrawlSound();
