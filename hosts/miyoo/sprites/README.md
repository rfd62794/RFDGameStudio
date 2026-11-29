# Paper-doll sprites

Pictures for the Chimera Wilds figure on the Miyoo host: one layer per part and pose, a floor shadow per pose, and `layout.json` (canvas size, layer positions, draw order, reveal order, panel colours). Everything here except `mapping.json` and this file is generated. Do not edit it by hand.

## Rebuild

```
powershell -File hosts/miyoo/scripts/sprites.ps1
powershell -File hosts/miyoo/scripts/sprites.ps1 -Check
```

`ts/tools/miyoo-sprites.tsx` draws each layer with the studio's own paper doll (`ts/src/engine/paperDoll/`, unchanged): a humanoid seen from the front, so that all six parts show, posed by its animation engine. The renderer's tail is left out. `tools/rasterize` turns the SVG into cropped RGBA PNG files with `resvg`. `-Check` rebuilds and fails if any file differs.

## Which picture each part gets

The paper doll has no art made for these twelve parts. It has shapes per brand, so `mapping.json` picks the brand and finish whose shape fits each part's name.

| Part | Name | Brand art used | Match |
|---|---|---|---|
| `head_basic` | Cracked Skull | Mirefaith, refurbished | Approximate: skull dome with a welded patch, no crack lines |
| `head_tactical` | Tactical Visor | Icevault | Good: visor slit |
| `head_iron` | Iron Dome | Tidalcapital, recoloured grey | Good: dome shape |
| `chest_basic` | Ribcage Plating | Mirefaith | Approximate: faceted plate, no ribs in the front view |
| `chest_heavy` | Blast Shield Torso | Icevault | Good: armour block |
| `chest_light` | Carbon Mesh | Quicksilver | **Placeholder**: no mesh art exists |
| `arm_basic` | Scrap Arm | Mirefaith, refurbished | Good: rivets and patch |
| `arm_pile` | Pile Driver | Icevault | Approximate: block forearm and fist, no piston |
| `arm_grab` | Grapple Claw | Trueflame | Good: three-pronged claw |
| `leg_basic` | Salvage Leg | Mirefaith, refurbished | Good: rivets and patch |
| `leg_sprint` | Sprint Coil | Quicksilver | **Placeholder**: no coil art exists |
| `leg_stomp` | Stomp Boot | Icevault | Good: heavy boot |

A placeholder is the same shape in grey with a dashed magenta outline and a magenta question mark. Replace it by drawing the missing art and changing its entry.

## Poses

| Pose | Meaning | Animation used |
|---|---|---|
| `idle` | Standing | `idle` |
| `beaten` | The player won | `down_salvage` |
| `triumph` | The player lost | `celebration` |

## Source and licence

- **Art:** the studio's paper doll sources, ported in August 2026 from "Chimera Paper Doll Studio". On November 28, 2026 none of those files carries a licence header, so they fall under the repository's MIT licence as it stands. Where that original project came from is not recorded in the repository. If it turns out to carry the Apache-2.0 header found on other imported files, these pictures are ports of it and take that licence too.
- **Rasteriser:** `resvg` (see `tools/rasterize/Cargo.lock`), used only on the laptop.
- **PNG decoding on the device:** the `png` crate (MIT or Apache-2.0).
