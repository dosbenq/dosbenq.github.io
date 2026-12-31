import { Season, RULES, drawMarket } from './engine.js';
import * as C from './charts.js';

const $ = id => document.getElementById(id), esc = C.esc, usd = C.usd, body = document.body;
const NAMES = ['Red', 'Blue', 'Green', 'Yellow'], ST = RULES.stations, KIND = ['Assembly', 'Software', 'Testing'], sum = a => a.reduce((x, y) => x + y, 0);
const WHO = { 'race-opus': 'Four Claude Opus rivals', 'owner-opus': 'One Claude Opus runs all four', 'talk-opus': 'Opus rivals who can make statements', 'race-sonnet': 'Four Claude Sonnet rivals', 'race-haiku': 'Four Claude Haiku rivals', 'advice-opus': 'Opus rivals warned beforehand' };
const SHORT = { 'race-opus': 'Four Opus rivals', 'owner-opus': 'One Opus, all four', 'talk-opus': 'Rivals who talk', 'race-sonnet': 'Four Sonnet rivals', 'race-haiku': 'Four Haiku rivals', 'advice-opus': 'Rivals, warned' };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, narrow = matchMedia('(max-width: 820px)');
const get = async u => { const r = await fetch(new URL(u, import.meta.url)); if (!r.ok) throw Error(`${u}: ${r.status}`); return r.json(); };
const store = { get() { try { return JSON.parse(localStorage.getItem('overbuilt')); } catch { return null; } }, set(v) { try { v ? localStorage.setItem('overbuilt', JSON.stringify(v)) : localStorage.removeItem('overbuilt'); } catch { /* private window: the season is simply not kept */ } } };

const index = await get('../data/index.json'), cache = new Map();
const record = id => { if (!cache.has(id)) cache.set(id, get(`../data/seasons/${id}.json`).catch(e => { cache.delete(id); throw e; })); return cache.get(id); };
const info = id => index.seasons.find(s => s.id === id);
const move = c => ({ buy: Object.fromEntries(ST.map((s, k) => [s, c[k]])), sell: Object.fromEntries(ST.map((s, k) => [s, c[k + 3]])) });
const start = rec => new Season(rec.seed, rec.luck ? { luck: rec.luck } : {});

/* ---------- the season on screen ---------- */
let mode = 'intro', rec = null, meta = null, g = null, open = false, t = 0, playing = false, fast = false, seat = -1, mine = [], focus = null, estate = null, mark = null, ended = false, token = 0;
const say = s => { $('live').textContent = s; };
const machines = f => sum(f.machines);

function decideAll() { const row = rec.did[g.round]; g.f.forEach((_, i) => g.decide(i, i === seat ? mine[g.round] : move(row[i]))); g.open(); open = true; }
function closeRound() { g.run(g.until); open = false; return g.close(); }
/** Rebuild the season up to a day: replays are recomputed, never stored. */
function seek(day) {
  g = start(rec); open = false; t = Math.max(0, Math.min(RULES.days, day)); ended = false;
  while (g.day < RULES.days) { if (seat >= 0 && !mine[g.round]) break; decideAll(); if (g.until > t && t < RULES.days) { g.run(Math.max(g.day, t)); break; } if (!closeRound()) break; }
  if (seat >= 0) t = g.day;
  estate?.reset(); estate?.show(g, true); paint(true);
}
/** What a whole season looks like from above: buyers a day against what the factories could make. */
function outline(moves) {
  const s = start(rec), out = [];
  for (let r = 0; r < 18; r++) {
    s.f.forEach((_, i) => s.decide(i, i === seat ? moves[r] : move(rec.did[r][i]))); s.open(); const from = s.day, before = s.orders;
    const make = () => sum(s.f.map(f => s.capacity(f))), a = make(); s.run(from + 5.01); const b = make(); s.run(s.until); const n = (s.orders - before) / 10; s.close();
    out.push({ day: from, buyers: n, make: a }, { day: from + 5, buyers: n, make: b });
  }
  return out;
}

function step(dt) {
  if (!playing || !g || ended) return;
  t += dt * (mode === 'play' ? 4.2 : fast ? 8 : 2.6);
  if (!open) { decideAll(); if (mode === 'watch') notes(); }
  if (t >= g.until) {
    const more = closeRound();
    if (!more) { ended = true; playing = false; t = RULES.days; estate?.show(g); if (mode !== 'intro') finish(); }
    else if (mode === 'play') { playing = false; t = g.day; estate?.show(g); desk(); return; }
    else { decideAll(); if (mode === 'watch') notes(); }
  } else g.run(t);
  estate?.show(g); paint();
}

/* ---------- labels, board and bar ---------- */
const tags = NAMES.map((n, i) => { const e = document.createElement('div'); e.className = 'tag'; e.style.setProperty('--c', C.FACTORY[i]); e.innerHTML = `<b>${n}</b><i></i>`; e.onclick = () => mode === 'watch' && look(i); $('tags').append(e); return e; });
let painted = 0;
function paint(now) {
  if (!g) return; mark?.(g.day); const at = performance.now(); if (!now && at - painted < 160) return; painted = at;
  $('chart').setAttribute('aria-valuenow', Math.round(g.day)); $('chart').setAttribute('aria-valuetext', `Day ${Math.round(g.day)}`);
  g.f.forEach((f, i) => { tags[i].lastChild.textContent = mode === 'play' && i !== seat ? `${g.quote(f).toFixed(1)} day wait` : `${machines(f)} machines`; });
  if (mode === 'play') estate?.marketBoard(`Day ${Math.floor(g.day)}`, 'of 180'); else estate?.marketBoard(String(Math.round(open || !g.track.length ? estate.flow() : g.track.at(-1).orders / 10)), 'buyers a day');
  if (mode === 'watch') document.querySelectorAll('button.fac').forEach((e, i) => { const f = g.f[i], c = e.querySelector('.cash'); c.textContent = usd(f.cash); c.classList.toggle('neg', f.cash < 0); });
  if (mode === 'play' && playing) { const q = $('tick'); if (q) q.textContent = `Day ${Math.floor(g.day)}. ${g.f[seat].t.orders} new orders, ${g.f[seat].t.shipped} shipped.`; }
}
function look(i) { focus = focus === i ? null : i; estate?.focus(focus); document.querySelectorAll('button.fac').forEach((e, k) => e.setAttribute('aria-pressed', k === focus)); if (narrow.matches && focus != null) { const s = $('side'), e = s.querySelectorAll('button.fac')[i]; if (e) s.scrollTo({ left: e.offsetLeft - (s.clientWidth - e.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' }); } }
function pads() {
  if (!estate) return; const w = innerWidth, n = narrow.matches;
  if (mode === 'intro') estate.pad(n ? { l: 0, r: 0, t: 50, b: $('intro').offsetHeight + 10 } : { l: Math.min(470, w * .36), r: 0, t: 40, b: 0 });
  else if (mode === 'watch') estate.pad(n ? { l: 0, r: 0, t: 96, b: 306 } : { l: 0, r: 366, t: 84, b: 122 });
  else estate.pad(n ? { l: 0, r: 0, t: 92, b: $('side').offsetHeight + 8 } : { l: 0, r: 396, t: 60, b: 10 });
}
function setMode(m) {
  mode = m; body.dataset.mode = m; focus = null; estate?.focus(null); $('intro').hidden = m !== 'intro'; $('leave').hidden = m === 'intro'; $('side').hidden = m === 'intro'; $('bar').hidden = $('pick').hidden = m !== 'watch'; $('over').hidden = true;
  $('side').className = `side side--${m}`; estate?.cover(m === 'play' ? [0, 1, 2, 3].filter(i => i !== seat) : []); pads();
}
const ICON = { play: 'M4 2l10 6-10 6z', pause: 'M3 2h4v12H3zM9 2h4v12H9z', again: 'M8 2a6 6 0 1 0 6 6h-2.4A3.6 3.6 0 1 1 8 4.4V7l5-3.7L8 0z' };
function button() { const k = ended ? 'again' : playing ? 'pause' : 'play'; $('play').querySelector('path').setAttribute('d', ICON[k]); $('play').setAttribute('aria-label', { again: 'Play again', pause: 'Pause', play: 'Play' }[k]); }

/* ---------- watching ---------- */
const kinds = [...new Set(index.seasons.map(s => `${s.arm}-${s.model}`))].sort((a, b) => Object.keys(WHO).indexOf(a) - Object.keys(WHO).indexOf(b));
const pickSeason = (kind, market) => index.seasons.find(s => `${s.arm}-${s.model}` === kind && s.market === market && !s.luck) || index.seasons.find(s => `${s.arm}-${s.model}` === kind && s.market === market);
async function load(id) { const k = ++token, r = await record(id); if (k !== token) return false; rec = r; meta = info(id); return true; }
async function watch(id, at = 0, on = null) {
  if (!await load(id)) return; seat = -1; setMode('watch'); sides(); const pts = outline(); redraw = () => { const e = $('chart'); mark = C.market(e, e.clientWidth, e.clientHeight, pts, { now: g ? g.day : 0 }); }; seek(at); redraw(); notes(); playing = !(calm && !at); if (on != null) look(on); button(); say(`Watching: ${WHO[`${meta.arm}-${meta.model}`]}, ${C.MARKETS[meta.market].toLowerCase()}.`);
}
let redraw = null;
function sides() {
  const kind = `${meta.arm}-${meta.model}`, one = meta.arm === 'owner';
  $('pick').innerHTML = `<select id="who" aria-label="Who runs the factories">${kinds.map(k => `<option value="${k}"${k === kind ? ' selected' : ''}>${SHORT[k]}</option>`).join('')}</select><select id="where" aria-label="Market">${C.MARKETS.map((m, i) => `<option value="${i}"${i === meta.market ? ' selected' : ''}>${m}</option>`).join('')}</select>`;
  $('side').innerHTML = (one ? '<div class="fac fac--one" style="--c:#16202a"><span class="fac__top"><span>The owner</span><span class="fac__sub"></span></span><span class="fac__why" id="owner"></span></div>' : '')
    + NAMES.map((n, i) => `<button type="button" class="fac" data-i="${i}" aria-pressed="false" style="--c:${C.FACTORY[i]}"><span class="fac__top"><span>${n}</span><span class="cash"></span></span><span class="fac__sub"></span><span class="fac__why"></span></button>`).join('');
  $('side').classList.toggle('is-one', one); $('side').scrollLeft = 0;
  const go = () => watch(pickSeason($('who').value, +$('where').value).id); $('who').onchange = $('where').onchange = go;
  $('side').querySelectorAll('button.fac').forEach(e => { e.onclick = () => look(+e.dataset.i); });
}
const change = c => { const buy = sum(c.slice(0, 3)), out = sum(c.slice(3)); return buy && out ? `Buys ${buy}, sells ${out}` : buy ? `Buys ${buy} machine${buy > 1 ? 's' : ''}` : out ? `Sells ${out} machine${out > 1 ? 's' : ''}` : 'No change'; };
function notes() {
  const r = Math.min(17, open ? g.round : g.round), said = rec.said[r], one = meta.arm === 'owner';
  document.querySelectorAll('button.fac').forEach((e, i) => {
    const s = one ? null : said[i]; e.querySelector('.fac__sub').textContent = change(rec.did[r][i]) + (s ? `. Expects ${s.low} to ${s.high} orders.` : '');
    e.querySelector('.fac__why').innerHTML = s ? (s.say ? `<em>Says:</em> ${esc(s.say)}<span class="think"><br><em>Thinks:</em> ${esc(s.why)}</span>` : esc(s.why)) : KIND.map((n, q) => `${n} ${g.f[i].machines[q]}`).join(', ');
  });
  if (one) { $('owner').textContent = said[0].why; document.querySelector('.fac--one .fac__sub').textContent = `Day ${r * 10}`; }
}

/* ---------- playing ---------- */
let draft = [0, 0, 0];
async function play(saved) {
  const pool = index.seasons.filter(s => s.arm === 'race' && s.model === 'opus' && s.id !== store.get()?.last), pick = saved ? info(saved.id) : pool[Math.floor(Math.random() * pool.length)]; if (!pick || !await load(pick.id)) return;
  seat = saved ? saved.seat : Math.floor(Math.random() * 4); mine = saved ? saved.mine : []; draft = [0, 0, 0]; playing = false; redraw = null; mark = null; setMode('play'); seek(RULES.days);
  if (mine.length >= 18) return finish(); if (mine.length) desk(); else brief();
}
function brief() {
  $('side').innerHTML = `<div class="desk" style="--c:${C.FACTORY[seat]}"><h2>You run ${NAMES[seat]}</h2><ul class="brief">
    <li><b>Make more than your rivals.</b> You decide every 10 days for 180 days.</li>
    <li><b>Demand climbs, peaks, then falls by half or more.</b> Past products peaked between day 64 and 110.</li>
    <li><b>New machines take 15 days</b> to arrive and sell for a fifth of what you paid.</li>
    <li><b>Buyers go where the wait is short</b> and favour factories that have been delivering.</li>
    <li><b>Your rivals are recorded AIs.</b> They repeat what they did in a real season and can’t react to you.</li></ul>
    <div class="desk__go"><button type="button" class="btn btn--red" id="ready">Open the factory</button></div></div>`;
  $('ready').onclick = () => { desk(); $('run').focus({ preventScroll: true }); }; pads();
}
function desk() {
  const f = g.f[seat], r = f.report, hist = g.track.map(x => x.f[seat].orders), left = 18 - g.round; draft = [0, 0, 0]; $('side').classList.remove('is-running');
  $('side').innerHTML = `<div class="desk" style="--c:${C.FACTORY[seat]}"><h2>${NAMES[seat]}, day ${Math.round(g.day)}<span class="${f.cash < 0 ? 'neg' : ''}">${usd(f.cash)}</span></h2>
    <p class="desk__sub">${r ? `${r.orders} orders in 10 days${hist.length > 1 ? ` (${hist.at(-2)} before)` : ''}, ${r.shipped} shipped. ` : 'About 15 buyers a day to share for now. '}${left} decision${left > 1 ? 's' : ''} left.</p>
    ${r ? '<h3>Your orders</h3><div id="hist"></div>' : ''}<h3>Days a buyer waits today</h3><ul class="quotes">${g.f.map((x, i) => `<li class="${i === seat ? 'me' : ''}" style="--c:${C.FACTORY[i]}">${i === seat ? 'You' : NAMES[i]}<b>${g.quote(x).toFixed(1)}</b></li>`).join('')}</ul>
    <h3>Machines</h3>${ST.map((s, k) => { const next = f.coming.filter(c => c.s === k), q = f.queue[k].length; return `<div class="step"><div><b>${KIND[k]}</b> <span class="step__n">× ${f.machines[k]}</span>${r ? `<div class="busy" style="--c:${C.FACTORY[seat]}"><i style="width:${Math.round(r.use[k] * 100)}%"></i></div>` : ''}<small>${r ? `${Math.round(r.use[k] * 100)}% busy${q > 2 ? `, ${q} waiting` : ''}` : `$${RULES.price[s] / 1000}k each`}${next.length ? `, ${sum(next.map(c => c.n))} on order` : ''}</small></div><div class="count"><button type="button" class="minus" data-k="${k}" data-d="-1" aria-label="Fewer ${s} machines">−</button><output id="n${k}">0</output><button type="button" class="plus" data-k="${k}" data-d="1" aria-label="More ${s} machines">+</button></div></div>`; }).join('')}
    <div class="desk__go"><p class="bill"><span id="bill"></span><span id="after"></span></p><button type="button" class="btn btn--red" id="run"></button></div></div>`;
  if (r) C.orders($('hist'), hist, C.FACTORY[seat]);
  $('side').querySelectorAll('[data-k]').forEach(b => { b.onclick = () => { draft[+b.dataset.k] += +b.dataset.d; bill(); }; }); $('run').onclick = run; bill(); paint(true); pads(); say(`Day ${Math.round(g.day)}. Cash ${usd(f.cash)}.${r ? ` ${r.orders} orders.` : ''}`);
}
function bill() {
  const f = g.f[seat], back = sum(draft.map((n, k) => n < 0 ? -n * g.P[k] * RULES.resale : 0)), cost = sum(draft.map((n, k) => n > 0 ? n * g.P[k] : 0)), cash = f.cash + back - cost;
  draft.forEach((n, k) => { $(`n${k}`).textContent = n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0'; const [a, b] = $('side').querySelectorAll(`[data-k="${k}"]`); a.disabled = n <= 0 && f.machines[k] + n <= 1; b.disabled = n >= 0 && (cash < g.P[k] || n >= RULES.maxBuy); });
  $('bill').textContent = cost || back ? [cost && `Costs ${usd(cost)}`, back && `Returns ${usd(back)}`].filter(Boolean).join(', ') : 'No machines ordered'; $('after').textContent = cost || back ? `${usd(cash)} left` : ''; $('run').textContent = cost ? 'Order and run 10 days' : back ? 'Sell and run 10 days' : 'Run 10 days';
}
function run() {
  mine[g.round] = move([...draft.map(n => Math.max(0, n)), ...draft.map(n => Math.max(0, -n))]); store.set({ id: rec.id, seat, mine }); $('side').classList.add('is-running');
  $('side').innerHTML = `<div class="desk" style="--c:${C.FACTORY[seat]}"><h2>${NAMES[seat]}<span>${usd(g.f[seat].cash)}</span></h2><p class="desk__sub" id="tick">Day ${Math.round(g.day)}</p>${narrow.matches ? '' : `<p class="desk__sub" style="margin-top:14px">The other three have their roofs on. You can only see their vans and what they quote.</p>`}</div>`; pads(); t = g.day; playing = true;
  if (!estate || calm) { decideAll(); const more = closeRound(); t = g.day; playing = false; estate?.show(g, true); more ? desk() : (ended = true, finish()); }
}

/* ---------- the end of a season ---------- */
function finish() {
  button(); paint(true); const p = g.f.map(f => g.profit(f)), one = index.groups.find(x => x.arm === 'owner').byMarket[meta.market], rivals = index.groups.find(x => x.arm === 'race' && x.model === 'opus').byMarket[meta.market], was = meta.profit[seat], me = p[seat], box = $('over');
  const rows = p.map((v, i) => ({ v, n: i === seat ? 'You' : NAMES[i], c: C.FACTORY[i] })), first = p.filter(v => v > me).length + 1, moves = [...mine];
  if (mode === 'play') rows.push({ v: was, n: `AI in your seat`, c: '#7d858a', sep: 1 }); else if (meta.arm === 'owner') rows.push({ v: rivals, n: 'With rivals', c: '#7d858a', sep: 1 }); else rows.push({ v: one, n: 'With one owner', c: '#7d858a', sep: 1 });
  const lo = Math.min(0, ...rows.map(r => r.v)), hi = Math.max(0, ...rows.map(r => r.v)), k = v => (v - lo) / (hi - lo || 1) * 100, d = drawMarket(rec.seed);
  const head = mode === 'play' ? `You ${me < 0 ? 'lost' : 'made'} ${usd(Math.abs(me))}` : `They ${sum(p) < 0 ? 'lost' : 'made'} ${usd(Math.abs(sum(p) / 4))} each`;
  const text = mode === 'play' ? `${['First', 'Second', 'Third', 'Last'][first - 1]} of four. The Claude that had your seat ${was < 0 ? 'lost' : 'made'} ${usd(Math.abs(was))}, ${me >= was ? `${usd(me - was)} less than you` : `${usd(was - me)} more than you`}.` : meta.arm === 'owner' ? `Four rivals ${rivals < 0 ? 'lost' : 'averaged'} ${usd(Math.abs(rivals))} each in this same market.` : `One Claude running all four ${one < 0 ? 'lost' : 'averaged'} ${usd(Math.abs(one))} per factory in this same market.`;
  box.innerHTML = `<h2 id="over-h">${head}</h2><p>${text}</p><ul class="score">${rows.map(r => `<li class="${r.sep ? 'sep' : ''}" style="--c:${r.c};--z:${k(0)}%"><span>${r.n}</span><span class="t"><i style="left:${Math.min(k(0), k(r.v))}%;width:${Math.abs(k(r.v) - k(0))}%"></i></span><span class="${r.v < 0 ? 'neg' : ''}">${usd(r.v)}</span></li>`).join('')}</ul>
    <div class="reveal" id="reveal"></div><p class="note">Buyers peaked at about ${Math.round(d.peak)} a day around day ${Math.round(d.peakDay)}.</p><div class="actions">${mode === 'play' ? '<button type="button" class="btn btn--red" id="again">Play another market</button><button type="button" class="btn" id="see">Watch the AI in your seat</button>' : '<button type="button" class="btn btn--red" id="try">Take over a factory</button><button type="button" class="btn" id="other">' + (meta.arm === 'owner' ? 'Now with four rivals' : 'Now with one owner') + '</button>'}<button type="button" class="textlink" id="more">What happened</button></div>`;
  box.hidden = false; C.market($('reveal'), $('reveal').clientWidth, 150, outline(moves)); box.scrollTop = 0; box.focus({ preventScroll: true }); say(`${head}. ${text}`);
  const id = rec.id, was_ = seat; if (mode === 'play') { store.set({ last: id }); $('side').hidden = true; $('again').onclick = () => play(); $('see').onclick = () => watch(id, 0, was_); } else { $('try').onclick = () => play(); $('other').onclick = () => watch(pickSeason(meta.arm === 'owner' ? 'race-opus' : 'owner-opus', meta.market).id); }
  $('more').onclick = () => { home(); $('results').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); };
}
async function home() { if (!await load('race-opus-5')) return; seat = -1; redraw = null; mark = null; setMode('intro'); $('go-on').hidden = !store.get()?.mine?.length; seek(calm ? 60 : 22); playing = !calm; }

/* ---------- controls ---------- */
const guard = f => (...a) => Promise.resolve(f(...a)).catch(e => { console.error(e); say('That season could not be loaded.'); });
$('go-watch').onclick = guard(() => watch('race-opus-5')); $('go-play').onclick = guard(() => play());
$('go-play-2').onclick = guard(() => { $('stage').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); return play(); });
$('go-on').onclick = guard(() => play(store.get())); $('leave').onclick = guard(home);
$('play').onclick = () => { if (ended) { seek(0); notes(); $('over').hidden = true; playing = true; } else playing = !playing; button(); };
$('speed').onclick = () => { fast = !fast; $('speed').textContent = fast ? '3×' : '1×'; };
{ const c = $('chart'); c.tabIndex = 0; c.setAttribute('role', 'slider'); c.setAttribute('aria-label', 'Day of the season'); c.setAttribute('aria-valuemin', 0); c.setAttribute('aria-valuemax', 180); let want = null, drag = false;
  const go = d => { $('over').hidden = true; if (want == null) requestAnimationFrame(() => { seek(Math.min(179.5, Math.max(0, want))); notes(); want = null; button(); }); want = d; }, at = e => { const r = c.getBoundingClientRect(); return (e.clientX - r.left) / r.width * 180; };
  c.onpointerdown = e => { drag = true; try { c.setPointerCapture(e.pointerId); } catch { /* the pointer already left */ } go(at(e)); }; c.onpointermove = e => drag && go(at(e)); c.onpointerup = c.onpointercancel = () => { drag = false; };
  c.onkeydown = e => { const k = { ArrowRight: 10, ArrowUp: 10, ArrowLeft: -10, ArrowDown: -10 }[e.key]; if (k) { e.preventDefault(); go((want ?? g.day) + k); } else if (e.key === ' ') { e.preventDefault(); $('play').click(); } }; }
{ const v = $('view'); let x = null; v.onpointerdown = e => { x = e.clientX; }; addEventListener('pointermove', e => { if (x == null) return; estate?.turn((x - e.clientX) * .004); x = e.clientX; }); addEventListener('pointerup', () => { x = null; }); addEventListener('pointercancel', () => { x = null; }); }

/* ---------- results ---------- */
{ const by = (arm, model = 'opus') => index.groups.find(x => x.arm === arm && x.model === model), race = by('race'), owner = by('owner');
  C.fit($('c-gap'), (e, w) => C.gap(e, w, { race: race.byMarket, owner: owner.byMarket, best: index.markets.map(m => m.best.profit) }));
  C.fit($('c-own'), (e, w) => C.owned(e, w, { race: race.own, owner: owner.own }));
  C.crowd($('c-first'), [[race.first, 'machines each, with rivals', '#ffb7a8'], [owner.first, 'each, under one owner', '#b4d6fb']]); C.swap($('c-swap'), index.swap);
  C.fit($('c-groups'), (e, w) => C.bars(e, w, index.groups.map(x => ({ name: WHO[`${x.arm}-${x.model}`], v: x.profit, sub: `${x.first.toFixed(1)} machines each on day one`, c: x.arm === 'owner' ? C.OWNER : C.RACE })).sort((a, b) => b.v - a.v)));
  $('t-hit').textContent = `${Math.round(race.hit * 100)}%`;
  record('talk-opus-5').then(s => { $('c-says').innerHTML = s.said[4].map((x, i) => { const n = sum(s.did[4][i].slice(0, 3)); return `<div class="say" style="--c:${C.FACTORY[i]}${i === 3 ? ';--on:#231a02' : ''}"><blockquote>“${esc(x.say)}”</blockquote><p>${NAMES[i]} ordered ${n} that day</p></div>`; }).join(''); }).catch(() => { $('c-says').closest('.band').hidden = true; }); }

/* ---------- go ---------- */
await home();
try {
  const { createEstate } = await import('./scene.js'); estate = await createEstate($('view'), { lite: narrow.matches, reduced: calm });
  estate.reset(); estate.show(g, true); pads(); estate.cover(mode === 'play' ? [0, 1, 2, 3].filter(i => i !== seat) : []); estate.settle(); paint(true); let seen = true, last = 0;
  const place = () => { const r = tags.map((_, i) => estate.label(i)); tags.forEach((e, i) => { e.hidden = focus != null && focus !== i; const [x, y] = r[i], w = e.offsetWidth; e.style.transform = `translate(${Math.round(Math.max(6, Math.min(innerWidth - w - 6, x - w / 2)))}px, ${Math.round(Math.max(narrow.matches ? 62 : 6, y - 34))}px)`; }); };
  const frame = now => { if (!seen || document.hidden) { last = 0; return; } requestAnimationFrame(frame); const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now; step(dt); if (mode === 'intro' && ended) home(); estate.draw(dt, playing); if (mode !== 'intro') place(); };
  const wake = () => { if (seen && !document.hidden && !last) { last = performance.now(); requestAnimationFrame(frame); } };
  new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was) wake(); }).observe($('stage')); document.addEventListener('visibilitychange', wake);
  new ResizeObserver(() => { estate.size(); pads(); estate.settle(); redraw?.(); }).observe($('stage'));
  estate.draw(.001, false); $('stage').classList.add('is-live'); wake();
} catch (e) { // no WebGL: the picture stays, and everything else still works
  console.warn('3D view unavailable', e); estate = null; let last = 0; const beat = now => { requestAnimationFrame(beat); step(last ? Math.min(.05, (now - last) / 1000) : 0); last = now; if (mode === 'intro' && ended) home(); }; requestAnimationFrame(beat);
}
window.ok = 1;
