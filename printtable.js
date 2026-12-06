/* Printable perf table for one well: every stage kept whole on a page (breaks only between stages),
   the well name in the header and footer of every page, page numbers. Opens in a new tab and brings up Print. */
window.PerfTable=(()=>{
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const css=s=>String(s??'').replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/[\r\n]+/g,' ');   // for CSS content strings
const num=v=>{if(v===''||v==null)return null;const n=+String(v).replace(/,/g,'');return isFinite(n)?n:null};
const f1=v=>{const n=num(v);return n==null?'':(Math.sign(n)*Math.round(Math.abs(n)*10+1e-9)/10).toFixed(1)};

function html(d){
  const st=(d.stages||[]).filter(s=>num(s.plug)!=null||(s.perfs||[]).some(p=>num(p)!=null));
  const hasShots=st.some(s=>(s.shots||[]).some(x=>x!=null));
  const nPerf=st.reduce((a,s)=>a+(s.perfs||[]).filter(p=>num(p)!=null).length,0),nPlug=st.filter(s=>num(s.plug)!=null).length;
  const name=d.name||'Well',sub=[d.uwi,d.company].filter(Boolean).join(' · ');
  const col=d.colour||{bg:'#FFA500',fg:'#000'};
  const cols=hasShots?5:4;
  const body=st.map(s=>{
    const perfs=(s.perfs||[]).map((p,k)=>({k:k+1,d:num(p),sh:(s.shots||[])[k]})).filter(p=>p.d!=null);
    const rows=1+(perfs.length||1);
    const plug=num(s.plug);
    return `<tbody class="stg"><tr class="plug"><th rowspan="${rows}" class="sn">${esc(s.n)}</th><td class="lab">Plug</td><td class="dep">${plug==null?'<span class="none">no plug</span>':f1(plug)}</td>${hasShots?'<td></td>':''}<td class="ck"></td></tr>`+
      perfs.map(p=>`<tr><td class="lab">Perf ${p.k}</td><td class="dep">${f1(p.d)}</td>${hasShots?`<td class="sh">${p.sh!=null?esc(p.sh):''}</td>`:''}<td class="ck"></td></tr>`).join('')+
      (perfs.length?'':`<tr><td class="lab" colspan="${cols-1}"><span class="none">no perfs (plug only)</span></td></tr>`)+
      `</tbody>`;
  }).join('');
  const foot=`${name}${d.uwi?'  ·  '+d.uwi:''}`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name)} perf table</title>
<style>
@page{size:letter portrait;margin:0.65in 0.55in 0.6in 0.55in;
  @top-left{content:"${css(name)}";font:700 13pt Arial,Helvetica,sans-serif;color:#111}
  @top-right{content:"${css(sub||'Perf table')}";font:9pt Arial,Helvetica,sans-serif;color:#555}
  @bottom-left{content:"${css(foot)}";font:700 10pt Arial,Helvetica,sans-serif;color:#111}
  @bottom-right{content:"Page " counter(page) " of " counter(pages);font:9pt Arial,Helvetica,sans-serif;color:#555}}
html,body{margin:0}body{font:10.5pt/1.25 Arial,Helvetica,sans-serif;color:#111;background:#7a7a7a;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.bar{display:flex;gap:10px;align-items:center;justify-content:center;padding:10px;color:#fff;font-size:14px;flex-wrap:wrap}.bar button{font-size:16px;padding:8px 18px;border-radius:6px;border:0;background:#fff;color:#111;cursor:pointer}
.page{max-width:7.4in;margin:0 auto 20px;background:#fff;padding:0.4in 0.45in;box-shadow:0 2px 10px rgba(0,0,0,.4)}
.title{display:flex;align-items:stretch;gap:12px;margin:0 0 10px}.chip{width:10px;border-radius:3px;background:${col.bg};border:1px solid #333}
.title h1{margin:0;font-size:20pt;line-height:1.1}.title p{margin:2px 0 0;color:#444;font-size:10pt}
table{width:100%;border-collapse:collapse}
thead th{background:#e9e9e9;border:1px solid #888;padding:4px 6px;font-size:9.5pt;text-align:left}
thead th.r{text-align:right}
tbody.stg{break-inside:avoid;page-break-inside:avoid}
tbody.stg tr:first-child>*{border-top:2px solid #111}
td,th.sn{border:1px solid #aaa;padding:2.5px 6px}
th.sn{width:0.75in;text-align:center;vertical-align:middle;font-size:15pt;background:#f4f4f4;border-left:1px solid #888}
tr.plug td{font-weight:700;background:#fafafa}
td.lab{width:1.1in}td.dep{text-align:right;font-variant-numeric:tabular-nums;width:1.4in}
td.sh{text-align:center;width:0.8in}td.ck{width:auto}
.none{color:#888;font-weight:400;font-style:italic}
.note{font-size:8.5pt;color:#555;margin:8px 0 0}
@media print{.bar{display:none}body{background:none}.page{max-width:none;margin:0;padding:0;box-shadow:none}}
</style></head><body>
<div class="bar"><button onclick="print()">Print / Save as PDF</button><span>Letter, portrait. Stages are never split across pages.</span></div>
<div class="page">
<div class="title"><div class="chip"></div><div><h1>${esc(name)} — plug &amp; perf table</h1><p>${esc([d.uwi,d.company,d.province].filter(Boolean).join(' · '))}</p><p>${st.length} stages · ${nPlug} plugs · ${nPerf} perfs${d.file?` · from ${esc(d.file)}`:''}</p></div></div>
<table><thead><tr><th>Stage</th><th></th><th class="r">Depth (m MD)</th>${hasShots?'<th style="text-align:center">Shots</th>':''}<th>✓ / notes</th></tr></thead>${body}</table>
<p class="note">Perf 1 is the deepest perf in each stage. Depths as shown in the program, 1 decimal. Printed from Well Notes Builder v${esc(d.version||'')} · ${esc(d.date||'')}</p>
</div>
<script>${d.noPrint?'':"addEventListener('load',()=>setTimeout(()=>print(),400))"}</script></body></html>`;
}
function open(d){const w=window.open('','_blank');if(!w)return false;w.document.open();w.document.write(html(d));w.document.close();return true}
return {html,open};
})();
