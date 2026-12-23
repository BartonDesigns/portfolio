// SPDX-License-Identifier: MIT
// Preserve the original v1 database and its string keys. A draft's encrypted
// index lives beside its sealed project. Snapshots use disjoint [key,id] keys.
const database='josh-studio-workspaces', table='drafts';
const request=req=>new Promise((resolve,reject)=>{
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
});

export function retainedVersions(rows){
  const keep=new Set(rows.filter(r=>r.kind==='safety').slice(0,20));
  const autos=rows.filter(r=>r.kind==='auto');
  for(const row of autos.slice(0,30))keep.add(row);
  // Pick older anchors oldest-first so a rapid sequence of edits cannot
  // keep pushing an existing anchor forward by a few seconds at a time.
  let last=-Infinity;
  const anchors=[];
  for(const row of autos.slice(30).reverse()){
    if(row.time-last<120000)continue;
    last=row.time;
    anchors.push(row);
  }
  for(const row of anchors.slice(-12))keep.add(row);
  return rows.filter(r=>r.kind==='named'||keep.has(r));
}

export async function draftStore(key,vault){
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open(database,1);
    req.onupgradeneeded=()=>req.result.createObjectStore(table);
    req.onsuccess=()=>resolve(req.result);
    req.onerror=req.onblocked=()=>reject(Error('Local draft storage is unavailable.'));
  });
  db.onversionchange=()=>db.close();
  const read=id=>request(db.transaction(table).objectStore(table).get(id));
  async function previous(id){
    const record=await read(id);
    if(!record)throw Error('This saved copy is no longer available.');
    return vault.read(record.sealed);
  }
  let head=await read(key);
  let project=head?await vault.read(head.sealed):null;
  let index=head?.history?await vault.read(head.history):{time:0,versions:[]};
  if(!Array.isArray(index.versions))throw Error('Could not read local version history.');

  // Complete every asynchronous encryption step *before* opening the
  // read/write transaction. The head, new versions and pruning commit together.
  function commit(next,snapshots,removed){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(table,'readwrite',{durability:'strict'});
      const store=tx.objectStore(table);
      const check=store.get(key);
      let failure;
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(failure||Error(tx.error?.name==='QuotaExceededError'?
        'Browser storage is full. Download your current project before closing.':
        'Could not save your local draft. Download a copy before closing.'));
      check.onsuccess=()=>{
        if((check.result?.revision||0)!==(head?.revision||0)){
          failure=Error('Another tab saved a newer draft. Download your copy before reloading.');
          tx.abort();return;
        }
        try{
          for(const {id} of removed)store.delete([key,id]);
          for(const {id,sealed} of snapshots)store.add({sealed},[key,id]);
          store.put(next,key);
        }catch(error){failure=error;tx.abort()}
      };
    });
  }

  async function update(data,kind,label,before){
    const time=Date.now(),snapshots=[],rows=[...index.versions];
    function add(kind,label,time,active,sealed){
      const id=crypto.randomUUID?.()||crypto.getRandomValues(new Uint32Array(4)).join('-');
      rows.unshift({id,kind,label,time,active});
      snapshots.push({id,sealed});
      return id;
    }
    const prior=head&&JSON.stringify(project);
    const same=head&&prior===JSON.stringify(data);
    if(same&&kind==='auto')return;
    const sealed=same?head.sealed:await vault.seal(data);
    const savedBefore=kind==='safety'&&head&&prior===JSON.stringify(before);
    if(head&&!same&&!savedBefore){
      add('auto',index.time?'Autosave':'Previous draft',index.time,project.active,head.sealed);
    }
    let id;
    if(kind==='named'){
      id=add('named',label,time,data.active,sealed);
    }else if(kind==='safety'){
      id=add('safety',label,time,before.active,savedBefore?head.sealed:await vault.seal(before));
    }
    const versions=retainedVersions(rows);
    const kept=new Set(versions);
    const nextIndex={time,versions};
    const next={sealed,revision:(head?.revision||0)+1,history:await vault.seal(nextIndex)};
    await commit(next,snapshots.filter(s=>versions.some(v=>v.id===s.id)),rows.filter(v=>!kept.has(v)));
    project=data;head=next;index=nextIndex;
    return id;
  }

  // Queue same-tab actions, including a restore immediately after a dirty edit.
  let pending=Promise.resolve();
  function enqueue(data,kind,label,before){
    // Capture the caller's state now, even if a prior save is still pending.
    const snapshot=structuredClone(data),backup=before&&structuredClone(before);
    const result=pending.then(()=>update(snapshot,kind,label,backup));
    pending=result.catch(()=>{});
    return result;
  }
  return {
    get project(){return structuredClone(project)},
    get time(){return index.time},
    write:data=>enqueue(data,'auto'),
    async checkpoint(data,name){
      const label=String(name||'').trim();
      if(!label||label.length>80)throw Error('Use a version name of 1 to 80 characters.');
      return enqueue(data,'named',label);
    },
    replace:(data,before,label)=>enqueue(data,'safety',label||'Before restore',before),
    async list(){
      await pending;
      return index.versions.map(row=>({...row}));
    },
    async version(id){
      await pending;
      if(!index.versions.some(v=>v.id===id))throw Error('This version is no longer available.');
      return previous([key,id]);
    },
    has:id=>request(db.transaction(table).objectStore(table).count(id)).then(Boolean),
    previous
  };
}
