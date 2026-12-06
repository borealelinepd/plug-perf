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

  // Prologue Perfs as an Excel workbook: one sheet "Prologue Perfs", same rows and columns as the CSV,
  // depths stored as numbers with the 0.0 number format (like the 8.0 PRO sheet). Needs JSZip.
  const colName = (i) => { let s = ""; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  const xesc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function round1(v) { return Math.sign(v) * Math.round(Math.abs(v) * 10 + 1e-9) / 10; }
  async function perfsXLSX(stages, layout, sheetName) {
    if (typeof JSZip === "undefined") throw new Error("JSZip is not loaded");
    const L = typeof layout === "string" ? LAYOUTS[layout] : (layout || LAYOUTS.guns12);
    const name = (sheetName || "Prologue Perfs").replace(/[\\/?*\[\]:]/g, "-").slice(0, 31);
    const ncol = 2 + L.perfs, last = colName(ncol - 1);
    const rows = [];
    const head = ["Stage", "Plug"]; for (let i = 1; i <= L.perfs; i++) head.push(`Perf ${i}`);
    rows.push(`<row r="1">${head.map((h, c) => `<c r="${colName(c)}1" t="inlineStr"><is><t>${xesc(h)}</t></is></c>`).join("")}</row>`);
    for (let s = 0; s < L.stages; s++) {
      const st = stages[s] || {}, r = s + 2, cells = [`<c r="A${r}"><v>${s + 1}</v></c>`];
      if (isNum(st.plug)) cells.push(`<c r="B${r}" s="1"><v>${round1(st.plug)}</v></c>`);
      for (let p = 0; p < L.perfs; p++) { const d = st.perfs ? st.perfs[p] : null; if (isNum(d)) cells.push(`<c r="${colName(p + 2)}${r}" s="1"><v>${round1(d)}</v></c>`); }
      rows.push(`<row r="${r}">${cells.join("")}</row>`);
    }
    const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', RNS = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    const z = new JSZip();
    z.file("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>');
    z.file("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    z.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook ${NS} ${RNS}><sheets><sheet name="${xesc(name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`);
    z.file("xl/_rels/workbook.xml.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    z.file("xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet ${NS}><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0"/></numFmts><fonts count="1"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
    z.file("xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet ${NS}><dimension ref="A1:${last}${L.stages + 1}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>${rows.join("")}</sheetData></worksheet>`);
    return z.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", compression: "DEFLATE" });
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

  const api = { LAYOUTS, COLLAR_ROWS, fileName, perfsCSV, perfsXLSX, collarsCSV, build, download };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PrologueExport = api;
})(typeof window !== "undefined" ? window : globalThis);
