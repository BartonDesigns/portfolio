// SPDX-License-Identifier: MIT
import {readArtboards} from './artboards.js?v=studio-context-1';
import {visibleArtwork} from './folders.js?v=studio-fonts-1';
import {fontCSS,fontId} from './font-store.js?v=studio-fonts-1';
import {serializeVector,validateVector} from './vector.js?v=studio-history-1';

const review='https://designerjosh.com/parallax/';
const endpoint='https://parallax-review-barton.justchilldudeitsgood.chatgpt.site/live';
const storage='josh-studio/parallax/review-writer/1';
const validKey=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(value);
const encode=value=>btoa(String.fromCharCode(...new Uint8Array(value)));
const decode=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
const clock=time=>new Date(time).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});

async function digestSVG(svg){
  const bytes=new TextEncoder().encode(svg);
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}

// Never serialize the project, card previews, version history or other
// artboards for a viewer. Only the visible vector drawing and its fonts leave
// the editor, in an encrypted review envelope.
export function renderReviewSVG(project,overviewProject){
  const vector=overviewProject(project).modes.vector;
  const {doc}=readArtboards(vector,validateVector);
  if(!doc.folders?.some(f=>/^direction-\d\d$/.test(f.id)))throw Error('Open the combined artboard to publish a review.');
  const visible=visibleArtwork(doc);
  if(!visible.layers.length)throw Error('The overview is empty.');
  const ids=new Set(visible.layers.filter(l=>l.type==='text').map(l=>fontId(l.attrs)).filter(Boolean));
  const parts=(vector.fonts||[]).filter(f=>ids.has(f.id));
  if(new Set(parts.map(p=>p.id)).size!==ids.size)throw Error('An overview font is missing.');
  return serializeVector(visible,fontCSS(parts));
}

function reviewDialog(trigger){
  const dialog=document.createElement('dialog');
  dialog.id='je-publish';
  dialog.setAttribute('aria-labelledby','jp-heading');
  dialog.innerHTML=`
    <header><h2 id="jp-heading">Share for review</h2>
      <button type="button" aria-label="Close" data-publish="close">×</button></header>
    <p>Share the read-only artboard. Your other tabs, edit history and project file stay private.</p>
    <div class="jp-url">
      <input aria-label="Review link" readonly>
      <a target="_blank" rel="noopener noreferrer">Open ↗</a>
    </div>
    <button type="button" class="jp-primary" data-publish="copy" autofocus>Copy review link</button>
    <section aria-live="polite" aria-atomic="true">
      <strong><i aria-hidden="true"></i><span></span></strong>
      <p></p><small></small>
    </section>
    <footer hidden>
      <button type="button" data-publish="toggle">Pause updates</button>
      <button type="button" data-publish="now">Publish now</button>
    </footer>`;
  document.body.append(dialog);
  const find=s=>dialog.querySelector(s),button=id=>find('[data-publish="'+id+'"]');
  const link=find('input'),copy=button('copy');
  link.value=review;find('a').href=review;
  link.onclick=()=>link.select();
  copy.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(review);
      copy.textContent='Link copied';
    }catch{
      link.select();
      copy.textContent=document.execCommand?.('copy')?'Link copied':'Select and copy the link above';
    }
  };
  dialog.onkeydown=e=>e.stopPropagation();
  button('close').onclick=()=>dialog.close();
  trigger.innerHTML=`<svg class="je-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 15V3m-5 5 5-5 5 5M6 10H4v11h16V10h-2"/></svg><span>Share</span><i aria-hidden="true"></i>`;
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.setAttribute('aria-controls',dialog.id);
  trigger.onclick=()=>{copy.textContent='Copy review link';dialog.showModal()};
  return {button,dialog,find};
}

function responseRevision(response){
  const value=response.headers.get('X-Revision');
  if(!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value)))throw Error('Missing revision');
  return Number(value);
}

export function setupPublishing({vault,initial,snapshot,overviewProject,writerKey,hasDraft=false}){
  const trigger=document.getElementById('je-share');
  const {button,dialog,find}=reviewDialog(trigger);
  const now=button('now'),toggle=button('toggle');
  const controller=new AbortController();
  const supplied=validKey(writerKey);
  let key,revision=null,digest='',updatedAt=0,paused=false,loading=true,running=false;
  let status='checking',message='',title='',conflict=false,denied=false,volatile=false;
  let current=initial,timer,saving=Promise.resolve(),raw=null,serial=0,retry=5000;
  let fresh=!hasDraft,firstOwner=false,checked=false;
  const dead=()=>controller.signal.aborted;
  const owner=()=>!!key&&!denied;
  function paint(state=status,heading=title,detail=message){
    if(dead())return;
    status=state;title=heading;message=detail;
    trigger.dataset.publishState=dialog.dataset.publishState=state;
    trigger.title='Share for review · '+heading;
    trigger.setAttribute('aria-label',trigger.title);
    find('section span').textContent=heading;
    find('section p').textContent=detail;
    find('section small').textContent=volatile?'This browser could not remember publishing access. Keep your private editor link.':'';
    find('footer').hidden=!owner()||loading;
    toggle.textContent=paused?'Resume updates':'Pause updates';
    toggle.disabled=now.disabled=running||loading;
  }
  function settled(){
    const saved=updatedAt?'Last published '+clock(updatedAt)+'. ':'';
    if(conflict)return paint('conflict','Another review is live','Open the review to compare. Publish now will replace it with this artboard.');
    if(paused)return paint('paused','Updates paused',saved+'Your changes stay local until you publish or resume.');
    paint('live','Review is live',saved+'Saved changes to the overview update this link automatically.');
  }
  // The writer credential never goes into the project or an unsealed record.
  function remember(){
    const record={writerKey:key,revision,digest,updatedAt,paused};
    saving=saving.then(async()=>{
      if(dead()||!owner())return;
      const sealed=await vault.seal(record);
      if(dead())return;
      const next=JSON.stringify({iv:encode(sealed.iv),data:encode(sealed.data)});
      localStorage.setItem(storage,next);
      raw=next;volatile=false;
    }).catch(()=>{volatile=true});
    return saving;
  }
  function stopConflict(){
    conflict=true;
    clearTimeout(timer);settled();
  }
  async function request(options){
    const cancel=new AbortController(),abort=()=>cancel.abort();
    controller.signal.addEventListener('abort',abort,{once:true});
    const timeout=setTimeout(abort,20000);
    try{
      return await fetch(endpoint,{...options,signal:cancel.signal,credentials:'omit',
        cache:'no-store',referrerPolicy:'no-referrer',redirect:'error'});
    }finally{
      controller.signal.removeEventListener('abort',abort);clearTimeout(timeout);
    }
  }
  function schedule(delay=1000){
    clearTimeout(timer);
    if(dead()||loading||!owner()||running||paused||conflict)return;
    timer=setTimeout(()=>publish(false),delay);
  }
  async function publish(manual){
    if(dead()||!owner()||running||loading||(!manual&&(paused||conflict)))return;
    clearTimeout(timer);
    const start=serial,override=manual&&conflict;
    let remoteStage=false;
    running=true;paint('sending','Updating review…','The existing link stays available.');
    try{
      const data=manual?await snapshot():current;
      if(manual&&start===serial)current=data;
      const svg=renderReviewSVG(data,overviewProject),hash=await digestSVG(svg);
      if(dead())return;
      if(!manual&&checked&&revision!==null&&digest===hash){
        settled();return;
      }
      remoteStage=true;
      const head=await request({method:'HEAD'});
      if(!head.ok)throw Error('Review unavailable');
      const remote=responseRevision(head);
      if(dead())return;
      // A cleared browser may have only the embedded starter. It must not
      // replace an existing live review without a deliberate confirmation.
      checked=true;
      if(hash===digest&&remote===revision){
        fresh=firstOwner=conflict=false;settled();return;
      }
      if(!override&&((fresh&&remote>0)||(remote!==(revision??0)&&!(firstOwner&&!fresh))))return stopConflict();
      const time=Date.now();
      const body=await vault.sealReview({svg,updatedAt:time});
      if(dead()||(!manual&&start!==serial)||(conflict&&!override))return;
      if(!(body instanceof Uint8Array)||!body.length)throw Error('No encrypted review');
      if(body.length>12*1024*1024){
        paint('error','Review is too large','Reduce the artwork size or embedded fonts and publish again.');return;
      }
      // Once a POST starts, a dropped response can mean that it succeeded.
      // A retry must compare revisions like every subsequent update.
      firstOwner=false;
      const res=await request({method:'POST',body,headers:{
        'Content-Type':'application/octet-stream','X-Publish-Key':key,'X-Revision':String(remote)
      }});
      if(dead())return;
      if(res.status===409)return stopConflict();
      if(res.status===403){
        denied=true;
        paint('error','Publishing access denied','Use a valid private publishing link. Your local edits are unchanged.');
        return;
      }
      if(res.status===413){
        paint('error','Review is too large','Reduce the artwork size or embedded fonts and publish again.');return;
      }
      if(!res.ok)throw Error('Publish unavailable');
      const next=responseRevision(res);
      if(next<=remote)throw Error('Invalid publishing revision');
      revision=next;digest=hash;updatedAt=time;fresh=conflict=false;retry=5000;
      await remember();settled();
    }catch{
      if(dead())return;
      checked=false;
      if(remoteStage)paint('offline','Review update failed',paused||conflict?
        'Check your connection and choose Publish now to retry.':
        'Your local draft is unchanged. Retrying automatically when connected.');
      else paint('error','Review unavailable','Finish the current edit and open the combined vector artboard, then publish again.');
    }finally{
      running=false;paint();
      if(serial!==start)schedule();
      else if(status==='offline'){schedule(retry);retry=Math.min(60000,retry*2)}
    }
  }
  async function start(){
    let previous;
    try{
      raw=localStorage.getItem(storage);
      if(raw){
        const {iv,data}=JSON.parse(raw);
        previous=await vault.read({iv:decode(iv),data:decode(data)});
      }
    }catch{volatile=true}
    if(dead())return;
    loading=false;
    key=supplied?writerKey:validKey(previous?.writerKey)?previous.writerKey:null;
    if(!key){
      paint('readonly','Review link only','Open your private publishing link in this browser to send updates.');return;
    }
    firstOwner=supplied&&key!==previous?.writerKey;
    if(!firstOwner&&previous){
      revision=Number.isSafeInteger(previous.revision)?previous.revision:null;
      digest=previous.digest||'';updatedAt=previous.updatedAt||0;
      paused=!!previous.paused;
    }
    if(firstOwner&&!previous)await remember();
    if(paused){settled();return}
    await publish(false);
  }
  toggle.onclick=async()=>{
    if(!owner()||running)return;
    paused=!paused;checked=false;clearTimeout(timer);
    if(paused||conflict)settled();
    await remember();
    if(paused||conflict)settled();else schedule(0);
  };
  now.onclick=()=>publish(true);
  const online=()=>{if(status==='offline')schedule(0)};
  const otherTab=e=>{
    if((e.key===storage||e.key===null)&&e.newValue!==raw&&owner())stopConflict();
  };
  window.addEventListener('online',online);
  window.addEventListener('storage',otherTab);
  paint('checking','Checking access…','');
  start();
  return {
    changed(project){
      if(dead())return;
      current=project;serial++;
      if(owner()&&!paused&&!loading&&!conflict&&!running){
        paint('pending','Waiting to publish…','The latest saved overview will appear shortly.');schedule();
      }
    },
    state:()=>({owner:owner(),revision,digest,updatedAt,paused,status}),
    destroy(){
      clearTimeout(timer);controller.abort();key=current=writerKey=null;
      window.removeEventListener('online',online);
      window.removeEventListener('storage',otherTab);
      trigger.onclick=null;dialog.close();dialog.remove();
    }
  };
}
