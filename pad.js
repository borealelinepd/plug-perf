/* Shared pad (TEST BUILD). Two or more units on one pad: sign in, open the pad, take a stage
   ("Unit X working"), type its times (saved as typed, the other unit sees them within a minute),
   hand it off with a reason (orange, the other unit can take over), Done (read-only).
   Managers get the same pad view, read-only. Storage is in pad-store.js. */
(function(){
'use strict';
const S=window.PadStore,$=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fx1=v=>v==null?'':(Math.round(Math.abs(v)*10+1e-9)/10*Math.sign(v)).toFixed(1); /* Excel's half-away-from-zero */
const hm=d=>String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const ago=t=>{if(!t)return '';const s=Math.round((Date.now()-t)/1000);return s<60?'just now':s<3600?Math.round(s/60)+' min ago':Math.round(s/3600)+' h ago'};
const COLOURS={Red:'#FF0000',Green:'#009900',Blue:'#0000FF',Yellow:'#FFFF00',Cyan:'#00FFFF',Magenta:'#FF00FF',Orange:'#FFA500',Purple:'#800080',Lime:'#00FF00',Pink:'#FFC0CB',Brown:'#A52A2A',Gray:'#595959',Gold:'#FFD700',Teal:'#008080',Navy:'#000080'};

/* The run times, in the stage sheet's order. Everything shared about a stage is keyed by its Stage sheet cell
   (B8 etc.), so each unit's form and workbook take the other unit's entries straight in. Perf and POOH rows sit
   lower by the extra perf rows in the 20-gun notes (sh = perf rows - 12). */
function timeRows(st,nPerf){
  const sh=(nPerf||12)-12;
  const r=[['B8','E-line ready for next run'],['B9','Pick up lubricator, install onto wellhead'],['B10','Pressure test lubricator'],['B11','Open master, RIH'],
    ['B12','Switch test @ 100 m'],['B13','Switch test @ KOP'],['B14','Kick in fluid pump'],['B17','Kicked out pumps']];
  if(st.plug)r.push(['B18','Set bridge plug',st.plug]);
  (st.perfs||[]).forEach((d,i)=>r.push(['B'+(21+i),'Perf '+(i+1)+' fired',d]));
  return r.concat([['B'+(33+sh),'Start POOH'],['B'+(34+sh),'Close master, bleed off (WL at surface)'],['B'+(35+sh),'Lay down lubricator / prepare next run']]);
}

/* ---------- state ---------- */
let pollTick=null,user=null,unit=localStorage.getItem('padtest.unit')||'',padId=null,pad=null,unsub=null,poll=null,sel=null;
const pend={};let flushT=null,flushAt=0,lastSaved=0,saveErr='';
const viewOnly=()=>!user||/manag/i.test(user.role||'');
const runKey=(w,n,r)=>'w'+w+'s'+n+'r'+(r||1);

/* ---------- sign in ---------- */
function showScreen(id){for(const s of ['scrSign','scrPads','scrPad'])$(s).hidden=s!==id}
function authChange(u){
  user=u;
  $('who').innerHTML=u?esc(u.email)+(u.role?' · '+esc(u.role):'')+' <button class="small" id="outBtn">Sign out</button>':'';
  if(u)$('outBtn').onclick=()=>{flush();S.signOut()};
  if(!u){closePad();showScreen('scrSign');return}
  if(u.unverified){showScreen('scrSign');$('signMsg').innerHTML='Check your email ('+esc(u.email)+') and click the link to confirm it, then <button class="small" id="vBtn">I\'ve confirmed</button> <button class="small" id="rvBtn">Send again</button>';
    $('vBtn').onclick=()=>S.reload();$('rvBtn').onclick=()=>S.resendVerify();return}
  if(!u.role){showScreen('scrSign');$('signMsg').innerHTML='<span class="warn">'+esc(u.email)+' is not on the allowed list'+(u.error?' ('+esc(u.error)+')':'')+'.</span> In Airtable Employees, your Email must match and "Boreal Notes access" must be ticked; the list is copied about every hour.';return}
  const want=new URLSearchParams(location.hash.slice(1)).get('pad');
  if(want)openPad(want);else showPads();
}
async function doSign(create){
  $('signMsg').textContent='';
  try{await S.signIn($('email').value,$('pw').value,create);if(create&&S.mode==='firebase')$('signMsg').textContent='Account made. Check your email for the confirmation link.';else if(S.refresh)await S.refresh()}
  catch(e){$('signMsg').innerHTML='<span class="warn">'+esc(e.message.replace(/^Firebase: /,''))+'</span>'}
}
$('signBtn').onclick=()=>doSign(false);$('makeBtn').onclick=()=>doSign(true);
$('pw').onkeydown=e=>{if(e.key==='Enter')doSign(false)};
$('forgotBtn').onclick=async()=>{try{await S.resetPw($('email').value);$('signMsg').textContent='Password reset email sent.'}catch(e){$('signMsg').innerHTML='<span class="warn">'+esc(e.message)+'</span>'}};

/* ---------- pad list ---------- */
async function showPads(){
  closePad();showScreen('scrPads');history.replaceState(null,'',location.pathname+location.search);
  $('unit').value=unit;$('unitRow').hidden=viewOnly();$('newPadBox').hidden=viewOnly();
  $('padList').innerHTML='<span class="mut">Loading…</span>';
  try{const ps=await S.listPads();
    $('padList').innerHTML=ps.length?ps.map(p=>`<button class="padbtn" data-id="${esc(p.id)}"><b>${esc(p.name)}</b><small>${p.createdAt?new Date(p.createdAt).toLocaleDateString():''}</small></button>`).join(''):'<span class="mut">No pads yet.'+(viewOnly()?'':' Make one below.')+'</span>';
    for(const b of $('padList').querySelectorAll('[data-id]'))b.onclick=()=>openPad(b.dataset.id);
    /* live test only: add the example pads (two regression-corpus clients, with their notes workbooks) */
    if((S.mode==='artifact'||window.PAD_TEST)&&!viewOnly()&&!ps.some(p=>/\(example\)$/.test(p.name))){
      $('padList').insertAdjacentHTML('beforeend','<p><button class="pri" id="exBtn">Add the two example pads (KELT, Cygnet)</button></p>');
      $('exBtn').onclick=async()=>{const b=$('exBtn');b.disabled=true;b.textContent='Adding…';
        try{const ex=window.EXAMPLE_PADS?JSON.parse(JSON.stringify(window.EXAMPLE_PADS)):await (await fetch('example-pads.json')).json();for(const p of ex){p.createdAt=Date.now();p.createdBy=user.email;await S.createPad(p)}showPads()}
        catch(e){b.disabled=false;b.textContent='Could not add them ('+e.message+') – try again'}}}
  }catch(e){$('padList').innerHTML='<span class="warn">'+esc(e.message)+'</span>'}
}
$('unit').oninput=()=>{unit=$('unit').value.trim();localStorage.setItem('padtest.unit',unit)};
$('testPad').onclick=async()=>{
  const wells=['A','B'].map((L,w)=>({name:'Test '+L,colour:w?'#0000FF':'#FF0000',stages:Array.from({length:12},(_,i)=>{const plug=5200-i*95-w*3;return {n:i+1,plug:i?plug:null,perfs:[plug-8,plug-26,plug-44,plug-62].map(d=>Math.round(d*10)/10),guns:w?['3x23g','3x23g','4x23g','4x23g']:['3x23g','3x23g','3x23g','3x23g']}})}));
  await newPad('Test pad '+new Date().toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}),wells);
};
$('wbBtn').onclick=()=>$('wbFile').click();
$('wbFile').onchange=async e=>{
  $('newMsg').textContent='Reading…';const wells=[];let loc='';
  for(const f of e.target.files){try{const w=await readWell(f);wells.push(w);loc=loc||w.loc}catch(x){$('newMsg').innerHTML='<span class="warn">'+esc(f.name+': '+x.message)+'</span>';return}}
  e.target.value='';if(!wells.length)return;
  const name=await uiAsk('Pad name',true,loc||wells.map(w=>w.name).join(' / '));if(!name)return;
  await newPad(name,wells);
};
async function newPad(name,wells){
  try{const id=await S.createPad({name,wells,createdAt:Date.now(),createdBy:user.email,runs:{}});$('newMsg').textContent='';openPad(id)}
  catch(e){$('newMsg').innerHTML='<span class="warn">'+esc(e.message)+'</span>'}
}

/* A well from its notes workbook: name, colour, location, and each stage's plug and perf depths off Data Entry. */
async function readWell(file){
  const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main',RNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const px=s=>new DOMParser().parseFromString(s,'application/xml');
  const zip=await JSZip.loadAsync(await file.arrayBuffer());
  const wb=px(await zip.file('xl/workbook.xml').async('string')),rel=px(await zip.file('xl/_rels/workbook.xml.rels').async('string'));
  const tgt={};for(const r of rel.documentElement.children)tgt[r.getAttribute('Id')]=r.getAttribute('Target');
  const paths={};for(const s of wb.getElementsByTagNameNS(NS,'sheet')){const t=tgt[s.getAttributeNS(RNS,'id')||s.getAttribute('r:id')];paths[s.getAttribute('name')]=t.startsWith('/')?t.slice(1):'xl/'+t}
  if(!paths['Data Entry']||!paths['Stage 1'])throw new Error('not a Boreal Notes workbook');
  const sst=[];const sf=zip.file('xl/sharedStrings.xml');
  if(sf)for(const si of px(await sf.async('string')).getElementsByTagNameNS(NS,'si')){let t='';for(const x of si.getElementsByTagNameNS(NS,'t'))t+=x.textContent;sst.push(t)}
  const cells=async n=>{const o={};for(const c of px(await zip.file(paths[n]).async('string')).getElementsByTagNameNS(NS,'c')){const t=c.getAttribute('t'),v=c.getElementsByTagNameNS(NS,'v')[0];let x=null;if(t==='inlineStr'){x='';for(const q of c.getElementsByTagNameNS(NS,'t'))x+=q.textContent}else if(v)x=t==='s'?sst[+v.textContent]:t==='str'||t==='e'?v.textContent:+v.textContent;o[c.getAttribute('r')]=x}return o};
  const de=await cells('Data Entry'),s1=await cells('Stage 1');
  let nPerf=0;for(const [r,v] of Object.entries(s1))if(/^C\d+$/.test(r)&&String(v).trim()==='Perforated Wellbore from')nPerf++;
  const num=v=>{const n=+v;return v!=null&&v!==''&&isFinite(n)&&n>0?n:null};
  const nSt=Object.keys(paths).filter(n=>/^Stage \d+$/.test(n)).length,stages=[];
  for(let n=1;n<=nSt;n++){const r=6+(n-1)*(nPerf+1),plug=num(de['D'+r]),perfs=[],guns=[];for(let i=1;i<=nPerf;i++){const d=num(de['D'+(r+i)]);if(d){perfs.push(d);guns.push(String(de['E'+(r+i)]??'').trim())}}if(plug||perfs.length)stages.push({n,plug,perfs,guns})}
  if(!stages.length)throw new Error('no plug or perf depths on Data Entry');
  return {name:String(de.E2||file.name.replace(/\.xlsx$/i,'')).trim(),colour:COLOURS[String(de.B2||'').trim()]||'#888888',loc:String(de.J1||'').trim(),file:file.name,nPerf,stages};
}

/* ---------- the pad ---------- */
function openPad(id){
  closePad();padId=id;showScreen('scrPad');history.replaceState(null,'','#pad='+encodeURIComponent(id));
  $('padName').textContent='…';
  const got=(p,err)=>{if(err||!p){$('padName').textContent=err?err.message:'Pad not found';return}pad=p;render()};
  if(viewOnly()){ /* managers: a fresh copy every couple of minutes while the screen is showing (cheaper than listening) */
    const tick=async()=>{if(document.hidden)return;try{got(await S.getPad(id))}catch(e){got(null,e)}};
    pollTick=tick;tick();poll=setInterval(tick,S.MANAGER_POLL_MS);document.addEventListener('visibilitychange',tick);
  }else unsub=S.watchPad(id,got);
}
function closePad(){flush();if(unsub)unsub();unsub=null;if(poll){clearInterval(poll);document.removeEventListener('visibilitychange',pollTick)}poll=null;pollTick=null;pad=null;padId=null;sel=null}
$('backBtn').onclick=showPads;
/* for the explosives inventory and dashboard (pad-inv.js) */
window.PadApp={get pad(){return pad},get padId(){return padId},get user(){return user},get unit(){return unit},viewOnly,runsOf:(w,n)=>runsOf(w,n),esc,fx1};

/* A stage's runs: run 1, and (2) etc. once miss runs come in. */
const runsOf=(w,n)=>Object.entries(pad.runs||{}).filter(([k,r])=>r.w===w&&r.n===n).sort((a,b)=>a[1].r-b[1].r);
function stageState(w,n){const rs=runsOf(w,n);if(!rs.length)return {cls:'free',txt:''};const r=rs[rs.length-1][1];
  if(r.status==='done')return {cls:'done',txt:r.unit};if(r.status==='handoff')return {cls:'hand',txt:r.unit};return {cls:'work',txt:r.unit}}

function render(){
  $('padName').textContent=pad.name;
  $('padSub').innerHTML=viewOnly()?'View only'+' · refreshes every '+Math.round(S.MANAGER_POLL_MS/1000)+' s'+' · <button class="small" id="refBtn">Refresh now</button>':'You are <b>'+esc(unit||'(no unit set)')+'</b>';
  if($('refBtn'))$('refBtn').onclick=()=>pollTick&&pollTick();
  $('wellsBox').innerHTML=pad.wells.map((wl,w)=>{
    const done=wl.stages.filter(s=>stageState(w,s.n).cls==='done').length;
    return `<div class="wl"><h3><span class="sw" style="background:${esc(wl.colour)}"></span>${esc(wl.name)} <span class="mut">${done}/${wl.stages.length} done</span></h3><div class="stages">`+
    wl.stages.map(s=>{const st=stageState(w,s.n),on=sel&&sel.w===w&&sel.n===s.n;return `<button class="st ${st.cls}${on?' on':''}" data-w="${w}" data-n="${s.n}">${s.n}<small>${esc(st.txt)||(s.plug?fx1(s.plug):s.perfs.length+' perfs')}</small></button>`}).join('')+'</div></div>'}).join('');
  for(const b of $('wellsBox').querySelectorAll('.st'))b.onclick=()=>{flush();sel={w:+b.dataset.w,n:+b.dataset.n};render();$('stageBox').scrollIntoView({behavior:'smooth',block:'start'})};
  renderStage();
  if(window.PadInv)PadInv.render();
}

/* The well's own notes workbook, if this unit has opened it: then the stage shows the full stage-sheet form,
   acid calculator and blasters log (stages.js), and saves into that workbook. */
const SN=window.SN;
const bookFor=wl=>SN&&SN.books.find(b=>b.name===wl.file||b.well===wl.name)||null;
let applying=false,openP=null;
function renderStage(){
  const box=$('stageBox');
  if(!sel||!pad){box.hidden=true;box.dataset.sig='';$('bookBar').hidden=true;if(SN&&SN.cur)SN.selectBook(null);return}
  box.hidden=false;
  const wl=pad.wells[sel.w],st=wl.stages.find(s=>s.n===sel.n);
  const rs=runsOf(sel.w,sel.n),cur=rs.length?rs[rs.length-1]:null,k=cur&&cur[0],r=cur&&cur[1];
  const mine=!!(r&&r.status==='working'&&r.unit===unit&&r.by===user.email);
  const book=viewOnly()?null:bookFor(wl);
  const t=Object.assign({},r&&r.t||{},mine&&pend[k]||{}),tu=r&&r.tu||{};
  /* while you type in your own stage (no workbook), an update coming back doesn't redraw the boxes */
  const sig=[sel.w,sel.n,k,r&&r.status,r&&r.unit,mine,!!book].join('|');
  const same=box.dataset.sig===sig;box.dataset.sig=sig;
  let head,btns='';
  if(!r){head='<span class="mut">Nobody has taken this stage yet.</span>';if(!viewOnly())btns='<button class="pri" id="takeBtn">Start this stage</button>'}
  else if(r.status==='working'){head=`<b class="pill work">${esc(r.unit)} working</b> <span class="mut">${esc(r.by)} · ${ago(r.at)}</span>`;
    if(mine)btns='<button id="handBtn">Hand off…</button> <button class="pri" id="doneBtn">Done</button>';
    else if(!viewOnly())btns='<button id="forceBtn">Take over…</button> <span class="mut small">only if '+esc(r.unit)+' can\'t carry on (asks for a reason)</span>';}
  else if(r.status==='handoff'){head=`<b class="pill hand">Handed off by ${esc(r.unit)}</b> <span class="mut">${ago(r.at)} · reason: ${esc(r.reason)}</span>`;if(!viewOnly())btns='<button class="pri" id="overBtn">Take over</button>'}
  else head=`<b class="pill done">Done</b> <span class="mut">${esc(r.unit)} · ${esc(r.by)} · ${r.doneAt?new Date(r.doneAt).toLocaleString():''}</span>`;
  const log=(r&&r.log||[]).map(l=>`<li>${new Date(l.at).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})} · ${esc(l.unit)} · ${esc(l.what)}${l.reason?' – '+esc(l.reason):''}</li>`).join('');
  const headHtml=`<h2><span class="sw" style="background:${esc(wl.colour)}"></span>${esc(wl.name)} – Stage ${sel.n}${r&&r.r>1?' ('+r.r+')':''}</h2>
    <div class="row">${head}</div><div class="row">${btns}</div>${mine?'<p class="mut small" id="saveMsg"></p>':''}`;
  if(book){
    box.innerHTML=headHtml+(log?`<details><summary class="small">History</summary><ul class="log">${log}</ul></details>`:'');
    $('bookBar').hidden=true;
    (async()=>{
      if(SN.cur!==book||SN.stage!==sel.n){SN.selectBook(book);openP=SN.openStage(sel.n)}
      await openP;
      applying=true;SN.remote=true;try{SN.putValues('Stage '+sel.n,Object.fromEntries(Object.entries(r&&r.t||{}).filter(([ref])=>!(mine&&pend[k]&&ref in pend[k]))))}finally{applying=false;SN.remote=false}
      SN.setReadOnly(!mine);
      if(mine){ /* the stage before on this well: what was typed there carries into this one */
        const prev=wl.stages.filter(x=>x.n<sel.n).pop(),pr=prev&&runsOf(sel.w,prev.n).pop();
        if(pr)SN.carryIn(pr[1].t||{});
      }
    })();
  }else{
    if(SN&&SN.cur)SN.selectBook(null);
    $('bookBar').hidden=viewOnly();
    $('bookMsg').innerHTML='Open <b>'+esc(wl.file||wl.name)+'</b> (this unit\'s own copy) for the full stage sheet, the <b>acid calculator</b> and the <b>blasters log</b>, saved into your workbook as you go.'+
      (wl.demo?' <button class="pri" id="demoWb">Open the example workbook for '+esc(wl.name)+'</button>':'');
    if(wl.demo)$('demoWb').onclick=async()=>{const b=$('demoWb');b.disabled=true;b.textContent='Loading…';
      try{const r=await fetch(wl.demo);if(!r.ok)throw new Error('HTTP '+r.status);const buf=await r.arrayBuffer();await SN.addFiles([{file:new File([buf],wl.file)}])}
      catch(e){b.disabled=false;b.textContent='Open the example workbook for '+esc(wl.name);
        /* a page opened from a folder can't read files by itself: pick it */
        $('openMsg').innerHTML='Pick <b>'+esc(wl.demo.split('/').pop())+'</b> from the <b>demo</b> folder.';$('openFile').click()}};
    if(mine&&same)return;
    const focus=document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.t;
    const rows=timeRows(st,wl.nPerf).map(([ref,lab,depth])=>{
      const v=t[ref]||'',who=tu[ref]&&r&&tu[ref]!==r.unit?` <span class="mut small">(${esc(tu[ref])})</span>`:'';
      return `<tr><td class="lbl">${esc(lab)}${depth?` <span class="mut">${fx1(depth)}</span>`:''}</td><td>${mine?`<input type="text" class="t24" inputmode="numeric" maxlength="5" placeholder="hh:mm" data-t="${ref}" value="${esc(v)}"><button class="small now" data-now="${ref}">Now</button>`:`<span class="tv">${esc(v)||'<span class="mut">–</span>'}</span>`}${who}</td></tr>`}).join('');
    box.innerHTML=headHtml+`<div class="row"><label>Date ${mine?`<input type="date" data-t="C5" value="${esc(t.C5||'')}">`:`<b>${esc(t.C5||'–')}</b>`}</label></div>
      <table class="f"><tbody>${rows}</tbody></table>${log?`<h3>History</h3><ul class="log">${log}</ul>`:''}`;
    for(const i of box.querySelectorAll('input.t24'))i.addEventListener('blur',()=>{const v=SN?SN.normT(i.value):i.value;if(v!==i.value){i.value=v;queue(k,i.dataset.t,v)}});
    for(const i of box.querySelectorAll('input[data-t]')){i.addEventListener('input',()=>queue(k,i.dataset.t,i.value));i.addEventListener('change',()=>queue(k,i.dataset.t,i.value))}
    for(const b of box.querySelectorAll('[data-now]'))b.onclick=()=>{const i=box.querySelector(`input[data-t="${b.dataset.now}"]`);i.value=hm(new Date());queue(k,i.dataset.t,i.value);const d=box.querySelector('input[data-t=C5]');if(d&&!d.value){d.value=ymd(new Date());queue(k,'C5',d.value)}};
    if(focus){const i=box.querySelector(`input[data-t="${focus}"]`);if(i)i.focus()}
  }
  const on=(id,f)=>{if($(id))$(id).onclick=f};
  on('takeBtn',()=>claim(null));on('overBtn',()=>claim('take'));on('forceBtn',async()=>{const why=await uiAsk('Why are you taking over from '+r.unit+'?',true);if(why)claim('force',why)});
  on('handBtn',async()=>{const why=await uiAsk('Reason for handing off (the other unit sees this):',true);if(why)setStatus('handoff',why)});
  on('doneBtn',async()=>{if(await uiAsk('Mark Stage '+sel.n+' done? It becomes read-only for everyone.'))setStatus('done')});
  saveMsg();
}
/* typing in the full stage form: share this stage's cells (not Data Entry: acid inputs stay in each unit's workbook) */
if(SN)SN.onBooks=()=>{if(pad){$('stageBox').dataset.sig='';render()}};
if(SN)SN.onEdit=el=>{
  if(applying||!sel||!pad)return;
  const c=el.dataset.c||'',pre='Stage '+sel.n+'!';if(!c.startsWith(pre))return;
  const rs=runsOf(sel.w,sel.n),cur=rs[rs.length-1];if(!cur)return;const [k,r]=cur;
  if(r.status==='working'&&r.unit===unit&&r.by===user.email)queue(k,c.slice(pre.length),el.value);
};

/* ---------- lock: take, hand off, take over, done ---------- */
async function claim(how,why){
  if(!unit){uiAlert('Set your unit first (on the pad list screen).');return}
  const {w,n}=sel;
  try{await S.tx(padId,p=>{
    const rs=Object.entries(p.runs||{}).filter(([k,r])=>r.w===w&&r.n===n).sort((a,b)=>a[1].r-b[1].r),cur=rs[rs.length-1];
    const now=Date.now(),me={unit,by:user.email,at:now,status:'working'};
    if(!cur){const k=runKey(w,n,1);return {['runs.'+k]:{w,n,r:1,...me,t:{},tu:{},log:[{at:now,unit,what:'started'}]}}}
    const [k,r]=cur;
    if(r.status==='done')throw new Error('This stage is already done.');
    if(r.status==='working'&&how!=='force')throw new Error(r.unit+' took this stage first.');
    if(r.status==='handoff'&&!how)throw new Error('Handed off – use Take over.');
    return {['runs.'+k+'.unit']:unit,['runs.'+k+'.by']:user.email,['runs.'+k+'.at']:now,['runs.'+k+'.status']:'working',['runs.'+k+'.reason']:why||'',
      ['runs.'+k+'.log']:[...(r.log||[]),{at:now,unit,what:how==='force'?'took over from '+r.unit:'took over',reason:why||''}]};
  })}catch(e){uiAlert(e.message)}
}
async function setStatus(status,why){
  const rs=runsOf(sel.w,sel.n),[k,r]=rs[rs.length-1];
  await flush();
  /* Done with the workbook open: save the stage into it too */
  if(status==='done'&&SN&&SN.cur&&SN.stage===sel.n)try{await SN.save(!!SN.cur.handle)}catch(e){}
  try{await S.tx(padId,p=>{const x=p.runs[k];if(x.status!=='working'||x.unit!==unit)throw new Error('You no longer hold this stage ('+x.unit+' '+x.status+').');
    const now=Date.now(),u={['runs.'+k+'.status']:status,['runs.'+k+'.at']:now,['runs.'+k+'.reason']:why||'',['runs.'+k+'.log']:[...(x.log||[]),{at:now,unit,what:status==='done'?'done':'handed off',reason:why||''}]};
    if(status==='done')u['runs.'+k+'.doneAt']=now;return u})}catch(e){uiAlert(e.message)}
}

/* ---------- times: saved as typed, written in batches ---------- */
function queue(k,key,v){
  (pend[k]=pend[k]||{})[key]=v;
  if(!flushT){flushAt=Date.now()+S.FLUSH_MS;flushT=setTimeout(flush,S.FLUSH_MS)}
  saveMsg();
}
async function flush(){
  clearTimeout(flushT);flushT=null;
  const ks=Object.keys(pend);if(!ks.length||!padId)return;
  const upd={};
  for(const k of ks){const r=pad&&pad.runs[k];
    if(!r||r.status!=='working'||r.unit!==unit){saveErr='Not saved: you no longer hold that stage.';delete pend[k];continue}
    for(const [key,v] of Object.entries(pend[k])){upd['runs.'+k+'.t.'+key]=v;upd['runs.'+k+'.tu.'+key]=unit}
    delete pend[k];
  }
  if(!Object.keys(upd).length){saveMsg();return}
  try{await S.update(padId,upd);lastSaved=Date.now();saveErr=''}catch(e){saveErr='Not saved yet ('+e.message+') – will retry.';for(const [p,v] of Object.entries(upd)){const m=p.match(/^runs\.(\w+)\.t\.(\w+)$/);if(m)(pend[m[1]]=pend[m[1]]||{})[m[2]]=v}if(!flushT)flushT=setTimeout(flush,S.FLUSH_MS)}
  saveMsg();
}
function saveMsg(){const el=$('saveMsg');if(!el)return;
  el.innerHTML=saveErr?'<span class="warn">'+esc(saveErr)+'</span>':Object.keys(pend).length?'Saving in '+Math.max(0,Math.ceil((flushAt-Date.now())/1000))+' s… (kept in this browser till then)':lastSaved?'Saved '+ago(lastSaved)+' · the other unit sees it within a minute':'Times save as you type.'}
setInterval(saveMsg,1000);
addEventListener('pagehide',flush);document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
/* Ctrl+Shift+; = the time now, Ctrl+; = today, like Excel */
addEventListener('keydown',e=>{const el=document.activeElement;if(!e.ctrlKey||!el||!el.dataset||!el.dataset.t||el.dataset.c)return;
  if(e.key===':'||(e.key===';'&&e.shiftKey)){if(el.type==='time'||el.classList.contains('t24')){el.value=hm(new Date());el.dispatchEvent(new Event('change'));e.preventDefault()}}
  else if(e.key===';'&&el.type==='date'){el.value=ymd(new Date());el.dispatchEvent(new Event('change'));e.preventDefault()}});

function testBox(){if(S.mode!=='local'&&S.mode!=='artifact')return;
  $('localBox').hidden=false;
  const show=()=>{$('allowedTxt').value=Object.entries(S.allowed()).map(([e,r])=>e+', '+r).join('\n')};show();
  $('allowedSave').onclick=()=>{const m={};for(const l of $('allowedTxt').value.split('\n')){const [e,r]=l.split(',').map(s=>s&&s.trim());if(e)m[e.toLowerCase()]=r||'Operator'}Promise.resolve(S.setAllowed(m)).then(show);$('signMsg').textContent='Allowed list saved.'};
  $('clearAll').hidden=S.mode!=='local';$('clearAll').onclick=async()=>{if(await uiAsk('Delete every test pad, account and time in this browser?')){S.clearAll();location.reload()}};
}

if(window.PAD_TEST&&S.mode==='firebase'){$('makeBtn').hidden=true}
/* Firebase settings: pasted once per computer, kept in this browser (see firebase-config.js) */
(function fbBox(){$('fbBox').hidden=false;const connected=S.mode==='firebase';
  $('fbTxt').hidden=$('fbSave').hidden=connected;$('fbBox').querySelector('p').hidden=connected;$('fbClear').hidden=!connected;
  $('fbBox').querySelector('h3').textContent=connected?'Connected to Firebase ('+((window.FIREBASE||{}).projectId||'')+')':'Connect to Firebase (once on this computer)';
  $('fbSave').onclick=()=>{const t=$('fbTxt').value,c={};
    for(const k of ['apiKey','authDomain','projectId','storageBucket','messagingSenderId','appId','measurementId']){const m=t.match(new RegExp(k+'\\s*["\']?\\s*:\\s*["\']([^"\']+)["\']'));if(m)c[k]=m[1]}
    if(!c.apiKey||!c.projectId||!c.appId){$('signMsg').innerHTML='<span class="warn">That doesn\'t look like the Firebase config (need apiKey, projectId and appId).</span>';return}
    localStorage.setItem('bn.firebase',JSON.stringify(c));location.reload()};
  $('fbClear').onclick=async()=>{if(await uiAsk('Disconnect this computer from Firebase? (Nothing is deleted from Firebase.)')){try{await S.signOut()}catch(e){}localStorage.removeItem('bn.firebase');location.reload()}};
})();
const MODES={local:'Not connected to Firebase yet: this is a practice copy kept in this browser only. Connect below to use it for real.',
  artifact:'LIVE TEST: every computer that opens this link shares the same pads. Test data only – not the live app.',firebase:window.PAD_TEST?'FIREBASE TEST: shared by every computer using this folder. Sign in with a user made in the Firebase console. Not the live app.':'Live: shared through Firebase. Only people ticked "Boreal Notes access" in Airtable Employees can sign in.'};
$('modeTag').textContent='Connecting…';
S.init().then(()=>{$('modeTag').textContent=MODES[S.mode]||S.mode;testBox();S.onAuth(authChange)}).catch(e=>{$('signMsg').innerHTML='<span class="warn">'+esc(e.message)+'</span>'});
})();
