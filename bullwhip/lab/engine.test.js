import test from "node:test"; import assert from "node:assert"; import fs from "node:fs";
import { newGame, openWeek, closeWeek, onOrder, rule, play, total } from "../engine.js"; import { TEAMS } from "../teams.js"; import { SCENARIOS } from "../scenarios.js";
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
test("a chain that orders what it is asked for stays level", () => {
  const g = play(Array(20).fill(4), [0, 1, 2, 3].map(() => (g, i) => g.seen[i]));
  assert.deepEqual(g.inv, [12, 12, 12, 12]); assert.equal(total(g), 20 * 4 * 6);
});
test("an order arrives four weeks later, three at the brewery", () => {
  for (const [seat, wait] of [[0, 4], [1, 4], [2, 4], [3, 3]]) {
    const g = newGame(Array(12).fill(4)); let came = null;
    for (let w = 1; w <= 10; w++) { openWeek(g); if (g.got[seat] === 9 && came == null) came = w; closeWeek(g, [0, 1, 2, 3].map(i => i === seat && w === 1 ? 9 : 4)); }
    assert.equal(came, 1 + wait);
  }
});
test("no crate is lost or made", () => {
  const sc = SCENARIOS.classic, g = newGame(sc.demand), b = TEAMS[0].players.map(rule); let line = [12, 12, 12, 8];
  for (let w = 0; w < 36; w++) {
    openWeek(g);
    for (let i = 0; i < 4; i++) { if (w) line[i] += g.log[w - 1].orders[i]; line[i] -= g.got[i]; }
    if (w) assert.deepEqual([0, 1, 2, 3].map(i => onOrder(g, i)), line.map((v, i) => v)); else line = [0, 1, 2, 3].map(i => onOrder(g, i));
    closeWeek(g, b.map((f, i) => f(g, i)));
  }
});
test("the paper's numbers come back", () => {
  const p = TEAMS.flatMap(t => t.players); assert.equal(p.length, 44);
  assert.equal(mean(p.map(x => x.theta)).toFixed(2), "0.36"); assert.equal(mean(p.map(x => x.alpha)).toFixed(2), "0.26");
  const best = play(SCENARIOS.classic.demand, [28, 28, 28, 20].map(s => rule({ theta: 0, alpha: 1, beta: 1, s })), 36);
  assert.equal(total(best), 180);                    // $204 with the opening week, at 4 seats x 12 crates x $0.50
  const avg = mean(TEAMS.map(t => total(play(SCENARIOS.classic.demand, t.players.map(rule), 36)))); assert(Math.abs(avg - 2160) < 5, String(avg));
});
test("the page's data matches the recorded orders", () => {
  for (const f of fs.readdirSync("data/teams")) {
    const t = JSON.parse(fs.readFileSync("data/teams/" + f)), g = play(SCENARIOS.classic.demand, [0, 1, 2, 3].map(i => g => t.orders[i][g.week - 1]), 36);
    assert.equal(total(g), t.cost, f); assert.equal(t.notes.flat().length, 144);
  }
});
