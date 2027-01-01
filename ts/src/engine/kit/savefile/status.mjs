// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Crossed from ElderIchor components/savefile at pin 4a82c8d33074bd5a90f262caf9f8df01ac16203f.
// Plain status lines for a panel or a demo (all ages, no jargon).
export function describe(s) {
  if (!s) return "";
  if (s.paused === "future" || s.paused === "future-format") return "A newer version is saved: saving paused";
  if (s.paused === "foreign") return "Another game's save is stored here: saving paused";
  if (s.paused === "migration-failed") return "This save could not be upgraded: saving paused, original kept";
  if (s.paused === "unreadable") return "Storage could not be read: saving paused";
  if (s.degraded || s.saved === false) return "Not saved on this device";
  if (s.status === "recovered") return "Recovered from backup";
  if (s.status === "reset") return "Save was unreadable: started fresh (bad copy set aside)";
  if (s.status === "new") return "New game";
  if (s.status === "migrated") return "Saved (upgraded from an older version)";
  return "Saved";
}
