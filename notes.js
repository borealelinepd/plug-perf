/* Well notes builder: loads a well's files, reads tally + survey, keeps Blaster info,
   and writes everything into the Boreal Notes template (template.xlsx) without touching its formatting. */
window.NOTES_VER='38';
{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const num=v=>{if(typeof v==='number')return isFinite(v)?v:null;const t=String(v??'').replace(/,/g,'').trim();return /^-?\d+(\.\d+)?$/.test(t)?+t:null};
const KINDS=[['perf','Plug & perf'],['tally','Casing tally'],['survey','Survey'],['none','Don’t use']];
const DEV=[30,45,60,75,90];
/* well colours: the "Well Color" list on the notes' Data Entry sheet (B2) and the fills its rules use */
const COLOURS=[['Red','#FF0000','#000'],['Green','#009900','#fff'],['Blue','#0000FF','#fff'],['Yellow','#FFFF00','#000'],['Cyan','#00FFFF','#000'],['Magenta','#FF00FF','#000'],['Orange','#FFA500','#000'],['Purple','#800080','#fff'],['Lime','#00FF00','#000'],['Pink','#FFC0CB','#000'],['Brown','#A52A2A','#fff'],['Gray','#595959','#fff'],['Gold','#FFD700','#000'],['Teal','#008080','#fff'],['Navy','#000080','#fff']];
const COL_ORDER=['Orange','Blue','Green','Magenta','Teal','Red','Purple','Gold','Navy','Cyan','Brown','Lime','Pink','Gray','Yellow'];   // defaults for well 1, 2, 3…
const colourOf=n=>{const c=COLOURS.find(x=>x[0]===n)||COLOURS[6];return {name:c[0],bg:c[1],fg:c[2]}};
let parts=[],wells=[],act=-1,pid=0,tally=null,survey=null,dirty={};
const cur=()=>wells[act]||null;
const FIELDS=['wUwi','wSurf','wName','wCo','wProv','wVer','wCol','fname','pname','cname','rxname','rcname'];
const LAY={'12':{per:12,nst:120,file:'notes-7.9.6.xlsx',label:'7.9.6 (12 guns, 120 stages)',cons:true,coll:1000,mk:15},'20':{per:20,nst:50,file:'notes-7.8.2-20-guns.xlsx',label:'7.8.2 (20 guns)',cons:true,coll:796,mk:9}};
const lay=()=>LAY[$('wVer').value]||LAY['12'];
const CL=()=>lay().coll,MK=()=>lay().mk;   // collars / markers the notes version holds
const useLay=(v,render)=>{const L=LAY[v]||LAY['12'];PP.setLayout(L.per,L.nst,render)};

/* ---------- UWI ---------- */
const RA=/\b(1\d\d) ?[\/\- ] ?(?:[A-Za-z]{1,4} +)?(\d{1,2})-(\d{1,2})-(\d{2,3})-(\d{1,2}) ?W ?([1-6])(?: ?[\/\-] ?(\d{1,2})\b)?/i;
const RB=/\b(\d{1,2})-(\d{1,2})-(\d{2,3})-(\d{1,2}) ?W ?([1-6])\b/i;
function uwiIn(t){
  t=String(t||'').replace(/_/g,' ');
  let m=t.match(RA),pre=null,ev=null,p;
  if(m){pre=m[1];p=m.slice(2,7);ev=m[7]||null}
  else{m=t.match(RB);if(!m)return null;p=m.slice(1,6)}
  const [l,s,tw,r,mer]=p,L=l.padStart(2,'0'),S=s.padStart(2,'0');
  const base=`${L}-${S}-${tw.padStart(3,'0')}-${r.padStart(2,'0')}W${mer}`;
  return {pre,base,full:pre?`${pre}/${base}/${(ev||'0').padStart(2,'0')}`:base,short:(pre?pre+'/':'')+`${L}-${S}`,mer:+mer};
}
/* Surface location of the pad: the LSD the wells are drilled from, the same for every well on it.
   Only taken from a labelled field: "DLS Surface Hole Location" (AER survey), "Surf Loc:" (WellView),
   "Surface Legal Location" (WellView export, value in the cell below), "SITE :" / "Padsite:" (survey
   header), "Surface:" (drilling tally), "PAD 16-17-062-24W5" (datapack). Never a UWI. */
const RS=/^\s*[:,]?\s*(?:pad\s*site\s*:?\s*)?(\d{1,2}(?:\s*(?:&|and)\s*\d{1,2})?)-(\d{1,2})-(\d{2,3})-(\d{1,2}) ?W ?([1-6])(?:M\b|\b)(?!\s*\/)/i;
const SLAB=/surface\s*(?:hole\s*)?(?:legal\s*)?loc(?:ation)?|surf\.?\s*loc|pad\s*site|^\W*(?:h\s+)?site\b|\bsurface(?=\s*:)|^\W*pad\b/i;
function surfFmt(m){return m[1].split(/\s*(?:&|and)\s*/i).map(x=>x.padStart(2,'0')).join(' & ')+`-${m[2].padStart(2,'0')}-${m[3].padStart(3,'0')}-${m[4].padStart(2,'0')}W${m[5]}`}
function surfIn(g){
  const out=[];
  for(let i=0;i<Math.min(g.length,60);i++){const r=g[i].map(c=>String(c??''));
    for(let k=0;k<r.length;k++){const L=r[k].match(SLAB);if(!L)continue;
      const after=r[k].slice(L.index+L[0].length)+' '+r.slice(k+1,k+3).filter(c=>c.trim()).join(' ');
      let m=after.match(RS);
      if(!m&&!r[k].slice(L.index+L[0].length).trim()&&g[i+1])m=String(g[i+1][k]??'').match(RS);   // heading with the value below it
      if(m)out.push(surfFmt(m))}}
  return out;
}
function majority(v){const e=Object.entries(v).sort((a,b)=>b[1]-a[1]);return e.length&&(e.length===1||e[0][1]>e[1][1])?e[0][0]:''}
function surfOfWell(w,padLocOf){
  const ps=[...w.parts].sort((a,b)=>(a.kind==='survey'?0:1)-(b.kind==='survey'?0:1));
  const votes={};
  for(const p of ps){if(p.surf===undefined)p.surf=[...new Set(p.sheets.flatMap(x=>surfIn(x.grid)))];p.surf.forEach(v=>votes[v]=(votes[v]||0)+1)}
  if(Object.keys(votes).length)return majority(votes);   // one vote per file; a tie leaves it blank
  const pl=w.parts.map(p=>p.uwi).find(padLocOf);   // a bare location every well on the pad shares
  return pl?pl.base:null;
}
function uwiNearLabel(g){
  for(let i=0;i<Math.min(g.length,80);i++){if(g[i].some(c=>/\buwi\b/i.test(String(c)))){const u=uwiIn(g[i].join(' '))||(g[i+1]&&uwiIn(g[i+1].join(' ')));if(u)return u}}
  return null;
}
function uwiOfFile(name,grids){
  for(const g of grids){const u=uwiNearLabel(g);if(u)return u}
  return uwiIn(name)||grids.map(g=>g.slice(0,60).map(r=>r.join(' ')).join(' ')).map(uwiIn).find(Boolean)||null;
}

function uwiOfSheet(s){
  {const u=uwiNearLabel(s.grid);if(u)return u}
  return uwiIn(s.name)||uwiIn(s.grid.slice(0,60).map(r=>r.join(' ')).join(' '));
}
/* one sheet holding several wells: side by side (repeated "Stage" headings on one row)
   or stacked (repeated heading rows with a different UWI above each) */
function splitBlocks(x){
  const g=x.grid,W=Math.max(0,...g.map(r=>r.length)),txt=rows=>rows.map(r=>r.join(' ')).join(' ');
  for(let i=0;i<Math.min(g.length,80);i++){
    const cols=g[i].map((c,j)=>/^stage\b/i.test(String(c).trim())?j:-1).filter(j=>j>=0);
    if(cols.length<2)continue;
    const bl=cols.map((c0,k)=>{const c1=k+1<cols.length?cols[k+1]:W,sub=g.map(r=>rsl(r,c0,c1));return {name:`${x.name} · well ${k+1}`,grid:sub,uwi:uwiIn(txt(sub.slice(0,i)))}});
    if(new Set(bl.map(b=>b.uwi&&b.uwi.base)).size>1)return bl;
    // same headings repeated across the sheet with no UWIs = one well's table wrapped into columns: stack the blocks
    const h0=bl[0].grid[i].map(c=>String(c).trim().toLowerCase()).filter(Boolean).join('|');
    if(bl.every(b=>b.grid[i].map(c=>String(c).trim().toLowerCase()).filter(Boolean).join('|').startsWith(h0.split('|').slice(0,3).join('|')))){
      const w=Math.max(...bl.map(b=>b.grid[i].length)),pad=r=>rpad(r,w);
      return [{name:x.name,grid:[...g.slice(0,i).map(r=>pad(rsl(r,cols[0],cols[0]+w))),pad(bl[0].grid[i]),...bl.flatMap(b=>b.grid.slice(i+1).map(pad))],uwi:uwiIn(txt(g.slice(0,i)))}];
    }
  }
  const heads=[];
  g.forEach((r,i)=>{const t=r.map(c=>String(c).trim().toLowerCase());if(t.some(c=>/^stage\b/.test(c))&&t.filter(c=>KW.test(c)).length>=2&&!t.some(c=>/\d{3}/.test(c)))heads.push(i)});   // heading rows hold no depths
  if(heads.length>=2){
    const starts=heads.map((h,k)=>{let s=h;while(s>(k?heads[k-1]+1:0)&&s>h-6&&!uwiIn(txt([g[s]])))s--;return uwiIn(txt([g[s]]))?s:h});
    const bl=starts.map((s,k)=>{const sub=g.slice(s,k+1<starts.length?starts[k+1]:g.length);return {name:`${x.name} · well ${k+1}`,grid:sub,uwi:uwiIn(txt(sub.slice(0,heads[k]-s+1)))}});
    if(new Set(bl.map(b=>b.uwi&&b.uwi.base).filter(Boolean)).size>1)return bl;
  }
  return null;
}
// row slices that keep the displayed text (row.w) with them
const rsl=(r,a,b)=>{const x=r.slice(a,b);if(r.w)x.w=r.w.slice(a,b);return x};
const rpad=(r,w)=>{const a=[...r];if(r.w)a.w=[...r.w];while(a.length<w){a.push('');if(a.w)a.w.push('')}return a};
const KW=/stage|stg|plug|perf|cluster|top|bottom|btm|depth|\bmd\b|mkb|interval/i;
/* ---------- reading ---------- */
const low=r=>r.map(c=>String(c??'').trim().toLowerCase());
function headerAt(g,tests){
  for(let i=0;i<Math.min(g.length,80);i++){const r=low(g[i]);const idx=tests.map(t=>r.findIndex(c=>t.test(c)));if(idx.every(x=>x>=0))return {row:i,idx,r}}
  return null;
}
const SURV=[/^(md|measured\s*depth)\b(?!.*tie)/,/^incl?(ination)?\b(?!.*tie)/],TALLY=[/^top\b(?!\s*(thread|incl|\(tvd))|^depth\s*top\b|^md\b(?!.*tie)/,/^length\b|^len\b/];   /* the depth down a tally is headed Top, "Depth Top" or MD (Interra's placement sheets). Surveys are tested before tallies, so an MD + Length pair here is a tally */
function kindOf(g){
  if(headerAt(g,SURV))return 'survey';
  if(headerAt(g,TALLY))return 'tally';
  if(!headerAt(g,[/^stage\b|^interval$/])&&/directional\s+survey|survey\s+report|definitive\s+survey/i.test(g.slice(0,40).flat().join(' ')))return 'survey';   // survey printouts (plots + text tables)
  const d=g.flat().filter(c=>{const n=num(c);return n!=null&&n>=200&&n<=9999}).length;
  return d>=3?'perf':'none';
}
/* Some client workbooks are saved without their formula results (re-saved by a mail or web viewer, say), so every
   depth worked out from the cell above reads blank. Work out plain arithmetic formulas from the sheet itself:
   numbers, cell refs, + - * / ^, brackets and SUM/ROUND/ROUNDUP/ROUNDDOWN/MROUND/ABS/MIN/MAX. Anything else
   (text, other sheets, IF ...) stays blank, so nothing is guessed. Shown text uses the cell's own number format. */
function fillFormulas(ws){
  const need=[];
  for(const k in ws){if(k[0]==='!')continue;const c=ws[k];if(c.t==='z'){if(c.f)need.push(k);else delete ws[k]}}
  if(!need.length)return 0;
  const memo={},busy={},FAIL={};
  const cell=a=>{a=a.replace(/\$/g,'');if(a in memo)return memo[a];const c=ws[a];
    if(!c)return 0;
    if(c.t==='z'){if(!c.f||busy[a])throw FAIL;busy[a]=1;const v=expr(c.f);busy[a]=0;return memo[a]=v}
    if(c.t==='n')return c.v;if(c.t==='b')return c.v?1:0;
    if(c.t==='s'&&c.v==='')return 0;throw FAIL};
  const range=(a,b)=>{const r=XLSX.utils.decode_range(a.replace(/\$/g,'')+':'+b.replace(/\$/g,''));const out=[];
    if((r.e.r-r.s.r+1)*(r.e.c-r.s.c+1)>5000)throw FAIL;
    for(let R=r.s.r;R<=r.e.r;R++)for(let C=r.s.c;C<=r.e.c;C++){const k=XLSX.utils.encode_cell({r:R,c:C}),c=ws[k];if(c&&(c.t==='n'||c.t==='z'))out.push(cell(k))}
    return out};
  const rnd=(x,d,m)=>{const p=Math.pow(10,d),y=+(Math.abs(x)*p).toPrecision(15);return Math.sign(x)*(m==='u'?Math.ceil(y):m==='d'?Math.floor(y):Math.round(y))/p};
  const FN={SUM:a=>a.reduce((s,x)=>s+x,0),MIN:a=>a.length?Math.min(...a):0,MAX:a=>a.length?Math.max(...a):0,ABS:a=>Math.abs(a[0]),
    ROUND:a=>rnd(a[0],a[1]||0),ROUNDUP:a=>rnd(a[0],a[1]||0,'u'),ROUNDDOWN:a=>rnd(a[0],a[1]||0,'d'),
    MROUND:a=>{if(!a[1])return 0;if(a[0]*a[1]<0)throw FAIL;return rnd(a[0]/a[1],0)*a[1]}};
  function expr(f){
    const T=f.replace(/\s+/g,'').toUpperCase().match(/\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?|\d+\.?\d*(?:E[+-]?\d+)?|\.\d+|[A-Z]+\(|[-+*\/^(),%]|./g)||[];
    let i=0;const peek=()=>T[i],next=()=>T[i++];
    const add=()=>{let v=mul();while(peek()==='+'||peek()==='-'){const o=next(),w=mul();v=o==='+'?v+w:v-w}return v};
    const mul=()=>{let v=pow();while(peek()==='*'||peek()==='/'){const o=next(),w=pow();if(o==='/'&&!w)throw FAIL;v=o==='*'?v*w:v/w}return v};
    const pow=()=>{let v=una();while(peek()==='^'){next();v=Math.pow(v,una())}return v};
    const una=()=>{if(peek()==='-'){next();return -una()}if(peek()==='+'){next();return una()}let v=atom();while(peek()==='%'){next();v/=100}return v};
    const args=()=>{const a=[];if(peek()===')'){next();return a}
      for(;;){const t=peek();if(t&&/^\$?[A-Z]{1,3}\$?\d+:/.test(t)){next();const [p,q]=t.split(':');a.push(...range(p,q))}else a.push(add());
        const s=next();if(s===')')return a;if(s!==',')throw FAIL}};
    const atom=()=>{const t=next();if(t==null)throw FAIL;
      if(t==='('){const v=add();if(next()!==')')throw FAIL;return v}
      if(/^[A-Z]+\($/.test(t)){const g=FN[t.slice(0,-1)];if(!g)throw FAIL;return g(args())}
      if(/^\$?[A-Z]{1,3}\$?\d+$/.test(t))return cell(t);
      if(/^[\d.]/.test(t))return parseFloat(t);
      throw FAIL};
    const v=add();if(i!==T.length||!isFinite(v))throw FAIL;return v}
  const got={},bad=[];
  for(const k of need){try{got[k]=cell(k)}catch(e){if(e!==FAIL)throw e;bad.push(k)}}
  bad.forEach(k=>delete ws[k]);   /* only after every cell is tried, so a cell that leans on a failed one fails too */
  let n=0;
  for(const k in got){const c=ws[k],v=+got[k].toPrecision(15);c.t='n';c.v=v;
    /* Excel rounds the shown decimal half away from zero (8185.95 as 0.0 shows 8186.0); SSF alone would show 8185.9 */
    const z=c.z||'General',dp=/\.([0#?]+)/.exec(String(z).split(';')[0].replace(/"[^"]*"|\\./g,'')),sv=dp&&!/%|E\+/i.test(z)?rnd(v,dp[1].length):v;
    try{c.w=XLSX.SSF.format(z,sv)}catch(e){c.w=String(v)}n++}
  return n;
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
    const wb=ext==='csv'||ext==='txt'?XLSX.read(await f.text(),{type:'string'}):XLSX.read(await f.arrayBuffer(),{type:'array',cellFormula:true,cellNF:true,sheetStubs:true});
    return wb.SheetNames.map(n=>{
      const ws=wb.Sheets[n],calc=fillFormulas(ws),grid=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true,blankrows:true}).map(r=>r.map(c=>c==null?'':String(c)));
      const shown=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:false,blankrows:true});   // text as Excel shows it (number formats applied)
      grid.forEach((r,i)=>{const w=shown[i];if(w)r.w=w.map(c=>c==null?'':String(c))});
      // Excel shows only the top-left value of a merged block; old values hidden inside it must not be read
      const o=ws['!ref']&&XLSX.utils.decode_range?XLSX.utils.decode_range(ws['!ref']).s:{r:0,c:0};
      for(const m of ws['!merges']||[])for(let r=m.s.r;r<=m.e.r;r++)for(let c=m.s.c;c<=m.e.c;c++){if(r===m.s.r&&c===m.s.c)continue;const row=grid[r-o.r];if(row&&c-o.c<row.length){row[c-o.c]='';if(row.w)row.w[c-o.c]=''}}
      return {name:n,grid,note:calc?` — ${calc} formulas worked out (file was saved without their results)`:''};
    });
  }
  if(ext==='csv'||ext==='txt')return [{name:'Text',grid:PP.textToGrid(await f.text())}];
  throw new Error('Excel reader did not load — open the app once with signal.');
}
const tagOf=n=>{const ws=n.replace(/\.[a-z0-9]+$/i,'').split(/[\s_]+/),t=ws.find(w=>/^[0-9A-Z]$/.test(w));if(t)return t;const m=ws.map(w=>w.match(/^([A-Z])\d{1,2}-\d{1,2}$/)).find(Boolean);return m?m[1]:null};   // "A …", or pad-style names "L04-09", "L4-09"
const tagNameOf=n=>{const w=n.split(/[\s_]+/).find(w=>/^[A-Z]\d{2}-\d{2}$/.test(w));return w||null};
/* a well's name sitting in a sheet or file name ("J-Well 104_13-13…", sheet "J 104-13-13 Perfs"):
   used to name the well instead of its UWI, never to group files. Letters only, so the
   "… · well 1" blocks of a multi-well sheet keep their UWIs as names. */
const wellNameOf=n=>{const s=String(n||'').replace(/\.[a-z0-9]+$/i,'').trim();
  const m=s.match(/^([A-Z])\s*-?\s*well\b/i);if(m)return m[1].toUpperCase();
  return s.split(/[\s_]+/).find(w=>/^[A-Z]$/.test(w))||null};
/* one tally sheet listing every well on the pad (a "Pad Code" / "Well" column): one part per well */
function splitByWell(x){
  const h=headerAt(x.grid,TALLY);if(!h)return null;
  const wi=h.r.findIndex(c=>/^pad\s*code$|^well(\s*(name|id|code))?$|^uwi$/.test(c));if(wi<0)return null;
  const rows=x.grid.slice(h.row+1),vals=[...new Set(rows.map(r=>String(r[wi]??'').trim()).filter(Boolean))];
  if(vals.length<2)return null;
  return vals.map(v=>({name:v,grid:[...x.grid.slice(0,h.row+1),...rows.filter(r=>String(r[wi]??'').trim()===v)],well:v}));
}
const labelOf=n=>{const m=n.replace(/_/g,' ').match(/^\s*([A-Za-z][A-Za-z ]{0,24}?)\s+-\s+/);return m?m[1].trim():null};
async function addFiles(list){
  let bad='';
  // a job file dropped in opens that job
  const jf=list.find(f=>/\.json$/i.test(f.name));
  if(jf){try{await openJob(await readJobFile(jf),'from '+jf.name)}catch(e){$('fileMsg').innerHTML=`<span class="warn">Could not open ${esc(jf.name)}: ${esc(e.message)}</span>`}list=list.filter(f=>f!==jf&&!/\.json$/i.test(f.name));if(!list.length)return}
  for(const f of list){
    $('fileMsg').textContent='Reading '+f.name+'…';
    try{
      const sheets=(await readAny(f)).flatMap(x=>splitBlocks(x)||[x]).flatMap(x=>splitByWell(x)||[x]);
      sheets.forEach(x=>{x.kind=kindOf(x.grid);if(!x.uwi)x.uwi=uwiOfSheet(x)});
      const fu=uwiOfFile(f.name,sheets.map(x=>x.grid)),useful=sheets.filter(x=>x.kind!=='none');
      const bases=new Set(useful.map(x=>x.uwi&&x.uwi.base).filter(Boolean));
      const perfSheets=useful.filter(x=>x.kind==='perf'&&headerAt(x.grid,[/^stage\b|^interval$/]));
      if(useful.some(x=>x.well))useful.forEach(x=>parts.push({id:++pid,split:1,file:`${f.name} · ${x.name}`,sheets:[x],kind:x.kind,uwi:x.uwi||fu,tag:x.well?tagOf(x.well):null,tagName:x.well&&tagNameOf(x.well)}));
      else if(bases.size>1)useful.forEach(x=>parts.push({id:++pid,file:`${f.name} · ${x.name}`,sheets:[x],kind:x.kind,uwi:x.uwi||fu,wname:wellNameOf(x.name)}));
      else if(perfSheets.length>1&&perfSheets.length===useful.length)   // one sheet per well (e.g. sheets "0", "A", "B"…)
        perfSheets.forEach(x=>parts.push({id:++pid,split:1,file:`${f.name} · ${x.name}`,sheets:[x],kind:'perf',uwi:x.uwi,tag:/^[0-9A-Z]{1,2}$/.test(x.name.trim())?x.name.trim():null,label:/^[A-Za-z][A-Za-z ]{1,24}$/.test(x.name.trim())&&x.name.trim().length>2?x.name.trim():null}));
      else parts.push({id:++pid,label:labelOf(f.name),tag:tagOf(f.name),wname:wellNameOf(f.name),inner:useful.map(uwiOfSheet).find(Boolean)||null,file:f.name,sheets,kind:['survey','tally','perf'].find(k=>sheets.some(x=>x.kind===k))||'none',uwi:fu});
    }catch(e){bad+=`<span class="warn">Could not read ${esc(f.name)}: ${esc(e.message)}</span><br>`}
  }
  $('fileMsg').innerHTML=bad;
  regroup();
  jobChanged();
}
/* ---------- tally & survey ---------- */
function parseTally(g){
  const h=headerAt(g,TALLY);if(!h)return null;
  let [ti,li]=h.idx;
  /* A printed tally centres its headings but right-aligns its figures, so "TOP" can sit one or two
     columns left of the depths under it. If nothing in the heading's own column reads as a depth,
     take the nearest column to its right that does. */
  {const body=g.slice(h.row+1),score=c=>c<0?-1:body.reduce((a,r)=>{const v=num(r[c]);return a+(v!=null&&v>-30&&v<12000?1:0)},0);
   if(score(ti)===0)for(const c of [ti+1,ti+2])if(score(c)>0){ti=c;break}}
  const di=(i=>i>=0?i:h.r.findIndex(c=>/desc|type|item|component|equipment/.test(c)&&!/code/.test(c)))(h.r.findIndex(c=>/^item/.test(c))),ii=h.r.findIndex(c=>/^in$|^in hole$|^run\??$/.test(c));
  const ji=h.r.findIndex(c=>/^jts\b|^joints?$|^#\s*jts/.test(c)),xi=h.r.findIndex(c=>/^exclude/.test(c)),ci=h.r.findIndex(c=>/^letter\s*code|^code$/.test(c));
  /* casing size: used for the acid capacity coefficient and the reference sheet */
  const oi=h.r.findIndex(c=>/^(in\s*|body\s*)?o\.?\s*d\.?(?![a-z])/.test(c)&&!/tool|hole|drift/.test(c)),
        wi=h.r.findIndex(c=>/^(wt|weight|mass)\b/.test(c));
  const items=[];let out=0,summary=false;
  let ii2=ii;if(ii2>=0&&!g.slice(h.row+1).some(r=>String(r[ii2]??'').trim()))ii2=-1;   // an empty "In" column means nothing
  for(const r of g.slice(h.row+1)){
    const len=num(r[li]);let top=num(r[ti]);
    if(top==null&&len!=null)for(const c of [r[ti],r[ti+1]]){const m=String(c??'').trim().match(/^(\d[\d,]*\.\d+)\s+\d[\d,]*\.?\d*$/);if(m){top=num(m[1]);break}}   // PDF tallies: Top and Cum. read as one cell
    if(ii2>=0&&len!=null&&!/^(1|y|yes|x|true|✓)$/i.test(String(r[ii2]).trim())){out++;continue}
    if(xi>=0&&len!=null&&/^(y|yes|x|out)$/i.test(String(r[xi]).trim())){out++;continue}
    if(top==null||top<-30||top>12000)continue;
    if(ji>=0&&num(r[ji])>1)summary=true;   // grouped joints ("244 Casing Joints") = casing summary, not a tally
    const code=ci>=0?String(r[ci]??'').trim():'',desc=di>=0?String(r[di]??'').trim():'';
    items.push({top:+top.toFixed(2),len:len||0,code,raw:desc,desc:desc+(/^(FJ|PUP|MJ)$/i.test(code)?' marker':''),
      od:oi>=0?num(r[oi]):null,wt:wi>=0?num(r[wi]):null});
  }
  if(!items.length)return null;
  if(items.length>=60)summary=false;   // a real tally has many rows; "Joint" here is the joint number
  const collars=summary?[]:[...new Set(items.map(i=>i.top))].sort((a,b)=>a-b);
  items.forEach(i=>{i.kind=toolKind(i)});
  const bot=i=>+(i.top+i.len).toFixed(2);
  const tools=items.filter(i=>i.kind&&i.kind!=='xo').map(i=>({top:i.top,bot:bot(i),kind:i.kind,label:TOOLS[i.kind],desc:i.raw}));
  const xos=items.filter(i=>i.kind==='xo').map(i=>({top:i.top,bot:bot(i),desc:i.raw||'Crossover',src:'tally'}));
  const named=items.filter(i=>/marker|flag\s*joint/i.test(i.desc)&&!i.kind);
  // no flag joints: pup joints = casing pieces under 8 m that were run, not tools/crossovers,
  // not shallower than 200 m (hanger pups) and not below the top toe port / shoe track
  const stops=tools.filter(t=>/toe|fc|shoe|land/.test(t.kind)).map(t=>t.top);
  const floor=stops.length?Math.min(...stops):Infinity;
  let pups=[],pupNote='';
  if(!named.length&&!summary){
    pups=items.filter(i=>i.len>0&&i.len<8&&!i.kind&&i.top>=200&&i.top<floor);
    if(pups.length)pupNote=`No flag joints in the tally, so the ${pups.length} pup joint${pups.length===1?'':'s'} under 8 m (deeper than 200 m, above the ${floor<Infinity?'top toe port / shoe track':'shoe'}) ${pups.length===1?'is':'are'} used as markers.`;
  }
  /* A crossover away from the surface and away from the toe — usually in or near the heel — is a
     depth the crew slows down and drops the rate at, so it takes a marker slot of its own. */
  const xoMarks=[];
  for(const x of xos.filter(x=>x.top>=200&&x.top<floor).sort((a,b)=>a.top-b.top)){
    const last=xoMarks[xoMarks.length-1];
    if(last&&x.top-last.top<=5)last.bot=Math.max(last.bot,x.bot);   // two pieces of the one crossover
    else xoMarks.push({top:x.top,bot:x.bot,xo:1});
  }
  const markers=[...(named.length?named:pups).map(i=>({top:i.top,bot:bot(i)})),...xoMarks].sort((a,b)=>a.top-b.top);
  /* The casing strings run, shallowest first: one entry per size, with the depths it covers.
     A size needs both an OD and a weight to be any use for the capacity coefficient. */
  const casing=[];
  for(const i of items.filter(i=>!i.kind&&i.od>20&&i.wt>0).sort((a,b)=>a.top-b.top)){
    const od=+i.od.toFixed(1),wt=+i.wt.toFixed(2),last=casing[casing.length-1];
    if(last&&last.od===od&&last.wt===wt){last.bot=Math.max(last.bot,bot(i));last.n++}
    else casing.push({od,wt,top:i.top,bot:bot(i),n:1});
  }
  return {collars,markers,out,summary,tools,xos,casing,pupNote,td:Math.max(...items.map(bot))};
}
/* "4.5'' X/O MD 2487.6" style notes in a perf program */
function progXOs(sheets){
  const out=[];
  for(const x of sheets||[])for(const r of x.grid){
    const i=r.findIndex(c=>/\bx\s*\/\s*o\b|cross\s*-?\s*over/i.test(String(c)));if(i<0)continue;
    const ns=[String(r[i]),...r.slice(i+1,i+4).map(String)].flatMap(c=>(c.replace(/,/g,'').match(/\d{3,4}(\.\d+)?/g)||[]).map(Number)).filter(v=>v>=200&&v<=9999);
    if(ns.length&&!out.some(o=>Math.abs(o.top-ns[0])<0.5))out.push({top:ns[0],bot:ns[0],desc:String(r[i]).replace(/\s+/g,' ').trim().slice(0,60),src:'program'});
  }
  return out;
}
/* tools and crossovers in a tally (left out of pup markers; drawn on the reference sheet) */
const TOOLS={toe:'Toe port',fc:'Float collar',land:'Landing collar',shoe:'Shoe',sub:'Sub',hanger:'Hanger',pkr:'Packer',xo:'X/O'};
function toolKind(i){
  const d=(i.raw||'').toLowerCase(),c=(i.code||'').toUpperCase();
  if(/^(XO|X\/O)$/.test(c)||/\bx\s*\/?\s*o\b|cross\s*-?\s*over/.test(d))return 'xo';
  if(/^(TP|TS|TOE)$/.test(c)||/toe\s*(port|sleeve|init)|initiator|\btip\b/.test(d))return 'toe';
  if(/^FC$/.test(c)||/float\s*collar/.test(d))return 'fc';
  if(/^LC$/.test(c)||/landing\s*collar/.test(d))return 'land';
  if(/^(FS|GS|SH)$/.test(c)||/\bshoe\b/.test(d))return 'shoe';
  if(/hanger|liner\s*top/.test(d))return 'hanger';
  if(/packer/.test(d))return 'pkr';
  if(/\bsub\b|burst\s*dis[ck]|air\s*lock|buoyan|rupture\s*dis[ck]|wet\s*shoe|centrali[sz]er\s*sub/.test(d))return 'sub';
  return null;
}
function parseSurvey(g){
  const h=headerAt(g,SURV);if(!h)return null;
  const [mi,ii]=h.idx,st=[];
  const ai=h.r.findIndex((c,k)=>k!==mi&&k!==ii&&/^(az(i|im|imuth|m)?|azimuth|direction|dir)\b(?!.*(tie|vs|vertical))/.test(c));   // azimuth (for 3D, doglegs, TVD)
  for(const r of g.slice(h.row+1)){const md=num(r[mi]),inc=num(r[ii]);if(md!=null&&inc!=null){const az=ai>=0?num(r[ai]):null;st.push({md,inc,az:az!=null&&az>=0&&az<=360?az:null})}}
  if(st.length<3)return null;
  st.sort((a,b)=>a.md-b.md);
  let company='',note='';
  for(const r of g.slice(0,h.row)){const t=r.join(' ');if(/definitive\?\s*:\s*no|use for calcs\?\s*:\s*no/i.test(t)){note='This survey is marked not definitive (“Definitive?: No” / “Use for Calcs?: No”) — check it’s the final survey.';break}}
  for(const r of g.slice(0,h.row)){const c0=String(r[0]);if(/directional|survey\s*co|service/i.test(c0))continue;
    if(/licensee|operator|^\W*(h\s+)?company\b/i.test(c0)){const inl=c0.match(/(?:licensee|operator|company)\s*:\s*(\S.*)$/i);const v=(inl?inl[1]:String(r[1]??'')).replace(/_.*$/,'').trim();/* Shell: "Shell Canada Energy_NAD83 FINAL SURVEYS" - a file-name suffix after "_" is not the company */if(v){company=v;break}}}
  const dev=DEV.map(t=>{
    // 90° = where the well is usably horizontal (the landing point / heel). A build that stalls
    // just short — L of the Cygnet pad sits at 89.3–89.6° for 130 m before it tips past 90 —
    // must not push this 130 m deeper than where the hole actually landed.
    if(t===90){const h=st.find((s,k)=>k>0&&s.inc>=89);if(h)return {t,md:Math.round(h.md),inc:h.inc,near:st.some(s=>s.inc>=t)?0:1}}
    const i=st.findIndex((s,k)=>k>0&&s.inc>=t);
    if(i>0){const a=st[i-1],b=st[i],s=Math.abs(a.inc-t)<=Math.abs(b.inc-t)?a:b;return {t,md:Math.round(s.md),inc:s.inc}}
    const mx=st.reduce((a,b)=>b.inc>a.inc?b:a);
    return t-mx.inc<=3?{t,md:Math.round(mx.md),inc:mx.inc,near:1}:{t,md:null};
  });
  // longitude (to tell BC from Alberta in W6): "121° 36' 46.472 W" or "Long, -119.889"
  let lon=null;{const t=g.slice(0,h.row+4).map(r=>r.join(' ')).join(' ');const m=t.match(/\b(1[01]\d|12\d)\D{1,3}(\d{1,2})'\s*[\d.]+\s*"?\s*W\b/)||null,d=t.match(/long[^,\d-]*,?\s*(-1[01]\d\.\d+|-12\d\.\d+)/i);lon=m?-(+m[1]+m[2]/60):d?+d[1]:null}
  return {dev,company,n:st.length,note,lon,st,hasAz:st.some(x=>x.az!=null)};
}

/* ---------- wells ---------- */
const keyOf=u=>u?(u.pre||'')+'|'+u.base:'nouwi';
function saveActive(){
  const w=cur();if(!w)return;
  w.state=PP.getState();w.vals={};FIELDS.forEach(id=>w.vals[id]=$(id).value);
}
function mkWell(key,uwi,old){
  const o=old.get(key);
  return {key,uwi,parts:[],state:o?o.state:null,perfPart:o?o.perfPart:null,pasted:o?o.pasted:false,dirty:o?o.dirty:{},vals:o?o.vals:{},confirm:o?o.confirm:false,inc:o?o.inc:true};
}
let building=false;
function regroup(){
  saveActive();
  const prevKey=cur()?.key;act=-1;building=true;
  const old=new Map(wells.map(w=>[w.key,w])),next=[];
  const match=u=>next.find(w=>w.uwi&&w.uwi.base===u.base&&(!w.uwi.pre||!u.pre||w.uwi.pre===u.pre));
  const use=parts.filter(p=>p.kind!=='none');
  // files sharing a name label ("Alpha - …") go together even if their UWIs disagree
  const labN={};use.forEach(p=>{if(p.label)labN[p.label]=(labN[p.label]||0)+1});
  const tagN={};use.forEach(p=>{if(p.tag&&!(p.label&&labN[p.label]>1))tagN[p.tag]=(tagN[p.tag]||0)+1});
  const labOf=p=>p.force?null:p.label&&labN[p.label]>1?'label:'+p.label:p.split&&(p.tag||p.label)?(p.tag?'tag:'+p.tag:'label:'+p.label):p.tag&&!p.uwi&&tagN[p.tag]>=1&&new Set(use.filter(q=>q.tag&&!q.uwi).map(q=>q.tag)).size>1?'tag:'+p.tag:p.tag&&tagN[p.tag]>1&&new Set(use.filter(q=>q.tag===p.tag).map(q=>q.kind)).size>1?'tag:'+p.tag:null;
  const order=[...use.filter(p=>p.force),...use.filter(p=>!p.force&&labOf(p)),...use.filter(p=>!p.force&&!labOf(p)&&p.uwi),...use.filter(p=>!p.force&&!labOf(p)&&!p.uwi)];
  for(const p of order){
    let w=null;p.guess=false;
    if(p.force){w=next.find(x=>x.key===p.force);if(!w){w=mkWell(p.force,p.uwi,old);next.push(w)}}
    else if(labOf(p)){const k=labOf(p);w=next.find(x=>x.key===k);if(!w){w=mkWell(k,p.uwi,old);w.label=k.startsWith('tag:')?(p.tagName||tagNameOf(p.file)||p.tag):p.label;next.push(w)}else if(p.uwi&&(!w.uwi||(!w.uwi.pre&&p.uwi.pre)))w.uwi=p.uwi}
    else if(p.uwi){w=match(p.uwi);if(!w){w=mkWell(keyOf(p.uwi),p.uwi,old);next.push(w)}else if(!w.uwi.pre&&p.uwi.pre)w.uwi=p.uwi}
    else{w=next[0];p.guess=true;if(!w){w=mkWell('nouwi',null,old);next.push(w)}}
    w.parts.push(p);p.well=w.key;
  }
  for(const w of old.values())if(w.pasted&&!next.some(x=>x.key===w.key))next.push(w);
  wells=next;
  // a bare legal location (no 100/102 prefix) found in several wells is the pad's surface location, not a UWI
  const bareN={};for(const w of wells)for(const b of new Set(w.parts.map(p=>p.uwi).filter(x=>x&&!x.pre).map(x=>x.base)))bareN[b]=(bareN[b]||0)+1;
  const padLoc=x=>x&&!x.pre&&bareN[x.base]>1;
  for(const w of wells){
    const pfs=w.parts.filter(p=>p.kind==='perf'),hasSt=p=>p.sheets.some(x=>x.kind==='perf'&&headerAt(x.grid,[/^stage\b|^interval$/]));
    const pf=pfs.find(hasSt)||pfs[0];
    if(pf&&pf.id!==w.perfPart&&!w.pasted){PP.setState(PP.blankState());PP.perfFrom(pf.sheets.filter(x=>x.kind==='perf').map((x,i)=>({...x,best:i===0})).concat(pf.sheets.filter(x=>x.kind!=='perf')),pf.file);w.state=PP.getState();w.perfPart=pf.id}
    if(!pf&&!w.pasted){w.state=PP.blankState();w.perfPart=null}
    if(!w.state)w.state=PP.blankState();
    w.tally=null;w.survey=null;
    const pref=[...w.parts].sort((a,b)=>(/\.pdf$/i.test(a.file)?1:0)-(/\.pdf$/i.test(b.file)?1:0));
    for(const p of pref){
      if(p.kind==='tally'&&!w.tally)for(const x of p.sheets){w.tally=parseTally(x.grid);if(w.tally){w.tally.file=p.file;break}}
      if(p.kind==='survey'&&!w.survey)for(const x of p.sheets){w.survey=parseSurvey(x.grid);if(w.survey){w.survey.file=p.file;break}}
    }
    w.progXO=pf?progXOs(pf.sheets):[];
    const pu=(w.parts.find(p=>p.kind==='perf'&&p.uwi)||{}).uwi;
    let u=(pu&&pu.pre?pu:null)||w.parts.map(p=>p.uwi).find(x=>x&&x.pre)||pu||w.uwi||w.parts.map(p=>p.uwi).find(Boolean);
    /* The pad's shared surface location is nobody's UWI — leave it blank rather than put the same
       location on every well. It has to be cleared from the well too, or the line above picks it
       straight back up on the next pass, which is how it was reaching the well details. */
    if(padLoc(u))u=null;
    if(u)w.uwi=u;else if(padLoc(w.uwi))w.uwi=null;
    const wn=w.label||w.parts.map(p=>p.wname).find(Boolean);   // a name from the files beats the UWI
    if(wn&&!w.dirty.wName)w.vals.wName=wn;
    if(u){if(!w.dirty.wUwi)w.vals.wUwi=u.full;if(!w.dirty.wName&&!wn)w.vals.wName=u.short;if(!w.dirty.wProv)w.vals.wProv=u.mer>=4?'Alberta':u.mer>=2?'Saskatchewan':'Manitoba'}
    else if(!w.dirty.wUwi)w.vals.wUwi='';
    if(!w.dirty.wProv&&w.survey&&w.survey.lon!=null&&w.survey.lon<-120.0)w.vals.wProv='British Columbia';   // west of 120°W
    if(w.survey&&w.survey.company&&!w.dirty.wCo)w.vals.wCo=w.survey.company;
    w.surfFound=surfOfWell(w,padLoc);
    if(!w.dirty.wVer){const mx=Math.max(0,...w.state.stages.map(x=>x.perfs.length)),hi=Math.max(0,...w.state.stages.map(x=>x.n));w.vals.wVer=mx>12&&hi<=50?'20':'12'}
  }
  /* Surface location is the pad's, the same on every well: a well whose own files give none (or tie)
     takes the one most of the other wells found. A tie between wells leaves it blank. */
  {const v={};wells.forEach(w=>{if(w.surfFound)v[w.surfFound]=(v[w.surfFound]||0)+1});const pad=majority(v);
   wells.forEach(w=>{if(!w.surfFound)w.surfFound=null});
   for(const w of wells){if(!w.dirty.wSurf)w.vals.wSurf=w.surfFound!=null?w.surfFound:pad;delete w.surfFound}}
  {const used=new Set(wells.map(w=>w.vals.wCol).filter(Boolean));for(const w of wells)if(!w.vals.wCol){const c=COL_ORDER.find(x=>!used.has(x))||'Orange';w.vals.wCol=c;used.add(c)}}
  building=false;
  const i=wells.findIndex(w=>w.key===prevKey);
  activate(i>=0?i:0,true);
  renderFiles();
}
function activate(i,fresh){
  if(!fresh)saveActive();
  act=wells.length?Math.min(i,wells.length-1):-1;
  const w=cur();
  building=true;
  if(!w){tally=survey=null;dirty={};FIELDS.forEach(id=>{if(id!=='wProv'&&id!=='wVer'&&id!=='wCol')$(id).value=''});$('wVer').value='12';$('wCol').value='Orange';useLay('12',false);PP.setState(PP.blankState())}
  else{
    tally=w.tally;survey=w.survey;dirty=w.dirty;
    FIELDS.forEach(id=>{if(w.vals[id]!=null)$(id).value=w.vals[id];else if(id!=='wProv'&&id!=='wVer'&&id!=='wCol')$(id).value=''});
    if(!w.vals.wCol)$('wCol').value='Orange';
    if(!w.vals.wVer)$('wVer').value='12';
    useLay($('wVer').value,false);PP.setState(w.state);
  }
  building=false;
  renderTally();renderDev();renderWarn();renderSum();renderBar();swatch();
}
function swatch(){const c=colourOf($('wCol').value),e=$('wColSw');if(e){e.style.background=c.bg}}
function conflict(w){
  let us=(w?w.parts:[]).filter(p=>p.uwi);
  if(us.some(p=>p.uwi.pre))us=us.filter(p=>p.uwi.pre);   // a bare legal location (no 100/102) is often the surface location, not the well's UWI
  const bases=new Set(us.map(p=>p.uwi.base)),pres=new Set(us.map(p=>p.uwi.pre).filter(Boolean));
  return {bad:bases.size>1||pres.size>1,us};
}
function sameWell(){const w=cur();return {ok:!w||!conflict(w).bad||w.confirm}}
function renderWarn(){
  const w=cur(),c=conflict(w),g=w?w.parts.filter(p=>p.guess):[];
  const inner=w?w.parts.filter(p=>p.inner&&p.uwi&&(p.inner.base!==p.uwi.base||(p.inner.pre&&p.uwi.pre&&p.inner.pre!==p.uwi.pre))):[];
  const sig=st=>st.length?JSON.stringify(st.map(x=>[x.plug,x.perfs])):'';
  const me=w?sig(PP.stages):'',twin=me?wells.filter(x=>x!==w&&sig(x.state.stages)===me).map(wLabel):[];
  $('uwiWarn').innerHTML=(c.bad?`<div class="box"><b class="warn">This well has files with different UWIs:</b><ul class="w">${c.us.map(p=>`<li>${esc(p.file)} → ${esc(p.uwi.full)}</li>`).join('')}</ul>Move the wrong file to its own well in step 1, or confirm before saving.</div>`:'')+
    (inner.length?`<div class="box"><b class="warn">File name and contents disagree:</b><ul class="w">${inner.map(p=>`<li>${esc(p.file)} — name says ${esc(p.uwi.full)}, inside says ${esc(p.inner.full)}</li>`).join('')}</ul>Check the right file was sent.</div>`:'')+
    (twin.length?`<div class="box"><b class="warn">This well’s plug &amp; perf depths are identical to ${twin.map(esc).join(', ')}.</b> One of the perf files may be a copy of the other — check with the client.</div>`:'')+
    (g.length?`<div class="box"><b class="warn">No UWI found in:</b> ${g.map(p=>esc(p.file)).join(', ')}. It was put with this well — change its Well in step 1 if that’s wrong.</div>`:'');
}
const wLabel=w=>(w.vals.wName||(w.uwi?w.uwi.short:'Well'));
function renderBar(){
  const bar=$('wellBar');bar.hidden=wells.length<2;
  bar.innerHTML=`<b>Wells:</b>`+wells.map((w,i)=>{const st=w.state.stages.length,t=w.tally,sv=w.survey;
    return `<button class="wtab${i===act?' on':''}" data-w="${i}"><span class="dot" style="background:${colourOf(w.vals.wCol).bg}"></span>${esc(wLabel(w))}<small>${st?st+' stg':'no perfs'} · ${t?'tally':'no tally'} · ${sv?'survey':'no survey'}</small></button>`}).join('');
}
$('wellBar').addEventListener('click',e=>{const b=e.target.closest('[data-w]');if(b){activate(+b.dataset.w);$('wellBar').scrollIntoView({block:'start'})}});
function renderFiles(){
  const opts=p=>wells.map(w=>`<option value="${esc(w.key)}"${w.key===p.well?' selected':''}>${esc(wLabel(w))}</option>`).join('')+'<option value="__new">New well…</option>';
  $('files').innerHTML=parts.length?`<div class="scroll" style="max-height:none;margin-top:12px"><table class="ftab"><thead><tr><th>File</th><th>Read as</th><th>Well</th><th>UWI</th><th></th></tr></thead><tbody>${parts.map(p=>`<tr><td>${esc(p.file)}</td><td><select data-k="${p.id}" aria-label="Read ${esc(p.file)} as">${KINDS.map(([v,l])=>`<option value="${v}"${v===p.kind?' selected':''}>${l}</option>`).join('')}</select></td><td>${p.kind==='none'?'<span class="small">—</span>':`<select data-wk="${p.id}" aria-label="Well for ${esc(p.file)}">${opts(p)}</select>`}</td><td>${p.uwi?esc(p.uwi.full):'<span class="small">not found</span>'}</td><td><button class="x" data-del="${p.id}" aria-label="Remove ${esc(p.file)}">×</button></td></tr>`).join('')}</tbody></table></div>`:'';
  const dup=wells.map(w=>['perf','tally','survey'].filter(k=>w.parts.filter(p=>p.kind===k).length>1).map(k=>{const used=(k==='tally'?w.tally:k==='survey'?w.survey:k==='perf'?w.parts.find(p=>p.id===w.perfPart):null);/* the file actually read, not the first listed */return `${esc(wLabel(w))}: more than one ${KINDS.find(x=>x[0]===k)[1].toLowerCase()} file — using ${esc(used?used.file:w.parts.find(p=>p.kind===k).file)}`})).flat();
  $('fileMsg').innerHTML=($('fileMsg').innerHTML.includes('Could not')?$('fileMsg').innerHTML:'')+(dup.length?`<span class="warn">${dup.join('<br>')}</span>`:'')+(wells.length>1?`<p class="okc">${wells.length} wells found — switch between them with the Wells bar below.</p>`:'');
}
const byId=id=>parts.find(p=>p.id===+id);
$('files').addEventListener('change',e=>{const t=e.target;
  if(t.dataset.k){byId(t.dataset.k).kind=t.value;regroup()}
  if(t.dataset.wk){const p=byId(t.dataset.wk);p.force=t.value==='__new'?'manual-'+(++pid):t.value;regroup()}});
$('files').addEventListener('click',e=>{const i=e.target.dataset.del;if(i!=null){parts=parts.filter(p=>p.id!==+i);regroup()}});
function renderTally(){
  if(!tally){$('tallyOut').innerHTML=`<p class="small">${(cur()?.parts||[]).some(p=>p.kind==='tally')?'<span class="warn">Couldn’t find Top and Length columns in the tally.</span>':'No casing tally loaded yet.'}</p>`;return}
  const c=tally.collars,w=[];
  if(tally.summary){$('tallyOut').innerHTML=`<div class="box"><b class="warn">${esc(tally.file)} is a casing summary, not a joint-by-joint tally.</b> It groups the joints (e.g. “71 Casing Joints”) instead of listing each one, so it has no collar depths — the Collars list stays empty. Its ${tally.markers.length} marker joint${tally.markers.length===1?'':'s'} are still used${tally.markers.length>9?` — <b>only the 9 shallowest fit</b> in the Markers table`:''}. Get the full casing tally for collars.</div>`+(tally.markers.length?`<table style="max-width:420px"><thead><tr><th>Marker</th><th style="text-align:right">Top</th><th style="text-align:right">Bottom</th></tr></thead><tbody>${tally.markers.slice(0,MK()).map((m,i)=>`<tr><td>Marker ${i+1}</td><td class="num">${m.top}</td><td class="num">${m.bot}</td></tr>`).join('')}</tbody></table>`:'');return}
  if(c.length>CL())w.push(`${c.length} collars — the Collars sheet holds ${CL()}, so the deepest ${c.length-CL()} are left out.`);
  if(tally.markers.length>MK())w.push(`${tally.markers.length} marker joints — only the ${MK()} shallowest fit in the Markers table.`);
  $('tallyOut').innerHTML=`<div class="stats"><div class="stat"><b>${c.length}</b><span>collars</span></div><div class="stat"><b>${tally.markers.length}</b><span>markers</span></div>${tally.out?`<div class="stat"><b>${tally.out}</b><span>joints not run (skipped)</span></div>`:''}</div>
<p class="small">From ${esc(tally.file)} · ${c[0]} to ${c[c.length-1]} m · every piece run counts as a collar.</p>${tally.pupNote?`<p class="small">${esc(tally.pupNote)}</p>`:''}${xoLine()}${w.length?`<ul class="w warn">${w.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}
${tally.markers.length?`<table style="max-width:420px"><thead><tr><th>Marker</th><th style="text-align:right">Top</th><th style="text-align:right">Bottom</th></tr></thead><tbody>${tally.markers.slice(0,MK()).map((m,i)=>`<tr><td>Marker ${i+1}</td><td class="num">${m.top}</td><td class="num">${m.bot}</td></tr>`).join('')}</tbody></table>`:'<p class="small">No marker joints in the tally.</p>'}`;
}
function xoLine(){
  const x=allXOs(),t=tally?tally.tools:[];
  const tl=Object.values(t.reduce((a,v)=>{(a[v.kind]=a[v.kind]||[]).push(v);return a},{})).map(v=>v.length>1?`${v.length} × ${v[0].label.toLowerCase()} (top ${v[0].top})`:`${v[0].label.toLowerCase()} ${v[0].top}`);
  return `<p class="small">Crossover${x.length===1?'':'s'}: ${x.length?x.map(v=>`<b>${v.top}</b>${v.src==='program'?' (program)':''}`).join(', '):'none found'}${tl.length?' · Tools: '+esc(tl.join(', ')):''}</p>`;
}
function allXOs(){
  const w=cur(),xs=[...(tally&&tally.xos||[])];
  for(const p of (w&&w.progXO)||[])if(!xs.some(x=>Math.abs(x.top-p.top)<5))xs.push(p);   // same crossover named in the program
  return xs.sort((a,b)=>a.top-b.top);
}
/* ---------- reference sheet ---------- */
function refData(){
  const w=cur();if(!survey||!window.WellGeo)return null;
  const geo=WellGeo.build(survey);if(!geo)return null;
  const plugs=PP.stages.map(s=>({n:s.n,md:num(s.plug)})).filter(s=>s.md!=null);
  const perfPart=w&&w.parts.find(p=>p.id===w.perfPart);
  return {geo,name:$('wName').value.trim()||'Well',uwi:$('wUwi').value.trim(),company:$('wCo').value.trim(),province:$('wProv').value,
    colour:colourOf($('wCol').value),dev:survey.dev,markers:tally?tally.markers.slice(0,15):[],pups:!!(tally&&tally.pupNote),
    xos:allXOs(),tools:tally?tally.tools:[],tally,plugs,survey:{n:survey.n},
    files:{survey:survey.file,tally:tally&&tally.file,perf:perfPart&&perfPart.file},version:window.NOTES_VER,date:new Date().toISOString().slice(0,10)};
}
function renderRef(){
  const b=$('refBtn');if(!b)return;
  b.disabled=!survey;$('v3dBtn').disabled=!survey;if(survey&&window.View3D)View3D.load().catch(()=>{});   // fetch three.js ahead of the click
$('refMsg').textContent=survey?'':'Needs a directional survey.';
}
function renderDev(){
  if(!survey){renderRef();$('devOut').innerHTML=`<p class="small">${(cur()?.parts||[]).some(p=>p.kind==='survey')?'<span class="warn">Couldn’t find MD and Inclination columns in the survey.</span>':'No directional survey loaded yet.'}</p>`;return}
  renderRef();
  $('devOut').innerHTML=`<p class="small">Closest survey station to each angle, from ${esc(survey.file)} (${survey.n} stations).</p>${survey.note?`<p class="warn small">${esc(survey.note)}</p>`:''}<table style="max-width:420px"><thead><tr><th>Incl.</th><th style="text-align:right">Depth (m)</th><th style="text-align:right">Station incl.</th></tr></thead><tbody>${survey.dev.map(d=>`<tr><td>${d.t}°</td><td class="num">${d.md??'—'}</td><td class="num">${d.md==null?'<span class="small">never reached</span>':d.inc+'°'+(d.near?' <span class="small">(max)</span>':'')}</td></tr>`).join('')}</tbody></table>`;
}

/* ---------- Blaster info (remembered on this device) ---------- */
const KEY='pp-blaster-v1';
let B={bic:[''],crew:[''],cons:[''],soft:'Hunting Titan',guns:[{shots:'',grams:''}]};
try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s)B={...B,...s}}catch(e){}
const keep=quiet=>{try{localStorage.setItem(KEY,JSON.stringify(B))}catch(e){}if(!quiet&&typeof jobChanged==='function')jobChanged()};
const gunStr=g=>+g.shots>0&&+g.grams>0?`${+g.shots}x${+g.grams}g`:'';
/* EQ is typed in, not worked out: the det cord is not counted in shots x grams, so the
   figure has to come off the TDG paperwork. */
const gunEQ=g=>{const n=parseFloat(g.eq);return isFinite(n)&&n>0?n:null};
function renderLists(){
  document.querySelectorAll('.list').forEach(el=>{
    const k=el.dataset.k,max=+el.dataset.max,arr=B[k].length?B[k]:[''];B[k]=arr;
    el.innerHTML=arr.map((v,i)=>`<div class="li"><input data-k="${k}" data-i="${i}" value="${esc(v)}" placeholder="${el.dataset.ph}" aria-label="${k} ${i+1}" autocomplete="off"><button class="x" data-k="${k}" data-rm="${i}" aria-label="Remove">×</button></div>`).join('')+(arr.length<max?`<button data-k="${k}" data-add="1">Add</button>`:'');
  });
  $('soft').value=B.soft;
  $('guns').innerHTML=B.guns.map((g,i)=>`<div class="gun"><input data-g="${i}" data-f="shots" value="${esc(g.shots)}" inputmode="numeric" placeholder="Shots" aria-label="Gun ${i+1} shots"> × <input data-g="${i}" data-f="grams" value="${esc(g.grams)}" inputmode="decimal" placeholder="Grams" aria-label="Gun ${i+1} grams"> g <b>${gunStr(g)||'—'}</b> <input data-g="${i}" data-f="eq" value="${esc(g.eq||'')}" inputmode="decimal" placeholder="EQ kg" aria-label="Gun ${i+1} EQ in kg" style="max-width:5.5em"> kg EQ<button class="x" data-grm="${i}" aria-label="Remove gun ${i+1}">×</button></div>`).join('');
  $('addGun').hidden=B.guns.length>=9;
}
document.querySelector('.lists').addEventListener('input',e=>{const t=e.target;if(t.dataset.k&&t.dataset.i!=null){B[t.dataset.k][t.dataset.i]=t.value;keep();renderSum()}});
document.querySelector('.lists').addEventListener('click',e=>{const t=e.target,k=t.dataset.k;if(!k)return;
  if(t.dataset.add){B[k].push('');renderLists();document.querySelector(`.list[data-k="${k}"] .li:last-of-type input`)?.focus()}
  else if(t.dataset.rm!=null){B[k].splice(+t.dataset.rm,1);if(!B[k].length)B[k]=[''];renderLists()}
  keep();renderSum()});
$('soft').onchange=()=>{B.soft=$('soft').value;keep()};
$('guns').addEventListener('input',e=>{const t=e.target;if(t.dataset.g!=null){B.guns[t.dataset.g][t.dataset.f]=t.value.replace(/[^\d.]/g,'');keep();const row=t.closest('.gun'),g=B.guns[t.dataset.g];row.querySelector('b').textContent=gunStr(g)||'—';renderSum()}});
$('guns').addEventListener('click',e=>{const i=e.target.dataset.grm;if(i!=null){B.guns.splice(+i,1);if(!B.guns.length)B.guns=[{shots:'',grams:''}];keep();renderLists();renderSum()}});
$('addGun').onclick=()=>{B.guns.push({shots:'',grams:''});keep();renderLists();$('guns').querySelector('.gun:last-child input').focus()};

/* ---------- shots into Data Entry column E ---------- */
function shotPlan(){
  const guns=B.guns.filter(gunStr);if(!guns.length)return {mode:'none',why:'no guns entered'};
  const per=[];
  const P=PP.PER;
  for(const s of PP.stages){if(s.n<1||s.n>PP.NST)continue;
    s.perfs.slice(0,P).forEach((d,k)=>{const n=PP.shotsBy.get(d);let g=null;
      if(n!=null){const m=guns.filter(x=>+x.shots===n);if(m.length===1)g=gunStr(m[0])}else if(guns.length===1)g=gunStr(guns[0]);
      per.push({row:6+(s.n-1)*(P+1)+1+k,g})})}
  if(!per.length)return {mode:'none',why:'no perfs'};
  const set=new Set(per.map(p=>p.g));
  if(set.size===1&&!set.has(null))return {mode:'all',gun:per[0].g,n:per.length,per};
  const filled=per.filter(p=>p.g).length;
  const have=new Set(guns.map(g=>+g.shots)),need=[...new Set(PP.shotsBy.values())].filter(n=>!have.has(n)).sort((a,b)=>a-b);
  const unlisted=per.filter(p=>!p.g).length-0;
  const why=need.length?`no gun with ${need.join(' or ')} shots — add one`:PP.shotsBy.size?`${unlisted} perf${unlisted===1?'':'s'} with no shots listed in the program`:'more than one gun and no shots in the program';
  return filled?{mode:'each',per,filled,total:per.length,why}:{mode:'none',why};
}

/* ---------- summary ---------- */
function renderSum(){
  if(building)return;
  jobChanged();
  const st=PP.stages,sp=shotPlan(),items=[];
  const perfs=st.reduce((a,s)=>a+Math.min(s.perfs.length,12),0),plugs=st.filter(s=>s.plug!=='').length;
  {const L=lay();items.push(`Notes version: <b>${L.label}</b>${!L.cons&&B.cons.some(x=>x.trim())?' <span class="small">(this version has no consultants list — names not added)</span>':''}`)}
  items.push(st.length?`Plug &amp; perf: <b>${st.length}</b> stages, <b>${plugs}</b> plugs, <b>${perfs}</b> perfs`:'Plug &amp; perf: <span class="small">none — Data Entry depths left blank</span>');
  items.push(sp.mode==='all'?`Shots: <b>${esc(sp.gun)}</b> on every perf`:sp.mode==='each'?`Shots: filled on <b>${sp.filled}</b> of ${sp.total} perfs${sp.filled<sp.total?` <span class="small">(${sp.why})</span>`:''}`:`Shots: <span class="small">left blank (${sp.why})</span>`);
  items.push(tally?(tally.summary?`Collars: <span class="warn">none — casing summary only</span>, <b>${Math.min(tally.markers.length,MK())}</b> markers`:`Collars: <b>${Math.min(tally.collars.length,CL())}</b> collars, <b>${Math.min(tally.markers.length,MK())}</b> markers`):'Collars: <span class="small">none</span>');
  items.push(survey?`Deviation: ${survey.dev.map(d=>`${d.t}° <b>${d.md??'—'}</b>`).join(' · ')}`:'Deviation: <span class="small">none</span>');
  const nm=k=>B[k].filter(x=>x.trim()).length;
  items.push(`Blaster sheet: ${nm('bic')} blaster${nm('bic')===1?'':'s'} in charge, ${nm('crew')} crew, ${nm('cons')} consultant${nm('cons')===1?'':'s'}, ${B.guns.filter(gunStr).length} gun${B.guns.filter(gunStr).length===1?'':'s'}, ${esc(B.soft)}`);
  $('saveSum').innerHTML=`<ul class="w">${items.map(x=>`<li>${x}</li>`).join('')}</ul>`;
  const base=($('wName').value||'Well').replace(/[\\/:*?"<>|]+/g,'-').trim();
  if(!dirty.fname)$('fname').value=base+' Boreal Notes.xlsx';
  if(!dirty.pname)$('pname').value=base+' perfs.txt';
  if(!dirty.cname)$('cname').value=base+' collars.txt';
  if(!dirty.rxname)$('rxname').value=PrologueExport.fileName($('wCo').value.trim(),$('wName').value.trim(),'Perfs').replace(/\.csv$/,'.xlsx');
  if(!dirty.rcname)$('rcname').value=PrologueExport.fileName($('wCo').value.trim(),$('wName').value.trim(),'Collars');
  {const w=cur();if(w)FIELDS.forEach(id=>w.vals[id]=$(id).value)}
  renderPreview();
  const w=cur(),c=conflict(w);
  $('confirmBox').innerHTML=c.bad?`<label class="box" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="confirmWell" style="min-height:24px;width:24px"${w.confirm?' checked':''}> This well’s files have different UWIs — I’ve checked and want to save anyway.</label>`:'';
  renderAll();
}
PP.onChange=renderSum;
FIELDS.forEach(id=>$(id).addEventListener('input',()=>{dirty[id]=1;const w=cur();if(w)w.vals[id]=$(id).value;if(!/name$/.test(id)||id==='wName'){renderSum();renderBar()}else renderPreview()}));
$('confirmBox').addEventListener('change',e=>{if(e.target.id==='confirmWell'&&cur())cur().confirm=e.target.checked});
$('wProv').addEventListener('change',()=>{dirty.wProv=1;if(cur())cur().vals.wProv=$('wProv').value});
$('wVer').addEventListener('change',()=>{dirty.wVer=1;if(cur())cur().vals.wVer=$('wVer').value;useLay($('wVer').value);renderSum()});

/* ---------- Notepad text files ---------- */
const f2=x=>String(Math.round(x*100)/100);
function perfLines(){
  const col=$('out').value.split('\n').map(num),out=[];
  const P=PP.PER;
  for(let n=1;n<=PP.NST;n++){
    const b=(n-1)*(P+1),plug=col[b],perfs=col.slice(b+1,b+1+P);
    const rows=[];
    if(plug!=null&&plug!==0)rows.push(['open','XHASH',f2(plug-0.5),f2(plug+0.5)]);
    perfs.forEach(d=>{if(d!=null&&d!==0)rows.push(['open','CHASH',f2(d),f2(d+0.5)])});
    if(rows.length)out.push(['Stage ',String(n),'',''],...rows);
  }
  return out;
}
function collarLines(){
  if(!tally)return [];
  return [...tally.markers.slice(0,MK()).filter(m=>m.top).map(m=>['open','BHASH',f2(m.top),f2(m.bot)]),
          ...tally.collars.slice(0,CL()).filter(c=>c!==0).map(c=>['open','FHASH',f2(c-0.1),f2(c+0.1)])];
}
function prologueFiles(){
  const col=$('out').value.split('\n').map(num),P=PP.PER,stages=[];
  for(let n=0;n<PP.NST;n++){const b=n*(P+1);stages.push({plug:col[b],perfs:col.slice(b+1,b+1+P)})}
  const lay=P===20?'guns20':'guns12',per=PrologueExport.LAYOUTS[lay].stages;
  // stages 101–200: same layout, stage numbers carried on
  return {stages:stages.slice(0,PP.NST),layout:{perfs:P,stages:PP.NST},perfs:PrologueExport.perfsCSV(stages.slice(0,PP.NST),{perfs:P,stages:PP.NST}),collars:tally&&tally.collars.length?PrologueExport.collarsCSV(tally.collars.slice(0,CL()),CL()):null};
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
  const L=lay(),res=await fetch(L.file);if(!res.ok)throw new Error('the blank notes template could not be loaded');
  const zip=await JSZip.loadAsync(await res.arrayBuffer());
  const wbDoc=parseX(await zip.file('xl/workbook.xml').async('string')),rel=parseX(await zip.file('xl/_rels/workbook.xml.rels').async('string'));
  const tgt={};for(const r of rel.documentElement.children)tgt[r.getAttribute('Id')]=r.getAttribute('Target');
  const path={};for(const s of wbDoc.getElementsByTagNameNS(NS,'sheet')){const t=tgt[s.getAttribute('r:id')||s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')];path[s.getAttribute('name')]=t.startsWith('/')?t.slice(1):'xl/'+t}
  const edits={'Data Entry':new Map(),'Collars':new Map(),'Blaster':new Map()};
  const de=edits['Data Entry'],co=edits['Collars'],bl=edits['Blaster'];
  // Data Entry: depths, well info, shots
  const blk=L.nst*(L.per+1),off=0;   // every stage the notes version holds
  $('out').value.split('\n').slice(off,off+blk).forEach((v,i)=>{const n=num(v);if(n!=null)de.set('D'+(6+i),n)});
  const txt=id=>$(id).value.trim();
  if(txt('wCo'))de.set('E1',txt('wCo'));
  if(txt('wName')){de.set('E2',txt('wName'));de.set('E3',txt('wName'))}
  if(txt('wSurf'))de.set('J1',txt('wSurf'));   /* Location = the pad's surface LSD, not the UWI */
  de.set('J2',$('wProv').value);
  de.set('B2',colourOf($('wCol').value).name);   // Well Color: the notes' rules colour every sheet from this
  const sp=shotPlan();
  /* One gun for every perf: type it where the perfs start (stage 1 often has none - toe ports only) and on any row
     whose gun the stage before didn't have (more guns than the stage before); the sheet carries it down from there.
     Rows with no perf get nothing, so the stage sheets' blaster logs only count guns that are really run. */
  if(sp.mode==='all'){const rows=new Set(sp.per.map(p=>p.row));for(const p of sp.per)if(!rows.has(p.row-(L.per+1)))de.set('E'+p.row,sp.gun)}
  else if(sp.mode==='each')sp.per.forEach(p=>{const r=p.row-off;if(r>=6&&r<6+blk)de.set('E'+r,p.g||'')});
  // Collars
  if(tally){
    tally.collars.slice(0,CL()).forEach((v,i)=>co.set('B'+(4+i),v));
    tally.markers.slice(0,MK()).forEach((m,i)=>{co.set('M'+(4+2*i),m.top);co.set('M'+(5+2*i),m.bot)});
  }
  if(survey)survey.dev.forEach((d,i)=>{if(d.md!=null)co.set('O'+(5+i),d.md)});
  /* Acid calc: the capacity coefficient for the casing run, read out of the sheet's own
     "Casing Sizes and Capacities" table so the two always agree, plus the crossover depth.
     Two sizes of casing -> the bigger one's capacity above, the smaller below. Left blank when
     the tally doesn't give a size, or the size isn't in the table. */
  if(tally&&tally.casing&&tally.casing.length&&path['Data Entry']){
    const deXml=await zip.file(path['Data Entry']).async('string');
    const cellOf=ref=>{const m=deXml.match(new RegExp(`<c r="${ref}"[^>]*>(?:<f[^>]*>[^<]*</f>)?<v>([^<]*)</v>`));return m?+m[1]:null};
    const tbl=[];for(let r=37,miss=0;r<200&&miss<8;r++){
      const inch=cellOf('L'+r),wt=cellOf('M'+r),cap=cellOf('N'+r);
      if(inch>0&&wt>0&&cap>0){tbl.push({od:+(inch*25.4).toFixed(1),wt,cap});miss=0}else miss++;
    }
    const capFor=(od,wt)=>{let best=null;
      for(const t of tbl){if(Math.abs(t.od-od)>0.6)continue;const d=Math.abs(t.wt-wt);if(d<=0.3&&(!best||d<best.d))best={d,cap:t.cap}}
      return best?best.cap:null};
    const ods=[...new Set(tally.casing.map(c=>c.od))].sort((a,b)=>b-a);
    const deepest=od=>tally.casing.filter(c=>c.od===od).sort((a,b)=>b.bot-a.bot)[0];
    const xo=(tally.markers||[]).filter(m=>m.xo).sort((a,b)=>a.top-b.top)[0];
    /* Casing below the crossover = the deepest string. Casing above = the deepest string ending at
       the crossover (a weight change counts, e.g. Shell E 4.5" 22.47 over 20.09), or with no crossover
       marker the bigger OD. K9 = above, K10 = below, K11 = crossover depth, always filled when there is a
       crossover; none when the casing is the same from surface to toe (Bob, Dec 14). */
    const below=[...tally.casing].sort((a,b)=>b.bot-a.bot)[0];
    const same=(a,b)=>a.od===b.od&&a.wt===b.wt;
    const above=(xo?tally.casing.filter(c=>c.bot<=xo.top+5&&!same(c,below)).sort((a,b)=>b.bot-a.bot)[0]
      :ods.length>1?deepest(ods[0]):null)||null;
    const low=capFor(below.od,below.wt);
    if(low!=null)de.set('K10',low);
    const up=above?capFor(above.od,above.wt):null;
    if(up!=null)de.set('K9',up);
    if(xo)de.set('K11',xo.top);else if(above)de.set('K11',above.bot);
  }
  // Blaster
  const put=(k,col,first,max)=>B[k].map(x=>x.trim()).filter(Boolean).slice(0,max).forEach((v,i)=>bl.set(col+(first+i),v));
  put('bic','A',5,10);put('crew','B',5,10);if(L.cons)put('cons','F',2,13);
  bl.set('C5',B.soft);
  B.guns.filter(gunStr).slice(0,9).forEach((g,i)=>{bl.set('A'+(29+i),gunStr(g));bl.set('B'+(29+i),gunEQ(g))});
  for(const [name,cells] of Object.entries(edits)){
    if(!cells.size)continue;const p=path[name];if(!p||!zip.file(p))throw new Error(`the template has no “${name}” sheet`);
    const d=parseX(await zip.file(p).async('string'));setCells(d,cells);zip.file(p,serX(d));
  }
  /* Turn on the "no perf" filter the stage and offset sheets already carry, so a stage's unused
     perf rows are hidden when the workbook opens instead of being filtered by hand on every sheet.
     The perf rows are found from each sheet's own column A formulas, so this follows whatever
     layout the notes version uses, and the wording ("No Perf" / "no perf") is taken from them too. */
  {
    const lines=$('out').value.split('\n'),per=L.per,step=per+1;
    const perfCount=k=>{let n=0;for(let i=1;i<=per;i++){const v=num(lines[(k-1)*step+i]);if(v!=null&&v>0)n++}return n};
    const used=Math.min(L.nst,PP.stages.length);
    /* Only the first of the perf rows carries the formula text — the rest are shared copies of it —
       so take that row as the top of the block and count off one row per perf. */
    const rowsOf=xml=>{const re=/<c r="A(\d+)"[^>]*>\s*<f[^>]*>([^<]*)<\/f>/g;let m;
      while((m=re.exec(xml))){const q=m[2].match(/"([^"]*no\s*perf[^"]*)"/i);
        if(q){const first=+m[1],rows=[];for(let i=0;i<per;i++)rows.push(first+i);return {rows,word:q[1]}}}
      return {rows:[],word:''}};
    const apply=async(name,keep)=>{
      const p=path[name];if(!p||!zip.file(p))return;
      let xml=await zip.file(p).async('string');
      const {rows,word}=rowsOf(xml);if(!rows.length||!word)return;
      const hide=rows.slice(keep);if(!hide.length)return;
      xml=xml.replace(/<autoFilter ref="([^"]+)"[^>]*?(\/>|>[\s\S]*?<\/autoFilter>)/,
        (m0,ref)=>`<autoFilter ref="${ref}"><filterColumn colId="0"><customFilters><customFilter operator="notEqual" val="${word.replace(/&/g,'&amp;').replace(/"/g,'&quot;')}"/></customFilters></filterColumn></autoFilter>`);
      for(const r of hide)xml=xml.replace(new RegExp(`<row r="${r}"(?!\\d)([^>]*?)(/?)>`),
        (m0,attrs,slash)=>/\bhidden=/.test(attrs)?m0:`<row r="${r}"${attrs} hidden="1"${slash}>`);
      zip.file(p,xml);
    };
    for(let k=1;k<=used;k++)await apply('Stage '+k,perfCount(k));
    for(let a=1;a<=used;a+=2)await apply(a+'I'+(a+1),Math.max(perfCount(a),a+1<=used?perfCount(a+1):0));
  }

  /* The crossover marker is the depth the crew changes line speed and pump rate at, so it is
     filled yellow on the Deviation sheet and the offset sheets. A rule on the value, rather than
     on one cell, because the offset sheets work out for themselves which slot each marker lands in. */
  {
    const xoD=[...new Set(((tally&&tally.markers)||[]).filter(m=>m.xo).map(m=>m.top))];
    const stf=zip.file('xl/styles.xml');
    if(xoD.length&&stf){
      let st=await stf.async('string');
      const dm=st.match(/<dxfs count="(\d+)"/);
      if(dm){
        const dxfId=+dm[1];
        st=st.replace(/<dxfs count="\d+"/,`<dxfs count="${dxfId+1}"`)
             .replace('</dxfs>','<dxf><fill><patternFill><bgColor rgb="FFFFFF00"/></patternFill></fill></dxf></dxfs>');
        zip.file('xl/styles.xml',st);
        const rules=xoD.map((v,i)=>`<cfRule type="cellIs" dxfId="${dxfId}" priority="${900+i}" operator="equal"><formula>${v}</formula></cfRule>`).join('');
        const addCF=async(name,sqref)=>{
          const p=path[name];if(!p||!zip.file(p))return;
          const xml=await zip.file(p).async('string');
          const at=xml.search(/<dataValidations|<hyperlinks|<printOptions|<pageMargins|<pageSetup|<headerFooter|<drawing|<legacyDrawing|<extLst|<\/worksheet>/);
          if(at<0)return;
          zip.file(p,xml.slice(0,at)+`<conditionalFormatting sqref="${sqref}">${rules}</conditionalFormatting>`+xml.slice(at));
        };
        await addCF('Deviation','C3:C17');
        const upto=Math.min(L.nst,PP.stages.length);
        for(let a=1;a<=upto;a+=2)await addCF(a+'I'+(a+1),'E4:I5 O4:S5');
      }
    }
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
function jobsFor(){
  const jobs=[];
  if($('cbX').checked){jobs.push({name:clean($('fname').value,'.xlsx','Boreal Notes'),type:XT,make:buildWorkbook});}
  if($('cbP').checked){const r=perfLines();if(r.length)jobs.push({name:clean($('pname').value,'.txt','perfs'),type:'text/plain',make:async()=>new Blob([toTxt(r)],{type:'text/plain'})})}
  if($('cbC').checked){const r=collarLines();if(r.length)jobs.push({name:clean($('cname').value,'.txt','collars'),type:'text/plain',make:async()=>new Blob([toTxt(r)],{type:'text/plain'})})}
  const pr=($('cbRX').checked||$('cbRC').checked)?prologueFiles():null;
  if($('cbRX').checked&&PP.stages.length)jobs.push({name:clean($('rxname').value,'.xlsx','Prologue Perfs'),type:XT,make:()=>PrologueExport.perfsXLSX(pr.stages,pr.layout,'Prologue Perfs')});
  if($('cbRC').checked&&pr.collars)jobs.push({name:clean($('rcname').value,'.csv','Prologue Collars'),type:'text/csv',make:async()=>new Blob([pr.collars],{type:'text/csv;charset=utf-8'})});
  return jobs;
}
async function pickDir(){try{return await showDirectoryPicker({id:'well-notes',mode:'readwrite',startIn:'desktop'})}catch(e){if(e.name==='AbortError')return null;throw e}}
/* Writes each file into the picked folder. A file that changes on disk mid-save (OneDrive / Teams syncing the folder)
   makes Chrome/Edge throw InvalidStateError, so each file gets a few tries with a fresh handle, and one failure
   doesn't stop the rest: failures are collected in `failed`. */
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function writeOne(dir,n,blob){
  let last;
  for(let t=0;t<5;t++){
    try{const h=await dir.getFileHandle(n,{create:true}),w=await h.createWritable({keepExistingData:false});await w.write(blob);await w.close();return}
    catch(e){last=e;if(e.name==='AbortError'||e.name==='NotAllowedError'||e.name==='SecurityError')throw e;await wait(400*(t+1))}
  }
  throw last;
}
async function writeTo(dir,jobs,failed){const out=[];for(const j of jobs){let n=j.name,blob=null;try{blob=await j.make();n=await freeName(dir,j.name);await writeOne(dir,n,blob);out.push(n)}catch(e){if(!failed)throw e;failed.push({name:n,err:e,blob,dir})}}return out}
let lastFail=[];
const failMsg=f=>{lastFail=f.filter(x=>x.blob&&x.dir);return f.length?`<br><span class="warn">Not saved (${f.length}): ${f.map(x=>esc(x.name)).join(', ')} — ${esc(String(f[0].err.message||f[0].err.name).replace(/\.+$/,''))}.</span> <span class="small">This happens when OneDrive or Teams is syncing the folder while the app saves.</span>${lastFail.length?' <button class="retryFail">Try again</button>':''}`:''};
document.addEventListener('click',async e=>{
  if(!e.target.classList||!e.target.classList.contains('retryFail'))return;
  const box=e.target.parentElement,todo=lastFail,done=[],still=[];e.target.disabled=true;
  for(const x of todo){try{await writeOne(x.dir,x.name,x.blob);done.push(x.name)}catch(err){still.push({...x,err})}}
  box.innerHTML=(done.length?`<span class="okc">Saved ${done.map(esc).join(', ')}</span>`:'')+failMsg(still);
});
async function downloadAll(jobs){const out=[];for(const j of jobs){download(await j.make(),j.name);out.push(j.name);await new Promise(r=>setTimeout(r,500))}return out}
$('save').onclick=async()=>{
  const m=$('saveMsg');
  if(!sameWell().ok){m.innerHTML='<span class="warn">Tick the box above first — this well’s files have different UWIs.</span>';return}
  const jobs=jobsFor();
  if(!jobs.length){m.innerHTML='<span class="warn">Nothing to save — tick a file that has data.</span>';return}
  $('save').disabled=true;m.textContent='Building…';
  try{
    if(window.showDirectoryPicker&&jobs.length>1){const dir=await pickDir();if(!dir){m.textContent='';return}const failed=[],done=await writeTo(dir,jobs,failed);m.innerHTML=(done.length?`<span class="okc">Saved to ${esc(dir.name)}: ${done.map(esc).join(', ')}</span>`:'')+failMsg(failed)}
    else if(window.showSaveFilePicker&&jobs.length===1){
      const j=jobs[0],ext=j.name.slice(j.name.lastIndexOf('.'));
      try{const h=await showSaveFilePicker({id:'well-notes',suggestedName:j.name,startIn:'desktop',types:[{description:ext==='.txt'?'Text file':ext==='.csv'?'CSV file':'Excel workbook',accept:{[j.type]:[ext]}}]});const w=await h.createWritable();await w.write(await j.make());await w.close();m.innerHTML=`<span class="okc">Saved ${esc(h.name)}</span>`}
      catch(e){if(e.name==='AbortError'){m.textContent='';return}throw e}
    }else{const done=await downloadAll(jobs);m.innerHTML=`<span class="okc">Saved to Downloads: ${done.map(esc).join(', ')}</span>`}
  }catch(e){m.innerHTML=`<span class="warn">Couldn’t save: ${esc(e.message)}</span>`}
  finally{$('save').disabled=false}
};
/* ---------- all wells ---------- */
function renderAll(){
  const box=$('allWells');
  if(wells.length<2){box.innerHTML='';return}
  const stg=(w,i)=>i===act?PP.stages.length:w.state.stages.length,fn=(w,i)=>i===act?$('fname').value:(w.vals.fname||(wLabel(w).replace(/[\\/:*?"<>|]+/g,'-')+' Boreal Notes.xlsx'));
  box.innerHTML=`<h3 style="margin-top:22px">All wells</h3><div class="scroll" style="max-height:none"><table><thead><tr><th>Save</th><th>Well</th><th style="text-align:right">Stages</th><th style="text-align:right">Collars</th><th>Survey</th><th>Notes file</th></tr></thead><tbody>${wells.map((w,i)=>{const c=conflict(w).bad&&!w.confirm;return `<tr><td><input type="checkbox" data-inc="${i}"${w.inc&&!c?' checked':''}${c?' disabled':''} style="width:22px;min-height:22px" aria-label="Save ${esc(wLabel(w))}"></td><td><a href="#" data-go="${i}">${esc(wLabel(w))}</a>${c?' <span class="warn small">different UWIs — open it to confirm</span>':''}</td><td class="num">${stg(w,i)||'—'}</td><td class="num">${w.tally?Math.min(w.tally.collars.length,CL()):'—'}</td><td>${w.survey?'✓':'—'}</td><td class="small">${esc(fn(w,i))}</td></tr>`}).join('')}</tbody></table></div>
<div class="row"><button class="pri" id="saveAll">Save all ticked wells</button><span class="msg" id="allMsg"></span></div>
<p class="small">Uses the file types ticked above. Each well gets its own notes workbook and text files, named as set on its tab.</p>`;
}
$('allWells').addEventListener('change',e=>{const i=e.target.dataset.inc;if(i!=null)wells[i].inc=e.target.checked});
$('allWells').addEventListener('click',async e=>{
  const g=e.target.dataset.go;if(g!=null){e.preventDefault();activate(+g);$('wellBar').scrollIntoView({block:'start'});return}
  if(e.target.id!=='saveAll')return;
  const m=$('allMsg'),todo=wells.map((w,i)=>i).filter(i=>wells[i].inc&&!(conflict(wells[i]).bad&&!wells[i].confirm));
  if(!todo.length){m.innerHTML='<span class="warn">No wells ticked.</span>';return}
  const back=act;let dir=null;
  if(window.showDirectoryPicker){dir=await pickDir();if(!dir)return}
  e.target.disabled=true;const done=[],failed=[];
  try{
    for(const i of todo){activate(i);m.textContent=`Building ${wLabel(wells[i])}…`;let jobs;try{jobs=jobsFor()}catch(err){failed.push({name:wLabel(wells[i]),err});continue}done.push(...(dir?await writeTo(dir,jobs,failed):await downloadAll(jobs)))}
    activate(back);
    $('allMsg').innerHTML=`<span class="okc">Saved ${done.length} file${done.length===1?'':'s'} for ${todo.length} wells${dir?' to '+esc(dir.name):' to Downloads'}: ${done.map(esc).join(', ')}</span>`+failMsg(failed);
  }catch(err){activate(back);$('allMsg').innerHTML=`<span class="warn">Couldn’t save: ${esc(err.message)}</span>`+failMsg(failed)}
  finally{e.target.disabled=false}
});

$('refBtn').onclick=()=>{
  const d=refData(),m=$('refMsg');
  if(!d){m.innerHTML='<span class="warn">Couldn’t draw the well — the survey needs at least 3 stations.</span>';return}
  try{if(!RefSheet.open(d))m.innerHTML='<span class="warn">The browser blocked the new tab — allow pop-ups for this site and try again.</span>';else m.textContent=''}
  catch(e){m.innerHTML=`<span class="warn">Couldn’t build the sheet: ${esc(e.message)}</span>`}
};
$('v3dBtn').onclick=()=>{
  const d=refData(),m=$('refMsg');
  if(!d){m.innerHTML='<span class="warn">Couldn’t draw the well — the survey needs at least 3 stations.</span>';return}
  try{if(!View3D.open(d))m.innerHTML='<span class="warn">The browser blocked the new tab — allow pop-ups for this site and try again.</span>';else m.textContent=''}
  catch(e){m.innerHTML=`<span class="warn">Couldn’t build the 3D view: ${esc(e.message)}</span>`}
};
$('wCol').addEventListener('change',()=>{dirty.wCol=1;if(cur())cur().vals.wCol=$('wCol').value;swatch();renderBar()});
/* ---------- file input ---------- */
const drop=$('drop');
drop.onclick=()=>$('file').click();
drop.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('file').click()}};
drop.ondragover=e=>{e.preventDefault();drop.classList.add('on')};
drop.ondragleave=()=>drop.classList.remove('on');
drop.ondrop=e=>{e.preventDefault();drop.classList.remove('on');addFiles([...e.dataTransfer.files])};
$('file').onchange=e=>{addFiles([...e.target.files]);e.target.value=''};
function takePaste(){
  // the pasted table goes into the open well (or a new one)
  let w=cur();
  if(!w){w=mkWell('manual-'+(++pid),null,new Map());wells.push(w);act=wells.length-1}
  w.pasted=true;
  if(!w.dirty.wVer){const st=PP.stages,mx=Math.max(0,...st.map(x=>x.perfs.length)),hi=Math.max(0,...st.map(x=>x.n)),v=mx>12&&hi<=50?'20':'12';w.vals.wVer=v;$('wVer').value=v;useLay(v)}
  w.state=PP.getState();renderBar();renderSum();renderAll();
}
$('usePaste').addEventListener('click',()=>setTimeout(takePaste));
$('sample').addEventListener('click',()=>setTimeout(takePaste));
/* ---------- saved jobs: kept on this computer automatically, or as a job file to share ---------- */
const JOB_V=1;
var jobId=null,jobName='',jobTimer=null,restoring=false;   // var: renderSum can run before this line
function jobDb(){return new Promise((ok,no)=>{if(!window.indexedDB)return no(new Error('this browser can’t store jobs'));const r=indexedDB.open('plugperf-jobs',1);r.onupgradeneeded=()=>r.result.createObjectStore('jobs',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function jobTx(mode,fn){const db=await jobDb();return new Promise((ok,no)=>{const t=db.transaction('jobs',mode),r=fn(t.objectStore('jobs'));t.oncomplete=()=>{db.close();ok(r&&r.result)};t.onerror=()=>{db.close();no(t.error)}})}
const jobAll=()=>jobTx('readonly',s=>s.getAll()),jobGet=id=>jobTx('readonly',s=>s.get(id)),jobPut=j=>jobTx('readwrite',s=>s.put(j)),jobDel=id=>jobTx('readwrite',s=>s.delete(id));
const autoName=()=>{const n=wells.map(wLabel);return n.length?(n.length>4?n.slice(0,4).join(', ')+` +${n.length-4} more`:n.join(', ')):'New job'};
const safeName=s=>String(s).replace(/[\\/:*?"<>|#&']+/g,'-').replace(/\s+/g,' ').trim().slice(0,80)||'Job';
const when=iso=>{const d=new Date(iso);return isNaN(d)?'':d.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})+' '+d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})};
function snapshot(){
  saveActive();
  return {app:'plug-perf',v:JOB_V,ver:window.NOTES_VER,id:jobId,name:jobName||autoName(),saved:new Date().toISOString(),pid,act:cur()?cur().key:null,B,
    parts:parts.map(({guess,...p})=>p),
    wells:wells.map(w=>({key:w.key,uwi:w.uwi,label:w.label,state:w.state,perfPart:w.perfPart,pasted:w.pasted,dirty:w.dirty,vals:w.vals,confirm:w.confirm,inc:w.inc})),
    summary:wells.map(w=>({n:wLabel(w),c:colourOf(w.vals.wCol).bg,st:w.state&&w.state.stages?w.state.stages.length:0}))};
}
function restore(j){
  restoring=true;
  try{
    parts=j.parts||[];pid=Math.max(j.pid||0,0,...parts.map(p=>p.id||0));
    wells=(j.wells||[]).map(w=>({...w,state:fixState(w.state),parts:[]}));act=-1;
    if(j.B){B={bic:[''],crew:[''],cons:[''],soft:'Hunting Titan',guns:[{shots:'',grams:''}],...j.B};keep(true);renderLists()}
    regroup();
    const i=wells.findIndex(w=>w.key===j.act);if(i>0)activate(i,true);
    jobId=j.id||('j'+Date.now().toString(36));jobName=j.name||'';$('jobName').value=jobName;
    renderAll();renderSum();
  }finally{restoring=false}
}
function jobSay(t,bad){$('jobMsg').innerHTML=bad?`<span class="warn">${esc(t)}</span>`:esc(t)}
async function saveJobNow(quiet){
  clearTimeout(jobTimer);jobTimer=null;
  if(restoring||!wells.length)return;
  if(!jobId)jobId='j'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  const s=snapshot();s.id=jobId;
  try{await jobPut(s);if(!quiet)jobSay(`Saved on this computer · ${when(s.saved)}`);renderJobs()}
  catch(e){jobSay('Couldn’t save the job on this computer: '+e.message+'. Use “Save job file” instead.',true)}
}
function jobChanged(){if(restoring||building||!wells.length)return;clearTimeout(jobTimer);jobTimer=setTimeout(saveJobNow,1200);if(!$('jobName').value)$('jobName').placeholder=autoName()}
async function renderJobs(){
  let all=[];try{all=await jobAll()}catch(e){}
  all.sort((a,b)=>String(b.saved).localeCompare(String(a.saved)));
  $('jobCount').textContent=all.length;
  $('jobList').innerHTML=all.length?`<div class="scroll" style="max-height:340px"><table><thead><tr><th>Job</th><th>Wells</th><th>Saved</th><th></th></tr></thead><tbody>${all.map(j=>`<tr${j.id===jobId?' class="cur"':''}><td><b>${esc(j.name||'Job')}</b>${j.id===jobId?' <span class="small">(open now)</span>':''}</td><td>${(j.summary||[]).map(w=>`<span class="jw"><span class="dot" style="background:${esc(w.c)}"></span>${esc(w.n)}<span class="small"> ${w.st} stg</span></span>`).join(' ')}</td><td class="small" style="white-space:nowrap">${esc(when(j.saved))}</td><td style="white-space:nowrap">${j.id===jobId?'':`<button data-jopen="${esc(j.id)}">Open</button> `}<button data-jdel="${esc(j.id)}" aria-label="Delete ${esc(j.name||'job')}">Delete</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="small">No saved jobs yet. A job is saved here as soon as you load files.</p>';
}
async function openJob(j,how){
  if(j.app!=='plug-perf'||!Array.isArray(j.parts)||!Array.isArray(j.wells))throw new Error('this isn’t a plug-perf job file');
  await saveJobNow();
  restore(j);
  if(j.v>JOB_V)jobSay('This job was saved by a newer version of the app — reload the app (Ctrl+F5) if anything looks wrong.',true);
  else jobSay(`Opened ${j.name||'job'}${how?' '+how:''} · ${wells.length} well${wells.length===1?'':'s'} · saved on this computer`);
  await saveJobNow(true);
}
function newJob(){
  clearTimeout(jobTimer);jobTimer=null;
  parts=[];wells=[];act=-1;jobId=null;jobName='';$('jobName').value='';$('jobName').placeholder='Named after the wells';
  $('fileMsg').textContent='';regroup();renderAll();renderSum();renderJobs();
  jobSay('New job: load its files below. It saves on this computer automatically.');
}
// job files are JSON; the stage data holds a Map and a Set, kept as tagged lists
const jobOut=(k,v)=>v instanceof Map?{__map:[...v]}:v instanceof Set?{__set:[...v]}:v;
const jobIn=(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?(Array.isArray(v.__map)&&Object.keys(v).length===1?new Map(v.__map):Array.isArray(v.__set)&&Object.keys(v).length===1?new Set(v.__set):v):v;
function fixState(st){if(st&&typeof st==='object'){if(!(st.shotsBy instanceof Map))st.shotsBy=new Map();if(!(st.lastUsed instanceof Set))st.lastUsed=new Set()}return st}
async function readJobFile(f){return JSON.parse(await f.text(),jobIn)}
$('jobName').addEventListener('input',()=>{jobName=$('jobName').value.trim();jobChanged()});
$('jobNew').onclick=async()=>{await saveJobNow();newJob()};
$('jobSaveFile').onclick=async()=>{
  if(!wells.length){jobSay('Load a job’s files first.',true);return}
  const s=snapshot();s.id=jobId||('j'+Date.now().toString(36));jobId=s.id;
  const blob=new Blob([JSON.stringify(s,jobOut)],{type:'application/json'}),name=`${safeName(s.name)} - plug-perf job.json`;
  try{
    if(window.showSaveFilePicker){const h=await showSaveFilePicker({id:'well-notes',suggestedName:name,startIn:'desktop',types:[{description:'plug-perf job',accept:{'application/json':['.json']}}]});const w=await h.createWritable();await w.write(blob);await w.close();jobSay(`Saved job file ${h.name}. Open it with “Open job file”, or drop it on the files box.`)}
    else{download(blob,name);jobSay(`Saved ${name} to Downloads.`)}
  }catch(e){if(e.name!=='AbortError')jobSay('Couldn’t save the job file: '+e.message,true)}
  saveJobNow();
};
$('jobOpenFile').onclick=()=>$('jobFile').click();
$('jobFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{await openJob(await readJobFile(f),'from '+f.name)}catch(err){jobSay('Couldn’t open '+f.name+': '+err.message,true)}};
$('jobList').addEventListener('click',async e=>{
  const o=e.target.dataset.jopen,d=e.target.dataset.jdel;
  if(o){try{const j=await jobGet(o);if(j)await openJob(j)}catch(err){jobSay('Couldn’t open the job: '+err.message,true)}}
  if(d){const j=await jobGet(d).catch(()=>null);if(!confirm(`Delete the saved job “${j&&j.name||'job'}” from this computer? Files you saved (notes, job files) aren’t touched.`))return;await jobDel(d);if(d===jobId)jobId=null;renderJobs();jobSay('Job deleted from this computer.')}
});
renderJobs();
window.NB={addFiles,buildWorkbook,activate,refData,snapshot,saveJobNow,get wells(){return wells},get jobId(){return jobId}};
renderLists();renderSum();
}
