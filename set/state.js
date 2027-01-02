export const categories=[
 {label:'Ultra Hits',name:'Ultra Hit',max:20,color:'#5be5ff',glow:'#00dfff',info:'Reveal at the end of the show'},
 {label:'Banger Bag',name:'Banger Bag',max:30,color:'#ff91ba',glow:'#ff49a6',info:'Instant reveal • 2–3 AR/IR cards, 1 SAR/SIR, 1 CGC slab or 1 PSA slab'},
 {label:'Prismatic',name:'Prismatic Rip',max:3,color:'#c0a3ff',glow:'#bb73ff',info:'Rip 3 Prismatic Evolutions packs'},
 {label:'15 Pikachus',name:'15 Pikachus',max:5,color:'#ffe054',glow:'#ffc018',info:'15 Pikachu cards • 30th Celebrations CN'},
 {label:'CN/JP Pack',name:'CN/JP Pack',max:362,color:'#8aefa4',glow:'#29f1ad',info:'1 Chinese or Japanese booster pack'}
];
export const total=categories.reduce((v,c)=>v+c.max,0);
export const rate=(n,d)=>d===0?'0%':(n*100/d).toFixed(2).replace(/\.?0+$/,'')+'%';
export function counts(history){
 let remaining=categories.map(c=>c.max);
 for(const item of history)remaining[item.k]--;
 let left=total-history.length,big=left-remaining[4];
 return {left,big,remaining,percent:remaining.map(n=>rate(n,left)),chance:rate(big,left)}
}
export function readHistory(text){
 const value=JSON.parse(text);
 if(!Array.isArray(value)||value.length>total)throw Error('Invalid history');
 const unique=new Set();
 for(let a of value){
  if(!a||!Number.isInteger(a.k)||!categories[a.k]||!Number.isInteger(a.n)||a.n<1||a.n>categories[a.k].max||!Number.isSafeInteger(a.t)||a.t<=0||a.t>8640000000000000)throw Error('Bad entry');
  let id=a.k+'#'+a.n;if(unique.has(id))throw Error('Repeated entry');unique.add(id)
 }
 return value.map(({k,n,t})=>({k,n,t}));
}
export function nextNumber(history,k){
 const taken=new Set(history.filter(e=>e.k===k).map(e=>e.n));
 for(let n=1;n<=categories[k].max;n++)if(!taken.has(n))return n;
 return 0
}


// The layout and number keys share one order, independent of saved category IDs.
export const positions=[2,1,0,3,4];
