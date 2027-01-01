# Town UI base: why it did not cross for SlimeWorld breeding

Read at ElderIchor `integrate/next` `4a82c8d33074bd5a90f262caf9f8df01ac16203f`.

`components/town-ui-base` is the Micro Town HUD shell: five core slots, a Menu sheet, a More drawer, and 413 town inventory rows in `features.json`. Its colours come from the town HUD kit. It is not a creature morph or palette interpolator.

Crossing `features.json` would bring town content into the studio, which the crossing rules keep out. SlimeWorld breeding therefore uses the studio shared palette in `ts/src/ui/tokens.css` (`--accent` `#34d399`) plus SlimeWorld `COLOR_SPECS`. The morph itself is `ts/src/games/slimeworld/breedMorph.ts`.
