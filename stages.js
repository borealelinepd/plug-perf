/* Stage notes (try-out). Fills one Stage sheet of a well's Boreal Notes workbook from a form,
   then writes only that stage's cells back into the workbook. Everything else in the file is left
   as it was, so the rest of the workbook (other stages, offset sheets, Data Entry) is untouched.
   Works with 7.9.6 (12 perfs a stage) and 7.8.2 (20 perfs): the rows are found from the sheet's own labels. */
(function(){
'use strict';
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const $=id=>document.getElementById(id);
const colNum=s=>[...s].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0);
const colName=n=>{let s='';while(n>0){const m=(n-1)%26;s=String.fromCharCode(65+m)+s;n=(n-1-m)/26}return s};
const parseX=s=>new DOMParser().parseFromString(s,'application/xml');
const serX=d=>{const s=new XMLSerializer().serializeToString(d);return s.startsWith('<?xml')?s:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+s};
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const COLOURS={Red:'#FF0000',Green:'#009900',Blue:'#0000FF',Yellow:'#FFFF00',Cyan:'#00FFFF',Magenta:'#FF00FF',Orange:'#FFA500',Purple:'#800080',Lime:'#00FF00',Pink:'#FFC0CB',Brown:'#A52A2A',Gray:'#595959',Gold:'#FFD700',Teal:'#008080',Navy:'#000080'};
const canHandle=!!window.showOpenFilePicker;

/* ---------- reading a workbook ---------- */
async function loadBook(bytes,name,handle,lastMod){
  const zip=await JSZip.loadAsync(bytes);
  const wb=parseX(await zip.file('xl/workbook.xml').async('string'));
  const rel=parseX(await zip.file('xl/_rels/workbook.xml.rels').async('string'));
  const tgt={};for(const r of rel.documentElement.children)tgt[r.getAttribute('Id')]=r.getAttribute('Target');
  const paths={};
  for(const s of wb.getElementsByTagNameNS(NS,'sheet')){const t=tgt[s.getAttributeNS(RNS,'id')||s.getAttribute('r:id')];paths[s.getAttribute('name')]=t.startsWith('/')?t.slice(1):'xl/'+t}
  const sst=[];const sf=zip.file('xl/sharedStrings.xml');
  if(sf){const d=parseX(await sf.async('string'));for(const si of d.getElementsByTagNameNS(NS,'si')){let t='';for(const x of si.getElementsByTagNameNS(NS,'t'))t+=x.textContent;sst.push(t)}}
  const book={name,handle,lastMod,bytes,zip,paths,sst,docs:{},cells:{}};
  if(!paths['Data Entry']||!paths['Stage 1'])throw new Error(name+' does not look like a Boreal Notes workbook (no Data Entry / Stage 1 sheet)');
  await sheet(book,'Data Entry');await sheet(book,'Stage 1');await sheet(book,'Blaster');await sheet(book,'Collars');
  book.L=layout(book);
  book.nStages=Object.keys(paths).filter(n=>/^Stage \d+$/.test(n)).length;
  book.well=txt(val(book,'Data Entry','E2'))||name.replace(/\.xlsx$/i,'');
  book.colour=COLOURS[txt(val(book,'Data Entry','B2'))]||'#888';
  return book;
}
/* Every cell of a sheet as {f, v}. Shared formulas are expanded for plain one-cell references. */
async function sheet(book,name){
  if(book.cells[name])return book.cells[name];
  const p=book.paths[name];if(!p)return null;
  const d=parseX(await book.zip.file(p).async('string'));
  const cells={},shared={};
  for(const c of d.getElementsByTagNameNS(NS,'c')){
    const ref=c.getAttribute('r'),t=c.getAttribute('t');
    const fe=c.getElementsByTagNameNS(NS,'f')[0],ve=c.getElementsByTagNameNS(NS,'v')[0];
    let v=null;
    if(t==='inlineStr'){v='';for(const x of c.getElementsByTagNameNS(NS,'t'))v+=x.textContent}
    else if(ve){const s=ve.textContent;v=t==='s'?book.sst[+s]:t==='str'||t==='e'?s:t==='b'?s==='1':+s}
    let f=null;
    if(fe){f=fe.textContent||null;if(fe.getAttribute('t')==='shared'){const si=fe.getAttribute('si');if(f)shared[si]={f,ref};else f={si}}}
    cells[ref]={f,v};
  }
  for(const [ref,c] of Object.entries(cells))if(c.f&&typeof c.f==='object'){const m=shared[c.f.si];c.f=m?shiftRef(m.f,m.ref,ref):null}
  book.cells[name]=cells;return cells;
}
function shiftRef(f,from,to){ /* only "=Sheet!A1"-type formulas are needed here */
  const m=f.match(/^((?:'[^']+'|[A-Za-z0-9_ ]+)!)?(\$?)([A-Z]+)(\$?)(\d+)$/);if(!m)return null;
  const a=from.match(/([A-Z]+)(\d+)/),b=to.match(/([A-Z]+)(\d+)/);
  const col=m[2]?m[3]:colName(colNum(m[3])+colNum(b[1])-colNum(a[1]));
  const row=m[4]?m[5]:String(+m[5]+(+b[2])-(+a[2]));
  return (m[1]||'')+m[2]+col+m[4]+row;
}
const raw=(book,sh,ref)=>((book.cells[sh]||{})[ref])||{f:null,v:null};
/* What the cell shows: a typed value, or what a plain reference formula points at (followed through). */
function val(book,sh,ref,depth=0){
  const c=raw(book,sh,ref);
  if(!c.f)return c.v;
  if(depth<(sh==='Data Entry'?200:6)){const m=c.f.match(/^(?:'?([^'!]+)'?!)?\$?([A-Z]+)\$?(\d+)$/);if(m){const s2=m[1]||sh;if(book.cells[s2])return val(book,s2,m[2]+m[3],depth+1)}}
  /* Data Entry shots carry down: IF('Data Entry'!$D20>0,E7,"") */
  const q=c.f.match(/^IF\((?:'Data Entry'!)?\$?D(\d+)>0,([A-Z]+\d+),""\)$/);
  if(q&&sh==='Data Entry'&&depth<200){const d=num(val(book,sh,'D'+q[1]));return d>0?val(book,sh,q[2],depth+1):''}
  return c.v;
}
const txt=v=>v==null?'':String(v).trim();
const num=v=>{if(v==null||v==='')return null;const n=+v;return isFinite(n)?n:null};

/* Rows move between notes versions, so find them from the Stage 1 labels. */
function layout(book){
  const c=book.cells['Stage 1'];let nPerf=0,pooh=33,wit=37,acid=50;
  for(const [ref,x] of Object.entries(c)){
    const m=ref.match(/^([A-Z]+)(\d+)$/),col=m[1],row=+m[2],s=typeof x.v==='string'?x.v.trim():'';
    if(col==='C'&&s==='Perforated Wellbore from')nPerf++;
    if(col==='C'&&s==='Start POOH')pooh=row;
    if(col==='B'&&x.f&&/Run witnessed/.test(x.f))wit=row;
    if(col==='B'&&/^Acid overdisplace/.test(s))acid=row;
  }
  return {nPerf,sh:pooh-33,wit,com:wit+2,ash:acid-50,block:nPerf+1};
}
/* Stage n's rows on Data Entry */
const dePlugRow=(L,n)=>6+(n-1)*L.block;

/* ---------- state ---------- */
const books=[];let cur=null,stage=null,lastOut=null;

/* ---------- wells ---------- */
async function addFiles(list){
  for(const it of list){
    try{
      const file=it.handle?await it.handle.getFile():it.file;
      const b=await loadBook(await file.arrayBuffer(),file.name,it.handle||null,file.lastModified);
      const i=books.findIndex(x=>x.name===b.name);if(i>=0)books[i]=b;else books.push(b);
      if(it.handle)remember(it.handle);
      cur=b;
    }catch(e){$('openMsg').innerHTML='<span class="warn">'+esc(e.message||e)+'</span>'}
  }
  stage=null;renderWells();renderStages();renderForm();
  if(window.SN&&SN.onBooks)SN.onBooks();
}
function renderWells(){
  $('wells').innerHTML=books.map((b,i)=>`<button class="well${b===cur?' on':''}" data-i="${i}"><span class="sw" style="background:${b.colour}"></span>${esc(b.well)}</button>`).join('');
  for(const el of $('wells').children)el.onclick=()=>{cur=books[+el.dataset.i];stage=null;renderWells();renderStages();renderForm()};
  $('empty').textContent=books.length?'':'No well open yet.';
}
$('openBtn').onclick=async()=>{
  if(canHandle){
    try{const hs=await showOpenFilePicker({multiple:true,types:[{description:'Notes workbook',accept:{'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['.xlsx']}}]});
      await addFiles(hs.map(h=>({handle:h})))}catch(e){if(e.name!=='AbortError')$('openFile').click()}
  }else $('openFile').click();
};
$('openFile').onchange=e=>addFiles([...e.target.files].map(f=>({file:f})));

/* Chrome/Edge remember the files picked, so next time it's one click per well. */
const idb=()=>new Promise((res,rej)=>{const r=indexedDB.open('stage-notes',1);r.onupgradeneeded=()=>r.result.createObjectStore('h');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
async function remember(h){try{const d=await idb();d.transaction('h','readwrite').objectStore('h').put({h,t:Date.now()},h.name)}catch(e){}}
async function renderRecent(){
  if(!canHandle)return;
  try{const d=await idb();const all=await new Promise(r=>{const q=d.transaction('h').objectStore('h').getAll();q.onsuccess=()=>r(q.result)});
    all.sort((a,b)=>b.t-a.t);if(!all.length)return;
    $('recent').innerHTML='<span class="mut">Recent:</span> '+all.slice(0,8).map((x,i)=>`<button class="small" data-i="${i}">${esc(x.h.name)}</button>`).join(' ');
    for(const el of $('recent').querySelectorAll('button'))el.onclick=async()=>{const h=all[+el.dataset.i].h;
      if(await h.requestPermission({mode:'readwrite'})!=='granted')return;addFiles([{handle:h}])};
  }catch(e){}
}

/* ---------- stages ---------- */
function stageInfo(b,n){
  const L=b.L,r=dePlugRow(L,n);
  const plug=num(val(b,'Data Entry','D'+r));const perfs=[];
  for(let i=1;i<=L.nPerf;i++){const d=num(val(b,'Data Entry','D'+(r+i)));if(d)perfs.push(d)}
  return {plug,perfs};
}
async function renderStages(){
  $('stagePick').hidden=!cur;if(!cur)return;
  const out=[];
  for(let n=1;n<=cur.nStages;n++){
    const s=stageInfo(cur,n);if(!s.plug&&!s.perfs.length)continue;
    out.push(`<button class="st" data-n="${n}" id="st${n}">${n}<small>${s.plug?fx1(s.plug):s.perfs.length+' perfs'}</small></button>`);
  }
  $('stages').innerHTML=out.join('')||'<span class="warn">No plug or perf depths on Data Entry yet.</span>';
  for(const el of $('stages').children)if(el.dataset.n)el.onclick=()=>openStage(+el.dataset.n);
  // colour the stages already started / done (reads each stage sheet, so do it after drawing)
  for(const el of $('stages').children){if(!el.dataset.n)continue;const n=+el.dataset.n;await sheet(cur,'Stage '+n);el.className='st '+status(cur,n)+(n===stage?' on':'')}
}
function status(b,n){
  const sh='Stage '+n,L=b.L;
  if(num(raw(b,sh,'B'+(34+L.sh)).v)!=null)return 'done';
  for(const r of [8,9,10,11,14,17,18,21,33+L.sh])if(num(raw(b,sh,'B'+r).v)!=null)return 'started';
  return '';
}

/* ---------- the form ---------- */
/* Each input carries data-c="Stage!REF" and a kind; its starting text is kept so only real changes are written. */
const fx1=v=>v==null?'':(Math.round(Math.abs(v)*10+1e-9)/10*Math.sign(v)).toFixed(1); /* Excel's half-away-from-zero */
const t2s=v=>{v=num(v);if(v==null)return '';let m=Math.round((v-Math.floor(v))*1440);if(m>=1440)m-=1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
const s2t=s=>{const m=s.match(/^(\d{1,2}):(\d{2})$/);return m?(+m[1]*60+(+m[2]))/1440:null};
const d2s=v=>{v=num(v);if(v==null)return '';const d=new Date(Date.UTC(1899,11,30)+Math.round(v)*864e5);return d.toISOString().slice(0,10)};
const s2d=s=>{const m=s.match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?Math.round((Date.UTC(+m[1],+m[2]-1,+m[3])-Date.UTC(1899,11,30))/864e5):null};
function shown(kind,v){if(v==null||v==='')return '';if(kind==='time')return t2s(v);if(kind==='date')return d2s(v);if(kind==='num')return num(v)==null?String(v):String(+(+v).toFixed(6));return String(v)}

const TEMPLATE_TXT=new Set(['Blaster in charge','Crew Members(1,2,3…ect)','Client representative name','Plug type','Ball Type','Power Charge']);
function inp(sh,ref,kind,opt={}){
  const b=cur,c=raw(b,sh,ref);
  const linked=!!c.f;            /* a formula: carried from Stage 1 or Data Entry */
  const typed=linked?'':shown(kind,c.v);
  const ph=linked?shown(kind,val(b,sh,ref)):'';
  const type=kind==='date'?'date':'text';   /* times: a plain hh:mm box, always 24 h */
  const carried=linked&&ph!==''&&ph!=='0'&&!TEMPLATE_TXT.has(ph);
  const cls=['e',kind==='num'?'n':'',opt.w?'w':'',carried?'carried':'',opt.cls||''].join(' ');
  const list=opt.list?` list="${opt.list}"`:'';
  const im=kind==='num'?' inputmode="decimal"':kind==='time'?' inputmode="numeric" maxlength="5" autocomplete="off"':'';
  let h=`<input type="${type}" class="${cls}" data-c="${esc(sh+'!'+ref)}" data-k="${kind}" data-o="${esc(typed)}" value="${esc(typed)}" placeholder="${esc(ph)}"${list}${im} title="${esc(sh+' '+ref+(linked?' – carried over: '+c.f:''))}">`;
  if(kind==='time')h+=`<button type="button" class="now" data-now>Now</button>`;
  if(opt.list)h+=`<button type="button" class="pick" data-pick tabindex="-1" title="Show the list">▾</button>`;
  return h;
}
/* "745", "0745", "7:45", "7.45", "19 30" -> "07:45"/"19:30"; anything else is left as typed */
function normT(v){v=String(v||'').trim();if(!v)return '';let m=v.match(/^(\d{1,2})[:.; h]?(\d{2})$/)||v.match(/^(\d{1,2})$/);if(!m)return v;
  const h=+m[1],mi=m[2]==null?0:+m[2];if(h>23||mi>59)return v;return String(h).padStart(2,'0')+':'+String(mi).padStart(2,'0')}
const ro=(v,w)=>`<input readonly value="${esc(v)}" style="width:${w||90}px" tabindex="-1">`;
const x=(lab,html)=>`<span class="x">${html}<span>${esc(lab)}</span></span>`;
const datalist=(id,vals)=>`<datalist id="${id}">${[...new Set(vals.filter(Boolean))].map(v=>`<option value="${esc(v)}">`).join('')}</datalist>`;
function range(b,sh,col,r1,r2){const o=[];for(let r=r1;r<=r2;r++){const v=txt(val(b,sh,col+r));if(v)o.push(v)}return o}

async function openStage(n){
  stage=n;await sheet(cur,'Stage '+n);await sheet(cur,irName(n));
  for(const el of $('stages').children)el.classList.toggle('on',+el.dataset.n===n);
  renderForm();
  restoreDraft();
  if(!(window.SN&&SN.onEdit))$('form').scrollIntoView({behavior:'smooth',block:'start'});
}
function renderForm(){
  const f=$('form');$('dock').hidden=!(cur&&stage);f.hidden=!(cur&&stage);
  closeDrawers();lastOut=null;$('shareBtn').hidden=true;
  if(!cur||!stage){f.innerHTML='';return}
  const b=cur,L=b.L,S='Stage '+stage,sh=L.sh,info=stageInfo(b,stage);
  const t=(r,lab,extra='')=>`<tr><td class="lbl">${esc(lab)}</td><td>${inp(S,'B'+r,'time')}</td><td>${extra}</td></tr>`;
  /* Depths, shots and offsets live on Data Entry (this stage's rows), so a change here goes to the offset sheets,
     the stage sheet and the Notepad columns the same as typing it on Data Entry. Offsets and shots carry down to
     the later stages by formula until they are typed over, like the sheet. */
  const r0=dePlugRow(L,stage),DE='Data Entry';
  const perfRows=[];
  for(let i=0;i<L.nPerf;i++){
    const r=21+i,dr=r0+1+i,d=num(val(b,DE,'D'+dr));
    perfRows.push(`<tr class="gun" data-i="${i}" data-r="${dr}"${d?'':' hidden'}><td class="lbl">Gun #${i+1}</td><td>${inp(S,'B'+r,'time')}</td>
      <td class="dep">${inp(DE,'D'+dr,'num',{de:1})}<span class="bot mut"></span></td><td>${inp(DE,'E'+dr,'text',{de:1,cls:'shots'})}</td>
      <td class="dep">${inp(DE,'F'+dr,'num',{de:1})}</td><td class="ccl dep"></td>
      <td><button type="button" class="small" data-rm title="Take this gun out (the guns below move up)">✕</button></td></tr>`);
  }
  const plugD=num(now(DE,'D'+r0));
  f.innerHTML=`
  <h2>3 · ${esc(b.well)} – Stage ${stage}</h2>
  ${datalist('dlBic',range(b,'Blaster','A',5,14))}${datalist('dlCrew',range(b,'Blaster','B',5,14))}
  ${datalist('dlWit',range(b,'Blaster','F',2,14))}${datalist('dlPlug',[...range(b,'Data Entry','K',22,30),...((window.SN&&SN.extraLists&&SN.extraLists.plug)||[])])}
  ${datalist('dlBall',range(b,'Data Entry','K',31,34))}${datalist('dlPow',powList(b).map(x=>x.name))}
  <datalist id="dlYes"><option value="YES"></datalist>
  <div class="grid2">
    <div class="fld"><label>Date</label>${inp(S,'C5','date')}</div>
    <div class="fld"><label>Blaster in charge</label>${inp(S,'C7','text',{list:'dlBic',w:1})}</div>
    <div class="fld"><label>Crew members</label>${inp(S,'D7','text',{list:'dlCrew',w:1})}</div>
    <div class="fld"><label>Run witnessed by</label>${inp(S,'E'+L.wit,'text',{list:'dlWit',w:1})}</div>
  </div>
  <p class="mut" style="font-size:14px"><i>Slanted text</i> in a box = carried over from the stage before (same as the sheet). Type over it to change it from this stage on.</p>

  <h3>Run times</h3>
  <table class="f"><tbody>
  ${t(8,'E-line ready for next run')}
  ${t(9,'Pick up lubricator, install onto wellhead')}
  ${t(10,'Pressure test lubricator',x('MPa low',inp(S,'D10','num'))+x('MPa high',inp(S,'F10','num')))}
  ${t(11,'Open master, RIH',x('MPa opening pressure',inp(S,'D11','num')))}
  ${t(12,'Switch test @ 100 m')}
  ${t(13,'Switch test @ KOP')}
  ${t(14,'Kick in fluid pump @',x('L/min @',inp(S,'D14','num'))+x('mKB',inp(S,'F14','num')))}
  <tr><td class="lbl">Average PD pressure</td><td></td><td>${x('L/min @',inp(S,'D15','num'))+x('mKB',inp(S,'F15','num'))}</td></tr>
  <tr><td class="lbl">Depth correction</td><td></td><td>${x('L/min @',inp(S,'D16','num'))+x('mKB',inp(S,'F16','num'))}</td></tr>
  ${t(17,'Kicked out pumps @',x('mKB CCL',inp(S,'D17','num'))+x('m³ total H2O pumped',inp(S,'F17','num'))+x('m³ methanol',inp(S,'J17','num')))}
  </tbody></table>

  <h3>Plug</h3>
  <table class="f offs"><thead><tr><th></th><th>Time set</th><th>Plug depth (mKB CE)</th><th></th><th>Offset</th><th>CCL depth</th><th></th></tr></thead><tbody>
  <tr class="plugrow" data-r="${r0}"><td class="lbl">Set bridge plug</td><td>${inp(S,'B18','time')}</td>
      <td class="dep">${inp(DE,'D'+r0,'num',{de:1})}</td><td></td><td class="dep">${inp(DE,'F'+r0,'num',{de:1})}</td><td class="ccl dep"></td><td></td></tr>
  </tbody></table>
  <table class="f"><tbody>
  <tr><td class="lbl">Plug / ball</td><td></td><td>${x('plug type',inp(S,'G18','text',{list:'dlPlug',w:1}))}${x('ball type',inp(S,'J18','text',{list:'dlBall'}))}</td></tr>
  <tr><td class="lbl">Shear time</td><td>${x('seconds',inp(S,'B19','num'))}</td><td>${x('Ω igniter resistance',inp(S,'D19','num'))}${x('plug S/N',inp(S,'G19','text'))}</td></tr>
  <tr><td class="lbl">Weight loss</td><td>${x('lbs',inp(S,'B20','num'))}</td><td>${x('MPa gain on plug P/test',inp(S,'D20','num'))}${x('power charge',inp(S,'G20','text',{list:'dlPow',w:1}))}<div id="powNew" class="row" hidden style="margin:4px 0"></div></td></tr>
  </tbody></table>

  <h3>Perforating</h3>
  <table class="f offs"><thead><tr><th></th><th>Time fired</th><th>Perf depth (mKB)</th><th>Shots</th><th>Offset</th><th>CCL depth</th><th></th></tr></thead><tbody id="gunRows">
  ${perfRows.join('')}
  <tr id="noGuns"><td colspan="7" class="mut">No perfs this stage.</td></tr>
  </tbody></table>
  <div class="row"><button type="button" class="small" id="addGun">+ Add a gun</button>
    <button type="button" class="small" id="calcGun">Figure out perf depths…</button>
    <button type="button" class="small" id="printOff">Print offsets…</button>
    <span class="mut" style="font-size:13px">Depth, shots and offset go on Data Entry. Offsets and shots carry to the later stages until typed over. A row is crossed out once its time is in.</span></div>

  <details class="fold"><summary><h3 style="display:inline">Fluids &amp; waiting</h3> <span class="mut" id="otherSum"></span></summary>
  <div class="grid2">
    <div class="fld"><label>m³ H2O before acid</label>${inp(S,'H12','num')}</div>
    <div class="fld"><label>m³ H2O after acid</label>${inp(S,'H14','num')}</div>
    <div class="fld"><label>Waiting on frac (min)</label>${inp(S,'J8','num')}</div>
    <div class="fld"><label>Greasing WH (min)</label>${inp(S,'J9','num')}</div>
    <div class="fld"><label>Other (min)<span class="link">E-line ready → pick up lubricator</span></label>${inp(S,'J10','num')} <span class="mut" id="otherHM"></span></div>
    <div class="fld"><label>Other – what</label>${inp(S,'H11','text',{w:1})}</div>
  </div>

  </details>
  <h3>Pull out</h3>
  <table class="f"><tbody>
  ${t(33+sh,'Start POOH',x('BRT released',inp(S,'K'+(33+sh),'text',{list:'dlYes'})))}
  ${t(34+sh,'Close master, bleed off (WL at surface)',x('MPa SCIP',inp(S,'D'+(34+sh),'num')))}
  ${t(35+sh,'Lay down lubricator / prepare next run')}
  </tbody></table>

  <h3>Comments</h3>
  <textarea class="e" data-c="${esc(S+'!B'+L.com)}" data-k="text" data-o="${esc(raw(b,S,'B'+L.com).f?'':txt(raw(b,S,'B'+L.com).v))}">${esc(raw(b,S,'B'+L.com).f?'':txt(raw(b,S,'B'+L.com).v))}</textarea>
  `;
  for(const el of f.querySelectorAll('[data-c]'))el.addEventListener('input',changed);
  for(const el of f.querySelectorAll('[data-now]'))el.onclick=()=>{const i=el.previousElementSibling,d=new Date();i.value=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');changed({target:i})};
  wireBoxes(f);otherMins(false);wireGuns(f);wirePow();
  $('saveFileBtn').hidden=!b.handle;
  $('saveFileBtn').textContent='Stage complete – save';$('saveDlBtn').textContent=b.handle?'Save a copy instead':'Stage complete – save a copy';
  $('saveDlBtn').className=b.handle?'':'pri';
  dockMsg();renderAcid();renderBlaster();renderSend();renderIncident();
}
/* ---------- power charges: the Blaster sheet's list, the Explosive inventory 2.6 list, the pad's inventory,
   and any added on this computer. A new one can be added (name + kg NEQ each) so it's offered next time and,
   on the shared pad, goes into the pad's explosives inventory. ---------- */
const POW26=[['3 5/8 Compact',0.456],['Tru-Stage',0.489],['DB #10 slow',0.35],['DB #20 slow',0.46],['DB #10 STD',0.35],['DB #20 STD',0.46],['#7 Eliminator',0.355],['#5.5 Eliminator',0.27]];
const pnorm=v=>String(v||'').toLowerCase().replace(/\s+/g,'');
const myPow=()=>{try{return JSON.parse(localStorage.getItem('sn:pow')||'[]')}catch(e){return []}};
function powList(b){
  const o=[],add=(name,kg,from)=>{name=txt(name);if(!name||/^power charge$/i.test(name)||o.some(x=>pnorm(x.name)===pnorm(name)))return;o.push({name,kg:num(kg),from})};
  for(let r=16;r<=23;r++)add(val(b,'Blaster','A'+r),val(b,'Blaster','B'+r),'sheet');
  for(const [n,k] of POW26)add(n,k,'2.6');
  for(const n of ((window.SN&&SN.extraLists&&SN.extraLists.pow)||[]))add(n,null,'pad');
  for(const x of myPow())add(x.name,x.kg,'pc');
  return o;
}
/* The Blaster sheet's power charge rows (A16:A23, kg in B), with any swap typed on this stage */
function sheetPow(){const o=[];for(let r=16;r<=23;r++){const h=box('Blaster!A'+r);o.push({r,name:txt(h?h.value:val(cur,'Blaster','A'+r))})}return o}
/* Charges no stage of this workbook uses (typed on a stage's power charge, or on this form now): safe to swap out,
   since the stage blaster logs and the Blaster sheet count each charge by its row. */
async function unusedPow(){
  const used=new Set();const S='Stage '+stage;
  for(let n=1;n<=cur.nStages;n++){const sh='Stage '+n;await sheet(cur,sh);const c=raw(cur,sh,'G20');if(n!==stage&&!c.f&&txt(c.v))used.add(pnorm(c.v))}
  const el=box(S+'!G20');if(el)used.add(pnorm(el.value||el.placeholder));
  return sheetPow().filter(x=>x.name&&!used.has(pnorm(x.name)));
}
function wirePow(){
  const S='Stage '+stage,el=box(S+'!G20'),nb=$('powNew');if(!el||!nb)return;
  const check=async()=>{
    const v=txt(el.value),l=powList(cur),hit=l.find(x=>pnorm(x.name)===pnorm(v)),onSheet=sheetPow().some(x=>pnorm(x.name)===pnorm(v));
    if(!v||el.disabled||onSheet){nb.hidden=true;nb.dataset.sig='';return}
    const sig=v;if(!nb.hidden&&nb.dataset.sig===sig)return;nb.dataset.sig=sig;
    const free=await unusedPow();
    nb.hidden=false;
    nb.innerHTML=`<span class="warn" style="font-size:13px">${hit?esc(hit.name)+' isn\'t on this workbook\'s Blaster sheet list.':'New power charge.'}</span>
      <input id="powKg" class="e n" inputmode="decimal" placeholder="kg NEQ each" value="${esc(hit&&hit.kg!=null?hit.kg:'')}">
      ${free.length?`<label style="font-size:13px">swap it in for <select id="powSlot" class="e">${free.map(x=>`<option value="${x.r}">${esc(x.name)}</option>`).join('')}</select></label>`:'<span class="warn" style="font-size:13px">every charge on the Blaster sheet is used on a stage, so it can\'t go on the sheet</span>'}
      <button type="button" class="small" id="powAdd">${free.length?'Swap in':'Add to the list'}</button>
      <span class="mut" style="font-size:13px;flex-basis:100%">Only charges no stage uses are offered, so the blaster logs stay right.</span>`;
    $('powAdd').onclick=async()=>{
      const kg=num($('powKg').value);if(kg==null){$('powKg').focus();return}
      const l2=myPow().filter(x=>pnorm(x.name)!==pnorm(v));l2.push({name:v,kg});localStorage.setItem('sn:pow',JSON.stringify(l2));
      let msg='';
      const slot=$('powSlot')?+$('powSlot').value:null;
      if(slot){const old=sheetPow().find(x=>x.r===slot).name;
        /* hidden boxes: saved with the stage like any other change */
        for(const [col,nv] of [['A',v],['B',String(kg)]]){const c='Blaster!'+col+slot;let h=box(c);
          if(!h){const o=txt(val(cur,'Blaster',col+slot));$('form').insertAdjacentHTML('beforeend',`<input type="hidden" data-c="${esc(c)}" data-k="${col==='B'?'num':'text'}" data-o="${esc(o)}" value="">`);h=box(c)}
          h.value=nv;changed({target:h})}
        msg=`On the Blaster sheet in place of ${old} (saved with the stage).`}
      if(window.SN&&SN.onNewCharge&&!hit){try{msg+=' '+(await SN.onNewCharge(v,kg)||'')}catch(e){msg+=' Not added to the pad: '+(e.message||e)}}
      const dl=$('dlPow');if(dl&&!hit)dl.insertAdjacentHTML('beforeend',`<option value="${esc(v)}">`);
      nb.dataset.sig='';nb.hidden=false;nb.innerHTML='<span class="okc" style="font-size:13px">'+esc(msg||'Added on this computer.')+'</span>';
    };
  };
  el.addEventListener('change',check);el.addEventListener('blur',check);check();
}
/* ---------- depths, shots, offsets: CCL depth = depth − offset; crossed out once the time is in ---------- */
const fx=(v,d)=>v==null?'':(Math.round(Math.abs(v)*10**d+1e-9)/10**d*Math.sign(v)).toFixed(d);
const box=(c)=>document.querySelector(`#form [data-c="${CSS.escape(c)}"]`);
function updGuns(){
  if(!cur||!stage)return;const S='Stage '+stage,f=$('form');if(!f)return;
  const len=num(now(S,'D'+(33+cur.L.sh)))||0;let shown=0;
  for(const tr of f.querySelectorAll('tr.gun,tr.plugrow')){
    const r=tr.dataset.r,d=num(now('Data Entry','D'+r)),o=num(now('Data Entry','F'+r))||0;
    const isPlug=tr.classList.contains('plugrow'),t=isPlug?now(S,'B18'):now(S,'B'+(21+(+tr.dataset.i)));
    const fired=num(t)!=null;
    tr.querySelector('.ccl').textContent=d?fx1(d-o):'';
    tr.classList.toggle('fired',fired&&!!d);
    if(!isPlug){const eEl=box('Data Entry!E'+r),up=+r-cur.L.block;
      if(eEl&&raw(cur,'Data Entry','E'+r).f){const c=d&&up>=6?txt(eEl.value===''&&box('Data Entry!E'+up)?box('Data Entry!E'+up).value:val(cur,'Data Entry','E'+up)):'';eEl.placeholder=c;eEl.classList.toggle('carried',!!c)}
      const dEl=box('Data Entry!D'+r);if(d||(dEl&&dEl===document.activeElement)||tr.dataset.add)tr.hidden=false;
      if(!tr.hidden)shown++;const bt=tr.querySelector('.bot');if(bt)bt.textContent=d&&len?' – '+fx1(d+len):''}
  }
  const ng=$('noGuns');if(ng)ng.hidden=shown>0;
  const nx=f.querySelector('tr.gun[hidden]');$('addGun').disabled=!nx;
  $('addGun').title=nx?'':'This workbook holds '+cur.L.nPerf+' guns a stage'+(cur.L.nPerf<20?' – use the 20-gun notes for more':'');
}
function wireGuns(f){
  $('addGun').onclick=()=>{const tr=f.querySelector('tr.gun[hidden]');if(!tr)return;tr.dataset.add='1';tr.hidden=false;updGuns();const i=tr.querySelector('[data-c*="!D"]');if(i)i.focus()};
  for(const b of f.querySelectorAll('[data-rm]'))b.onclick=()=>removeGun(+b.closest('tr').dataset.i);
  $('calcGun').onclick=()=>window.OFFS&&OFFS.openCalc();
  $('printOff').onclick=()=>window.OFFS&&OFFS.openPrint();
  updGuns();
}
/* A gun added to a stage gets the shots of the gun above it when its own row carries none
   (e.g. the stage before had fewer guns), so the notes and the explosives count stay right. */
function fillShots(){
  const rows=[...$('form').querySelectorAll('tr.gun')];let prev='';
  for(const tr of rows){const r=tr.dataset.r,d=num(now('Data Entry','D'+r)),el=box('Data Entry!E'+r);if(!el)continue;
    const up=+r-cur.L.block,eff=txt(el.value||el.placeholder||(up>=6?val(cur,'Data Entry','E'+up):''));
    if(d&&!eff&&prev){el.value=prev;changed({target:el})}
    if(d)prev=eff||txt(el.value)||prev}
}
/* Take gun i out: the depths and shots below move up one row (offsets stay with the gun position). */
function removeGun(i){
  const rows=[...$('form').querySelectorAll('tr.gun')],set=(el,v)=>{if(el&&el.value!==v){el.value=v;changed({target:el})}};
  for(let k=i;k<rows.length;k++){
    const a=rows[k].dataset.r,nx=rows[k+1];
    for(const col of ['D','E']){const el=box('Data Entry!'+col+a);const src=nx?box('Data Entry!'+col+nx.dataset.r):null;
      set(el,src?src.value:'')}
  }
  for(const tr of rows)delete tr.dataset.add;
  updGuns();
}
/* the perf calculator fills this stage's gun depths (deepest first, like Data Entry) */
function fillGuns(depths){
  if(!cur||!stage)return 0;const rows=[...$('form').querySelectorAll('tr.gun')];let n=0;
  rows.forEach((tr,k)=>{const el=box('Data Entry!D'+tr.dataset.r);const v=k<depths.length?String(depths[k]):'';if(el.value!==v){el.value=v;changed({target:el})}if(k<depths.length){tr.hidden=false;n++}});
  updGuns();return n;
}
let fillingShots=false;
function changed(e){
  const el=e.target;el.classList.toggle('chg',el.value!==el.dataset.o);
  if(stage&&el.dataset.c&&/^Data Entry!D\d+$/.test(el.dataset.c)&&!fillingShots){fillingShots=true;try{fillShots()}finally{fillingShots=false}}
  if(stage&&el.dataset.c&&(/^Data Entry![DEF]\d+$/.test(el.dataset.c)||/!B(18|2\d|3[0-2]|3[3-9]|40)$/.test(el.dataset.c)))updGuns();
  if(stage&&el.dataset.c){const ref=el.dataset.c.split('!')[1];if(ref==='B8'||ref==='B9')otherMins(true)}
  if(window.SN&&SN.onEdit)SN.onEdit(el);   /* the shared pad listens here */
  saveDraft();dockMsg();scheduleAuto();
  if($('acid').classList.contains('open'))calcAcid();
  if($('blaster').classList.contains('open'))renderBlaster();
}
/* Other (J10) = minutes from E-line ready (B8) to pick up lubricator (B9), past midnight too; shown as h:mm over an hour */
const hmText=m=>m==null?'':m<60?m+' min':Math.floor(m/60)+':'+String(m%60).padStart(2,'0');
function otherMins(write){
  const S='Stage '+stage,q=r=>document.querySelector(`#form [data-c="${CSS.escape(S+'!'+r)}"]`);
  const a=q('B8'),b=q('B9'),o=q('J10');if(!a||!b||!o)return;
  const ta=s2t(normT(a.value)),tb=s2t(normT(b.value));
  let m=null;if(ta!=null&&tb!=null){m=Math.round((tb-ta)*1440);if(m<0)m+=1440}
  if(write&&m!=null&&!o.disabled&&o.value!==String(m)){o.value=String(m);changed({target:o})}
  const cur=num(o.value)??num(o.placeholder);$('otherHM').textContent=cur!=null&&cur>=60?'= '+hmText(cur):'';
  $('otherSum').textContent=cur!=null?'· other '+hmText(cur):'';
}
/* Carried to the next stage until changed: blaster, crew, client rep, pump rates and depths, plug type, ball type,
   power charge. The workbook does this itself (each stage links to the one before); the shared pad also passes in
   what the other unit typed on the stage before, in case that stage never went into this unit's workbook. */
const carryRefs=()=>cur?['C7','D7','E'+cur.L.wit,'D14','F14','D15','F15','D16','F16','G18','J18','G20']:[];
function carryIn(vals){
  if(!cur||!stage)return 0;const S='Stage '+stage,plug=num(val(cur,S,'D18'));let n=0;
  for(const ref of carryRefs()){const v=vals&&vals[ref];
    if(v==null||v===''||(!plug&&/^(G18|J18|G20)$/.test(ref)))continue;
    const el=document.querySelector(`#form [data-c="${CSS.escape(S+'!'+ref)}"]`);if(!el||el.disabled||el.value!=='')continue;
    if(el.placeholder===String(v))continue;   /* the workbook already carries it */
    el.value=v;changed({target:el});n++}
  return n;
}
/* Boxes: 24 h times tidied on leaving, ▾ opens the list, Enter / arrows move like Excel. */
function wireBoxes(root){
  for(const el of root.querySelectorAll('input[data-k=time]'))el.addEventListener('blur',()=>{const v=normT(el.value);if(v!==el.value){el.value=v;changed({target:el})}});
  for(const b of root.querySelectorAll('[data-pick]'))b.onclick=()=>{const i=b.previousElementSibling;i.focus();try{i.showPicker()}catch(e){}};
}
const navable=()=>[...document.querySelectorAll('#form input:not([type=hidden]):not([readonly]):not(:disabled),#form select:not(:disabled),#form textarea:not(:disabled),.drawer.open input:not([readonly]):not(:disabled),.drawer.open select:not(:disabled)')].filter(e=>e.offsetParent);
function moveFrom(el,dir){
  const all=navable(),i=all.indexOf(el);if(i<0)return false;let t=null;
  if(dir==='next')t=all[i+1];else if(dir==='prev')t=all[i-1];
  else{const r=el.getBoundingClientRect(),cx=r.left+r.width/2;let best=1e9;
    for(const e of all){if(e===el)continue;const q=e.getBoundingClientRect(),dy=dir==='down'?q.top-r.bottom:r.top-q.bottom;if(dy<-4)continue;
      const score=Math.max(0,dy)*3+Math.abs(q.left+q.width/2-cx);if(score<best){best=score;t=e}}}
  if(!t)return false;t.focus();if(t.select&&t.type!=='date')t.select();t.scrollIntoView({block:'nearest'});return true;
}
addEventListener('keydown',e=>{
  const el=e.target;if(!el||!el.matches||!el.matches('#form input,#form select,#form textarea,.drawer input,.drawer select'))return;
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.key==='Enter'&&el.tagName!=='TEXTAREA'){if(moveFrom(el,e.shiftKey?'prev':'next'))e.preventDefault();return}
  if(el.tagName==='TEXTAREA'||el.tagName==='SELECT'||el.type==='date'||el.list)return;   /* lists use the arrows themselves */
  const at=el.selectionStart,end=el.selectionEnd,len=el.value.length;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(moveFrom(el,e.key==='ArrowDown'?'down':'up'))e.preventDefault()}
  else if(e.key==='ArrowRight'&&at===len&&end===len){if(moveFrom(el,'next'))e.preventDefault()}
  else if(e.key==='ArrowLeft'&&at===0&&end===0){if(moveFrom(el,'prev'))e.preventDefault()}
});
const allInputs=()=>[...document.querySelectorAll('[data-c]')];
const dirty=()=>allInputs().filter(el=>el.value!==el.dataset.o);
function dockMsg(){const n=dirty().length;$('dockMsg').innerHTML=n?`<b>${n}</b> change${n>1?'s':''} not in the workbook yet (kept on this computer${cur&&cur.handle?', saving shortly':' – Ctrl+S to save'})`:(cur&&cur.handle?'<span class="mut">Saves itself into '+esc(cur.name)+' as you go. Ctrl+S saves now.</span>':'<span class="mut">Opened as a copy, so it can\'t save itself: Ctrl+S or the red button downloads the workbook. Open it with Edge or Chrome\'s Open button to save straight into the file.</span>')}

/* Unsaved typing is kept in the browser, so closing the tab mid-stage loses nothing. */
const draftKey=()=>cur&&stage?'sn:'+cur.name+':'+stage:null;
function saveDraft(){const k=draftKey();if(!k)return;const d={};for(const el of dirty())d[el.dataset.c]=el.value;if(Object.keys(d).length)localStorage.setItem(k,JSON.stringify(d));else localStorage.removeItem(k)}
function restoreDraft(){const k=draftKey();if(!k)return;let d;try{d=JSON.parse(localStorage.getItem(k)||'null')}catch(e){}if(!d)return;
  let n=0;for(const el of allInputs())if(el.dataset.c in d){el.value=d[el.dataset.c];el.classList.toggle('chg',el.value!==el.dataset.o);n++}
  dockMsg();if(n)$('dockMsg').innerHTML+=' – <b>restored from last time</b>';
  if($('irOn')&&allInputs().some(el=>/ Incident!/.test(el.dataset.c)&&el.value)){$('irOn').hidden=false;$('irOff').hidden=true}
  renderBlaster();calcAcid();}

/* What the stage would read now: the form where filled, else the workbook. */
function now(sh,ref){
  const el=document.querySelector(`[data-c="${CSS.escape(sh+'!'+ref)}"]`);
  if(el&&el.value!==''){const k=el.dataset.k;if(k==='time')return s2t(el.value);if(k==='date')return s2d(el.value);if(k==='num')return num(el.value);return el.value}
  if(el&&el.value===''&&el.dataset.o!=='')return null;   /* cleared in the form */
  return val(cur,sh,ref);
}

/* ---------- acid calculator: the stage sheet's own formulas ---------- */
const ACID_DE=[[5,'Acid volume'],[6,'Acid overdisplace volume (hole volume +)'],[7,'Surface iron volume'],[8,'Buffer before acid hits perfs'],
  [9,'Capacity above the crossover (usually 5.5")'],[10,'Capacity below the crossover (or the only casing)'],[11,'Depth of crossover'],
  [12,'Depth when at max rate'],[13,'Depth when at Hz speed'],[14,'Vertical pump rate'],[15,'Vertical line speed'],[16,'Horizontal line speed'],[17,'Horizontal max pump rate']];
const ACID_ONCE=[7,9,10,11];   /* set once per well: tucked away under "Casing & crossover" */
function renderAcid(){
  if(!cur||!stage){$('acidBody').innerHTML='';return}
  const S='Stage '+stage,a=cur.L.ash,choice=txt(val(cur,'Data Entry','K19'))||'Plug Depth';
  const row=([r,l])=>`<tr><td>${esc(l)}</td><td>${inp('Data Entry','K'+r,'num')}</td></tr>`;
  const once=localStorage.getItem('sn:acidOnceOpen')==='1';
  $('acidBody').innerHTML=`
  <p class="mut" style="margin-top:0">Same sums as the Acid Calculator on the stage sheet. The well's numbers live on Data Entry (column K), so a change here goes to every stage when you save.</p>
  <table class="calc"><tbody>
  <tr><td>Depth to use</td><td><select class="e" data-c="Data Entry!K19" data-k="text" data-o="${esc(choice)}">${['Plug Depth','Bottom Perf Depth','Top Perf Depth'].map(o=>`<option${o===choice?' selected':''}>${o}</option>`).join('')}</select></td></tr>
  <tr><td>Depth (mKB)</td><td class="out" id="aDepth"></td></tr>
  <tr><td><b>Start acid at wireline depth</b></td><td class="out big" id="aStart"></td></tr>
  </tbody></table>
  <div id="wellPic" style="margin:8px 0 2px"></div>
  <p id="wellSay" style="margin:0 0 8px;font-size:14px"></p>
  <table class="calc"><tbody>
  <tr><td colspan="2"><h3 style="margin-top:4px">Speed calculator <span class="mut" style="text-transform:none">(in Hz once at max rate)</span></h3></td></tr>
  <tr><td>Current depth</td><td>${inp(S,'K'+(48+a),'num')}</td></tr>
  <tr><td>Current volume behind acid</td><td>${inp(S,'K'+(49+a),'num')}</td></tr>
  <tr><td>Volume from now to bottom</td><td class="out" id="aF56"></td></tr>
  <tr><td>Minutes left of pumping</td><td class="out" id="aF57"></td></tr>
  <tr><td><b>Speed to use in the Hz</b> <span class="mut" id="aSec"></span></td><td class="out big" id="aSpd"></td></tr>
  <tr><td colspan="2" id="aPlan" style="font-size:13px"></td></tr>
  <tr><td>If we run the Hz at <span class="mut">(m/min)</span></td><td><input id="aMy" class="n" inputmode="decimal" placeholder="speed"></td></tr>
  <tr><td>Spacer between acid and ${esc(choice==='Plug Depth'?'plug':'perfs')} at bottom</td><td class="out" id="aMyOut"></td></tr>
  <tr><td class="mut">Sheet's formula (same once in the Hz)</td><td class="out mut" id="aK51"></td></tr>
  <tr><td colspan="2"><h3>Results</h3></td></tr>
  <tr><td>Total vol to plug, with surface iron</td><td class="out" id="aD60"></td></tr>
  <tr><td>Total volume behind acid, with buffer</td><td class="out" id="aD61"></td></tr>
  <tr><td>Total behind till acid hits perfs</td><td class="out" id="aD62"></td></tr>
  <tr><td>Total volume with overdisplacement</td><td class="out" id="aD63"></td></tr>
  <tr><td>Start depth at Hz rates and speed</td><td class="out" id="aE46"></td></tr>
  <tr><td>Acid start depth in vertical</td><td class="out" id="aE54"></td></tr>
  <tr><td>Acid spacer to plug when set (m³)</td><td class="out" id="aH16"></td></tr>
  <tr><td colspan="2"><h3>Acid &amp; pumping</h3></td></tr>
  ${ACID_DE.filter(([r])=>!ACID_ONCE.includes(r)).map(row).join('')}
  </tbody></table>
  <details id="acidOnce"${once?' open':''} style="margin-top:10px"><summary style="cursor:pointer;font-weight:700;min-height:36px;padding-top:6px">Casing &amp; crossover <span class="mut" style="font-weight:400" id="onceSum"></span></summary>
  <table class="calc"><tbody>${ACID_DE.filter(([r])=>ACID_ONCE.includes(r)).map(row).join('')}</tbody></table></details>
  <table class="calc" hidden><tbody>
  <tr><td colspan="2"><h3>If starting acid at surface</h3></td></tr>
  <tr><td>Depth once off acid</td><td>${inp(S,'K'+(56+a),'num')}</td></tr>
  <tr><td>Acid rate less than</td><td class="out" id="aK53"></td></tr>
  <tr><td>Vert rate once off acid</td><td class="out" id="aK57"></td></tr>
  </tbody></table>`;
  for(const el of $('acidBody').querySelectorAll('[data-c]'))el.addEventListener('input',changed);
  for(const el of $('acidBody').querySelectorAll('[data-now]'))el.remove();
  const my=$('aMy');my.value=localStorage.getItem('sn:myspd:'+draftKey())||'';my.addEventListener('input',()=>{localStorage.setItem('sn:myspd:'+draftKey(),my.value);calcAcid()});
  $('acidOnce').addEventListener('toggle',e=>localStorage.setItem('sn:acidOnceOpen',e.target.open?'1':'0'));
  calcAcid();
}

/* ---------- the well picture in the acid calculator ----------
   Not to scale: vertical to the 30° depth, a bend to the 90° depth, then the lateral (Collars O5 and O9).
   Acid position: the wellbore volume from surface (surface iron + capacity × depth, the same sums as the
   sheet) equals the volume pumped behind the acid at the acid's tail, and that plus the acid volume at its head. */
function wellGeom(b){
  const col=b.cells['Collars']||{};let td=0;
  for(const [ref,c] of Object.entries(col))if(/^B\d+$/.test(ref)&&typeof c.v==='number'&&c.v>td)td=c.v;
  for(let n=1;n<=b.nStages;n++){const s=stageInfo(b,n);for(const d of [s.plug,...s.perfs])if(d&&d>td)td=d}
  const markers=[];for(let r=4;r<=33;r+=2){const t=num(val(b,'Collars','M'+r));if(t)markers.push(t)}
  let kop=num(val(b,'Collars','O5')),land=num(val(b,'Collars','O9'));
  if(!(kop>0&&land>kop&&land<td)){kop=td*0.35;land=td*0.45}
  return {td:td*1.01,kop,land,markers};
}
function drawWell(o){
  const b=cur,g=b._geom||(b._geom=wellGeom(b));
  const W=520,H=270,x0=34,y0=18,Lv=120,R=72,xl0=x0+R,yl=y0+Lv+R,xEnd=W-16;
  const pos=md=>{md=Math.max(0,Math.min(g.td,md));
    if(md<=g.kop)return [x0,y0+Lv*md/g.kop,'v'];
    if(md<=g.land){const t=(md-g.kop)/(g.land-g.kop)*Math.PI/2;return [x0+R-R*Math.cos(t),y0+Lv+R*Math.sin(t),t>Math.PI/4?'l':'c']}
    return [xl0+(xEnd-xl0)*(md-g.land)/(g.td-g.land),yl,'l']};
  const seg=(a,z)=>{const n=Math.max(2,Math.ceil(Math.abs(z-a)/(g.td/200)));let p='';for(let i=0;i<=n;i++){const q=pos(a+(z-a)*i/n);p+=(i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)}return p};
  const tick=(md,c,w=1.5,len=7)=>{const [x,y,k]=pos(md);return k==='l'?`<line x1="${x}" y1="${y-len}" x2="${x}" y2="${y+len}" stroke="${c}" stroke-width="${w}"/>`:`<line x1="${x-len}" y1="${y}" x2="${x+len}" y2="${y}" stroke="${c}" stroke-width="${w}"/>`};
  let s=`<path d="${seg(0,g.td)}" fill="none" stroke="var(--line)" stroke-width="12" stroke-linecap="round"/>`;
  s+=`<path d="${seg(0,g.td)}" fill="none" stroke="var(--mut)" stroke-width="1"/>`;
  const labels=[];const lab=(md,t,c,bold)=>labels.push({md,t,c,bold});
  /* plugs already set below this stage (the earlier stages) */
  for(let n=1;n<stage;n++){const p=stageInfo(b,n).plug;if(p)s+=tick(p,'var(--mut)',2,5)}
  for(const m of g.markers)s+=tick(m,'#2a6fdb',1.5,5);
  if(o.xo)lab(o.xo,'X/O '+fx1(o.xo),'#2a6fdb');
  lab(g.kop,'30° '+Math.round(g.kop),'var(--mut)');lab(g.land,'90° '+Math.round(g.land),'var(--mut)');
  const info=stageInfo(b,stage);for(const p of info.perfs)s+=tick(p,'var(--red)',1.5,5);
  if(o.plug){s+=tick(o.plug,'var(--red)',4,9);lab(o.plug,'Plug '+fx1(o.plug),'var(--red)',1)}
  if(o.start!=null&&isFinite(o.start)&&o.start>0){const [x,y,k]=pos(o.start);s+=k==='l'?`<line x1="${x}" y1="${y-14}" x2="${x}" y2="${y+14}" stroke="#b000b0" stroke-dasharray="3 2" stroke-width="1.5"/>`:`<line x1="${x-14}" y1="${y}" x2="${x+14}" y2="${y}" stroke="#b000b0" stroke-dasharray="3 2" stroke-width="1.5"/>`;lab(o.start,'start acid '+Math.round(o.start),'#b000b0')}
  if(o.acidTop!=null){s+=`<path d="${seg(o.acidTop,o.acidBot)}" fill="none" stroke="#b000b0" stroke-width="10" stroke-linecap="butt" opacity=".85"/>`;lab((o.acidTop+o.acidBot)/2,'Acid','#b000b0',1)}
  if(o.tool!=null){const [x,y]=pos(o.tool);s+=`<circle cx="${x}" cy="${y}" r="6" fill="var(--ink)"/>`;lab(o.tool,'Tool '+Math.round(o.tool),'var(--ink)',1)}
  /* labels. Beside the vertical: stacked downward. Along the lateral and lower bend: one row above the line for
     what matters now (plug, tool, acid, start acid) and one row below for the reference depths (30°, 90°, X/O).
     In each row the labels are pushed sideways so they never overlap, with a slanted leader back to the point. */
  const side=[],up=[],down=[];let out='';
  const font=(L)=>`fill="${L.c}" font-size="11" font-weight="${L.bold?700:400}"`;
  for(const L of labels.sort((p,q)=>p.md-q.md)){const [x,y,k]=pos(L.md);L.x=x;L.y=y;L.w=L.t.length*6.6+6;
    if(k==='l')(/^(X\/O|30°|90°)/.test(L.t)?down:up).push(L);
    else{let ly=y+4;while(side.some(v=>Math.abs(v-ly)<13))ly+=13;side.push(ly);out+=`<text x="${x+12}" y="${ly}" ${font(L)}>${esc(L.t)}</text>`}}
  const lay=(row,ly,dir)=>{row.sort((p,q)=>p.x-q.x);let right=-1e9;
    for(const L of row){L.lx=Math.max(L.x,right+L.w/2+4);right=L.lx+L.w/2}
    let over=right-(W-2);for(let i=row.length-1;i>=0&&over>0;i--){const L=row[i];L.lx-=over;const nxt=row[i-1];over=nxt?(nxt.lx+nxt.w/2+4)-(L.lx-L.w/2):0}
    for(const L of row){L.lx=Math.max(L.w/2,L.lx);
      out+=`<line x1="${L.x}" y1="${L.y+dir*6}" x2="${L.lx}" y2="${ly-(dir<0?-3:10)}" stroke="${L.c}" stroke-width=".7"/><text x="${L.lx}" y="${ly}" text-anchor="middle" ${font(L)}>${esc(L.t)}</text>`}};
  lay(up,yl-46,-1);lay(down,yl+24,1);
  s+=out+`<text x="${x0-6}" y="${y0-6}" font-size="10" fill="var(--mut)">0</text><text x="${xEnd}" y="${yl+44}" text-anchor="end" font-size="10" fill="var(--mut)">${Math.round(g.td)} m · not to scale</text>`;
  $('wellPic').innerHTML=`<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;display:block;font-family:system-ui">${s}</svg>`;
}
function calcAcid(){
  if(!cur||!stage||!$('aDepth'))return;
  const S='Stage '+stage,L=cur.L,a=L.ash,de=r=>num(now('Data Entry','K'+r))||0;
  const choice=now('Data Entry','K19')||'Plug Depth';
  const perfs=[];for(let i=0;i<L.nPerf;i++){const d=num(val(cur,S,'D'+(21+i)));if(d)perfs.push(d)}
  const D18=num(val(cur,S,'D18'));
  const D49=choice==='Plug Depth'?D18:choice==='Bottom Perf Depth'?(num(val(cur,S,'D21'))||null):(perfs.length?Math.min(...perfs):D18);
  const D50=de(6),D51=de(7),D52=de(5),D53=de(8),D54=de(9),D55=de(10),D56=de(11),D57=de(12),D58=de(13),D64=de(14),D65=de(15),D66=de(16),D67=de(17);
  const ok=D49!=null;
  const D59=D54*D56,D60=(D49-D56)*D55+D59+D51,D61=D60-D52-D53,D62=D60-D52,D63=D60+D50;
  const E46=D49-((D60-D53)/D67)*D66,E47=D49-(D58===0?D57:D58),E48=E47/D66,E49=E48*D67;
  const E55=Math.max(0,(D58-D57)/D65*D67),E50=E49+E55,E51=(D60-D53)-E50,E52=E51/D64,E53=E52*D65,E54=D57-E53;
  const mround=(v,m)=>Math.sign(v)*Math.round(Math.abs(v)/m+1e-9)*m;
  const D68=E46>D57?mround(E46,25):E46<D57?mround(E54,25):NaN;
  const K48=num(now(S,'K'+(48+a))),K49=num(now(S,'K'+(49+a))),K56=num(now(S,'K'+(56+a)));
  const F56=D61-(K49||0),F57=F56/D67,K51=K48==null?NaN:(D49-K48)/F57;
  const K53=E51-D52,K54=(D57-(K56||0))/D65,K57=K53/K54;
  const f=(v,d=1)=>ok&&isFinite(v)?v.toFixed(d):'–';
  $('aDepth').textContent=D49==null?'–':fx1(D49);
  $('aStart').textContent=f(D68,0);$('aD60').textContent=f(D60,2);$('aD61').textContent=f(D61,2);$('aD62').textContent=f(D62,2);$('aD63').textContent=f(D63,2);
  $('aE46').textContent=f(E46);$('aE54').textContent=f(E54);$('aH16').textContent=f(D60-(D52+(num(now(S,'H14'))||0)),1); /* sheet H16: D60-(H13+H14), H13 = acid volume */
  /* Speed to use in the Hz, from wherever the tool is. How crews run it (Bob): the vertical at a set speed
     (Data Entry K15), then the Hz at whatever speed lands the acid where they want it by bottom. So any vertical/
     build left is run at K15 – pumping the vertical rate (K14) down to "depth when at max rate" (K12), the Hz
     max rate (K17) below – and the Hz speed is what spreads the rest of the volume (F56) over the lateral.
     Once in the lateral this is exactly the sheet's own K51. */
  const tgt=D49,hzAt=D58>0?D58:D57;let spd=NaN,sec='',plan='',mins=NaN;
  if(K48!=null&&K49!=null&&tgt!=null&&D67>0&&F56>0){
    if(K48>=hzAt){sec='in the Hz';spd=(tgt-K48)/(F56/D67);mins=F56/D67}
    else{const vr=D64>0?D64:D67,above=Math.max(0,Math.min(D57,hzAt)-K48),mid=hzAt-Math.max(K48,D57);
      const vVert=D65>0?(vr*above+D67*mid)/D65:NaN,left=F56-vVert,tVert=(hzAt-K48)/D65;
      sec='from '+Math.round(hzAt)+' m';
      if(left>0){spd=(tgt-hzAt)*D67/left;mins=tVert+left/D67;
        plan=`Run the vertical at ${D65} m/min to ${Math.round(hzAt)} m (${vVert.toFixed(1)} m³ pumped), then this speed in the Hz.`}
      else plan=`<span class="warn">Running the vertical at ${D65} m/min pumps ${vVert.toFixed(1)} m³ – more than the ${F56.toFixed(1)} m³ left – so the acid gets to the perfs before you reach the Hz. Run the vertical faster.</span>`;}
  }else if(K48!=null&&K49!=null&&F56<=0)plan='<span class="warn">No volume left: the acid is already at the buffer.</span>';
  $('aSec').textContent=sec?'('+sec+')':'';$('aSpd').textContent=spd>0&&isFinite(spd)?spd.toFixed(1)+' m/min':'–';$('aPlan').innerHTML=plan;
  $('aF56').textContent=f(F56,2);$('aF57').textContent=isFinite(mins)?f(mins,1):f(F57,1);$('aK51').textContent=f(K51,1);$('aK53').textContent=f(K53,2);$('aK57').textContent=f(K57,2);
  /* where the acid is: wellbore volume from surface, same pieces as the sheet's D60 */
  const volAt=x=>D51+(D56>0?D54*Math.min(x,D56)+D55*Math.max(0,x-D56):D55*x);
  const depthAt=v=>{v-=D51;if(v<0)return 0;const top=D56>0?D54*D56:0;
    if(D56>0&&D54>0&&v<=top)return v/D54;if(!(D55>0))return null;return (D56>0?D56:0)+(v-top)/D55};
  let acidTop=null,acidBot=null,say='';
  if(K49!=null&&D52>0&&D55>0){acidTop=depthAt(K49);acidBot=depthAt(K49+D52);
    if(acidTop!=null&&acidBot!=null){
      if(D49!=null){if(acidBot>D49)acidBot=D49;if(acidTop>D49)acidTop=D49}
      const gap=K48!=null?K48-acidBot:null;
      say=`Acid is about <b>${Math.round(acidTop)}–${Math.round(acidBot)} m</b>`+(gap==null?'':gap>=0?`, <b>${Math.round(gap)} m</b> behind the tool (${(volAt(K48)-volAt(acidBot)).toFixed(2)} m³)`:`, <span class="warn">${Math.round(-gap)} m ahead of the tool</span>`)+
        (D49!=null?`; ${(volAt(D49)-volAt(acidBot)).toFixed(2)} m³ to the ${choice==='Plug Depth'?'plug':'perfs'}.`:'.')}}
  else say='<span class="mut">Type the current depth and volume behind acid below to see where the tool and acid are.</span>';
  if(D56>0&&!(D54>0))say+=' <span class="warn">Capacity above the crossover (K9) is blank, so nothing above '+fx1(D56)+' m is counted.</span>';
  /* The other way round: the speed they'll actually run in the Hz -> the spacer left between the acid and the
     target depth when the tool gets there (the sheet aims for the buffer, K8). Volumes are counted from surface
     the same way as the sheet's D60, so spacer m³ = D60 − acid − volume behind acid at bottom. */
  {const my=num($('aMy')&&$('aMy').value);let o='–';
    if(my>0&&K48!=null&&K49!=null&&tgt!=null&&D67>0){
      let pumped;
      if(K48>=hzAt)pumped=(tgt-K48)*D67/my;
      else{const vr=D64>0?D64:D67,above=Math.max(0,Math.min(D57,hzAt)-K48),mid=hzAt-Math.max(K48,D57);pumped=(D65>0?(vr*above+D67*mid)/D65:0)+(tgt-hzAt)*D67/my}
      const sp=D60-D52-K49-pumped,head=depthAt(K49+pumped+D52);
      if(sp>=0)o=`${sp.toFixed(2)} m³ · ${head!=null?Math.round(tgt-head)+' m':''}`+(Math.abs(sp-D53)<0.05?'':` <span class="mut">(aim ${D53} m³)</span>`);
      else o=`<span class="warn">acid ${(-sp).toFixed(2)} m³ past</span>`;
    }
    if($('aMyOut'))$('aMyOut').innerHTML=o;}
  $('wellSay').innerHTML=say;
  $('onceSum').textContent=[D51?'iron '+D51:'',D54?'above '+D54:'',D55?'below '+D55:'',D56?'X/O '+fx1(D56):''].filter(Boolean).join(' · ');
  try{drawWell({plug:D18,xo:D56>0?D56:null,start:isFinite(D68)?D68:null,tool:K48,acidTop,acidBot})}catch(e){$('wellPic').textContent='Well picture: '+e.message}
}

/* ---------- blaster info: the stage sheet's blaster-log block, ready to paste ---------- */
function blasterRows(){
  const b=cur,S='Stage '+stage,L=b.L,sh=L.sh;
  const tv=r=>num(now(S,'B'+r));
  const plug=(num(val(b,S,'D18'))||0)>0,plugSet=tv(18)!=null;
  const eq=item=>{for(let r=16;r<=26;r++)if(txt(val(b,'Blaster','A'+r))===txt(item)&&item!=null&&txt(item)!=='')return num(val(b,'Blaster','B'+r));return null};
  const perf=[];for(let i=0;i<L.nPerf;i++){const r=21+i;perf.push({gun:txt(now(S,'H'+r)),d:num(val(b,S,'D'+r)),t:tv(r)})}
  const brt=txt(now(S,'K'+(33+sh))).toLowerCase()==='yes';
  /* first time in: plug set, then each perf, then POOH if BRT released */
  const times=[tv(18),...perf.map(p=>p.t),brt?tv(33+sh):null];
  const first=times.find(t=>t!=null);
  const date=num(now(S,'C5'));let dt='';
  if(first!=null&&date!=null){const day=first<(tv(8)??-1)?date+1:date;const d=new Date(Date.UTC(1899,11,30)+(day+first)*864e5+30000);
    dt=`${d.getUTCMonth()+1}/${d.getUTCDate()}/${String(d.getUTCFullYear()).slice(2)} ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2,'0')}`}
  const bic=txt(now(S,'C7')),crew=txt(now(S,'D7'));
  const rows=[];
  const add=(K,Lb,M,N)=>rows.push({K,L:Lb,M,N,O:K-N});
  add(plug?1:0,txt(now(S,'G20')),eq(now(S,'G20')),plugSet?1:0);
  const ign=txt(val(b,'Blaster','A24'));
  add(plug?1:0,ign+' '+txt(now(S,'D19'))+'Ohms',eq(ign),plugSet?1:0);
  add(tv(9)!=null?1:0,txt(val(b,'Blaster','A25')),eq(val(b,'Blaster','A25')),brt?1:0);
  const guns=[];for(let r=29;r<=37;r++){const g=txt(val(b,'Blaster','A'+r));
    const k=g?perf.filter(p=>p.gun===g).length:0;
    const n=g?perf.filter(p=>p.gun===g&&p.t!=null).length:0;guns.push({K:k,L:g,M:num(val(b,'Blaster','B'+r)),N:n,O:k-n})}
  add(guns.reduce((s,g)=>s+g.K,0),txt(val(b,'Blaster','A26')),eq(val(b,'Blaster','A26')),guns.reduce((s,g)=>s+g.N,0));
  rows.push(...guns);
  const neq=rows.reduce((s,r)=>s+(r.N>0&&r.M?r.N*r.M:0),0);
  const items=rows.slice(0,9).reduce((s,r)=>s+r.K,0);   /* the sheet's K71 sums K72:K80 */
  const head={B:bic,C:crew,D:dt,E:txt(val(b,'Data Entry','E1')),F:txt(val(b,'Data Entry','J1')),G:txt(val(b,'Data Entry','J2')),H:txt(val(b,'Data Entry','E2')),I:S,J:txt(val(b,'Blaster','C5')),
    K:items+' Items',L:neq>0?S+' total NEQ used - '+(+neq.toFixed(6))+' Kg':'',M:'',N:'',O:'',P:'yes',Q:'yes',R:'yes',S:'yes'};
  const body=rows.map(r=>({B:bic,C:crew,D:r.K>0?dt:'',E:'',F:'',G:'',H:'',I:'',J:'',K:r.K,L:r.L,M:r.M==null?'':r.M,N:r.N,O:r.O,P:'',Q:'',R:'',S:''}));
  return {head,body};
}
const BL_COLS='BCDEFGHIJKLMNOPQRS'.split('');
const BL_HEAD=['Blaster','Crew Members','Date/Time','Company','Location','Province','Well','Stage','Initiating system','Amount of explosives taken from day magazine','Explosive type','Explosive quantity per type (kg)','Fired','Not fired and returned to Day Magazine','Stray Voltage Check  (Y/N)','Ground lines Attached (Y/N)','Blast area secure (Y/N)','Post Blast area Cleaned and inspected (Y/N)'];
function renderBlaster(){
  if(!cur||!stage){$('blBody').innerHTML='';return}
  const {head,body}=blasterRows(),used=body.filter(r=>r.K>0);
  $('blBody').innerHTML=`
  <p class="mut" style="margin-top:0">The stage sheet's blaster-log rows (the ones with something taken from the day magazine), worked out from what's filled in above. Copy, then paste into the Blaster Log.</p>
  <div class="row"><button class="pri" id="blCopy">Copy rows</button><button id="blCopyH">Copy with headings</button><span id="blMsg" class="mut"></span></div>
  <div style="overflow:auto"><table class="bl"><thead><tr>${BL_HEAD.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>
  ${[head,...body].map((r,i)=>`<tr class="${i&&!(r.K>0)?'zero':''}">${BL_COLS.map(c=>`<td>${esc(r[c])}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div>
  <p class="mut" style="font-size:13px">Grey rows have nothing taken and are left out of the copy (same as filtering the sheet). ${used.length?'':'<b>Nothing taken yet</b> – fill in the times above.'}</p>
  <h3>Paste the blaster's own info here</h3>
  <p class="mut" style="margin-top:0;font-size:14px">If the blaster sends their info (shooting software summary etc.), paste it here and it goes into this stage's comments when you save.</p>
  <textarea id="blPaste" placeholder="Paste here"></textarea>`;
  const tsv=withHead=>[...(withHead?[BL_HEAD]:[]),...[head,...used].map(r=>BL_COLS.map(c=>r[c]))].map(r=>r.join('\t')).join('\r\n');
  const copy=async h=>{try{await navigator.clipboard.writeText(tsv(h));$('blMsg').textContent='Copied '+(used.length+1)+' rows.'}catch(e){$('blMsg').textContent='Copy blocked by the browser: '+e.message}};
  $('blCopy').onclick=()=>copy(false);$('blCopyH').onclick=()=>copy(true);
  const ta=$('blPaste');
  ta.value=localStorage.getItem('snbl:'+draftKey())||'';
  ta.oninput=()=>{localStorage.setItem('snbl:'+draftKey(),ta.value)};
}

/* ---------- incident report: only when a stage needs one ----------
   A copy of the workbook's own "Incident Report(copy first)" sheet, named "Stage N Incident" and put right after
   the stage's sheet (what crews do by hand now), filled from the form. Can be filled in after the stage is done. */
const IR='Incident Report(copy first)';
const irName=n=>'Stage '+n+' Incident';
const IR_FIELDS=[['B8','Date','date'],['B9','Run','text'],['B10','Location','text'],['B11','Incident type','text'],['B12','NPT time recorded','text'],
  ['B13','Wireline unit #','text'],['B14','OSR name','text'],['B15','Boreal crew names','text']];
const IR_LINES=22;   /* A17:B38: time + what happened */
function renderIncident(){
  const body=$('irBody');if(!body)return;
  if(!cur||!stage){body.innerHTML='';return}
  const S=irName(stage),has=!!cur.paths[S],any=allInputs().some(el=>el.dataset.c&&el.dataset.c.startsWith(S+'!')&&el.value!=='');
  $('irBtn').textContent=has?'Incident report ✓':'Incident report';
  if(!cur.paths[IR]){body.innerHTML='<p class="warn">This workbook has no "'+esc(IR)+'" sheet to copy.</p>';return}
  const lines=[];for(let i=0;i<IR_LINES;i++){const r=17+i,show=i<8||txt(val(cur,S,'A'+r))||txt(val(cur,S,'B'+r));
    lines.push(`<tr class="irl"${show?'':' hidden'}><td>${inp(S,'A'+r,'time')}</td><td><input class="e" style="width:100%" data-c="${esc(S+'!B'+r)}" data-k="text" data-o="${esc(txt(raw(cur,S,'B'+r).v))}" value="${esc(txt(raw(cur,S,'B'+r).v))}"></td></tr>`)}
  body.innerHTML=`
  <div id="irOff"${has||any?' hidden':''}>
    <p class="mut" style="margin-top:0">Only if this stage needs one. Adds a copy of the workbook's Incident Report sheet as <b>${esc(S)}</b>, right after the Stage ${stage} sheet, when you save. It can be filled in after the stage is done.</p>
    <button class="pri" id="irAdd">Add an incident report to Stage ${stage}</button>
  </div>
  <div id="irOn"${has||any?'':' hidden'}>
    <p class="mut" style="margin-top:0">${has?'Saved in the workbook as':'Goes into the workbook as'} <b>${esc(S)}</b>. Fill it in immediately after the incident / miss run.</p>
    <table class="calc"><tbody>${IR_FIELDS.map(([r,l,k])=>`<tr><td>${esc(l)}</td><td>${inp(S,r,k,{w:1})}</td></tr>`).join('')}</tbody></table>
    <h3>Time(s) and incident info</h3>
    <table class="calc irt" style="width:100%"><tbody>${lines.join('')}</tbody></table>
    <button type="button" class="small" id="irMore">More lines</button>
    <table class="calc"><tbody>
      <tr><td>Serial / batch numbers recorded for dets, switches etc., parts marked and kept? (Y/N)</td><td>${inp(S,'A40','text')}</td></tr>
      <tr><td>All paperwork and files (dump files, data, logs, spill reports, first aid…) saved? (Y/N)</td><td>${inp(S,'A42','text')}</td></tr>
      <tr><td>Boreal supervisor name</td><td>${inp(S,'B44','text',{w:1})}</td></tr>
    </tbody></table>
  </div>`;
  for(const el of body.querySelectorAll('[data-c]'))el.addEventListener('input',changed);
  wireBoxes(body);
  $('irMore').onclick=()=>{const h=[...body.querySelectorAll('tr.irl[hidden]')].slice(0,6);h.forEach(t=>t.hidden=false);if(!body.querySelector('tr.irl[hidden]'))$('irMore').hidden=true};
  $('irAdd').onclick=()=>{
    $('irOff').hidden=true;$('irOn').hidden=false;
    const St='Stage '+stage,set=(ref,v)=>{const el=body.querySelector(`[data-c="${CSS.escape(S+'!'+ref)}"]`);if(el&&!el.value&&v){el.value=v;changed({target:el})}};
    set('B8',d2s(now(St,'C5'))||d2s(Math.floor((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5)+25569));
    set('B9',St);set('B10',txt(val(cur,'Data Entry','J1')));
    set('B14',[txt(now(St,'E'+cur.L.wit))].filter(x=>x&&!TEMPLATE_TXT.has(x)).join(''));
    set('B15',[txt(now(St,'C7')),txt(now(St,'D7'))].filter(x=>x&&!TEMPLATE_TXT.has(x)).join(', '));
    const f=body.querySelector(`[data-c="${CSS.escape(S+'!B11')}"]`);if(f)f.focus();
  };
}
/* Copy the template sheet in the zip: sheet XML (+ its picture), new rels, workbook entry right after the stage. */
async function addIncidentSheet(b,name,after){
  const zip=b.zip,src=b.paths[IR];if(!src)throw new Error('no "'+IR+'" sheet in this workbook to copy');
  const files=Object.keys(zip.files),next=re=>{let m=0;for(const f of files){const x=f.match(re);if(x)m=Math.max(m,+x[1])}return m+1};
  const sn=next(/^xl\/worksheets\/sheet(\d+)\.xml$/),np='xl/worksheets/sheet'+sn+'.xml';
  const relP=p=>p.replace(/([^/]+)$/,'_rels/$1.rels');
  let x=await zip.file(src).async('string');
  /* no comments/printer settings on the copy (their parts can't be shared); keep the logo and the email link */
  x=x.replace(/\s+xr:uid="[^"]*"/g,'').replace(/<legacyDrawing[^>]*\/>/,'').replace(/(<pageSetup[^>]*?)\s+r:id="[^"]*"/,'$1').replace(/\s+tabSelected="1"/,'');
  zip.file(np,x);
  const ct=parseX(await zip.file('[Content_Types].xml').async('string')),CT='http://schemas.openxmlformats.org/package/2006/content-types';
  const over=(part,type)=>{const o=ct.createElementNS(CT,'Override');o.setAttribute('PartName','/'+part);o.setAttribute('ContentType',type);ct.documentElement.appendChild(o)};
  over(np,'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml');
  const sr=zip.file(relP(src));
  if(sr){const rd=parseX(await sr.async('string'));
    for(const r of [...rd.documentElement.children]){const t=r.getAttribute('Type')||'';
      if(/\/hyperlink$/.test(t))continue;
      if(/\/drawing$/.test(t)){
        const dp=new URL(r.getAttribute('Target'),'http://x/'+src).pathname.slice(1),dn=next(/^xl\/drawings\/drawing(\d+)\.xml$/),ndp='xl/drawings/drawing'+dn+'.xml';
        zip.file(ndp,await zip.file(dp).async('string'));const dr=zip.file(relP(dp));if(dr)zip.file(relP(ndp),await dr.async('string'));
        over(ndp,'application/vnd.openxmlformats-officedocument.drawing+xml');r.setAttribute('Target','../drawings/drawing'+dn+'.xml');continue}
      r.remove()}
    zip.file(relP(np),serX(rd))}
  zip.file('[Content_Types].xml',serX(ct));
  /* workbook: the new sheet right after the stage; sheet-scoped names and the view shift along */
  const wb=parseX(await zip.file('xl/workbook.xml').async('string')),rp='xl/_rels/workbook.xml.rels',rl=parseX(await zip.file(rp).async('string'));
  const ids=[...rl.documentElement.children].map(r=>+(r.getAttribute('Id').match(/\d+/)||[0])[0]),rid='rId'+(Math.max(0,...ids)+1);
  const rel=rl.createElementNS(rl.documentElement.namespaceURI,'Relationship');rel.setAttribute('Id',rid);
  rel.setAttribute('Type','http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet');rel.setAttribute('Target','worksheets/sheet'+sn+'.xml');
  rl.documentElement.appendChild(rel);zip.file(rp,serX(rl));
  const shs=[...wb.getElementsByTagNameNS(NS,'sheet')],ai=shs.findIndex(e=>e.getAttribute('name')===after),idx=ai<0?shs.length:ai+1;
  const ne=wb.createElementNS(NS,'sheet');ne.setAttribute('name',name);ne.setAttribute('sheetId',String(Math.max(...shs.map(e=>+e.getAttribute('sheetId')))+1));
  ne.setAttributeNS(RNS,'r:id',rid);
  const parent=shs[0].parentNode;parent.insertBefore(ne,idx<shs.length?shs[idx]:null);
  for(const d of wb.getElementsByTagNameNS(NS,'definedName')){const l=d.getAttribute('localSheetId');if(l!=null&&+l>=idx)d.setAttribute('localSheetId',String(+l+1))}
  for(const v of wb.getElementsByTagNameNS(NS,'workbookView'))for(const a of ['activeTab','firstSheet']){const l=v.getAttribute(a);if(l!=null&&+l>=idx)v.setAttribute(a,String(+l+1))}
  zip.file('xl/workbook.xml',serX(wb));
  b.paths[name]=np;
}

/* ---------- saving ---------- */
function edits(withPaste=true){
  const out={};
  for(const el of dirty()){
    const [sh,ref]=splitC(el.dataset.c),k=el.dataset.k,v=el.value.trim();
    let w=v===''?'':k==='time'?s2t(normT(v)):k==='date'?s2d(v):k==='num'?(num(v)??v):v;
    (out[sh]=out[sh]||new Map()).set(ref,w);
  }
  /* blaster's pasted info goes under the comments */
  const pasted=(localStorage.getItem('snbl:'+draftKey())||'').trim();
  if(pasted&&withPaste){const S='Stage '+stage,ref='B'+cur.L.com,ta=document.querySelector(`textarea[data-c="${CSS.escape(S+'!'+ref)}"]`);
    const base=ta?ta.value.trim():'';if(!base.includes(pasted)){(out[S]=out[S]||new Map()).set(ref,(base?base+'\n':'')+'Blaster info:\n'+pasted)}}
  return out;
}
const splitC=c=>{const i=c.lastIndexOf('!');return [c.slice(0,i),c.slice(i+1)]};
function setCells(doc,cells){  /* same as the main app's notes.js */
  const sd=doc.getElementsByTagNameNS(NS,'sheetData')[0],rows=new Map();
  for(const r of sd.children)rows.set(+r.getAttribute('r'),r);
  const skipped=[];
  for(const [ref,v] of cells){
    const m=ref.match(/^([A-Z]+)(\d+)$/),rn=+m[2],cn=colNum(m[1]);
    let row=rows.get(rn);
    if(!row){row=doc.createElementNS(NS,'row');row.setAttribute('r',rn);let nx=null;for(const [k,el] of rows)if(k>rn&&(!nx||k<+nx.getAttribute('r')))nx=el;sd.insertBefore(row,nx);rows.set(rn,row)}
    let c=null,after=null;
    for(const x of row.children){const xc=colNum((x.getAttribute('r')||'').replace(/\d+/g,''));if(xc===cn){c=x;break}if(xc>cn){after=x;break}}
    if(!c){c=doc.createElementNS(NS,'c');c.setAttribute('r',ref);row.insertBefore(c,after)}
    const f=c.getElementsByTagNameNS(NS,'f')[0];
    if(f&&f.getAttribute('t')==='shared'&&f.getAttribute('ref')&&!promoteShared(sd,c,f)){skipped.push(ref);continue}
    while(c.firstChild)c.removeChild(c.firstChild);c.removeAttribute('t');
    if(v==null||v==='')continue;
    if(typeof v==='number'){const e=doc.createElementNS(NS,'v');e.textContent=String(v);c.appendChild(e)}
    else{c.setAttribute('t','inlineStr');const is=doc.createElementNS(NS,'is'),t=doc.createElementNS(NS,'t');t.setAttribute('xml:space','preserve');t.textContent=v;is.appendChild(t);c.appendChild(is)}
  }
  return skipped;
}
/* Typing over the first cell of a shared formula (e.g. Data Entry F19, the offsets carried down F19:F82):
   hand the formula to the next cell of the group first, so the cells below keep theirs. */
function shiftF(f,dr,dc){
  return f.split(/("(?:[^"]|"")*")/).map((seg,i)=>i%2?seg:seg.replace(/(^|[^A-Za-z0-9_.])(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\dA-Za-z_(])/g,
    (m,pre,dc$,col,dr$,row)=>pre+dc$+(dc$?col:colName(colNum(col)+dc))+dr$+(dr$?row:String(+row+dr)))).join('');
}
function promoteShared(sd,master,f){
  const si=f.getAttribute('si'),text=f.textContent,mref=master.getAttribute('r');if(!text)return false;
  const mem=[...sd.getElementsByTagNameNS(NS,'f')].filter(x=>x!==f&&x.getAttribute('t')==='shared'&&x.getAttribute('si')===si);
  if(!mem.length)return true;
  const at=r=>{const m=r.match(/([A-Z]+)(\d+)/);return [colNum(m[1]),+m[2]]};
  const [mc,mr]=at(mref),nf=mem[0],nref=nf.parentNode.getAttribute('r'),[nc,nr]=at(nref);
  let c1=1e9,r1=1e9,c2=0,r2=0;for(const x of mem){const [c,r]=at(x.parentNode.getAttribute('r'));c1=Math.min(c1,c);r1=Math.min(r1,r);c2=Math.max(c2,c);r2=Math.max(r2,r)}
  nf.textContent=shiftF(text,nr-mr,nc-mc);
  nf.setAttribute('ref',colName(c1)+r1+(c1===c2&&r1===r2?'':':'+colName(c2)+r2));
  return true;
}
async function apply(bytes,ed){
  const b=await loadBook(bytes,cur.name,null,0);   /* fresh read: paths + check it's still a notes workbook */
  const zip=b.zip,skipped=[];
  for(const sh of Object.keys(ed)){const m=sh.match(/^Stage (\d+) Incident$/);if(m&&!b.paths[sh])await addIncidentSheet(b,sh,'Stage '+m[1])}
  for(const [sh,cells] of Object.entries(ed)){
    const p=b.paths[sh];if(!p)throw new Error('sheet "'+sh+'" not found');
    const doc=parseX(await zip.file(p).async('string'));skipped.push(...setCells(doc,cells).map(r=>sh+' '+r));
    zip.file(p,serX(doc));
  }
  /* Excel works everything out again when the file is opened */
  const wbx=parseX(await zip.file('xl/workbook.xml').async('string'));
  let cp=wbx.getElementsByTagNameNS(NS,'calcPr')[0];if(!cp){cp=wbx.createElementNS(NS,'calcPr');wbx.documentElement.appendChild(cp)}
  cp.setAttribute('fullCalcOnLoad','1');zip.file('xl/workbook.xml',serX(wbx));
  if(zip.file('xl/calcChain.xml')){zip.remove('xl/calcChain.xml');
    const rp='xl/_rels/workbook.xml.rels',rd=parseX(await zip.file(rp).async('string'));for(const r of [...rd.documentElement.children])if(/calcChain/.test(r.getAttribute('Target')))r.remove();zip.file(rp,serX(rd));
    const ct=parseX(await zip.file('[Content_Types].xml').async('string'));for(const o of [...ct.documentElement.children])if(/calcChain/.test(o.getAttribute('PartName')||''))o.remove();zip.file('[Content_Types].xml',serX(ct))}
  const out=await zip.generateAsync({type:'uint8array',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  return {out,skipped};
}
let busy=false,autoT=null;
/* quiet = the automatic save: writes into the file without redrawing the form, so typing isn't interrupted. */
async function save(toFile,quiet=false){
  if(busy||!cur||!stage)return;
  const ed=edits(!quiet),n=Object.values(ed).reduce((s,m)=>s+m.size,0);
  if(quiet&&!n)return;
  if(!n){$('dockMsg').innerHTML='<span class="mut">Nothing changed on this stage.</span>'}
  busy=true;clearTimeout(autoT);
  const btns=[$('saveFileBtn'),$('saveDlBtn')];btns.forEach(b=>b.disabled=true);
  const sentVals=new Map(dirty().map(el=>[el,el.value]));
  try{
    let bytes=cur.bytes,note='';
    /* Re-read the file just before writing, so nothing saved into it meanwhile is lost. */
    if(cur.handle){const f=await cur.handle.getFile();if(f.lastModified!==cur.lastMod){bytes=await f.arrayBuffer();note=' The file had changed since it was opened – your entries were added to the newer copy.'}}
    const {out,skipped}=await apply(bytes,ed);
    if(toFile&&cur.handle){const w=await cur.handle.createWritable();await w.write(out);await w.close()}
    else download(out,cur.name);
    const f=cur.handle?await cur.handle.getFile():null;
    const nb=await loadBook(out.buffer,cur.name,cur.handle,f?f.lastModified:0);
    const i=books.indexOf(cur);books[i]=nb;cur=nb;await sheet(cur,'Stage '+stage);await sheet(cur,irName(stage));
    lastOut=new File([out],cur.name,{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const t=new Date(),hm=String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0');
    const tail=esc(note)+(skipped.length?` <span class="warn">Not written (shared formula in the sheet): ${esc(skipped.join(', '))}</span>`:'');
    if(quiet){
      /* what was saved is no longer "changed"; anything typed during the save stays changed */
      for(const [el,v] of sentVals)if(el.value===v){el.dataset.o=v;el.classList.remove('chg')}
      saveDraft();const st=$('st'+stage);if(st)st.className='st '+status(cur,stage)+' on';
      $('shareBtn').hidden=false;dockMsg();
      $('dockMsg').innerHTML=`<span class="okc">Saved into ${esc(cur.name)} at ${hm}.</span> `+(dirty().length?$('dockMsg').innerHTML:'')+tail;
    }else{
      localStorage.removeItem(draftKey());localStorage.removeItem('snbl:'+draftKey());
      const keep=stage;renderWells();await renderStages();stage=keep;await sheet(cur,'Stage '+keep);await sheet(cur,irName(keep));renderForm();
      for(const el of $('stages').children)el.classList.toggle('on',+el.dataset.n===keep);
      $('shareBtn').hidden=false;
      $('dockMsg').innerHTML=`<span class="okc">Stage ${keep} saved ${toFile?'into '+esc(cur.name):'– copy downloaded as '+esc(cur.name)} at ${hm}.</span>`+tail;
    }
  }catch(e){$('dockMsg').innerHTML='<span class="warn">Not saved: '+esc(e.message||e)+'</span>'}
  finally{busy=false;btns.forEach(b=>b.disabled=false)}
}
/* Save into the workbook on its own: 30 s after the last entry, and at least once a minute while typing.
   Only when the workbook was opened from its folder (Edge/Chrome), since otherwise every save is a new download. */
let firstDirty=0;
function scheduleAuto(){
  if(!cur||!cur.handle)return;
  if(!dirty().length){firstDirty=0;return}
  if(!firstDirty)firstDirty=Date.now();
  clearTimeout(autoT);
  const wait=Math.max(0,Math.min(30000,60000-(Date.now()-firstDirty)));
  autoT=setTimeout(async()=>{firstDirty=0;await save(true,true)},wait);
}
/* Ctrl+; = today's date, Ctrl+Shift+; (Ctrl+:) = the time now, like Excel. A date box always takes the date
   and a time box the time; a text box (comments) gets it typed in where the cursor is. */
addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)||e.altKey||e.code!=='Semicolon')return;
  const el=document.activeElement;if(!el||!el.dataset||!el.dataset.c)return;
  e.preventDefault();
  const d=new Date(),p2=n=>String(n).padStart(2,'0'),hm=p2(d.getHours())+':'+p2(d.getMinutes());
  const ymd=d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
  if(el.dataset.k==='time')el.value=hm;
  else if(el.type==='date')el.value=ymd;
  else{const ins=e.shiftKey?hm:(d.getMonth()+1)+'/'+d.getDate()+'/'+d.getFullYear();const a=el.selectionStart??el.value.length,b=el.selectionEnd??a;el.value=el.value.slice(0,a)+ins+el.value.slice(b);el.selectionStart=el.selectionEnd=a+ins.length}
  changed({target:el});
});
/* Ctrl+S saves now, like Excel */
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='s'){e.preventDefault();if(cur&&stage)save(!!cur.handle)}});
function download(bytes,name){if(window.padDownload)return window.padDownload(bytes,name);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),8000)}
$('saveFileBtn').onclick=()=>save(true);
$('saveDlBtn').onclick=()=>save(false);
/* Send: the computer's own Share (Outlook, Teams, mail) with the workbook attached where the browser allows it,
   otherwise an email to the addresses on Data Entry with the subject the sheet uses – attach the saved file. */
const sendList=()=>[30,31,32,33].map(r=>({to:txt(val(cur,'Data Entry','L'+r)),lab:txt(val(cur,'Data Entry','M'+r)).replace(/\s+$/,'')})).filter(x=>/@/.test(x.to));
const sendTo=()=>sendList().map(x=>x.to);
const sendSubj=()=>[txt(val(cur,'Data Entry','E1')),cur.well,'Stage '+stage].filter(Boolean).join(', ');
/* Send: one button per address on Data Entry (L30:L33, named by column M), like the sheet's own email links,
   so each person can get it when they need it (done shooting, out of the hole...). Unsaved changes are saved first.
   Browsers can't attach a file to an email link, so attach the saved workbook. */
let duCache=null;
function dataUrl(bytes){if(duCache&&duCache.b===bytes)return duCache.u;const a=new Uint8Array(bytes);let s='';for(let i=0;i<a.length;i+=0x8000)s+=String.fromCharCode.apply(null,a.subarray(i,i+0x8000));
  duCache={b:bytes,u:'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,'+btoa(s)};return duCache.u}
function renderSend(){
  const l=cur&&stage?sendList():[];
  $('sendBox').innerHTML=l.length?'<span class="mut">Send:</span> '+l.map((x,i)=>`<button class="small" data-s="${i}" title="${esc(x.to)}">${esc(x.lab&&!/^email to\s*$/i.test(x.lab)?x.lab:'Email '+x.to)}</button>`).join(' '):'<span class="mut">No email addresses on Data Entry (L30:L33).</span>';
  /* Drag the saved workbook straight into the email (Edge/Chrome: drag out as a file), so nobody has to find it in File Explorer. */
  if(cur&&stage){$('sendBox').insertAdjacentHTML('beforeend',' <span class="dragtile" draggable="true" id="dragTile" title="Drag into your email (or onto the desktop)">📎 Drag <b>'+esc(cur.name)+'</b> into the email</span>');
    $('dragTile').addEventListener('dragstart',e=>{
      const url=dataUrl(cur.bytes);  /* a data: link works for a page opened from a file too, where blob: links don't */
      e.dataTransfer.effectAllowed='copy';
      e.dataTransfer.setData('DownloadURL','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet:'+cur.name.replace(/:/g,'-')+':'+url);
      e.dataTransfer.setData('text/plain',cur.name);
      if(dirty().length)$('dockMsg').innerHTML='<span class="warn">The dragged copy is the last saved one – '+dirty().length+' change(s) not in it yet. Ctrl+S, then drag again.</span>';
    });}
  for(const el of $('sendBox').querySelectorAll('[data-s]'))el.onclick=async()=>{
    const x=l[+el.dataset.s];
    if(dirty().length||localStorage.getItem('snbl:'+draftKey()))await save(!!cur.handle);
    location.href='mailto:'+x.to+'?subject='+encodeURIComponent(sendSubj())+'&body='+encodeURIComponent('Notes for '+sendSubj()+' attached.');
    $('dockMsg').innerHTML+=' Email opened to '+esc(x.to)+'. <b>Attach '+esc(cur.name)+'.</b>';
  };
}
/* Share: Windows' own Share panel with the workbook already attached (no addresses filled in). */
$('shareBtn').onclick=async()=>{
  if(!(lastOut&&navigator.canShare&&navigator.canShare({files:[lastOut]}))){$('dockMsg').textContent='This browser can\'t share files – use the Send buttons instead.';return}
  try{await navigator.clipboard.writeText(sendTo().join('; '))}catch(e){}
  try{await navigator.share({files:[lastOut],title:sendSubj()});}catch(e){}
  $('dockMsg').innerHTML='Addresses copied – paste them into the To box.';
};

/* ---------- drawers ---------- */
function closeDrawers(){for(const d of document.querySelectorAll('.drawer'))d.classList.remove('open')}
$('acidBtn').onclick=()=>{const o=$('acid').classList.contains('open');closeDrawers();if(!o){$('acid').classList.add('open');calcAcid()}};
$('blBtn').onclick=()=>{const o=$('blaster').classList.contains('open');closeDrawers();if(!o){renderBlaster();$('blaster').classList.add('open')}};
for(const b of document.querySelectorAll('[data-close]'))b.onclick=closeDrawers;
addEventListener('keydown',e=>{if(e.key==='Escape')closeDrawers()});
addEventListener('beforeunload',e=>{if(cur&&stage&&dirty().length){saveDraft()}});

document.head.insertAdjacentHTML('beforeend','<style>#irBody .calc input.w{width:230px}#irBody .calc input[type=date]{width:160px}#irBody .irt td:first-child{width:1%;white-space:nowrap}</style>');
$('blBtn').insertAdjacentHTML('afterend',' <button id="irBtn">Incident report</button>');
document.body.insertAdjacentHTML('beforeend','<aside class="drawer" id="incident" aria-label="Incident report"><h2>Incident report <button class="small" data-close="incident">Close ✕</button></h2><div id="irBody"></div></aside>');
$('irBtn').onclick=()=>{const o=$('incident').classList.contains('open');closeDrawers();if(!o)$('incident').classList.add('open')};
document.querySelector('[data-close="incident"]').onclick=closeDrawers;
renderWells();renderRecent();
/* For the shared pad: pick a well's workbook, show a stage, lock it, and put the other unit's entries in. */
function selectBook(b){cur=b;stage=null;renderForm()}
function setReadOnly(ro){for(const el of $('form').querySelectorAll('[data-c],[data-now]'))if(!/^Data Entry!K\d+$/.test(el.dataset.c||''))el.disabled=ro}
function putValues(sh,vals){let n=0;for(const [ref,v] of Object.entries(vals)){const el=document.querySelector(`#form [data-c="${CSS.escape(sh+'!'+ref)}"]`);
  if(!el||el===document.activeElement||el.value===v)continue;el.value=v;changed({target:el});n++}return n}
window.SN={powList:b=>powList(b||cur),onNewCharge:null,_:{val,raw,sheet,num,txt,fx1,esc,now,dePlugRow,stageInfo,datalist:null},fillGuns,updGuns,books,addFiles,get cur(){return cur},get stage(){return stage},openStage,edits,apply,blasterRows,selectBook,setReadOnly,putValues,save,carryIn,carryRefs,normT,extraLists:{},onEdit:null,
  get sh(){return cur?cur.L.sh:0}};
})();
