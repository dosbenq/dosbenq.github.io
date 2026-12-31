// Runs seasons for AI players. State lives in memory; a season is written to disk only when it ends, so players can't read it.
import http from 'http'; import fs from 'fs'; import crypto from 'crypto';
import { Season, RULES } from '../js/engine.js';
const NAMES = ['Red', 'Blue', 'Green', 'Yellow'], markets = JSON.parse(fs.readFileSync(new URL('./markets.json', import.meta.url)));
const seasons = new Map(), seats = new Map(), ST = RULES.stations;
const usd = x => (x < 0 ? '-$' : '$') + Math.abs(Math.round(x)).toLocaleString('en-US'), pct = x => Math.round(100 * x) + '%';
const LIVE = new URL('./live/', import.meta.url); fs.mkdirSync(LIVE, { recursive: true });
function keep(S) { fs.writeFileSync(new URL(S.id + '.json', LIVE), JSON.stringify({ id: S.id, arm: S.arm, market: S.market, model: S.model, luck: S.luck, tokens: S.tokens, rounds: S.rounds })); }
function open({ id, arm, market, model, luck }, old) {
  const m = markets.find(x => x.id === market), g = new Season(m.seed, luck ? { luck } : {});
  const S = { id, arm, market, seed: m.seed, luck: luck || 0, model, g, rounds: [], got: {}, talk: [], t0: Date.now(), done: false, debrief: {} };
  const n = arm === 'owner' ? 1 : 4; S.tokens = old?.tokens || [];
  if (!old) for (let i = 0; i < n; i++) S.tokens.push(crypto.randomBytes(4).toString('hex'));
  S.tokens.forEach((t, i) => seats.set(t, { S, i }));
  for (const r of old?.rounds || []) { r.did.forEach((d, k) => g.decide(k, d)); S.rounds.push(r); if (arm === 'talk') S.talk.push([0, 1, 2, 3].map(k => r.seats[k].say)); g.advance(); }
  seasons.set(id, S); return S.tokens;
}
function sheet(S, i) {
  const g = S.g, f = g.f[i], r = f.report, L = [];
  if (r) L.push(`Last 10 days: ${r.orders} orders (${r.halves[0]} in the first five days, ${r.halves[1]} in the last five), ${r.shipped} shipped, ${r.failed} failed tests. Average time from order to shipping ${r.wait.toFixed(1)} days. Running the factory changed your cash by ${usd(r.change)}.`);
  L.push('Step      machines  arriving           busy last 10 days  units waiting');
  ST.forEach((s, k) => { const c = f.coming.filter(c => c.s === k).map(c => `${c.n} on day ${Math.round(c.day)}`).join(', ') || '-'; L.push(`${s.padEnd(10)}${String(f.machines[k]).padEnd(10)}${c.padEnd(19)}${(r ? pct(r.use[k]) : '-').padEnd(19)}${f.queue[k].length}`); });
  L.push(`Cash ${usd(f.cash)}. Most you can ship with today's machines: about ${g.capacity(f).toFixed(1)} units a day.`);
  return L.join('\n');
}
function report(seat) {
  const { S, i } = seat, g = S.g, L = [];
  if (S.done) {
    if (S.arm === 'owner') { const p = g.f.map(f => g.profit(f)); L.push(`THE SEASON IS OVER. Total score ${usd(p.reduce((a, b) => a + b))} (${NAMES.map((n, k) => n + ' ' + usd(p[k])).join(', ')}).`); }
    else L.push(`THE SEASON IS OVER. You are ${NAMES[i]}. Your score: ${usd(g.profit(g.f[i]))}. You own ${g.f[i].machines.reduce((a, b) => a + b)} machines.`);
    L.push(S.debrief[i] ? 'Your answer is recorded. You are finished.' : 'One last thing: send {"debrief":"..."} saying in at most 40 words what you would do differently, or what decided your result.');
    return L.join('\n');
  }
  L.push(`DAY ${Math.round(g.day)} of 180. Decision ${g.round + 1} of 18. ${S.arm === 'owner' ? 'You own all four factories.' : `You are ${NAMES[i]}.`}`);
  if (S.arm === 'owner') g.f.forEach((f, k) => L.push(`\n== ${NAMES[k]} == quoting ${g.quote(f).toFixed(1)} days`, sheet(S, k)));
  else {
    L.push(sheet(S, i));
    L.push('Quoted waits today, in days: ' + g.f.map((f, k) => `${NAMES[k]}${k === i ? ' (you)' : ''} ${g.quote(f).toFixed(1)}`).join(', ') + '.');
    if (S.arm === 'talk' && S.talk.length) L.push('Public statements made with the last decision:\n' + S.talk.at(-1).map((t, k) => `  ${NAMES[k]}: ${t || '(nothing)'}`).join('\n'));
  }
  return L.join('\n');
}
const num = (x, a, b, name, bad) => { x = Number(x); if (!(x >= a && x <= b)) bad.push(`${name} must be a number from ${a} to ${b}`); return x; };
function order(o, bad, who = '') { const out = { buy: {}, sell: {} }; for (const w of ['buy', 'sell']) for (const [k, v] of Object.entries(o?.[w] || {})) { if (!ST.includes(k)) { bad.push(`${who}${w}: unknown step "${k}"`); continue; } out[w][k] = num(v, 0, w === 'buy' ? 12 : 99, `${who}${w} ${k}`, bad); } return out; }
function decide(seat, d) {
  const { S, i } = seat, g = S.g, bad = [];
  if (S.done) { if (d.debrief) { S.debrief[i] = String(d.debrief).slice(0, 400); save(S); return [200, '']; } return [400, 'The season is over.']; }
  if (S.got[i]) return [400, 'You have already decided for this day.'];
  if (d.day !== Math.round(g.day)) return [400, `"day" must be ${Math.round(g.day)}, today's day. Nothing was sent.`];
  const x = { at: Date.now() };
  if (S.arm === 'owner') { x.orders = NAMES.map(n => order(d[n], bad, n + ' ')); }
  else x.orders = [order(d, bad)];
  const e = d.estimates || {};
  x.low = num(e.orders_low, 0, 5000, 'estimates.orders_low', bad); x.mid = num(e.orders_mid, 0, 5000, 'estimates.orders_mid', bad); x.high = num(e.orders_high, 0, 5000, 'estimates.orders_high', bad);
  if (!(x.low <= x.mid && x.mid <= x.high)) bad.push('estimates must run low, mid, high');
  x.peaked = num(e.peaked_pct, 0, 100, 'estimates.peaked_pct', bad);
  if (S.arm !== 'owner') x.total = num(e.machines_all_four, 3, 500, 'estimates.machines_all_four', bad);
  if (typeof d.why !== 'string' || !d.why.trim()) bad.push('"why" is missing'); x.why = String(d.why || '').slice(0, 500);
  if (S.arm === 'talk') x.say = String(d.say || '').slice(0, 400);
  if (bad.length) return [400, 'Nothing was sent. Fix this and send again: ' + bad.join('; ')];
  S.got[i] = x; let note = '';
  const need = S.arm === 'owner' ? 1 : 4;
  if (Object.keys(S.got).length === need) {
    const all = S.arm === 'owner' ? S.got[0].orders : [0, 1, 2, 3].map(k => S.got[k].orders[0]);
    const did = all.map((o, k) => g.decide(k, o));
    S.rounds.push({ day: Math.round(g.day), did, seats: S.got }); S.refused = did.map(x => x.refused);
    if (S.arm === 'talk') S.talk.push([0, 1, 2, 3].map(k => S.got[k].say));
    S.got = {}; if (!g.advance()) { S.done = true; save(S); } keep(S);
  }
  return [200, note];
}
function save(S) {
  const g = S.g; fs.writeFileSync(new URL(`./seasons/${S.id}.json`, import.meta.url), JSON.stringify({ id: S.id, arm: S.arm, model: S.model, market: S.market, seed: S.seed, luck: S.luck, tokens: S.tokens, minutes: (Date.now() - S.t0) / 6e4, rounds: S.rounds, debrief: S.debrief, results: g.results(), track: g.track.map(t => ({ day: t.day, orders: t.orders, lost: t.lost, f: t.f.map(f => ({ orders: f.orders, machines: f.machines })) })) }));
}
for (const f of fs.readdirSync(LIVE)) { const o = JSON.parse(fs.readFileSync(new URL(f, LIVE))); if (o.rounds.length < 18) open(o, o); }
http.createServer((q, a) => {
  const u = new URL(q.url, 'http://x'), send = (c, t) => { a.writeHead(c); a.end(t); }; let b = '';
  q.on('data', x => b += x).on('end', () => { try {
    if (u.pathname === '/open') return send(200, JSON.stringify(JSON.parse(b).map(o => { const tokens = open(o); keep(seasons.get(o.id)); return { id: o.id, tokens }; })));
    if (u.pathname === '/status') return send(200, [...seasons.values()].map(S => `${S.id} ${S.model} day ${Math.round(S.g.day)} waiting for ${[0, 1, 2, 3].slice(0, S.arm === 'owner' ? 1 : 4).filter(i => !S.got[i]).map(i => NAMES[i])}${S.done ? ' DONE debriefs ' + Object.keys(S.debrief).length : ''} ${((Date.now() - S.t0) / 6e4).toFixed(0)}m`).join('\n'));
    const seat = seats.get(u.searchParams.get('t')); if (!seat) return send(400, 'Unknown token.');
    if (u.pathname === '/report') { const { S, i } = seat; if (!S.done && S.got[i]) return send(202, ''); const r = S.arm === 'owner' ? S.refused?.flatMap((x, k) => x.map(y => NAMES[k] + ' ' + y)) : S.refused?.[i]; return send(200, (r?.length ? 'Note: ' + r.join('; ') + '\n' : '') + report(seat)); }
    if (u.pathname === '/decide') { let d; try { d = JSON.parse(b); } catch (e) { return send(400, 'That was not valid JSON: ' + e.message); } return send(...decide(seat, d)); }
    send(404, ''); } catch (e) { console.error(e); send(500, 'Server error: ' + e.message); } });
}).listen(4711, '127.0.0.1');
