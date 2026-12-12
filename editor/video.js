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
export function validateSequence(clips,sources){
  check(Array.isArray(clips)&&clips.length<=maxClips)
  return clips.map(c=>{
    check(c&&Number.isInteger(c.src)&&sources[c.src]&&[c.in,c.out,c.speed,c.volume].every(Number.isFinite))
    check(c.in>=0&&c.out>c.in&&c.out<=sources[c.src].duration+.005&&c.in<sources[c.src].duration)
    check([.5,.75,1,1.25,1.5,2].includes(c.speed)&&c.volume>=0&&c.volume<=1)
    return {src:c.src,in:c.in,out:Math.min(c.out,sources[c.src].duration),speed:c.speed,volume:c.volume}
  })
}
export function splitSequence(clips,i,t){
  const c=clips[i]
  check(c&&Number.isFinite(t)&&t-c.in>=.05&&c.out-t>=.05,'Move at least 0.05 s away from either end to split.')
  check(clips.length<maxClips,'Maximum 250 clips per sequence.')
  return [...clips.slice(0,i),{...c,out:t},{...c,in:t},...clips.slice(i+1)]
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
function wait(v,event,limit=12000){
  return new Promise((resolve,reject)=>{
    const finish=e=>{
      clearTimeout(timer)
      for(const k of [event,'error','abort'])v.removeEventListener(k,finish)
      if(e?.type===event)resolve()
      else reject(new Error('Cannot decode this clip. Try a browser-supported MP4 or WebM.'))
    }
    const timer=setTimeout(finish,limit)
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
.jv video{width:100%;height:100%;object-fit:contain;position:absolute;inset:0}
.jv .welcome{background:#f0f2f7;color:#414657;text-align:center;position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:12px;padding:12px}
.jv .screen:has(.welcome:not([hidden])){height:clamp(260px,calc(100dvh - 178px),820px)}.jv .welcome strong{font-size:20px;letter-spacing:-.5px}.jv .note{font-size:13px;color:#67707f}
.jv .readout{font:13px ui-monospace,monospace;white-space:nowrap}
.jv .strip{display:flex;gap:3px;overflow:auto;padding:3px 0}.jv .strip button{min-width:100px;text-align:left;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;background:#edf0f6;border-color:transparent}
.jv .strip button[aria-pressed=true]{background:#e1e7ff;border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.jv .strip small{display:block;font-size:12px;color:#555e74}.jv .editor{min-width:0;display:grid;gap:10px}.jv .fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(215px,100%),1fr));gap:16px}
.jv .fields label{min-width:0;display:grid;align-content:start;gap:6px}.jv .fields input[type=number]{width:100px}
.jv .output{border-top:1px solid #dfe2e8;padding-top:14px;display:grid;gap:8px}
.jv .seek{flex:1 1 150px}.jv .name{font-weight:600;max-width:100%;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.jv progress{accent-color:var(--accent);flex:1;min-width:80px}
@media(max-width:600px){.jv .fields{grid-template-columns:1fr 1fr;gap:12px}.jv button,.jv select,.jv input[type=number]{min-height:42px;font-size:16px}.jv .seek{order:5;flex-basis:100%}.jv .readout{margin-left:auto}}
`
function mount(root,api){
  root.innerHTML=`<style>${css}</style><section class="jv" aria-label="Video editor">
  <input hidden type=file multiple accept="video/*,.mkv,.m4v">
  <div class="screen"><div class="welcome"><strong>Start a sequence</strong><span class="note">MP4, WebM, MOV and other videos your browser can decode</span><button class="jvmain" data-add>Add videos</button></div></div>
  <div class="bar" data-record hidden><progress max="1" value="0"></progress><span class="readout"></span><button data-cancel>Cancel export</button></div>
  <div class="editor" hidden>
    <div class="bar"><button data-play class="jvmain">Play</button><button data-start>Restart</button><input type=range class="seek" aria-label="Sequence playhead" step=".001" min="0" value="0"><output class="readout"></output></div>
    <div class="strip" aria-label="Clips"></div>
    <div class="bar"><button data-add>Add videos</button><button data-split>Split</button><button data-earlier>Earlier</button><button data-later>Later</button><button data-remove>Remove</button><button class="push" data-undo>Undo</button><button data-redo>Redo</button></div>
    <div class="name"></div>
    <div class="fields">
      <label><span class="bar">In (s)<input type=number min="0" step=".001" class="push" data-in></span><input type=range aria-label="Trim start" min="0" step=".001" data-left></label>
      <label><span class="bar">Out (s)<input type=number min="0" step=".001" class="push" data-out></span><input type=range aria-label="Trim end" min="0" step=".001" data-right></label>
      <label>Speed<select data-speed><option>0.5</option><option>0.75</option><option selected>1</option><option>1.25</option><option>1.5</option><option>2</option></select></label>
      <label>Audio level <span data-percent></span><input type=range min="0" max="1" step=".01" value="1" data-vol></label>
    </div>
    <div class="output"><div class="bar"><select aria-label="Output resolution" data-res><option value="1080">Up to 1080p</option><option value="720">Up to 720p</option><option value="2160">Up to 4K</option></select><select aria-label="File format" data-fmt></select><button class="jvmain push" data-export>Export video</button></div><div class="note" data-info></div></div>
  </div><div class="bar" hidden data-recover><button>Undo removal</button></div>
  </section>`
  const $=s=>root.querySelector('.jv '+s),field=k=>$('[data-'+k+']')
  const stage=$('.screen'),seek=$('.seek'),strip=$('.strip'),picker=$('input[type=file]')
  const context=window.AudioContext||window.webkitAudioContext
  const formats=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']
  const canRecord=context&&window.MediaRecorder?.isTypeSupported&&HTMLCanvasElement.prototype.captureStream
  if(canRecord)for(const t of ['mp4','webm']){
    const mime=formats.find(x=>x.startsWith('video/'+t)&&MediaRecorder.isTypeSupported(x))
    if(mime)field('fmt').add(new Option(t==='mp4'?'MP4':'WebM',mime))
  }
  const canExport=!!field('fmt').length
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
  function clock(){
    if(!clips.length||dead)return
    const c=current(),t=duration(clips.slice(0,index))+(pos-c.in)/c.speed,total=duration(clips)
    seek.max=total;seek.value=t;$('output').textContent=time(t)+' / '+time(total)
    if(render){$('progress').value=t/total;$('[data-record] span').textContent=time(t)+' / '+time(total)}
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
    index=i;const c=current(),v=video()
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
    if(empty){for(const s of sources)s.node.hidden=true;return}
    const c=current(),s=source()
    strip.replaceChildren(...clips.map((item,i)=>{
      const b=document.createElement('button'),name=sources[item.src].name
      b.textContent=(i+1)+'. '+name;b.title=name;b.disabled=busy
      b.setAttribute('aria-pressed',i===index);b.style.flex=length(item)+' 0 0px'
      const d=document.createElement('small');d.textContent=time(length(item));b.append(d)
      b.onclick=()=>{stop();select(i)}
      return b
    }))
    $('.name').textContent=s.name+' · '+s.node.videoWidth+' × '+s.node.videoHeight+' · '+time(s.duration)
    for(const k of ['in','out','left','right']){
      field(k).max=s.duration;field(k).value=+(k==='in'||k==='left'?c.in:c.out).toFixed(3)
    }
    field('speed').value=c.speed;field('vol').value=c.volume;field('percent').textContent=Math.round(c.volume*100)+'%'
    field('undo').disabled=busy||!undo.length;field('redo').disabled=busy||!redo.length
    field('earlier').disabled=busy||index===0;field('later').disabled=busy||index===clips.length-1
    field('export').disabled=busy||!canExport
    field('fmt').hidden=field('res').hidden=!canExport
    field('info').textContent=canExport?'Real-time recording with audio, targeting 30 fps. First clip sets the frame; other sizes fit inside. Keep this tab visible. Timing, codecs and resolution depend on your browser.':'Video export needs a browser with canvas recording and audio support. You can still save a project.'
    clock()
  }
  function snapshot(){return {clips:clips.slice(),index,pos}}
  function remember(){stop();undo.push(snapshot());if(undo.length>50)undo.shift();redo=[]}
  function restore(from,to){
    if(!from.length||busy)return
    stop();to.push(snapshot())
    const data=from.pop();clips=data.clips;index=data.index
    if(clips.length)select(index,data.pos);else paint()
  }
  function patch(changes,t=pos){
    remember();clips[index]={...current(),...changes};select(index,t)
  }
  function move(by){
    remember();const i=index+by;clips.splice(i,0,...clips.splice(index,1));index=i;select(i,pos)
  }
  function jump(t){
    stop()
    for(let i=0;i<clips.length;i++){
      const c=clips[i]
      if(t<length(c)||i===clips.length-1){select(i,c.in+t*c.speed);return}
      t-=length(c)
    }
  }
  function draw(){
    const {ctx,canvas}=render,v=video(),w=canvas.width,h=canvas.height
    const k=Math.min(w/v.videoWidth,h/v.videoHeight),a=k*v.videoWidth,b=k*v.videoHeight
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);ctx.drawImage(v,(w-a)/2,(h-b)/2,a,b)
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
    check(!busy&&!document.hidden,'Keep the editor visible during export.')
    stop();busy=true;paint()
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
  function hidden(){if(document.hidden&&render)finish(Error('Export canceled because the tab was hidden.'))}
  document.addEventListener('visibilitychange',hidden)
  field('cancel').onclick=()=>finish(Error('Export canceled.'))
  field('export').onclick=run(record)
  field('play').onclick=()=>{
    if(playing){stop();return}
    if(pos>=current().out-.001)select(index===clips.length-1?0:index+1)
    play()
  }
  seek.oninput=()=>jump(+seek.value)
  field('start').onclick=()=>jump(0)
  field('earlier').onclick=()=>move(-1);field('later').onclick=()=>move(1)
  field('undo').onclick=field('recover').firstElementChild.onclick=()=>restore(undo,redo)
  field('redo').onclick=()=>restore(redo,undo)
  field('remove').onclick=()=>{
    remember();clips.splice(index,1);index=Math.max(0,Math.min(index,clips.length-1))
    if(clips.length)select(index);else paint()
  }
  field('split').onclick=run(()=>{
    const next=splitSequence(clips,index,pos)
    remember();clips=next;select(index+1)
  })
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
    check(!busy&&!dead,'Finish or cancel the current operation first.')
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
        sources.forEach(release);stage.querySelectorAll('video').forEach(v=>v.remove())
        sources=[];clips=next;undo=[];redo=[];i=0
      }else{
        remember()
        pending.forEach((s,j)=>clips.push({src:sources.length+j,in:0,out:s.duration,speed:1,volume:1}))
      }
      for(const s of pending){sources.push(s);stage.append(s.node)}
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
    importFiles,describe,
    suspend(){
      check(!busy,'Finish importing or cancel video export before switching modes.')
      stop()
    },
    apply(changes){
      check(!dead&&!busy&&current(),'Open a clip and finish any current operation first.')
      check(changes&&typeof changes==='object'&&!Array.isArray(changes)&&Object.keys(changes).length>0
        &&Object.keys(changes).every(k=>['in','out','speed','volume'].includes(k)),'Choose in, out, speed or volume.')
      const c={...current(),...changes}
      check(c.out<=source().duration,'Out exceeds the source duration.')
      const [valid]=validateSequence([c],sources)
      patch(valid,changes.in??pos)
      return describe()
    },
    async save(){
      check(!busy&&!dead,'Wait for the current operation to finish.')
      const ids=[...new Set(clips.map(c=>c.src))],media=[]
      const next=clips.map(c=>({...c,src:ids.indexOf(c.src)}))
      const used=ids.map(i=>sources[i])
      for(const s of used)media.push({name:s.name,data:await encode(s.blob)})
      return {version:1,media,clips:next}
    },
    async load(data){
      check(data?.version===1&&Array.isArray(data.media)&&data.media.length<=maxClips&&Array.isArray(data.clips)&&data.clips.length<=maxClips)
      await ingest(data.media,data)
    },
    destroy(){
      dead=true;stop();document.removeEventListener('visibilitychange',hidden)
      if(render?.rec)finish(Error('Editor closed.'))
      sources.forEach(release);output?.stream.getTracks().forEach(t=>t.stop());ac?.close();root.replaceChildren()
    }
  }
}
export const video={id:'video',label:'Video',formats:'MP4, WebM, MOV, M4V, MKV, OGV (browser codecs)',mount}
