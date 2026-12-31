/* The page: choose a stop, run it week by week, watch the season back, read the result.
 * The crew at the other stops follow rules fitted to 1989 students. The Claudes you race are recordings. */
import { newGame, openWeek, closeWeek, rule, play, onOrder, SHORT, HOLD } from './engine.js';
import { TEAMS } from './teams.js';
import { SCENARIOS } from './scenarios.js';
import { fit } from './fit.js';
import { usd, INK, NAME, costChart, countChart, fieldChart, lineChart } from './charts.js';

const $ = id => document.getElementById(id), WEEKS = 24;
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, slim = () => innerWidth <= 820;
const SEASONS = { classic: 'The original', heatwave: 'Heatwave', ordinary: 'Quiet spring' };
const STOPS = ['Shop', 'Wholesaler', 'Distributor', 'Brewery'], MODELS = ['haiku', 'sonnet', 'opus'];
const BUYER = ['customers', 'the shop', 'the wholesaler', 'the distributor'], SELLER = ['the wholesaler', 'the distributor', 'the brewery', 'your own tanks'];
const crates = n => `${n} crate${n === 1 ? '' : 's'}`;
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);

const query = new URLSearchParams(location.search);
const pick = { season: SCENARIOS[query.get('season')] ? query.get('season') : 'classic', seat: '0123'.includes(query.get('stop') || '-') ? +query.get('stop') : 0, line: query.get('line') === '1' };
let scene = null, mode = 'intro', G = null, data = null, sum = null, tape = null, busy = false;

const load = f => fetch(new URL(`./data/${f}`, import.meta.url)).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
const dataReady = Promise.all([load('solo.json').then(d => { data = d; }), load('summary.json').then(d => { sum = d; })]);

/* ================= choosing ================= */
function radios(box, name, items, chosen, on) {
  items.forEach(([v, t]) => { const l = make('label', '', t), i = make('input'); i.type = 'radio'; i.name = name; i.value = v; i.checked = String(v) === String(chosen); i.addEventListener('change', () => on(i.value)); l.append(i); box.append(l); });
}
radios($('seasons'), 'season', Object.entries(SEASONS), pick.season, v => { pick.season = v; scene?.setSeason(v); });
radios($('seats'), 'seat', STOPS.map((t, i) => [i, t]), pick.seat, v => { pick.seat = +v; });
$('setup').addEventListener('submit', e => { e.preventDefault(); pick.line = false; start(); });

function setMode(m) {
  mode = m; document.body.dataset.mode = m;
  $('intro').hidden = m !== 'intro'; $('desk').hidden = m !== 'play'; $('race').hidden = m !== 'play'; $('tape').hidden = m !== 'end' && m !== 'watch'; $('log').hidden = true; $('logButton').setAttribute('aria-expanded', 'false');
  $('tapeNotes').hidden = m !== 'watch'; layout();
}
/** Tell the camera which part of the window is free. */
function layout() {
  if (!scene) return;
  const s = $('play').getBoundingClientRect(), h = id => $(id).hidden ? null : $(id).getBoundingClientRect(), narrow = slim();
  const low = h('desk') || h('tape'), intro = h('intro'), race = h('race'); let safe = { l: 16, r: 16, t: 84, b: 24 };
  if (low) safe.b = s.bottom - low.top + (narrow ? 14 : 24);
  if (race) { if (narrow) safe.t = race.bottom - s.top + 26; else { safe.r = s.right - race.left + 10; safe.t = 96; } }
  if (mode === 'end' || mode === 'watch') safe.t = narrow ? 100 : 124;
  if (intro) safe = narrow ? { ...safe, t: 62, b: s.bottom - intro.top + 6 } : { l: intro.right - s.left + 10, r: 16, t: 90, b: 60 };
  scene.setSafe(safe);
}

/* ================= a season ================= */
const snap = g => ({ near: [...g.near], far: [...g.far], inv: [...g.inv], back: [...g.back], got: [...g.got], seen: [...g.seen], sent: [...g.sent] });
const crew = s => TEAMS.find(t => t.name === SCENARIOS[s].crew).players;

/** Play a recorded solo run again to get its cost and desk for every week. */
function rerun(rec, season, seat) {
  const g = newGame(SCENARIOS[season].demand), bots = crew(season).map(rule);
  for (let w = 0; w < rec.orders.length; w++) { openWeek(g); closeWeek(g, bots.map((f, i) => i === seat ? rec.orders[w] : f(g, i))); }
  return g.log.map(l => l.cost[seat]);
}

async function start() {
  try { await dataReady; } catch { $('say').textContent = 'The recordings did not load. Check the connection and try again.'; $('say').classList.remove('sr'); return; }
  stopTape();
  const { season, seat, line } = pick, g = newGame(SCENARIOS[season].demand);
  G = { season, seat, line, g, bots: crew(season).map(rule), snaps: [], rows: [], ghosts: data[season][seat].map(r => ({ ...r, path: rerun(r, season, seat) })) };
  G.rivals = MODELS.map(m => G.ghosts.find(r => r.model === m && r.run === 1));
  openWeek(g); G.snaps.push(snap(g)); busy = false;
  $('result').hidden = true; setMode('play'); $('play').scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
  if (scene) { scene.setDusk(false); scene.setSeason(season); scene.setField(null, 0); scene.setEyes(seat, false); scene.setView('seat', seat); scene.show(G.snaps[0]); }
  $('orderLabel').textContent = seat === 3 ? 'Brew this many crates' : `Order from ${SELLER[seat]}`; $('send').textContent = seat === 3 ? 'Start brewing' : 'Send order'; $('order').value = 4;
  desk(); race(); if (!matchMedia('(pointer: coarse)').matches) $('order').focus({ preventScroll: true }); // on a phone this would open the keyboard
}

function desk() {
  const { g, seat, line } = G, n = g.week;
  $('week').textContent = `Week ${n}`; $('asked').textContent = g.seen[seat]; $('askedBy').textContent = seat ? `ordered by ${BUYER[seat]}` : 'wanted by customers';
  const facts = [['In stock', g.inv[seat]], ['Owed', g.back[seat], g.back[seat] ? 'is-owed' : ''], ['Next week', g.near[seat]], ['In 2 weeks', g.far[seat]]];
  if (line) facts.push(['All on order', onOrder(g, seat), 'is-line']);
  $('facts').replaceChildren(...facts.map(([t, v, c]) => { const d = make('div', c || ''); d.append(make('dt', '', t), make('dd', '', v)); return d; }));
  $('rule').textContent = n === 1 ? `${seat === 3 ? 'What you brew takes three weeks.' : 'An order takes four weeks to arrive, longer if they run short.'} The season ends without warning.` : `Each week: $${HOLD.toFixed(2)} a crate in stock, $${SHORT.toFixed(2)} a crate owed.`;
  $('logButton').hidden = n === 1; log(); tags();
  $('say').textContent = `Week ${n}. ${crates(g.seen[seat])} ${seat ? 'ordered by ' + BUYER[seat] : 'wanted'}. In stock ${g.inv[seat]}, owed ${g.back[seat]}. Arriving next week ${g.near[seat]}, in two weeks ${g.far[seat]}. Cost so far ${usd(g.cost[seat])}.`;
}

function table(head, rows) { const t = make('table'), h = make('tr'), b = make('tbody'), th = make('thead'); head.forEach(x => h.append(make('th', '', x))); th.append(h); rows.forEach(r => { const tr = make('tr'); r.forEach(x => tr.append(make('td', '', x))); b.append(tr); }); t.append(th, b); return t; }
function log() { const s = G.seat; $('log').replaceChildren(table(['Week', 'Asked', 'Arrived', 'Stock', 'Owed', 'You'], G.g.log.slice(-8).reverse().map(l => [l.week, l.seen[s], l.got[s], l.inv[s], l.back[s], l.orders[s]]))); }
$('logButton').addEventListener('click', () => { const on = $('log').hidden; $('log').hidden = !on; $('logButton').setAttribute('aria-expanded', on); });

let teller = 0;
function race() {
  const { g, seat, rivals } = G, w = g.log.length, ul = make('ul'); // weeks finished
  const cell = (c, n, v, q) => { const li = make('li'), i = make('i'); i.style.setProperty('--c', c); li.append(i, make('b', '', n), make('span', '', v)); if (q) li.append(q); ul.append(li); };
  cell(INK.you, 'You', usd(g.cost[seat]));
  rivals.forEach(r => { let q = null; if (w) { q = make('q'); q.append(make('em', '', `${r.orders[w - 1]}: `), document.createTextNode(r.notes[w - 1])); } cell(INK[r.model], NAME[r.model], usd(w < r.path.length ? costNow(r, w) : r.path.at(-1)), q); });
  const box = $('race'); box.replaceChildren(make('h2', '', w ? 'Same season, their last order' : 'Same season, recorded'), ul);
  if (slim()) { const r = rivals[teller++ % 3]; box.append(make('p', 'race__say', w ? `${NAME[r.model]} ordered ${r.orders[w - 1]}: ${r.notes[w - 1]}` : 'Three recorded players, the same season as you.')); }
}
/* the desk already counts this week's stock and debts, so the rivals' cost includes the open week too */
const costNow = (r, w) => r.path[w];

$('desk').addEventListener('submit', async e => {
  e.preventDefault(); if (busy || !G || mode !== 'play') return;
  const { g, seat } = G, n = Math.round(+$('order').value); if (!$('order').checkValidity() || !(n >= 0)) return $('order').reportValidity();
  busy = true; $('desk').classList.add('is-busy');
  G.rows.push({ seen: g.seen[seat], stock: g.inv[seat] - g.back[seat], line: onOrder(g, seat), order: n });
  closeWeek(g, G.bots.map((f, i) => i === seat ? n : f(g, i)));
  if (g.log.length >= WEEKS) { $('desk').classList.remove('is-busy'); busy = false; return finish(); }
  openWeek(g); const s = snap(g), run = G; G.snaps.push(s);
  if (scene) { $('tags').replaceChildren(); await scene.show(s, 1350); }
  if (run !== G || mode !== 'play') return;
  busy = false; $('desk').classList.remove('is-busy'); desk(); race(); layout();
});
document.querySelectorAll('[data-step]').forEach(b => { // a tap is one crate, holding runs on
  const go = () => { const o = $('order'); o.value = Math.max(0, Math.min(999, (Math.round(+o.value) || 0) + +b.dataset.step)); }; let t = 0;
  b.addEventListener('click', e => { if (!e.detail) go(); });
  b.addEventListener('pointerdown', e => { if (e.button) return; go(); clearTimeout(t); const run = () => { go(); t = setTimeout(run, 70); }; t = setTimeout(run, 420); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => b.addEventListener(k, () => clearTimeout(t)));
});
$('order').addEventListener('focus', () => $('order').select());

/* ================= labels in the scene ================= */
let pins = [];
function tag(text, num, cls, at) { const e = make('div', 'tag ' + (cls || '')); if (num != null) e.append(make('b', '', num)); e.append(document.createTextNode(text)); pins.push({ e, at }); return e; }
function tags() {
  pins = []; if (!scene) return;
  if (mode === 'play') { const { g, seat } = G; tag('in stock', g.inv[seat], '', ['stock', seat]); if (g.back[seat]) tag('owed', g.back[seat], 'tag--owed', ['owed', seat]); tag(slim() ? '1 wk' : 'next week', g.near[seat], 'tag--road', ['near', seat, g.near[seat]]); tag(slim() ? '2 wks' : 'in two weeks', g.far[seat], 'tag--road', ['far', seat, g.far[seat]]); }
  if (tape) { const w = tape.week; tape.rows.forEach((r, k) => { const p = r.slice(0, w), top = Math.max(...p), i = p.indexOf(top); tag(k ? 'peak order' : 'most customers wanted', top, k ? k - 1 === tape.mine ? 'tag--mine' : 'tag--peak' : '', ['column', k, i]); if (slim() || innerWidth < 1100) pins.at(-1).e.lastChild.remove(); }); }
  $('tags').replaceChildren(...pins.map(p => p.e)); pin();
}
function pin() {
  for (const p of pins) { const a = scene.place(...p.at); p.w ??= p.e.offsetWidth; p.x = Math.max(p.w / 2 + 6, Math.min(innerWidth - p.w / 2 - 6, a.x)); p.y = a.y; p.on = a.on; }
  if (pins.length > 1) { const s = [...pins].sort((a, b) => a.y - b.y); for (let i = s.length - 2; i >= 0; i--) for (let j = i + 1; j < s.length; j++) if (Math.abs(s[i].x - s[j].x) < (s[i].w + s[j].w) / 2 + 4 && s[j].y - s[i].y < 34) s[i].y = s[j].y - 34; }
  for (const p of pins) { p.e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`; p.e.style.visibility = p.on ? '' : 'hidden'; }
}

/* ================= watching a season back ================= */
function stopTape() { if (tape) clearTimeout(tape.timer); tape = null; pins = []; $('tags').replaceChildren(); }
function openTape(o) {
  stopTape(); tape = { week: 1, on: false, ...o }; const r = $('tapeWeek'); r.max = tape.snaps.length; r.value = 1;
  if (scene) { scene.setDusk(true); scene.setEyes(tape.mine, true); scene.setView('field'); scene.setField(tape.rows, 0); }
  seek(1); setTimeout(() => tape === null || roll(true), reduced ? 0 : 900);
}
function seek(w, ms = 0) {
  tape.week = w; $('tapeWeek').value = w; $('tapeOut').textContent = `Week ${w}`; $('tapeWeek').setAttribute('aria-valuetext', `Week ${w}`);
  if (scene) { scene.show(tape.snaps[w - 1], ms); scene.setField(tape.rows, w); }
  if (tape.notes) $('tapeNotes').replaceChildren(...[0, 1, 2, 3].map(i => { const li = make('li'); li.append(make('b', '', `${STOPS[i]} ${i === 3 ? 'brews' : 'orders'} ${tape.rows[i + 1][w - 1]}`), make('span', '', tape.notes[i][w - 1])); return li; }));
  tags();
}
function roll(on) {
  if (!tape) return; clearTimeout(tape.timer); tape.on = on; $('tapePlay').classList.toggle('is-paused', !on); $('tapePlay').setAttribute('aria-label', on ? 'Pause' : 'Play');
  if (!on) return; if (tape.week >= tape.snaps.length) seek(1);
  if (reduced && !tape.byHand) { seek(tape.snaps.length); return roll(false); }
  const next = () => { if (!tape || !tape.on) return; if (tape.week >= tape.snaps.length) return roll(false); seek(tape.week + 1, tape.speed * .92); tape.timer = setTimeout(next, tape.speed); }; tape.timer = setTimeout(next, tape.speed);
}
$('tapePlay').addEventListener('click', () => { if (!tape) return; tape.byHand = true; roll(!tape.on); });
$('tapeWeek').addEventListener('input', e => { if (!tape) return; roll(false); seek(+e.target.value); });
$('tapeAgain').addEventListener('click', () => intro());
$('tapeNext').addEventListener('click', e => { if (mode === 'end') { e.preventDefault(); $('result').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); $('result').focus({ preventScroll: true }); } });
function intro() { stopTape(); G = null; $('result').hidden = true; setMode('intro'); if (scene) { scene.setDusk(false); scene.setField(null, 0); scene.setEyes(-1, true); scene.setView('intro'); scene.show(opening()); } $('play').scrollIntoView({ block: 'start' }); }

let watching = 0;
async function watch(id) {
  const n = ++watching; let t; try { t = await load(`teams/${id}.json`); } catch { return; } if (n !== watching) return;
  const g = newGame(SCENARIOS.classic.demand), snaps = [];
  for (let w = 0; w < t.orders[0].length; w++) { openWeek(g); snaps.push(snap(g)); closeWeek(g, t.orders.map(o => o[w])); }
  G = null; $('result').hidden = true; setMode('watch'); scene?.setSeason('classic');
  $('tapeTitle').textContent = `${NAME[t.model]}, team ${id.at(-1)}: ${usd(t.cost)}`; $('tapeText').textContent = t.tally ? 'Four agents, 36 weeks, with the line' : 'Four agents, 36 weeks';
  $('tapeNext').textContent = 'Back to the chart'; $('tapeNext').href = '#costChart'; $('tapeAgain').textContent = 'Play it yourself';
  openTape({ snaps, rows: [g.log.map(l => l.seen[0]), ...t.orders], mine: -1, notes: t.notes, speed: 620 }); layout();
  $('play').scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' }); $('tapePlay').focus({ preventScroll: true });
}

/* ================= the result ================= */
function finish() {
  const { g, seat, season } = G, cost = g.cost[seat], P = crew(season), demand = SCENARIOS[season].demand;
  const crowd = TEAMS.flatMap(t => t.players).map(p => { const pl = P.map(rule); pl[seat] = rule(p); return play(demand, pl, WEEKS).cost[seat]; });
  const f = fit(G.rows), sure = f.alpha >= .05 && f.r2 != null && f.r2 >= .25;
  setMode('end'); $('tapeTitle').textContent = `The season is over. You spent ${usd(cost)}.`; $('tapeText').textContent = 'The covers are off: every order on the road, week by week.';
  $('tapeNext').textContent = 'See your result'; $('tapeNext').href = '#result'; $('tapeAgain').textContent = 'New season';
  openTape({ snaps: G.snaps, rows: [g.log.map(l => l.seen[0]), ...[0, 1, 2, 3].map(i => g.log.map(l => l.orders[i]))], mine: seat, speed: 300 });
  result({ cost, crowd, share: sure ? f.beta : null, best: sum.best[season][seat].cost }); layout(); $('tapeNext').focus({ preventScroll: true });
  $('say').textContent = `The season is over. You spent ${usd(cost)}.`;
}

function result(r) {
  const { seat, season, line, g, rivals, ghosts } = G, box = $('result'), wrap = make('div', 'wrap'); box.hidden = false;
  const beat = rivals.filter(a => a.cost > r.cost), lost = rivals.filter(a => a.cost < r.cost), worse = r.crowd.filter(c => c > r.cost).length;
  const h = make('h2', '', beat.length === 3 ? `You beat all three with ${usd(r.cost)}` : beat.length ? `You beat ${list(beat.map(a => NAME[a.model]))} with ${usd(r.cost)}` : `${usd(r.cost)}. The Claudes did better.`); h.id = 'resultTitle';
  const lead = make('p', 'lead', `${lost.length ? `${list(lost.map(a => `${NAME[a.model]} spent ${usd(a.cost)}`))}. ` : ''}Of the 44 students’ rules from 1989, ${worse} would have cost more than you at this stop.${line ? ' You had the extra line. The recordings did not.' : ''}`);
  const fig = (title, note, cls = '') => { const f = make('figure', 'chart ' + cls), c = make('figcaption'), p = make('div', 'chart__plot'); c.append(make('strong', '', title)); if (note) c.append(make('span', '', note)); f.append(c, p); return [f, p]; };
  const key = items => { const u = make('ul', 'key'); items.forEach(([n, c, dot]) => { const li = make('li'), i = make('i', dot ? 'dot' : ''); i.style.setProperty('--c', c); li.append(i, document.createTextNode(n)); u.append(li); }); return u; };
  const [f1, p1] = fig(`The ${STOPS[seat].toLowerCase()} this season`, 'Cheaper is further left. The dashed line is the best fixed rule, found with hindsight.'); f1.insertBefore(key([...MODELS.map(m => [`${NAME[m]}, two runs`, INK[m], 1]), ['44 students’ rules', INK.crowd, 1]]), p1);
  wrap.append(h, lead, f1);
  const f2 = make('figure', 'chart'), c2 = make('figcaption'); f2.append(c2);
  if (r.share == null) c2.append(make('strong', '', 'What you counted'), make('span', '', 'Your orders didn’t follow your stock closely enough to say how much of the pipeline you counted.'));
  else {
    const pc = Math.round(r.share * 100), marks = [[sum.paper.beta, '1989 students'], [sum.groups.find(q => q.model === 'opus' && !q.tally).beta, 'Opus teams']];
    c2.append(make('strong', '', `You counted about ${pc}% of the crates already coming`), make('span', '', pc < 50 ? 'What you leave out of the sum, you order twice. The stop above you sees a boom that isn’t there.' : pc < 85 ? 'More than most students did. The rest is where the extra orders come from.' : 'Nearly all of it. That is what keeps the whip still.'));
    const ga = make('div', 'gauge'), i = make('i'); i.style.width = pc + '%'; const you = make('span', '', `You ${pc}%`); you.style.left = Math.max(5, Math.min(94, pc)) + '%'; ga.append(i, you); marks.forEach(([v, t]) => { const m = make('span', v > .7 ? 'below far' : 'below', `${t} ${Math.round(v * 100)}%`); m.style.left = v * 100 + '%'; ga.append(m); }); f2.append(ga);
  }
  wrap.append(f2);
  const opus = rivals[2], mineOrders = g.log.map(l => l.orders[seat]), asked = g.log.map(l => l.seen[seat]);
  const [f3, p3] = fig('What you were asked for, and what you ordered', ''); f3.insertBefore(key([['You ordered', INK.you], ['Opus ordered', INK.opus], [seat ? `${BUYER[seat][0].toUpperCase() + BUYER[seat].slice(1)} asked you for` : 'Customers wanted', 'var(--crowd)']]), p3); wrap.append(f3);
  const d = make('details', 'notes'); d.style.marginTop = '20px'; d.append(make('summary', '', 'Week by week')); const sc = make('div'); sc.style.overflowX = 'auto'; sc.append(table(['Week', 'Asked', 'Arrived', 'Stock', 'Owed', 'You', ...MODELS.map(m => NAME[m])], g.log.map((l, w) => [l.week, l.seen[seat], l.got[seat], l.inv[seat], l.back[seat], l.orders[seat], ...rivals.map(a => a.orders[w])]))); d.append(sc); wrap.append(d);
  const act = make('div', 'sheet__actions'), b = (t, fn, red) => { const x = make('button', 'btn' + (red ? ' btn--red' : ''), t); x.type = 'button'; x.addEventListener('click', () => fn(x)); act.append(x); };
  b(line ? 'Same season again' : 'Again, with one extra line on the desk', () => { pick.line = true; start(); }, true);
  if (line) b('Without the line', () => { pick.line = false; start(); });
  b('Another stop or season', intro);
  b('Copy your result', async x => { const url = `https://dosbenq.github.io/bullwhip/?season=${season}&stop=${seat}`; try { await navigator.clipboard.writeText(`I ran the ${STOPS[seat].toLowerCase()} for ${usd(r.cost)}. ${rivals.map(a => `${NAME[a.model]}: ${usd(a.cost)}`).join(', ')}. ${url}`); x.textContent = 'Copied'; } catch { x.textContent = 'Copying is blocked here'; } });
  wrap.append(act); box.replaceChildren(wrap);
  box.redraw = () => { p1.innerHTML = fieldChart(p1.clientWidth, { crowd: r.crowd, ai: ghosts, you: r.cost, best: r.best }); p3.innerHTML = lineChart(p3.clientWidth, [{ name: 'Asked for', color: 'var(--crowd)', data: asked, wide: 3 }, { name: 'Opus', color: INK.opus, data: opus.orders }, { name: 'You', color: INK.you, data: mineOrders, wide: 3 }], WEEKS); };
  box.redraw();
}

/* ================= the experiment ================= */
function lab() {
  if (!sum) return; const plot = id => $(id).querySelector('.chart__plot'), a = plot('costChart'), b = plot('countChart');
  a.innerHTML = costChart(a.clientWidth, sum); b.innerHTML = countChart(b.clientWidth, sum);
  const h = sum.groups.filter(g => g.model === 'haiku'); $('cutFrom').textContent = usd(Math.round(h[0].mean)); $('cutTo').textContent = usd(Math.round(h[1].mean));
  $('leftOut').textContent = `${sum.groups.reduce((n, g) => n + g.seats - g.fitted, 0)} of ${sum.groups.reduce((n, g) => n + g.seats, 0)}`;
}
const near = e => { const t = e.target.closest?.('[data-team]'); if (t) return t; const row = e.target.closest?.('[data-row]'); if (!row) return null; const g = sum.groups[+row.dataset.row], all = g.games.map(o => $('costChart').querySelector(`[data-team="${o.id}"]`)); const d = el => { const r = el.getBoundingClientRect(); return Math.hypot(r.x + r.width / 2 - e.clientX, r.y + r.height / 2 - e.clientY); }; const best = all.reduce((p, q) => d(q) < d(p) ? q : p); return d(best) < 40 ? best : null; };
$('costChart').addEventListener('click', e => { const t = near(e); if (t) watch(t.dataset.team); });
$('costChart').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.team) { e.preventDefault(); watch(e.target.dataset.team); } });
$('tryLine').addEventListener('click', () => { pick.line = true; start(); });

/* tooltips for every chart mark */
const tip = $('tip'), hideTip = () => { tip.hidden = true; };
const showTip = el => { const r = el.getBoundingClientRect(); tip.textContent = el.dataset.tip; tip.hidden = false; const w = tip.offsetWidth / 2 + 8; tip.style.left = Math.max(w, Math.min(document.documentElement.clientWidth - w, r.x + r.width / 2)) + 'px'; tip.style.top = r.y + scrollY + 'px'; };
document.addEventListener('pointermove', e => { const t = e.target.closest?.('[data-tip]') || (e.target.closest?.('[data-row]') && near(e)); if (t) showTip(t); else hideTip(); });
document.addEventListener('focusin', e => { if (e.target.dataset?.tip) showTip(e.target); else hideTip(); });

/* ================= the road ================= */
/** The road as the visitor finds it: a few weeks into a season, trucks rolling. */
const opening = () => { const g = newGame(SCENARIOS.classic.demand), b = crew('classic').map(rule); for (let w = 0; w < 7; w++) { openWeek(g); closeWeek(g, b.map((f, i) => f(g, i))); } openWeek(g); return snap(g); };
function size() { const s = $('play'); scene?.resize(s.clientWidth, s.clientHeight, Math.min(devicePixelRatio || 1, 2)); layout(); lab(); if (!$('result').hidden) $('result').redraw?.(); if (tape || mode === 'play') tags(); }
let wide = 0, high = 0;
addEventListener('resize', () => { if (innerWidth === wide && Math.abs(innerHeight - high) < 90 && slim()) return; wide = innerWidth; high = innerHeight; size(); });

(async () => {
  dataReady.then(lab).catch(() => {});
  await Promise.race([document.fonts.load('800 40px Overpass'), new Promise(r => setTimeout(r, 2500))]);
  try {
    const { createScene } = await import('./scene.js'); scene = createScene($('scene'), { reduced }); scene.setSeason(pick.season); scene.onframe = () => { if (pins.length) pin(); };
    size(); scene.setView('intro'); scene.show(opening()); scene.draw(); $('scene').classList.add('is-on');
    new IntersectionObserver(([e]) => scene.run(e.isIntersecting && !document.hidden)).observe($('play'));
    document.addEventListener('visibilitychange', () => { const r = $('play').getBoundingClientRect(); scene.run(!document.hidden && r.bottom > 0); });
    let x0 = null, s0 = 0; const c = $('scene'); // drag sideways to look around
    c.addEventListener('pointerdown', e => { x0 = e.clientX; s0 = scene.swing; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { if (x0 != null) scene.setSwing(s0 - (e.clientX - x0) / innerWidth * 1.6); }); ['pointerup', 'pointercancel'].forEach(k => c.addEventListener(k, () => { x0 = null; }));
    if (mode === 'intro') { let n = 0; const g = newGame(SCENARIOS.classic.demand), b = crew('classic').map(rule); const roll = async () => { if (mode === 'intro' && !reduced && !document.hidden) { if (g.log.length < 30) { if (!n++) for (let w = 0; w < 7; w++) { openWeek(g); closeWeek(g, b.map((f, i) => f(g, i))); } openWeek(g); const s = snap(g); closeWeek(g, b.map((f, i) => f(g, i))); if (mode === 'intro') await scene.show(s, 2200); } } setTimeout(roll, 1400); }; setTimeout(roll, 1500); }
  } catch (err) { console.warn('The 3D road is off:', err.message); scene = null; document.body.classList.add('no-road'); size(); }
})();
window.bullwhip = { get mode() { return mode; }, get scene() { return scene; }, get game() { return G; }, get tape() { return tape; } };
