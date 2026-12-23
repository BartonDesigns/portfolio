// SPDX-License-Identifier: MIT
export {draftStore} from './version-store.js?v=studio-history-1';

// Editor commits, including asynchronous operations and undo/redo, set the
// dirty bit. Keep a trailing save for edits made during a slow snapshot.
export function trackDraft({store,snapshot,ready,indicator,report,saved}){
  let dirty=false, timer, running, failure, first=0, editing=false;
  function label(text){ indicator.textContent=text; indicator.title=text; }
  function schedule(delay){
    clearTimeout(timer);
    timer=setTimeout(()=>flush(false).catch(()=>{}),delay);
  }
  function change(event){
    if(!dirty)first=performance.now();
    dirty=true;
    if(failure)return;
    label('Saving locally…');
    schedule(Math.max(0,Math.min(event?.type==='input'?350:120,first+1000-performance.now())));
  }
  async function write(){
    dirty=false;
    try{
      const data=await snapshot();
      await store.write(data);
      editing=false;
      if(!dirty){
        label('Saved locally');
        saved(data);
      }
    }catch(err){
      dirty=true;
      if(/^(Finish |Wait for )/.test(err.message)){
        label('Finish edit to save');editing=true;
      }else{
        failure=err;
        label('Save a copy');report(err);
      }
      throw err;
    }
  }
  async function flush(force){
    clearTimeout(timer);
    if(running)await running;
    if(failure)throw failure;
    if(!dirty)return;
    if(!force&&!ready()){schedule(300);return}
    running=write();
    try{await running}
    finally{
      running=null;
      if(dirty&&!failure)schedule(editing?700:120);
    }
    if(force&&dirty)await flush(true);
  }
  change.flush=()=>flush(true);
  change.committed=data=>{
    dirty=false;failure=null;editing=false;clearTimeout(timer);
    label('Saved locally');saved(data);
  };
  // Never use an interrupted save as evidence that leaving is safe.
  function leaving(e){
    if(!dirty&&!running)return;
    flush(false).catch(()=>{});
    e.preventDefault();e.returnValue=true;
  }
  const background=()=>{if(document.hidden)flush(false).catch(()=>{})};
  window.addEventListener('beforeunload',leaving);
  window.addEventListener('pagehide',()=>flush(false).catch(()=>{}));
  document.addEventListener('visibilitychange',background);
  label(store.project?'Draft restored':'Local autosave');
  return change;
}
