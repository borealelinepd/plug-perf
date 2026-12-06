/* Interactive 3D well view. Self-contained (no outside library): the page it opens carries its own
   small canvas renderer, so it works offline. Drag to turn, wheel / pinch to zoom, right-drag or
   two fingers to pan. Markers, crossovers, plugs and tools come from the parsed files. */
window.View3D=(()=>{
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---- runs inside the new tab ---- */
function runtime(D){
  const R=Math.PI/180,cv=document.getElementById('c'),ctx=cv.getContext('2d'),info=document.getElementById('info');
  const st=D.st.map(a=>({md:a[0],inc:a[1],az:a[2],tvd:a[3],n:a[4],e:a[5]}));
  const last=st[st.length-1];
  /* position at any MD: linear between stations, straight on past the last one */
  function at(md){
    if(md<=st[0].md)return st[0];
    for(let i=1;i<st.length;i++)if(st[i].md>=md){const a=st[i-1],b=st[i],f=(md-a.md)/((b.md-a.md)||1);
      return {md,inc:a.inc+(b.inc-a.inc)*f,az:b.az,tvd:a.tvd+(b.tvd-a.tvd)*f,n:a.n+(b.n-a.n)*f,e:a.e+(b.e-a.e)*f}}
    const d=md-last.md,i=last.inc*R,z=(last.az||0)*R;
    return {md,inc:last.inc,az:last.az,tvd:last.tvd+d*Math.cos(i),n:last.n+d*Math.sin(i)*Math.cos(z),e:last.e+d*Math.sin(i)*Math.sin(z),past:true};
  }
  const tdDraw=Math.max(last.md,...D.extra);
  const samples=[];for(let md=0;md<tdDraw;md+=Math.max(2,tdDraw/1500))samples.push(at(md));samples.push(at(tdDraw));
  // lateral direction in plan (surface to TD) for the side view
  const end=samples[samples.length-1],hd=Math.hypot(end.e,end.n);
  const sideYaw=hd>50?Math.atan2(end.n,end.e):0;
  const S={yaw:sideYaw-35*R,pitch:22*R,scale:1,px:0,py:0,ex:1,show:{plugs:true,markers:true,xo:true,tools:true,labels:true,dl:true}};
  let W=0,H=0,dpr=1;
  const landTvd=D.eob!=null?at(D.eob).tvd:null;
  // stretch only exaggerates the lateral's ups and downs (TVD below/above the landing point)
  const world=p=>({x:p.e,y:p.n,z:-(landTvd!=null&&S.ex!==1&&p.md!=null&&p.md>=D.eob?landTvd+(p.tvd-landTvd)*S.ex:p.tvd)});
  function proj(p){const w=world(p),c=Math.cos(S.yaw),s=Math.sin(S.yaw),x1=w.x*c+w.y*s,y1=-w.x*s+w.y*c,cp=Math.cos(S.pitch),sp=Math.sin(S.pitch);
    return {x:W/2+S.px+x1*S.scale,y:H/2+S.py-(w.z*cp+y1*sp)*S.scale,d:y1*cp-w.z*sp}}
  function fit(){
    S.scale=1;S.px=S.py=0;const g=grid(),ps=[...samples,{e:g.x0,n:g.y0,tvd:0},{e:g.x1,n:g.y0,tvd:0},{e:g.x0,n:g.y1,tvd:0},{e:g.x1,n:g.y1,tvd:0}].map(proj);
    const xs=ps.map(p=>p.x),ys=ps.map(p=>p.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
    const sc=Math.min((W-90)/Math.max(1,x1-x0),(H-110)/Math.max(1,y1-y0));
    S.scale=sc;S.px=-((x0+x1)/2-W/2)*sc;S.py=-((y0+y1)/2-H/2)*sc+10;
  }
  function size(){dpr=window.devicePixelRatio||1;W=cv.clientWidth;H=cv.clientHeight;cv.width=W*dpr;cv.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0)}
  const nice=v=>{const p=Math.pow(10,Math.floor(Math.log10(v))),m=v/p;return (m<1.5?1:m<3.5?2.5:m<7.5?5:10)*p};
  function grid(){const es=samples.map(p=>p.e),ns=samples.map(p=>p.n),pad=Math.max(150,(Math.max(...es)-Math.min(...es)+Math.max(...ns)-Math.min(...ns))*0.08);
    const x0=Math.min(...es)-pad,x1=Math.max(...es)+pad,y0=Math.min(...ns)-pad,y1=Math.max(...ns)+pad;return {x0,x1,y0,y1,s:nice(Math.max(x1-x0,y1-y0)/8)}}
  let labels=[];
  function label(x,y,t,o){labels.push({x,y,t,...o})}
  function line(a,b,col,w,dash){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=col;ctx.lineWidth=w;ctx.setLineDash(dash||[]);ctx.stroke();ctx.setLineDash([])}
  function poly(pts,col,w){ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.strokeStyle=col;ctx.lineWidth=w;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke()}
  function dot(p,r,fill,stroke){ctx.beginPath();ctx.arc(p.x,p.y,r,0,7);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.2;ctx.stroke()}}
  const segPts=(a,b)=>{const out=[];const step=Math.max(1,(b-a)/60);for(let md=a;md<b;md+=step)out.push(proj(at(md)));out.push(proj(at(b)));return out};
  function draw(){
    ctx.clearRect(0,0,W,H);labels=[];
    // ground grid at surface
    const G=grid(),gx0=G.x0,gx1=G.x1,gy0=G.y0,gy1=G.y1,gs=G.s;
    for(let x=Math.ceil(gx0/gs)*gs;x<=gx1;x+=gs)line(proj({e:x,n:gy0,tvd:0}),proj({e:x,n:gy1,tvd:0}),x===0?'#b9c2cc':'#e3e7eb',1);
    for(let y=Math.ceil(gy0/gs)*gs;y<=gy1;y+=gs)line(proj({e:gx0,n:y,tvd:0}),proj({e:gx1,n:y,tvd:0}),y===0?'#b9c2cc':'#e3e7eb',1);
    // north arrow on the grid
    {const a=proj({e:gx1-gs*0.6,n:gy1-gs*1.4,tvd:0}),b=proj({e:gx1-gs*0.6,n:gy1-gs*0.4,tvd:0});line(a,b,'#555',2);dot(b,3,'#555');label(b.x,b.y-8,'N',{bold:1,pri:5,col:'#333',bg:0})}
    // TVD axis under the surface location
    const tvdMax=Math.max(...samples.map(p=>p.tvd)),ts=nice(tvdMax/6);
    if(S.pitch<70*R){line(proj({e:0,n:0,tvd:0}),proj({e:0,n:0,tvd:tvdMax}),'#c7ced6',1,[4,4]);
    for(let t=ts;t<=tvdMax;t+=ts){const p=proj({e:0,n:0,tvd:t});line({x:p.x-4,y:p.y},{x:p.x+4,y:p.y},'#9aa4ae',1);label(p.x-8,p.y+4,`${t} TVD`,{size:10,col:'#8a939c',right:1,pri:0,bg:0})}}
    // well
    const pts=samples.map(proj);
    poly(pts,D.col.bg,9);poly(pts,'#1d1d1f',2.4);
    if(S.show.dl)D.dl.forEach(x=>poly(segPts(x[0],x[1]),'#d0021b',5));
    dot(proj(st[0]),5,'#fff','#1d1d1f');label(proj(st[0]).x+8,proj(st[0]).y-8,'Surface',{size:11,pri:4,col:'#333'});
    {const p=proj(at(tdDraw));dot(p,4.5,'#1d1d1f');label(p.x+8,p.y+14,`TD ${Math.round(tdDraw)}`,{size:11,pri:4,col:'#333'})}
    if(D.kop>0){const p=proj(at(D.kop));dot(p,3.5,'#1f4e79');label(p.x+8,p.y,`KOP ${Math.round(D.kop)}`,{size:11,pri:3,col:'#1f4e79'})}
    if(D.eob!=null){const p=proj(at(D.eob));dot(p,3.5,'#1f4e79');label(p.x+8,p.y-10,`Landing ${Math.round(D.eob)}`,{size:11,pri:3,col:'#1f4e79'})}
    // plugs
    if(S.show.plugs){const every=D.plugs.length>60?10:D.plugs.length>25?5:1;
      D.plugs.forEach((s,i)=>{const p=proj(at(s.md));dot(p,2.6,'#fff','#333');if(S.show.labels&&(s.n%every===0||i===0||i===D.plugs.length-1))label(p.x,p.y-9,String(s.n),{size:10,col:'#444',center:1,pri:1,bg:0})})}
    // markers
    if(S.show.markers)D.markers.forEach((m,i)=>{const pp=segPts(m.top,Math.max(m.bot,m.top+0.5));poly(pp,'#fff',8);poly(pp,'#2563eb',5);const p=pp[0];
      if(S.show.labels)label(p.x+10,p.y-10,`M${i+1}  ${m.top.toFixed(2)}`,{size:12,bold:1,col:'#1d4ed8',pri:3,lead:p})});
    // tools
    if(S.show.tools)D.tools.forEach(t=>{const p=proj(at(t.top));dot(p,4,'#6b21a8','#fff');if(S.show.labels)label(p.x+10,p.y+16,`${t.label} ${t.top.toFixed(2)}`,{size:11,col:'#6b21a8',pri:2,lead:p})});
    // crossovers
    if(S.show.xo)D.xos.forEach(x=>{const p=proj(at(x.top));dot(p,6.5,'#ea580c','#fff');if(S.show.labels)label(p.x+12,p.y-14,`X/O ${x.top.toFixed(2)}`,{size:13,bold:1,col:'#c2410c',pri:4,lead:p})});
    // labels, most important first, skipping any that would overlap
    const boxes=[];ctx.textBaseline='alphabetic';
    labels.sort((a,b)=>b.pri-a.pri).forEach(l=>{
      ctx.font=`${l.bold?'700 ':''}${l.size||11}px Arial, Helvetica, sans-serif`;const w=ctx.measureText(l.t).width,h=(l.size||11);
      const base=l.right?l.x-w:l.center?l.x-w/2:l.x;
      // labels with a leader may move to another side of their point
      const cands=l.lead?[[base,l.y],[base,l.lead.y+h+12],[l.lead.x-w-12,l.y],[l.lead.x-w-12,l.lead.y+h+12],[base,l.y-h-8],[l.lead.x-w-12,l.y-h-8]]:[[base,l.y]];
      let x,b;
      for(const [cx,cy] of cands){const bb={x1:cx-3,x2:cx+w+3,y1:cy-h,y2:cy+4};if(!boxes.some(o=>bb.x1<o.x2&&bb.x2>o.x1&&bb.y1<o.y2&&bb.y2>o.y1)){x=cx;b=bb;l.y=cy;break}}
      if(!b)return;boxes.push(b);
      if(l.lead)line(l.lead,{x:x+(x<l.lead.x?w+2:-2),y:l.y-h/3},l.col,0.8);
      if(l.bg!==0){ctx.fillStyle='rgba(255,255,255,.85)';ctx.fillRect(b.x1,b.y1,b.x2-b.x1,b.y2-b.y1)}
      ctx.fillStyle=l.col||'#222';ctx.fillText(l.t,x,l.y);
    });
    if(hover){const p=proj(hover);dot(p,5,'#000');dot(p,2.5,'#fff')}
  }
  // ---- readout ----
  let hover=null;
  function pick(mx,my){let best=null,bd=16;for(const s of samples){const p=proj(s),d=Math.hypot(p.x-mx,p.y-my);if(d<bd){bd=d;best=s}}return best}
  function readout(s){
    hover=s;if(!s){info.innerHTML=D.hint;draw();return}
    const near=[];
    D.markers.forEach((m,i)=>{if(s.md>=m.top-3&&s.md<=m.bot+3)near.push(`Marker ${i+1}`)});
    D.xos.forEach(x=>{if(Math.abs(s.md-x.top)<8)near.push(`X/O ${x.top.toFixed(2)}`)});
    const pl=D.plugs.reduce((a,b)=>!a||Math.abs(b.md-s.md)<Math.abs(a.md-s.md)?b:a,null);if(pl&&Math.abs(pl.md-s.md)<15)near.push(`Stage ${pl.n} plug ${pl.md.toFixed(1)}`);
    info.innerHTML=`<b>MD ${s.md.toFixed(1)} m</b> · TVD ${s.tvd.toFixed(1)} · Inc ${s.inc.toFixed(1)}°${s.az!=null&&D.hasAz?` · Azi ${s.az.toFixed(1)}°`:''} · N ${s.n.toFixed(0)} · E ${s.e.toFixed(0)}${s.past?' · past survey TD':''}${near.length?` · <b>${near.join(' · ')}</b>`:''}`;
    draw();
  }
  // ---- controls ----
  let drag=null;const pts=new Map();
  cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY});drag={b:e.button,shift:e.shiftKey,x:e.clientX,y:e.clientY,moved:0}});
  cv.addEventListener('pointermove',e=>{
    const r=cv.getBoundingClientRect();
    if(!drag){if(e.pointerType==='mouse')readout(pick(e.clientX-r.left,e.clientY-r.top));return}
    const prev=pts.get(e.pointerId);if(!prev)return;
    if(pts.size===2){
      const other=[...pts.entries()].find(([k])=>k!==e.pointerId)[1];
      const d0=Math.hypot(prev.x-other.x,prev.y-other.y),d1=Math.hypot(e.clientX-other.x,e.clientY-other.y);
      zoomAt((e.clientX+other.x)/2-r.left,(e.clientY+other.y)/2-r.top,d1/(d0||1));
      S.px+=(e.clientX-prev.x)/2;S.py+=(e.clientY-prev.y)/2;
    }else{
      const dx=e.clientX-prev.x,dy=e.clientY-prev.y;drag.moved+=Math.abs(dx)+Math.abs(dy);
      if(drag.b===2||drag.b===1||drag.shift){S.px+=dx;S.py+=dy}
      else{S.yaw-=dx*0.008;S.pitch=Math.max(-5*R,Math.min(90*R,S.pitch+dy*0.008))}
    }
    pts.set(e.pointerId,{x:e.clientX,y:e.clientY});draw();
  });
  const up=e=>{pts.delete(e.pointerId);if(drag&&drag.moved<6&&e.pointerType!=='mouse'){const r=cv.getBoundingClientRect();readout(pick(e.clientX-r.left,e.clientY-r.top))}if(!pts.size)drag=null};
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  cv.addEventListener('contextmenu',e=>e.preventDefault());
  cv.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&!drag)readout(null)});
  function zoomAt(mx,my,f){S.px=mx-W/2-(mx-W/2-S.px)*f;S.py=my-H/2-(my-H/2-S.py)*f;S.scale*=f}
  cv.addEventListener('wheel',e=>{e.preventDefault();const r=cv.getBoundingClientRect();zoomAt(e.clientX-r.left,e.clientY-r.top,Math.exp(-e.deltaY*0.0015));draw()},{passive:false});
  const views={v3d:()=>{S.yaw=sideYaw-35*R;S.pitch=22*R},plan:()=>{S.yaw=0;S.pitch=90*R},side:()=>{S.yaw=sideYaw;S.pitch=0}};
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{views[b.dataset.view]();fit();draw()});
  document.querySelectorAll('[data-show]').forEach(b=>b.onchange=()=>{S.show[b.dataset.show]=b.checked;draw()});
  const ex=document.getElementById('ex');ex.oninput=()=>{S.ex=+ex.value;document.getElementById('exv').textContent=`×${ex.value}`;fit();draw()};
  addEventListener('resize',()=>{size();draw()});
  addEventListener('keydown',e=>{if(e.key==='r'||e.key==='R'){views.v3d();fit();draw()}});
  size();fit();readout(null);
}

function html(d){
  const g=d.geo;
  const D={
    st:g.st.map(s=>[+s.md.toFixed(2),+s.inc.toFixed(3),s.az==null?null:+s.az.toFixed(3),+s.tvd.toFixed(3),+s.n.toFixed(3),+s.e.toFixed(3)]),
    hasAz:g.hasAz,kop:g.sec.kop,eob:g.sec.eob,col:d.colour,
    dl:g.dl.filter(x=>x.flag).map(x=>[x.top,x.bot]),
    markers:(d.markers||[]).map(m=>({top:m.top,bot:m.bot})),
    xos:(d.xos||[]).map(x=>({top:x.top})),
    tools:(d.tools||[]).filter(t=>t.top>=30).map(t=>({top:t.top,label:t.label})),
    plugs:[...d.plugs].sort((a,b)=>a.n-b.n),
    extra:[...(d.plugs||[]).map(p=>p.md),...(d.tools||[]).map(t=>t.bot||t.top),...(d.xos||[]).map(x=>x.top),...(d.markers||[]).map(m=>m.bot),d.tally&&d.tally.td||0],
    hint:`Drag to turn · wheel or pinch to zoom · right-drag or two fingers to pan · point at the well for depths${g.hasAz?'':' · <b>no azimuth in this survey: the well is drawn in one plane</b>'}`
  };
  const t=`${d.name||'Well'} 3D`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(t)}</title>
<style>html,body{margin:0;height:100%;font-family:Arial,Helvetica,sans-serif;color:#1d1d1f;background:#fff}body{display:flex;flex-direction:column}
.top{display:flex;align-items:center;gap:14px;padding:8px 14px;background:${d.colour.bg};color:${d.colour.fg};border-bottom:1px solid #333;flex-wrap:wrap}
.top h1{font-size:22px;margin:0}.top .u{font-size:13px;opacity:.9}
.bar{display:flex;gap:6px;align-items:center;padding:6px 12px;border-bottom:1px solid #ddd;flex-wrap:wrap;font-size:13px;background:#f7f7f8}
.bar button{font-size:13px;padding:5px 11px;border:1px solid #bbb;border-radius:5px;background:#fff;cursor:pointer}.bar button:hover{background:#eef}
.bar label{display:flex;align-items:center;gap:3px;margin-left:4px}.sep{width:1px;height:20px;background:#ccc;margin:0 6px}
#c{flex:1;width:100%;min-height:0;touch-action:none;cursor:grab;display:block}#c:active{cursor:grabbing}
#info{padding:7px 12px;border-top:1px solid #ddd;font-size:13px;min-height:18px;background:#f7f7f8}
.key{position:absolute;right:12px;bottom:46px;background:rgba(255,255,255,.92);border:1px solid #ddd;border-radius:6px;padding:6px 9px;font-size:12px;line-height:1.6}
.key i{display:inline-block;width:18px;height:5px;vertical-align:middle;margin-right:5px;border-radius:2px}.key b{display:inline-block;width:10px;height:10px;border-radius:50%;vertical-align:middle;margin:0 9px 0 4px}</style></head>
<body><div class="top"><h1>${esc(d.name||'Well')}</h1><span class="u">${esc([d.uwi,d.company].filter(Boolean).join(' · '))}</span></div>
<div class="bar"><button data-view="v3d">3D</button><button data-view="plan">Plan (top)</button><button data-view="side">Side</button><span class="sep"></span>
<label><input type="checkbox" data-show="markers" checked>Markers</label><label><input type="checkbox" data-show="xo" checked>Crossovers</label><label><input type="checkbox" data-show="plugs" checked>Plugs</label><label><input type="checkbox" data-show="tools" checked>Tools</label><label><input type="checkbox" data-show="dl" checked>Doglegs</label><label><input type="checkbox" data-show="labels" checked>Labels</label>
<span class="sep"></span><label title="Exaggerates how far the lateral rises and drops below the landing point">Stretch lateral TVD <input type="range" id="ex" min="1" max="20" step="1" value="1"><span id="exv">×1</span></label></div>
<canvas id="c"></canvas><div id="info"></div>
<div class="key"><div><i style="background:${d.colour.bg};outline:1px solid #333"></i>Well</div><div><i style="background:#2563eb"></i>Marker joint</div><div><i style="background:#d0021b"></i>Dogleg ≥ ${g.limit.toFixed(1)}°/30 m</div><div><b style="background:#ea580c"></b>Crossover</div><div><b style="background:#fff;border:1px solid #333"></b>Plug (stage no.)</div><div><b style="background:#6b21a8"></b>Tool</div></div>
<script>(${runtime.toString()})(${JSON.stringify(D)});</script></body></html>`;
}
function open(d){const w=window.open('','_blank');if(!w)return false;w.document.open();w.document.write(html(d));w.document.close();return true}
return {html,open};
})();
