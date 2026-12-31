// node overbuilt/test/payoffs.mjs : recomputes the swap table and the best shared plans shown on the page
import fs from 'node:fs';
import { RULES, playSeason } from '../js/engine.js';
import { builder, insider } from '../js/planner.js';
const at = p => JSON.parse(fs.readFileSync(new URL(`../data/${p}`, import.meta.url))), index = at('index.json'), mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const move = c => ({ buy: Object.fromEntries(RULES.stations.map((n, k) => [n, c[k]])), sell: Object.fromEntries(RULES.stations.map((n, k) => [n, c[k + 3]])) });
const tape = (rec, i) => g => move(rec.did[g.round][i]), opus = arm => index.seasons.filter(s => s.arm === arm && s.model === 'opus').map(s => ({ ...s, ...at(`seasons/${s.id}.json`) }));
const race = opus('race'), owner = opus('owner'), out = { RR: race.flatMap(s => s.profit), HH: owner.flatMap(s => s.profit), RH: [], HR: [], RHothers: [] };
for (const r of race) for (const o of owner) if (r.market === o.market && r.luck === o.luck) for (let i = 0; i < 4; i++) {
  const go = (one, rest) => playSeason(r.seed, [0, 1, 2, 3].map(j => tape(j === i ? one : rest, j)), r.luck ? { luck: r.luck } : {}).results().map(x => x.profit);
  const a = go(r, o); out.RH.push(a[i]); out.RHothers.push(...a.filter((_, j) => j !== i)); out.HR.push(go(o, r)[i]);
}
let bad = 0; const check = (name, got, want) => { const ok = Math.abs(got - want) < 1; if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', name, Math.round(got), want); };
for (const k in out) check(k, Math.round(mean(out[k]) / 1000), index.swap[k]);
const plans = [...[5, 6, 7, 8, 9, 10, 11, 12].map(n => () => builder(n)), ...[.6, .7, .8, .9, 1, 1.15].map(c => () => insider(c))];
for (const m of index.markets) check(`best plan, ${m.id}`, Math.max(...plans.map(p => mean(Array.from({ length: 10 }, (_, k) => mean(playSeason(m.seed, [p(), p(), p(), p()], { luck: k + 1 }).results().map(x => x.profit)))))), m.best.profit);
process.exit(bad ? 1 : 0);
