// looks for the best plan with one goal: 'thu' = most Thursday rides with all promises kept; 'all' = most rides over the three days, all kept
import {load} from '../js/data.js'; import {prepare,simulate,PROMISE} from '../js/engine.js'; import {writeFileSync} from 'fs';
const [,,goal,seed,secs,idle='forecast']=process.argv, HERE=new URL('.',import.meta.url).pathname,D=HERE+'../data/',w=prepare(await load(D+'net.bin'));const days=[];for(const d of goal==='thu'?['thursday']:['thursday','rain','parade'])days.push(await load(D+d+'.bin'));
let s=+seed*7919+1;const rnd=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};
// which areas touch
const adj=Array.from({length:78},()=>new Set());{const geo=await load(D+'city.bin');for(let e=0;e<geo.ef.length;e++){const a=w.nodeArea[geo.ef[e]],b=w.nodeArea[geo.et[e]];if(a&&b&&a!==b){adj[a].add(b);adj[b].add(a)}}}
const joined=l=>{const left=new Set(l),q=[l[0]];left.delete(l[0]);while(q.length)for(const b of adj[q.pop()])if(left.delete(b))q.push(b);return !left.size};
const snap=d=>{let b=1e18,k=0;for(const i of w.curb){const e=(w.nx[i]-d.x)**2+(w.ny[i]-d.y)**2;if(e<b){b=e;k=i}}d.x=w.nx[k];d.y=w.ny[k]};
const val=p=>{p.depots.forEach(snap);let v=0,ok=true,out=[];for(const d of days){const r=simulate(w,d,p).stats;out.push([r.served,+(r.share*100).toFixed(1),+r.p90.toFixed(1),Math.round(r.profit)]);const pen=Math.max(0,PROMISE.share-r.share)*60+Math.max(0,r.p90-PROMISE.p90)*1+Math.max(0,-r.profit)/5000+Math.max(0,PROMISE.rides-r.served)/400;if(pen>0)ok=false;v+=r.served*(1-Math.min(1,pen*.5))-pen*1500}return {v,ok,out}};
import {readFileSync} from 'fs';
let p=process.argv[6]?JSON.parse(readFileSync(process.argv[6])).sort((a,b)=>b.stars-a.stars||b.rides-a.rides)[0].plan:{areas:[8,32,33,28],cars:300,depots:[{x:2300,y:4600}],idle,dispatch:'nearest'},c=val(p),best=null;const t0=Date.now(),T=+secs*1000;let n=0;
while(Date.now()-t0<T){const k=(Date.now()-t0)/T,q={...p,areas:[...p.areas],depots:p.depots.map(d=>({...d}))},u=rnd();
 if(u<.55){const on=new Set(q.areas),fr=[...new Set(q.areas.flatMap(a=>[...adj[a]]))].filter(a=>!on.has(a));if(rnd()<.55&&fr.length)q.areas.push(fr[Math.floor(rnd()*fr.length)]);else if(q.areas.length>2)q.areas.splice(Math.floor(rnd()*q.areas.length),1)}
 else if(u<.72)q.cars=Math.min(300,Math.max(50,q.cars+Math.round((rnd()-.5)*8)*10));else if(u<.92){const d=q.depots[Math.floor(rnd()*q.depots.length)];d.x+=(rnd()-.5)*4000;d.y+=(rnd()-.5)*4000}else if(q.depots.length<2)q.depots.push({x:2300+(rnd()-.5)*4000,y:4600+(rnd()-.5)*8000});else q.depots.pop();
 if(!joined(q.areas))continue;const v=val(q);n++;if(v.v>c.v||rnd()<Math.exp((v.v-c.v)/(500*(1-k)+5))){p=q;c=v}if(v.ok&&(!best||v.v>best.v))best={...v,p:q}}
console.log(goal,seed,idle,n,JSON.stringify(best));if(best)writeFileSync(`${HERE}../contest/log/search-${seed}.json`,JSON.stringify(best));
