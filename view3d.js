/* Interactive 3D well view, based on the Wellbore 3D Viewer demo. Uses three.js stored in this repo
   (three.min.js, r147), so nothing loads from a CDN. Markers, crossovers, tools and plugs come from
   the parsed files; the tube is drawn in the well colour (or by inclination / dogleg). */
window.View3D=(()=>{
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

const CSS=`
:root{color-scheme:light dark;--bg:light-dark(#ffe3dc,#1c1512);--ink:light-dark(#1a1817,#f3e9e4);--mute:light-dark(#5e504a,#b9aaa3);--teal:light-dark(#0d7680,#3fb6bf);--cl:light-dark(#990f3d,#f0628f);--xo:light-dark(#9a6a00,#f2c14e);--tool:light-dark(#6b21a8,#c49bf2);--panel:light-dark(#fff3ef,#261d19);--line:light-dark(#e6bfb3,#43342d)}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 "Libre Franklin",system-ui,"Segoe UI",Arial,sans-serif;overflow-x:clip}
.band{padding:clamp(18px,2.6vw,34px) max(4vw,16px)}
.chip{display:inline-block;font-weight:800;font-size:15px;padding:3px 12px;border-radius:4px;border:1px solid rgba(0,0,0,.35);margin-bottom:10px}
h1{font-weight:800;font-size:clamp(24px,3.2vw,38px);line-height:1.08;margin:0 0 6px;text-wrap:balance;max-width:34ch}
h2{font-size:19px;margin:0 0 8px;font-weight:800}
.meta{color:var(--mute);font-size:14px;margin:0}
.stats{display:flex;flex-wrap:wrap;gap:10px 36px;margin-top:16px}
.stats b{display:block;font-size:26px;font-weight:800;line-height:1.1;white-space:nowrap}
.stats span{font-size:13px;color:var(--mute)}
.main{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:20px;padding:0 max(4vw,16px)}
#vp{position:relative;height:min(72vh,680px);min-height:420px;background:#14100e;border-radius:6px;overflow:hidden;touch-action:none}
#vp canvas{display:block;width:100%;height:100%;cursor:grab}
#labels{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.lab{position:absolute;left:0;top:0;white-space:nowrap;font-size:13px;line-height:1.25;padding:2px 6px;border-radius:3px;margin:-24px 0 0 10px;color:#fff;background:rgba(20,16,14,.78);border-left:3px solid #fff}
.lab small{opacity:.75;margin-left:5px}
.lab.m{border-color:#f0628f}.lab.xo{border-color:#f2c14e}.lab.tool{border-color:#c49bf2}.lab.k{border-color:#cfc6c1;background:rgba(20,16,14,.55)}
.lab.p{border-color:#ffffff;background:rgba(20,16,14,.5);font-size:11px;padding:0 4px}
.lab.r{margin:-9px 0 0 -58px;background:none;border:0;color:#a8988f;font-size:12px;padding:0;width:50px;text-align:right}
.lab .st{position:absolute;left:-3px;top:100%;width:1px;background:rgba(255,255,255,.45)}
.tools{position:absolute;top:10px;left:10px;right:10px;display:flex;flex-wrap:wrap;gap:6px;pointer-events:none}
.tools>*{pointer-events:auto}
.tb{font:600 13px "Libre Franklin",system-ui,sans-serif;min-height:36px;padding:0 12px;border-radius:4px;border:1px solid #4a3c35;background:rgba(28,21,18,.85);color:#f3e9e4;cursor:pointer}
.tb[aria-pressed=true]{background:#3fb6bf;color:#10201f;border-color:#3fb6bf}
.tb:focus-visible,button:focus-visible,input:focus-visible{outline:2px solid #3fb6bf;outline-offset:2px}
#legend{position:absolute;right:10px;bottom:10px;color:#d9cdc7;font-size:12px;background:rgba(20,16,14,.8);padding:8px 10px;border-radius:4px}
#legend i{display:block;width:150px;height:8px;border-radius:2px;margin:4px 0}
#ro{position:absolute;left:10px;bottom:10px;color:#f3e9e4;font-size:13px;background:rgba(20,16,14,.88);padding:8px 12px;border-radius:4px;display:none;max-width:calc(100% - 190px)}
#ro b{display:block;font-size:14px}
#hint{position:absolute;left:12px;top:56px;color:#a8988f;font-size:12px;pointer-events:none}
aside{background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:16px;display:flex;flex-direction:column;gap:12px;max-height:min(72vh,680px);min-height:420px}
.seg{display:flex;gap:0;border:1px solid var(--line);border-radius:4px;overflow:hidden;width:max-content}
.seg button{font:600 13px "Libre Franklin",system-ui,sans-serif;min-height:36px;padding:0 11px;border:0;background:transparent;color:var(--ink);cursor:pointer}
.seg button[aria-pressed=true]{background:var(--teal);color:#fff}
.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;font-size:13px;color:var(--mute)}
.row label{display:flex;gap:4px;align-items:center;cursor:pointer}
.tw{overflow:auto;flex:1;border-top:1px solid var(--line)}
table{border-collapse:collapse;width:100%;font-size:13px}
th{text-align:left;font-weight:600;color:var(--mute);padding:6px 4px;position:sticky;top:0;background:var(--panel)}
td{padding:4px;border-bottom:1px solid var(--line);vertical-align:middle}
td.num,th.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.ty{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px}
.ic{min-width:36px;min-height:32px;border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:3px;cursor:pointer;font:600 13px "Libre Franklin",system-ui,sans-serif}
.note{font-size:13px;color:var(--mute);margin:0}
.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
.fig{position:relative;min-height:340px;background:var(--panel);border:1px solid var(--line);border-radius:6px}
.fig>svg{position:absolute;inset:0;width:100%;height:100%}
svg text{font:12px "Libre Franklin",system-ui,sans-serif;fill:var(--mute)}
svg .lt{fill:var(--ink);font-weight:600}
.src{font-size:13px;color:var(--mute);max-width:90ch}
@media(max-width:980px){.main{grid-template-columns:minmax(0,1fr)}aside{max-height:none}.two{grid-template-columns:minmax(0,1fr)}}
@media(max-width:600px){#hint{display:none}#vp{height:62vh;min-height:380px}#ro{max-width:calc(100% - 20px);bottom:70px}.stats b{font-size:21px}}`;

/* ---- runs inside the new tab (needs THREE) ---- */
function runtime(D){
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const FT=3.28084,R=Math.PI/180,VSD=D.vsd;
let U="m",CM="well";
const L=m=>U==="ft"?m*FT:m;
const f=(m,d=1)=>L(m).toLocaleString(undefined,{minimumFractionDigits:d,maximumFractionDigits:d});
const uu=()=>U==="ft"?"ft":"m";
// positions from the app (minimum curvature), plus dogleg severity from the app's merged stations
const P=D.st.map(a=>({md:a[0],inc:a[1],azi:a[2]??0,tvd:a[3],ns:a[4],ew:a[5]}));
const dlsAt=md=>{for(const x of D.dl)if(md>=x[0]&&md<=x[1])return x[2];return 0};
P.forEach(p=>{p.vs=p.ns*Math.cos(VSD*R)+p.ew*Math.sin(VSD*R);p.dls=dlsAt(p.md)});
const TD=P[P.length-1].md;
function at(md){md=Math.max(0,Math.min(TD,md));let lo=0,hi=P.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(P[m].md<=md)lo=m;else hi=m}
const a=P[lo],b=P[hi],u=b.md>a.md?(md-a.md)/(b.md-a.md):0,l=(x,y)=>x+(y-x)*u,da=((b.azi-a.azi+540)%360)-180;
return{md,tvd:l(a.tvd,b.tvd),ns:l(a.ns,b.ns),ew:l(a.ew,b.ew),inc:l(a.inc,b.inc),azi:(a.azi+da*u+360)%360,dls:dlsAt(md),vs:l(a.vs,b.vs)}}
const W3=p=>new THREE.Vector3(p.ew,-p.tvd,-p.ns);
const KEY=[D.kop>0?["KOP",D.kop]:null,D.eob!=null?["Heel",D.eob]:null,["TD",TD]].filter(Boolean);
const ANN=D.ann;

// header
const heel=D.eob!=null?at(D.eob):null,toe=at(TD),maxT=P.reduce((a,p)=>p.tvd>a.tvd?p:a);
const maxD=D.dl.reduce((a,x)=>!a||x[2]>a[2]?x:a,null);
function head(){
  if(heel){const dz=heel.tvd-toe.tvd;$("ttl").textContent=`Lateral runs ${f(TD-heel.md,0)} ${uu()} heel to toe and finishes ${f(Math.abs(dz),0)} ${uu()} ${dz>=0?"shallower":"deeper"} than the heel`}
  else $("ttl").textContent=`Well reaches ${Math.max(...P.map(p=>p.inc)).toFixed(1)}° and ${f(TD,0)} ${uu()} MD`;
  $("meta").textContent=[D.uwi&&`UWI ${D.uwi}`,D.company,D.prov,`VS direction ${VSD.toFixed(1)}°`].filter(Boolean).join(" · ");
  const s=[[f(TD,0)+" "+uu(),"total depth (MD)"+(TD>D.surveyTD+1?", tally":"")],[f(maxT.tvd,1)+" "+uu(),"deepest TVD, at "+f(maxT.md,0)+" MD"]];
  if(heel)s.push([f(Math.abs(heel.tvd-toe.tvd),1)+" "+uu()+(heel.tvd>=toe.tvd?" up":" down"),"toe vs heel TVD"]);
  if(maxD)s.push([maxD[2].toFixed(2)+"°/30 m","max dogleg, at "+f(maxD[0],0)+" MD"]);
  s.push([f(Math.hypot(toe.ns,toe.ew),0)+" "+uu(),"toe from wellhead, plan"]);
  $("stats").innerHTML=s.map(x=>`<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join("");
  $("src").textContent=`Survey: ${D.files.survey||"directional survey"}, ${D.nSurvey} stations${D.hasAz?"":" (no azimuth: drawn in one plane)"}, positions by minimum curvature${TD>D.surveyTD+1?`; drawn straight on past the last station (${f(D.surveyTD,0)} ${uu()}) to the bottom of the tally`:""}. Markers, crossovers and tools: ${D.files.tally||"no tally loaded"}${D.pups?" (no flag joints, so pup joints under 8 m are used as markers)":""}. Plugs: ${D.files.perf||"no program loaded"}. Doglegs from stations at least 5 m apart.`;
}

// three
const vp=$("vp"),lab=$("labels");let ren;
try{ren=new THREE.WebGLRenderer({antialias:true});ren.setPixelRatio(Math.min(2,devicePixelRatio));vp.prepend(ren.domElement)}catch(e){vp.insertAdjacentHTML("beforeend",'<p style="color:#fff;padding:60px 20px">This computer could not start 3D graphics. The plan view and profile below still work.</p>')}
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(40,1,5,200000);
scene.add(new THREE.HemisphereLight(0xffffff,0x332622,0.95));const dlt=new THREE.DirectionalLight(0xffffff,0.7);dlt.position.set(1,2,1.5);scene.add(dlt);
const bb=new THREE.Box3();P.forEach(p=>bb.expandByPoint(W3(p)));bb.expandByPoint(new THREE.Vector3(0,0,0));
const C=bb.getCenter(new THREE.Vector3()),SZ=bb.getSize(new THREE.Vector3()),DIAG=SZ.length();
const GS=DIAG>12000?1000:500;
{const g=Math.ceil(Math.max(SZ.x,SZ.z)/GS+2)*GS,gr=new THREE.GridHelper(g,g/GS,0x6a5850,0x3a2f2b);gr.position.set(C.x,0,C.z);scene.add(gr);
const pl=new THREE.Mesh(new THREE.PlaneGeometry(g,g),new THREE.MeshBasicMaterial({color:0x2a201c,transparent:true,opacity:.45,side:THREE.DoubleSide,depthWrite:false}));pl.rotation.x=-Math.PI/2;pl.position.set(C.x,-1,C.z);scene.add(pl);
const sh=new THREE.Line(new THREE.BufferGeometry().setFromPoints(P.map(p=>new THREE.Vector3(p.ew,0.5,-p.ns))),new THREE.LineDashedMaterial({color:0x8d7b72,dashSize:60,gapSize:40}));sh.computeLineDistances();scene.add(sh);
const pad=new THREE.Mesh(new THREE.BoxGeometry(90,6,90),new THREE.MeshStandardMaterial({color:0xcfc6c1}));pad.position.y=3;scene.add(pad);}
const LB=[];
function mkLab(cls,html,pos,avoid=true){const el=document.createElement("div");el.className="lab "+cls;el.innerHTML=html;lab.appendChild(el);const o={el,pos,avoid,w:0};LB.push(o);return o}
{const rx=-Math.max(450,SZ.x*0.06),deep=Math.ceil(maxT.tvd/GS)*GS,pts=[new THREE.Vector3(rx,0,0),new THREE.Vector3(rx,-deep,0)];
for(let d=GS;d<=deep;d+=GS)pts.push(new THREE.Vector3(rx,-d,0),new THREE.Vector3(rx-60,-d,0));
scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0x7a6a62})));
for(let d=GS;d<=deep;d+=GS){const o=mkLab("r","",new THREE.Vector3(rx-60,-d,0),false);o.d=d}}
mkLab("k","Wellhead",new THREE.Vector3(0,40,0));
KEY.forEach(k=>{const p=at(k[1]);const o=mkLab("k","",W3(p));o.key=k;const s=new THREE.Mesh(new THREE.SphereGeometry(18,16,12),new THREE.MeshStandardMaterial({color:0xe8e0dc}));s.position.copy(W3(p));scene.add(s)});
class WellCurve extends THREE.Curve{getPoint(t,o=new THREE.Vector3()){const p=at(t*TD);return o.set(p.ew,-p.tvd,-p.ns)}}
WellCurve.prototype.getPointAt=WellCurve.prototype.getPoint;WellCurve.prototype.getTangentAt=WellCurve.prototype.getTangent;
const SEG=Math.min(3000,Math.max(800,Math.round(TD/4))),RAD=10,curve=new WellCurve(),tgeo=new THREE.TubeGeometry(curve,SEG,14,RAD,false);
const tube=new THREE.Mesh(tgeo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.1}));scene.add(tube);
const STOPS={inc:[[0,"#8f9ea4"],[30,"#7fb3a8"],[60,"#e8a33d"],[90,"#3fb6bf"],[95,"#2b8fd6"]],dls:[[0,"#3fb6bf"],[2,"#9ad1a0"],[4,"#e8a33d"],[6,"#f0628f"]]};
function ramp(v,st){if(v<=st[0][0])return new THREE.Color(st[0][1]);for(let i=1;i<st.length;i++)if(v<=st[i][0]){const u=(v-st[i-1][0])/(st[i][0]-st[i-1][0]);return new THREE.Color(st[i-1][1]).lerp(new THREE.Color(st[i][1]),u)}return new THREE.Color(st[st.length-1][1])}
const WC=new THREE.Color(D.col.bg),RED=new THREE.Color("#e0102f");
function paint(){const n=tgeo.attributes.position.count,col=new Float32Array(n*3);
for(let i=0;i<=SEG;i++){const p=at(i/SEG*TD),c=CM==="well"?(p.dls>0&&Math.round(p.dls*10)/10>=D.limit?RED:WC):ramp(CM==="inc"?p.inc:p.dls,STOPS[CM]);for(let j=0;j<=RAD;j++){const k=(i*(RAD+1)+j)*3;col[k]=c.r;col[k+1]=c.g;col[k+2]=c.b}}
tgeo.setAttribute("color",new THREE.BufferAttribute(col,3));tube.material.needsUpdate=true;
if(CM==="well"){$("lgT").textContent=`${D.col.name} well`;$("lgBar").style.background=`linear-gradient(90deg,${D.col.bg} 0 70%,#e0102f 70% 100%)`;$("lgS").innerHTML=`<span></span><span>red = dogleg ≥ ${D.limit.toFixed(1)}°/30 m</span>`}
else{const st=STOPS[CM];$("lgT").textContent=CM==="inc"?"Inclination":"Dogleg severity";$("lgBar").style.background=`linear-gradient(90deg,${st.map(s=>s[1]).join(",")})`;
$("lgS").innerHTML=CM==="inc"?"<span>0°</span><span>45°</span><span>90°+</span>":"<span>0</span><span>3</span><span>6°/30 m+</span>"}dirty=1}
const AG=new THREE.Group(),PG=new THREE.Group();scene.add(AG);scene.add(PG);
const MAT={m:new THREE.MeshStandardMaterial({color:0xf0628f}),xo:new THREE.MeshStandardMaterial({color:0xf2c14e}),tool:new THREE.MeshStandardMaterial({color:0xc49bf2}),p:new THREE.MeshStandardMaterial({color:0xffffff})};
const SHOW={labels:true,plugs:true,pnum:false};
function build3D(){AG.clear();PG.clear();for(let i=LB.length-1;i>=0;i--)if(LB[i].ann||LB[i].plug){LB[i].el.remove();LB.splice(i,1)}
ANN.forEach(a=>{const p=at(a.md),pos=W3(p),tan=curve.getTangent(Math.min(1,a.md/TD)).normalize();
const g=a.t==="xo"?new THREE.CylinderGeometry(30,30,70,24):a.t==="tool"?new THREE.CylinderGeometry(22,22,28,20):new THREE.CylinderGeometry(24,24,Math.max(36,a.len||0),24),m=new THREE.Mesh(g,MAT[a.t]);
m.position.copy(a.t==="m"&&a.len?W3(at(a.md+a.len/2)):pos);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),tan);AG.add(m);
if(SHOW.labels){const o=mkLab(a.t,"",pos);o.ann=a}});
if(SHOW.plugs){const every=D.plugs.length>60?10:5;
D.plugs.forEach((s,i)=>{const p=at(s.md),tan=curve.getTangent(Math.min(1,s.md/TD)).normalize(),m=new THREE.Mesh(new THREE.CylinderGeometry(19,19,5,20),MAT.p);m.position.copy(W3(p));m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),tan);PG.add(m);
if(SHOW.pnum&&(s.n%every===0||i===0||i===D.plugs.length-1)){const o=mkLab("p","",W3(p));o.plug=s}})}
relabel();dirty=1}
function relabel(){LB.forEach(o=>{if(o.ann)o.el.innerHTML=`${esc(o.ann.n)}<small>${f(o.ann.md,2)} ${uu()}</small>`;else if(o.plug)o.el.textContent=`Stage ${o.plug.n}`;else if(o.key)o.el.innerHTML=`${o.key[0]}<small>${f(o.key[1],0)} ${uu()}</small>`;else if(o.d)o.el.textContent=f(o.d,0)+" "+uu();o.w=0});dirty=1}
const probe=new THREE.Mesh(new THREE.SphereGeometry(22,16,12),new THREE.MeshBasicMaterial({color:0xffffff}));probe.visible=false;scene.add(probe);

// camera
const O={t:C.clone(),r:DIAG*1.05,th:Math.PI-(VSD+125)*R,ph:1.12};let dirty=1,anim=null;
const RM=matchMedia("(prefers-reduced-motion: reduce)").matches;
function camSet(){const s=Math.sin(O.ph);cam.position.set(O.t.x+O.r*s*Math.sin(O.th),O.t.y+O.r*Math.cos(O.ph),O.t.z+O.r*s*Math.cos(O.th));cam.lookAt(O.t)}
function fly(to,dur=700){const fr={t:O.t.clone(),r:O.r,th:O.th,ph:O.ph};let dth=((to.th??O.th)-fr.th)%(2*Math.PI);if(dth>Math.PI)dth-=2*Math.PI;if(dth<-Math.PI)dth+=2*Math.PI;
const go={t:to.t||O.t.clone(),r:to.r||O.r,th:fr.th+dth,ph:to.ph??O.ph};if(RM)dur=1;anim={fr,go,s:performance.now(),dur}}
function step(now){const u=Math.min(1,(now-anim.s)/anim.dur),e=u<.5?2*u*u:1-(-2*u+2)**2/2;O.t.lerpVectors(anim.fr.t,anim.go.t,e);O.r=anim.fr.r+(anim.go.r-anim.fr.r)*e;O.th=anim.fr.th+(anim.go.th-anim.fr.th)*e;O.ph=anim.fr.ph+(anim.go.ph-anim.fr.ph)*e;if(u>=1)anim=null;dirty=1}
const VIEWS={iso:()=>({t:C.clone(),r:DIAG*1.05,th:Math.PI-(VSD+125)*R,ph:1.12}),fit:()=>({t:C.clone(),r:DIAG*1.05}),top:()=>({t:C.clone(),r:DIAG*1.25,th:0,ph:0.01}),side:()=>({t:C.clone(),r:DIAG*1.0,th:Math.PI-(VSD+90)*R,ph:Math.PI/2}),
lat:()=>{if(!heel)return VIEWS.side();const h=W3(heel),t=W3(toe);return{t:h.clone().lerp(t,.5),r:Math.max(800,h.distanceTo(t)*0.95),th:Math.PI-(VSD+90)*R,ph:1.35}}};
if(!heel)document.querySelector('.tb[data-v=lat]').remove();
document.querySelectorAll(".tb").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tb").forEach(x=>x.setAttribute("aria-pressed",x===b&&b.dataset.v!=="fit"));fly(VIEWS[b.dataset.v]())});
const cvs=ren?ren.domElement:null,ptr=new Map();let down=null,moved=0,pinch=0;
if(cvs){
cvs.addEventListener("pointerdown",e=>{cvs.setPointerCapture(e.pointerId);ptr.set(e.pointerId,{x:e.clientX,y:e.clientY});down={b:e.button,sh:e.shiftKey};moved=0;pinch=0;anim=null;cvs.style.cursor="grabbing"});
cvs.addEventListener("pointermove",e=>{const p=ptr.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;moved+=Math.abs(dx)+Math.abs(dy);
if(ptr.size===2){const [a,b]=[...ptr.values()],d=Math.hypot(a.x-b.x,a.y-b.y);if(pinch)O.r=Math.max(150,Math.min(DIAG*4,O.r*pinch/d));pinch=d;pan(dx/2,dy/2)}
else if(down.b===2||down.sh)pan(dx,dy);else{O.th-=dx*.006;O.ph=Math.max(.01,Math.min(Math.PI-.01,O.ph-dy*.006))}dirty=1});
const up=e=>{ptr.delete(e.pointerId);pinch=0;cvs.style.cursor="grab";if(!ptr.size&&moved<6&&e.type==="pointerup")pick(e)};
cvs.addEventListener("pointerup",up);cvs.addEventListener("pointercancel",up);cvs.addEventListener("contextmenu",e=>e.preventDefault());
cvs.addEventListener("wheel",e=>{e.preventDefault();O.r=Math.max(150,Math.min(DIAG*4,O.r*Math.exp(e.deltaY*.0012)));dirty=1},{passive:false});}
function pan(dx,dy){cam.updateMatrix();const k=O.r*.0011,rx=new THREE.Vector3().setFromMatrixColumn(cam.matrix,0),uy=new THREE.Vector3().setFromMatrixColumn(cam.matrix,1);O.t.addScaledVector(rx,-dx*k).addScaledVector(uy,dy*k)}
const rc=new THREE.Raycaster();
function pick(e){const r=cvs.getBoundingClientRect(),v=new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);rc.setFromCamera(v,cam);
const hit=rc.intersectObjects([tube,...AG.children,...PG.children])[0];if(!hit){probe.visible=false;$("ro").style.display="none";dirty=1;return}
let best=0,bd=Infinity;P.forEach((p,i)=>{const d=W3(p).distanceToSquared(hit.point);if(d<bd){bd=d;best=i}});
let a=Math.max(0,best-1),b=Math.min(P.length-1,best+1),lo=P[a].md,hi=P[b].md;for(let k=0;k<30;k++){const m1=lo+(hi-lo)/3,m2=hi-(hi-lo)/3;if(W3(at(m1)).distanceToSquared(hit.point)<W3(at(m2)).distanceToSquared(hit.point))hi=m2;else lo=m1}
show(at((lo+hi)/2),"Clicked point")}
function nearBy(md){const out=[];ANN.forEach(a=>{if(md>=a.md-4&&md<=a.md+(a.len||0)+4)out.push(a.n)});
const pl=D.plugs.reduce((a,b)=>!a||Math.abs(b.md-md)<Math.abs(a.md-md)?b:a,null);if(pl&&Math.abs(pl.md-md)<15)out.push(`Stage ${pl.n} plug ${f(pl.md,1)} ${uu()}`);return out}
function show(p,title){probe.position.copy(W3(p));probe.visible=true;const ro=$("ro");ro.style.display="block";const nb=nearBy(p.md);
ro.innerHTML=`<b>${esc(title)}</b>MD ${f(p.md)} ${uu()} · TVD ${f(p.tvd)} ${uu()}<br>Inc ${p.inc.toFixed(2)}°${D.hasAz?` · Azi ${p.azi.toFixed(2)}°`:""} · ${f(TD-p.md,0)} ${uu()} above TD${p.md>D.surveyTD+0.5?" · past survey TD":""}${nb.length?`<br>Near: ${esc(nb.join(" · "))}`:""}`;dirty=1}

// labels
const tv=new THREE.Vector3();
function placeLabels(){const w=vp.clientWidth,h=vp.clientHeight,list=[];
LB.forEach(o=>{tv.copy(o.pos).project(cam);if(tv.z>1||tv.x<-1.2||tv.x>1.2||tv.y<-1.2||tv.y>1.2){o.el.style.display="none";return}o.el.style.display="";o.x=(tv.x+1)/2*w;o.y=(1-tv.y)/2*h;if(!o.w)o.w=o.el.offsetWidth+12;list.push(o)});
const placed=[];list.sort((a,b)=>b.y-a.y).forEach(o=>{let ly=o.y;if(o.avoid){let hit=true,n=0;while(hit&&n<40){hit=false;for(const q of placed)if(Math.abs(q.ly-ly)<21&&o.x<q.x+q.w&&q.x<o.x+o.w){ly=q.ly-21;hit=true}n++}placed.push({x:o.x,w:o.w,ly})}
o.el.style.transform=`translate(${o.x.toFixed(1)}px,${ly.toFixed(1)}px)`;let st=o.el.querySelector(".st");if(ly<o.y-1&&o.avoid){if(!st){st=document.createElement("i");st.className="st";o.el.appendChild(st)}st.style.height=(o.y-ly)+"px"}else if(st)st.remove()})}
function size(){if(!ren)return;const w=vp.clientWidth,h=vp.clientHeight;ren.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();dirty=1}
new ResizeObserver(size).observe(vp);
function loop(now){requestAnimationFrame(loop);if(anim)step(now);if(!dirty||!ren)return;dirty=0;camSet();ren.render(scene,cam);placeLabels()}

// table (from the files; Go flies to it)
const TC={m:"var(--cl)",xo:"var(--xo)",tool:"var(--tool)"};
const tb=$("tb");
function table(){tb.innerHTML=ANN.map((a,i)=>{const p=at(a.md);return`<tr data-i="${i}"><td><span class="ty" style="background:${TC[a.t]}"></span>${esc(a.n)}</td><td class="num">${f(a.md,2)}</td><td class="num">${f(p.tvd)}</td><td class="num">${p.inc.toFixed(1)}°</td><td><button class="ic" data-a="go" aria-label="Show on well">Go</button></td></tr>`}).join("")||`<tr><td colspan="5" class="note" style="padding:14px 4px">No markers, crossovers or tools. Load the casing tally in the app.</td></tr>`;
$("thMD").textContent=`MD (${uu()})`;$("thTVD").textContent=`TVD (${uu()})`;
const pl=(n,w)=>`${n} ${w}${n===1?"":"s"}`;$("cnt").textContent=[pl(ANN.filter(a=>a.t==="m").length,"marker"),pl(ANN.filter(a=>a.t==="xo").length,"crossover"),pl(ANN.filter(a=>a.t==="tool").length,"tool"),pl(D.plugs.length,"plug")].join(" · ")}
tb.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const a=ANN[+b.closest("tr").dataset.i];const p=at(a.md);fly({t:W3(p),r:Math.min(O.r,1400)});show(p,a.n)});
$("uSeg").onclick=e=>{const b=e.target.closest("button");if(!b)return;U=b.dataset.u;$("uSeg").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));head();table();relabel();draw2D();$("ro").style.display="none";probe.visible=false};
$("cSeg").onclick=e=>{const b=e.target.closest("button");if(!b)return;CM=b.dataset.c;$("cSeg").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));paint()};
document.querySelectorAll("[data-show]").forEach(c=>c.onchange=()=>{SHOW[c.dataset.show]=c.checked;build3D();draw2D()});

// 2D
function draw2D(){drawPlan();drawProf()}
function nice(span,n){const r=span/n,p=10**Math.floor(Math.log10(r)),m=r/p;return(m<1.5?1:m<3.5?2:m<7.5?5:10)*p}
function drawPlan(){const s=$("plan"),W=s.clientWidth,H=s.clientHeight;if(!W)return;const pd=W<520?22:36;
const xs=P.map(p=>p.ew),ys=P.map(p=>p.ns);let x0=Math.min(0,...xs),x1=Math.max(0,...xs),y0=Math.min(0,...ys),y1=Math.max(0,...ys);
if(x1-x0<50){x0-=100;x1+=100}if(y1-y0<50){y0-=100;y1+=100}
const k=Math.min((W-2*pd)/(x1-x0),(H-2*pd)/(y1-y0)),ox=(W-(x1-x0)*k)/2,oy=(H-(y1-y0)*k)/2,X=e=>ox+(e-x0)*k,Y=n=>H-oy-(n-y0)*k;
const path=P.map(p=>X(p.ew).toFixed(1)+","+Y(p.ns).toFixed(1)).join(" ");
let g="";const step=nice(Math.max(x1-x0,y1-y0),8);for(let e=Math.ceil(x0/step)*step;e<=x1;e+=step)g+=`<line x1="${X(e)}" x2="${X(e)}" y1="0" y2="${H}" stroke="var(--line)"/>`;for(let n=Math.ceil(y0/step)*step;n<=y1;n+=step)g+=`<line y1="${Y(n)}" y2="${Y(n)}" x1="0" x2="${W}" stroke="var(--line)"/>`;
g+=`<polyline fill="none" stroke="#1a1817" stroke-opacity=".35" stroke-width="6" points="${path}"/><polyline fill="none" stroke="${D.col.bg}" stroke-width="3.5" points="${path}"/>`;
g+=`<rect x="${X(0)-5}" y="${Y(0)-5}" width="10" height="10" fill="var(--ink)"/><text class="lt" x="${X(0)+9}" y="${Y(0)-8}">Wellhead</text>`;
const pts=[];KEY.filter(kk=>kk[0]!=="KOP").forEach(kk=>{const p=at(kk[1]);pts.push({x:X(p.ew),y:Y(p.ns),t:kk[0],c:"var(--ink)",k:1})});
ANN.filter(a=>a.t!=="tool").forEach(a=>{const p=at(a.md);pts.push({x:X(p.ew),y:Y(p.ns),t:a.n,c:TC[a.t]})});
const pl=[];pts.sort((a,b)=>a.y-b.y).forEach(o=>{let ly=o.y-8;const w=o.t.length*6.6;for(const q of pl)if(Math.abs(q.y-ly)<15&&o.x<q.x+q.w&&q.x<o.x+w)ly=q.y+15;pl.push({x:o.x,y:ly,w});
g+=`<circle cx="${o.x}" cy="${o.y}" r="${o.k?4:5.5}" fill="${o.c}" stroke="var(--panel)" stroke-width="1.5"/>`;if(W>=420||!o.k)g+=`<text class="lt" x="${Math.min(o.x+9,W-w-4)}" y="${ly}">${esc(o.t)}</text>`});
const sb=nice((W-2*pd)/k,4);g+=`<line x1="${pd}" x2="${pd+sb*k}" y1="${H-14}" y2="${H-14}" stroke="var(--ink)" stroke-width="2"/><text x="${pd}" y="${H-20}">${f(sb,0)} ${uu()}</text>`;
g+=`<path d="M${W-24} ${pd+18}l-7 6h14z" fill="var(--ink)"/><line x1="${W-24}" x2="${W-24}" y1="${pd+22}" y2="${pd+40}" stroke="var(--ink)" stroke-width="2"/><text class="lt" x="${W-28}" y="${pd+12}">N</text>`;
s.innerHTML=g}
function drawProf(){const s=$("prof"),W=s.clientWidth,H=s.clientHeight;if(!W)return;const narrow=W<520,l=narrow?44:62,r=14,t=narrow?40:58,b=30;
const m0=heel?Math.max(D.kop||0,heel.md-250):Math.max(0,D.kop||0),lat=P.filter(p=>p.md>=m0);if(lat.length<2){s.innerHTML="";return}
let v0=Math.min(...lat.map(p=>p.tvd)),v1=Math.max(...lat.map(p=>p.tvd));const padv=Math.max(4,(v1-v0)*0.06);v0-=padv;v1+=padv;
const X=m=>l+(m-m0)/(TD-m0)*(W-l-r),Y=v=>t+(v-v0)/(v1-v0)*(H-t-b);let g="";
const dv=nice(L(v1-v0),5);for(let v=Math.ceil(L(v0)/dv)*dv;v<=L(v1);v+=dv){const y=Y(U==="ft"?v/FT:v);g+=`<line x1="${l}" x2="${W-r}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${l-6}" y="${y+4}" text-anchor="end">${v.toLocaleString()}</text>`}
const dm=nice(L(TD-m0),narrow?3:6);for(let m=Math.ceil(L(m0)/dm)*dm;m<=L(TD);m+=dm){const x=X(U==="ft"?m/FT:m);if(x>W-r-70)continue;g+=`<text x="${x}" y="${H-10}" text-anchor="middle">${m.toLocaleString()}</text>`}
g+=`<text x="${l}" y="14">TVD (${uu()}), deeper is lower</text><text x="${W-r}" y="${H-10}" text-anchor="end" class="lt">MD (${uu()})</text>`;
if(SHOW.plugs)D.plugs.forEach(p=>{if(p.md<m0)return;const x=X(p.md);g+=`<line x1="${x}" x2="${x}" y1="${H-b-6}" y2="${H-b}" stroke="var(--mute)"/>`});
const an=ANN.filter(a=>a.t!=="tool"&&a.md>=m0).sort((a,b)=>a.md-b.md);let last=-1e9,row=0;
an.forEach(a=>{const x=X(a.md),p=at(a.md);row=x-last<(narrow?60:110)?1-row:0;last=x;const c=TC[a.t];
g+=`<line x1="${x}" x2="${x}" y1="${t-4-row*14}" y2="${Y(p.tvd)}" stroke="${c}" stroke-dasharray="3 3"/><circle cx="${x}" cy="${Y(p.tvd)}" r="4.5" fill="${c}"/><text class="lt" x="${x}" y="${t-8-row*14}" text-anchor="middle">${esc(narrow?a.n.replace(/^Marker\s*/i,"M"):a.n)}</text>`});
const lp=lat.map(p=>X(p.md).toFixed(1)+","+Y(p.tvd).toFixed(1)).join(" ");
g+=`<polyline fill="none" stroke="#1a1817" stroke-opacity=".35" stroke-width="5" points="${lp}"/><polyline fill="none" stroke="${D.col.bg}" stroke-width="2.8" points="${lp}"/>`;
[heel?["Heel",heel.md]:null,["TD",TD]].filter(Boolean).forEach(k=>{const p=at(k[1]);g+=`<circle cx="${X(k[1])}" cy="${Y(p.tvd)}" r="4" fill="var(--ink)"/><text class="lt" x="${X(k[1])+(k[0]==="TD"?-6:6)}" y="${Y(p.tvd)+16}" text-anchor="${k[0]==="TD"?"end":"start"}">${k[0]}</text>`});
s.innerHTML=g;const ex=((H-t-b)/(v1-v0))/((W-l-r)/(TD-m0));$("exag").textContent=`From ${f(m0,0)} ${uu()} MD to TD${SHOW.plugs&&D.plugs.length?", plugs ticked along the bottom":""}. Depth is stretched about ${Math.max(1,Math.round(ex))}× so the ups and downs show.`}
const ro2=new ResizeObserver(draw2D);ro2.observe($("plan"));ro2.observe($("prof"));

head();table();paint();build3D();draw2D();size();requestAnimationFrame(loop);
}

function html(d){
  const g=d.geo,st=g.st,last=st[st.length-1];
  const tdDraw=Math.max(last.md,d.tally&&d.tally.td||0,...d.plugs.map(p=>p.md),...(d.tools||[]).map(t=>t.bot||t.top),...(d.xos||[]).map(x=>x.bot||x.top),...(d.markers||[]).map(m=>m.bot));
  const rows=st.map(s=>[+s.md.toFixed(2),+s.inc.toFixed(3),s.az==null?null:+s.az.toFixed(3),+s.tvd.toFixed(3),+s.n.toFixed(3),+s.e.toFixed(3)]);
  if(tdDraw>last.md+0.5){   // carry straight on past the last survey station (tally / plugs deeper than the survey)
    const dd=tdDraw-last.md,i=last.inc*Math.PI/180,a=(last.az||0)*Math.PI/180;
    rows.push([+tdDraw.toFixed(2),+last.inc.toFixed(3),last.az==null?null:+last.az.toFixed(3),+(last.tvd+dd*Math.cos(i)).toFixed(3),+(last.n+dd*Math.sin(i)*Math.cos(a)).toFixed(3),+(last.e+dd*Math.sin(i)*Math.sin(a)).toFixed(3)]);
  }
  const vsd=(Math.atan2(last.e,last.n)*180/Math.PI+360)%360;
  const xoName=x=>{if(x.src==='program')return 'X/O (program)';const s=String(x.desc||'').replace(/^\s*(crossover|x\s*\/?\s*o)\b\s*/i,'').trim();return s&&s.length<26?`X/O ${s}`:'X/O'};
  const ann=[
    ...(d.markers||[]).map((m,i)=>({t:'m',n:`Marker ${i+1}`,md:m.top,len:+(m.bot-m.top).toFixed(2)})),
    ...(d.xos||[]).map(x=>({t:'xo',n:xoName(x),md:x.top})),
    ...(d.tools||[]).filter(t=>t.top>=30).map(t=>({t:'tool',n:t.label,md:t.top}))
  ].sort((a,b)=>a.md-b.md);
  const D={st:rows,surveyTD:last.md,nSurvey:(d.survey&&d.survey.n)||st.length,hasAz:g.hasAz,kop:g.sec.kop,eob:g.sec.eob,vsd:+vsd.toFixed(2),
    dl:g.dl.map(x=>[x.top,x.bot,+x.dls.toFixed(3)]),limit:g.limit,col:d.colour,ann,plugs:[...d.plugs].sort((a,b)=>a.md-b.md),
    uwi:d.uwi,company:d.company,prov:d.province,files:d.files,pups:!!d.pups};
  const json=JSON.stringify(D).replace(/</g,'\\u003c');
  const lib=d.threeCode?`<script>${d.threeCode.replace(/<\/script/gi,'<\\/script')}</script>`:`<script src="${esc(d.threeUrl||'three.min.js')}"></script>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(`${d.name||'Well'} 3D`)}</title><style>${CSS}</style></head><body>
<header class="band"><span class="chip" style="background:${d.colour.bg};color:${d.colour.fg}">${esc(d.name||'Well')}</span>
<h1 id="ttl"></h1><p class="meta" id="meta"></p><div class="stats" id="stats"></div></header>
<div class="main"><div id="vp"><div id="labels"></div>
<div class="tools"><button class="tb" data-v="iso" aria-pressed="true">3D</button><button class="tb" data-v="top" aria-pressed="false">Plan view</button><button class="tb" data-v="side" aria-pressed="false">Section view</button><button class="tb" data-v="lat" aria-pressed="false">Lateral</button><button class="tb" data-v="fit" aria-pressed="false">Fit</button></div>
<div id="hint">Drag to turn · right-drag or Shift-drag to move · scroll or pinch to zoom · click the well to read depth</div>
<div id="ro"></div><div id="legend"><span id="lgT"></span><i id="lgBar"></i><span id="lgS" style="display:flex;justify-content:space-between;gap:8px"></span></div></div>
<aside><div class="row"><div class="seg" id="uSeg"><button data-u="m" aria-pressed="true">Metres</button><button data-u="ft" aria-pressed="false">Feet</button></div>
<div class="seg" id="cSeg"><button data-c="well" aria-pressed="true">Well colour</button><button data-c="inc" aria-pressed="false">Inclination</button><button data-c="dls" aria-pressed="false">Dogleg</button></div></div>
<div class="row"><label><input type="checkbox" data-show="labels" checked>Labels</label><label><input type="checkbox" data-show="plugs" checked>Plugs</label><label><input type="checkbox" data-show="pnum">Stage numbers</label></div>
<div><h2>Markers, crossovers and tools</h2><p class="note" id="cnt"></p></div>
<div class="tw"><table><thead><tr><th>Name</th><th class="num" id="thMD">MD (m)</th><th class="num" id="thTVD">TVD</th><th class="num">Inc</th><th></th></tr></thead><tbody id="tb"></tbody></table></div></aside></div>
<section class="band two"><div><h2>Plan view</h2><div class="fig"><svg id="plan" role="img" aria-label="Plan view of the well path"></svg></div></div>
<div><h2>Lateral TVD profile</h2><div class="fig"><svg id="prof" role="img" aria-label="True vertical depth along the lateral"></svg></div><p class="note" id="exag"></p></div></section>
<section class="band" style="padding-top:0"><p class="src" id="src"></p></section>
${lib}
<script>if(window.THREE){(${runtime.toString()})(${json})}else{document.getElementById('vp').insertAdjacentHTML('beforeend','<p style="color:#fff;padding:60px 20px">Couldn’t load the 3D library (three.min.js). Open the app once while online, then try again.</p>')}</script></body></html>`;
}
/* three.js (stored in the repo, kept by the offline cache) is read once and written into the page,
   so the new tab never has to load a file of its own */
let lib=null;
function load(){if(!lib)lib=fetch('three.min.js').then(r=>{if(!r.ok)throw new Error('three.min.js '+r.status);return r.text()}).catch(e=>{lib=null;throw e});return lib}
function open(d){
  const w=window.open('','_blank');if(!w)return false;   // opened straight from the click, filled in a moment later
  w.document.write('<!DOCTYPE html><title>3D view</title><p style="font:16px Arial,sans-serif;padding:30px">Loading the 3D view…</p>');
  load().then(code=>{w.document.open();w.document.write(html({...d,threeCode:code}));w.document.close()})
    .catch(()=>{w.document.body.innerHTML='<p style="font:16px Arial,sans-serif;padding:30px">Couldn’t load the 3D library (three.min.js). Open the app once while online, then try again.</p>'});
  return true;
}
return {html,open,load};
})();
