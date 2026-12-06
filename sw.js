// Offline support. On every update bump the version in three places: CACHE here, PAGE_VER + notes.js?v= in index.html, NOTES_VER in notes.js.
const CACHE='plugperf-v28',CORE=['./','index.html','notes.js','prologue-export.js','geometry.js','refsheet.js','view3d.js','three.min.js','printtable.js','jszip.min.js','notes-7.9.4.xlsx','notes-7.8.1-20-guns.xlsx','manifest.webmanifest','icon-192.png','icon-512.png'];
// Excel and PDF readers load from cdnjs; keep a copy so they also work with no signal after the first open.
const LIBS=['https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'}))).then(()=>Promise.all(LIBS.map(u=>fetch(u,{mode:'no-cors'}).then(r=>c.put(u,r)).catch(()=>{}))))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);
if(r.method!=='GET')return;
if(u.origin!==location.origin){
  // libraries and fonts: saved copy first, then the network
  if(!/cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com/.test(u.host))return;
  e.respondWith(caches.match(r.url).then(h=>h||fetch(r).then(x=>{const c=x.clone();caches.open(CACHE).then(k=>k.put(r.url,c));return x})));return}
// pages: fresh when online, saved copy when offline
if(r.mode==='navigate'){e.respondWith(fetch(r,{cache:'no-cache'}).then(x=>{const c=x.clone();caches.open(CACHE).then(k=>k.put(r,c));return x}).catch(()=>caches.match(r,{ignoreSearch:true}).then(h=>h||caches.match('index.html'))));return}
// app files: always the newest when online (skipping the browser's own cache), saved copy when offline
e.respondWith(fetch(r,{cache:'no-cache'}).then(x=>{if(x.ok){const c=x.clone();caches.open(CACHE).then(k=>k.put(r,c))}return x}).catch(()=>caches.match(r,{ignoreSearch:true})))});
