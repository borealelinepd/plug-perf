# Well Notes Builder (plug-perf)

Builds filled-in **Boreal Notes** workbooks from the files we get sent — one well or several at once.

## Several wells
Drop all the files in together. They're grouped into wells by UWI (from the file's UWI row, its name, or its contents); a workbook whose sheets hold different wells is split by sheet, and a sheet with several wells side by side or stacked (each with its own UWI) is split into one well per block. Each well gets a tab in the Wells bar with its own perfs, tally, survey and details; the Blaster section is shared. Any file can be moved to another well (or a new one) in step 1. **Save all ticked wells** writes every well's notes + text files in one go.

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

Text files (same as the “copy to Notepad” columns, empty/0 rows removed):
- `<well> perfs.txt` — Data Entry G:J: `Stage n`, then `open XHASH plug−0.5 plug+0.5`, `open CHASH perf perf+0.5` (tab separated, Windows line endings)
- `<well> collars.txt` — Collars H:K: `open BHASH top bottom` for markers, then `open FHASH collar−0.1 collar+0.1`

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
- Perforation Table .xlsx with several wells side by side on one sheet, UWI above each block; shots per cluster read from Perf Details like “(2,2,2,2,3,3)”, most shots on the deepest perfs by default (each mixed stage is flagged ⚑ and can be set to as-listed or shallowest) (AVN Hz PCOUPES 1-3-76-13W6M: 100/01-36, 100/03-36, 100/01-08, 102/05-09)
- Casing tally .xlsx with Top / Length / In columns (Spartan Delta 102/16-02-042-04W5)
- Directional survey .csv with MD / Inclination (DS_0522301, 103/04-12-042-04W5)

## Updating
- New notes version: replace `template.xlsx` (keep the same sheet and cell layout, or note what moved).
- Change `CACHE` in `sw.js` (plugperf-v2 → v3…) with every update so phones pick up the new version.
- Note: the repo is public, so `template.xlsx` can be downloaded by anyone with the link.
