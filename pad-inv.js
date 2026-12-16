/* Shared pad (TEST BUILD) – explosives inventory and dashboard. One inventory per pad, kept in the pad
   document (pad.inv), so both units and the managers see the same numbers.
   - Items are typed in: guns (usually 1–3 kinds), power charges, igniters, dets, tandem subs, switches, plugs…
     Each item says what uses it up: one per gun, one per plug, one per gun string (a stage with perfs), or none.
   - Deliveries in: item, quantity, TDG number, NEQ per item off the TDG.
   - Done on a stage takes that stage's items off (BRT det when the stage says BRT released = yes;
     power charge and plug by what's typed on the stage, else the first of that kind). Guns are matched to the stage's perf shots
     (Data Entry column E, e.g. "3x23g"); a perf whose shots don't name a gun type counts as the first gun type.
   - Dashboard: stages total/done/left, and per item: received, used, on hand, still needed, short.
   - Export: an Excel workbook with the same tables. */
(function(){
'use strict';
const A=window.PadApp,S=window.PadStore,$=id=>document.getElementById(id);
if(!A)return;
const esc=A.esc;
const CATS=[['gun','Gun','gun'],['charge','Power charge','plug'],['igniter','Igniter','plug'],['det','Det (guns)','gun'],['brtdet','BRT det','brt'],['tandem','Tandem sub','string'],['switch','Switch','plug'],['plug','Plug','plug'],['other','Other','none']];
const PER={gun:'1 per gun',plug:'1 per plug',string:'1 per gun string',brt:'1 when BRT released',none:'not used up automatically'};
/* Pick-list and kg each from Explosive inventory 2.6 / the notes' Blaster sheet. The kg fills in when picked and can be changed. */
const CATALOG=[['3 5/8 Compact','charge',0.456],['Tru-Stage','charge',0.489],['DB #10 slow','charge',0.35],['DB #20 slow','charge',0.46],['DB #10 STD','charge',0.35],
  ['DB #20 STD','charge',0.46],['#7 Eliminator','charge',0.355],['#5.5 Eliminator','charge',0.27],['Go igniter','igniter',0.0035],['Plug switch','switch',null],
  ['A140 Det','det',0.000325],['A105 Det (BRT)','brtdet',0.000479],['Tandem sub','tandem',null]];
const catalog=name=>CATALOG.find(c=>norm(c[0])===norm(name));
const catName=c=>(CATS.find(x=>x[0]===c)||[0,c])[1];
const n3=v=>v==null||!isFinite(v)?'':String(+(+v).toFixed(3));
const n6=v=>v==null||v===''||!isFinite(v)?'':String(+(+v).toFixed(6));   /* kg each: dets are 0.000325 */
let tab=localStorage.getItem('padtest.tab')||'stages';

/* ---------- the sums ---------- */
const inv=()=>Object.assign({items:[],rx:[]},A.pad&&A.pad.inv||{});
const norm=s=>String(s||'').toLowerCase().replace(/\s+/g,'');
/* What one stage uses: {itemId: qty} */
function stageUse(st,items,run,sh){
  const out={},add=(id,q)=>{if(id&&q)out[id]=(out[id]||0)+q};
  /* what the stage actually used: once any perf time is filled in on the run, only the perfs with a time count */
  const t=run&&run.t||{},anyT=(st.perfs||[]).some((_,i)=>t['B'+(21+i)]);
  const shot=(st.perfs||[]).map((_,i)=>!anyT||!!t['B'+(21+i)]);
  const nGuns=shot.filter(Boolean).length,hasPlug=!!st.plug,brt=/^y/i.test(String(t['K'+(33+(sh||0))]||'').trim());
  /* which one of a kind: the one typed on the stage (power charge G20, plug type G18), else the first listed */
  const typed={charge:t.G20,plug:t.G18};
  const pick=c=>{const l=items.filter(i=>i.cat===c);return (typed[c]&&l.find(i=>norm(i.name)===norm(typed[c])))||l[0]};
  for(const it of items){
    if(pick(it.cat)!==it)continue;
    if(it.per==='plug'&&hasPlug)add(it.id,it.qty||1);
    if(it.per==='string'&&nGuns)add(it.id,it.qty||1);
    if(it.per==='brt'&&brt)add(it.id,it.qty||1);
    if(it.per==='gun'&&it.cat!=='gun')add(it.id,nGuns*(it.qty||1));
  }
  /* guns: each perf to the gun type its shots name, else the first gun type */
  const guns=items.filter(i=>i.cat==='gun').filter(i=>i.per==='gun');
  if(guns.length)(st.perfs||[]).forEach((_,i)=>{if(!shot[i])return;const lab=norm((st.guns||[])[i]);const g=guns.find(x=>lab&&(norm(x.name)===lab||norm(x.match)===lab))||guns[0];add(g.id,g.qty||1)});
  return out;
}
function sums(){
  const p=A.pad,{items,rx}=inv(),it={};
  for(const i of items)it[i.id]={...i,rx:0,used:0,need:0};
  for(const r of rx)if(it[r.item]){it[r.item].rx+=+r.qty||0;it[r.item].rxNeq=(it[r.item].rxNeq||0)+(+r.qty||0)*(+(r.neq??it[r.item].neq)||0)}
  const wells=p.wells.map((wl,w)=>{let done=0;const usedBy=[];
    for(const st of wl.stages){const rs=A.runsOf(w,st.n),last=rs.length?rs[rs.length-1][1]:null,isDone=last&&last.status==='done';
      const u=stageUse(st,items,isDone?last:null,(wl.nPerf||12)-12);
      if(isDone){done++;for(const [id,q] of Object.entries(u))if(it[id])it[id].used+=q;usedBy.push({well:wl.name,n:st.n,unit:last.unit,at:last.doneAt,use:u})}
      else for(const [id,q] of Object.entries(u))if(it[id])it[id].need+=q;}
    return {name:wl.name,colour:wl.colour,total:wl.stages.length,done,usedBy}});
  for(const x of Object.values(it)){x.onHand=x.rx-x.used;x.short=Math.max(0,x.need-x.onHand)}
  const L=items.map(i=>it[i.id]),kg=f=>L.reduce((t,i)=>t+f(i),0);
  const neq={rx:kg(i=>i.rxNeq||0),used:kg(i=>i.used*(+i.neq||0)),onHand:kg(i=>i.onHand>0?i.onHand*(+i.neq||0):0),need:kg(i=>i.need*(+i.neq||0))};
  /* stages per day: by the stage's RIH date (the date on the stage, C5), else the day it was marked done */
  const days={};
  p.wells.forEach((wl,w)=>{for(const st of wl.stages){const rs=A.runsOf(w,st.n),last=rs.length?rs[rs.length-1][1]:null;if(!last||last.status!=='done')continue;
    let d=String((last.t||{}).C5||'').trim();if(!/^\d{4}-\d{2}-\d{2}$/.test(d)){if(!last.doneAt)continue;const t=new Date(last.doneAt);d=t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0')}
    const x=days[d]=days[d]||{d,n:0,wells:{}};x.n++;x.wells[wl.name]=(x.wells[wl.name]||0)+1}});
  const perDay=Object.values(days).sort((a,b)=>a.d<b.d?1:-1);
  return {neq,items:L,wells,perDay,total:wells.reduce((s,w)=>s+w.total,0),done:wells.reduce((s,w)=>s+w.done,0)};
}

/* ---------- tabs ---------- */
function showTab(t){tab=t;localStorage.setItem('padtest.tab',t);
  for(const b of document.querySelectorAll('#tabs [data-tab]'))b.classList.toggle('on',b.dataset.tab===t);
  $('stageArea').hidden=t!=='stages';$('invArea').hidden=t!=='inv';$('dashArea').hidden=t!=='dash';
  document.body.classList.toggle('notstages',t!=='stages');render()}
for(const b of document.querySelectorAll('#tabs [data-tab]'))b.onclick=()=>showTab(b.dataset.tab);

function render(){
  if(!A.pad)return;
  if(window.SN){const it=inv().items;SN.extraLists={pow:it.filter(i=>i.cat==='charge').map(i=>i.name),plug:it.filter(i=>i.cat==='plug').map(i=>i.name)}}
  for(const b of document.querySelectorAll('#tabs [data-tab]'))b.classList.toggle('on',b.dataset.tab===tab);
  $('stageArea').hidden=tab!=='stages';$('invArea').hidden=tab!=='inv';$('dashArea').hidden=tab!=='dash';document.body.classList.toggle('notstages',tab!=='stages');
  if(tab==='dash')renderDash();
  if(tab==='inv'&&!$('invArea').contains(document.activeElement))renderInv();
}

/* ---------- dashboard ---------- */
function renderDash(){
  const s=sums(),left=s.total-s.done,pct=s.total?Math.round(s.done/s.total*100):0;
  const neqOn=s.neq.onHand,neqUsed=s.neq.used;
  const shorts=s.items.filter(i=>i.short>0);
  $('dashArea').innerHTML=`
  <div class="tiles">
    <div class="tile"><b>${s.total}</b><span>stages on the pad</span></div>
    <div class="tile"><b>${s.done}</b><span>done</span></div>
    <div class="tile"><b>${left}</b><span>left</span></div>
    <div class="tile"><b>${pct}%</b><span>complete</span></div>
    <div class="tile"><b>${n3(s.neq.rx)||0}</b><span>kg NEQ total for the pad (received)</span></div>
    <div class="tile"><b>${n3(neqOn)||0}</b><span>kg NEQ on hand</span></div>
    <div class="tile"><b>${n3(neqUsed)||0}</b><span>kg NEQ used</span></div>
    <div class="tile"><b>${n3(s.neq.need)||0}</b><span>kg NEQ needed for stages left</span></div>
  </div>
  <div class="bar"><i style="width:${pct}%"></i></div>
  <h3>Stages by well</h3>
  <table class="f dash"><thead><tr><th>Well</th><th class="r">Total</th><th class="r">Done</th><th class="r">Left</th><th>% complete</th></tr></thead><tbody>
  ${s.wells.map(w=>{const p=w.total?Math.round(w.done/w.total*100):0;return `<tr><td><span class="sw" style="background:${esc(w.colour)}"></span> ${esc(w.name)}</td><td class="r">${w.total}</td><td class="r">${w.done}</td><td class="r">${w.total-w.done}</td><td><div class="bar sm"><i style="width:${p}%"></i></div> ${p}%</td></tr>`}).join('')}
  </tbody></table>
  <h3>Stages per day</h3>
  ${s.perDay.length?`<table class="f dash"><thead><tr><th>RIH date</th><th class="r">Stages done</th><th>By well</th></tr></thead><tbody>
  ${s.perDay.map(x=>`<tr><td>${esc(new Date(x.d+'T12:00').toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'}))}</td><td class="r"><b>${x.n}</b></td><td>${Object.entries(x.wells).map(([w,n])=>esc(w)+' '+n).join(' · ')}</td></tr>`).join('')}
  <tr class="tot"><td>Average a day</td><td class="r"><b>${(s.done/s.perDay.length).toFixed(1)}</b></td><td></td></tr></tbody></table>`:'<p class="mut">No stages done yet.</p>'}
  <h3>Explosives</h3>
  ${s.items.length?`${shorts.length?`<p class="warn">Short for the stages left: ${shorts.map(i=>esc(i.name)+' '+i.short).join(', ')}</p>`:'<p class="okc">Enough on hand for every stage left.</p>'}
  <div style="overflow:auto"><table class="f dash"><thead><tr><th>Item</th><th>Kind</th><th class="r">Received</th><th class="r">Used</th><th class="r">On hand</th><th class="r">Needed for stages left</th><th class="r">Short</th><th class="r">NEQ kg each</th><th class="r">NEQ kg on hand</th></tr></thead><tbody>
  ${s.items.map(i=>`<tr class="${i.short>0?'shortrow':''}"><td><b>${esc(i.name)}</b></td><td>${esc(catName(i.cat))}</td><td class="r">${i.rx}</td><td class="r">${i.used}</td><td class="r"><b>${i.onHand}</b></td><td class="r">${i.need}</td><td class="r">${i.short||''}</td><td class="r">${n6(i.neq)}</td><td class="r">${i.neq&&i.onHand>0?n3(i.onHand*i.neq):''}</td></tr>`).join('')}
  <tr class="tot"><td colspan="8"><b>Pad total</b></td><td class="r"><b>${n3(neqOn)||0}</b></td></tr>
  </tbody></table></div>`:'<p class="mut">No explosives set up yet. Add them on the Explosives tab.</p>'}
  <div class="row"><button id="xlsBtn">Download as Excel</button><span class="small mut">Dashboard, deliveries, and what each done stage used.</span></div>`;
  $('xlsBtn').onclick=exportXlsx;
}

/* ---------- inventory: items and deliveries ---------- */
function renderInv(){
  const ro=A.viewOnly(),{items,rx}=inv(),s=sums(),byId=Object.fromEntries(s.items.map(i=>[i.id,i]));
  const opt=(v,list)=>list.map(([k,l])=>`<option value="${k}"${k===v?' selected':''}>${esc(l)}</option>`).join('');
  $('invArea').innerHTML=`
  <p class="mut small">One inventory for the whole pad. Done on a stage takes its items off: guns go by each perf's shots on Data Entry (e.g. 3x23g – type that in "Matches shots"); a perf with no match counts as the first gun type.</p>
  <div class="tiles"><div class="tile"><b>${n3(s.neq.rx)||0}</b><span>kg NEQ total for the pad (received)</span></div><div class="tile"><b>${n3(s.neq.onHand)||0}</b><span>kg NEQ on hand</span></div><div class="tile"><b>${n3(s.neq.used)||0}</b><span>kg NEQ used</span></div></div>
  <datalist id="dlCat">${CATALOG.map(c=>`<option value="${esc(c[0])}">`).join('')}</datalist>
  <h3>Items</h3>
  <div style="overflow:auto"><table class="f inv"><thead><tr><th>Name</th><th>Kind</th><th>Used up</th><th>Qty each</th><th>Matches shots</th><th>NEQ kg each (TDG)</th><th class="r">On hand</th>${ro?'':'<th></th>'}</tr></thead><tbody>
  ${items.map((i,ix)=>ro?`<tr><td><b>${esc(i.name)}</b></td><td>${esc(catName(i.cat))}</td><td>${esc(PER[i.per])}</td><td>${i.qty||1}</td><td>${esc(i.match||'')}</td><td>${n6(i.neq)}</td><td class="r">${byId[i.id]?byId[i.id].onHand:''}</td></tr>`:
    `<tr data-ix="${ix}"><td><input data-f="name" list="dlCat" value="${esc(i.name)}" style="width:170px"></td><td><select data-f="cat">${opt(i.cat,CATS.map(c=>[c[0],c[1]]))}</select></td>
     <td><select data-f="per">${opt(i.per,Object.entries(PER))}</select></td><td><input data-f="qty" inputmode="decimal" value="${i.qty||1}" style="width:60px"></td>
     <td>${i.cat==='gun'?`<input data-f="match" value="${esc(i.match||'')}" placeholder="e.g. 3x23g" style="width:110px">`:''}</td>
     <td><input data-f="neq" inputmode="decimal" value="${esc(i.neq??'')}" style="width:90px"></td><td class="r"><b>${byId[i.id]?byId[i.id].onHand:''}</b></td><td><button class="small" data-del="${ix}">Remove</button></td></tr>`).join('')}
  </tbody></table></div>
  ${ro?'':`<div class="row"><select id="newCat">${CATS.map(c=>`<option value="${c[0]}">${c[1]}</option>`).join('')}</select><input id="newName" list="dlCat" placeholder="Pick or type, e.g. DB #20 slow" style="width:240px"><button id="addItem">Add item</button>
    ${items.length?'':'<button id="starter">Start with the usual list</button>'}<button class="pri" id="saveItems" hidden>Save changes</button><span class="small" id="itemMsg"></span></div>`}
  <h3>Deliveries in</h3>
  ${ro||!items.length?'':`<div class="row"><select id="rxItem">${items.map(i=>`<option value="${esc(i.id)}">${esc(i.name)}</option>`).join('')}</select>
    <input id="rxQty" inputmode="numeric" placeholder="Qty" style="width:80px"><input id="rxNeq" inputmode="decimal" placeholder="NEQ kg each (TDG)" style="width:160px"><input id="rxTdg" placeholder="TDG / BOL #" style="width:130px">
    <button class="pri" id="rxAdd">Add delivery</button><span class="small mut">a negative qty = sent back</span></div>`}
  ${rx.length?`<table class="f inv"><thead><tr><th>Date</th><th>Item</th><th class="r">Qty</th><th class="r">NEQ kg each</th><th>TDG</th><th>By</th></tr></thead><tbody>
    ${rx.slice().reverse().map(r=>`<tr><td>${new Date(r.at).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}</td><td>${esc((items.find(i=>i.id===r.item)||{}).name||'(removed)')}</td><td class="r">${r.qty}</td><td class="r">${n6(r.neq)}</td><td>${esc(r.tdg||'')}</td><td>${esc(r.unit||'')}</td></tr>`).join('')}</tbody></table>`:'<p class="mut">No deliveries yet.</p>'}`;
  if(ro)return;
  if($('rxItem'))$('rxItem').onchange=()=>{const it=items.find(i=>i.id===$('rxItem').value);$('rxNeq').value=it&&it.neq!=null?it.neq:''};
  if($('rxItem'))$('rxItem').onchange();
  const dirty=()=>{$('saveItems').hidden=false;$('itemMsg').textContent='Not saved yet'};
  for(const el of $('invArea').querySelectorAll('tr[data-ix] [data-f]'))el.addEventListener('input',dirty);
  /* picking a name from the list fills its kind and kg (still changeable) */
  for(const el of $('invArea').querySelectorAll('tr[data-ix] [data-f=name]'))el.addEventListener('input',()=>{const c=catalog(el.value);if(!c)return;const row=el.closest('tr');
    const k=row.querySelector('[data-f=neq]');if(k&&c[2]!=null)k.value=c[2];const cs=row.querySelector('[data-f=cat]');if(cs){cs.value=c[1];row.querySelector('[data-f=per]').value=(CATS.find(x=>x[0]===c[1])||[])[2]||'none'}});
  $('newName').addEventListener('input',()=>{const c=catalog($('newName').value);if(c)$('newCat').value=c[1]});
  for(const b of $('invArea').querySelectorAll('[data-del]'))b.onclick=async()=>{const it=items[+b.dataset.del];
    if(rx.some(r=>r.item===it.id)&&!await uiAsk(it.name+' has deliveries. Remove it anyway? (Its deliveries stay in the list.)'))return;
    saveItems(items.filter((_,i)=>i!==+b.dataset.del))};
  $('addItem').onclick=()=>{const name=$('newName').value.trim();if(!name){$('newName').focus();return}const cat=$('newCat').value;
    const c=catalog(name);saveItems([...readItems(items),{id:'i'+Date.now().toString(36),cat,name,per:(CATS.find(x=>x[0]===cat)||[])[2]||'none',qty:1,neq:c&&c[2]!=null?c[2]:null}])};
  if($('starter'))$('starter').onclick=()=>{const t=Date.now().toString(36),mk=(k,cat,name,per)=>({id:'i'+t+k,cat,name,per,qty:1,neq:null});
    const mkc=(k,name)=>{const c=catalog(name);return {...mk(k,c[1],name,(CATS.find(x=>x[0]===c[1])||[])[2]),neq:c[2]}};
    saveItems([mk(1,'gun','3x23g gun','gun'),mkc(2,'DB #20 slow'),mkc(3,'Go igniter'),mkc(4,'A140 Det'),mkc(5,'A105 Det (BRT)'),mkc(6,'Tandem sub'),mkc(7,'Plug switch')].map((x,i)=>i?x:{...x,match:'3x23g'}))};
  $('saveItems').onclick=()=>saveItems(readItems(items));
  if($('rxAdd'))$('rxAdd').onclick=addDelivery;
}
function readItems(items){
  return items.map((it,ix)=>{const row=$('invArea').querySelector(`tr[data-ix="${ix}"]`);if(!row)return it;const g=f=>{const e=row.querySelector(`[data-f="${f}"]`);return e?e.value.trim():undefined};
    const neq=g('neq'),qty=+g('qty');return {...it,name:g('name')||it.name,cat:g('cat'),per:g('per'),qty:isFinite(qty)&&qty>0?qty:1,match:g('match')??it.match??'',neq:neq===''?null:+neq}});
}
async function saveItems(list){
  try{await S.tx(A.padId,()=>({'inv.items':list}));}catch(e){uiAlert(e.message);return}
  renderInv();
}
async function addDelivery(){
  const item=$('rxItem').value,qty=Math.round(+$('rxQty').value),neqS=$('rxNeq').value.trim(),neq=neqS===''?null:+neqS,tdg=$('rxTdg').value.trim();
  if(!qty){$('rxQty').focus();return}
  if(neqS!==''&&!isFinite(neq)){$('rxNeq').focus();return}
  const r={at:Date.now(),item,qty,neq,tdg,unit:A.unit||'',by:A.user.email};
  try{await S.tx(A.padId,p=>{const v=p.inv||{};const items=(v.items||[]).map(i=>i.id===item&&neq!=null?{...i,neq}:i);return {'inv.rx':[...(v.rx||[]),r],'inv.items':items}})}catch(e){uiAlert(e.message);return}
  renderInv();
}

/* ---------- Excel export (plain tables, no macros) ---------- */
async function exportXlsx(){
  const s=sums(),{items,rx}=inv(),p=A.pad;
  const sheets=[
    ['Dashboard',[['Pad',p.name],['Stages',s.total],['Done',s.done],['Left',s.total-s.done],[],
      ['Item','Kind','Received','Used','On hand','Needed for stages left','Short','NEQ kg each','NEQ kg on hand'],
      ...s.items.map(i=>[i.name,catName(i.cat),i.rx,i.used,i.onHand,i.need,i.short,i.neq??'',i.neq?+(i.onHand*i.neq).toFixed(3):'']),[],
      ['NEQ kg total for the pad (received)',+s.neq.rx.toFixed(3)],['NEQ kg on hand',+s.neq.onHand.toFixed(3)],['NEQ kg used',+s.neq.used.toFixed(3)],['NEQ kg needed for stages left',+s.neq.need.toFixed(3)]]],
    ['Stages',[['Well','Total stages','Stages completed','Stages remaining','% complete'],...s.wells.map(w=>[w.name,w.total,w.done,w.total-w.done,w.total?+(w.done/w.total*100).toFixed(1):0])]],
    ['Stages per day',[['RIH date','Stages done',...p.wells.map(w=>w.name)],...s.perDay.map(x=>[x.d,x.n,...p.wells.map(w=>x.wells[w.name]||0)])]],
    ['Deliveries',[['Date','Item','Qty','NEQ kg each','TDG','Unit','By'],...rx.map(r=>[new Date(r.at).toLocaleString(),(items.find(i=>i.id===r.item)||{}).name||'',r.qty,r.neq??'',r.tdg||'',r.unit||'',r.by||''])]],
    ['Used',[['Date','Well','Stage','Unit',...items.map(i=>i.name)],...s.wells.flatMap(w=>w.usedBy).sort((a,b)=>(a.at||0)-(b.at||0)).map(u=>[u.at?new Date(u.at).toLocaleString():'',u.well,u.n,u.unit,...items.map(i=>u.use[i.id]||0)])]],
  ];
  const bytes=await xlsx(sheets);
  if(window.padDownload)return window.padDownload(bytes,(p.name+' explosives.xlsx').replace(/[\\/:*?"<>|]/g,'-'));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download=(p.name+' explosives.xlsx').replace(/[\\/:*?"<>|]/g,'-');document.body.appendChild(a);a.click();a.remove();
}
async function xlsx(sheets){
  const z=new JSZip(),x=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const col=n=>{let s='';n++;while(n>0){const m=(n-1)%26;s=String.fromCharCode(65+m)+s;n=(n-1-m)/26}return s};
  z.file('[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
  z.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  z.file('xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map(([n],i)=>`<sheet name="${x(n)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`);
  z.file('xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  z.file('xl/styles.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>');
  sheets.forEach(([n,rows],i)=>{
    /* the header row of each table in bold */
    const head=new Set([rows.findIndex(r=>r.length>2)]);
    const body=rows.map((r,ri)=>`<row r="${ri+1}">${r.map((v,ci)=>{const ref=col(ci)+(ri+1),st=head.has(ri)?' s="1"':'';
      return typeof v==='number'&&isFinite(v)?`<c r="${ref}"${st}><v>${v}</v></c>`:v===''||v==null?'':`<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${x(v)}</t></is></c>`}).join('')}</row>`).join('');
    const w=Math.max(...rows.map(r=>r.length),1);
    z.file(`xl/worksheets/sheet${i+1}.xml`,`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="${w}" width="18" customWidth="1"/></cols><sheetData>${body}</sheetData></worksheet>`);
  });
  return z.generateAsync({type:'uint8array',compression:'DEFLATE'});
}

/* a power charge typed on a stage that isn't in the list: add it to the pad's inventory */
if(window.SN)SN.onNewCharge=async(name,kg)=>{
  if(!A.pad)return 'Added on this computer.';
  if(A.viewOnly())return 'Added on this computer (view-only: not added to the pad).';
  const {items}=inv();if(items.some(i=>norm(i.name)===norm(name)))return 'Already in the pad inventory.';
  const it={id:'i'+Date.now().toString(36),cat:'charge',name,per:'plug',qty:1,neq:kg??null};
  await S.tx(A.padId,p=>({'inv.items':[...((p.inv&&p.inv.items)||[]),it]}));
  render();return 'Added to the pad inventory (Explosives tab).';
};
window.PadInv={render,sums,stageUse};
})();
