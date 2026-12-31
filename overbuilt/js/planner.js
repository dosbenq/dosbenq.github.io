import { trend } from './engine.js';
/* A rule-following factory with three dials. Used as a yardstick, and to test the market.
 *   cushion: capacity it wants, as a multiple of the orders it expects
 *   ahead:   how much of recent growth it carries forward to the day the machines arrive
 *   stop:    the day after which it buys nothing */
export function planner({ cushion = 1.1, ahead = 1, stop = 100, sell = true } = {}) {
  const seen = [];
  return (g, i) => {
    const f = g.f[i], R = g.R, r = f.report;
    if (!r) seen.length = 0; else seen.push(r.orders / R.step);
    const n = seen.length;
    const now = n ? seen[n - 1] * .65 + (seen[n - 2] ?? seen[n - 1]) * .35 : 3;
    const slope = n > 2 ? (seen[n - 1] - seen[n - 3]) / 2 : n > 1 ? seen[1] - seen[0] : 1;
    const expect = Math.max(0, now + ahead * slope * (R.delivery + R.step) / R.step);
    const buy = {}, out = {};
    let cash = f.cash;
    const need = R.stations.map((_, s) => expect * cushion * g.H[s] * g.visits[s] / 24);
    if (g.day <= stop) {
      const want = need.map((x, s) => Math.max(0, Math.round(x) - f.machines[s] - f.due[s]));
      for (;;) { // one machine at a time, always at the tightest station
        let best = -1, tight = 0;
        for (let s = 0; s < 3; s++) if (want[s] > 0) { const k = need[s] / (f.machines[s] + f.due[s] + (buy[R.stations[s]] || 0)); if (k > tight) { tight = k; best = s; } }
        if (best < 0 || cash < g.P[best]) break;
        cash -= g.P[best]; want[best]--; buy[R.stations[best]] = (buy[R.stations[best]] || 0) + 1;
      }
    }
    if (sell && slope < 0 && g.day > 60) R.stations.forEach((name, s) => { const extra = f.machines[s] - Math.ceil(now * 1.25 * g.H[s] * g.visits[s] / 24) - 1; if (extra > 0 && !f.due[s] && !buy[name]) out[name] = extra; });
    return { buy, sell: out };
  };
}

/* The simplest yardstick: build a balanced factory of n machines as fast as cash allows, then stop. */
export function builder(n) {
  return (g, i) => {
    const f = g.f[i], R = g.R, have = f.machines.map((m, s) => m + f.due[s]), buy = {};
    let cash = f.cash, total = have.reduce((a, b) => a + b, 0);
    while (total < n) {
      let s = 0, slow = Infinity;
      for (let k = 0; k < 3; k++) { const c = have[k] / (g.H[k] * g.visits[k]); if (c < slow) { slow = c; s = k; } }
      if (cash < g.P[s]) break;
      cash -= g.P[s]; have[s]++; total++; buy[R.stations[s]] = (buy[R.stations[s]] || 0) + 1;
    }
    return { buy };
  };
}

/* A factory that is told the demand curve: it buys in time for each stretch, never above n machines,
 * and keeps `cushion` times a quarter of the market. No real player can do this; it sets the ceiling. */
export function insider(cushion, n = 99) {
  return (g, i) => {
    const f = g.f[i], R = g.R, buy = {}, sell = {}, have = f.machines.map((m, s) => m + f.due[s]);
    const lands = g.day + R.delivery, share = d => trend(g.market, Math.min(d, R.days)) / R.factories;
    const need = Math.max(share(lands), share(lands + R.step)) * cushion;
    let cash = f.cash, total = have.reduce((a, b) => a + b, 0);
    if (lands + 30 < R.days) for (; total < n;) {
      let s = 0, slow = Infinity;
      for (let k = 0; k < 3; k++) { const c = have[k] * 24 / (g.H[k] * g.visits[k]); if (c < slow) { slow = c; s = k; } }
      if (slow >= need || cash < g.P[s]) break;
      cash -= g.P[s]; have[s]++; total++; buy[R.stations[s]] = (buy[R.stations[s]] || 0) + 1;
    }
    if (g.day > g.market.peakDay) R.stations.forEach((name, s) => {
      const spare = have[s] - Math.max(1, Math.ceil(share(g.day) * Math.max(1.3, cushion) * g.H[s] * g.visits[s] / 24));
      if (spare > 0 && !f.due[s]) sell[name] = spare;
    });
    return { buy, sell };
  };
}
