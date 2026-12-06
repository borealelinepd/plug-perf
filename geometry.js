/* Well geometry from a directional survey: minimum curvature (TVD / north / east),
   dogleg severity per 30 m, build/lateral split. Shared by the reference sheet and the 3D view. */
window.WellGeo=(()=>{
const R=Math.PI/180,DLS_LIMIT=5,MERGE=5;   // flag doglegs >= 5.0°/30 m; stations closer than 5 m are merged
const r1=x=>Math.round(x*10)/10;
/* st: [{md,inc,az}] sorted by md (az may be null). Returns stations with tvd, n, e added. */
function minCurve(st){
  const out=[];let tvd=0,n=0,e=0;
  st.forEach((s,i)=>{
    if(i){
      const a=st[i-1],dmd=s.md-a.md,i1=a.inc*R,i2=s.inc*R,a1=(a.az??0)*R,a2=(s.az??a.az??0)*R;
      const cd=Math.cos(i2-i1)-Math.sin(i1)*Math.sin(i2)*(1-Math.cos(a2-a1)),dl=Math.acos(Math.max(-1,Math.min(1,cd)));
      const rf=dl>1e-9?2/dl*Math.tan(dl/2):1;
      tvd+=dmd/2*(Math.cos(i1)+Math.cos(i2))*rf;
      n+=dmd/2*(Math.sin(i1)*Math.cos(a1)+Math.sin(i2)*Math.cos(a2))*rf;
      e+=dmd/2*(Math.sin(i1)*Math.sin(a1)+Math.sin(i2)*Math.sin(a2))*rf;
    }else if(s.tvd!=null)tvd=s.tvd;
    out.push({...s,tvd,n,e});
  });
  return out;
}
function dogleg(a,b){
  const i1=a.inc*R,i2=b.inc*R,d=((b.az??a.az??0)-(a.az??0))*R;
  const cd=Math.cos(i2-i1)-Math.sin(i1)*Math.sin(i2)*(1-Math.cos(d));
  return Math.acos(Math.max(-1,Math.min(1,cd)))/R;
}
/* dogleg severity between stations, after merging stations less than 5 m apart */
function doglegs(st){
  const keep=[];for(const s of st)if(!keep.length||s.md-keep[keep.length-1].md>=MERGE)keep.push(s);
  const out=[];
  for(let i=1;i<keep.length;i++){const a=keep[i-1],b=keep[i],dmd=b.md-a.md;if(dmd<=0)continue;const v=dogleg(a,b)*30/dmd;out.push({top:a.md,bot:b.md,dls:v,shown:r1(v),flag:r1(v)>=DLS_LIMIT})}
  return out;
}
/* inclination at any MD (linear between stations) */
function incAt(st,md){
  if(md<=st[0].md)return st[0].inc;
  for(let i=1;i<st.length;i++)if(st[i].md>=md){const a=st[i-1],b=st[i],f=(md-a.md)/((b.md-a.md)||1);return a.inc+(b.inc-a.inc)*f}
  return st[st.length-1].inc;
}
function interp(st,md,k){
  if(md<=st[0].md)return st[0][k];
  for(let i=1;i<st.length;i++)if(st[i].md>=md){const a=st[i-1],b=st[i],f=(md-a.md)/((b.md-a.md)||1);return a[k]+(b[k]-a[k])*f}
  return st[st.length-1][k];
}
/* kick-off, end of build and TD. Not horizontal (never near 90°) → eob = null */
function sections(st){
  const td=st[st.length-1].md,mx=Math.max(...st.map(s=>s.inc));
  const endInc=Math.min(88,mx-2);
  let eobI=mx>=60?st.findIndex(s=>s.inc>=endInc):-1;
  let kopI=0;
  const upto=eobI>=0?eobI:st.length-1;
  for(let i=0;i<=upto;i++)if(st[i].inc<5)kopI=i;
  if(eobI>=0&&eobI<=kopI)eobI=-1;
  return {kop:st[kopI].md,kopI,eob:eobI>=0?st[eobI].md:null,eobI,td,maxInc:mx};
}
function build(survey){
  const raw=(survey.st||[]).filter(s=>s.md!=null&&s.inc!=null);
  if(raw.length<3)return null;
  const st=raw[0].md>0?[{md:0,inc:0,az:raw[0].az,tvd:0},...raw]:raw;
  const geo=minCurve(st),dl=doglegs(geo),sec=sections(geo);
  return {st:geo,dl,sec,hasAz:raw.some(s=>s.az!=null),incAt:md=>incAt(geo,md),at:(md,k)=>interp(geo,md,k),limit:DLS_LIMIT};
}
return {build,minCurve,doglegs,incAt,DLS_LIMIT};
})();
