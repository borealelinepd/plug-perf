/* Preview switch for the new parts (stage notes + shared pad). Off for everyone unless turned on in THIS browser.
   Turn on:  open the app once as  .../plug-perf/?preview=on   (stays on in this browser)
   Turn off: open it once as       .../plug-perf/?preview=off
   Firebase settings for the shared pad are pasted once on the pad's sign-in screen and kept in this browser only. */
(function(){
  const K='bn.preview';let on=false;
  try{const q=new URLSearchParams(location.search).get('preview');
    if(q==='on')localStorage.setItem(K,'1');else if(q==='off')localStorage.removeItem(K);
    on=localStorage.getItem(K)==='1';
    if(q){const u=new URL(location.href);u.searchParams.delete('preview');history.replaceState(null,'',u.pathname+u.search+u.hash)}
  }catch(e){}
  window.BN_PREVIEW=on;
  if(on)document.documentElement.classList.add('bn-preview');
  /* pages marked <body data-preview-only> show nothing unless the switch is on */
  document.addEventListener('DOMContentLoaded',()=>{
    if(on){document.querySelectorAll('[data-preview-link]').forEach(el=>el.hidden=false);return}
    if(document.body.hasAttribute('data-preview-only')){
      document.body.innerHTML='<main class="np" style="padding:40px;font:16px system-ui;max-width:60ch"><h1 style="font:800 24px system-ui">Not available</h1><p>This page isn\'t open yet.</p><p><a href="./">Back to the well notes builder</a></p></main>';
          }
  });
})();
