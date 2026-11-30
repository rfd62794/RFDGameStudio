/**
 * Shared procedural SFX — built-in event registry.
 *
 * Generic, game-agnostic events. Games may also register their own
 * names via sfx.register(); these cover the common cases
 * (UI confirmations, hits, pickups, wins/losses).
 *
 * The event data itself lives in studio/music/sfx/*.yaml and is
 * generated into events.generated.ts — see studio/music/README.md.
 */
export { BUILTIN_SFX_EVENTS } from './events.generated';
