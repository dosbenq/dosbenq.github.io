/* Overbuilt: the market. Four factories, one pool of customers, a demand curve nobody is told.
 * Plain module with no dependencies: the browser game, the AI seasons and the tests all run this file.
 * A season is fully determined by its seed and the decisions, so replays are recomputed, not stored. */

export const RULES = {
  days: 180, step: 10,                 // a decision every 10 days, 18 in all
  factories: 4,
  stations: ['assembly', 'software', 'testing'],
  hours: { assembly: 4, software: 3, testing: 2 },      // average machine time per unit
  price: { assembly: 60000, software: 50000, testing: 40000 },
  start: { assembly: 1, software: 1, testing: 1 },
  fail: 0.15,                          // units that fail the test go back to software
  margin: 700,                         // kept on each unit shipped, after materials
  upkeep: 200,                         // per machine per day, busy or idle
  rent: 3000,                          // per factory per day, whatever it does
  resale: 0.2,                         // share of the price a machine fetches, any day
  delivery: 15,                        // days between ordering a machine and using it
  cash: 300000,
  impatience: 3,                     // how strongly one more day of waiting puts a customer off
  loyalty: 1,                          // how strongly buyers favour whoever has been delivering lately
  memory: 20,                          // days over which that favour fades
  walkaway: 3,                         // quoted days at which leaving is as good as ordering
  maxBuy: 12,                          // machines of one kind in one decision
};

/* ---------- random numbers: one stream per purpose, so one factory's luck never moves another's ---------- */
export function stream(seed, salt) {
  let s = (Math.imul(seed ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(salt + 1, 0xC2B2AE35)) >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const normal = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

/* ---------- the hidden demand curve ---------- */
export const PRIOR = { peakDay: [50, 120], peak: [45, 110], floor: [0.2, 0.5], fall: [30, 70], first: 12, wobble: 0.11, memory: 0.55 };
export function drawMarket(seed) {
  const r = stream(seed, 1), u = ([a, b]) => a + (b - a) * r();
  const m = { peakDay: u(PRIOR.peakDay), peak: u(PRIOR.peak), floor: u(PRIOR.floor), fall: u(PRIOR.fall), wobble: [] };
  const n = stream(seed, 2);
  let w = 0;
  for (let k = 0; k <= 60; k++) {        // good and bad patches, five days at a time
    w = PRIOR.memory * w + Math.sqrt(1 - PRIOR.memory ** 2) * PRIOR.wobble * normal(n);
    m.wobble.push(w);
  }
  return m;
}
/** Orders a day the whole market wants, before the good and bad patches. */
export function trend(m, day) {
  if (day <= m.peakDay) return PRIOR.first + (m.peak - PRIOR.first) * smooth(0.12 + 0.88 * day / m.peakDay);
  return m.peak * (1 - (1 - m.floor) * smooth((day - m.peakDay) / m.fall));
}
export function demand(m, day) {
  const k = day / 5, i = Math.floor(k), f = k - i;
  return trend(m, day) * Math.exp(m.wobble[i] * (1 - f) + m.wobble[i + 1] * f);
}

/* ---------- a small binary heap for the event list ---------- */
class Heap {
  constructor() { this.a = []; this.n = 0; }
  push(t, kind, f, s, id) {
    const a = this.a, e = { t, n: this.n++, kind, f, s, id };
    let i = a.length; a.push(e);
    while (i) { const p = (i - 1) >> 1; if (less(a[p], e)) break; a[i] = a[p]; i = p; }
    a[i] = e;
  }
  get next() { return this.a.length ? this.a[0].t : Infinity; }
  pop() {
    const a = this.a, top = a[0], e = a.pop();
    if (a.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1; if (c >= a.length) break;
        if (c + 1 < a.length && less(a[c + 1], a[c])) c++;
        if (less(e, a[c])) break;
        a[i] = a[c]; i = c;
      }
      a[i] = e;
    }
    return top;
  }
}
const less = (x, y) => x.t < y.t || (x.t === y.t && x.n < y.n);

const zero = () => [0, 0, 0];
const TOP = PRIOR.peak[1] * 1.6;       // ceiling for thinning the arrivals

/** One season. Call decide() for each factory, then advance() to the next decision. */
export class Season {
  /** rules.luck replays the same market with different small luck: other customers, other machine times. */
  constructor(seed, rules = {}) {
    const R = this.R = { ...RULES, ...rules };
    this.seed = seed;
    this.market = drawMarket(seed);
    if (R.luck) seed = Math.imul(seed + 1, 7919) + R.luck;
    this.H = R.stations.map(s => R.hours[s]);
    this.P = R.stations.map(s => R.price[s]);
    this.day = 0;
    this.round = 0;
    this.ev = new Heap();
    this.arrivals = stream(seed, 3);
    this.choice = stream(seed, 4);
    this.orders = this.lost = 0;
    this.f = Array.from({ length: R.factories }, (_, i) => ({
      i, cash: R.cash, machines: R.stations.map(s => R.start[s]), busy: zero(), due: zero(), retire: zero(),
      coming: [], queue: [[], [], []], work: stream(seed, 10 + i), luck: stream(seed, 20 + i),
      orders: 0, shipped: 0, known: 0, knownAt: 0, bought: zero(), sold: zero(), spent: 0, log: [], events: [],
      t: this.tally(),
    }));
    this.passes = 1 / (1 - R.fail);
    this.visits = [1, this.passes, this.passes];
    this.ev.push(this.gap(), 'customer');
    this.track = [];
    this.onEvent = null;                // the 3D view listens here
  }
  tally() { return { orders: 0, half: 0, shipped: 0, failed: 0, hours: zero(), have: zero(), wait: 0, waited: 0 }; }
  gap() { return -Math.log(1 - this.arrivals()) / TOP; }

  /** Days a customer is quoted: the slowest station's backlog, then the unit's own work. */
  quote(f) {
    let worst = 0, own = 0;
    for (let s = 0; s < 3; s++) {
      const ahead = f.queue[s].length + f.busy[s];
      worst = Math.max(worst, ahead * this.H[s] * this.visits[s] / f.machines[s]);
      own += this.H[s] * this.visits[s];
    }
    return (worst + own) / 24;
  }
  /** How strongly each factory draws the next customer: a short quote, and a record of delivering. */
  pull() {
    const R = this.R, known = this.f.map(f => f.known * Math.exp((f.knownAt - this.day) / R.memory) + 5);
    const avg = known.reduce((a, b) => a + b, 0) / known.length;
    return this.f.map((f, i) => (known[i] / avg) ** R.loyalty * Math.exp(-R.impatience * this.quote(f)));
  }
  /** Units a day this factory can finish, given its slowest station. */
  capacity(f, withDue = false) {
    let c = Infinity;
    for (let s = 0; s < 3; s++) c = Math.min(c, (f.machines[s] + (withDue ? f.due[s] : 0)) * 24 / (this.H[s] * this.visits[s]));
    return c;
  }
  begin(f, s, t) {
    while (f.queue[s].length && f.busy[s] < f.machines[s]) {
      const u = f.queue[s].shift();
      f.busy[s]++;
      let h = 0; for (let k = 0; k < 4; k++) h -= Math.log(1 - f.work()); // gamma, four steps
      h *= this.H[s] / 4;
      f.t.hours[s] += h;
      this.onEvent?.('start', f.i, s, t, h / 24, u);
      this.ev.push(t + h / 24, 'done', f, s, u);
    }
  }
  /** what: { buy: {assembly: 2}, sell: {testing: 1} }. Returns what really happened, with reasons for anything refused. */
  decide(i, what = {}) {
    const f = this.f[i], R = this.R, did = { buy: {}, sell: {}, refused: [] };
    R.stations.forEach((name, s) => {
      const n = Math.max(0, Math.floor(Number(what.sell?.[name]) || 0));
      if (!n) return;
      const can = Math.min(n, f.machines[s] - 1);
      if (can < n) did.refused.push(`${name}: you must keep at least one machine, so ${can} of ${n} were sold`);
      if (!can) return;
      f.machines[s] -= can; f.sold[s] += can; f.cash += can * this.P[s] * R.resale; did.sell[name] = can;
    });
    R.stations.forEach((name, s) => {
      const n = Math.min(R.maxBuy, Math.max(0, Math.floor(Number(what.buy?.[name]) || 0)));
      if (!n) return;
      const can = Math.min(n, Math.max(0, Math.floor(f.cash / this.P[s])));
      if (can < n) did.refused.push(`${name}: cash covered ${can} of ${n}`);
      if (!can) return;
      f.cash -= can * this.P[s]; f.spent += can * this.P[s]; f.bought[s] += can; f.due[s] += can; did.buy[name] = can;
      f.coming.push({ day: this.day + R.delivery, s, n: can });
      this.ev.push(this.day + R.delivery, 'deliver', f, s, can);
    });
    f.log.push(did);
    return did;
  }
  /** Run the clock to a day. */
  run(to) {
    const R = this.R;
    while (this.ev.next < to) {
      const e = this.ev.pop(), { t, kind, f, s } = e;
      this.bill(t);
      if (kind === 'customer') {
        this.ev.push(t + this.gap(), 'customer');
        const take = this.arrivals(), pick = this.choice();
        if (t >= R.days || take > demand(this.market, t) / TOP) continue;
        this.orders++;
        const pull = this.pull();
        const leave = Math.exp(-R.impatience * R.walkaway);
        let x = pick * (pull.reduce((a, b) => a + b, 0) + leave), i = 0;
        while (i < pull.length && x >= pull[i]) x -= pull[i++];
        if (i === pull.length) { this.lost++; this.lostNow++; this.onEvent?.('leave', -1, 0, t); continue; }
        const g = this.f[i], u = { id: this.orders, at: t };
        g.orders++; g.t.orders++; if (t < this.mid) g.t.half++;
        g.queue[0].push(u);
        this.onEvent?.('order', i, 0, t, 0, u);
        this.begin(g, 0, t);
      } else if (kind === 'done') {
        f.busy[s]--;
        const u = e.id;
        if (s < 2) { f.queue[s + 1].push(u); this.begin(f, s + 1, t); }
        else if (f.luck() < R.fail) { f.t.failed++; this.onEvent?.('fail', f.i, 2, t, 0, u); f.queue[1].push(u); this.begin(f, 1, t); }
        else {
          f.known = f.known * Math.exp((f.knownAt - t) / R.memory) + 1; f.knownAt = t;
          f.shipped++; f.t.shipped++; f.cash += R.margin; f.t.waited += t - u.at;
          this.onEvent?.('ship', f.i, 2, t, 0, u);
        }
        this.begin(f, s, t);
      } else {
        f.machines[s] += e.id; f.due[s] -= e.id;
        f.coming = f.coming.filter(c => !(c.day <= t && c.s === s));
        this.onEvent?.('deliver', f.i, s, t, e.id);
        this.begin(f, s, t);
      }
    }
    this.bill(to);
  }
  /** Charge upkeep and count machine time up to a moment. */
  bill(t) {
    const dt = t - this.day; if (dt <= 0) return;
    for (const f of this.f) {
      let n = 0;
      for (let s = 0; s < 3; s++) { n += f.machines[s]; f.t.have[s] += f.machines[s] * dt * 24; }
      f.cash -= (n * this.R.upkeep + this.R.rent) * dt;
    }
    this.day = t;
  }
  /** Run one decision period and file each factory's report. False once the season is over. */
  advance() { this.open(); this.run(this.until); return this.close(); }
  /** The same in pieces, for watching it happen: open(), run(day) as often as you like up to `until`, close(). */
  open() {
    this.until = Math.min(this.R.days, this.day + this.R.step);
    this.mid = this.day + this.R.step / 2;
    this.opened = { orders: this.orders, cash: this.f.map(f => f.cash) };
    this.lostNow = 0;
  }
  close() {
    this.round++;
    for (const f of this.f) {
      const t = f.t;
      f.report = {
        orders: t.orders, halves: [t.half, t.orders - t.half], shipped: t.shipped, failed: t.failed, quote: this.quote(f),
        use: t.hours.map((h, s) => Math.min(1, h / t.have[s])), queue: f.queue.map(q => q.length),
        wait: t.shipped ? t.waited / t.shipped : 0, machines: [...f.machines], due: [...f.due],
        cash: f.cash, change: f.cash - this.opened.cash[f.i],
      };
      f.t = this.tally();
    }
    this.track.push({ day: this.day, orders: this.orders - this.opened.orders, lost: this.lostNow, demand: demand(this.market, this.day), f: this.f.map(f => f.report) });
    return this.day < this.R.days;
  }
  /** Cash plus what the machines would fetch, minus the starting cash. */
  profit(f) {
    const scrap = f.machines.reduce((a, n, s) => a + (n + f.due[s]) * this.P[s] * this.R.resale, 0);
    return f.cash + scrap - this.R.cash;
  }
  results() { return this.f.map(f => ({ profit: this.profit(f), shipped: f.shipped, bought: f.bought.reduce((a, b) => a + b, 0), machines: [...f.machines] })); }
}

/** Play a whole season with functions that look at (season, i) and return a decision. */
export function playSeason(seed, players, rules) {
  const g = new Season(seed, rules);
  do { players.map((p, i) => p(g, i)).forEach((d, i) => g.decide(i, d)); } while (g.advance());
  return g;
}
