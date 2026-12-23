# Mobile kit provenance

`ts/src/mobile/` is a TypeScript port of the touch, viewport and HUD-zone modules from the author's own ElderIchor
engine kit. Both repositories are MIT-licensed and owned by the same author (Robert Floyd Dugger, RFD IT Services),
so the port needs no extra licence notice beyond this record. The source files are self-contained (no imports), so
nothing else from ElderIchor came across. Per ADR-027 this is a generated-copy record, not a live link: the Studio
copy is now its own code and does not track the source.

| Studio file | Ported from (rfd62794/elderichor) | Source commit |
| --- | --- | --- |
| `ts/src/mobile/touch.ts` | `agents/lib/touchctl.js` (auto-on rule, screen class, stick-to-WASD, tap / long-press) | `5db6d304` |
| `ts/src/mobile/movePad.ts` | `agents/lib/movepad.js`, `content/ui/move-pad.json` (pad, knob travel, words) | `c3d3c61a` |
| `ts/src/mobile/styles.ts` | `content/ui/move-pad.css` (safe-area placement, sizes) | `c3d3c61a` |
| `ts/src/mobile/viewport.ts` | `agents/lib/viewport.js` (visual-viewport gap, device class) | `d191c866` |
| `ts/src/mobile/hudZones.ts` | `agents/lib/hudzones.js`, `content/ui/layers.json` (zones, presets, z-order) | `7e3e6b63`, `1e4947ed` |

New in Studio (not in ElderIchor): `arcadeBack.ts` (adopts the site's `#rfd-arcade-return` pill), `index.ts`
(`mountMobileKit`, `mountMobileShell`), the key-event bridge in `movePad.ts`, and the action buttons.
Nothing from ElderIchor's town content, art, dialogue or game rules was copied.
