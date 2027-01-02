import {positions, categories as cats, total, bigTotal, rate, counts, readHistory, importSet, nextNumber} from './state.js?v=6';
import {initEngine} from './island.js?v=6';
const $=s=>document.getElementById(s),book=$('book'),win=$('win');
const oldKey='hit-island-v1',jumboKey='chill-chase-jumbo-1',key='chill-chase-fest-1',settingsKey=oldKey+'-settings';
let previousSet=null,archived=0,skipped=0;
const prefersQuiet=matchMedia('(prefers-reduced-motion:reduce)').matches;
let history=[],canSave=true,settings={sound:true,auto:true,lcd:false},engine,stats,tab='stats',selection=0;
try{
 const saved=localStorage.getItem(key);
 const jumbo=localStorage.getItem(jumboKey);
 previousSet=jumbo===null?localStorage.getItem(oldKey):jumbo==='[]'?jumbo:'{"format":"jumbo-1","marks":'+jumbo+'}';
 if(saved!==null)history=readHistory(saved);
 else if(previousSet){
  const converted=importSet(previousSet);history=converted.marks;archived=converted.archived;
  localStorage.setItem(key,JSON.stringify(history))
 }
 const opt=JSON.parse(localStorage.getItem(settingsKey)||'{}');settings.sound=opt.sound!==false;settings.auto=opt.auto!==false;settings.lcd=opt.lcd===true;
}catch{canSave=false}
let toastTimer;
function toast(msg,ms=1650){
 clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').classList.add('show');
 toastTimer=setTimeout(()=>$('toast').classList.remove('show'),ms)
}
function persist(){
 if(canSave)try{localStorage.setItem(key,JSON.stringify(history))}catch{canSave=false}
 if(!canSave)toast('Session only. Export progress from the menu.',3600)
 refresh()
}
function displayMode(){
 const lcd=settings.lcd;
 document.documentElement.classList.toggle('lcd',lcd);
 document.querySelector('meta[name="theme-color"]').content=lcd?'#dadada':'#2496db';
 $('lcd').setAttribute('aria-pressed',String(lcd));
 $('lcd').title=lcd?'Switch to color':'Switch to black-and-white LCD';
 engine?.setLCD(lcd);
}
function setPrefs(){
 try{localStorage.setItem(settingsKey,JSON.stringify(settings))}catch{}
 $('sound').innerHTML=icon(settings.sound?'sound':'muted');$('sound').title=settings.sound?'Mute sound':'Enable sound';
 $('sound').setAttribute('aria-label',$('sound').title)
}
const icon=name=>'<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
let audio;
function unlock(){
 if(!settings.sound)return;
 try{audio??=new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume().catch(()=>{})}catch{}
}
function fx(big=false){
 if(!settings.sound||!audio)return;
 try{
  const ctx=audio,t=ctx.currentTime;
  function chirp(start,hz,end,duration,gain,kind='sine'){
    const o=ctx.createOscillator(),a=ctx.createGain();o.type=kind;
    o.frequency.setValueAtTime(hz,t+start);o.frequency.exponentialRampToValueAtTime(end,t+start+duration);
    a.gain.setValueAtTime(.0001,t+start);a.gain.linearRampToValueAtTime(gain,t+start+.009);a.gain.exponentialRampToValueAtTime(.0001,t+start+duration);
    o.connect(a);a.connect(ctx.destination);o.start(t+start);o.stop(t+start+duration+.02)
  }
  chirp(0,big?260:690,big?80:1270,big?.31:.145,.17);
  if(big){
    chirp(.01,158,1930,.41,.092,'triangle');chirp(.17,680,2410,.51,.066);
    for(let n=0;n<15;n++){let h=1250+Math.random()*2170;chirp(.27+Math.random()*.67,h,h*1.03,.28,.025)}
  }
 }catch{}
}
let pressTimer=0,held=false,pressedAt=-1;
const numberFor=k=>positions.indexOf(k)+1;
const monoIcons=['◆','★','XL','30','✦','2×'];
const shortcut=k=>'<span class="shortcut">Press <kbd>'+numberFor(k)+'</kbd></span>';
const buttons=cats.map((c,k)=>{
 const btn=document.createElement('button');btn.className=k===0?'spot ultra':'spot';btn.dataset.category=k;btn.style.setProperty('--tag',c.color);btn.title='Key '+numberFor(k)+' • '+c.info+' • Hold for a spot number';btn.setAttribute('aria-keyshortcuts',String(numberFor(k)));
 btn.innerHTML='<span class="plate"><span class="spotname"><span class="number"></span>'+c.label+'</span><span class="spotdata">'+shortcut(k)+'<span class="odds"></span></span></span>';
 $('targets').append(btn);
 btn.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')engine?.hover(k)});
 btn.addEventListener('pointerleave',()=>{engine?.hover(-1);clearTimeout(pressTimer)});
 btn.addEventListener('pointerdown',e=>{held=false;pressedAt=e.timeStamp;clearTimeout(pressTimer);if(e.button!==0)return;
  pressTimer=setTimeout(()=>{if(engine?.prevent())return;held=true;openBook('numbers',k)},515)
 });
 btn.addEventListener('contextmenu',e=>{e.preventDefault();openBook('numbers',k)});
 btn.addEventListener('click',e=>{
  if(e.detail&&(held||engine?.prevent()))return; if(e.detail&&pressedAt>=0&&e.timeStamp-pressedAt>=515){openBook('numbers',k);return}mark(k);
 });
 return btn
});
for(const k of positions)$('targets').append(buttons[k]);
for(const name of ['pointerup','pointercancel'])addEventListener(name,()=>clearTimeout(pressTimer));
let focused=-1, inspected=false, claimStart=null;
function focusPrize(k,expand=false){
 focused=k;inspected=expand;
 $('prizeActions').hidden=k<0;
 if(k<0)return;
 const c=cats[k];
 $('prizeActions').style.setProperty('--tag',c.color);
 $('targetName').classList.toggle('jumbo',k===2||k===5);
 $('targetName').innerHTML='<span class="number"></span>'+c.label;
 $('targetOdds').innerHTML=shortcut(k)+'<span class="odds"></span>';
 $('targetInfo').textContent=c.info;
 updateFocus();
}
function updateFocus(){
 const k=focused;
 $('walkUndo').disabled=!history.length;
 if(k<0)return;
 const n=nextNumber(history,k);
 $('targetName').firstElementChild.textContent=stats.remaining[k];
 $('targetName').setAttribute('aria-label',cats[k].label+', '+stats.remaining[k]+' left');
 $('targetOdds').lastElementChild.textContent=stats.percent[k];
 $('claim').textContent=n?'Claim #'+n:'Sold out';
 $('claim').disabled=!n;
 $('inspectDetails').hidden=!inspected;
 $('inspect').setAttribute('aria-expanded',String(inspected));
 $('inspect').textContent=inspected?'Close':'Inspect';
}
function toggleInspect(){
 if(focused<0)return;
 inspected=!inspected;updateFocus()
}
$('inspect').onclick=toggleInspect;
$('exact').onclick=()=>{if(focused>=0)openBook('numbers',focused)};
$('claim').onpointerdown=()=>{claimStart=[focused,nextNumber(history,focused)]};
$('claim').onclick=e=>{
 // A moving player should never claim a different item on pointer release.
 if(focused<0||book.open||!engine?.exploring)return;
 const n=nextNumber(history,focused);
 if(e.detail&&(!claimStart||focused!==claimStart[0]||n!==claimStart[1]))return;
 claimStart=null;mark(focused,n)
};
$('walkUndo').onclick=()=>undo();
function refresh(){
 stats=counts(history);
 $('left').textContent=stats.left;$('bar').style.width=(stats.left/total*100)+'%';
 $('hitcount').textContent=stats.big+' big hit'+(stats.big===1?'':'s')+' left';$('hitrate').textContent=stats.chance;
 $('undo').disabled=history.length===0;$('undo').title=history.length?'Undo '+cats[history.at(-1).k].name+' #'+history.at(-1).n:'Nothing marked yet';
 $('hint').hidden=false;
 buttons.forEach((btn,i)=>{
  btn.querySelector('.number').textContent=stats.remaining[i];
  btn.querySelector('.odds').textContent=stats.percent[i];
  btn.disabled=stats.remaining[i]===0;
  btn.classList.toggle('sold',btn.disabled);
  btn.setAttribute('aria-label','Mark '+cats[i].label+', key '+numberFor(i)+', '+stats.remaining[i]+' left, '+stats.percent[i]+' of remaining spots')
 });
 engine?.setCounts(stats.remaining);updateFocus();
}
function mark(k,n=nextNumber(history,k)){
 if(!win.hidden||!n||n>cats[k].max||history.some(v=>v.k===k&&v.n===n))return;
 unlock();inspected=false;let event={k,n,t:Date.now()};history.push(event);persist();
 if(book.open)book.close();engine?.hover(-1);
 $('announce').textContent=cats[k].name+' marked. '+stats.left+' remaining.';
 if(k!==4||!stats.left)celebrate(event);else {
  fx();engine?.bounce(k);toast('CN/JP Pack marked  •  '+stats.remaining[4]+' left',1150)
 }
}
function undo(index=history.length-1){
 if(index<0||index>=history.length)return;
 const [e]=history.splice(index,1);persist();unlock();fx();
 $('announce').textContent=cats[e.k].name+' #'+e.n+' restored. '+stats.left+' remaining.';
 toast(cats[e.k].name+' #'+e.n+' restored');
 if(book.open)renderBook()
}
function particles(color){
 const canvas=$('confetti'),ctx=canvas.getContext('2d');
 const start=performance.now();let w=canvas.width=innerWidth,h=canvas.height=innerHeight;
 const palette=settings.lcd?['#181818','#fafafa','#888','#ddd','#fff','#484848']:['#ffed44','#fff','#84ffcd','#ff5468','#38dbff',color];
 let list=Array.from({length:155},(_,i)=>({
  x:w*.5,y:h*.46,a:Math.random()*Math.PI*2,s:3+Math.random()*6,
  dx:(Math.random()-.5)*w*1.62,dy:-(Math.random()*.99+.13)*h,spin:Math.random()*12+3,c:palette[i%palette.length]
 }));
 function draw(time){
  if(win.hidden||start<recentWin-2)return;
  const t=(time-start)/1000;ctx.clearRect(0,0,w,h);
  for(const p of list){
    const x=p.x+p.dx*(1-Math.exp(-t*1.95))*.77+Math.sin(t*6+p.a)*18,y=p.y+p.dy*t+(.46*h)*t*t;
    ctx.save();ctx.fillStyle=p.c;ctx.translate(x,y);ctx.rotate(p.a+t*p.spin);
    ctx.fillRect(-p.s*.58,-p.s,.97*p.s*Math.cos(p.a+t*8),2*p.s);ctx.restore();
  }
  if(t<3.4)requestAnimationFrame(draw);else ctx.clearRect(0,0,w,h)
 }
 if(!prefersQuiet)requestAnimationFrame(draw)
}
let winTimer, recentWin=0,priorFocus,replaying=false;
function celebrate(e,replay=false){
 if(!win.hidden)return;
 if(book.open)book.close();clearTimeout(toastTimer);$('toast').classList.remove('show');
 replaying=replay;priorFocus=document.activeElement;let c=cats[e.k];
 recentWin=performance.now();win.hidden=false;win.scrollTop=win.scrollLeft=0;win.dataset.mono=monoIcons[e.k];win.dataset.icon=['💎','💰','🌟','⚡','💩','🃏🃏'][e.k];$('game').classList.add('splash');$('hud').inert=$('explore').inert=true;win.style.setProperty('--celebrate',c.glow);
 $('victory').classList.toggle('pair',e.k===5);
 $('victory').textContent=c.name.toUpperCase()+' #'+e.n;
 win.querySelector('.kicker').textContent=replay?'HIT REPLAY':!stats.left?'SET COMPLETE!':e.k===0?'':'BIG HIT!';
 $('detail').textContent=[ 'End-of-show reveal','Instant reveal!','Rip 1 jumbo pack live','30th Celebrations CN','CN/JP booster pack','Rip 2 booster packs live'][e.k];
 $('result').textContent=stats.remaining[e.k]+' of '+c.max+' left  •  '+stats.left+' spots remaining';
 $('skip').focus({preventScroll:true});
 unlock();fx(true);try{engine?.show(e.k)}catch{win.classList.add('lite')}
 particles(c.glow);
 if(settings.auto)winTimer=setTimeout(closeWin,3650)
}
function closeWin(){
 if(win.hidden)return;
 clearTimeout(winTimer);win.hidden=true;$('game').classList.remove('splash');$('hud').inert=$('explore').inert=false;engine?.hide();
 if(priorFocus?.isConnected)priorFocus.focus({preventScroll:true})
}
win.addEventListener('click',()=>{if(performance.now()-recentWin>175)closeWin()});
$('undo').onclick=()=>undo();$('sound').onclick=()=>{settings.sound=!settings.sound;setPrefs();unlock();fx()};
$('lcd').onclick=()=>{
 settings.lcd=!settings.lcd;
 setPrefs();displayMode();
 $('announce').textContent=settings.lcd?'Black-and-white LCD on':'Color display on'
};
$('log').onclick=()=>openBook('numbers',0);$('total').onclick=$('hits').onclick=()=>openBook('stats');$('menu').onclick=()=>openBook('menu');
function exploring(on){
 if(!engine)return;
 book.close();$('hud').hidden=on;$('explore').hidden=!on;engine.explore(on)
}
$('back').onclick=()=>exploring(false);$('hint').onclick=()=>exploring(true);
function openBook(target,k=selection){
 if(!win.hidden)return;engine?.pauseInput();tab=target;selection=k;
 if(!book.open)book.showModal();renderBook()
}
const action=(id,label,style='control')=>'<button data-action="'+id+'" class="'+style+'">'+label+'</button>';
let requested;
function renderBook(){
 const isTab=['stats','numbers','history'].includes(tab);
 const h=history.length,pct=rate(h,total);
 const title=isTab?'Logbook':tab==='menu'?'Game menu':tab==='reset'?'Reset this set?':tab==='restore'?'Restore progress?':'Marked spot';
 let body='';
 if(tab==='stats'){
  body='<div class="summary"><div><b>'+h+' / 420</b><span>Marked</span></div><div><b>'+pct+'</b><span>Complete</span></div><div><b>'+stats.left+'</b><span>Left</span></div></div>';
  body+='<table class="logtable"><thead><tr><th>Category</th><th>Left</th><th>Of 420</th><th>Now</th></tr></thead><tbody>';
  cats.forEach((c,i)=>{body+='<tr><td><i class="swatch" style="background:'+c.color+'"></i>'+c.label+'</td><td>'+stats.remaining[i]+'/'+c.max+'</td><td>'+rate(c.max,total)+'</td><td>'+stats.percent[i]+'</td></tr>'});
  body+='<tr><td>All big hits</td><td>'+stats.big+'/'+bigTotal+'</td><td>'+rate(bigTotal,total)+'</td><td>'+stats.chance+'</td></tr></tbody></table><p class="ratelegend">“Of 420” shows the original mix. “Now” shows each category’s share of the remaining spots. Big hits include everything except CN/JP packs.</p>';
 }else if(tab==='numbers'){
   let c=cats[selection];body='<div class="choices">'+cats.map((item,i)=>action('choose-'+i,item.label,'flat '+(i===selection?'on':''))).join('')+'</div>';
   body+='<p>'+c.info+'</p><p class="small">Tap a number to mark it. Tap a crossed-off number to restore or replay it.</p>';
   body+='<div class="grid">';
   let set=new Set(history.filter(e=>e.k===selection).map(e=>e.n));
   for(let n=1;n<=c.max;n++)body+='<button class="key '+(set.has(n)?'done':'')+'" aria-pressed="'+set.has(n)+'" data-action="pick-'+n+'">'+n+'</button>';
   body+='</div>';
 }else if(tab==='history'){
   body=h?'<h3>'+h+' marked</h3>':'<h3>No spots marked yet</h3><p>Tap any item on the island to record it. Hold an item to choose its number.</p>';
   for(let i=h-1;i>=0;i--){
     const e=history[i];
     body+='<div class="history"><span>'+cats[e.k].name+' #'+e.n+'<time>'+new Date(e.t).toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'})+'</time></span>'+action('replay-'+i,'Replay','flat')+action('fix-'+i,'Restore','flat')+'</div>';
   }
 }else if(tab==='menu'){
   body='<div class="keyguide">'+positions.map((k,i)=>'<span><kbd>'+(i+1)+'</kbd>'+cats[k].label+'</span>').join('')+'<span><kbd>0</kbd>Undo</span></div><div class="rows">'+(engine?action('explore',icon('compass')+'Explore the village','control primary'):'')+action('preview','Preview a big hit')+action('auto',settings.auto?'Celebrations • Auto-close':'Celebrations • Tap to close')+action('export','Save progress to file')+(previousSet&&previousSet!=='[]'?action('backup','Save previous set to file'):'')+action('import','Load progress from file')+action('reset','Reset set','control danger')+'</div><input type="file" accept=".json,application/json" hidden id="picker"><p class="small ratelegend">Tap an item in the main view to mark the next available number. Hold it to pick a number. Move with the stick or WASD. Aim at a prize or tap it to inspect. Use Claim to mark the spot. Badges show how many are left. Press 1–6 to claim in either view. Press 0 to undo, E to inspect, F to claim the highlighted prize, N to choose a spot, L for the logbook, and Esc to go back.</p><p class="small">'+(canSave?'Progress saves in this browser. Save a file to move to another device.':'Browser storage is unavailable. Save a file before closing.')+'</p>';
 }else if(tab==='reset'||tab==='restore'){
   body='<p>'+(tab==='restore'?'Replace your current progress with '+requested.length+' marked spots from this file?'+(skipped?' '+skipped+' marks belong to prizes outside this set and will stay in the original file.':''):'Clear '+h+' marked spots and start again with 420?')+'</p><div class="rows">'+action('confirm',tab==='reset'?'Clear all marks':'Load saved set','control danger')+action('cancel','Cancel')+'</div>';
 }else{
   let e=history[requested];if(!e)return openBook('history');
   body='<h3>'+cats[e.k].name+' #'+e.n+'</h3><div class="rows">'+action('replay-'+requested,'Replay celebration','control primary')+action('fix-'+requested,'Restore this spot')+action('numbers','Back to numbers')+'</div>'
 }
 $('bookinside').innerHTML='<div class="bookhead"><h2 id="dialogtitle">'+title+'</h2>'+action('close',icon('close'),'round')+'</div>'+(isTab?'<div class="tabs">'+['stats','numbers','history'].map((name,i)=>'<button aria-pressed="'+(name===tab)+'" data-action="'+name+'">'+['Set stats','By number','History'][i]+'</button>').join('')+'</div>':'')+'<div class="bookbody">'+body+'</div>';
 book.setAttribute('aria-labelledby','dialogtitle');book.querySelector('[data-action=close]').setAttribute('aria-label','Close');
 book.querySelector('[data-action=close]').focus({preventScroll:true});
 if($('picker'))$('picker').onchange=async e=>{
  let file=e.target.files[0];if(!file)return;
  try{if(file.size>85000)throw Error();const data=importSet(await file.text());requested=data.marks;skipped=data.archived;openBook('restore')}
  catch{book.close();toast('This file isn’t a valid Chill & Chase Island save.',3400)}
 }
}
book.addEventListener('click',e=>{
 const b=e.target.closest('button');
 if(!b){if(e.target===book)book.close();return}
 const [act,arg]=b.dataset.action.split('-'),n=Number(arg);
 switch(act){
 case 'close':book.close();break;
 case 'choose':openBook('numbers',n);break;
 case 'pick':{let i=history.findIndex(v=>v.k===selection&&v.n===n);
  if(i>=0){requested=i;openBook('item')}else mark(selection,n);break}
 case 'replay':celebrate(history[n],true);break;
 case 'fix':if(tab==='item')tab='numbers';undo(n);break;
 case 'auto':settings.auto=!settings.auto;setPrefs();renderBook();break;
 case 'preview':celebrate({k:0,n:nextNumber(history,0)||1},true);win.querySelector('.kicker').textContent='PREVIEW';break;
 case 'explore':exploring(true);break;
 case 'backup':
 case 'export':{
 const a=document.createElement('a'),backup=act==='backup';
 const json=backup?previousSet:JSON.stringify({format:'fest-1',marks:history});
 a.download=backup?'Chill-and-Chase-Previous-Set.json':'Chill-and-Chase-Fest-'+history.length+'-marked.json';
 a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);break}
 case 'import':$('picker').click();break;
 case 'confirm':history=tab==='reset'?[]:requested;persist();book.close();toast(history.length+' spots marked');break;
 case 'cancel':openBook('menu');break;
 default:openBook(act)
 }
});
window.addEventListener('keydown',e=>{
 if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||book.open||e.isComposing)return;
 let code=e.key.toLowerCase();
 const digit=/^[0-6]$/.test(code)?Number(code):/^Numpad[0-6]$/.test(e.code)?Number(e.code.slice(-1)):-1;
 if(digit===0||code==='z'){
  e.preventDefault();
  if(!win.hidden){closeWin();if(replaying)return}
  undo();return
 }
 if(!win.hidden){if(['escape','enter',' '].includes(code)){e.preventDefault();closeWin()}return}
 if(digit>0){
  e.preventDefault();
  const k=positions[digit-1];
  if(!stats.remaining[k]){toast(cats[k].label+' sold out');return}
  mark(k);return
 }
 if(engine?.exploring){
  if(code==='escape'){if(inspected)toggleInspect();else exploring(false)}
  if(code==='e')toggleInspect();
  if(code==='f'&&focused>=0)mark(focused);
  if(code==='n'&&focused>=0)openBook('numbers',focused);

  if(code==='l')openBook('numbers',Math.max(focused,0));
  return
 }
 if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(code))exploring(true);


 if(code==='l')openBook('numbers');
 if(code==='escape')openBook('menu')
});
window.addEventListener('storage',e=>{
 if(e.key!==key)return;
 try{history=readHistory(e.newValue||'[]');refresh();closeWin();if(book.open)book.close();toast('Set updated in another tab')}catch{}
});
setPrefs();displayMode();refresh();
try{
 engine=initEngine(buttons,focusPrize);engine.setCounts(stats.remaining);engine.setLCD(settings.lcd)
}catch(err){
 console.error(err);win.classList.add('lite');$('game').classList.add('no3d');$('fallback').hidden=false;
 buttons.forEach((b,i)=>{b.dataset.mono=monoIcons[i];b.dataset.icon=['💎','🛍️','🌟','30','💩','🃏🃏'][i]});

 toast('3D graphics unavailable. Tracking is still active.',4200)
}
$('loading').style.opacity=0;setTimeout(()=>$('loading').remove(),320);
if(!canSave)toast('Session only. Export progress from the menu.',4500);
else if(archived)toast(archived+' old '+(archived===1?'mark belongs':'marks belong')+' to replaced spots. The previous set is saved in the menu.',6500)

