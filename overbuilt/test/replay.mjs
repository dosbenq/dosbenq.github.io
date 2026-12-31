// node overbuilt/test/replay.mjs : every published season must replay to the profits in data/index.json
import fs from 'node:fs';
import { Season, RULES } from '../js/engine.js';
const at = p => JSON.parse(fs.readFileSync(new URL(`../data/${p}`, import.meta.url))), index = at('index.json');
let bad = 0;
for (const s of index.seasons) {
  const rec = at(`seasons/${s.id}.json`);
  for (const pieces of [1, 7]) { // whole steps, and in the uneven slices the page uses
    const g = new Season(rec.seed, rec.luck ? { luck: rec.luck } : {});
    for (const row of rec.did) {
      row.forEach((c, i) => g.decide(i, { buy: Object.fromEntries(RULES.stations.map((n, k) => [n, c[k]])), sell: Object.fromEntries(RULES.stations.map((n, k) => [n, c[k + 3]])) }));
      g.open(); const from = g.day; for (let k = 1; k <= pieces; k++) g.run(from + (g.until - from) * k / pieces); g.close();
    }
    if (g.f.some((f, i) => Math.round(g.profit(f)) !== s.profit[i])) { bad++; console.log('differs', s.id, pieces, g.f.map(f => Math.round(g.profit(f))), s.profit); }
  }
}
for (const x of index.groups) { const a = index.seasons.filter(s => s.arm === x.arm && s.model === x.model), mean = a.flatMap(s => s.profit).reduce((p, q) => p + q, 0) / a.length / 4; if (Math.abs(mean - x.profit) > 1) { bad++; console.log('average differs', x.arm, x.model, mean, x.profit); } }
console.log(bad ? `${bad} problems` : `${index.seasons.length} seasons replay exactly, ${index.groups.length} averages match`); process.exit(bad ? 1 : 0);
