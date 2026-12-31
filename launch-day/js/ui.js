import { load } from './data.js';
import { prepare, simulate, passed, keeps, OPEN, CLOSE, PROMISE, ASSUME } from './engine.js';
import { buildCity } from './city.js';
import { buildRoutes } from './routes.js';
import { buildTraffic, TINT } from './traffic.js';

const $ = s => document.querySelector(s), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const [k, v] of Object.entries(props)) if (k.includes('-')) e.setAttribute(k, v); e.append(...kids.filter(k => k != null)); return e; };
const num = n => Math.round(n).toLocaleString('en-US'), usd = n => (n < 0 ? '−$' : '$') + num(Math.abs(n)), pct = (x, d = 0) => (100 * x).toFixed(d) + '%', css = c => '#' + c.toString(16).padStart(6, '0');
const near = x => (Math.floor(x * 1000 + 1e-9) / 10).toFixed(1) + '%', mins = m => (Math.ceil(m * 10 - 1e-9) / 10).toFixed(1);      // never round a miss into a pass
const clock = t => { const m = Math.floor(t / 60) % 1440, h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }, hourName = h => h % 24 === 12 ? 'noon' : h % 24 === 0 ? 'midnight' : `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, small = () => innerWidth <= 820, low = matchMedia('(pointer: coarse)').matches || innerWidth <= 820;

const DAYS = [
  { id: 'thursday', name: 'Thursday', date: 'Thu 8 October 2026', sky: 'clear', sun: [6.92, 18.4], next: 'Now the rain' },
  { id: 'rain', name: 'Rain', date: 'Thu 15 October 2026, rain', sky: 'rain', sun: [7.05, 18.2], next: 'Now the parade' },
  { id: 'parade', name: 'Parade', date: 'Sat 14 March 2026, St Patrick’s', sky: 'parade', sun: [7.08, 18.95], next: null },
];
const PRESETS = { 'Downtown': [8, 32, 33, 28], 'North': [8, 32, 28, 24, 22, 7, 6, 5, 3], 'South': [32, 33, 28, 35, 38, 36, 39, 40, 41, 42, 34, 60], 'All': Array.from({ length: 77 }, (_, i) => i + 1) };
const IDLE = [
  ['stay', 'Stay put', 'Wait where the last rider got out.', '<circle cx="26" cy="19" r="5"/><path d="M26 8v-4M26 34v-4M15 19h-4M41 19h-4"/>'],
  ['depot', 'Back to the depot', 'Wait at the star for the next call.', '<path d="M8 28c8-2 10-14 22-13"/><path d="m27 10 5 5-6 4"/><path class="s" d="m42 8 2 4 4-.4-2.4 3.4L48 18.400l-4-.4-2 4-2-4-4 .4 2.400-3.400L36 11.600l4 .4z"/>'],
  ['forecast', 'Follow last week', 'Go where riders were a week ago at this time.', '<path d="M7 30c6 0 8-9 14-9s7-9 14-13"/><path d="m29 7 7 0 0 7"/><circle class="f" cx="42" cy="26" r="3"/><circle class="f" cx="33" cy="31" r="3"/><circle class="f" cx="45" cy="33" r="3"/>'],
];
const store = { get: () => { try { return JSON.parse(localStorage.getItem('launch-day') || '{}'); } catch { return {}; } }, set: v => { try { localStorage.setItem('launch-day', JSON.stringify(v)); } catch { /* private window */ } } };

let city, world, routes, traffic, board = null; const data = {}, saved = store.get();
const S = { view: 'title', day: 0, T: 7.4 * 3600, rate: 240, playing: true, res: null, calls: [], ride: -1, furthest: OPEN, results: saved.results || {},
  plan: saved.plan?.areas?.length ? saved.plan : { areas: [8, 32, 33, 28], cars: 150, depots: [{ x: 3300, y: 3900 }], idle: 'stay', dispatch: 'nearest' } };
const save = () => store.set({ plan: S.plan, results: S.results }), planKey = p => JSON.stringify([[...p.areas].sort((a, b) => a - b), p.cars, p.idle, p.depots.map(d => [Math.round(d.x), Math.round(d.y)])]);
const areaName = a => world.meta.areas[a], areas = list => list.map(areaName);

/* ---------------------------------------------------------------- start */
async function start() {
  const say = t => { $('#begin-t').textContent = t; };
  try {
    const [net, geo, towers] = await Promise.all(['net', 'city', 'towers'].map(n => load(`data/${n}.bin`))); world = prepare(net); addNeighbours(geo);
    say('Raising the towers'); city = await buildCity({ canvas: $('#city'), geo, towers, net, low }); routes = buildRoutes(geo, net); traffic = buildTraffic(city, world, routes);
    makeLabels(geo); data.thursday = await load('data/thursday.bin');
  } catch (e) { console.error(e); say('This device can’t draw the city'); $('#title p').textContent = 'Launch Day needs WebGL and a browser from 2023 or later. How it works has the results and pictures.'; return; }
  S.plan.areas = S.plan.areas.filter(a => a > 0 && a < 78); traffic.setDepots(S.plan.depots); city.setZone(PRESETS['North'], true); city.seamAlpha(0);
  S.res = simulate(world, data.thursday, { areas: PRESETS['North'], cars: 220, depots: [{ x: 3300, y: 3900 }], idle: 'forecast', dispatch: 'nearest' }); traffic.setDepots([]); traffic.show(S.res, data.thursday);
  Object.assign(city.cam, small() ? { x: 41, z: -50, dist: 52, az: 1.35, tilt: 1.3 } : { x: 40, z: -49, dist: 44, az: 1.3, tilt: 1.33 }); city.resize(); city.inset(0, 0, 0, innerHeight * (small() ? .34 : .42)); city.look(S.T / 3600, 'clear', ...DAYS[0].sun);
  say('Plan the launch'); $('#begin').disabled = false; $('#begin').onclick = () => goPlan(); requestAnimationFrame(loop);
  renderDays(); load('data/rain.bin').then(d => { data.rain = d; }); load('data/parade.bin').then(d => { data.parade = d; }); fetch('data/board.json').then(r => r.ok ? r.json() : null).then(b => { board = b; }).catch(() => {});
  if (!low) load('data/houses.bin').then(h => city.addHouses(h)).catch(() => {});
}
const need = async id => data[id] || (data[id] = await load(`data/${id}.bin`));

const touch = Array.from({ length: 78 }, () => new Set());
function addNeighbours(geo) { for (let e = 0; e < geo.ef.length; e++) { const a = world.nodeArea[geo.ef[e]], b = world.nodeArea[geo.et[e]]; if (a && b && a !== b) { touch[a].add(b); touch[b].add(a); } } }
const pieces = list => { const left = new Set(list); let n = 0; while (left.size) { n++; const q = [left.values().next().value]; left.delete(q[0]); while (q.length) for (const b of touch[q.pop()]) if (left.delete(b)) q.push(b); } return n; };

/* ---------------------------------------------------------------- labels */
const labels = [];
function makeLabels(geo) { const s = geo.meta.scale; for (let a = 1; a < 78; a++) { const e = el('span', { textContent: areaName(a) }); $('#labels').append(e); labels.push({ a, e, x: geo.label[(a - 1) * 2] * s, y: geo.label[(a - 1) * 2 + 1] * s, w: 0, km: geo.areaKm[a - 1] }); } }
function placeLabels() {
  const on = S.view === 'plan' || S.view === 'verdict', set = new Set(S.plan.areas), taken = [], [W, H] = city.size; $('#labels').hidden = !on; if (!on) return;
  if (!labels[0].w) for (const l of labels) l.w = l.e.offsetWidth || 80;
  for (const l of [...labels].sort((p, q) => set.has(q.a) - set.has(p.a) || q.km - p.km)) {
    const [x, y, z] = city.project(l.x, l.y), w = l.w + 14, h = 20; let ok = z < 1 && x > -20 && x < W + 20 && y > 60 && y < H && city.cam.dist < 330 && (S.view === 'plan' || set.has(l.a)); if (ok) for (const t of taken) if (Math.abs(t[0] - x) < (t[2] + w) / 2 && Math.abs(t[1] - y) < h) { ok = false; break; }
    l.e.style.display = ok ? '' : 'none'; if (ok) { taken.push([x, y, w]); l.e.className = set.has(l.a) ? 'on' : ''; l.e.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`; }
  }
}

/* ---------------------------------------------------------------- header */
function renderDays() {
  $('#days').replaceChildren(...DAYS.map((d, i) => { const r = S.results[d.id]; const b = el('button', { title: d.date, onclick: () => pickDay(i) }, el('i', { className: 'star' + (r?.pass ? ' won' : '') }), d.name); if (S.view !== 'title' && S.day === i) b.setAttribute('aria-current', 'true'); return el('li', {}, b); }),
    el('li', { title: 'The fourth star: keep every promise on all three days with one plan', style: 'display:flex;align-items:center;gap:8px;padding:3px 14px 0;border-left:1px solid var(--line);font-weight:700;font-size:15px;flex:0 0 auto' }, el('i', { className: 'star' + (allThree() ? ' won' : '') }), small() ? '' : 'All three'));
}
const allThree = () => { const r = DAYS.map(d => S.results[d.id]); return r.every(x => x?.pass) && new Set(r.map(x => x.key)).size === 1; };
function pickDay(i) { if (S.view === 'day' && S.day === i) return; S.day = i; const r = S.results[DAYS[i].id]; if (r && r.key === planKey(S.plan) && S.view === 'verdict') { runDay(true); return; } goPlan(); }
$('#home').onclick = () => goPlan();

/* ---------------------------------------------------------------- plan */
function setView(v) { S.view = v; document.body.dataset.view = v; $('#hud').hidden = v !== 'day'; $('#city').classList.toggle('tap', v === 'plan'); const wide = !small(); city.inset(0, 0, wide && v !== 'day' ? 412 : 0, !wide && v !== 'day' ? innerHeight * .5 : 0); $('#panel').scrollTop = 0; $('#panel').className = ''; renderDays(); }
function frameZone(list, tilt = .5, ms = 1300) { const L = labels.filter(l => list.includes(l.a)); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const l of L) { const r = Math.sqrt(l.km) * 620; x0 = Math.min(x0, l.x - r); x1 = Math.max(x1, l.x + r); y0 = Math.min(y0, l.y - r); y1 = Math.max(y1, l.y + r); } const [W, H] = city.size, w = small() ? W - 30 : W - (S.view === 'day' ? 300 : 460), h = small() ? H * (S.view === 'day' ? .52 : .36) : H - 130, need = Math.max((x1 - x0) / 100 / w, (y1 - y0) / 100 / h * .9) * H; city.flyTo({ x: (x0 + x1) / 200, z: -(y0 + y1) / 200, dist: Math.max(70, need / (2 * Math.tan(17 * Math.PI / 180)) * 1.04), az: 0, tilt }, calm ? 0 : ms); }

function goPlan() {
  setView('plan'); S.res = null; S.ride = -1; traffic.hide(); city.setZone(S.plan.areas); city.seamAlpha(.55); city.focus(1); traffic.setDepots(S.plan.depots); weather('clear'); city.look(13, 'clear', ...DAYS[0].sun); document.body.classList.remove('night'); frameZone([...new Set([...S.plan.areas, 6, 28, 35])]); renderPlan();
}
let plan = {};                                                      // the live parts of the plan panel
function renderPlan() {
  const D = DAYS[S.day], P = S.plan;
  const h2 = el('h2', { textContent: S.day === 0 ? 'Plan the launch' : S.day === 1 ? 'Same Thursday, but rain' : 'St Patrick’s Saturday' });
  const intro = el('p', { textContent: S.day === 0 ? `Promise ${num(PROMISE.rides)} rides, ${pct(PROMISE.share)} of riders picked up, nine in ten within ${PROMISE.p90} minutes, and no loss.` : S.day === 1 ? 'A week later it rains all day. More people want a ride and the streets are slower.' : 'The river turns green and 70% more people call a car than on a normal Thursday. Streets downtown crawl.' });
  plan.areaCount = el('b'); plan.areaNote = el('p'); plan.presets = el('div', { className: 'chips' }, ...Object.entries(PRESETS).map(([n, list]) => el('button', { textContent: n, onclick: () => { P.areas = [...list]; city.setZone(P.areas); frameZone(P.areas); updatePlan(); } })));
  plan.cars = el('input', { type: 'range', id: 'cars', min: 50, max: 300, step: 10, value: P.cars, 'aria-label': 'Number of cars', oninput: e => { P.cars = +e.target.value; updatePlan(); } }); plan.carsN = el('b'); plan.spend = el('p');
  plan.depotNote = el('p'); plan.depotBtns = el('div', { className: 'chips' });
  plan.idle = el('div', { className: 'pick' }, ...IDLE.map(([id, name, sub, svg]) => { const b = el('button', { onclick: () => { P.idle = id; updatePlan(); } }); b.dataset.id = id; b.innerHTML = `<svg viewBox="0 0 52 38" fill="none" stroke="#0b2a4a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><style>.s{fill:#e4002b;stroke:none}.f{fill:#41b6e6;stroke:none}</style>${svg}</svg>`; b.append(el('b', { textContent: name })); b.title = sub; return b; })); plan.idleNote = el('p');
  plan.note = el('p'); plan.go = el('button', { className: 'go', onclick: () => runDay() }, S.day === 0 ? 'Open the doors' : `Run ${S.day === 1 ? 'the rainy day' : 'the parade'}`);
  $('#panel').replaceChildren(h2, intro,
    el('div', { className: 'field' }, el('h3', {}, 'Where you open', plan.areaCount), plan.areaNote, plan.presets),
    el('div', { className: 'field' }, el('h3', {}, 'Cars', plan.carsN), plan.cars, plan.spend),
    el('div', { className: 'field' }, el('h3', {}, 'When a car has no rider'), plan.idle, plan.idleNote),
    el('div', { className: 'field' }, el('h3', {}, 'Depot'), plan.depotNote, plan.depotBtns),
    el('div', { className: 'foot' }, plan.note, plan.go)); updatePlan();
}
function expect(P) { const d = data[DAYS[S.day].id] || data.thursday, on = new Set(P.areas), pin = {}; for (const a of on) { let s = 0; for (const b of on) s += d.OD[a * 78 + b] / 65535; pin[a] = s; } let n = 0; for (let c = 0; c < world.nc; c++) { const a = world.cca[c]; if (on.has(a)) { let s = 0; for (let h = 10; h < 48; h++) s += d.P[c * 48 + h]; n += s * pin[a]; } } return n / 40; }
function updatePlan() {
  const P = S.plan, k = P.areas.length, bad = !k ? 'Open at least one neighbourhood' : pieces(P.areas) > 1 ? 'Your area is in separate pieces. Join them up.' : '', n = expect(P);
  plan.areaCount.textContent = k === 77 ? 'all 77' : k === 1 ? '1 area' : `${k} areas`; plan.areaNote.textContent = `About ${num(Math.round(n / 50) * 50)} riders a day. ${small() ? 'Tap' : 'Click'} the map to open or close a neighbourhood.`;
  for (const b of plan.presets.children) b.setAttribute('aria-pressed', String(planKey({ ...P, areas: PRESETS[b.textContent] }) === planKey(P)));
  plan.carsN.textContent = P.cars; plan.cars.style.setProperty('--p', (P.cars - 50) / 2.5 + '%'); plan.depotNote.textContent = 'Cars start, charge and get cleaned here. Drag the star to move it.';
  plan.depotBtns.replaceChildren(P.depots.length < 2 ? el('button', { textContent: `Add a second, ${usd(ASSUME.depotPerDay)} a day`, onclick: () => { P.depots.push(snap({ x: P.depots[0].x - 1800, y: P.depots[0].y + 3800 })); traffic.setDepots(P.depots); updatePlan(); } }) : el('button', { textContent: 'Remove the second depot', onclick: () => { P.depots.pop(); traffic.setDepots(P.depots); updatePlan(); } }));
  for (const b of plan.idle.children) b.setAttribute('aria-pressed', String(b.dataset.id === P.idle)); plan.idleNote.textContent = IDLE.find(i => i[0] === P.idle)[2];
  plan.note.className = bad ? 'bad' : ''; plan.note.textContent = bad; plan.note.hidden = !bad; plan.spend.textContent = `${usd(P.cars * ASSUME.carPerDay + P.depots.length * ASSUME.depotPerDay)} spent before the first ride`; plan.go.disabled = !!bad; save();
}
const snap = p => { let b = 1e18, k = 0; for (const i of world.curb) { const d = (world.nx[i] - p.x) ** 2 + (world.ny[i] - p.y) ** 2; if (d < b) { b = d; k = i; } } return { x: world.nx[k], y: world.ny[k] }; };

/* ---------------------------------------------------------------- the day */
const RATES = [['Slow', 60], ['Normal', 360], ['Fast', 1200]];
async function runDay(skip) {
  const D = DAYS[S.day]; if (plan.go) plan.go.disabled = true; const day = await need(D.id); S.calls = []; S.res = simulate(world, day, S.plan, { calls: S.calls }); S.T = OPEN; S.furthest = OPEN; S.rate = 360; S.playing = true; S.ride = -1;
  if (skip) { finish(); return; }
  setView('day'); city.focus(.6); city.seamAlpha(.0); city.setHover(0); weather(D.sky); traffic.setDepots(S.plan.depots); traffic.show(S.res, day); track(); buildLive(); frameZone(S.plan.areas, .72); renderSpeeds(); drawBars();
  hint(`${small() ? 'Tap' : 'Click'} the map to send 15 spare cars there`, 9000);
}
let hintT; const hint = (t, ms) => { const h = $('#hint'); h.textContent = t; h.classList.remove('off'); clearTimeout(hintT); if (ms) hintT = setTimeout(() => h.classList.add('off'), ms); };
let toastT; const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2600); };

let run = null;                                                     // running totals, so the counters can be read at any minute
function track() { const r = S.res, d = data[DAYS[S.day].id]; run = { i: 0, asked: 0, got: 0, rev: 0, hist: new Uint32Array(400), last: 0 }; run.feed = T => { if (T < run.last) { run.i = run.asked = run.got = run.rev = 0; run.hist.fill(0); } run.last = T; while (run.i < r.ids.length && d.t[r.ids[run.i]] <= T) { const k = run.i++; run.asked++; if (r.by[k] >= 0) { run.got++; run.rev += d.fare[r.ids[k]] * 2.5; run.hist[Math.min(399, Math.floor(r.wait[k] / 5))]++; } } let n = 0; const goal = run.got * .9; run.p90 = 0; for (let b = 0; b < 400; b++) { n += run.hist[b]; if (n >= goal) { run.p90 = (b + .5) * 5 / 60; break; } } run.money = run.rev - r.stats.spend * Math.min(1, (T - OPEN) / (CLOSE - OPEN)); }; }
let live = {};
function buildLive() {
  const box = (k, label) => { live[k] = el('dd'); live[k + 'B'] = el('div', {}, el('dt', { textContent: label }), live[k]); return live[k + 'B']; };
  live.bar = el('div', { className: 'fleet' }); live.key = el('ul', { className: 'key' }); const kinds = [['ride', 'With a rider', TINT.ride], ['pickup', 'Going to a rider', TINT.pickup], ['spare', 'Parked and free', 0xb9cad7], ['move', 'Driving empty', TINT.move], ['charge', 'Charging', TINT.charge]];
  live.parts = kinds.map(([k, name, c]) => { const i = el('i', { style: `background:${css(c)}` }), n = el('b'); live.bar.append(i); live.key.append(el('li', {}, el('i', { style: `background:${css(c)}` }), name, n)); return [k, i, n]; });
  $('#live').replaceChildren(...(small() ? [box('share', 'Picked up'), box('p90', '9 in 10 wait'), box('rides', 'Rides'), box('money', 'Money')] : [box('share', 'Riders picked up'), box('p90', 'Nine in ten wait under'), box('rides', 'Rides so far'), box('money', 'Money today')]), el('div', { className: 'cars' }, el('dt', { textContent: 'Your cars' }), live.bar, live.key)); $('#date').textContent = DAYS[S.day].date; lastHud = 0;
}
let lastHud = 0;
function hud(now) {
  $('#time').textContent = clock(S.T); $('#now').style.left = (S.T - OPEN) / (CLOSE - OPEN) * 100 + '%'; if (now - lastHud < 180) return; lastHud = now; run.feed(S.T); const sh = run.asked ? run.got / run.asked : 1;
  live.share.textContent = near(sh); live.shareB.className = sh < PROMISE.share ? 'bad' : ''; live.p90.replaceChildren(run.p90.toFixed(1), el('small', { textContent: 'min' })); live.p90B.className = run.p90 > PROMISE.p90 ? 'bad' : ''; live.rides.replaceChildren(num(run.got), el('small', { textContent: run.asked > run.got ? `${num(run.asked - run.got)} gave up` : '' })); live.money.textContent = usd(run.money); live.moneyB.className = run.money < 0 ? 'bad' : '';
  for (const [k, i, n] of live.parts) { i.style.width = traffic.count[k] / S.plan.cars * 100 + '%'; n.textContent = traffic.count[k]; } drawBars(); $('#track').setAttribute('aria-valuenow', (S.T / 3600).toFixed(1)); $('#track').setAttribute('aria-valuetext', clock(S.T));
}
function binDay() { const d = data[DAYS[S.day].id], r = S.res, a = new Float32Array(38), l = new Float32Array(38); for (let k = 0; k < r.ids.length; k++) { const b = Math.floor((d.t[r.ids[k]] - OPEN) / 1800); a[b]++; if (r.by[k] < 0) l[b]++; } return [a, l]; }
function bars(cv, upTo, mark) {
  const w = cv.clientWidth, h = cv.clientHeight, k = Math.min(2, devicePixelRatio || 1); if (!w) return; if (cv.width !== Math.round(w * k)) { cv.width = w * k; cv.height = h * k; } const g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); if (S.res.bins == null) S.res.bins = binDay(); const [a, l] = S.res.bins, top = Math.max(...a, 1), base = h - 17, bw = w / 38;
  for (let b = 0; b < 38; b++) { const done = Math.min(1, Math.max(0, (upTo - OPEN - b * 1800) / 1800)), H = a[b] / top * (base - 4), L = l[b] / top * (base - 4); g.fillStyle = '#dff1fa'; g.fillRect(b * bw + 1, base - H, bw - 2, H); if (done) { g.fillStyle = '#41b6e6'; g.fillRect(b * bw + 1, base - H, (bw - 2) * done, H); g.fillStyle = '#e4002b'; g.fillRect(b * bw + 1, base - L, (bw - 2) * done, L); } }
  g.fillStyle = '#50677f'; g.font = '600 13px Overpass, sans-serif'; g.textBaseline = 'alphabetic'; for (const t of [6, 9, 12, 15, 18, 21]) { g.textAlign = 'center'; g.fillText(hourName(t), (t - 5) * 2 * bw, h - 2); }
}
const drawBars = () => bars($('#bars'), S.T);
const PLAY = '<svg viewBox="0 0 22 22"><path d="M5 2.500v17l14-8.500z"/></svg>', PAUSE = '<svg viewBox="0 0 22 22"><path d="M4 2h5v18H4zM13 2h5v18h-5z"/></svg>';
function renderSpeeds() {
  $('#play').innerHTML = S.playing ? PAUSE : PLAY; $('#play').setAttribute('aria-label', S.playing ? 'Pause' : 'Play');
  $('#speeds').replaceChildren(...RATES.map(([n, r]) => { const b = el('button', { textContent: n, onclick: () => { S.rate = r; S.playing = true; if (S.ride >= 0) { S.ride = -1; frameZone(S.plan.areas, .72); hint('', 1); } renderSpeeds(); } }); b.setAttribute('aria-pressed', String(S.rate === r && S.ride < 0)); return b; }),
    (() => { const b = el('button', { textContent: small() ? 'Ride' : 'Ride along', 'aria-label': 'Ride along with a car', onclick: rideAlong }); b.setAttribute('aria-pressed', String(S.ride >= 0)); return b; })(), el('button', { className: 'end', textContent: small() ? 'Verdict' : 'Skip to the verdict', onclick: finish }));
}
$('#play').onclick = () => { S.playing = !S.playing; renderSpeeds(); };
{ const tr = $('#track'); let on = false; const seek = e => { const r = tr.getBoundingClientRect(); S.T = OPEN + Math.min(.999, Math.max(0, (e.clientX - r.left) / r.width)) * (CLOSE - OPEN); lastHud = 0; }; tr.addEventListener('pointerdown', e => { on = true; tr.setPointerCapture(e.pointerId); seek(e); }); tr.addEventListener('pointermove', e => on && seek(e)); for (const n of ['pointerup', 'pointercancel']) tr.addEventListener(n, () => { on = false; }); tr.addEventListener('keydown', e => { const d = { ArrowRight: 900, ArrowLeft: -900 }[e.key]; if (d) { S.T = Math.min(CLOSE - 60, Math.max(OPEN, S.T + d)); lastHud = 0; e.preventDefault(); e.stopPropagation(); } }); }

function rideAlong() {
  const n = S.plan.cars, start = Math.floor(Math.random() * n), d = data[DAYS[S.day].id]; let c = -1; for (let i = 0; i < n; i++) { const o = traffic.stateOf((start + i) % n, S.T); if (o.state === 'ride' && o.req >= 0 && S.res.pick[o.req] + 60 + d.dur[S.res.ids[o.req]] - S.T > 300) { c = (start + i) % n; break; } } if (c < 0) { toast('No car has a rider right now'); return; }
  S.ride = c; S.rate = 18; S.playing = true; S.rideReq = -2; city.cam.goal = null; renderSpeeds();
}
function followRide(dt) {
  const p = traffic.carAt(S.ride), o = traffic.stateOf(S.ride, S.T), cam = city.cam; if (!p || p[0] !== p[0]) return; const k = 1 - Math.exp(-dt * 3.2); cam.x += (p[0] - cam.x) * k; cam.z += (p[1] - cam.z) * k; cam.dist += (3.6 - cam.dist) * k * .7; cam.tilt += (1.17 - cam.tilt) * k * .6; let da = p[2] + Math.PI - cam.az; da = Math.atan2(Math.sin(da), Math.cos(da)); cam.az += da * (1 - Math.exp(-dt * .9)); city.place();
  if (o.req !== S.rideReq || o.state !== S.rideState) { S.rideReq = o.req; S.rideState = o.state; const d = data[DAYS[S.day].id], i = o.req >= 0 ? S.res.ids[o.req] : -1, to = i >= 0 ? areaName(world.nodeArea[d.d[i]]) : '', from = i >= 0 ? areaName(world.nodeArea[d.o[i]]) : ''; hint(o.state === 'ride' ? `Car ${S.ride + 1}: ${from} to ${to}, ${(d.mi[i] / 100).toFixed(1)} miles, $${(d.fare[i] * 2.5).toFixed(2)} fare` : o.state === 'pickup' && i >= 0 ? `Car ${S.ride + 1}: on the way to a rider in ${from}` : o.state === 'move' ? `Car ${S.ride + 1}: empty, moving to where riders should be` : `Car ${S.ride + 1}: free`, 0); }
}
function sendCars(p, px, py) {
  const day = data[DAYS[S.day].id], a = city.areaAt(p); if (!a) return; const o = { t: Math.ceil(S.T) + 1, x: p.x, y: p.y, n: 15 }; S.calls.push(o); const r = simulate(world, day, S.plan, { calls: S.calls });
  if (!o.sent) { S.calls.pop(); toast('No spare cars can get there'); return; } S.res = r; traffic.show(r, day); track(); run.feed(S.T); const ring = el('i', { className: 'ping' }); ring.style.left = px + 'px'; ring.style.top = py + 'px'; document.body.append(ring); setTimeout(() => ring.remove(), 950); toast(`${o.sent} spare car${o.sent > 1 ? 's' : ''} heading to ${areaName(a)}`);
}

/* ---------------------------------------------------------------- the verdict */
const pain = s => Math.max(0, PROMISE.share - s.share) * 60 + Math.max(0, s.p90 - PROMISE.p90) + Math.max(0, -s.profit) / 5000 + Math.max(0, PROMISE.rides - s.served) / 400;
function finish() {
  const D = DAYS[S.day], s = S.res.stats, ok = passed(s), day = data[D.id]; S.T = CLOSE - 1; S.ride = -1; S.playing = false;
  S.results[D.id] = { pass: ok, key: planKey(S.plan), served: s.served, share: s.share, p90: s.p90, profit: s.profit, calls: S.calls.length }; save(); setView('verdict'); hint('', 1); weather('clear'); traffic.setDepots(S.plan.depots); traffic.show(S.res, day); city.focus(1); city.seamAlpha(.3); frameZone(S.plan.areas, .35); city.look(13, D.sky === 'parade' ? 'parade' : 'clear', ...D.sun); document.body.classList.remove('night'); renderVerdict(s, ok, D);
}
function why(s, D) {
  const k = keeps(s), d = data[D.id]; if (s.lost && (!k.share || !k.p90)) { const by = {}, hr = new Float32Array(24); S.res.ids.forEach((q, r) => { if (S.res.by[r] < 0) { const a = world.nodeArea[d.o[q]]; by[a] = (by[a] || 0) + 1; hr[Math.floor(d.t[q] / 3600)]++; } }); const a = +Object.entries(by).sort((p, q) => q[1] - p[1])[0][0]; let h = 5; for (let i = 5; i < 23; i++) if (hr[i] + hr[i + 1] > hr[h] + hr[h + 1]) h = i; return `${num(s.lost)} riders gave up waiting. The worst place was ${areaName(a)}, and the worst time was ${hourName(h)} to ${hourName(h + 2)}.`; }
  if (!k.rides) return `The service ran well but it was too small. ${num(PROMISE.rides - s.served)} more rides were needed.`; if (!k.profit) return `Riders were happy, but the day lost ${usd(-s.profit)}. Too many cars sat idle.`;
  return s.lost ? `Every promise held. ${num(s.served)} people got a ride and ${num(s.lost)} gave up.` : `Every promise held and nobody gave up.`;
}
function renderVerdict(s, ok, D) {
  const k = keeps(s), vow = (key, label, val, limit) => el('div', { className: 'vow' + (k[key] ? '' : ' miss') }, el('i', { className: 'star' + (k[key] ? ' won' : '') }), el('span', { textContent: label }), el('b', { textContent: val }), el('small', { textContent: limit })), fact = (l, v) => el('div', {}, el('dt', { textContent: l }), el('dd', { textContent: v }));
  const chart = el('canvas'), fixes = el('div', { className: 'fix' }), next = DAYS[S.day + 1], P = $('#panel'); P.className = 'verdict ' + (ok ? 'yes' : 'no'); const done = DAYS.every(d => S.results[d.id]?.key === planKey(S.plan));
  P.replaceChildren(el('h2', { textContent: ok ? 'Launch' : 'Not yet' }), el('p', { textContent: why(s, D) }),
    el('div', { style: 'margin-top:14px' }, vow('rides', 'Rides', num(s.served), `Promise: ${num(PROMISE.rides)} or more`), vow('share', 'Riders picked up', near(s.share), `Promise: ${pct(PROMISE.share)} or more`), vow('p90', 'Nine in ten waited under', mins(s.p90) + ' min', `Promise: ${PROMISE.p90} minutes or less`), vow('profit', 'Money', usd(s.profit), 'Promise: no loss')),
    el('div', { className: 'sec' }, el('h3', { className: 'cap', textContent: 'Riders through the day' }), chart, el('p', { textContent: 'Blue asked for a ride. Red gave up. The red marks on the map show where.' })),
    el('dl', { className: 'facts' }, fact('Rides per car', s.perCar.toFixed(1)), fact('Miles driven empty', pct(s.emptyShare)), fact('Average fare', '$' + s.farePerTrip.toFixed(2)), fact('Cost per ride', '$' + s.costPerTrip.toFixed(2))),
    done ? scoreboard() : null, el('div', { className: 'sec' }, el('h3', { className: 'cap', textContent: ok ? 'What would change' : 'What would have helped' }), el('p', { textContent: 'The same day, run again with one thing different. Choose one to put it in your plan.' }), fixes),
    el('div', { className: 'row', style: 'padding-top:14px' }, el('button', { className: 'link', textContent: 'Watch it again', onclick: () => { runDay(); } }), el('button', { className: 'link', textContent: 'Copy the launch memo', onclick: copyMemo }), el('a', { className: 'link', href: 'notes.html', textContent: 'How it works' })),
    el('div', { className: 'foot' }, next && ok ? el('button', { className: 'go', textContent: next.id === 'rain' ? 'Same plan, now it rains' : 'Same plan, St Patrick’s Day', onclick: () => { S.day++; runDay(); } }) : null, el('button', { className: next && ok ? 'quiet' : 'go', style: next && ok ? 'width:100%;margin-top:8px' : '', textContent: 'Change the plan', onclick: goPlan }), next && !ok ? el('button', { className: 'quiet', style: 'width:100%;margin-top:8px', textContent: 'Try the next day anyway', onclick: () => { S.day++; runDay(); } }) : null));
  requestAnimationFrame(() => bars(chart, CLOSE)); tryFixes(s, D, fixes);
}
async function tryFixes(s0, D, box) {
  const P = S.plan, day = data[D.id], tests = [], add = (name, change) => tests.push({ name, plan: { ...P, ...change } }); const mine = S.res;
  if (P.idle !== 'forecast') add('Make spare cars follow last week', { idle: 'forecast' }); if (P.idle === 'forecast') add('Let spare cars stay put', { idle: 'stay' });
  if (P.cars < 300) add(`Run ${Math.min(300, P.cars + 50)} cars`, { cars: Math.min(300, P.cars + 50) }); if (P.cars > 80) add(`Run ${P.cars - 30} cars`, { cars: P.cars - 30 });
  const safe = a => pieces(P.areas.filter(x => x !== a)) === 1, worst = P.areas.filter(a => s0.area[a].asked > 40 && P.areas.length > 2 && safe(a)).sort((a, b) => s0.area[a].served / s0.area[a].asked - s0.area[b].served / s0.area[b].asked).slice(0, 2); for (const a of worst) add(`Close ${areaName(a)}`, { areas: P.areas.filter(x => x !== a) });
  const base = expect(P), more = [...new Set(P.areas.flatMap(a => [...touch[a]]))].filter(a => !P.areas.includes(a)).map(a => [a, expect({ ...P, areas: [...P.areas, a] }) - base]).sort((a, b) => b[1] - a[1]).slice(0, 2); for (const [a] of more) add(`Open ${areaName(a)}`, { areas: [...P.areas, a] });
  let sx = 0, sy = 0, sw = 0; mine.ids.forEach((q, r) => { const w = mine.by[r] < 0 ? 3 : .2 + mine.wait[r] / 600; sx += world.nx[day.o[q]] * w; sy += world.ny[day.o[q]] * w; sw += w; }); if (sw) { const c = snap({ x: sx / sw, y: sy / sw }); if (Math.hypot(c.x - P.depots[0].x, c.y - P.depots[0].y) > 900) add('Move the depot closer to your riders', { depots: [c, ...P.depots.slice(1)] }); }
  const score = s => (passed(s) ? 1000 + s.served / 100 + s.profit / 5000 : -pain(s) * 10), was = score(s0);
  for (const t of tests) { await new Promise(r => setTimeout(r, 16)); if (S.res !== mine) return; t.s = simulate(world, day, t.plan, { calls: S.calls.map(c => ({ ...c })) }).stats; t.v = score(t.s) - was; }
  const best = tests.filter(t => t.v > .05).sort((a, b) => b.v - a.v).slice(0, 3); if (!best.length) { box.replaceWith(el('p', { textContent: 'No single change beats this plan. It would take two at once.' })); return; }
  const k = keeps(s0), lead = !k.share || !k.p90 ? 'share' : !k.rides ? 'rides' : !k.profit ? 'money' : 'rides';
  box.replaceChildren(...best.map(t => el('button', { onclick: () => { S.plan = JSON.parse(JSON.stringify(t.plan)); goPlan(); } }, el('b', { textContent: t.name }), el('span', { textContent: `${num(t.s.served)} rides, ${near(t.s.share)} picked up, ${usd(t.s.profit)}` }), el('span', { className: 'num' + (passed(t.s) || t.v > 0 ? ' up' : ''), textContent: lead === 'share' ? near(t.s.share) : lead === 'rides' ? num(t.s.served) : usd(t.s.profit) }))));
}
const stars = n => el('span', {}, ...[0, 1, 2, 3].map(i => el('i', { className: 'star' + (i < n ? ' won' : '') })));
function scoreboard() {
  const mine = DAYS.map(d => S.results[d.id]), total = mine.reduce((a, r) => a + (r.pass ? r.served : 0), 0), n = mine.filter(r => r.pass).length, rows = [...(board?.rows || []), { name: 'You', stars: n === 3 ? 4 : n, rides: total, you: true }].sort((a, b) => b.stars - a.stars || b.rides - a.rides);
  return el('div', { className: 'sec' }, el('h3', { className: 'cap', textContent: 'All three days, one plan' }), el('p', { textContent: 'Rides on the days when every promise held.' }), el('table', { className: 'board' }, el('tbody', {}, ...rows.map(r => el('tr', { className: r.you ? 'you' : '' }, el('td', { textContent: r.name }), el('td', {}, stars(r.stars)), el('td', { textContent: num(r.rides) }))))));
}
function memo() {
  const P = S.plan, lines = [`Launch memo: robotaxis in Chicago`, '', `Recommendation: ${allThree() ? 'launch.' : passed(S.res.stats) ? `launch for a day like ${DAYS[S.day].name === 'Thursday' ? 'an ordinary Thursday' : DAYS[S.day].date}.` : 'do not launch yet.'}`, '', `Service area: ${P.areas.length === 77 ? 'the whole city' : areas(P.areas).join(', ')}`, `Fleet: ${P.cars} cars, ${P.depots.length} depot${P.depots.length > 1 ? 's' : ''}`, `Cars with no rider: ${IDLE.find(i => i[0] === P.idle)[1].toLowerCase()}`, ''];
  for (const d of DAYS) { const r = S.results[d.id]; if (r && r.key === planKey(P)) lines.push(`${d.date}: ${num(r.served)} rides, ${near(r.share)} of riders picked up, nine in ten within ${mins(r.p90)} minutes, ${usd(r.profit)}. ${r.pass ? 'All four promises kept.' : 'Promises missed.'}`); }
  lines.push('', `Promises: ${num(PROMISE.rides)} rides, ${pct(PROMISE.share)} picked up, nine in ten within ${PROMISE.p90} minutes, no loss.`, 'Based on City of Chicago ride-hail records, one rider in ten. Costs are assumptions.'); return lines.join('\n');
}
async function copyMemo(e) { const b = e.currentTarget; try { await navigator.clipboard.writeText(memo()); toast('Launch memo copied'); } catch { const t = el('textarea', { value: memo(), readOnly: true, rows: 14, style: 'width:100%;font:15px/1.4 Overpass,sans-serif;padding:10px;border:1px solid var(--line);margin-top:8px' }); b.parentElement.after(t); t.select(); } }

/* ---------------------------------------------------------------- weather */
let drops = null; function weather(w) { S.weather = w; const r = $('#rain'); r.hidden = w !== 'rain' || calm; if (!r.hidden && !drops) { const c = el('canvas'); r.append(c); drops = { c, p: Array.from({ length: 170 }, () => [Math.random(), Math.random(), .5 + Math.random()]) }; } }
function rain(dt) { if (!drops || $('#rain').hidden) return; const c = drops.c, w = c.width = innerWidth, h = c.height = innerHeight, g = c.getContext('2d'); g.strokeStyle = '#ffffff'; g.lineWidth = 1; g.globalAlpha = .55; g.beginPath(); for (const p of drops.p) { p[1] += dt * 1.7 * p[2]; p[0] -= dt * .1; if (p[1] > 1) { p[1] = -.05; p[0] = Math.random() * 1.1; } const x = p[0] * w, y = p[1] * h; g.moveTo(x, y); g.lineTo(x - 2.500, y + 20 * p[2]); } g.stroke(); }

/* ---------------------------------------------------------------- hands on the map */
{
  const c = $('#city'), P = new Map(); let moved = 0, grab = -1, last = null, downAt = 0; const cam = () => city.cam;
  const starAt = (x, y) => { if (S.view !== 'plan') return -1; const s = Math.max(.35, city.cam.dist * city.uni.uPx.value * 15); return S.plan.depots.findIndex(d => { const [a, b] = city.project(d.x, d.y, s * 1.4); const [e, f] = city.project(d.x, d.y); return Math.hypot(a - x, b - y) < 30 || Math.hypot(e - x, f - y) < 24; }); };
  c.addEventListener('contextmenu', e => e.preventDefault());
  c.addEventListener('pointerdown', e => { if (!city || S.view === 'title') return; c.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); if (P.size === 1) { moved = 0; downAt = performance.now(); grab = starAt(e.clientX, e.clientY); last = city.pick(e.clientX, e.clientY); } city.cam.goal = null; });
  c.addEventListener('pointermove', e => {
    if (!city || S.view === 'title') return; const p = P.get(e.pointerId);
    if (!p) { if (S.view === 'plan' && e.pointerType === 'mouse') { const on = starAt(e.clientX, e.clientY) >= 0; c.classList.toggle('aim', on); city.setHover(on ? 0 : city.areaAt(city.pick(e.clientX, e.clientY))); } return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy);
    if (P.size === 2) { const o = [...P.entries()].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(p.x - o.x, p.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y), a0 = Math.atan2(p.y - o.y, p.x - o.x), a1 = Math.atan2(e.clientY - o.y, e.clientX - o.x); zoom(d0 / Math.max(20, d1), (e.clientX + o.x) / 2, (e.clientY + o.y) / 2); let da = a1 - a0; da = Math.atan2(Math.sin(da), Math.cos(da)); cam().az += da; if (Math.abs(dy) > Math.abs(dx) * 1.5) cam().tilt -= dy * .002; }
    else if (grab >= 0) { const q = city.pick(e.clientX, e.clientY); if (q) { S.plan.depots[grab] = q; traffic.setDepots(S.plan.depots); } }
    else if (p.b === 2 || e.shiftKey || e.ctrlKey) { cam().az -= dx * .005; cam().tilt -= dy * .005; }
    else if (moved > 6 && S.ride < 0) { const q = city.pick(e.clientX, e.clientY); if (q && last && Math.hypot(q.x - last.x, q.y - last.y) < city.cam.dist * 400) { cam().x -= (q.x - last.x) / 100; cam().z += (q.y - last.y) / 100; city.place(); last = city.pick(e.clientX, e.clientY); } c.classList.add('drag'); }
    p.x = e.clientX; p.y = e.clientY; city.place(); city.touch();
  });
  const up = e => { if (!P.delete(e.pointerId) || !city) return; c.classList.remove('drag'); if (P.size) { last = null; moved = 99; return; }
    if (grab >= 0) { S.plan.depots[grab] = snap(S.plan.depots[grab]); traffic.setDepots(S.plan.depots); updatePlan(); grab = -1; return; } if (moved > 8 || e.type === 'pointercancel' || e.button === 2 || performance.now() - downAt > 900) return; const p = city.pick(e.clientX, e.clientY);
    if (S.view === 'plan') { const a = city.areaAt(p); if (!a) return; const i = S.plan.areas.indexOf(a); i < 0 ? S.plan.areas.push(a) : S.plan.areas.splice(i, 1); city.setZone(S.plan.areas); updatePlan(); toast(`${areaName(a)} ${i < 0 ? 'open' : 'closed'}`); } else if (S.view === 'day' && p && S.ride < 0) sendCars(p, e.clientX, e.clientY); };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', () => city?.setHover(0));
  function zoom(k, x, y) { const a = city.pick(x, y); cam().dist *= k; city.place(); const b = city.pick(x, y); if (a && b && S.ride < 0) { const lim = city.cam.dist; cam().x += Math.max(-lim, Math.min(lim, (a.x - b.x) / 100)); cam().z -= Math.max(-lim, Math.min(lim, (a.y - b.y) / 100)); } city.place(); city.touch(); }
  c.addEventListener('wheel', e => { if (!city || S.view === 'title') return; e.preventDefault(); city.cam.goal = null; zoom(Math.exp(Math.max(-90, Math.min(90, e.deltaY)) * .0032), e.clientX, e.clientY); }, { passive: false });
  addEventListener('keydown', e => { if (!city || S.view === 'title' || /INPUT|TEXTAREA|BUTTON/.test(e.target.tagName)) return; const m = cam().dist * .06, k = { ArrowLeft: () => { cam().x -= m; }, ArrowRight: () => { cam().x += m; }, ArrowUp: () => { cam().z -= m; }, ArrowDown: () => { cam().z += m; }, '+': () => { cam().dist *= .88; }, '=': () => { cam().dist *= .88; }, '-': () => { cam().dist *= 1.14; }, q: () => { cam().az += .1; }, e: () => { cam().az -= .1; }, ' ': () => S.view === 'day' && $('#play').click() }[e.key]; if (k) { k(); city.cam.goal = null; city.place(); city.touch(); e.preventDefault(); } });
}

/* ---------------------------------------------------------------- the loop */
let then = 0, slow = 0, dpr = Math.min(devicePixelRatio || 1, low ? 1.75 : 2), frames = 0; addEventListener('resize', () => { if (!city) return; city.resize(); setTimeout(() => { if (S.view !== 'title') { const wide = !small(); city.inset(0, 0, wide && S.view !== 'day' ? 412 : 0, !wide && S.view !== 'day' ? innerHeight * .5 : 0); } }, 50); });
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - then) / 1000, dt = Math.min(.1, raw || .016); then = now; if (document.hidden) return;
  if (raw < .4) { slow = slow * .95 + raw * .05; if (++frames > 90 && slow > .034 && dpr > 1) { dpr = Math.max(1, dpr - .35); city.quality(dpr); frames = 0; } }
  if (S.view === 'title') { if (!calm) { city.cam.az = (small() ? 1.35 : 1.3) + Math.sin(now / 26000) * .3; city.place(); S.T += dt * 45; if (S.T > 18 * 3600) S.T = 7.4 * 3600; } city.look(S.T / 3600, 'clear', ...DAYS[0].sun); traffic.draw(S.T, now); }
  else if (S.view === 'day') {
    traffic.follow(S.ride);
    if (S.playing) { S.T += dt * S.rate; if (S.T >= CLOSE - 1) { finish(); return; } } if (S.ride >= 0) followRide(dt); const D = DAYS[S.day]; city.look(S.T / 3600, D.sky, ...D.sun); document.body.classList.toggle('night', city.glow > .5); traffic.draw(S.T, now); hud(now); rain(dt);
  } else if (S.view === 'verdict') traffic.draw(CLOSE - 1, now, true); else traffic.draw(0, now);
  city.frame(now, dt, S.view === 'title' || S.view === 'day'); placeLabels();
}
Object.assign(window, { LD: { S, get city() { return city; }, get traffic() { return traffic; }, goPlan, runDay, finish, rideAlong, updatePlan, DAYS } });
start();
