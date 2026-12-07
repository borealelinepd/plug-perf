/* One-page well reference sheet (letter landscape), drawn as SVG and printed from the browser.
   The well runs down the left edge (vertical), round the bottom-left corner (build, drawn by
   inclination and stretched so the curve is readable) and along the bottom edge (lateral).
   Large deviation depths, markers and crossovers sit in the centre. Not to scale. */
window.RefSheet=(()=>{
const W=1100,H=850;                    // 1 unit = 0.01 in
const X0=150,YTOP=100,YB=752,XR=1062;  // vertical leg x, surface y, lateral y, right end
const BW=270,BH=300;                   // most room the build may take
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const f1=x=>(Math.round(x*10)/10).toFixed(1),f2=x=>(Math.round(x*100)/100).toFixed(2),m0=x=>String(Math.round(x));
const tw=(s,fs)=>String(s).length*fs*0.56;   // rough text width
const R=Math.PI/180;

/* ---- path: md -> page point + direction ---- */
function makePath(geo,tdDraw){
  const st=geo.st,sec=geo.sec,kop=sec.kop,eob=sec.eob;
  const end=eob??tdDraw,pts=[];let bx=0,by=0;
  for(let md=kop;md<end;){const step=Math.min(1,end-md),inc=geo.incAt(md+step/2);bx+=Math.sin(inc*R)*step;by+=Math.cos(inc*R)*step;md+=step;pts.push({md,bx,by})}
  const lateral=eob!=null&&tdDraw>eob+1;
  const BWn=lateral?BW:560,sb=BH/Math.max(1,Math.max(bx*BH/BWn,by));
  let sv=kop>0?(YB-by*sb-YTOP)/kop:0;
  if(sv<=0){sv=0}
  const xe=X0+bx*sb,yk=YTOP+kop*sv;
  const sl=lateral?(XR-xe)/(tdDraw-eob):0;
  const dir=inc=>({dx:Math.sin(inc*R),dy:Math.cos(inc*R)});
  function P(md){
    md=Math.max(0,Math.min(md,tdDraw));
    if(md<=kop)return {x:X0,y:YTOP+md*sv,dx:0,dy:1,sec:'v'};
    if(eob==null||md<=eob){
      if(md>=end){const p=pts[pts.length-1]||{bx:0,by:0};return {x:X0+p.bx*sb,y:yk+p.by*sb,...dir(geo.incAt(end)),sec:'b'}}
      const k=Math.min(pts.length-1,Math.max(0,Math.floor(md-kop))),p=pts[k],q=pts[Math.max(0,k-1)];
      const f=k?Math.max(0,Math.min(1,(md-q.md)/((p.md-q.md)||1))):1;
      const bxx=k?q.bx+(p.bx-q.bx)*f:p.bx*f*1,byy=k?q.by+(p.by-q.by)*f:p.by*f*1;
      return {x:X0+bxx*sb,y:yk+byy*sb,...dir(geo.incAt(md)),sec:'b'};
    }
    return {x:xe+(md-eob)*sl,y:YB,dx:1,dy:0,sec:'l'};
  }
  const scale=s=>s==='v'?sv:s==='b'?sb:sl;
  return {P,kop,eob,end,lateral,xe,sv,sb,sl,tdDraw,scale};
}
/* outward normal (left of the page / below the lateral) */
const out=p=>({x:-p.dy,y:p.dx});

/* ---- label placement without overlaps ---- */
function placer(){
  const boxes=[];
  const hit=b=>boxes.some(o=>b.x1<o.x2&&b.x2>o.x1&&b.y1<o.y2&&b.y2>o.y1);
  const box=(x,y,w,fs,anchor)=>{const x1=anchor==='end'?x-w:anchor==='middle'?x-w/2:x;return {x1:x1-2,x2:x1+w+2,y1:y-fs*0.85,y2:y+fs*0.25}};
  return {
    add(b){boxes.push(b)},hit,box,
    try(cands,w,fs){for(const c of cands){const b=box(c.x,c.y,w,fs,c.a);if(b.x1<22||b.x2>W-22||b.y1<88||b.y2>H-18)continue;if(!hit(b)){boxes.push(b);return c}}return null}
  };
}
const anchorFor=n=>n.x<-0.5?'end':n.x>0.5?'start':'middle';

function svg(d){
  const g=d.geo,col=d.colour||{bg:'#FFA500',fg:'#000'},S=[];
  const tdDraw=Math.max(g.sec.td,d.tally&&d.tally.td||0,...d.plugs.map(p=>p.md),...(d.tools||[]).map(t=>t.bot||t.top),...(d.xos||[]).map(x=>x.bot||x.top));
  const path=makePath(g,tdDraw),P=path.P,L=placer();
  const ink='#1d1d1f',grey='#6b6b70',red='#d0021b',blue='#1f4e79';

  // title bar
  S.push(`<rect x="25" y="18" width="1050" height="62" rx="6" fill="${col.bg}" stroke="#333" stroke-width="1"/>`);
  S.push(`<text x="42" y="62" font-size="34" font-weight="700" fill="${col.fg}">${esc(d.name||'Well')}</text>`);
  S.push(`<text x="1060" y="44" font-size="16" font-weight="700" fill="${col.fg}" text-anchor="end">${esc(d.uwi||'')}</text>`);
  S.push(`<text x="1060" y="66" font-size="12.5" fill="${col.fg}" text-anchor="end">${esc([d.company,d.province].filter(Boolean).join(' · '))}</text>`);
  L.add({x1:25,x2:1075,y1:18,y2:88});

  // well line
  const line=[];
  const add=md=>{const p=P(md);line.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`)};
  add(0);add(path.kop);for(let md=path.kop;md<path.end;md+=5)add(md);add(path.end);add(tdDraw);
  const pl=line.join(' ');
  S.push(`<polyline points="${pl}" fill="none" stroke="${col.bg}" stroke-opacity="0.45" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/>`);
  S.push(`<polyline points="${pl}" fill="none" stroke="${ink}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>`);
  const seg=(a,b,stroke,w)=>{const pts=[];for(let md=a;md<b;md+=2){const p=P(md);pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`)}const p=P(b);pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);return `<polyline points="${pts.join(' ')}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round"/>`};
  // reserve the line itself so labels keep clear of it
  for(let md=0;md<=tdDraw;md+=Math.max(5,tdDraw/400)){const p=P(md);L.add({x1:p.x-4,x2:p.x+4,y1:p.y-4,y2:p.y+4})}

  // red dogleg stretches
  const flagged=g.dl.filter(x=>x.flag);
  flagged.forEach(x=>S.push(seg(x.top,x.bot,red,5.5)));

  // surface + TD marks
  S.push(`<text x="${X0}" y="${YTOP-6}" font-size="10" fill="${grey}" text-anchor="middle">Surface</text>`);
  {const p=P(tdDraw);S.push(`<line x1="${p.x}" y1="${p.y-9}" x2="${p.x}" y2="${p.y+9}" stroke="${ink}" stroke-width="2.5"/>`)}

  // MD ticks (outside)
  {
    const gran=s=>{const sc=path.scale(s);return [100,250,500,1000,2000].find(x=>x*sc>=46)||5000};
    for(let md=100;md<tdDraw;md+=100){
      const p=P(md);if(md%gran(p.sec))continue;
      const n=out(p),a=anchorFor(n),fs=9,t=String(md);
      const lx=p.x+n.x*12,ly=p.y+n.y*14+(Math.abs(n.y)<0.5?3:0);
      const b=L.box(lx,ly,tw(t,fs),fs,a);if(L.hit(b))continue;L.add(b);
      S.push(`<line x1="${(p.x+n.x*3).toFixed(1)}" y1="${(p.y+n.y*3).toFixed(1)}" x2="${(p.x+n.x*8).toFixed(1)}" y2="${(p.y+n.y*8).toFixed(1)}" stroke="${grey}" stroke-width="0.8"/>`);
      S.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="${fs}" fill="${grey}" text-anchor="${a}">${t}</text>`);
    }
  }

  // plug ticks + stage numbers (inside)
  {
    const pg=[...d.plugs].sort((a,b)=>a.md-b.md);
    pg.forEach(s=>{const p=P(s.md),n=out(p);S.push(`<line x1="${(p.x-n.x*7).toFixed(1)}" y1="${(p.y-n.y*7).toFixed(1)}" x2="${(p.x+n.x*7).toFixed(1)}" y2="${(p.y+n.y*7).toFixed(1)}" stroke="#333" stroke-width="1.1"/>`)});
    const byN=[...pg].sort((a,b)=>a.n-b.n),every=[1,2,5,10,20].find(k=>{let last=-1e9,ok=true;for(const s of byN){if(s.n%k&&s!==byN[0]&&s!==byN[byN.length-1])continue;const x=P(s.md);if(Math.abs(x.x-last)<15&&x.sec==='l'){ok=false;break}last=x.x}return ok})||50;
    byN.forEach((s,i)=>{if(s.n%every&&i&&i!==byN.length-1)return;const p=P(s.md),n=out(p),fs=7.5,t=String(s.n),lx=p.x-n.x*13,ly=p.y-n.y*13+(Math.abs(n.y)<0.5?2.5:0),a=n.x<-0.5?'start':n.x>0.5?'end':'middle';
      const b=L.box(lx,ly,tw(t,fs),fs,a);if(L.hit(b))return;L.add(b);S.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="${fs}" fill="#444" text-anchor="${a}">${t}</text>`)});
  }

  // inclination labels along the build (inside) + KOP / landing
  {
    const inner=(md,t,fs,fill,dist)=>{const p=P(md),n=out(p),lx=p.x-n.x*dist,ly=p.y-n.y*dist+3,a=n.x<-0.5?'start':n.x>0.5?'end':'middle';
      const b=L.box(lx,ly,tw(t,fs),fs,a);if(L.hit(b))return false;L.add(b);S.push(`<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="1.8" fill="${fill}"/><text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="${fs}" fill="${fill}" text-anchor="${a}">${t}</text>`);return true};
    if(g.sec.kop>0)inner(g.sec.kop,`KOP ${m0(g.sec.kop)}`,9,blue,12);
    const st=g.st;
    for(const t of [10,20,30,40,50,60,70,80]){
      const i=st.findIndex((s,k)=>k>0&&s.md>=g.sec.kop&&s.inc>=t);if(i<1)continue;
      const a=st[i-1],b=st[i],md=a.md+(b.md-a.md)*((t-a.inc)/((b.inc-a.inc)||1));
      if(path.eob!=null&&md>path.eob)continue;
      inner(md,`${t}°`,9,blue,12)||inner(md,`${t}°`,9,blue,24);
    }
    if(path.eob!=null)inner(path.eob,`${f1(g.incAt(path.eob))}° @ ${m0(path.eob)}`,9,blue,14)||inner(path.eob,`${f1(g.incAt(path.eob))}°`,9,blue,26);
    else{const mx=g.st.reduce((a,b)=>b.inc>a.inc?b:a);inner(mx.md,`max ${f1(mx.inc)}°`,9,blue,12)}
  }

  // worst flagged dogleg labelled on the well
  if(flagged.length){
    const w=flagged.reduce((a,b)=>b.dls>a.dls?b:a),md=(w.top+w.bot)/2,p=P(md),n=out(p),t=`${f1(w.dls)}°/30m`,fs=9.5;
    for(const dist of [14,28,40]){const lx=p.x-n.x*dist,ly=p.y-n.y*dist+3,a=n.x<-0.5?'start':n.x>0.5?'end':'middle',b=L.box(lx,ly,tw(t,fs),fs,a);if(!L.hit(b)){L.add(b);S.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="${fs}" font-weight="700" fill="${red}" text-anchor="${a}">${t}</text>`);break}}
  }

  /* Nothing below the shallowest toe port is ever run, so the sheet stops there. */
  function toeCut(d){
    const toes=(d.tools||[]).filter(t=>t.kind==='toe').map(t=>t.top).filter(v=>v>0);
    return toes.length?Math.min(...toes):Infinity;
  }

  // callouts: crossovers and tools (outside, with leaders)
  {
    const items=[];
    (d.xos||[]).forEach(x=>items.push({md:x.top,t:`X/O ${f2(x.top)}`,bold:1,fill:'#b45309'}));
    const groups={};(d.tools||[]).filter(t=>t.top>=30&&t.top<=toeCut(d)).forEach(t=>{   // surface hanger etc. left off; nothing below the first toe port
      (groups[t.kind]=groups[t.kind]||[]).push(t)});
    for(const [k,arr] of Object.entries(groups)){
      arr.sort((a,b)=>a.top-b.top);
      if(arr.length<=2)arr.forEach(t=>items.push({md:t.top,t:`${t.label} ${f2(t.top)}`}));
      else items.push({md:arr[0].top,t:`${arr[0].label}s ×${arr.length} (top ${f2(arr[0].top)})`});
    }
    // along the lateral: one row under the depth labels, kept in depth order and pushed apart
    const lat=items.filter(it=>P(it.md).sec==='l').sort((a,b)=>a.md-b.md),fsL=9.5,rowY=YB+42,gap=8;
    if(lat.length){
      lat.forEach(it=>{it.w=tw(it.t,fsL);it.px=P(it.md).x;it.x=it.px-it.w/2});
      for(let i=1;i<lat.length;i++)lat[i].x=Math.max(lat[i].x,lat[i-1].x+lat[i-1].w+gap);
      lat[lat.length-1].x=Math.min(lat[lat.length-1].x,W-24-lat[lat.length-1].w);
      for(let i=lat.length-2;i>=0;i--)lat[i].x=Math.min(lat[i].x,lat[i+1].x-lat[i].w-gap);
      lat[0].x=Math.max(lat[0].x,24);for(let i=1;i<lat.length;i++)lat[i].x=Math.max(lat[i].x,lat[i-1].x+lat[i-1].w+gap);
      lat.forEach(it=>{const cx=it.x+it.w/2,f=it.fill||'#555';
        S.push(`<polyline points="${it.px.toFixed(1)},${YB+3} ${it.px.toFixed(1)},${YB+22} ${cx.toFixed(1)},${rowY-11}" fill="none" stroke="${f}" stroke-width="0.8"/><circle cx="${it.px.toFixed(1)}" cy="${YB}" r="2.6" fill="${f}"/>`);
        S.push(`<text x="${it.x.toFixed(1)}" y="${rowY}" font-size="${fsL}"${it.bold?' font-weight="700"':''} fill="${it.fill||ink}">${esc(it.t)}</text>`);
        L.add({x1:it.x-2,x2:it.x+it.w+2,y1:rowY-9,y2:rowY+3})});
    }
    items.filter(it=>P(it.md).sec!=='l').sort((a,b)=>b.md-a.md).forEach(it=>{   // deepest first, so shallower ones step back up the well in order
      const p=P(it.md),n=out(p),fs=9.5,w=tw(it.t,fs),a=anchorFor(n),tx={x:p.dx,y:p.dy},c=[];
      for(const off of [34,50,66])for(const sh of [0,-30,-60,30,-90,-120,-150,-180,60])c.push({x:p.x+n.x*off+tx.x*sh,y:p.y+n.y*off+tx.y*sh+(Math.abs(n.y)<0.5?3:0),a});
      const got=L.try(c,w,fs);if(!got)return;
      const ex=got.a==='end'?got.x+2:got.a==='start'?got.x-2:got.x,ey=got.a==='middle'?got.y-fs*0.9:got.y-fs*0.35;
      S.push(`<line x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="${it.fill||'#555'}" stroke-width="0.8"/><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.6" fill="${it.fill||'#555'}"/>`);
      S.push(`<text x="${got.x.toFixed(1)}" y="${got.y.toFixed(1)}" font-size="${fs}"${it.bold?' font-weight="700"':''} fill="${it.fill||ink}" text-anchor="${got.a}">${esc(it.t)}</text>`);
    });
  }

  // TVD strip above the lateral
  if(path.lateral){
    const lat=g.st.filter(s=>s.md>=path.eob);
    if(lat.length>=2){
      const y1=650,y2=722,x1=path.xe,x2=XR;
      const tv=lat.map(s=>s.tvd),lo=Math.min(...tv),hi=Math.max(...tv),pad=Math.max(1,(hi-lo)*0.12),a=lo-pad,b=hi+pad;
      const Y=t=>y1+8+(t-a)/((b-a)||1)*(y2-y1-16);
      S.push(`<rect x="${x1.toFixed(1)}" y="${y1}" width="${(x2-x1).toFixed(1)}" height="${y2-y1}" fill="#f6f8fb" stroke="#c9d3df" stroke-width="0.8"/>`);
      S.push(`<text x="${(x1+5).toFixed(1)}" y="${y1+11}" font-size="8.5" font-weight="700" fill="${blue}">TVD along lateral (m) — vertical exaggerated, range ${f1(hi-lo)} m</text>`);
      S.push(`<polyline points="${lat.map(s=>`${P(s.md).x.toFixed(1)},${Y(s.tvd).toFixed(1)}`).join(' ')}" fill="none" stroke="${blue}" stroke-width="1.6"/>`);
      const mark=(s,t,dy)=>{const x=P(s.md).x,y=Y(s.tvd),a=x<x1+40?'start':x>x2-40?'end':'middle';S.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2" fill="${blue}"/><text x="${x.toFixed(1)}" y="${(y+dy).toFixed(1)}" font-size="8" fill="${blue}" text-anchor="${a}">${t}</text>`)};
      const deep=lat.reduce((p,q)=>q.tvd>p.tvd?q:p),shal=lat.reduce((p,q)=>q.tvd<p.tvd?q:p),first=lat[0],last=lat[lat.length-1];
      const used=[];const ok=s=>!used.some(u=>Math.abs(P(u.md).x-P(s.md).x)<70)&&(used.push(s),true);
      if(ok(first))mark(first,`${f1(first.tvd)}`,first.tvd>(a+b)/2?-5:10);
      if(ok(last))mark(last,`${f1(last.tvd)} @ TD`,last.tvd>(a+b)/2?-5:10);
      if(ok(deep))mark(deep,`deepest ${f1(deep.tvd)}`,-5);
      if(ok(shal))mark(shal,`shallowest ${f1(shal.tvd)}`,10);
      // a few inclinations along the lateral
      const nIn=Math.max(2,Math.min(6,Math.floor((x2-x1)/120)));
      for(let k=1;k<=nIn;k++){const md=path.eob+(lat[lat.length-1].md-path.eob)*k/(nIn+1),x=P(md).x;S.push(`<text x="${x.toFixed(1)}" y="${y2-3}" font-size="7.5" fill="${grey}" text-anchor="middle">${f1(g.incAt(md))}°</text>`)}
    }
  }

  // ---- centre ----
  let cy=0;
  const C=[];const T=(x,y,t,fs,o={})=>C.push(`<text x="${x}" y="${y}" font-size="${fs}"${o.b?' font-weight="700"':''} fill="${o.fill||ink}"${o.a?` text-anchor="${o.a}"`:''}${o.ls?` letter-spacing="${o.ls}"`:''}>${t}</text>`);
  const head=(x,y,t,w)=>{T(x,y,esc(t),12,{b:1,fill:grey,ls:1.2});C.push(`<line x1="${x}" y1="${y+6}" x2="${x+w}" y2="${y+6}" stroke="#bbb" stroke-width="1"/>`)};
  // deviation
  {const x=205;head(x,118,'DEVIATION (MD)',255);
    (d.dev||[]).forEach((v,i)=>{const y=172+i*62;T(x,y,`${v.t}°`,20,{fill:grey});
      if(v.md==null)T(x+250,y,'not reached',16,{a:'end',fill:grey});
      else{T(x+228,y,m0(v.md),42,{b:1,a:'end'});T(x+233,y,'m',14,{fill:grey});if(v.near)T(x+250,y+16,`max ${f1(v.inc)}°`,10,{a:'end',fill:grey})}});
  }
  // markers
  {
    const x=490,mk=d.markers||[],n=mk.length;head(x,118,`MARKERS${d.pups?' (pup joints)':''}`,255);
    if(!n)T(x,150,'No marker joints in the tally',13,{fill:grey});
    const fs=n<=8?23:n<=11?19:16,rh=n<=8?46:n<=11?35:29.5;
    mk.slice(0,15).forEach((m,i)=>{const y=150+i*rh;T(x,y,`M${i+1}`,fs*0.62,{fill:grey,b:1});T(x+255,y,`${f2(m.top)} – ${f2(m.bot)}`,fs,{b:1,a:'end'})});
    if(n>15)T(x,150+15*rh,`+${n-15} more`,11,{fill:grey});
  }
  // crossovers + doglegs
  {
    const x=785,w=280;let y=118;head(x,y,(d.xos||[]).length>1?'CROSSOVERS':'CROSSOVER',w);y+=36;
    const xs=d.xos||[];
    if(!xs.length){T(x,y,'None in the tally',13,{fill:grey});y+=26}
    xs.slice(0,4).forEach(v=>{T(x,y,f2(v.top),32,{b:1,fill:'#b45309'});T(x+w,y,v.src==='program'?'program':'tally',10,{a:'end',fill:grey});y+=16;
      const ds=String(v.desc||'').replace(/\s+/g,' ').slice(0,48);if(ds){T(x,y,esc(ds),10,{fill:grey});y+=12}y+=22});
    /* the casing run sits with the crossover: the sizes either side of it are what the acid
       capacity and the pumpdown rate are worked out from */
    const cs=(d.tally&&d.tally.casing)||[];
    if(cs.length){
      T(x,y,'CASING',10,{b:1,fill:grey,ls:1.2});y+=15;
      cs.slice(0,4).forEach(c=>{T(x,y,`${f1(c.od)} mm · ${c.wt} kg/m`,11.5,{fill:grey});T(x+w,y,`to ${f1(c.bot)}`,12,{b:1,a:'end'});y+=16});
      y+=6;
    }
    y=Math.max(y+6,300);
    head(x,y,'WORST DOGLEGS (°/30 m)',w);y+=24;
    const worst=[...g.dl].sort((a,b)=>b.dls-a.dls).slice(0,6);
    worst.forEach(v=>{T(x,y,`${m0(v.top)}–${m0(v.bot)} m`,13,{fill:v.flag?red:ink});T(x+w,y,f1(v.dls),15,{b:1,a:'end',fill:v.flag?red:ink});y+=21});
    cy=y+4;T(x,y+4,`Red = ${f1(g.limit)} or more${flagged.length?` · ${flagged.length} stretch${flagged.length===1?'':'es'} flagged`:' · none flagged'}${g.hasAz?'':' · no azimuth in survey'}`,9.5,{fill:grey});
  }

  let otherEnd=0;
  // other depths
  {
    const x=785,rows=[],tl=d.tools||[];
    if(g.sec.kop>0)rows.push(['KOP',m0(g.sec.kop)]);
    if(g.sec.eob!=null)rows.push(['Landing',`${m0(g.sec.eob)} · ${f1(g.incAt(g.sec.eob))}°`]);
    const toes=tl.filter(t=>t.kind==='toe').sort((a,b)=>a.top-b.top);
    if(toes.length)rows.push([toes.length>1?`Toe ports (${toes.length})`:'Toe port',toes.length>1?`${f2(toes[0].top)} top`:f2(toes[0].top)]);
    /* the float collar, float shoe and landing collar all sit below the first toe port, and nothing
       down there is run, so they are left off (asked for Dec 7 2026) */
    const pg=d.plugs;if(pg.length){const s=[...pg].sort((a,b)=>a.md-b.md);rows.push(['Plugs',`${pg.length} · ${f1(s[0].md)}–${f1(s[s.length-1].md)}`])}
    rows.push(['Survey TD',m0(g.sec.td)]);
    if(d.tally&&d.tally.td)rows.push(['Tally bottom',f2(d.tally.td)]);
    const oy=Math.max(cy+34,440);head(x,oy,'OTHER',280);
    const shown=rows.slice(0,8);
    shown.forEach((r,i)=>{const y=oy+22+i*17;T(x,y,esc(r[0]),11.5,{fill:grey});T(x+280,y,esc(r[1]),12.5,{b:1,a:'end'})});
    otherEnd=oy+22+shown.length*17;
  }

  // footer
  const src=[d.files.survey&&`survey ${d.files.survey}`,d.files.tally&&`tally ${d.files.tally}`,d.files.perf&&`program ${d.files.perf}`].filter(Boolean).join(' · ');
  const foot=`Not to scale (build stretched to show the curve) · tick = plug, number = stage · red = dogleg ≥ ${f1(g.limit)}°/30 m · ${src} · Well Notes Builder v${esc(d.version||'')} · ${esc(d.date||'')}`;
  S.push(`<text x="25" y="842" font-size="8" fill="${grey}">${esc(foot.length>230?foot.slice(0,227)+'…':foot)}</text>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif">${S.join('')}${C.join('')}</svg>`;
}

function html(d){
  const title=`${d.name||'Well'} reference sheet`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>@page{size:letter landscape;margin:0}html,body{margin:0}body{background:#7a7a7a;font-family:Arial,Helvetica,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.bar{display:flex;gap:10px;align-items:center;justify-content:center;padding:10px;color:#fff;font-size:14px;flex-wrap:wrap}.bar button{font-size:16px;padding:8px 18px;border-radius:6px;border:0;background:#fff;color:#111;cursor:pointer}
.page{width:100%;max-width:11in;margin:0 auto 20px;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.4)}.page svg{display:block;width:100%;height:auto}
@media print{.bar{display:none}body{background:none}.page{width:11in;height:8.5in;max-width:none;margin:0;box-shadow:none;overflow:hidden}.page svg{width:11in;height:8.5in}}</style></head>
<body><div class="bar"><button onclick="print()">Print / Save as PDF</button><span>Letter, landscape. Choose “Save as PDF” as the printer to keep a copy.</span></div><div class="page">${svg(d)}</div>
<script>${d.noPrint?'':"addEventListener('load',()=>setTimeout(()=>print(),400))"}</script></body></html>`;
}
/* opens the sheet in a new tab and brings up Print. Must be called straight from a click. */
function open(d){
  const w=window.open('','_blank');
  if(!w)return false;
  w.document.open();w.document.write(html(d));w.document.close();
  return true;
}
return {svg,html,open};
})();
