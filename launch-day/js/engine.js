// The simulation. One day, one plan, same answer every time. No browser code here: Node runs the same file.
//
// Riders are real: when, where from, where to, how long the ride took, how far it went and what it cost all come
// from the city's records. The robotaxis are simulated: who picks up whom, how long that takes, what idle cars do.

export const OPEN = 5 * 3600, CLOSE = 24 * 3600;
export const KIND = { PICKUP: 0, TRIP: 1, MOVE: 2, TO_CHARGE: 3, CHARGE: 4 };

export const ASSUME = {
  carPerDay: 90,        // $ a day for each car: purchase spread over its life, remote help, connection
  perMile: 1.0,         // $ a mile, empty or not: insurance, cleaning, upkeep, electricity
  depotPerDay: 4000,    // $ a day for each depot: land, chargers, crew
  boarding: 60,         // seconds to find the car and get in
  rangeMi: 120,         // miles between depot visits (charge and clean)
  chargeAt: 25,         // miles left when a car heads back
  chargeMin: 35,        // minutes for that visit
  bays: 60,             // chargers in each depot
  patience: [4, 15],    // each rider walks away if the quoted wait is longer than theirs, somewhere in this range (minutes)
};

// What the city was promised. A day counts only if all four hold.
export const PROMISE = { rides: 4000, share: .95, p90: 6, profit: 0 };
export const keeps = s => ({ rides: s.served >= PROMISE.rides, share: s.share >= PROMISE.share, p90: s.p90 <= PROMISE.p90, profit: s.profit >= PROMISE.profit });
export const passed = s => Object.values(keeps(s)).every(Boolean);

export function prepare(net) {
  const nc = net.cx.length, nn = net.nx.length;
  const curb = [], byCell = Array.from({ length: nc }, () => []);
  const nodeArea = new Uint8Array(nn);
  for (let i = 0; i < nn; i++) { nodeArea[i] = net.nca[i] & 127; if (net.nca[i] & 128) { curb.push(i); byCell[net.ncell[i]].push(i); } }
  // which cell a point falls in: a coarse grid of the nearest cell centre
  const G = 250, gx0 = -15000, gy0 = -22500, gw = 116, gh = 176, grid = new Uint16Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = gx0 + (i + .5) * G, y = gy0 + (j + .5) * G; let b = 1e18, k = 0;
    for (let c = 0; c < nc; c++) { const d = (net.cx[c] - x) ** 2 + (net.cy[c] - y) ** 2; if (d < b) { b = d; k = c; } }
    grid[j * gw + i] = k;
  }
  const cellAt = (x, y) => grid[Math.max(0, Math.min(gh - 1, Math.floor((y - gy0) / G))) * gw + Math.max(0, Math.min(gw - 1, Math.floor((x - gx0) / G)))];
  const secs = new Float32Array(256); for (let v = 0; v < 256; v++) secs[v] = 3600 * (v / 127.5) ** 2;
  const A = new Float32Array(nc * nc), B = new Float32Array(nc * nc);
  for (let i = 0; i < nc * nc; i++) { A[i] = secs[net.A[i]]; B[i] = secs[net.B[i]]; }
  return { ...net, nc, nn, nodeArea, curb, byCell, cellAt, tA: A, tB: B };
}

const lerpHour = (f, t) => { const h = t / 3600 - .5, i = Math.floor(h), k = h - i; return f[(i + 24) % 24] * (1 - k) + f[(i + 25) % 24] * k; };
const hash = i => { let h = Math.imul(i + 1, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const miles = (x0, y0, x1, y1) => { const dx = Math.abs(x0 - x1), dy = Math.abs(y0 - y1); return (.55 * (dx + dy) + .549 * Math.hypot(dx, dy)) / 1609.34; };

// Seconds to drive between two points on streets (fa) or streets plus expressways (fb), at this hour's traffic.
export function drive(w, x0, y0, c0, x1, y1, c1, fa, fb) {
  const l1 = Math.abs(x0 - x1) + Math.abs(y0 - y1);
  if (c0 === c1) return fa * l1 / 8 + 5;
  const ce = Math.abs(w.cx[c0] - w.cx[c1]) + Math.abs(w.cy[c0] - w.cy[c1]), k = c0 * w.nc + c1;
  const m = Math.min(1, Math.max(0, (ce - 1200) / 2500)), s = Math.min(2.2, Math.max(.3, l1 / Math.max(ce, 1))), off = (l1 - ce) / 9;
  const a = w.tA[k], b = w.tB[k], x = Math.min(1, Math.max(0, (.97 - b / a) / .12)); fb = fa + (fb - fa) * x;   // expressway traffic counts only if the route really uses one
  return Math.max(15, Math.min(fa * ((1 - m) * a * s + m * Math.max(a + off, 20)), fb * ((1 - m) * b * s + m * Math.max(b + off, 20))));
}

export function eligible(w, day, areas) {
  const on = new Uint8Array(78); for (const a of areas) on[a] = 1;
  const out = [];
  for (let i = 0; i < day.t.length; i++) if (day.t[i] < CLOSE - 60 && on[w.nodeArea[day.o[i]]] && on[w.nodeArea[day.d[i]]]) out.push(i);
  return { ids: Uint32Array.from(out), on };
}

// Smallest-total-cost matching (Jonker-Volgenant style, rows <= columns). Returns the column for each row.
export function match(cost, n, m) {
  const u = new Float64Array(n + 1), v = new Float64Array(m + 1), p = new Int32Array(m + 1), way = new Int32Array(m + 1);
  const minv = new Float64Array(m + 1), used = new Uint8Array(m + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0; minv.fill(Infinity); used.fill(0);
    do {
      used[j0] = 1; const i0 = p[j0], r = (i0 - 1) * m; let d = Infinity, j1 = 0;
      for (let j = 1; j <= m; j++) if (!used[j]) {
        const c = cost[r + j - 1] - u[i0] - v[j]; if (c < minv[j]) { minv[j] = c; way[j] = j0; }
        if (minv[j] < d) { d = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else minv[j] -= d;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const col = new Int32Array(n).fill(-1); for (let j = 1; j <= m; j++) if (p[j]) col[p[j] - 1] = j - 1;
  return col;
}

/**
 * plan  { areas:[1..77], cars, depots:[{x,y}], idle:'stay'|'depot'|'forecast', dispatch:'nearest'|'optimizer' }
 * calls [{ t, x, y, n }]  live orders: send the n closest free cars to a spot
 * onHour(state) optional: called at the top of every hour, may return calls (this is how an AI operator plays)
 */
export function* steps(w, day, plan, { calls = [], assume = {}, onHour = null, until = Infinity, log = true } = {}) {
  const K = { ...ASSUME, ...assume }, n = plan.cars, { ids, on } = eligible(w, day, plan.areas), R = ids.length;
  const depots = plan.depots.map(d => ({ x: d.x, y: d.y, c: w.cellAt(d.x, d.y), busy: [] }));
  const X = new Float32Array(n), Y = new Float32Array(n), CE = new Uint16Array(n), FREE = new Float64Array(n), LEFT = new Float32Array(n);
  const MX = new Float32Array(n), MY = new Float32Array(n), MT = new Float64Array(n).fill(-1);      // where and when a move began
  const HOLD = new Float64Array(n).fill(-1), SINCE = new Float64Array(n), LEG = new Int32Array(n).fill(-1), MMI = new Float32Array(n);
  const NEXT = new Int32Array(n).fill(-1);                                                         // rider this car is driving to now
  const L = { car: [], kind: [], req: [], t0: [], t1: [], x0: [], y0: [], x1: [], y1: [] };
  const wait = new Float32Array(R).fill(-1), quote = new Float32Array(R), patience = new Float32Array(R), by = new Int16Array(R).fill(-1), pick = new Float64Array(R).fill(-1), startLeg = new Int32Array(R).fill(-1);
  let paid = 0, empty = 0, rev = 0, served = 0, busy = 0, charges = 0; const hours = Array.from({ length: 24 }, () => ({ asked: 0, served: 0, wait: 0, rev: 0, empty: 0, paid: 0 }));
  const area = Array.from({ length: 78 }, () => ({ asked: 0, served: 0, wait: 0 }));
  let fa = 1, fb = 1; const traffic = t => { fa = lerpHour(day.meta.city, t); fb = lerpHour(day.meta.long, t); };
  const leg = (c, kind, req, t0, t1, x0, y0, x1, y1) => { L.car.push(c); L.kind.push(kind); L.req.push(req); L.t0.push(t0); L.t1.push(t1); L.x0.push(x0); L.y0.push(y0); L.x1.push(x1); L.y1.push(y1); return L.car.length - 1; };
  const mi0 = (h, m) => { empty += m; hours[Math.min(23, Math.floor(h / 3600))].empty += m; };

  for (let i = 0; i < n; i++) {                                    // doors open: cars wait full at the depots
    const d = depots[i % depots.length], a = i * 2.39996, r = 14 * Math.sqrt(i / depots.length);
    X[i] = d.x + Math.cos(a) * r; Y[i] = d.y + Math.sin(a) * r; CE[i] = d.c; FREE[i] = OPEN; LEFT[i] = K.rangeMi * (.75 + .25 * hash(i + 77)); SINCE[i] = OPEN;
  }
  // a car on the move can be called: stop it where it is now
  const here = (i, t) => { if (MT[i] >= 0 && t < FREE[i]) { const k = (t - MT[i]) / (FREE[i] - MT[i]); return [MX[i] + (X[i] - MX[i]) * k, MY[i] + (Y[i] - MY[i]) * k, k]; } return [X[i], Y[i], 1]; };
  const moving = (i, t) => MT[i] >= 0 && t < FREE[i];
  const idle = (i, t) => FREE[i] <= t;
  const halt = (i, t) => { const [x, y, k] = here(i, t); if (k < 1) { const back = MMI[i] * (1 - k); mi0(t, -back); LEFT[i] += back; L.t1[LEG[i]] = t; L.x1[LEG[i]] = x; L.y1[LEG[i]] = y; X[i] = x; Y[i] = y; CE[i] = w.cellAt(x, y); FREE[i] = t; } MT[i] = -1; };
  const go = (i, t, x, y, kind = KIND.MOVE) => {
    const c = w.cellAt(x, y), s = drive(w, X[i], Y[i], CE[i], x, y, c, fa, fb), m = miles(X[i], Y[i], x, y);
    LEG[i] = leg(i, kind, -1, t, t + s, X[i], Y[i], x, y); MX[i] = X[i]; MY[i] = Y[i]; MT[i] = t; MMI[i] = m; X[i] = x; Y[i] = y; CE[i] = c; FREE[i] = t + s; LEFT[i] -= m; mi0(t, m); SINCE[i] = t + s;
  };
  const eta = (i, t, x, y, c) => {
    if (moving(i, t)) { const [px, py] = here(i, t); return drive(w, px, py, w.cellAt(px, py), x, y, c, fa, fb); }
    return Math.max(0, FREE[i] - t) + drive(w, X[i], Y[i], CE[i], x, y, c, fa, fb);
  };
  const usable = (i, m) => LEFT[i] - m > 8;

  function assign(i, r, t) {                                        // car i takes rider r
    const q = ids[r], o = day.o[q], d = day.d[q]; if (moving(i, t)) halt(i, t);
    const t0 = Math.max(t, FREE[i]), ox = w.nx[o], oy = w.ny[o], c = w.ncell[o], s = drive(w, X[i], Y[i], CE[i], ox, oy, c, fa, fb), m = miles(X[i], Y[i], ox, oy);
    const p = t0 + s, end = p + K.boarding + day.dur[q], tm = day.mi[q] / 100;
    startLeg[r] = leg(i, KIND.PICKUP, r, t0, p, X[i], Y[i], ox, oy); leg(i, KIND.TRIP, r, p + K.boarding, end, ox, oy, w.nx[d], w.ny[d]);
    mi0(t, m); LEFT[i] -= m + tm; X[i] = w.nx[d]; Y[i] = w.ny[d]; CE[i] = w.ncell[d]; FREE[i] = end; MT[i] = -1; HOLD[i] = -1; SINCE[i] = end; NEXT[i] = r;
    by[r] = i; pick[r] = p; wait[r] = p - day.t[q];
  }
  function best(t, x, y, c, trip, lim) {
    let b = lim, k = -1;
    for (let i = 0; i < n; i++) {
      if (FREE[i] - t > b && !moving(i, t)) continue; if (!usable(i, trip + 2)) continue;
      const l1 = moving(i, t) ? 0 : Math.abs(X[i] - x) + Math.abs(Y[i] - y); if (l1 / 22 > b) continue;
      const e = eta(i, t, x, y, c); if (e < b) { b = e; k = i; }
    }
    return [k, b];
  }

  // The optimizer: every half minute, look at all riders whose car has not arrived and all free cars, and re-match them.
  function rematch(t, pend) {
    const rs = pend.filter(r => pick[r] > t + 20 && by[r] >= 0 && NEXT[by[r]] === r && L.t0[startLeg[r]] <= t); if (rs.length < 1) return;
    const own = rs.map(r => by[r]), pos = own.map((i, k) => { const g = startLeg[rs[k]], f = (t - L.t0[g]) / (L.t1[g] - L.t0[g]); return [L.x0[g] + (L.x1[g] - L.x0[g]) * f, L.y0[g] + (L.y1[g] - L.y0[g]) * f]; });
    const extra = []; for (let i = 0; i < n; i++) if ((idle(i, t) || moving(i, t)) && usable(i, 12)) { const [x, y] = here(i, t); let near = false; for (const r of rs) { const o = day.o[ids[r]]; if (Math.abs(w.nx[o] - x) + Math.abs(w.ny[o] - y) < 3500) { near = true; break; } } if (near) extra.push([i, x, y]); }
    const cars = own.map((i, k) => [i, ...pos[k]]).concat(extra), N = rs.length, M = cars.length, cost = new Float64Array(N * M);
    for (let a = 0; a < N; a++) { const q = ids[rs[a]], o = day.o[q], left = pick[rs[a]] - t, since = t - day.t[q]; for (let b = 0; b < M; b++) { const [, x, y] = cars[b]; const e = a === b ? left : drive(w, x, y, w.cellAt(x, y), w.nx[o], w.ny[o], w.ncell[o], fa, fb) + 25; cost[a * M + b] = e + .0009 * (e + since) ** 2 + (e > left + 150 ? 4000 : 0); } }
    const col = match(cost, N, M), todo = []; for (let a = 0; a < N; a++) if (col[a] !== a) todo.push(a); if (!todo.length) return;
    for (const a of todo) {                                        // undo the old promise
      const r = rs[a], i = own[a], g = startLeg[r], q = ids[r], o = day.o[q], [x, y] = pos[a], f = (t - L.t0[g]) / (L.t1[g] - L.t0[g]), m = miles(L.x0[g], L.y0[g], w.nx[o], w.ny[o]);
      L.t1[g] = t; L.x1[g] = x; L.y1[g] = y; L.kind[g] = KIND.MOVE; L.req[g] = -1; L.t0[g + 1] = L.t1[g + 1] = -1; L.kind[g + 1] = 9;
      mi0(t, -m * (1 - f)); LEFT[i] += m * (1 - f) + day.mi[q] / 100; X[i] = x; Y[i] = y; CE[i] = w.cellAt(x, y); FREE[i] = t; MT[i] = -1; NEXT[i] = -1; SINCE[i] = t;
    }
    for (const a of todo) assign(cars[col[a]][0], rs[a], t);
  }

  // Forecast: last week's trips say where riders will be in the next 45 minutes; spare cars move to where cars are short.
  const pin = new Float32Array(78); for (let a = 0; a < 78; a++) { let s = 0; for (let b = 1; b < 78; b++) if (on[b]) s += day.OD[a * 78 + b] / 65535; pin[a] = s; }
  const want = new Float32Array(w.nc), have = new Float32Array(w.nc), zone = []; for (let c = 0; c < w.nc; c++) if (on[w.cca[c]]) zone.push(c);
  const spot = (c, k) => { const v = w.byCell[c]; return v.length ? v[Math.floor(hash(k) * v.length)] : -1; };
  function rebalance(t) {
    const h = t / 1800, h0 = Math.floor(h), k = h - h0; let tot = 0, free = 0;
    for (const c of zone) { const P = day.P, a = P[c * 48 + h0 % 48], b = P[c * 48 + (h0 + 1) % 48], d = h0 + 1 > 47 ? a : a * (1 - k) + b * (.5 + k * .5); want[c] = (d * pin[w.cca[c]]) ** .75; tot += want[c]; have[c] = 0; }
    const spare = []; for (let i = 0; i < n; i++) { if (idle(i, t) || moving(i, t)) { have[CE[i]]++; free++; if (idle(i, t) && t - SINCE[i] > 120 && HOLD[i] < t && LEFT[i] > K.chargeAt) spare.push(i); } else if (FREE[i] - t < 600 && FREE[i] > t) { have[CE[i]] += .6; free += .6; } }
    if (!spare.length || !tot) return;
    const gap = zone.map(c => [c, want[c] / tot * free - have[c]]).filter(g => g[1] > .6).sort((a, b) => b[1] - a[1]), used = new Set();
    for (const [c, g] of gap) for (let j = 0; j < Math.round(g); j++) {
      let b = 720, s = -1; for (const i of spare) if (!used.has(i) && (have[CE[i]] - want[CE[i]] / tot * free > .5 || !on[w.cca[CE[i]]])) { const e = drive(w, X[i], Y[i], CE[i], w.cx[c], w.cy[c], c, fa, fb); if (e < b) { b = e; s = i; } }
      if (s < 0) break; used.add(s); have[CE[s]]--; const v = spot(c, s * 977 + t | 0); if (v >= 0) go(s, t, w.nx[v], w.ny[v]); have[c]++;
    }
  }
  const nearestDepot = i => { let b = 1e9, k = 0; depots.forEach((d, j) => { const e = drive(w, X[i], Y[i], CE[i], d.x, d.y, d.c, fa, fb); if (e < b) { b = e; k = j; } }); return k; };
  function care(t) {                                                // charging and parking
    for (let i = 0; i < n; i++) if (idle(i, t)) {
      if (LEFT[i] < K.chargeAt) {
        const d = depots[nearestDepot(i)]; d.busy = d.busy.filter(x => x > t); go(i, t, d.x, d.y, KIND.TO_CHARGE);
        const start = d.busy.length >= K.bays ? [...d.busy].sort((a, b) => a - b)[d.busy.length - K.bays] : 0, t0 = Math.max(FREE[i], start), t1 = t0 + K.chargeMin * 60;
        d.busy.push(t1); leg(i, KIND.CHARGE, -1, t0, t1, d.x, d.y, d.x, d.y); FREE[i] = t1; MT[i] = -1; LEFT[i] = K.rangeMi; SINCE[i] = t1; charges++;
      } else if (plan.idle === 'depot' && t - SINCE[i] > 120 && HOLD[i] < t) { const d = depots[nearestDepot(i)]; if (Math.abs(X[i] - d.x) + Math.abs(Y[i] - d.y) > 400) { const a = hash(i) * 6.28, r = 150 * Math.sqrt(hash(i + 9)); go(i, t, d.x + Math.cos(a) * r, d.y + Math.sin(a) * r); } }
    }
  }
  const order = o => {                                              // a live call from the operator
    traffic(o.t); const c = w.cellAt(o.x, o.y), q = []; for (let i = 0; i < n; i++) if ((idle(i, o.t) || moving(i, o.t)) && HOLD[i] < o.t && LEFT[i] > K.chargeAt) q.push([eta(i, o.t, o.x, o.y, c), i]);
    q.sort((a, b) => a[0] - b[0]); let sent = 0; for (const [e, i] of q) { if (sent >= o.n || e > 2400) break; if (moving(i, o.t)) halt(i, o.t); const a = sent * 2.39996, r = 60 * Math.sqrt(sent + .5); go(i, o.t, o.x + Math.cos(a) * r, o.y + Math.sin(a) * r); HOLD[i] = FREE[i] + 2400; sent++; } o.sent = sent;
  };

  const state = (t, r) => ({ t, n, X, Y, CE, FREE, LEFT, asked: r, served, lost: r - served, on, zone, pin, idle: i => idle(i, t) || moving(i, t), here: i => here(i, t), hours, area, fa, fb });
  let r = 0, tick = OPEN, ci = 0; const queue = [...calls].sort((a, b) => a.t - b.t); let pend = [];
  while (true) {
    const tq = r < R ? day.t[ids[r]] : Infinity, tc = ci < queue.length ? queue[ci].t : Infinity, t = Math.min(tq, tc, tick); if (t >= CLOSE || t > until) break;
    if (t === tick) {
      traffic(t); if (plan.dispatch === 'optimizer') { pend = pend.filter(k => pick[k] > t); rematch(t, pend); }
      if ((tick - OPEN) % 60 === 0) care(t); if ((tick - OPEN) % 300 === 0 && plan.idle === 'forecast') rebalance(t);
      if (onHour && (tick - OPEN) % 3600 === 0) { const more = onHour(state(t, r)); if (more) { for (const o of more) order({ ...o, t }); } }
      if ((tick - OPEN) % 3600 === 0) yield { t, asked: r, served }; tick += 30; continue;
    }
    if (t === tc) { order(queue[ci++]); continue; }
    const q = ids[r], o = day.o[q], H = hours[Math.floor(t / 3600)], Z = area[w.nodeArea[o]]; H.asked++; Z.asked++;
    const lim = 60 * (K.patience[0] + (K.patience[1] - K.patience[0]) * hash(q)), [i, e] = best(t, w.nx[o], w.ny[o], w.ncell[o], day.mi[q] / 100, lim); quote[r] = e; patience[r] = lim / 60;
    if (i >= 0) { assign(i, r, t); served++; const f = day.fare[q] * 2.5, m = day.mi[q] / 100; rev += f; paid += m; busy += day.dur[q]; H.served++; H.rev += f; H.paid += m; Z.served++; pend.push(r); }
    r++;
  }
  // waits can change after a re-match, so add them up at the end
  const ws = []; for (let k = 0; k < r; k++) if (by[k] >= 0) { ws.push(wait[k]); const q = ids[k]; hours[Math.floor(day.t[q] / 3600)].wait += wait[k]; area[w.nodeArea[day.o[q]]].wait += wait[k]; }
  ws.sort((a, b) => a - b); const qtl = p => ws.length ? ws[Math.min(ws.length - 1, Math.floor(p * ws.length))] / 60 : 0;
  const cost = { cars: n * K.carPerDay, miles: (paid + empty) * K.perMile, depots: depots.length * K.depotPerDay }, spend = cost.cars + cost.miles + cost.depots;
  const stats = { asked: r, served, lost: r - served, share: r ? served / r : 0, cityAsked: day.t.length, p50: qtl(.5), p90: qtl(.9), meanWait: ws.reduce((a, b) => a + b, 0) / Math.max(1, ws.length) / 60,
    perCar: served / n, paidMi: paid, emptyMi: empty, emptyShare: empty / Math.max(1, empty + paid), withRider: busy / (n * (CLOSE - OPEN)), rev, cost, spend, profit: rev - spend, charges, costPerTrip: spend / Math.max(1, served), farePerTrip: rev / Math.max(1, served), hours, area };
  return { stats, ids, wait, by, pick, quote, patience, legs: L, plan };
}
export function simulate(w, day, plan, opt) { const g = steps(w, day, plan, opt); let s; while (!(s = g.next()).done); return s.value; }
