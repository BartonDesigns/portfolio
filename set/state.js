export const categories=[
 {label:'Ultra Hits',name:'Ultra Hit',max:20,color:'#5be5ff',glow:'#00dfff',info:'Reveal at the end of the show'},
 {label:'Banger Bag',name:'Banger Bag',max:30,color:'#ff91ba',glow:'#ff49a6',info:'Instant reveal • 2–3 AR/IR cards, 1 SAR/SIR, 1 CGC slab or 1 PSA slab'},
 {label:'Jumbo Pack Rip',name:'Jumbo Pack Rip',max:6,color:'#c0a3ff',glow:'#bb73ff',info:'Rip 1 jumbo pack live'},
 {label:'15 Pikachus',name:'15 Pikachus',max:5,color:'#ffe054',glow:'#ffc018',info:'15 Pikachu cards • 30th Celebrations CN'},
 {label:'CN/JP Pack',name:'CN/JP Pack',max:354,color:'#8aefa4',glow:'#29f1ad',info:'1 Chinese or Japanese booster pack'},
 {label:'Terastal Fest ×2',name:'Terastal Fest ex',max:5,color:'#76f4e1',glow:'#36f5cf',info:'Rip 2 Japanese Terastal Fest ex booster packs live'}
];
export const total=categories.reduce((v,c)=>v+c.max,0);
export const bigTotal=total-categories[4].max;
export const rate=(n,d)=>d===0?'0%':(n*100/d).toFixed(2).replace(/\.?0+$/,'')+'%';
export function counts(history){
 let remaining=categories.map(c=>c.max);
 for(const item of history)remaining[item.k]--;
 let left=total-history.length,big=left-remaining[4];
 return {left,big,remaining,percent:remaining.map(n=>rate(n,left)),chance:rate(big,left)}
}
export function readHistory(text){
 return validate(JSON.parse(text),categories.map(c=>c.max))
}
// Never convert a superseded pack into a win for its replacement.
// The oldest unversioned saves predate both Jumbo and Terastal Fest.
export function importSet(text){
 const data=JSON.parse(text);
 if(data?.format==='fest-1')return {marks:validate(data.marks,categories.map(c=>c.max)),archived:0};
 const jumbo=data?.format==='jumbo-1';
 const old=jumbo?validate(data.marks,[20,30,6,5,359]):validate(data,[20,30,3,5,362]);
 const marks=old.filter(e=>(jumbo||e.k!==2)&&e.n<=categories[e.k].max);
 return {marks,archived:old.length-marks.length}
}
function validate(value,limits){
 if(!Array.isArray(value)||value.length>total)throw Error('Invalid history');
 const unique=new Set();
 for(let a of value){
  if(!a||!Number.isInteger(a.k)||!limits[a.k]||!Number.isInteger(a.n)||a.n<1||a.n>limits[a.k]||!Number.isSafeInteger(a.t)||a.t<=0||a.t>8640000000000000)throw Error('Bad entry');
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
export const positions=[2,1,0,3,4,5];
