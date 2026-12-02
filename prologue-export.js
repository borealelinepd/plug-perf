/*
 * Prologue export for the Plug & Perf app.
 * Replaces the two "Prologue" sheets and the CSV macro in Boreal Notes 8.0 PRO:
 *   Prologue Perfs   -> "<Company>_<Well>_Prologue Perfs.csv"
 *   Prologue Collars -> "<Company>_<Well>_Prologue Collars.csv"
 * Output matches what the 8.0 macro saved (Excel "CSV UTF-8"): BOM, commas, CRLF line ends.
 *
 * Layouts:
 *   PrologueExport.LAYOUTS.guns12  -> 100 stages, Plug + Perf 1-12  (Boreal Notes 7.9.x)
 *   PrologueExport.LAYOUTS.guns20  ->  50 stages, Plug + Perf 1-20  (Boreal Notes 7.8.x for 20 guns)
 *
 * stages: array, index 0 = Stage 1, each { plug: number|null, perfs: [number|null, ...] }
 *         (Perf 1 first, the same order the app writes into Data Entry column D)
 * collars: array of collar depths (any order; sorted smallest to largest like the Collars sheet)
 */
(function (root) {
  "use strict";
  const BOM = "﻿", EOL = "\r\n";
  const COLLAR_ROWS = 796;                       // Collars!B4:B799, what the 8.0 sheet exported
  const LAYOUTS = {
    guns12: { perfs: 12, stages: 100 },
    guns20: { perfs: 20, stages: 50 },
  };

  const isNum = (v) => typeof v === "number" && isFinite(v);
  // Excel number format "0.0" (rounds half away from zero)
  function oneDecimal(v) {
    const r = Math.sign(v) * Math.round(Math.abs(v) * 10 + 1e-9) / 10;
    return r.toFixed(1);
  }
  // Excel "General" for depths: up to 11 significant digits, no trailing zeros
  function general(v) {
    if (v === 0) return "0";
    let s = Number(v.toPrecision(11)).toString();
    if (/e/i.test(s)) s = v.toFixed(10).replace(/\.?0+$/, "");
    return s;
  }
  function safeName(s) { return String(s).replace(/[\\/:*?"<>|]/g, "-"); }

  function fileName(company, well, kind) {
    return safeName(`${company || ""}_${well || ""}_Prologue ${kind}`) + ".csv";
  }

  function perfsCSV(stages, layout) {
    const L = typeof layout === "string" ? LAYOUTS[layout] : (layout || LAYOUTS.guns12);
    const header = ["Stage", "Plug"];
    for (let i = 1; i <= L.perfs; i++) header.push(`Perf ${i}`);
    const lines = [header.join(",")];
    for (let s = 0; s < L.stages; s++) {
      const st = stages[s] || {};
      const row = [String(s + 1), isNum(st.plug) ? oneDecimal(st.plug) : ""];
      for (let p = 0; p < L.perfs; p++) {
        const d = st.perfs ? st.perfs[p] : null;
        row.push(isNum(d) ? oneDecimal(d) : "");
      }
      lines.push(row.join(","));
    }
    return BOM + lines.join(EOL) + EOL;
  }

  function collarsCSV(collars, rows) {
    const c = (collars || []).filter(isNum).sort((a, b) => a - b);
    const lines = [];
    const n = rows || COLLAR_ROWS;               // 1000 for notes 7.9.4 (Collars!B4:B1003)
    for (let i = 0; i < n; i++) lines.push(i < c.length ? general(c[i]) : "0");
    return BOM + lines.join(EOL) + EOL;
  }

  // Convenience: both files as {name, text}
  function build({ company, well, stages, collars, layout = "guns12" }) {
    return [
      { name: fileName(company, well, "Perfs"), text: perfsCSV(stages, layout) },
      { name: fileName(company, well, "Collars"), text: collarsCSV(collars) },
    ];
  }

  // Browser download helper (same pattern as the app's other downloads)
  function download(file) {
    const blob = new Blob([file.text], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = file.name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  const api = { LAYOUTS, COLLAR_ROWS, fileName, perfsCSV, collarsCSV, build, download };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PrologueExport = api;
})(typeof window !== "undefined" ? window : globalThis);
