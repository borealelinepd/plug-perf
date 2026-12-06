# Well Notes Builder (plug-perf)

Builds filled-in **Boreal Notes** workbooks from the files we get sent — one well or several at once.

## Several wells
Drop all the files in together. They're grouped into wells by UWI (from the file's UWI row, its name, or its contents); a workbook whose sheets hold different wells is split by sheet, and a sheet with several wells side by side or stacked (each with its own UWI) is split into one well per block. Each well gets a tab in the Wells bar with its own perfs, tally, survey and details; the Blaster section is shared. Any file can be moved to another well (or a new one) in step 1. **Save all ticked wells** writes every well's notes + text files in one go.

Live at https://borealelinepd.github.io/plug-perf/

## Notes versions
- `notes-7.9.4.xlsx` — Boreal Notes 7.9.4 (default, 12 guns): 7.9.3 extended to **120 stages** (Stage 1–120 tabs, offset pages 1I2…119I120, Data Entry blocks to row 1565, Notepad lines to row 1685, Blaster totals over Stage 1:Stage 120), **1000 collars** (Collars!B4:B1003, Notepad collar lines H19:K1018) and **15 markers** (Collars!M4:M33, Notepad marker lines H4:K18, Deviation sheet C3:C17). Offset pages have 10 marker slots: with more than 10 markers above the plug they show the 10 deepest of them. Built from 7.9.3 by script — every new tab is a renumbered copy of the tab two stages before.
- `notes-7.8.1-20-guns.xlsx` — Boreal Notes 7.8.1 for 20 guns: 50 stages, Plug + Perf 1–20 per stage. Consultants list (Blaster F1:F14) and the “Run witnessed by” dropdown (stage sheets E45:I45) added to match 7.9.3; comment box is B47:L50

Picked per well under Well details; the 20-gun version is chosen automatically when a stage has more than 12 perfs.

## What it fills
| Source | Goes to |
|---|---|
| Plug & perf program (PDF / Excel / CSV / pasted) | Data Entry column D from D6 (Plug + Perf 1–12 × 100 stages, or Plug + Perf 1–20 × 50 stages) |
| Shots per perf + guns entered | Data Entry column E (stage 1 only when one gun fits every perf — the sheet carries it down) |
| Well name / UWI / company / province | Data Entry E2 + E3, J1, E1, J2 |
| Casing tally | Collars B4:B1003 (top of every piece run; B4:B799 in the 20-gun 7.8.1), Markers M4:M33 for 15 markers (M4:M21, 9 markers in 7.8.1) — top + bottom, shallowest = Marker 1 |
| Directional survey | Collars O5:O9 — closest survey station to 30/45/60/75/90°, whole metres |
| Blaster section | Blaster A5:A14 (blaster in charge), B5:B14 (crew), F2:F14 (consultants), C5 (shooting software), A29:B37 (guns + EQ kg) |

Text files (same as the “copy to Notepad” columns, empty/0 rows removed):
- `<well> perfs.txt` — Data Entry G:J: `Stage n`, then `open XHASH plug−0.5 plug+0.5`, `open CHASH perf perf+0.5` (tab separated, Windows line endings)
- `<well> collars.txt` — Collars H:K: `open BHASH top bottom` for markers, then `open FHASH collar−0.1 collar+0.1`

Prologue CSVs (replace the Prologue sheets and SaveActiveSheetAsCSV macro from Boreal Notes 8.0 PRO; built by `prologue-export.js`):
- `<Company>_<Well>_Prologue Perfs.csv` — header `Stage,Plug,Perf 1…`, one row per stage (1–100, or 1–50 for 20 guns), numbers as 0.0
- `<Company>_<Well>_Prologue Collars.csv` — 1000 lines for 7.9.4 (796 for 7.8.1), collars smallest first (Excel General), `0` after the last collar
- CSV UTF-8: BOM, commas, CRLF. Company = Data Entry E1, Well = E2; \ / : * ? " < > | become "-"

Files are matched by UWI; different UWIs must be confirmed before saving.
Excel recalculates everything when the saved file is opened.

## Perf table printout (app v28)
**Perf table** (step 6) opens the active well's plug & perf depths as a letter-portrait page in a new tab and brings up Print (`printtable.js`). One block per stage (stage number, plug, Perf 1…n, Shots when the program gives them, and a blank ✓ / notes column); a stage is never split across pages (`break-inside: avoid` on each stage), the column header repeats, and every page has the well name (and UWI / company) at the top and the well name, UWI and "Page X of Y" at the bottom (CSS page margin boxes, Chrome / Edge). Empty stages (e.g. a toe-port stage 1) are left out; a plug-only last stage shows "no perfs (plug only)". Uses the stages as edited in step 4.

## Prologue perfs workbook (app v27)
Step 8 has a **Prologue perfs workbook** output beside the Prologue perfs CSV: the same table (Stage, Plug, Perf 1…12 or 1…20; one row per stage slot of the notes version, e.g. 120 for 7.9.4) as an .xlsx with one sheet named "Prologue Perfs". Depths are numbers with the 0.0 format; the header row is frozen. Named like the CSV (`<Company>_<Well>_Prologue Perfs.xlsx`). Built by `PrologueExport.perfsXLSX` (needs JSZip, already in the repo).

## Saved jobs (app v26)
The **Job** box at the top keeps a job so the files don't have to be loaded again.
- **On this computer, automatically:** as soon as files are loaded, the job is saved in the browser (IndexedDB) and re-saved a second or so after every change: the files' contents, which well each file is in, well details (name, UWI, colour, version, file names…), stage edits, plus the Blaster sheet's crew, consultants, software and guns. "Saved jobs on this computer" lists them with Open / Delete. Named after the wells unless a job name is typed.
- **Job file:** *Save job file* writes `<job name> - plug-perf job.json`, e.g. into the job's Teams folder; *Open job file* (or dropping the .json on the files box) opens it on any computer. Opening a job file also keeps it on that computer.
- **New job** clears the screen (the old job stays in the list). Opening a job re-runs the current app's readers on the stored file contents, so parser fixes apply; stage edits and typed values are kept as saved.
- Stored with the job are the files' read tables, not the original PDF/Excel files.

## Well reference sheet (app v24)
**Reference sheet** (step 6) opens a one-page, letter-landscape sheet in a new tab and brings up the browser's Print screen (print it, or pick “Save as PDF”). Needs a survey; uses the tally and program when loaded.
- Well drawn round the left and bottom edges: vertical leg, build drawn by inclination (stretched so the curve is readable), lateral. Not to scale.
- On the well: MD ticks, inclination labels through the build, KOP and landing, plug ticks with stage numbers, crossovers and tools (toe ports, float/landing collar, shoe, subs, hanger deeper than 30 m) called out, doglegs ≥ 5.0°/30 m in red with the worst one labelled; a TVD strip above the lateral.
- Centre: deviation depths in large print, markers, crossovers, worst 6 doglegs, other key depths.
- Code: `geometry.js` (minimum curvature, dogleg severity per 30 m with stations under 5 m apart merged, KOP / landing) and `refsheet.js` (the SVG page).
- Survey azimuth is read when the survey has an Azimuth / Azi / Direction column (used for doglegs and TVD).
- Crossovers: tally rows with an X/O code or “crossover” / “X/O” in the description; a program note like “4.5'' X/O MD 2487.6” is added when no tally crossover is within 5 m.

## 3D well view (app v25)
**3D view** (step 6) opens the well in a new tab, based on the Wellbore 3D Viewer demo. It uses three.js r147 stored in this repo (`three.min.js`, MIT licence), so nothing loads from a CDN, and the app's offline cache keeps a copy. Positions come from the app's minimum-curvature survey (`geometry.js`).
- 3D tube of the well with the wellhead, a surface grid, the well's shadow on the surface, a TVD scale, and KOP / Heel / TD.
- Views: 3D, Plan view, Section view (across the vertical-section direction, wellhead to TD), Lateral, Fit. Drag to turn, right-drag or Shift-drag to move, scroll or pinch to zoom. Click the well for MD, TVD, inclination, azimuth, metres above TD and any marker / X/O / stage plug nearby.
- Tube colour: **Well colour** (default; dogleg stretches ≥ 5.0°/30 m in red), Inclination, or Dogleg. Metres / feet.
- From the files: markers (claret; the full joint length), crossovers (amber), tools (purple: toe ports, float collar, shoe, subs…, deeper than 30 m) and plugs (white discs; stage numbers on request). The side table lists markers, crossovers and tools with MD / TVD / Inc and a Go button.
- Below: plan view and the lateral TVD profile (depth stretched, plugs ticked along the bottom).
- Tally items past the survey's last station are drawn straight on along its last direction.

## Well colour
Each well has a **Well colour** (Well details) from the notes' own “Well Color” list (Data Entry B2: Red, Green, Blue, Yellow, Cyan, Magenta, Orange, Purple, Lime, Pink, Brown, Gray, Gold, Teal, Navy). It's written to Data Entry B2, so the workbook's own rules colour every sheet, and it colours the reference sheet title and the well's tab. Wells get different colours by default (Orange, Blue, Green, Magenta, Teal…).

## Defaults
- Perf 1 = deepest perf; top depth used when a perf has top & bottom
- Toe ports left out of perfs and markers; a plug-only last stage (D83) is kept
- Markers when the tally has no flag joints: pup joints = pieces under 8 m that were run, deeper than 200 m and above the top toe port / float collar / shoe; tools and crossovers never count
- Joints marked as not run in the tally are skipped
- Blaster info is remembered on each device

## Rounding
- Plug & perf depths: 1 decimal place, taken from the number as the spreadsheet shows it (its number format), not the formula's full value — e.g. 9035.519999999999 shown as 9035.5 → 9035.5. PDFs and pasted text are rounded to 1 decimal.
- Collars and markers: 2 decimal places.

## Program styles tested
- Plug & Perf Table PDF, stage blocks three across (ALPHA 102/3-34-065-05W6)
- Liner Design .xlsx, P&P sheet (103/01-32-042-04W5, 102/16-02-042-04W5)
- Perforation Table .xlsx with several wells side by side on one sheet, UWI above each block; shots per cluster read from Perf Details like “(2,2,2,2,3,3)”, most shots on the deepest perfs by default; “Shots per cluster” switches the whole well to as-listed or shallowest (AVN Hz PCOUPES 1-3-76-13W6M: 100/01-36, 100/03-36, 100/01-08, 102/05-09)
- Paramount “Perf Workbook” .xlsx (Willesden Green pad: Alpha–Foxtrot): “Bridge Plug N” row above each stage, Hydraulic Stage toe sleeves, # Perf Shots per cluster, notes below the table ignored
- Shell “Perf Tables” .xlsx (GB 3-2-81-21W6M pad): one sheet per well (0, A–E), each well's stage list wrapped across column blocks — stacked back into one list; hidden values inside merged cells ignored
- Shell Production Casing Tally .xlsm (as run): joint-by-joint Top Depth, Exclude = Y skipped, FJ/PUP letter codes as markers
- Birchcliff “PnP Master” PDF (07-24 pad): “Stage 1 Plug / Stage 1.01…” rows, toe ports skipped, D83 plug kept as the last stage, Shot/Cluster read even when printed off its heading
- Birchcliff Drilling Casing Tally Report PDF: Top and Cum. printed as one cell, wrapped comment lines, Marker Joints used as markers (pups only when no marker joints), “Left Out” joints ignored
- Pacesetter survey CSV (H-header and AER style); the survey PDF printout is recognised but the CSV is used when both are loaded
- ConocoPhillips “Well Perf Sheet” PDF (Inga 04-09 pad, wells L–Q): info block on top (PBTD, toe port, markers), then Int / Plug Set Depth / Cluster Top Depth 1–5 table with a two-row heading; toe port interval left out
- One casing tally workbook for the whole pad (WellView export with a Pad Code column): split into one tally per well; Item Description used for marker joints
- Well letters in pad-style names (“L04-09 …”, “L4-09 …”) group files into wells; a legal location shared by every well (the pad's surface location) is not used as a UWI; province set to British Columbia when the survey longitude is west of 120°W; company read from “COMPANY :” survey headers
- Pacesetter directional survey CSV (H header lines, MD / Incl.)
- WellView Directional Survey .xlsx (MD / Incl table under the header blocks; warns if not definitive)
- WellView Casing Summary PDF — grouped joints, so markers only (no collar depths); a joint-by-joint tally is needed for collars
- Casing tally .xlsx with Top / Length / In columns (Spartan Delta 102/16-02-042-04W5)
- Directional survey .csv with MD / Inclination (DS_0522301, 103/04-12-042-04W5)

## Updating
- New notes version: replace the matching `notes-*.xlsx` file (keep the same sheet and cell layout, or note what moved).
- Change `CACHE` in `sw.js` (plugperf-v2 → v3…) with every update so phones pick up the new version.
- Note: the repo is public, so the `notes-*.xlsx` files can be downloaded by anyone with the link.
