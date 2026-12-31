// Turns the recorded games into the files the page loads. Run after lab/analyse.js, from the bullwhip folder.
import fs from "node:fs";
import { rule, play, total } from "../engine.js";
import { TEAMS } from "../teams.js";
import { SCENARIOS } from "../scenarios.js";
const R = JSON.parse(fs.readFileSync("lab/runs/results.json"));
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const known = s => s.fit.alpha >= .05;          // with alpha near 0 the rule ignores stock, so beta means nothing

/* the best fixed rule for each season and seat, found with hindsight */
const best = {};
for (const [k, sc] of Object.entries(SCENARIOS)) {
  const crew = TEAMS.find(t => t.name === sc.crew).players;
  best[k] = [0, 1, 2, 3].map(i => {
    let top = { cost: Infinity };
    for (const theta of [0, .2, .4, .6, .8, 1]) for (let alpha = .1; alpha <= 1.01; alpha += .1) for (let beta = 0; beta <= 1.01; beta += .1) for (let s = 0; s <= 60; s += 2) {
      const pl = crew.map(rule); pl[i] = rule({ theta, alpha, beta, s });
      const c = play(sc.demand, pl, 24).cost[i];
      if (c < top.cost) top = { cost: c, theta, alpha: +alpha.toFixed(1), beta: +beta.toFixed(1), s };
    }
    return top;
  });
}
const teams = R.filter(r => r.kind === "chain"), solo = {};
for (const r of R.filter(r => r.kind === "solo")) {
  const s = r.seats[0];
  ((solo[r.scenario] ??= [[], [], [], []])[s.seat]).push({ model: r.model, run: +r.id.at(-1), cost: s.cost, beta: known(s) ? s.fit.beta : null, orders: s.orders, notes: s.notes });
}
const groups = [];
for (const model of ["haiku", "sonnet", "opus"]) for (const tally of [false, true]) {
  const g = teams.filter(r => r.model === model && r.tally === tally), seats = g.flatMap(r => r.seats), ok = seats.filter(known);
  groups.push({ model, tally, games: g.map(r => ({ id: r.id, cost: r.team, peak: r.seats[3].peak })), mean: mean(g.map(r => r.team)), beta: mean(ok.map(s => s.fit.beta)), fitted: ok.length, seats: seats.length });
}
const paper = { cost: 2028, beta: .34, best: 204 };
const bestTeam = total(play(SCENARIOS.classic.demand, [28, 28, 28, 20].map(s => rule({ theta: 0, alpha: 1, beta: 1, s })), 36));
fs.mkdirSync("data/teams", { recursive: true });
fs.writeFileSync("data/summary.json", JSON.stringify({ groups, best, paper, bestTeam }));
fs.writeFileSync("data/solo.json", JSON.stringify(solo));
for (const r of teams) fs.writeFileSync(`data/teams/${r.id}.json`, JSON.stringify({ id: r.id, model: r.model, tally: r.tally, cost: r.team, orders: r.seats.map(s => s.orders), notes: r.seats.map(s => s.notes) }));
console.log(groups.map(g => `${g.model} ${g.tally ? "tally" : "plain"} $${g.mean.toFixed(1)} beta ${g.beta.toFixed(3)} (${g.fitted}/${g.seats})`).join("\n"), JSON.stringify(best));
