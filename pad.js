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

/* The run times, in the stage sheet's order. cell = the Stage sheet cell (7.9.6; perfs/POOH move down by
   the extra perf rows in 7.8.2) for when each unit writes them into its own workbook. */
const TIMES=[['ready','E-line ready for next run','B8'],['lub','Pick up lubricator, install onto wellhead','B9'],
  ['ptest','Pressure test lubricator','B10'],['rih','Open master, RIH','B11'],['sw100','Switch test @ 100 m','B12'],
  ['swkop','Switch test @ KOP','B13'],['pumpin','Kick in fluid pump','B14'],['pumpout','Kicked out pumps','B17'],
  ['plug','Set bridge plug','B18']];
const TAIL=[['pooh','Start POOH','B33'],['surf','Close master, bleed off (WL at surface)','B34'],['lay','Lay down lubricator / prepare next run','B35']];
function timeRows(st){
  const r=TIMES.filter(t=>t[0]!=='plug'||st.plug);
  (st.perfs||[]).forEach((d,i)=>r.push(['p'+(i+1),'Perf '+(i+1)+' fired','B'+(21+i),d]));
  return r.concat(TAIL);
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
  if(!u.role){showScreen('scrSign');$('signMsg').innerHTML='<span class="warn">'+esc(u.email)+' is not on the allowed list'+(u.error?' ('+esc(u.error)+')':'')+'.</span> Ask the office to add you in Airtable Employees; the list is copied every hour.';return}
  const want=new URLSearchParams(location.hash.slice(1)).get('pad');
  if(want)openPad(want);else showPads();
}
async function doSign(create){
  $('signMsg').textContent='';
  try{await S.signIn($('email').value,$('pw').value,create);if(create&&S.mode==='firebase')$('signMsg').textContent='Account made. Check your email for the confirmation link.'}
  catch(e){$('signMsg').innerHTML='<span class="warn">'+esc(e.message.replace(/^Firebase: /,''))+'</span>'}
}
$('signBtn').onclick=()=>doSign(false);$('makeBtn').onclick=()=>doSign(true);
$('pw').onkeydown=e=>{if(e.key==='Enter')doSign(false)};
$('forgotBtn').onclick=async()=>{try{await S.resetPw($('email').value);$('signMsg').textContent='Password reset email sent.'}catch(e){$('signMsg').innerHTML='<span class="warn">'+esc(e.message)+'</span>'}};
if(S.mode==='local'){
  $('localBox').hidden=false;
  const show=()=>{$('allowedTxt').value=Object.entries(S.allowed()).map(([e,r])=>e+', '+r).join('\n')};show();
  $('allowedSave').onclick=()=>{const m={};for(const l of $('allowedTxt').value.split('\n')){const [e,r]=l.split(',').map(s=>s&&s.trim());if(e)m[e.toLowerCase()]=r||'Operator'}S.setAllowed(m);$('signMsg').textContent='Allowed list saved (this browser only).'};
  $('clearAll').onclick=()=>{if(confirm('Delete every test pad, account and time in this browser?')){S.clearAll();location.reload()}};
}

/* ---------- pad list ---------- */
async function showPads(){
  closePad();showScreen('scrPads');history.replaceState(null,'',location.pathname+location.search);
  $('unit').value=unit;$('unitRow').hidden=viewOnly();$('newPadBox').hidden=viewOnly();
  $('padList').innerHTML='<span class="mut">Loading…</span>';
  try{const ps=await S.listPads();
    $('padList').innerHTML=ps.length?ps.map(p=>`<button class="padbtn" data-id="${esc(p.id)}"><b>${esc(p.name)}</b><small>${p.createdAt?new Date(p.createdAt).toLocaleDateString():''}</small></button>`).join(''):'<span class="mut">No pads yet.'+(viewOnly()?'':' Make one below.')+'</span>';
    for(const b of $('padList').querySelectorAll('[data-id]'))b.onclick=()=>openPad(b.dataset.id);
  }catch(e){$('padList').innerHTML='<span class="warn">'+esc(e.message)+'</span>'}
}
$('unit').oninput=()=>{unit=$('unit').value.trim();localStorage.setItem('padtest.unit',unit)};
$('testPad').onclick=async()=>{
  const wells=['A','B'].map((L,w)=>({name:'Test '+L,colour:w?'#0000FF':'#FF0000',stages:Array.from({length:12},(_,i)=>{const plug=5200-i*95-w*3;return {n:i+1,plug:i?plug:null,perfs:[plug-8,plug-26,plug-44,plug-62].map(d=>Math.round(d*10)/10)}})}));
  await newPad('Test pad '+new Date().toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}),wells);
};
$('wbBtn').onclick=()=>$('wbFile').click();
$('wbFile').onchange=async e=>{
  $('newMsg').textContent='Reading…';const wells=[];let loc='';
  for(const f of e.target.files){try{const w=await readWell(f);wells.push(w);loc=loc||w.loc}catch(x){$('newMsg').innerHTML='<span class="warn">'+esc(f.name+': '+x.message)+'</span>';return}}
  e.target.value='';if(!wells.length)return;
  const name=prompt('Pad name',loc||wells.map(w=>w.name).join(' / '));if(!name)return;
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
  for(let n=1;n<=nSt;n++){const r=6+(n-1)*(nPerf+1),plug=num(de['D'+r]),perfs=[];for(let i=1;i<=nPerf;i++){const d=num(de['D'+(r+i)]);if(d)perfs.push(d)}if(plug||perfs.length)stages.push({n,plug,perfs})}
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

/* A stage's runs: run 1, and (2) etc. once miss runs come in. */
const runsOf=(w,n)=>Object.entries(pad.runs||{}).filter(([k,r])=>r.w===w&&r.n===n).sort((a,b)=>a[1].r-b[1].r);
function stageState(w,n){const rs=runsOf(w,n);if(!rs.length)return {cls:'free',txt:''};const r=rs[rs.length-1][1];
  if(r.status==='done')return {cls:'done',txt:r.unit};if(r.status==='handoff')return {cls:'hand',txt:r.unit};return {cls:'work',txt:r.unit}}

function render(){
  $('padName').textContent=pad.name;
  $('padSub').innerHTML=viewOnly()?'View only'+(S.mode==='local'?' · refreshes every 10 s':' · refreshes every 2 min')+' · <button class="small" id="refBtn">Refresh now</button>':'You are <b>'+esc(unit||'(no unit set)')+'</b>';
  if($('refBtn'))$('refBtn').onclick=()=>pollTick&&pollTick();
  $('wellsBox').innerHTML=pad.wells.map((wl,w)=>{
    const done=wl.stages.filter(s=>stageState(w,s.n).cls==='done').length;
    return `<div class="wl"><h3><span class="sw" style="background:${esc(wl.colour)}"></span>${esc(wl.name)} <span class="mut">${done}/${wl.stages.length} done</span></h3><div class="stages">`+
    wl.stages.map(s=>{const st=stageState(w,s.n),on=sel&&sel.w===w&&sel.n===s.n;return `<button class="st ${st.cls}${on?' on':''}" data-w="${w}" data-n="${s.n}">${s.n}<small>${esc(st.txt)||(s.plug?fx1(s.plug):s.perfs.length+' perfs')}</small></button>`}).join('')+'</div></div>'}).join('');
  for(const b of $('wellsBox').querySelectorAll('.st'))b.onclick=()=>{flush();sel={w:+b.dataset.w,n:+b.dataset.n};render();$('stageBox').scrollIntoView({behavior:'smooth',block:'start'})};
  renderStage();
}

function renderStage(){
  const box=$('stageBox');if(!sel||!pad){box.hidden=true;box.dataset.sig='';return}box.hidden=false;
  const wl=pad.wells[sel.w],st=wl.stages.find(s=>s.n===sel.n);
  const rs=runsOf(sel.w,sel.n),cur=rs.length?rs[rs.length-1]:null,k=cur&&cur[0],r=cur&&cur[1];
  const mine=r&&r.status==='working'&&r.unit===unit&&r.by===user.email;
  /* while you're typing in your own stage, an update (yours coming back, or the other unit's elsewhere) doesn't redraw it */
  const sig=[sel.w,sel.n,k,r&&r.status,r&&r.unit,mine].join('|');
  if(mine&&box.dataset.sig===sig)return;box.dataset.sig=sig;
  /* keep what's being typed in this box if the update came from the other unit */
  const focus=document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.t;
  let head,btns='';
  if(!r){head='<span class="mut">Nobody has taken this stage yet.</span>';if(!viewOnly())btns='<button class="pri" id="takeBtn">Start this stage</button>'}
  else if(r.status==='working'){head=`<b class="pill work">${esc(r.unit)} working</b> <span class="mut">${esc(r.by)} · ${ago(r.at)}</span>`;
    if(mine)btns='<button id="handBtn">Hand off…</button> <button class="pri" id="doneBtn">Done</button>';
    else if(!viewOnly())btns='<button id="forceBtn">Take over…</button> <span class="mut small">only if '+esc(r.unit)+' can\'t carry on (asks for a reason)</span>';}
  else if(r.status==='handoff'){head=`<b class="pill hand">Handed off by ${esc(r.unit)}</b> <span class="mut">${ago(r.at)} · reason: ${esc(r.reason)}</span>`;if(!viewOnly())btns='<button class="pri" id="overBtn">Take over</button>'}
  else head=`<b class="pill done">Done</b> <span class="mut">${esc(r.unit)} · ${esc(r.by)} · ${r.doneAt?new Date(r.doneAt).toLocaleString():''}</span>`;
  const t=Object.assign({},r&&r.t||{},mine?pend[k]||{}:{}),tu=r&&r.tu||{};
  const rows=timeRows(st).map(([key,lab,cell,depth])=>{
    const v=t[key]||'',who=tu[key]&&tu[key]!==(r&&r.unit)?` <span class="mut small">(${esc(tu[key])})</span>`:'';
    return `<tr><td class="lbl">${esc(lab)}${depth?` <span class="mut">${fx1(depth)}</span>`:''}${key==='plug'&&st.plug?` <span class="mut">${fx1(st.plug)}</span>`:''}</td><td>${mine?`<input type="time" data-t="${key}" value="${esc(v)}"><button class="small now" data-now="${key}">Now</button>`:`<span class="tv">${esc(v)||'<span class="mut">–</span>'}</span>`}${who}</td></tr>`}).join('');
  const log=(r&&r.log||[]).map(l=>`<li>${new Date(l.at).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})} · ${esc(l.unit)} · ${esc(l.what)}${l.reason?' – '+esc(l.reason):''}</li>`).join('');
  box.innerHTML=`<h2><span class="sw" style="background:${esc(wl.colour)}"></span>${esc(wl.name)} – Stage ${sel.n}${r&&r.r>1?' ('+r.r+')':''}</h2>
    <div class="row">${head}</div><div class="row">${btns}</div>
    ${mine?'<p class="mut small" id="saveMsg"></p>':''}
    <div class="row"><label>Date ${mine?`<input type="date" data-t="date" value="${esc(t.date||'')}">`:`<b>${esc(t.date||'–')}</b>`}</label></div>
    <table class="f"><tbody>${rows}</tbody></table>
    ${log?`<h3>History</h3><ul class="log">${log}</ul>`:''}`;
  const on=(id,f)=>{if($(id))$(id).onclick=f};
  on('takeBtn',()=>claim(null));on('overBtn',()=>claim('take'));on('forceBtn',()=>{const why=prompt('Why are you taking over from '+r.unit+'?');if(why)claim('force',why)});
  on('handBtn',()=>{const why=prompt('Reason for handing off (the other unit sees this):');if(why)setStatus('handoff',why)});
  on('doneBtn',()=>{if(confirm('Mark Stage '+sel.n+' done? It becomes read-only for everyone.'))setStatus('done')});
  for(const i of box.querySelectorAll('input[data-t]')){i.addEventListener('input',()=>queue(k,i.dataset.t,i.value));i.addEventListener('change',()=>queue(k,i.dataset.t,i.value))}
  for(const b of box.querySelectorAll('[data-now]'))b.onclick=()=>{const i=box.querySelector(`input[data-t="${b.dataset.now}"]`);i.value=hm(new Date());queue(k,i.dataset.t,i.value);const d=box.querySelector('input[data-t=date]');if(d&&!d.value){d.value=ymd(new Date());queue(k,'date',d.value)}};
  if(focus){const i=box.querySelector(`input[data-t="${focus}"]`);if(i)i.focus()}
  saveMsg();
}

/* ---------- lock: take, hand off, take over, done ---------- */
async function claim(how,why){
  if(!unit){alert('Set your unit first (on the pad list screen).');return}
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
  })}catch(e){alert(e.message)}
}
async function setStatus(status,why){
  const rs=runsOf(sel.w,sel.n),[k,r]=rs[rs.length-1];
  await flush();
  try{await S.tx(padId,p=>{const x=p.runs[k];if(x.status!=='working'||x.unit!==unit)throw new Error('You no longer hold this stage ('+x.unit+' '+x.status+').');
    const now=Date.now(),u={['runs.'+k+'.status']:status,['runs.'+k+'.at']:now,['runs.'+k+'.reason']:why||'',['runs.'+k+'.log']:[...(x.log||[]),{at:now,unit,what:status==='done'?'done':'handed off',reason:why||''}]};
    if(status==='done')u['runs.'+k+'.doneAt']=now;return u})}catch(e){alert(e.message)}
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
addEventListener('keydown',e=>{const el=document.activeElement;if(!e.ctrlKey||!el||!el.dataset||!el.dataset.t)return;
  if(e.key===':'||(e.key===';'&&e.shiftKey)){if(el.type==='time'){el.value=hm(new Date());el.dispatchEvent(new Event('change'));e.preventDefault()}}
  else if(e.key===';'&&el.type==='date'){el.value=ymd(new Date());el.dispatchEvent(new Event('change'));e.preventDefault()}});

$('modeTag').textContent=S.mode==='local'?'Local stand-in: kept in this browser only. Open a second tab or window and sign in as the other unit to try two units.':'Firebase';
S.init().then(()=>S.onAuth(authChange)).catch(e=>{$('signMsg').innerHTML='<span class="warn">'+esc(e.message)+'</span>'});
})();
