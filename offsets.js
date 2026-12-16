/* Offsets (preview): the perf depth calculator and a quick print of the offset sheets.
   Runs on the stage notes page and the shared pad, after stages.js (uses window.SN).
   - Perf depth calculator: the Data Entry "Use this for figuring out perf depths" block (K71:L96), up to 20 guns,
     same sums and rounding as the sheet; puts the depths into the open stage or copies them for pasting.
   - Print offsets: the stage's offset sheet worked out from the workbook (and what is typed on the form now),
     this stage and the next ones, two stages a page like the workbook or one a page, with text under each stage
     for the client to write beside. Guns with a time fired are crossed out. */
(function(){
'use strict';
if(!window.SN)return;
const _=SN._,$=id=>document.getElementById(id),esc=_.esc,num=_.num,txt=_.txt,fx1=_.fx1;
const fx2=v=>v==null?'':(Math.round(Math.abs(v)*100+1e-9)/100*Math.sign(v)).toFixed(2);
const r1=v=>Math.round(Math.abs(v)*10+1e-9)/10*Math.sign(v);   /* Excel ROUND(x,1): half away from zero */

/* ---------- look ---------- */
document.head.insertAdjacentHTML('beforeend',`<style>
table.offs td.dep input{width:96px}table.offs td.ccl{font-weight:700;font-variant-numeric:tabular-nums;min-width:70px}
table.offs input.shots{width:80px}table.offs .bot{font-size:13px;margin-left:4px;font-variant-numeric:tabular-nums}
table.offs tr.fired td.dep input,table.offs tr.fired td.ccl{text-decoration:line-through;text-decoration-thickness:2px;color:var(--mut)}
table.offs tr.fired td.lbl::after{content:' ✓ fired';color:var(--ok);font-weight:600;font-size:13px}
table.offs tr.plugrow.fired td.lbl::after{content:' ✓ set'}
.pc td{padding:2px 6px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}
.pc td:first-child{width:40px;color:var(--mut)}
#offPrint{display:none}
.osheet{font:12px/1.25 Arial,system-ui,sans-serif;color:#000;background:#fff;break-inside:avoid}
.osheet h4{font:700 18px Arial,sans-serif;margin:0 0 4px;display:flex;justify-content:space-between;gap:8px;border-bottom:2px solid #000;padding-bottom:2px}
.osheet table{border-collapse:collapse}
.osheet td,.osheet th{border:1px solid #000;padding:1px 4px;text-align:right;white-space:nowrap}
.osheet th{font-weight:700;text-align:center;background:#eee}
.osheet .dev td,.osheet .mk td{text-align:center;min-width:46px}
.osheet .mk td{font:700 14px Arial,sans-serif}
.osheet .mk td.xo{background:#ff0}
.osheet .body{display:flex;gap:10px;align-items:flex-start;margin-top:6px}
.osheet .col td{font-size:11px}.osheet .col td.near{background:#9f9;font-weight:700}
.osheet .col td.plg{border-top:2px solid #e4002b}
.osheet .guns td{font-size:15px}.osheet .guns td.l{text-align:left;font-weight:700}
.osheet .guns td.b{font-weight:700}.osheet .guns tr.fired td{text-decoration:line-through;color:#555}
.osheet .guns td.t{font-size:11px;text-align:left;color:#555;border:0;text-decoration:none}
.osheet .sm{font-size:12px;margin-top:4px}.osheet .sm b{font-size:13px}
.osheet .note{white-space:pre-wrap;font:14px/2 Arial,sans-serif;margin-top:8px;border-top:1px solid #000;padding-top:2px}
.oprev{border:1px solid var(--line);padding:8px;background:#fff;overflow:auto;max-height:60vh}
.oprev .osheet{zoom:.62}
@media print{
  body.offp>*:not(#offPrint){display:none!important}
  body.offp #offPrint{display:block}
  body.offp{background:#fff}
  #offPrint .page{display:flex;gap:18px;break-after:page;align-items:flex-start}
  #offPrint .page:last-child{break-after:auto}
  #offPrint .page>.osheet{flex:1 1 0}
  #offPrint.one .osheet{zoom:1.45}
}
</style>`);

/* ---------- drawers (made here, so both pages get them) ---------- */
document.body.insertAdjacentHTML('beforeend',`
<aside class="drawer" id="pcalc" aria-label="Perf depth calculator">
  <h2>Figure out perf depths <button class="small" data-x="pcalc">Close ✕</button></h2>
  <div id="pcalcBody"></div>
</aside>
<aside class="drawer" id="oprint" aria-label="Print offsets">
  <h2>Print offset sheets <button class="small" data-x="oprint">Close ✕</button></h2>
  <div id="oprintBody"></div>
</aside>
<div id="offPrint"></div>`);
const close=()=>{for(const d of document.querySelectorAll('.drawer'))d.classList.remove('open')};
for(const b of document.querySelectorAll('[data-x]'))b.onclick=close;
const open=id=>{const was=$(id).classList.contains('open');close();if(!was)$(id).classList.add('open');return !was};

/* ---------- perf depth calculator ---------- */
/* Same as Data Entry K72:L96: first = bottom; each next = ROUND(previous − spacing, 1); the last = top. */
function spread(bot,top,n){
  if(bot==null||top==null||!(n>=2))return [];
  const sp=(bot-top)/(n-1),o=[bot];
  for(let k=2;k<=n;k++)o.push(r1(k===n?top:o[k-2]-sp));
  return o;
}
let pc=JSON.parse(localStorage.getItem('offs:calc')||'{}');
function stagePerfs(){
  const b=SN.cur,n=SN.stage;if(!b||!n)return [];
  const r0=_.dePlugRow(b.L,n),o=[];
  for(let i=1;i<=b.L.nPerf;i++){const d=num(_.now('Data Entry','D'+(r0+i)));if(d)o.push(d)}
  return o;
}
function openCalc(){
  if(!open('pcalc'))return;
  const p=stagePerfs();
  if(SN.stage&&p.length&&pc.st!==SN.cur.name+':'+SN.stage)pc={bot:Math.max(...p),top:Math.min(...p),n:p.length};
  const max=SN.cur?SN.cur.L.nPerf:20;
  $('pcalcBody').innerHTML=`
  <p class="mut" style="margin-top:0">The Data Entry block "Use this for figuring out perf depths", for up to 20 guns. Spreads the guns evenly from the bottom perf to the top perf, rounded to 0.1 m the same way the sheet does.</p>
  <table class="calc"><tbody>
  <tr><td>Bottom perf (mKB)</td><td><input id="pcBot" class="e n" inputmode="decimal" value="${esc(pc.bot??'')}"></td></tr>
  <tr><td>Top perf (mKB)</td><td><input id="pcTop" class="e n" inputmode="decimal" value="${esc(pc.top??'')}"></td></tr>
  <tr><td>Number of guns (2–20)</td><td><input id="pcN" class="e n" inputmode="numeric" value="${esc(pc.n??'')}"></td></tr>
  <tr><td>Distance bottom to top</td><td class="out" id="pcLen"></td></tr>
  <tr><td>Distance between perfs</td><td class="out" id="pcSp"></td></tr>
  </tbody></table>
  <table class="pc" style="margin-top:8px"><tbody id="pcOut"></tbody></table>
  <div class="row">
    <button class="pri" id="pcPut"${SN.stage?'':' disabled'}>Put into ${SN.stage?'Stage '+SN.stage:'the open stage'}</button>
    <button id="pcCopy">Copy the list</button>
  </div>
  <p class="mut" id="pcMsg" style="font-size:14px"></p>`;
  const go=()=>{
    pc={bot:$('pcBot').value,top:$('pcTop').value,n:$('pcN').value,st:SN.cur&&SN.stage?SN.cur.name+':'+SN.stage:''};localStorage.setItem('offs:calc',JSON.stringify(pc));
    const bot=num(pc.bot),top=num(pc.top),n=Math.min(20,Math.floor(num(pc.n)||0));
    const d=spread(bot,top,n);
    $('pcLen').textContent=bot!=null&&top!=null?fx2(bot-top):'';
    $('pcSp').textContent=d.length?fx2((bot-top)/(n-1)):'';
    $('pcOut').innerHTML=d.map((v,i)=>`<tr><td>${i+1}</td><td>${fx1(v)}</td></tr>`).join('');
    $('pcMsg').innerHTML=bot!=null&&top!=null&&top>bot?'<span class="warn">Top perf is deeper than the bottom perf.</span>':
      d.length>max?`<span class="warn">This workbook holds ${max} guns a stage – only the first ${max} go in. Use the 20-gun notes for more.</span>`:'';
    $('pcPut').disabled=!SN.stage||!d.length;
    return d;
  };
  for(const id of ['pcBot','pcTop','pcN'])$(id).addEventListener('input',go);
  $('pcPut').onclick=()=>{const d=go().slice(0,max).map(fx1);const n=SN.fillGuns(d);$('pcMsg').innerHTML=`<span class="okc">${n} depth${n===1?'':'s'} put into Stage ${SN.stage} (deepest first). Save as usual.</span>`};
  $('pcCopy').onclick=async()=>{const d=go().map(fx1).join('\n');try{await navigator.clipboard.writeText(d);$('pcMsg').innerHTML='<span class="okc">Copied – paste into Data Entry column D.</span>'}catch(e){$('pcMsg').textContent='Could not copy: '+e.message}};
  go();
}

/* ---------- offset sheet, worked out ---------- */
async function xoMarkers(b){
  if(b._xo)return b._xo;b._xo=[];
  try{const p=b.paths['1I2'];if(p){const x=await b.zip.file(p).async('string');
    for(const m of x.matchAll(/<cfRule type="cellIs" dxfId="\d+" priority="9\d\d" operator="equal"><formula>([-\d.]+)<\/formula>/g))b._xo.push(+m[1])}}catch(e){}
  return b._xo;
}
function collars(b){
  if(b._col)return b._col;
  const c=b.cells.Collars||{},dep=[],nums=[];
  for(let r=4;r<=1003;r++){const v=num(_.val(b,'Collars','B'+r));if(v==null)break;dep.push(v)}
  /* Collar number (Collars D): counts up from the last short joint (< 8 m), like the sheet */
  for(let i=0;i<dep.length;i++){if(i===0){nums.push(0);continue}const jl=(i+1<dep.length?dep[i+1]:0)-dep[i];nums.push(jl<8?0:nums[i-1]+1)}
  return b._col={dep,nums};
}
async function plugType(b,n){
  if(n===SN.stage&&b===SN.cur){const v=txt(_.now('Stage '+n,'G18'));if(v)return /^plug type$/i.test(v)?'':v}
  for(let k=n;k>=1;k--){await _.sheet(b,'Stage '+k);const c=_.raw(b,'Stage '+k,'G18');if(!c.f)return /^plug type$/i.test(txt(c.v))?'':txt(c.v)}
  return '';
}
async function sheetData(b,n){
  const L=b.L,r0=_.dePlugRow(L,n),live=b===SN.cur&&n===SN.stage,S='Stage '+n;
  await _.sheet(b,S);
  const g=(sh,ref)=>live?_.now(sh,ref):_.val(b,sh,ref);
  const plug=num(g('Data Entry','D'+r0)),pOff=num(g('Data Entry','F'+r0))||0;
  const guns=[];
  for(let i=1;i<=L.nPerf;i++){const d=num(g('Data Entry','D'+(r0+i)));if(!d)continue;
    guns.push({i,d,shots:txt(g('Data Entry','E'+(r0+i))),o:num(g('Data Entry','F'+(r0+i)))||0,t:num(g(S,'B'+(20+i)))})}
  const de=r=>num(g('Data Entry','K'+r));
  const col=collars(b),xo=await xoMarkers(b);
  const mk=[];for(let r=4;r<=32;r+=2){const v=num(_.val(b,'Collars','M'+r));if(v!=null&&v!==0&&plug!=null&&v<plug)mk.push(v)}
  const dev=[5,6,7,8,9].map(r=>({l:txt(_.val(b,'Collars','N'+r)),d:num(_.val(b,'Collars','O'+r))}));
  /* "last perf @" on the offset sheet is the stage before's shallowest perf (where this plug goes above) */
  let last=null;if(n>1){const pr=_.dePlugRow(L,n-1),pl=b===SN.cur&&n-1===SN.stage;
    for(let i=1;i<=L.nPerf;i++){const d=num(pl?_.now('Data Entry','D'+(pr+i)):_.val(b,'Data Entry','D'+(pr+i)));if(d&&(last==null||d<last))last=d}}
  const k9=de(9)||0,k10=de(10)||0,k11=de(11)||0;
  return {n,well:txt(_.val(b,'Data Entry','E3'))||b.well,plug,pOff,pT:num(g(S,'B18')),guns,mk:mk.slice(-10),xo,dev,col,
    near:num(_.val(b,'Data Entry','K3'))??1.5,plugType:await plugType(b,n),last,
    atPerfs:last!=null&&last-pOff>0?last-(pOff+0.5):null,vol:plug!=null?(plug-k11)*k10+k11*k9:null};
}
const hm=v=>{if(v==null)return '';let m=Math.round((v-Math.floor(v))*1440)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
function sheetHtml(s,note){
  const c=s.col;let idx=-1;
  if(s.plug!=null)for(let i=0;i<c.dep.length;i++){if(c.dep[i]<=s.plug)idx=i;else break}
  const crow=[];
  if(idx>=0)for(let k=2;k>=-14;k--){const j=idx+k;if(j<0||j>=c.dep.length){crow.push('<tr><td></td><td></td></tr>');continue}
    const v=c.dep[j],near=Math.abs(v-s.plug)<=s.near;
    crow.push(`<tr><td>${c.nums[j]}</td><td class="${near?'near':''}${k===0?' plg':''}">${fx2(v)}</td></tr>`)}
  const mk=[...s.mk,...Array(10-s.mk.length).fill(null)];
  const mkRow=a=>'<tr>'+a.map(v=>`<td class="${v!=null&&s.xo.some(x=>Math.abs(x-v)<0.005)?'xo':''}">${v==null?'':Math.round(v)}</td>`).join('')+'</tr>';
  const gunRows=s.guns.map(x=>`<tr class="${x.t!=null?'fired':''}"><td>${esc(x.shots)}</td><td class="l">Gun #${x.i}</td><td class="b">${fx1(x.d)}</td><td>${x.o?fx1(x.o):''}</td><td class="b">${fx1(x.d-x.o)}</td><td class="t">${x.t!=null?'<span style="display:inline-block">fired '+hm(x.t)+'</span>':''}</td></tr>`).join('');
  return `<div class="osheet">
  <h4><span>${esc(s.well)}</span><span>Stage ${s.n}</span></h4>
  <table class="dev"><tr><th>Incl˚</th>${s.dev.map(d=>`<td>${esc(d.l)}</td>`).join('')}</tr><tr><th>Depth</th>${s.dev.map(d=>`<td>${d.d?Math.round(d.d):''}</td>`).join('')}</tr></table>
  <table class="mk" style="margin-top:4px"><tr><th rowspan="2">Markers</th>${mkRow(mk.slice(0,5)).slice(4)}${mkRow(mk.slice(5))}</table>
  <div class="body">
    <table class="col"><tr><th>#</th><th>Collar</th></tr>${crow.join('')||'<tr><td colspan="2">no collars</td></tr>'}</table>
    <div>
      <table class="guns">
        <tr><th>Plug type</th><th></th><th>Tool depth</th><th>Offset from W/L</th><th>CCL depth</th><th style="border:0;background:none"></th></tr>
        <tr class="${s.pT!=null&&s.plug?'fired':''}"><td class="l" style="font-weight:400">${esc(s.plugType)}</td><td class="l">Plug</td><td class="b">${s.plug?fx1(s.plug):''}</td><td>${s.pOff?fx1(s.pOff):''}</td><td class="b">${s.plug?fx1(s.plug-s.pOff):''}</td><td class="t">${s.pT!=null&&s.plug?'<span style="display:inline-block">set '+hm(s.pT)+'</span>':''}</td></tr>
        <tr><th># of shots</th><th colspan="5" style="border:0;background:none"></th></tr>
        ${gunRows||'<tr><td colspan="5" style="text-align:left">No perfs this stage</td></tr>'}
      </table>
      <div class="sm">Last perf of the stage before @ <b>${s.last!=null?fx1(s.last):''}</b> &nbsp; · &nbsp; Plug at perfs @ CCL depth <b>${s.atPerfs!=null?fx1(s.atPerfs):''}</b> &nbsp; · &nbsp; Hole volume to plug <b>${s.vol!=null&&s.vol?fx1(s.vol):''}</b></div>
    </div>
  </div>
  ${note?`<div class="note">${esc(note)}</div>`:''}
</div>`;
}

/* ---------- print drawer ---------- */
const nk=b=>'offs:note:'+(b?b.well:'');
const getNote=(b,n)=>{const all=localStorage.getItem(nk(b))||'',one=localStorage.getItem(nk(b)+':'+n)||'';return [all,one].filter(Boolean).join('\n')};
let po=JSON.parse(localStorage.getItem('offs:print')||'{"count":2,"one":false}');
function stagesFrom(b,n,count){
  const o=[];for(let k=n;k<=b.nStages&&o.length<count;k++){const s=_.stageInfo(b,k);if(s.plug||s.perfs.length||k===n)o.push(k)}return o;
}
async function openPrint(){
  if(!open('oprint'))return;
  const b=SN.cur,n=SN.stage;if(!b||!n){$('oprintBody').innerHTML='<p class="mut">Open a stage first.</p>';return}
  $('oprintBody').innerHTML=`
  <p class="mut" style="margin-top:0">This stage and the next ones, worked out from the workbook and what's typed on the form now. Guns with a time are crossed out.</p>
  <div class="row"><label>Stages to print <input id="opCount" class="e n" inputmode="numeric" value="${esc(po.count)}"></label><span class="mut">Stage ${n} and on</span></div>
  <div class="row"><label><input type="radio" name="opLay" value="2"${po.one?'':' checked'}> Two stages a page (like the workbook)</label>
    <label><input type="radio" name="opLay" value="1"${po.one?' checked':''}> One stage a page (room to write)</label></div>
  <h3>Text under every stage <span class="mut" style="text-transform:none">(this well)</span></h3>
  <textarea id="opAll" class="e" style="min-height:90px" placeholder="e.g. the client's checklist to write beside">${esc(localStorage.getItem(nk(b))||'')}</textarea>
  <h3>Text under Stage ${n} only</h3>
  <textarea id="opOne" class="e" style="min-height:60px">${esc(localStorage.getItem(nk(b)+':'+n)||'')}</textarea>
  <div class="row"><button class="pri" id="opGo">Print</button><span class="mut" id="opMsg"></span></div>
  <h3>Preview – Stage ${n}</h3>
  <div class="oprev" id="opPrev"></div>`;
  const prev=async()=>{$('opPrev').innerHTML=sheetHtml(await sheetData(b,n),getNote(b,n))};
  $('opAll').addEventListener('input',e=>{localStorage.setItem(nk(b),e.target.value);prev()});
  $('opOne').addEventListener('input',e=>{const k=nk(b)+':'+n;if(e.target.value)localStorage.setItem(k,e.target.value);else localStorage.removeItem(k);prev()});
  const keep=()=>{po={count:Math.max(1,Math.min(20,Math.floor(num($('opCount').value)||1))),one:document.querySelector('input[name=opLay]:checked').value==='1'};localStorage.setItem('offs:print',JSON.stringify(po))};
  $('opCount').addEventListener('input',keep);for(const r of document.querySelectorAll('input[name=opLay]'))r.onchange=keep;
  $('opGo').onclick=async()=>{keep();await printStages(b,stagesFrom(b,n,po.count),po.one)};
  prev();
}
async function printStages(b,list,one){
  const sh=[];for(const k of list)sh.push(sheetHtml(await sheetData(b,k),getNote(b,k)));
  const per=one?1:2,pages=[];for(let i=0;i<sh.length;i+=per)pages.push('<div class="page">'+sh.slice(i,i+per).join('')+(per===2&&i+1>=sh.length?'<div class="osheet" style="flex:1 1 0"></div>':'')+'</div>');
  const P=$('offPrint');P.className=one?'one':'two';P.innerHTML=pages.join('');
  let st=$('offPage');if(!st){st=document.createElement('style');st.id='offPage';document.head.appendChild(st)}
  st.textContent=`@page{size:letter ${one?'portrait':'landscape'};margin:0.3in}`;
  document.body.classList.add('offp');
  const done=()=>{document.body.classList.remove('offp');st.textContent='';removeEventListener('afterprint',done)};
  addEventListener('afterprint',done);
  setTimeout(()=>{window.print();setTimeout(done,500)},50);
}

addEventListener('keydown',e=>{if(e.key==='Escape')close()});
window.OFFS={openCalc,openPrint,spread,sheetData,sheetHtml,printStages};
})();
