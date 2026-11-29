# Plug & Perf Depths

Reads a well's plug & perf program (PDF, Excel, CSV or pasted table) and builds the column to paste into **Boreal Notes → Data Entry → D6**: for each stage, the plug then Perf 1–12, stages 1–100 (1,300 rows).

Live at https://borealelinepd.github.io/plug-perf/

## Defaults
- Perf 1 = deepest perf in the stage
- Top depth used when a perf has a top and bottom
- Toe ports left out (Stage 1 stays blank)
- A plug-only last stage (D83 plug) is kept
- Only depths between 200 and 9999 m are read

## Program styles it has been tested on
- Plug & Perf Table PDF with stage blocks three across (e.g. ALPHA 102/3-34-065-05W6)
- Liner Design .xlsx, P&P sheet (e.g. 103-01-32-042-04W5)

## Updating
Change `CACHE` in `sw.js` (plugperf-v1 → plugperf-v2…) with every update so phones pick up the new version.
