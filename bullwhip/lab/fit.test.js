import test from "node:test"; import assert from "node:assert";
import { fit } from "../fit.js"; import { newGame, openWeek, closeWeek, onOrder, rule } from "../engine.js"; import { TEAMS } from "../teams.js"; import { SCENARIOS } from "../scenarios.js";
test("the fit recovers rules it is given", () => {
  let err = [], n = 0;
  for (const t of TEAMS) {
    const g = newGame(SCENARIOS.classic.demand), b = t.players.map(rule), rows = [[], [], [], []];
    for (let w = 0; w < 36; w++) { openWeek(g); const o = b.map((f, i) => f(g, i)); o.forEach((q, i) => rows[i].push({ seen: g.seen[i], stock: g.inv[i] - g.back[i], line: onOrder(g, i), order: q })); closeWeek(g, o); }
    t.players.forEach((p, i) => { if (p.alpha >= .1) { n++; err.push(Math.abs(fit(rows[i]).beta - p.beta)); } });
  }
  err.sort((a, b) => a - b); console.log("n", n, "median error", err[n >> 1], "p90", err[Math.floor(n * .9)]);
  assert(err[n >> 1] < .05);
});
