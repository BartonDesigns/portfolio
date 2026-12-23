// Check for a newer encrypted sheet while the project password is being
// entered. No artwork or credentials are requested by this status check.
const label=document.querySelector('#je-gate .eyebrow');
if(label){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),8000);
  try{
    const reply=await fetch('https://parallax-review-barton.justchilldudeitsgood.chatgpt.site/live',{
      method:'HEAD',cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal
    });
    const revision=reply.headers.get('X-Revision');
    if(!reply.ok||!/^\d+$/.test(revision||''))throw Error('Unavailable');
    label.textContent=Number(revision)>0?'Private review · Live updates':'Private review · 14 concepts';
  }catch{
    label.textContent='Private review · Updates paused';
  }finally{clearTimeout(timer)}
}
