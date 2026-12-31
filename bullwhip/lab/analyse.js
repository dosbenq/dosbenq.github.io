// Replays every recorded game and writes lab/runs/results.json. node lab/analyse.js
import fs from "node:fs";
import { newGame, openWeek, closeWeek, rule, onOrder, total, play } from "../engine.js";
import { TEAMS } from "../teams.js";
import { SCENARIOS } from "../scenarios.js";
import { fit } from "../fit.js";
const plan = JSON.parse(fs.readFileSync("lab/runs/plan.json"));
const by = {};
for (const l of fs.readFileSync("lab/runs/moves.jsonl", "utf8").split("\n")) if (l) { const r = JSON.parse(l); ((by[r.id] ??= {})[r.seat] ??= [])[r.week - 1] = r; }
const r2 = (v, d = 3) => v == null ? null : +v.toFixed(d);
const out = [];
for (const p of plan) {
  const sc = SCENARIOS[p.scenario], bots = TEAMS.find(t => t.name === sc.crew).players.map(rule), g = newGame(sc.demand);
  const rows = [[], [], [], []];
  for (let w = 0; w < p.weeks; w++) {
    openWeek(g);
    const o = [0, 1, 2, 3].map(i => p.seats.includes(i) ? by[p.id][i][w].order : bots[i](g, i));
    for (let i = 0; i < 4; i++) rows[i].push({ seen: g.seen[i], stock: g.inv[i] - g.back[i], line: onOrder(g, i), order: o[i] });
    closeWeek(g, o);
  }
  out.push({ id: p.id, kind: p.kind, model: p.model, tally: p.tally, scenario: p.scenario, weeks: p.weeks, team: total(g), cost: g.cost.slice(),
    seats: p.seats.map(i => {
      const m = by[p.id][i], gaps = m.slice(1).map((x, k) => (x.t - m[k].t) / 1000).sort((a, b) => a - b);
      const f = fit(rows[i]);
      return { seat: i, cost: g.cost[i], orders: m.map(x => x.order), notes: m.map(x => x.note), peak: Math.max(...m.map(x => x.order)),
        zeros: m.filter(x => !x.order).length, distinctNotes: new Set(m.map(x => x.note)).size, minGap: r2(gaps[0]), medGap: r2(gaps[gaps.length >> 1]),
        fit: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, r2(v)])) };
    }) });
}
fs.writeFileSync("lab/runs/results.json", JSON.stringify(out));
