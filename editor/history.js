// SPDX-License-Identifier: MIT
import {showHistory} from './history-panel.js?v=studio-history-1';
import {previewProject} from './history-preview.js?v=studio-history-1';

export async function projectHistory({store,current,sources,starter,restore,download,validate,convert}){
  const urls=new Set();
  const archived=new Map(sources.map(s=>[s.id,s]));
  let closed=false;
  async function load(id,raw=false){
    if(id==='current')return current;
    if(id==='starter')return validate(starter());
    if(archived.has(id)){
      const previous=await validate(await store.previous(id));
      return raw?previous:convert(previous,current);
    }
    return validate(await store.version(id));
  }
  try{
    await showHistory({
      list:async()=>[
        {id:'current',label:'Current edits',time:store.time,active:current.active,kind:'current'},
        ...await store.list(),...sources,
        {id:'starter',label:'Published starting sheet',time:0,kind:'source',active:'vector'}
      ],
      async preview(id,mode){
        const result=await previewProject(await load(id),mode);
        if(result.url?.startsWith('blob:')){
          if(closed)URL.revokeObjectURL(result.url);
          else urls.add(result.url);
        }
        return result;
      },
      save:name=>store.checkpoint(current,name),
      async restore(id){
        const data=await load(id);
        await restore(data,current,'Before restore');
      },
      async download(id){
        const data=await load(id,true);
        const stamp=new Date().toISOString().replace(/[:.]/g,'-').slice(0,19);
        download(new Blob([JSON.stringify(data)],{type:'application/json'}),
          (data.workspace||'Studio')+'-'+stamp+'.josh.json');
      }
    });
  }finally{
    closed=true;
    for(const url of urls)URL.revokeObjectURL(url);
  }
}
