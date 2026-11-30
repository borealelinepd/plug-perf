/* Well notes builder: loads a well's files, reads tally + survey, keeps Blaster info,
   and writes everything into the Boreal Notes template (template.xlsx) without touching its formatting. */
{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const num=v=>{if(typeof v==='number')return isFinite(v)?v:null;const t=String(v??'').replace(/,/g,'').trim();return /^-?\d+(\.\d+)?$/.test(t)?+t:null};
const KINDS=[['perf','Plug & perf'],['tally','Casing tally'],['survey','Survey'],['none','Don’t use']];
const DEV=[30,45,60,75,90];
let files=[],tally=null,survey=null;
const dirty={};

/* ---------- UWI ---------- */
const RA=/\b(1\d\d) ?[\/\- ] ?(?:[A-Za-z]{1,4} +)?(\d{1,2})-(\d{1,2})-(\d{2,3})-(\d{1,2}) ?W ?([1-6])(?: ?[\/\-] ?(\d{2})\b)?/i;
const RB=/\b(\d{1,2})-(\d{1,2})-(\d{2,3})-(\d{1,2}) ?W ?([1-6])\b/i;
function uwiIn(t){
  t=String(t||'').replace(/_/g,' ');
  let m=t.match(RA),pre=null,ev=null,p;
  if(m){pre=m[1];p=m.slice(2,7);ev=m[7]||null}
  else{m=t.match(RB);if(!m)return null;p=m.slice(1,6)}
  const [l,s,tw,r,mer]=p,L=l.padStart(2,'0'),S=s.padStart(2,'0');
  const base=`${L}-${S}-${tw.padStart(3,'0')}-${r.padStart(2,'0')}W${mer}`;
  return {pre,base,full:pre?`${pre}/${base}/${ev||'00'}`:base,short:(pre?pre+'/':'')+`${L}-${S}`,mer:+mer};
}
function uwiOfFile(name,grids){
  for(const g of grids)for(const r of g.slice(0,80)){if(r.some(c=>/\buwi\b/i.test(String(c)))){const u=uwiIn(r.join(' '));if(u)return u}}
  return uwiIn(name)||grids.map(g=>g.slice(0,60).map(r=>r.join(' ')).join(' ')).map(uwiIn).find(Boolean)||null;
}

/* ---------- reading ---------- */
const low=r=>r.map(c=>String(c??'').trim().toLowerCase());
function headerAt(g,tests){
  for(let i=0;i<Math.min(g.length,80);i++){const r=low(g[i]);const idx=tests.map(t=>r.findIndex(c=>t.test(c)));if(idx.every(x=>x>=0))return {row:i,idx,r}}
  return null;
}
const SURV=[/^md\b|measured\s*depth/,/^inc/],TALLY=[/^top\b/,/^length\b|^len\b/];
function kindOf(g){
  if(headerAt(g,SURV))return 'survey';
  if(headerAt(g,TALLY))return 'tally';
  const d=g.flat().filter(c=>{const n=num(c);return n!=null&&n>=200&&n<=9999}).length;
  return d>=3?'perf':'none';
}
async function readAny(f){
  const ext=f.name.split('.').pop().toLowerCase();
  if(ext==='pdf'){
    if(typeof pdfjsLib==='undefined')throw new Error('PDF reader did not load — open the app once with signal.');
    pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const pdf=await pdfjsLib.getDocument({data:await f.arrayBuffer()}).promise;const pages=[];
    for(let p=1;p<=pdf.numPages;p++){const tc=await(await pdf.getPage(p)).getTextContent();pages.push(tc.items.filter(i=>i.str.trim()).map(i=>({s:i.str.trim(),x:i.transform[4],y:i.transform[5],w:i.width})))}
    const r=PP.pdfToGrid(pages);if(!r)throw new Error('no text found — it may be a scanned image');
    return [{name:'PDF',grid:r.g,note:r.blocks?` — read ${r.blocks} stage tables`:''}];
  }
  if(typeof XLSX!=='undefined'){
    const wb=ext==='csv'||ext==='txt'?XLSX.read(await f.text(),{type:'string'}):XLSX.read(await f.arrayBuffer(),{type:'array'});
    return wb.SheetNames.map(n=>({name:n,grid:XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:'',raw:true}).map(r=>r.map(c=>c==null?'':String(c)))}));
  }
  if(ext==='csv'||ext==='txt')return [{name:'Text',grid:PP.textToGrid(await f.text())}];
  throw new Error('Excel reader did not load — open the app once with signal.');
}
async function addFiles(list){
  for(const f of list){
    $('fileMsg').textContent='Reading '+f.name+'…';
    try{
      const sheets=await readAny(f);
      sheets.forEach(s=>s.kind=kindOf(s.grid));
      const pick=['survey','tally','perf'].find(k=>sheets.some(s=>s.kind===k))||'none';
      files.push({name:f.name,sheets,kind:pick,uwi:uwiOfFile(f.name,sheets.map(s=>s.grid))});
    }catch(e){$('fileMsg').innerHTML=`<span class="warn">Could not read ${esc(f.name)}: ${esc(e.message)}</span>`;continue}
  }
  if(!/Could not/.test($('fileMsg').innerHTML))$('fileMsg').textContent='';
  processAll();
}

/* ---------- tally & survey ---------- */
function parseTally(g){
  const h=headerAt(g,TALLY);if(!h)return null;
  const [ti,li]=h.idx,di=h.r.findIndex(c=>/desc|type|item|component|equipment/.test(c)&&!/code/.test(c)),ii=h.r.findIndex(c=>/^in$|^in hole$|^run$/.test(c));
  const items=[];let out=0;
  for(const r of g.slice(h.row+1)){
    const top=num(r[ti]),len=num(r[li]);
    if(ii>=0&&len!=null&&!/^(1|y|yes|x|true|✓)$/i.test(String(r[ii]).trim())){out++;continue}
    if(top==null||top<-30||top>12000)continue;
    items.push({top,len:len||0,desc:di>=0?String(r[di]):''});
  }
  if(!items.length)return null;
  const collars=[...new Set(items.map(i=>i.top))].sort((a,b)=>a-b);
  const markers=items.filter(i=>/marker|pup/i.test(i.desc)&&!/toe/i.test(i.desc)).sort((a,b)=>a.top-b.top).map(i=>({top:i.top,bot:+(i.top+i.len).toFixed(2)}));
  return {collars,markers,out};
}
function parseSurvey(g){
  const h=headerAt(g,SURV);if(!h)return null;
  const [mi,ii]=h.idx,st=[];
  for(const r of g.slice(h.row+1)){const md=num(r[mi]),inc=num(r[ii]);if(md!=null&&inc!=null)st.push({md,inc})}
  if(st.length<3)return null;
  st.sort((a,b)=>a.md-b.md);
  let company='';
  for(const r of g.slice(0,h.row)){if(/licensee|operator/i.test(String(r[0]))&&String(r[1]).trim()){company=String(r[1]).trim();break}}
  const dev=DEV.map(t=>{
    const i=st.findIndex((s,k)=>k>0&&s.inc>=t);
    if(i>0){const a=st[i-1],b=st[i],s=Math.abs(a.inc-t)<=Math.abs(b.inc-t)?a:b;return {t,md:Math.round(s.md),inc:s.inc}}
    const mx=st.reduce((a,b)=>b.inc>a.inc?b:a);
    return t-mx.inc<=3?{t,md:Math.round(mx.md),inc:mx.inc,near:1}:{t,md:null};
  });
  return {dev,company,n:st.length};
}

/* ---------- processing ---------- */
function processAll(){
  const perf=files.filter(f=>f.kind==='perf');
  if(perf.length){const f=perf[0];PP.perfFrom(f.sheets.filter(s=>s.kind==='perf').map((s,i)=>({...s,best:i===0})).concat(f.sheets.filter(s=>s.kind!=='perf')),f.name)}
  else if(!pasted)PP.clearPerf();
  tally=null;survey=null;
  for(const f of files){
    if(f.kind==='tally'&&!tally){for(const s of f.sheets){tally=parseTally(s.grid);if(tally){tally.file=f.name;break}}}
    if(f.kind==='survey'&&!survey){for(const s of f.sheets){survey=parseSurvey(s.grid);if(survey){survey.file=f.name;break}}}
  }
  const more=['perf','tally','survey'].filter(k=>files.filter(f=>f.kind===k).length>1);
  $('fileMsg').innerHTML=more.length?`<span class="warn">More than one ${more.map(k=>KINDS.find(x=>x[0]===k)[1].toLowerCase()).join(' / ')} file — only the first is used. Set the others to “Don’t use”.</span>`:$('fileMsg').innerHTML;
  // well details
  const u=files.map(f=>f.uwi).filter(Boolean).sort((a,b)=>(b.pre?1:0)-(a.pre?1:0))[0];
  if(u){
    if(!dirty.wUwi)$('wUwi').value=u.full;
    if(!dirty.wName)$('wName').value=u.short;
    if(!dirty.wProv)$('wProv').value=u.mer>=4?'Alberta':u.mer>=2?'Saskatchewan':'Manitoba';
  }
  if(survey&&survey.company&&!dirty.wCo)$('wCo').value=survey.company;
  renderFiles();renderTally();renderDev();renderSum();
}
function sameWell(){
  const us=files.filter(f=>f.kind!=='none'&&f.uwi);
  const bases=[...new Set(us.map(f=>f.uwi.base))];
  const pres=[...new Set(us.map(f=>f.uwi.pre).filter(Boolean))];
  return {ok:bases.length<=1&&pres.length<=1,us};
}
function renderFiles(){
  $('files').innerHTML=files.length?`<div class="scroll" style="max-height:none;margin-top:12px"><table class="ftab"><thead><tr><th>File</th><th>Read as</th><th>UWI</th><th></th></tr></thead><tbody>${files.map((f,i)=>`<tr><td>${esc(f.name)}</td><td><select data-i="${i}" aria-label="Read ${esc(f.name)} as">${KINDS.map(([v,l])=>`<option value="${v}"${v===f.kind?' selected':''}>${l}</option>`).join('')}</select></td><td>${f.uwi?esc(f.uwi.full):'<span class="small">not found</span>'}</td><td><button class="x" data-del="${i}" aria-label="Remove ${esc(f.name)}">×</button></td></tr>`).join('')}</tbody></table></div>`:'';
  const s=sameWell();
  $('uwiWarn').innerHTML=s.ok?'':`<div class="box"><b class="warn">These files look like different wells:</b><ul class="w">${s.us.map(f=>`<li>${esc(f.name)} → ${esc(f.uwi.full)}</li>`).join('')}</ul>Remove the wrong file, or confirm before saving.</div>`;
}
$('files').addEventListener('change',e=>{const i=e.target.dataset.i;if(i!=null){files[i].kind=e.target.value;processAll()}});
$('files').addEventListener('click',e=>{const i=e.target.dataset.del;if(i!=null){files.splice(+i,1);processAll()}});
function renderTally(){
  if(!tally){$('tallyOut').innerHTML=`<p class="small">${files.some(f=>f.kind==='tally')?'<span class="warn">Couldn’t find Top and Length columns in the tally.</span>':'No casing tally loaded yet.'}</p>`;return}
  const c=tally.collars,w=[];
  if(c.length>796)w.push(`${c.length} collars — the Collars sheet holds 796, so the deepest ${c.length-796} are left out.`);
  if(tally.markers.length>9)w.push(`${tally.markers.length} marker joints — only the 9 shallowest fit in the Markers table.`);
  $('tallyOut').innerHTML=`<div class="stats"><div class="stat"><b>${c.length}</b><span>collars</span></div><div class="stat"><b>${tally.markers.length}</b><span>markers</span></div>${tally.out?`<div class="stat"><b>${tally.out}</b><span>joints not run (skipped)</span></div>`:''}</div>
<p class="small">From ${esc(tally.file)} · ${c[0]} to ${c[c.length-1]} m · every piece run counts as a collar.</p>${w.length?`<ul class="w warn">${w.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}
${tally.markers.length?`<table style="max-width:420px"><thead><tr><th>Marker</th><th style="text-align:right">Top</th><th style="text-align:right">Bottom</th></tr></thead><tbody>${tally.markers.slice(0,9).map((m,i)=>`<tr><td>Marker ${i+1}</td><td class="num">${m.top}</td><td class="num">${m.bot}</td></tr>`).join('')}</tbody></table>`:'<p class="small">No marker joints in the tally.</p>'}`;
}
function renderDev(){
  if(!survey){$('devOut').innerHTML=`<p class="small">${files.some(f=>f.kind==='survey')?'<span class="warn">Couldn’t find MD and Inclination columns in the survey.</span>':'No directional survey loaded yet.'}</p>`;return}
  $('devOut').innerHTML=`<p class="small">Closest survey station to each angle, from ${esc(survey.file)} (${survey.n} stations).</p><table style="max-width:420px"><thead><tr><th>Incl.</th><th style="text-align:right">Depth (m)</th><th style="text-align:right">Station incl.</th></tr></thead><tbody>${survey.dev.map(d=>`<tr><td>${d.t}°</td><td class="num">${d.md??'—'}</td><td class="num">${d.md==null?'<span class="small">never reached</span>':d.inc+'°'+(d.near?' <span class="small">(max)</span>':'')}</td></tr>`).join('')}</tbody></table>`;
}

/* ---------- Blaster info (remembered on this device) ---------- */
const KEY='pp-blaster-v1';
let B={bic:[''],crew:[''],cons:[''],soft:'Hunting Titan',guns:[{shots:'',grams:''}]};
try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s)B={...B,...s}}catch(e){}
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(B))}catch(e){}};
const gunStr=g=>+g.shots>0&&+g.grams>0?`${+g.shots}x${+g.grams}g`:'';
const gunEQ=g=>gunStr(g)?+(g.shots*g.grams/1000).toFixed(4):null;
function renderLists(){
  document.querySelectorAll('.list').forEach(el=>{
    const k=el.dataset.k,max=+el.dataset.max,arr=B[k].length?B[k]:[''];B[k]=arr;
    el.innerHTML=arr.map((v,i)=>`<div class="li"><input data-k="${k}" data-i="${i}" value="${esc(v)}" placeholder="${el.dataset.ph}" aria-label="${k} ${i+1}" autocomplete="off"><button class="x" data-k="${k}" data-rm="${i}" aria-label="Remove">×</button></div>`).join('')+(arr.length<max?`<button data-k="${k}" data-add="1">Add</button>`:'');
  });
  $('soft').value=B.soft;
  $('guns').innerHTML=B.guns.map((g,i)=>`<div class="gun"><input data-g="${i}" data-f="shots" value="${esc(g.shots)}" inputmode="numeric" placeholder="Shots" aria-label="Gun ${i+1} shots"> × <input data-g="${i}" data-f="grams" value="${esc(g.grams)}" inputmode="decimal" placeholder="Grams" aria-label="Gun ${i+1} grams"> g <b>${gunStr(g)||'—'}</b><span class="small">${gunEQ(g)!=null?'EQ '+gunEQ(g)+' kg':''}</span><button class="x" data-grm="${i}" aria-label="Remove gun ${i+1}">×</button></div>`).join('');
  $('addGun').hidden=B.guns.length>=9;
}
document.querySelector('.lists').addEventListener('input',e=>{const t=e.target;if(t.dataset.k&&t.dataset.i!=null){B[t.dataset.k][t.dataset.i]=t.value;keep();renderSum()}});
document.querySelector('.lists').addEventListener('click',e=>{const t=e.target,k=t.dataset.k;if(!k)return;
  if(t.dataset.add){B[k].push('');renderLists();document.querySelector(`.list[data-k="${k}"] .li:last-of-type input`)?.focus()}
  else if(t.dataset.rm!=null){B[k].splice(+t.dataset.rm,1);if(!B[k].length)B[k]=[''];renderLists()}
  keep();renderSum()});
$('soft').onchange=()=>{B.soft=$('soft').value;keep()};
$('guns').addEventListener('input',e=>{const t=e.target;if(t.dataset.g!=null){B.guns[t.dataset.g][t.dataset.f]=t.value.replace(/[^\d.]/g,'');keep();const row=t.closest('.gun'),g=B.guns[t.dataset.g];row.querySelector('b').textContent=gunStr(g)||'—';row.querySelector('.small').textContent=gunEQ(g)!=null?'EQ '+gunEQ(g)+' kg':'';renderSum()}});
$('guns').addEventListener('click',e=>{const i=e.target.dataset.grm;if(i!=null){B.guns.splice(+i,1);if(!B.guns.length)B.guns=[{shots:'',grams:''}];keep();renderLists();renderSum()}});
$('addGun').onclick=()=>{B.guns.push({shots:'',grams:''});keep();renderLists();$('guns').querySelector('.gun:last-child input').focus()};

/* ---------- shots into Data Entry column E ---------- */
function shotPlan(){
  const guns=B.guns.filter(gunStr);if(!guns.length)return {mode:'none',why:'no guns entered'};
  const per=[];
  for(const s of PP.stages){if(s.n<1||s.n>100)continue;
    s.perfs.slice(0,12).forEach((d,k)=>{const n=PP.shotsBy.get(d);let g=null;
      if(n!=null){const m=guns.filter(x=>+x.shots===n);if(m.length===1)g=gunStr(m[0])}else if(guns.length===1)g=gunStr(guns[0]);
      per.push({row:6+(s.n-1)*13+1+k,g})})}
  if(!per.length)return {mode:'none',why:'no perfs'};
  const set=new Set(per.map(p=>p.g));
  if(set.size===1&&!set.has(null))return {mode:'all',gun:per[0].g,n:per.length};
  const filled=per.filter(p=>p.g).length;
  const need=[...new Set(PP.shotsBy.values())].sort((a,b)=>a-b);
  const why=need.length?`program uses ${need.join(' and ')} shots per perf — add a gun for each`:'more than one gun and no shots in the program';
  return filled?{mode:'each',per,filled,total:per.length,why}:{mode:'none',why};
}

/* ---------- summary ---------- */
function renderSum(){
  const st=PP.stages,sp=shotPlan(),items=[];
  const perfs=st.reduce((a,s)=>a+Math.min(s.perfs.length,12),0),plugs=st.filter(s=>s.plug!=='').length;
  items.push(st.length?`Plug &amp; perf: <b>${st.length}</b> stages, <b>${plugs}</b> plugs, <b>${perfs}</b> perfs`:'Plug &amp; perf: <span class="small">none — Data Entry depths left blank</span>');
  items.push(sp.mode==='all'?`Shots: <b>${esc(sp.gun)}</b> on every perf`:sp.mode==='each'?`Shots: filled on <b>${sp.filled}</b> of ${sp.total} perfs${sp.filled<sp.total?` <span class="small">(${sp.why})</span>`:''}`:`Shots: <span class="small">left blank (${sp.why})</span>`);
  items.push(tally?`Collars: <b>${Math.min(tally.collars.length,796)}</b> collars, <b>${Math.min(tally.markers.length,9)}</b> markers`:'Collars: <span class="small">none</span>');
  items.push(survey?`Deviation: ${survey.dev.map(d=>`${d.t}° <b>${d.md??'—'}</b>`).join(' · ')}`:'Deviation: <span class="small">none</span>');
  const nm=k=>B[k].filter(x=>x.trim()).length;
  items.push(`Blaster sheet: ${nm('bic')} blaster${nm('bic')===1?'':'s'} in charge, ${nm('crew')} crew, ${nm('cons')} consultant${nm('cons')===1?'':'s'}, ${B.guns.filter(gunStr).length} gun${B.guns.filter(gunStr).length===1?'':'s'}, ${esc(B.soft)}`);
  $('saveSum').innerHTML=`<ul class="w">${items.map(x=>`<li>${x}</li>`).join('')}</ul>`;
  const base=($('wName').value||'Well').replace(/[\\/:*?"<>|]+/g,'-').trim();
  if(!dirty.fname)$('fname').value=base+' Boreal Notes.xlsx';
  if(!dirty.pname)$('pname').value=base+' perfs.txt';
  if(!dirty.cname)$('cname').value=base+' collars.txt';
  renderPreview();
  const s=sameWell();
  $('confirmBox').innerHTML=s.ok?'':`<label class="box" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="confirmWell" style="min-height:24px;width:24px"> The files are for different UWIs — I’ve checked and want to save anyway.</label>`;
}
PP.onChange=renderSum;
['wUwi','wName','wCo','wProv','fname','pname','cname'].forEach(id=>$(id).addEventListener('input',()=>{dirty[id]=1;if(!/name$/.test(id)||id==='wName')renderSum();else renderPreview()}));
$('wProv').addEventListener('change',()=>dirty.wProv=1);

/* ---------- Notepad text files ---------- */
const f2=x=>String(Math.round(x*100)/100);
function perfLines(){
  const col=$('out').value.split('\n').map(num),out=[];
  for(let n=1;n<=100;n++){
    const b=(n-1)*13,plug=col[b],perfs=col.slice(b+1,b+13);
    const rows=[];
    if(plug!=null&&plug!==0)rows.push(['open','XHASH',f2(plug-0.5),f2(plug+0.5)]);
    perfs.forEach(d=>{if(d!=null&&d!==0)rows.push(['open','CHASH',f2(d),f2(d+0.5)])});
    if(rows.length)out.push(['Stage ',String(n),'',''],...rows);
  }
  return out;
}
function collarLines(){
  if(!tally)return [];
  return [...tally.markers.slice(0,9).filter(m=>m.top).map(m=>['open','BHASH',f2(m.top),f2(m.bot)]),
          ...tally.collars.slice(0,796).filter(c=>c!==0).map(c=>['open','FHASH',f2(c-0.1),f2(c+0.1)])];
}
const toTxt=rows=>rows.map(r=>r.join('\t')).join('\r\n')+(rows.length?'\r\n':'');
function renderPreview(){
  const p=perfLines(),c=collarLines(),cut=rows=>toTxt(rows.slice(0,40))+(rows.length>40?`… ${rows.length-40} more lines`:'');
  $('pvPLabel').textContent=`${$('pname').value||'Perfs'} — ${p.length} lines`;$('pvP').textContent=p.length?cut(p):'(nothing yet — no plug & perf depths)';
  $('pvCLabel').textContent=`${$('cname').value||'Collars'} — ${c.length} lines`;$('pvC').textContent=c.length?cut(c):'(nothing yet — no casing tally)';
}

/* ---------- workbook writer ---------- */
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const colNum=s=>[...s].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0);
function setCells(doc,cells){
  const sd=doc.getElementsByTagNameNS(NS,'sheetData')[0],rows=new Map();
  for(const r of sd.children)rows.set(+r.getAttribute('r'),r);
  for(const [ref,val] of cells){
    const m=ref.match(/^([A-Z]+)(\d+)$/),rn=+m[2],cn=colNum(m[1]);
    let row=rows.get(rn);
    if(!row){row=doc.createElementNS(NS,'row');row.setAttribute('r',rn);let nx=null;for(const [k,el] of rows)if(k>rn&&(!nx||k<+nx.getAttribute('r')))nx=el;sd.insertBefore(row,nx);rows.set(rn,row)}
    let c=null,after=null;
    for(const x of row.children){const xc=colNum((x.getAttribute('r')||'').replace(/\d+/g,''));if(xc===cn){c=x;break}if(xc>cn){after=x;break}}
    if(!c){c=doc.createElementNS(NS,'c');c.setAttribute('r',ref);row.insertBefore(c,after)}
    const f=c.getElementsByTagNameNS(NS,'f')[0];
    if(f&&f.getAttribute('t')==='shared'&&f.getAttribute('ref'))continue; // never break a shared formula
    while(c.firstChild)c.removeChild(c.firstChild);c.removeAttribute('t');
    if(val==null||val==='')continue;
    if(typeof val==='number'){const v=doc.createElementNS(NS,'v');v.textContent=String(val);c.appendChild(v)}
    else{c.setAttribute('t','inlineStr');const is=doc.createElementNS(NS,'is'),t=doc.createElementNS(NS,'t');t.setAttribute('xml:space','preserve');t.textContent=val;is.appendChild(t);c.appendChild(is)}
  }
}
const parseX=s=>new DOMParser().parseFromString(s,'application/xml');
const serX=d=>{const s=new XMLSerializer().serializeToString(d);return s.startsWith('<?xml')?s:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+s};
async function buildWorkbook(){
  const res=await fetch('template.xlsx');if(!res.ok)throw new Error('the blank notes template could not be loaded');
  const zip=await JSZip.loadAsync(await res.arrayBuffer());
  const wbDoc=parseX(await zip.file('xl/workbook.xml').async('string')),rel=parseX(await zip.file('xl/_rels/workbook.xml.rels').async('string'));
  const tgt={};for(const r of rel.documentElement.children)tgt[r.getAttribute('Id')]=r.getAttribute('Target');
  const path={};for(const s of wbDoc.getElementsByTagNameNS(NS,'sheet')){const t=tgt[s.getAttribute('r:id')||s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')];path[s.getAttribute('name')]=t.startsWith('/')?t.slice(1):'xl/'+t}
  const edits={'Data Entry':new Map(),'Collars':new Map(),'Blaster':new Map()};
  const de=edits['Data Entry'],co=edits['Collars'],bl=edits['Blaster'];
  // Data Entry: depths, well info, shots
  $('out').value.split('\n').forEach((v,i)=>{const n=num(v);if(n!=null)de.set('D'+(6+i),n)});
  const txt=id=>$(id).value.trim();
  if(txt('wCo'))de.set('E1',txt('wCo'));
  if(txt('wName')){de.set('E2',txt('wName'));de.set('E3',txt('wName'))}
  if(txt('wUwi'))de.set('J1',txt('wUwi'));
  de.set('J2',$('wProv').value);
  const sp=shotPlan();
  if(sp.mode==='all')for(let r=7;r<=18;r++)de.set('E'+r,sp.gun);
  else if(sp.mode==='each')sp.per.forEach(p=>de.set('E'+p.row,p.g||''));
  // Collars
  if(tally){
    tally.collars.slice(0,796).forEach((v,i)=>co.set('B'+(4+i),v));
    tally.markers.slice(0,9).forEach((m,i)=>{co.set('M'+(4+2*i),m.top);co.set('M'+(5+2*i),m.bot)});
  }
  if(survey)survey.dev.forEach((d,i)=>{if(d.md!=null)co.set('O'+(5+i),d.md)});
  // Blaster
  const put=(k,col,first,max)=>B[k].map(x=>x.trim()).filter(Boolean).slice(0,max).forEach((v,i)=>bl.set(col+(first+i),v));
  put('bic','A',5,10);put('crew','B',5,10);put('cons','F',2,13);
  bl.set('C5',B.soft);
  B.guns.filter(gunStr).slice(0,9).forEach((g,i)=>{bl.set('A'+(29+i),gunStr(g));bl.set('B'+(29+i),gunEQ(g))});
  for(const [name,cells] of Object.entries(edits)){
    if(!cells.size)continue;const p=path[name];if(!p||!zip.file(p))throw new Error(`the template has no “${name}” sheet`);
    const d=parseX(await zip.file(p).async('string'));setCells(d,cells);zip.file(p,serX(d));
  }
  // make Excel recalculate everything on open; drop the old calculation chain
  let calc=wbDoc.getElementsByTagNameNS(NS,'calcPr')[0];
  if(!calc){calc=wbDoc.createElementNS(NS,'calcPr');wbDoc.documentElement.appendChild(calc)}
  calc.setAttribute('fullCalcOnLoad','1');zip.file('xl/workbook.xml',serX(wbDoc));
  if(zip.file('xl/calcChain.xml')){
    zip.remove('xl/calcChain.xml');
    for(const r of [...rel.documentElement.children])if(/calcChain/.test(r.getAttribute('Target')))r.remove();
    zip.file('xl/_rels/workbook.xml.rels',serX(rel));
    const ct=parseX(await zip.file('[Content_Types].xml').async('string'));
    for(const o of [...ct.documentElement.children])if(/calcChain/.test(o.getAttribute('PartName')||''))o.remove();
    zip.file('[Content_Types].xml',serX(ct));
  }
  return zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const XT='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const clean=(v,ext,def)=>{let n=v.trim().replace(/[\\/:*?"<>|]+/g,'-')||def;if(!n.toLowerCase().endsWith(ext))n+=ext;return n};
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),8000)}
async function freeName(dir,name){
  const dot=name.lastIndexOf('.'),stem=name.slice(0,dot),ext=name.slice(dot);
  for(let i=1;i<50;i++){const n=i===1?name:`${stem} (${i})${ext}`;try{await dir.getFileHandle(n)}catch(e){return n}}
  return name;
}
$('save').onclick=async()=>{
  const m=$('saveMsg');
  if(!sameWell().ok&&!$('confirmWell')?.checked){m.innerHTML='<span class="warn">Tick the box above first — the files are for different UWIs.</span>';return}
  const jobs=[];
  if($('cbX').checked)jobs.push({name:clean($('fname').value,'.xlsx','Boreal Notes'),type:XT,make:buildWorkbook});
  if($('cbP').checked){const r=perfLines();if(r.length)jobs.push({name:clean($('pname').value,'.txt','perfs'),type:'text/plain',make:async()=>new Blob([toTxt(r)],{type:'text/plain'})})}
  if($('cbC').checked){const r=collarLines();if(r.length)jobs.push({name:clean($('cname').value,'.txt','collars'),type:'text/plain',make:async()=>new Blob([toTxt(r)],{type:'text/plain'})})}
  if(!jobs.length){m.innerHTML='<span class="warn">Nothing to save — tick a file that has data.</span>';return}
  $('save').disabled=true;m.textContent='Building…';
  try{
    const done=[];
    if(window.showDirectoryPicker&&jobs.length>1){
      let dir;try{dir=await showDirectoryPicker({id:'well-notes',mode:'readwrite',startIn:'desktop'})}catch(e){if(e.name==='AbortError'){m.textContent='';return}throw e}
      for(const j of jobs){const blob=await j.make(),n=await freeName(dir,j.name),h=await dir.getFileHandle(n,{create:true}),w=await h.createWritable();await w.write(blob);await w.close();done.push(n)}
      m.innerHTML=`<span class="okc">Saved to ${esc(dir.name)}: ${done.map(esc).join(', ')}</span>`;
    }else if(window.showSaveFilePicker&&jobs.length===1){
      const j=jobs[0],ext=j.name.slice(j.name.lastIndexOf('.'));
      try{const h=await showSaveFilePicker({id:'well-notes',suggestedName:j.name,startIn:'desktop',types:[{description:ext==='.txt'?'Text file':'Excel workbook',accept:{[j.type]:[ext]}}]});const w=await h.createWritable();await w.write(await j.make());await w.close();m.innerHTML=`<span class="okc">Saved ${esc(h.name)}</span>`}
      catch(e){if(e.name==='AbortError'){m.textContent='';return}throw e}
    }else{
      for(const j of jobs){download(await j.make(),j.name);done.push(j.name);await new Promise(r=>setTimeout(r,400))}
      m.innerHTML=`<span class="okc">Saved to Downloads: ${done.map(esc).join(', ')}</span>`;
    }
  }catch(e){m.innerHTML=`<span class="warn">Couldn’t save: ${esc(e.message)}</span>`}
  finally{$('save').disabled=false}
};

/* ---------- file input ---------- */
let pasted=false;
const drop=$('drop');
drop.onclick=()=>$('file').click();
drop.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('file').click()}};
drop.ondragover=e=>{e.preventDefault();drop.classList.add('on')};
drop.ondragleave=()=>drop.classList.remove('on');
drop.ondrop=e=>{e.preventDefault();drop.classList.remove('on');addFiles([...e.dataTransfer.files])};
$('file').onchange=e=>{addFiles([...e.target.files]);e.target.value=''};
$('usePaste').addEventListener('click',()=>{pasted=true;files.forEach(f=>{if(f.kind==='perf')f.kind='none'});renderFiles()});
$('sample').addEventListener('click',()=>{pasted=true});
window.NB={addFiles,buildWorkbook,get files(){return files}};
renderLists();renderSum();
}
