# Site kit fonts (reference only, no binaries committed)

Licence: SIL Open Font License 1.1 for Inter, Sora and JetBrains Mono. Redistribution is allowed
with the licence text; the hub already ships `OFL.txt` beside its Inter files. Each file is under
30 KB, but they are not committed here so the OFL texts stay with the doors that serve them.

| File (latin subset) | Weight | Use | Copy lives at | sha256 (first 16) |
|---|---|---|---|---|
| inter-latin-400-normal.woff2 | 400 | body | RFD_IT_Services_Site/themes/rfd/static/fonts/ | dd05e326cf8eac3b |
| inter-latin-600-normal.woff2 | 600 | buttons, emphasis | same | 62553d159189834a |
| inter-latin-800-normal.woff2 | 800 | heavy headings | same | e4a6db93190ce6c0 |
| sora-latin-700-normal.woff2 | 700 | display | RFD_Blog_Engine/theme/rfd-blog/assets/fonts/ | 3246981b1566cd0b |
| jetbrains-mono-latin-400-normal.woff2 | 400 | code | same | 7c53386f55c866c1 |

Hanken Grotesk (blog and arcade body today) is retired by this plan: Inter is the one body face.
Play served system-ui in v1 ("no font files"); with the one type system (v2) it must serve these files too, or it will visibly differ from the other doors.
Preload only `inter-latin-400-normal.woff2`.
