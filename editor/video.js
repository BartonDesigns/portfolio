// MIT | Josh Barton | Browser-native sequence editor
const types = {mp4:'video/mp4',m4v:'video/mp4',webm:'video/webm',mov:'video/quicktime',ogv:'video/ogg',mkv:'video/x-matroska'}
const maxBytes = 256*1024*1024, maxClips = 250
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
const length=c=>(c.out-c.in)/c.speed
const duration=clips=>clips.reduce((sum,c)=>sum+length(c),0)
function time(t){
  const n=Math.floor(Math.max(0,t)*100)
  return [Math.floor(n/6000),Math.floor(n/100)%60,n%100].map(v=>String(v).padStart(2,'0')).join(':').replace(/:(\d\d)$/,'.$1')
}
function check(ok,msg='Invalid video project.'){if(!ok)throw new Error(msg)}
// A 30 Hz editing grid matches the canvas recording target, not necessarily the
// input frame rate. All cuts / motion times remain in source seconds on disk.
const rate=30
const frameTime=t=>Math.round(t*rate)/rate
const near=(a,b)=>Math.abs(a-b)<1e-6
const maxKeys=256
const axes=['zoom','x','y','opacity']
const neutral=()=>({zoom:1,x:0,y:0,opacity:1})
function validatedMotion(keys,duration){
  check(Array.isArray(keys)&&keys.length<=maxKeys,'Up to 256 motion keys per clip.')
  return keys.map((k,i)=>{
    check(k&&[k.time,k.zoom,k.x,k.y,k.opacity].every(Number.isFinite)
      &&k.time>=0&&k.time<=duration+.005&&(!i||k.time-keys[i-1].time>1e-6)
      &&k.zoom>=1&&k.zoom<=4&&Math.abs(k.x)<=1&&Math.abs(k.y)<=1
      &&k.opacity>=0&&k.opacity<=1,'Invalid video motion key.')
    return {time:k.time,zoom:k.zoom,x:k.x,y:k.y,opacity:k.opacity}
  })
}
// Keys use the original media clock, so a split or a trim cannot retime them.
export function motionAt(c,t){
  const keys=c.motion
  if(!keys?.length)return neutral()
  let i=keys.findIndex(k=>k.time>=t)
  if(i===-1)i=keys.length-1
  const a=keys[Math.max(0,i-1)],b=keys[i]
  const u=a===b?0:clamp((t-a.time)/(b.time-a.time),0,1)
  const value={}
  for(const k of axes)value[k]=u===1?b[k]:a[k]+(b[k]-a[k])*u
  return value
}
export function upsertKey(c,t,values){
  const keys=(c.motion||[]).filter(k=>!near(k.time,t))
  check(keys.length<maxKeys,'Up to 256 motion keys per clip.')
  return [...keys,{time:t,...motionAt(c,t),...values}].sort((a,b)=>a.time-b.time)
}
export function locate(clips,t){
  t=clamp(t,0,duration(clips))
  for(let i=0;i<clips.length;i++){
    const c=clips[i]
    if(t<length(c)-1e-9||i===clips.length-1)return {i,pos:clamp(c.in+t*c.speed,c.in,c.out)}
    t-=length(c)
  }
}
export function trimEdge(c,key,shift,limit){
  const step=c.speed/rate
  const gap=Math.min(c.out-c.in,step)
  const x=c[key]+frameTime(shift)*c.speed
  return key==='in'?clamp(x,0,c.out-gap):clamp(x,c.in+gap,limit)
}
function newClipId(issued){
  let id
  do{id='v-'+crypto.getRandomValues(new Uint32Array(4)).join('-')}while(issued.has(id))
  issued.add(id)
  return id
}
export function validateSequence(clips,sources){
  check(Array.isArray(clips)&&clips.length<=maxClips)
  const seen=new Set()
  return clips.map(c=>{
    check(c&&Number.isInteger(c.src)&&sources[c.src]&&[c.in,c.out,c.speed,c.volume].every(Number.isFinite))
    check(c.in>=0&&c.out>c.in&&c.out<=sources[c.src].duration+.005&&c.in<sources[c.src].duration)
    check([.5,.75,1,1.25,1.5,2].includes(c.speed)&&c.volume>=0&&c.volume<=1)
    const clip={src:c.src,in:c.in,out:Math.min(c.out,sources[c.src].duration),speed:c.speed,volume:c.volume}
    if(Object.hasOwn(c,'id')){
      check(typeof c.id==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(c.id)&&!seen.has(c.id),'Invalid or duplicate video clip ID.')
      seen.add(c.id);clip.id=c.id
    }
    if(c.motion!==undefined)clip.motion=validatedMotion(c.motion,sources[c.src].duration)
    return clip
  })
}
export function splitSequence(clips,i,t,issued){
  const c=clips[i]
  check(c&&Number.isFinite(t)&&(t-c.in)/c.speed>=1/rate-1e-8&&(c.out-t)/c.speed>=1/rate-1e-8,'Leave at least one 30 fps timeline frame on either side of the split.')
  check(clips.length<maxClips,'Maximum 250 clips per sequence.')
  const left={...c,out:t},right={...c,in:t}
  if(c.id)right.id=newClipId(issued||new Set(clips.map(item=>item.id)))
  if(c.motion?.length){
    // Pin each new endpoint without adding an extra key to a full track
    // when the split is outside the keyed range.
    const seam={time:t,...motionAt(c,t)}
    const before=c.motion.filter(k=>k.time<t&&!near(k.time,t))
    const after=c.motion.filter(k=>k.time>t&&!near(k.time,t))
    left.motion=before.length===c.motion.length?before:[...before,seam]
    right.motion=after.length===c.motion.length?after:[seam,...after]
  }
  return [...clips.slice(0,i),left,right,...clips.slice(i+1)]
}
function encode(blob){
  return new Promise((resolve,reject)=>{
    const r=new FileReader()
    r.onload=()=>resolve(r.result); r.onerror=()=>reject(r.error)
    r.readAsDataURL(blob)
  })
}
function decode(x,remaining){
  check(x&&typeof x.name==='string'&&x.name.length<=512&&typeof x.data==='string')
  const type=Object.values(types).find(t=>x.data.startsWith('data:'+t+';base64,'))
  check(type,'Unsupported embedded video.')
  const s=x.data.slice(x.data.indexOf(',')+1)
  check(s.length&&s.length<=Math.ceil(remaining/3)*4,'Project exceeds 256 MiB.')
  const chunks=[]
  for(let i=0;i<s.length;i+=65536){
    const bin=atob(s.slice(i,i+65536)), b=new Uint8Array(bin.length)
    for(let k=0;k<b.length;k++)b[k]=bin.charCodeAt(k)
    chunks.push(b)
  }
  return new File(chunks,x.name,{type})
}
function release(s){
  s.node.pause();s.node.removeAttribute('src');s.node.load();s.input?.disconnect();URL.revokeObjectURL(s.url)
}
function wait(v,event,signal){
  return new Promise((resolve,reject)=>{
    const finish=e=>{
      clearTimeout(timer)
      for(const k of [event,'error','abort'])v.removeEventListener(k,finish)
      signal?.removeEventListener('abort',finish)
      if(e?.type===event)resolve()
      else if(signal?.aborted)reject(new Error('Editor closed.'))
      else reject(new Error('Cannot decode this clip. Try a browser-supported MP4 or WebM.'))
    }
    const timer=setTimeout(finish,12000)
    if(signal?.aborted)return finish()
    signal?.addEventListener('abort',finish)
    for(const k of [event,'error','abort'])v.addEventListener(k,finish)
  })
}
async function openClip(file){
  const type=Object.values(types).includes(file.type)?file.type:types[file.name.split('.').pop().toLowerCase()]
  check(type&&Object.values(types).includes(type),'Choose a video file (MP4, WebM, MOV, M4V, MKV or OGV).')
  const blob=file.slice(0,file.size,type),url=URL.createObjectURL(blob),node=document.createElement('video')
  const source={blob,url,node,name:file.name.slice(0,512)}
  node.playsInline=true; node.preload='auto'; node.hidden=true
  try{
    const ready=wait(node,'loadedmetadata')
    node.src=url
    await ready
    check(node.videoWidth&&node.videoHeight,'No playable picture track.')
    if(!Number.isFinite(node.duration)){
      const end=wait(node,'seeked')
      node.currentTime=1e9;await end
      if(!Number.isFinite(node.duration)&&node.currentTime>0)source.duration=node.currentTime
      node.currentTime=0
    }
    source.duration??=node.duration
    check(Number.isFinite(source.duration)&&source.duration>0,'This clip has no readable duration.')
    return source
  }catch(e){ release(source);throw e }
}
const css=`
.jv{display:grid;grid-template-columns:minmax(0,1fr);padding:clamp(12px,2vw,24px);gap:16px;width:100%;min-width:0;font:14px/1.45 system-ui,sans-serif;color:var(--ink,#212631);--accent:#3853d9}
.jv *{box-sizing:border-box}.jv [hidden]{display:none!important}
.jv button,.jv select,.jv input[type=number]{font:inherit;border-radius:8px;padding:7px 11px;background:#fff;border:1px solid #dfe2e8;color:inherit;min-height:38px;max-width:100%}
.jv button{cursor:pointer;font-weight:500}.jv button:hover:not(:disabled){background:#f3f5ff}
.jv button:disabled{cursor:default;opacity:.45}.jv button.jvmain{background:var(--accent);color:#fff;border-color:var(--accent)}.jv button.jvmain:hover:not(:disabled){background:#2941b7}
.jv input[type=range]{accent-color:var(--accent);margin:0;min-width:0;width:100%;height:28px}
.jv .bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.jv .push{margin-left:auto}
.jv .screen{overflow:hidden;position:relative;background:#141619;display:grid;place-items:center;border-radius:12px;min-width:0;height:clamp(200px,calc(100dvh - 486px),660px)}
.jv .jv-frame{position:relative;overflow:hidden;background:#000;isolation:isolate;max-width:100%;max-height:100%}
.jv .screen [data-preview-fit]{position:absolute;right:10px;bottom:10px;background:#141619e6;border-color:#ffffff70;color:#fff;font:600 13px system-ui,sans-serif;font-variant-numeric:tabular-nums}
.jv .screen [data-preview-fit]:hover{background:#273da9}
.jv video{width:100%;height:100%;object-fit:contain;position:absolute;inset:0}
.jv-board-frame{position:fixed;inset:0 auto auto 0;width:2px;height:2px;opacity:0;pointer-events:none}
.jv .welcome{background:#f0f2f7;color:#414657;text-align:center;position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:12px;padding:12px}
.jv .screen:has(.welcome:not([hidden])){height:clamp(260px,calc(100dvh - 178px),820px)}.jv .welcome strong{font-size:20px;letter-spacing:-.5px}.jv .note{font-size:13px;color:#67707f}
.jv .readout{font:13px ui-monospace,monospace;white-space:nowrap}
.jv .strip{overflow-x:auto;overscroll-behavior-x:contain;min-width:0;scrollbar-color:#c0c8d7 transparent;padding:0 12px 4px;background:#e5e9f0;border-radius:9px;user-select:none;-webkit-user-select:none}
.jv .line{position:relative;height:106px;min-width:100%;--needle:#d43e29}
.jv .ruler{position:absolute;inset:0 0 auto;height:34px;cursor:ew-resize;touch-action:none;overflow:hidden;background:linear-gradient(#c3cad8,#c3cad8) bottom/100% 1px no-repeat}
.jv .ruler span{position:absolute;bottom:0;border-left:1px solid #a3aec3;font:11px ui-monospace,monospace;color:#535f74;height:22px;padding:0 4px;pointer-events:none;white-space:nowrap}
.jv .ruler:focus-visible{outline-offset:-3px}.jv .segment{position:absolute;top:38px;height:48px;overflow:hidden;border-radius:5px}
.jv .segment button{font-size:12px;line-height:1.28;background:#ccd5e7;border:1px solid #e7edf6;border-radius:5px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;position:absolute;text-align:left;width:100%;height:100%;padding:5px 10px;touch-action:pan-x pan-y}
.jv .segment button[aria-pressed=true]{background:#d4dfff;border:2px solid var(--accent);padding:4px 14px}
.jv .segment button:focus-visible{outline-offset:-4px}
.jv .segment small{display:block;font-size:11px;color:#485777}
.jv .line .edge{position:absolute;z-index:3;top:37px;width:19px;height:50px;min-height:0;padding:0;border:0;border-radius:4px;cursor:ew-resize;touch-action:none;display:grid;place-items:center;background:transparent}
.jv .edge:after{content:'';background:var(--accent);border-radius:3px;width:9px;height:42px;box-shadow:inset 0 0 0 1px #0001}
.jv .edge:before{content:'';position:absolute;background:#fff;width:2px;height:14px;border-radius:2px;z-index:1}
.jv .line .edge:hover:not(:disabled){background:#3853d921}
.jv .edge[data-edge=in]{transform:translateX(-65%)}.jv .edge[data-edge=out]{transform:translateX(-35%)}
.jv .needle{position:absolute;z-index:4;top:3px;bottom:1px;pointer-events:none;background:var(--needle);width:2px;transform:translateX(-1px);box-shadow:0 0 0 1px #ffffff54}
.jv .needle:before{content:'';position:absolute;left:-5px;top:0;width:12px;height:13px;background:var(--needle);clip-path:polygon(0 0,100% 0,100% 60%,50% 100%,0 60%)}
.jv .line .pin{position:absolute;z-index:2;bottom:0;min-height:18px;width:18px;transform:translateX(-50%);border:0;padding:0;background:none;display:grid;place-items:center}
.jv .pin:before{content:'';display:block;transform:rotate(45deg);width:8px;height:8px;background:var(--accent);border:1px solid white}
.jv .pin:hover:before,.jv .pin:focus-visible:before{background:#172a87}
.jv .motion{border:1px solid #d8dde6;border-radius:10px;padding:10px 12px;background:#fff}
.jv .motion summary{font-weight:650;cursor:pointer}.jv .motion[open] summary{margin-bottom:10px}.jv .motion .fields{margin-top:8px}.jv .motion b{margin-left:auto;font:12px ui-monospace,monospace}
.jv .tools{background:#fff;border:1px solid #dfe3ec;border-radius:10px;padding:7px}
.jv .transport button{padding:4px 11px;font-size:13px}
.jv .zoom{display:flex;gap:8px;align-items:center;font-size:12px}.jv .zoom input[type=range]{width:80px}
.jv .tools button{min-height:34px;font-size:13px}
.jv button:active:not(:disabled){transform:translateY(1px);box-shadow:inset 0 1px 3px #26335924}
.jv .line button:active:not(:disabled){box-shadow:none}
.jv .jv-keyboard{font-size:12px;color:#596274}
.jv .line[data-edit] .edge:after{background:#172a87}
.jv .line[data-edit]{cursor:ew-resize}
.jv .line[data-edit] *{cursor:inherit}
.jv .editor{min-width:0;display:grid;gap:10px}.jv .fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(215px,100%),1fr));gap:16px}
.jv .fields label{min-width:0;display:grid;align-content:start;gap:6px}.jv .fields input[type=number]{width:100px}
.jv .output{border-top:1px solid #dfe2e8;padding-top:14px;display:grid;gap:8px}
.jv .seek{flex:1 1 150px}.jv .name{font-weight:600;max-width:100%;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.jv progress{accent-color:var(--accent);flex:1;min-width:80px}
@media(max-width:600px){.jv .fields{grid-template-columns:1fr 1fr;gap:12px}.jv button,.jv select,.jv input[type=number]{min-height:42px;font-size:16px}.jv .seek{order:5;flex-basis:100%}.jv .readout{margin-left:auto}}
`
function mount(root,api){
  root.innerHTML=`<style>${css}</style><section class="jv" aria-label="Video editor">
  <input hidden type=file multiple accept="video/*,.mkv,.m4v">
  <div class="screen"><div class="jv-frame"></div><div class="welcome"><strong>Start a sequence</strong><span class="note">MP4, WebM, MOV and other videos your browser can decode</span><button class="jvmain" data-add>Add videos</button></div>
    <button type="button" data-preview-fit title="Fit video preview" hidden>Fit</button>
  </div>
  <div class="bar" data-record hidden><progress max="1" value="0"></progress><span class="readout"></span><button data-cancel>Cancel export</button></div>
  <div class="editor" hidden>
    <div class="bar transport"><button data-play class="jvmain" title="Play / pause (Space)">Play</button><button data-start>Restart</button><button data-prev aria-label="Step back one timeline frame" title="Previous frame (←)">❮</button><button data-next aria-label="Step forward one timeline frame" title="Next frame (→)">❯</button><input type=range class="seek" aria-label="Sequence playhead" step=".001" min="0" value="0"><output class="readout"></output></div>
    <div class="bar"><strong>Sequence</strong><span class="note">30 fps grid</span><label class="zoom push">Zoom <input data-zoom type=range min=0 max=6 step=1 value=0><span data-scale>Fit</span></label></div>
    <div class="strip" aria-label="Clips"><div class="line">
      <div class="ruler" tabindex=0 role=slider aria-label="Timeline scrubber" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0"></div>
      <div class="segments"></div><div class="pins"></div>
      <button class="edge" data-edge="in" title="Drag to trim in" aria-label="Trim in at playhead"></button><button class="edge" data-edge="out" title="Drag to trim out" aria-label="Trim out at playhead"></button>
      <div class="needle"></div>
    </div></div>
    <div class="bar tools"><button data-add>Add videos</button><button data-split title="Split at playhead (S)">Split</button><button data-duplicate>Duplicate</button><button data-markin title="Trim in to playhead (I)">Set in</button><button data-markout title="Trim out to playhead (O)">Set out</button><button data-earlier>Earlier</button><button data-later>Later</button><button data-remove>Remove</button><button class="push" data-undo>Undo</button><button data-redo>Redo</button></div>
    <div class="name"></div>
    <div class="fields">
      <label><span class="bar">In (s)<input type=number min="0" step=".001" class="push" data-in></span><input type=range aria-label="Trim start" min="0" step=".001" data-left></label>
      <label><span class="bar">Out (s)<input type=number min="0" step=".001" class="push" data-out></span><input type=range aria-label="Trim end" min="0" step=".001" data-right></label>
      <label>Speed<select data-speed><option>0.5</option><option>0.75</option><option selected>1</option><option>1.25</option><option>1.5</option><option>2</option></select></label>
      <label>Audio level <span data-percent></span><input type=range min="0" max="1" step=".01" value="1" data-vol></label>
    </div>
    <details class="motion"><summary>Motion &amp; opacity <span data-keycount class="note"></span></summary>
      <div class="bar"><button data-key>+ Keyframe</button><button data-delkey>Delete key</button><button data-prevkey>Previous key</button><button data-nextkey>Next key</button><button data-clearkeys class="push">Reset motion</button></div>
      <div class="fields">${axes.map((a,i)=>'<label><span class="bar">'+['Scale','Pan X','Pan Y','Opacity'][i]+' <b data-val-'+a+'></b></span><input type=range data-axis-'+a+' min="'+[100,-100,-100,0][i]+'" max="'+[400,100,100,100][i]+'" step=1></label>').join('')}</div>
      <div class="note">Adjusting a slider sets a key at the playhead. Move forward and adjust again to animate. Opacity fades to black.</div>
    </details>
    <div class="jv-keyboard">Drag the ruler to scrub or a blue edge to trim. Space: play · ← / →: step · Shift: 10 frames · I / O: trim · S: split</div>
    <div class="output"><div class="bar"><select aria-label="Output resolution" data-res><option value="1080">Up to 1080p</option><option value="720">Up to 720p</option><option value="2160">Up to 4K</option></select><select aria-label="File format" data-fmt></select><button class="jvmain push" data-export>Export video</button></div><div class="note" data-info></div></div>
  </div><div class="bar" hidden data-recover><button>Undo removal</button></div>
  </section>`
  const $=s=>root.querySelector('.jv '+s),field=k=>$('[data-'+k+']')
  const stage=$('.screen'),seek=$('.seek'),strip=$('.strip'),picker=$('input[type=file]')
  const box=$('.jv-frame'),line=$('.line'),ruler=$('.ruler'),needle=$('.needle')
  const edges=[...root.querySelectorAll('.jv .edge')]
  let drag=null,preview=null,zoom=1
  const context=window.AudioContext||window.webkitAudioContext
  const formats=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']
  const canRecord=context&&window.MediaRecorder?.isTypeSupported&&HTMLCanvasElement.prototype.captureStream
  if(canRecord)for(const t of ['mp4','webm']){
    const mime=formats.find(x=>x.startsWith('video/'+t)&&MediaRecorder.isTypeSupported(x))
    if(mime)field('fmt').add(new Option(t==='mp4'?'MP4':'WebM',mime))
  }
  const canExport=!!field('fmt').length
  // Removed clips can still be referenced by the board or restored by undo.
  const issued=new Set(),previewLife=new AbortController()
  let sources=[],clips=[],index=0,pos=0,undo=[],redo=[],playing=false,frame=0,serial=0,busy=false,dead=false,render=null,ac,gain,output
  const current=()=>clips[index],source=()=>sources[current().src],video=()=>source().node
  const tell=s=>{if(!dead)api.status(s)}
  const report=e=>tell(e.message||String(e))
  const run=fn=>()=>Promise.resolve().then(fn).catch(report)
  function stop(){
    serial++;playing=false;cancelAnimationFrame(frame)
    if(current())video().pause()
    if(!dead)field('play').textContent='Play'
  }
  const at=()=>duration(clips.slice(0,index))+(pos-current().in)/current().speed
  const visibleKeys=()=>current().motion?.filter(k=>k.time>=current().in&&k.time<=current().out)||[]
  // Zoom the preview frame only. The video inside still uses the same
  // clip motion as the exported frames and Idea Board thumbnails.
  const previewFit=field('preview-fit')
  let viewScale=1,viewX=0,viewY=0,resetPinch
  function positionPreview(){
    previewFit.hidden=viewScale===1
    if(previewFit.hidden){viewX=viewY=0;box.style.transform='';return}
    const x=Math.max(0,(box.clientWidth*viewScale-stage.clientWidth)/2)
    const y=Math.max(0,(box.clientHeight*viewScale-stage.clientHeight)/2)
    viewX=clamp(viewX,-x,x);viewY=clamp(viewY,-y,y)
    box.style.transform='translate('+viewX+'px,'+viewY+'px) scale('+viewScale+')'
    previewFit.textContent='Fit · '+Math.round(viewScale*100)+'%'
  }
  function resetPreview(){
    resetPinch?.()
    viewScale=1;positionPreview()
  }
  previewFit.onclick=resetPreview
  function pinchPreview(factor,x,y,dx,dy){
    if(!clips.length||dead)return
    const rect=box.getBoundingClientRect(),next=clamp(viewScale*factor,1,12)
    const shift=1-next/viewScale
    viewX+=(x-rect.left-rect.width/2)*shift+dx
    viewY+=(y-rect.top-rect.height/2)*shift+dy
    viewScale=next;positionPreview()
  }
  function fit(){
    if(!clips.length||dead||!stage.clientWidth||!stage.clientHeight)return
    const v=sources[clips[0].src].node,k=Math.min(stage.clientWidth/v.videoWidth,stage.clientHeight/v.videoHeight)
    box.style.width=k*v.videoWidth+'px';box.style.height=k*v.videoHeight+'px'
    positionPreview();handles();ticks()
  }
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(fit):null
  observer?.observe(stage)
  function showMotion(){
    const m=preview||motionAt(current(),pos),v=video()
    v.style.transform='translate('+m.x*100+'%,'+m.y*100+'%) scale('+m.zoom+')'
    v.style.opacity=m.opacity
    for(const a of axes){
      const n=Math.round(m[a]*100),input=field('axis-'+a)
      if(+input.value!==n)input.value=n
      field('val-'+a).textContent=n+'%'
    }
    const keys=visibleKeys(),isKey=keys.some(k=>near(k.time,pos))
    field('key').disabled=busy||!!drag||isKey
    field('delkey').disabled=busy||!!drag||!isKey
    field('prevkey').disabled=busy||!!drag||!keys.some(k=>k.time<pos-1e-6)
    field('nextkey').disabled=busy||!!drag||!keys.some(k=>k.time>pos+1e-6)
    field('clearkeys').disabled=busy||!!drag||!current().motion?.length
    field('markin').disabled=field('markout').disabled=busy||!!drag||pos<=current().in||pos>=current().out
  }
  function clock(){
    if(!clips.length||dead)return
    const c=current(),t=duration(clips.slice(0,index))+(pos-c.in)/c.speed,total=duration(clips)
    seek.max=total;seek.value=t;$('output').textContent=time(t)+' / '+time(total)
    const frac=t/total
    needle.style.left=(frac*100)+'%'
    ruler.setAttribute('aria-valuemax',total);ruler.setAttribute('aria-valuenow',clamp(t,0,total))
    ruler.setAttribute('aria-valuetext',time(t)+' of '+time(total))
    if(playing&&zoom>1)follow(frac)
    showMotion()
    if(render){$('progress').value=t/total;$('[data-record] span').textContent=time(t)+' / '+time(total)}
  }
  function follow(frac=at()/duration(clips)){
    const x=frac*line.clientWidth
    if(x<strip.scrollLeft||x>strip.scrollLeft+strip.clientWidth-24)strip.scrollLeft=Math.max(0,x-strip.clientWidth/3)
  }
  function handles(){
    if(!clips.length)return
    const c=current(),t=duration(clips.slice(0,index)),total=duration(clips)
    for(const edge of edges){
      const end=edge.dataset.edge==='out'
      const ratio=(t+(end?length(c):0))/total
      edge.style.left=100*ratio+'%'
      edge.hidden=!drag&&length(c)/total*line.clientWidth<16
    }
  }
  function layoutClips(){
    const total=duration(clips)
    let t=0
    const children=$('.segments').children
    for(let i=0;i<clips.length;i++){
      const c=clips[i],el=children[i]
      el.style.left=(100*t/total)+'%';el.style.width=(100*length(c)/total)+'%'
      el.querySelector('small').textContent=time(length(c))+(c.speed!==1?' · '+c.speed+'×':'')
      t+=length(c)
    }
    handles()
  }
  function ticks(){
    if(!clips.length)return
    const total=duration(clips),n=clamp(Math.floor(line.clientWidth/98),2,350)
    const unit=10**Math.floor(Math.log10(total/n))
    const step=([1,2,5,10].find(f=>f*unit>=total/n)||10)*unit
    const marks=[]
    for(let i=0;i<400&&i*step<total;i++){
      const e=document.createElement('span')
      e.style.left=100*i*step/total+'%';e.textContent=time(i*step);marks.push(e)
    }
    ruler.replaceChildren(...marks)
  }
  function ensureAudio(){
    if(!ac&&context){
      const ctx=new context()
      gain=ctx.createGain();gain.connect(ctx.destination)
      ac=ctx
    }
  }
  function sound(){
    const s=source(),v=s.node
    v.playbackRate=current().speed
    if(ac&&!s.input){
      s.input=ac.createMediaElementSource(v);s.input.connect(gain)
    }
    if(ac){gain.gain.value=current().volume;v.volume=1;v.muted=false}
    else{v.volume=current().volume;v.muted=current().volume===0}
  }
  function select(i,t){
    if(current())video().pause()
    index=i;preview=null;const c=current(),v=video()
    pos=clamp(t??c.in,c.in,c.out)
    for(const s of sources)s.node.hidden=s.node!==v
    sound()
    if(Math.abs(v.currentTime-pos)>.0001)v.currentTime=pos
    paint()
  }
  function paint(){
    const empty=!clips.length
    $('.welcome').hidden=!empty;$('.editor').hidden=empty;field('recover').hidden=!empty||!undo.length
    field('record').hidden=!render
    for(const el of root.querySelectorAll('.jv .editor button,.jv .editor input,.jv select,.jv [data-add],.jv [data-recover] button'))el.disabled=busy
    if(empty){
      for(const s of sources)s.node.hidden=true
      stage.style.touchAction=''
      resetPreview()
      return
    }
    if(api.mountPinch){
      resetPinch??=api.mountPinch(stage,()=>{},pinchPreview)
      stage.style.touchAction='none'
    }
    const c=current(),s=source()
    $('.segments').replaceChildren(...clips.map((item,i)=>{
      const wrap=document.createElement('div'),b=document.createElement('button'),name=sources[item.src].name
      wrap.className='segment';b.textContent=(i+1)+'. '+name;b.title=name;b.disabled=busy
      b.setAttribute('aria-pressed',i===index);b.setAttribute('aria-label','Clip '+(i+1)+', '+name+', '+time(length(item)))
      b.append(document.createElement('small'))
      b.onclick=e=>{
        if(drag||busy)return
        const rect=wrap.getBoundingClientRect()
        const u=e.detail&&rect.width?clamp((e.clientX-rect.left)/rect.width,0,1):0
        stop();select(i,item.in+clamp(frameTime(length(item)*u)*item.speed,0,item.out-item.in))
        if(!e.detail)$('.segments').children[i].firstElementChild.focus({preventScroll:true})
      }
      wrap.append(b);return wrap
    }))
    layoutClips();fit()
    $('.pins').hidden=false
    const start=duration(clips.slice(0,index)),total=duration(clips)
    const keys=visibleKeys()
    field('keycount').textContent=keys.length?' · '+keys.length+' visible':''
    $('.pins').replaceChildren(...keys.map(k=>{
      const b=document.createElement('button')
      b.className='pin';b.disabled=busy;b.style.left=100*(start+(k.time-c.in)/c.speed)/total+'%'
      b.title='Keyframe at '+time(k.time)+' source';b.setAttribute('aria-label',b.title)
      b.onclick=()=>{stop();select(index,k.time)}
      return b
    }))
    $('.name').textContent=s.name+' · '+s.node.videoWidth+' × '+s.node.videoHeight+' · '+time(s.duration)
    for(const k of ['in','out','left','right']){
      field(k).max=s.duration;field(k).value=+(k==='in'||k==='left'?c.in:c.out).toFixed(3)
    }
    field('speed').value=c.speed;field('vol').value=c.volume;field('percent').textContent=Math.round(c.volume*100)+'%'
    field('undo').disabled=busy||!undo.length;field('redo').disabled=busy||!redo.length
    field('duplicate').disabled=field('split').disabled=busy||clips.length>=maxClips
    field('earlier').disabled=busy||index===0;field('later').disabled=busy||index===clips.length-1
    field('export').disabled=busy||!canExport
    field('fmt').hidden=field('res').hidden=!canExport
    field('info').textContent=canExport?'Real-time recording with audio, targeting 30 fps. First clip sets the frame; other sizes fit inside. Keep this tab visible. Timing, codecs and resolution depend on your browser.':'Video export needs a browser with canvas recording and audio support. You can still save a project.'
    clock()
  }
  function snapshot(){return {clips:clips.slice(),index,pos}}
  function remember(){api.changed?.();stop();undo.push(snapshot());if(undo.length>50)undo.shift();redo=[]}
  function restore(from,to){
    if(!from.length||busy||drag)return
    stop();to.push(snapshot())
    const data=from.pop();api.changed?.();clips=data.clips;index=data.index
    if(clips.length)select(index,data.pos);else paint()
  }
  function patch(changes,t=pos){
    remember();clips[index]={...current(),...changes};select(index,t)
  }
  function move(by){
    remember();const i=index+by;clips.splice(i,0,...clips.splice(index,1));index=i;select(i,pos)
  }
  function jump(t,scroll=true){
    if(!current()||busy||drag)return
    stop()
    const hit=locate(clips,t)
    if(hit.i!==index)select(hit.i,hit.pos)
    else{preview=null;pos=hit.pos;video().currentTime=pos;clock()}
    if(scroll)follow()
  }
  function drawFrame(ctx,v,clip,t){
    const {width:w,height:h}=ctx.canvas
    const k=Math.min(w/v.videoWidth,h/v.videoHeight),a=k*v.videoWidth,b=k*v.videoHeight
    const m=motionAt(clip,t)
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h)
    ctx.save()
    ctx.globalAlpha=m.opacity
    ctx.translate(w*(.5+m.x),h*(.5+m.y))
    ctx.scale(m.zoom,m.zoom);ctx.drawImage(v,-a/2,-b/2,a,b)
    ctx.restore()
  }
  function draw(){drawFrame(render.ctx,video(),current(),pos)}
  function boardIndex(id){
    const i=clips.findIndex(c=>c.id===id)
    check(!dead&&i!==-1,'This video clip is no longer in the sequence.')
    return i
  }
  async function boardPreview(id){
    const clip=clips[boardIndex(id)],s=sources[clip.src]
    const first=sources[clips[0].src].node
    const ratio=Math.min(1,900/Math.max(first.videoWidth,first.videoHeight))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(first.videoWidth*ratio))
    canvas.height=Math.max(1,Math.round(first.videoHeight*ratio))
    // Seek a private decoder to the trimmed midpoint without moving the playhead.
    const v=document.createElement('video'),t=(clip.in+clip.out)/2
    v.preload='auto';v.muted=true;v.playsInline=true
    // WebKit can report readyState 4 but paint black for detached or hidden videos.
    v.className='jv-board-frame';v.inert=true;v.setAttribute('aria-hidden','true')
    document.body.append(v)
    try{
      const metadata=wait(v,'loadedmetadata',previewLife.signal)
      v.src=s.url;await metadata
      const seeked=wait(v,'seeked',previewLife.signal)
      v.currentTime=t;await seeked
      if(v.readyState<2)await wait(v,'loadeddata',previewLife.signal)
      check(clips[boardIndex(id)]===clip&&sources[clips[0].src].node===first,'Sequence changed. Try the preview again.')
      drawFrame(canvas.getContext('2d',{alpha:false}),v,clip,t)
      return canvas.toDataURL('image/jpeg',.9)
    }finally{
      v.pause();v.removeAttribute('src');v.load();v.remove()
      canvas.width=canvas.height=0
    }
  }
  function finish(err){
    stop()
    if(render){
      if(render.stopping)return
      render.stopping=true;render.err=err
      if(render.rec.state!=='inactive')render.rec.stop()
      else render.cleanup()
    }else if(err)report(err)
  }
  async function play(){
    const id=++serial
    playing=true;field('play').textContent='Pause'
    try{
      if(current().volume!==1&&!ac&&context){ensureAudio();sound()}
      if(ac?.state==='suspended')await ac.resume()
      if(id!==serial)return
      const v=video(),c=current()
      if(v.seeking)await wait(v,'seeked')
      if(id!==serial)return
      if(v.readyState<2)await wait(v,'loadeddata')
      if(id!==serial)return
      if(render){
        draw()
        if(render.rec.state==='inactive')render.rec.start(1000)
        else if(render.rec.state==='paused')render.rec.resume()
      }
      await v.play()
      if(id!==serial)return
      let last=performance.now(),prior=v.currentTime
      const tick=()=>{
        if(id!==serial)return
        try{
          if(v.error)throw Error('Decoding interrupted. Try another file.')
          if(v.currentTime!==prior){last=performance.now();prior=v.currentTime}
          if(performance.now()-last>12000)throw Error('Playback stalled. Retry with a smaller clip.')
          pos=clamp(v.currentTime,c.in,c.out);clock()
          if(v.ended||v.currentTime>=c.out){
            if(index+1===clips.length){pos=c.out;clock();finish();return}
            if(render&&render.rec.state==='recording')render.rec.pause()
            select(index+1);play();return
          }
          if(render)draw()
          frame=requestAnimationFrame(tick)
        }catch(e){finish(e)}
      }
      tick()
    }catch(e){if(id===serial)finish(e)}
  }
  async function record(){
    check(!busy&&!drag&&!document.hidden,'Finish trimming and keep the editor visible during export.')
    stop();preview=null;busy=true;paint()
    const before=snapshot(),chunks=[]
    let stream,rec,cleared=false
    const cleanup=()=>{
      if(cleared)return
      cleared=true
      stream?.getVideoTracks().forEach(t=>t.stop())
      const err=render?.err
      render=null;busy=false
      if(dead)return
      if(gain){gain.disconnect();gain.connect(ac.destination)}
      select(before.index,before.pos)
      if(err){report(err);return}
      if(!chunks.length){tell('No video was recorded. Try another format.');return}
      const mime=rec.mimeType||chunks[0].type
      api.download(new Blob(chunks,{type:mime}),'Sequence.'+(mime.includes('mp4')?'mp4':'webm'))
      tell('Video exported. Check playback and sync before sharing.')
    }
    try{
      ensureAudio()
      output??=ac.createMediaStreamDestination()
      await ac.resume()
      if(dead)return
      gain.disconnect();gain.connect(output)
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false})
      const {videoWidth:w,videoHeight:h}=sources[clips[0].src].node
      const k=Math.min(1,Number(field('res').value)*16/9/Math.max(w,h),Number(field('res').value)/Math.min(w,h))
      canvas.width=Math.max(2,2*Math.round(w*k/2));canvas.height=Math.max(2,2*Math.round(h*k/2))
      stream=canvas.captureStream(30)
      stream.addTrack(output.stream.getAudioTracks()[0])
      rec=new MediaRecorder(stream,{mimeType:field('fmt').value,videoBitsPerSecond:Math.min(35000000,Math.max(2500000,canvas.width*canvas.height*5))})
      render={rec,canvas,ctx,cleanup}
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      rec.onerror=()=>{if(render?.rec===rec)finish(Error('Recording failed. Try a smaller resolution or another format.'))}
      rec.onstop=cleanup
      select(0);tell('Recording locally. Keep this tab visible.');play()
    }catch(e){
      if(!render)render={};render.err=e;cleanup()
    }
  }
  function hidden(){
    if(document.hidden&&drag)dragEnd(true)
    if(document.hidden&&render)finish(Error('Export canceled because the tab was hidden.'))
  }
  document.addEventListener('visibilitychange',hidden)
  field('cancel').onclick=()=>finish(Error('Export canceled.'))
  field('export').onclick=run(record)
  field('play').onclick=()=>{
    if(drag)return
    if(playing){stop();return}
    if(pos>=current().out-.001)select(index===clips.length-1?0:index+1)
    play()
  }
  seek.oninput=()=>jump(+seek.value)
  field('zoom').oninput=e=>{
    zoom=2**Number(e.target.value);line.style.width=zoom*100+'%'
    field('scale').textContent=zoom===1?'Fit':zoom+'×'
    ticks();handles();follow()
  }
  function step(n){jump(at()+n/rate)}
  field('prev').onclick=()=>step(-1);field('next').onclick=()=>step(1)
  const sourceGrid=()=>current().in+frameTime((pos-current().in)/current().speed)*current().speed
  function mark(k){
    if(!current()||busy||drag)return
    const c=current(),t=sourceGrid()
    if(t<=c.in||t>=c.out||(k==='out'?t-c.in:c.out-t)/c.speed<1/rate-1e-8){
      tell('Move the playhead inside the clip and leave at least one frame.');return
    }
    patch({[k]:t},k==='in'?t:Math.max(c.in,t-c.speed/rate))
  }
  field('markin').onclick=()=>mark('in');field('markout').onclick=()=>mark('out')
  const scrub=e=>{
    const r=line.getBoundingClientRect(),total=duration(clips)
    const u=clamp((e.clientX-r.left)/r.width,0,1)
    jump(u===1?total:frameTime(u*total),false)
  }
  ruler.onpointerdown=e=>{
    if(e.button||!e.isPrimary||busy||drag||!current())return
    ruler.setPointerCapture(e.pointerId);scrub(e)
  }
  ruler.onpointermove=e=>{if(ruler.hasPointerCapture(e.pointerId))scrub(e)}
  function dragEnd(cancel){
    if(!drag)return
    const {before,k}=drag,t=current()[k]
    drag=null;delete line.dataset.edit
    clips=before.clips;index=before.index;pos=before.pos
    if(cancel||near(t,current()[k])){select(index,pos);return}
    patch({[k]:t},k==='in'?t:Math.max(current().in,t-current().speed/rate))
  }
  for(const edge of edges){
    const k=edge.dataset.edge
    edge.onpointerdown=e=>{
      if(e.button||!e.isPrimary||busy||drag||!current())return
      e.preventDefault();edge.setPointerCapture(e.pointerId);stop()
      drag={before:snapshot(),k,id:e.pointerId,x:e.clientX,scale:duration(clips)/line.clientWidth}
      line.dataset.edit=k
      $('.editor').querySelectorAll('button:not(.edge),input,select').forEach(el=>el.disabled=true)
    }
    edge.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return
      const c=drag.before.clips[index]
      const t=trimEdge(c,k,(e.clientX-drag.x)*drag.scale,source().duration)
      if(near(t,current()[k]))return
      clips[index]={...c,[k]:t}
      pos=k==='in'?t:Math.max(c.in,t-c.speed/rate)
      video().currentTime=pos;layoutClips();clock()
      field(k).value=+t.toFixed(3);field(k==='in'?'left':'right').value=t
      $('.pins').hidden=true
    }
    edge.onpointerup=e=>{if(drag?.id===e.pointerId)dragEnd(false)}
    edge.onpointercancel=edge.onlostpointercapture=e=>{if(drag?.id===e.pointerId)dragEnd(true)}
    edge.onclick=e=>{if(!e.detail)mark(k)}
  }
  function keyframe(values){
    const motion=upsertKey(current(),pos,values)
    preview=null;patch({motion})
  }
  field('key').onclick=run(()=>keyframe({}))
  field('delkey').onclick=()=>patch({motion:current().motion.filter(k=>!near(k.time,pos))})
  field('clearkeys').onclick=()=>patch({motion:[]})
  field('prevkey').onclick=()=>{const k=visibleKeys().reverse().find(k=>k.time<pos-1e-6);if(k){stop();select(index,k.time);follow()}}
  field('nextkey').onclick=()=>{const k=visibleKeys().find(k=>k.time>pos+1e-6);if(k){stop();select(index,k.time);follow()}}
  for(const a of axes){
    const el=field('axis-'+a)
    el.oninput=()=>{
      stop();preview={...motionAt(current(),pos),[a]:el.valueAsNumber/100};showMotion()
    }
    el.onchange=()=>{
      try{keyframe({[a]:el.valueAsNumber/100})}
      catch(e){preview=null;showMotion();report(e)}
    }
    el.onpointercancel=()=>{preview=null;showMotion()}
  }
  function keyboard(e){
    if(dead||busy||!current()||root.hidden||root.closest('[inert],[hidden]')||document.querySelector('dialog[open]')||
      e.defaultPrevented||e.altKey||e.isComposing||e.target.closest?.('input,select,textarea,[contenteditable],[role=tab],dialog'))return
    const k=e.key.toLowerCase()
    if(drag){if(k==='escape'){e.preventDefault();dragEnd(true)}return}
    if(e.ctrlKey||e.metaKey){
      if(k==='z'){e.preventDefault();field(e.shiftKey?'redo':'undo').click()}
      return
    }
    if(k===' '&&e.target.closest?.('button,summary,a'))return
    const actions={' ':()=>field('play').click(),arrowright:()=>step(e.shiftKey?10:1),arrowleft:()=>step(e.shiftKey?-10:-1),
      home:()=>jump(0),end:()=>jump(duration(clips)),i:()=>mark('in'),o:()=>mark('out'),s:()=>field('split').click()}
    if(Object.hasOwn(actions,k)){
      e.preventDefault()
      if(!e.repeat||k.startsWith('arrow'))actions[k]()
    }
  }
  document.addEventListener('keydown',keyboard)
  field('start').onclick=()=>jump(0)
  field('earlier').onclick=()=>move(-1);field('later').onclick=()=>move(1)
  field('undo').onclick=field('recover').firstElementChild.onclick=()=>restore(undo,redo)
  field('redo').onclick=()=>restore(redo,undo)
  field('remove').onclick=()=>{
    remember();clips.splice(index,1);index=Math.max(0,Math.min(index,clips.length-1))
    if(clips.length)select(index);else paint()
  }
  field('split').onclick=run(()=>{
    const next=splitSequence(clips,index,sourceGrid(),issued)
    remember();clips=next;select(index+1)
  })
  field('duplicate').onclick=()=>{
    if(busy||drag||!current()||clips.length>=maxClips)return
    const copy={...current(),id:newClipId(issued)}
    remember();clips.splice(index+1,0,copy);select(index+1);follow()
  }
  field('speed').onchange=e=>patch({speed:+e.target.value})
  field('vol').oninput=e=>field('percent').textContent=Math.round(e.target.value*100)+'%'
  field('vol').onchange=e=>patch({volume:+e.target.value})
  for(const k of ['in','out','left','right']){
    const key=k==='left'||k==='in'?'in':'out'
    if(k==='left'||k==='right')field(k).oninput=e=>{field(key).value=e.target.value}
    field(k).onchange=e=>{
      const t=e.target.valueAsNumber
      if(!Number.isFinite(t)||t<0||t>source().duration||(key==='in'?current().out-t:t-current().in)<.01){
        paint();tell('Set In before Out, inside the source duration.');return
      }
      patch({[key]:t},key==='in'?t:Math.max(current().in,t-.04))
    }
  }
  async function ingest(files,project){
    check(!busy&&!dead&&!drag,'Finish or cancel the current operation first.')
    check(files.length+(project?0:clips.length)<=maxClips,'Maximum 250 clips.')
    stop();busy=true;paint()
    const pending=[]
    try{
      let bytes=project?0:sources.reduce((n,s)=>n+s.blob.size,0)
      for(const item of files){
        const f=project?decode(item,maxBytes-bytes):item
        bytes+=f.size;check(bytes<=maxBytes,'Source media limit: 256 MiB per project, including undo history.')
        pending.push(await openClip(f));check(!dead,'Editor closed.')
      }
      let i=clips.length
      if(project){
        const next=validateSequence(project.clips,pending)
        // Reserve supplied IDs before assigning any missing ones in legacy projects.
        for(const c of next)if(c.id)issued.add(c.id)
        for(const c of next)c.id??=newClipId(issued)
        sources.forEach(release);stage.querySelectorAll('video').forEach(v=>v.remove())
        sources=[];clips=next;undo=[];redo=[];i=0
        resetPreview()
      }else{
        remember()
        pending.forEach((s,j)=>clips.push({id:newClipId(issued),src:sources.length+j,in:0,out:s.duration,speed:1,volume:1}))
      }
      for(const s of pending){sources.push(s);box.append(s.node)}
      pending.length=0
      index=i
      if(clips.length)select(i)
      tell(clips.length+' clips · '+time(duration(clips)))
    }finally{pending.forEach(release);busy=false;if(!dead)paint()}
  }
  const importFiles=async files=>{if(files.length)await ingest(Array.from(files))}
  root.querySelectorAll('.jv [data-add]').forEach(b=>b.onclick=()=>picker.click())
  picker.onchange=()=>{importFiles(picker.files).catch(report);picker.value=''}
  paint()
  function describe(){
    const c=current()
    return {clipCount:clips.length,selectedIndex:c?index:null,totalSeconds:duration(clips),busy,
      active:c?{in:c.in,out:c.out,speed:c.speed,volume:c.volume,sourceSeconds:source().duration}:null}
  }
  return {
    importFiles,describe,boardPreview,
    boardList(){
      return clips.map((c,i)=>{
        const name=((i+1)+'. '+sources[c.src].name).replace(/[\x00-\x1f]/g,' ').slice(0,240)
        return {id:c.id,name,kind:'Clip',selected:i===index}
      })
    },
    boardSelect(id){
      const i=boardIndex(id)
      check(!busy&&!drag,'Finish the current video operation first.')
      stop();select(i);follow()
      return true
    },
    suspend(){
      check(!busy&&!drag,'Finish trimming, importing or cancel video export before switching modes.')
      resetPinch?.();stop()
    },
    apply(changes){
      check(!dead&&!busy&&!drag&&current(),'Open a clip and finish any current operation first.')
      check(changes&&typeof changes==='object'&&!Array.isArray(changes)&&Object.keys(changes).length>0
        &&Object.keys(changes).every(k=>['in','out','speed','volume','motion'].includes(k)),'Choose in, out, speed, volume or motion.')
      const c={...current(),...changes}
      check(c.out<=source().duration,'Out exceeds the source duration.')
      const [valid]=validateSequence([c],sources)
      patch(valid,changes.in??pos)
      return describe()
    },
    async save(){
      check(!busy&&!dead&&!drag,'Wait for the current operation to finish.')
      const ids=[...new Set(clips.map(c=>c.src))],media=[]
      const next=clips.map(c=>({...c,src:ids.indexOf(c.src),...(c.motion?{motion:c.motion.map(k=>({...k}))}:{})}))
      const used=ids.map(i=>sources[i])
      for(const s of used)media.push({name:s.name,data:await encode(s.blob)})
      return {version:1,media,clips:next}
    },
    async load(data){
      check(data?.version===1&&Array.isArray(data.media)&&data.media.length<=maxClips&&Array.isArray(data.clips)&&data.clips.length<=maxClips)
      await ingest(data.media,data)
    },
    destroy(){
      dead=true;stop();observer?.disconnect();document.removeEventListener('keydown',keyboard);document.removeEventListener('visibilitychange',hidden)
      if(render?.rec)finish(Error('Editor closed.'))
      previewLife.abort()
      sources.forEach(release);output?.stream.getTracks().forEach(t=>t.stop());ac?.close();root.replaceChildren()
    }
  }
}
export const video={id:'video',label:'Video',formats:'MP4, WebM, MOV, M4V, MKV, OGV (browser codecs)',mount}
