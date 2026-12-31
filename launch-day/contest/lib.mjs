import {load} from '../js/data.js'; import {prepare} from '../js/engine.js';
const D=new URL('../data/',import.meta.url).pathname; export const w=prepare(await load(D+'net.bin')); export const day=async d=>load(D+d+'.bin'); export const names=w.meta.areas;
const geo=await load(D+'city.bin'); export const touch=Array.from({length:78},()=>new Set()); for(let e=0;e<geo.ef.length;e++){const a=w.nodeArea[geo.ef[e]],b=w.nodeArea[geo.et[e]];if(a&&b&&a!==b){touch[a].add(b);touch[b].add(a)}}
export const label=a=>({x:geo.label[(a-1)*2]*geo.meta.scale,y:geo.label[(a-1)*2+1]*geo.meta.scale});
export const joined=l=>{const left=new Set(l),q=[l[0]];left.delete(l[0]);while(q.length)for(const b of touch[q.pop()])if(left.delete(b))q.push(b);return !left.size};
export const snap=p=>{let b=1e18,k=0;for(const i of w.curb){const e=(w.nx[i]-p.x)**2+(w.ny[i]-p.y)**2;if(e<b){b=e;k=i}}return{x:w.nx[k],y:w.ny[k]}};
export const areaId=n=>{const s=String(n).toLowerCase().trim(),i=names.findIndex(x=>x&&x.toLowerCase()===s);if(i<1)throw new Error('unknown area: '+n);return i};
export const pinned=(d,areas)=>{const on=new Set(areas),pin={};for(const a of on){let s=0;for(const b of on)s+=d.OD[a*78+b]/65535;pin[a]=s}return pin};
