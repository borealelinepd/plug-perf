/* Shared pad (TEST BUILD) – storage. One interface, two back ends:
   - Local stand-in (window.FIREBASE null): kept in this browser's localStorage. Each tab signs in
     on its own, and every tab sees the others' changes, so two tabs = two units on one pad.
   - Firebase: Auth (email + password) and one Firestore document per pad.

   Firestore free limits (Spark): 50,000 reads, 20,000 writes a day. To stay well inside them:
   - a whole pad is ONE document (pads/{id}); a unit's typed times are batched and written at most
     once every FLUSH_MS, and only when something changed;
   - units listen to their pad document (1 read per change per listener);
   - manager screens poll every MANAGER_POLL_MS instead of listening, and only while visible;
   - the allowed list is ONE document (config/allowed) that Apps Script writes only when it changed.
   Rough budget, 14 units on 7 pads: ~30 writes a stage, ~15 stages a unit a day = ~6,300 writes;
   reads ≈ writes × 2 listeners + manager polls ≈ 15,000. */
(function(){
'use strict';
const FLUSH_MS=20000, MANAGER_POLL_MS=120000;
const domainOk=e=>new RegExp('@'+(window.PAD_DOMAIN||'').replace(/\./g,'\\.')+'$','i').test(e||'');
function setPath(o,path,v){const k=path.split('.');let x=o;for(let i=0;i<k.length-1;i++){if(x[k[i]]==null||typeof x[k[i]]!=='object')x[k[i]]={};x=x[k[i]]}if(v===undefined)delete x[k[k.length-1]];else x[k[k.length-1]]=v}
const slug=s=>String(s||'pad').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'pad';
const roleOf=(map,email)=>map&&map[String(email||'').toLowerCase()]||null;

/* ---------------- local stand-in ---------------- */
function Local(){
  const LS=localStorage,SS=sessionStorage,P='padtest.';
  const get=k=>{try{return JSON.parse(LS.getItem(P+k))}catch(e){return null}};
  const put=(k,v)=>{LS.setItem(P+k,JSON.stringify(v));fire(k)};
  const subs={};const fire=k=>(subs[k]||[]).forEach(f=>f());
  addEventListener('storage',e=>{if(e.key&&e.key.startsWith(P))fire(e.key.slice(P.length))});
  let authCb=()=>{};
  const me=()=>{try{return JSON.parse(SS.getItem(P+'me'))}catch(e){return null}};
  if(!get('allowed'))LS.setItem(P+'allowed',JSON.stringify({emails:{
    'unit.a@bonnettsenergy.com':'Operator','unit.b@bonnettsenergy.com':'Operator','manager@bonnettsenergy.com':'Manager'}}));
  const hash=s=>{let h=5381;for(const c of s)h=(h*33^c.charCodeAt(0))>>>0;return h.toString(36)};
  return {
    mode:'local',FLUSH_MS:5000,MANAGER_POLL_MS:10000,
    async init(){},
    onAuth(cb){authCb=cb;cb(me())},
    async signIn(email,pw,create){
      email=String(email).trim().toLowerCase();
      if(!domainOk(email))throw new Error('Use your @'+window.PAD_DOMAIN+' email.');
      const role=roleOf((get('allowed')||{}).emails,email);
      if(!role)throw new Error(email+' is not on the allowed list.');
      const users=get('users')||{};
      if(create){if(users[email])throw new Error('That email already has an account. Sign in instead.');if(String(pw).length<6)throw new Error('Password: 6 characters or more.');users[email]=hash(pw);put('users',users)}
      else if(!users[email])throw new Error('No account for '+email+' yet. Tap "Create account" first.');
      else if(users[email]!==hash(pw))throw new Error('Wrong password.');
      const u={email,role};SS.setItem(P+'me',JSON.stringify(u));authCb(u);return u;
    },
    async signOut(){SS.removeItem(P+'me');authCb(null)},
    async resetPw(email){throw new Error('Local stand-in: no emails are sent. Create the account again after clearing it in Settings.')},
    allowed(){return (get('allowed')||{}).emails||{}},
    setAllowed(map){put('allowed',{emails:map})},
    clearAll(){Object.keys(LS).filter(k=>k.startsWith(P)).forEach(k=>LS.removeItem(k));SS.removeItem(P+'me')},
    async listPads(){return (get('pads')||[]).slice()},
    async createPad(pad){
      const ids=get('pads')||[];let id=slug(pad.name),i=2;while(ids.some(p=>p.id===id))id=slug(pad.name)+'-'+i++;
      pad.runs=pad.runs||{};put('pad.'+id,pad);ids.unshift({id,name:pad.name,createdAt:pad.createdAt});put('pads',ids);return id;
    },
    watchPad(id,cb){const k='pad.'+id;const f=()=>cb(get(k));(subs[k]=subs[k]||[]).push(f);f();return ()=>{subs[k]=subs[k].filter(x=>x!==f)}},
    async getPad(id){return get('pad.'+id)},
    async tx(id,fn){const p=get('pad.'+id);if(!p)throw new Error('Pad not found');const upd=fn(p);for(const [k,v] of Object.entries(upd))setPath(p,k,v);put('pad.'+id,p)},
    async update(id,upd){const p=get('pad.'+id);if(!p)throw new Error('Pad not found');for(const [k,v] of Object.entries(upd))setPath(p,k,v);put('pad.'+id,p)},
  };
}

/* ---------------- Firebase ---------------- */
function Fire(cfg){
  const V='10.12.5',base='https://www.gstatic.com/firebasejs/'+V+'/';
  const load=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('Could not load '+src));document.head.appendChild(s)});
  let auth,db,allowed=null,authCb=()=>{};
  const getAllowed=async()=>{const d=await db.doc('config/allowed').get();allowed=(d.exists&&d.data().emails)||{};return allowed};
  return {
    mode:'firebase',FLUSH_MS,MANAGER_POLL_MS,
    async init(){
      await load(base+'firebase-app-compat.js');await load(base+'firebase-auth-compat.js');await load(base+'firebase-firestore-compat.js');
      firebase.initializeApp(cfg);auth=firebase.auth();db=firebase.firestore();
      try{await db.enablePersistence({synchronizeTabs:true})}catch(e){} /* keeps working through a signal drop */
    },
    onAuth(cb){authCb=cb;auth.onAuthStateChanged(async u=>{
      if(!u){cb(null);return}
      if(!u.emailVerified){cb({email:u.email,role:null,unverified:true});return}
      try{await getAllowed()}catch(e){cb({email:u.email,role:null,error:e.message});return}
      cb({email:u.email,role:roleOf(allowed,u.email)});
    })},
    async signIn(email,pw,create){
      email=String(email).trim().toLowerCase();
      if(!domainOk(email))throw new Error('Use your @'+window.PAD_DOMAIN+' email.');
      if(create){const c=await auth.createUserWithEmailAndPassword(email,pw);await c.user.sendEmailVerification();return}
      await auth.signInWithEmailAndPassword(email,pw);
    },
    async signOut(){await auth.signOut()},
    async resetPw(email){await auth.sendPasswordResetEmail(String(email).trim())},
    async resendVerify(){if(auth.currentUser)await auth.currentUser.sendEmailVerification()},
    async reload(){if(auth.currentUser){await auth.currentUser.reload();await auth.currentUser.getIdToken(true);authCb&&this.onAuth(authCb)}},
    allowed(){return allowed||{}},
    async listPads(){const q=await db.collection('padIndex').orderBy('createdAt','desc').limit(30).get();return q.docs.map(d=>({id:d.id,...d.data()}))},
    async createPad(pad){
      let id=slug(pad.name),i=2;while((await db.doc('pads/'+id).get()).exists)id=slug(pad.name)+'-'+i++;
      pad.runs=pad.runs||{};const b=db.batch();b.set(db.doc('pads/'+id),pad);b.set(db.doc('padIndex/'+id),{name:pad.name,createdAt:pad.createdAt});await b.commit();return id;
    },
    watchPad(id,cb){return db.doc('pads/'+id).onSnapshot(d=>cb(d.exists?d.data():null),e=>cb(null,e))},
    async getPad(id){const d=await db.doc('pads/'+id).get();return d.exists?d.data():null},
    async tx(id,fn){const ref=db.doc('pads/'+id);await db.runTransaction(async t=>{const s=await t.get(ref);if(!s.exists)throw new Error('Pad not found');t.update(ref,fn(s.data()))})},
    async update(id,upd){await db.doc('pads/'+id).update(upd)},
  };
}

window.PadStore=window.FIREBASE?Fire(window.FIREBASE):Local();
window.PadStore.setPath=setPath;
})();
