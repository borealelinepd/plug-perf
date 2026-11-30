# Well Notes Builder (plug-perf)

Builds a filled-in **Boreal Notes** workbook for one well from the files we get sent.

Live at https://borealelinepd.github.io/plug-perf/

## What it fills (template.xlsx = Boreal Notes 7.9.2)
| Source | Goes to |
|---|---|
| Plug & perf program (PDF / Excel / CSV / pasted) | Data Entry D6:D1305 (Plug, Perf 1–12 × 100 stages) |
| Shots per perf + guns entered | Data Entry column E (stage 1 only when one gun fits every perf — the sheet carries it down) |
| Well name / UWI / company / province | Data Entry E2 + E3, J1, E1, J2 |
| Casing tally | Collars B4:B799 (top of every piece run), Markers M4:M21 (marker/pup joint top + bottom, shallowest = Marker 1) |
| Directional survey | Collars O5:O9 — closest survey station to 30/45/60/75/90°, whole metres |
| Blaster section | Blaster A5:A14 (blaster in charge), B5:B14 (crew), F2:F14 (consultants), C5 (shooting software), A29:B37 (guns + EQ kg) |

Files are matched by UWI; different UWIs must be confirmed before saving.
Excel recalculates everything when the saved file is opened.

## Defaults
- Perf 1 = deepest perf; top depth used when a perf has top & bottom
- Toe ports left out of perfs and markers; a plug-only last stage (D83) is kept
- Joints marked as not run in the tally are skipped
- Blaster info is remembered on each device

## Program styles tested
- Plug & Perf Table PDF, stage blocks three across (ALPHA 102/3-34-065-05W6)
- Liner Design .xlsx, P&P sheet (103/01-32-042-04W5, 102/16-02-042-04W5)
- Casing tally .xlsx with Top / Length / In columns (Spartan Delta 102/16-02-042-04W5)
- Directional survey .csv with MD / Inclination (DS_0522301, 103/04-12-042-04W5)

## Updating
- New notes version: replace `template.xlsx` (keep the same sheet and cell layout, or note what moved).
- Change `CACHE` in `sw.js` (plugperf-v2 → v3…) with every update so phones pick up the new version.
- Note: the repo is public, so `template.xlsx` can be downloaded by anyone with the link.
