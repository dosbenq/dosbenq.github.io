/* The page is a drive: the scroll position is a place on a 4.7 km road, and the 3D scene in
   drive/ is drawn at that place. This file owns the mapping from scroll to road, the animation
   loop, the bars at the top and bottom, and the small interactive pieces inside the cards. */

const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const query = new URLSearchParams(location.search);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const scene = $('#scene'), canvas = $('#drive-canvas'), main = $('#top');
const stops = $$('.stop').map(el => ({
  el, id: el.id || 'top', from: +el.dataset.from, to: +el.dataset.to, side: el.dataset.side, shift: +el.dataset.shift || 0,
  year: +el.dataset.year, name: el.dataset.name, city: el.dataset.city || '',
}));
const byId = Object.fromEntries(stops.map(s => [s.id, s]));
let drive = null;

/* ================= SCROLL TO ROAD ================= */

/** A smooth curve through points that never doubles back (Fritsch and Carlson, 1980). */
function curve(xs, ys) {
  const n = xs.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / Math.max(1e-6, xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  return x => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (xs[i + 1] < x) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

/** The same curve with its sudden changes of pace rounded off over about r pixels each way (three passes of a running
 *  mean), so that the car speeds up and slows down gradually between the cards. Beside a card it is where it was. */
function eased(f, end, r) {
  const step = 4, n = Math.ceil(end / step) + 1, k = Math.max(1, Math.round(r / step / 3)); let a = Float64Array.from({ length: n }, (_, i) => f(i * step));
  for (let pass = 0; pass < 3; pass++) {
    const b = a, at = i => i < 0 ? 2 * b[0] - b[Math.min(n - 1, -i)] : i >= n ? 2 * b[n - 1] - b[Math.max(0, 2 * n - 2 - i)] : b[i]; // both ends stay put
    let sum = 0; for (let i = -k; i <= k; i++) sum += at(i);
    a = new Float64Array(n); for (let i = 0; i < n; i++) { a[i] = sum / (2 * k + 1); sum += at(i + k + 1) - at(i - k); }
  }
  return y => { const q = clamp(y / step, 0, n - 1.001), i = Math.floor(q); return a[i] + (a[i + 1] - a[i]) * (q - i); };
}

let road = () => 70, side = () => 0, lift = () => 0, W = 0, H = 0, end = 1;
const wide = () => W >= 1000;

function measure() {
  W = document.documentElement.clientWidth; H = window.innerHeight;
  const top0 = window.scrollY, xs = [], ys = [], sx = [], sy = [], ly = [];
  end = document.documentElement.scrollHeight - H; bar.road = bar.car.parentElement.clientWidth;
  const add = (x, s, a, b) => { // keep the points in order, whatever the layout does
    if (xs.length && x <= xs[xs.length - 1] + 1) x = xs[xs.length - 1] + 1;
    xs.push(x); ys.push(s); sx.push(a); sy.push(b);
  };
  const shiftOf = s => !wide() ? 0 : (s.side === 'left' ? 1 : -1) * (s.shift || .2);
  stops.forEach((s, i) => {
    const r = s.el.getBoundingClientRect(); s.top = r.top + top0; s.bottom = r.bottom + top0;
    if (!i) { add(0, s.from, shiftOf(s), wide() ? .12 : .2); add(Math.max(60, s.bottom - H * (W < 700 ? .3 : .62)), s.to, shiftOf(s) * .7, .06); return; }
    if (i === stops.length - 1) { add(s.top - H * .5, s.from, shiftOf(s), .12); add(end, s.to, shiftOf(s), wide() ? .12 : .16); return; }
    add(s.top - H * .72, s.from, shiftOf(s), 0); add(s.bottom - H * .3, s.to, shiftOf(s), 0);
  });
  road = eased(curve(xs, ys), end, H * .6); side = curve(xs, sx); lift = curve(xs, sy);
}

/* ================= THE LOOP ================= */

let at = 70, vel = 0, creep = 0, quiet = 0, last = 0, clock = 0, cutting = false, odd = false, lastY = -1, slowFrames = 0, ratio = 1, stillKey = '';

function tick(now) {
  requestAnimationFrame(tick);
  if (document.hidden || dialogOpen()) { last = now; return; }
  const raw = now - last, dt = clamp(raw / 1000, .001, .05); last = now; clock += dt;
  if (cruise.on) cruise.step(dt);
  const y = clamp(window.scrollY, 0, end), moved = Math.abs(y - lastY) > .5; lastY = y;
  quiet = moved ? 0 : quiet + dt;
  const goal = road(y);
  hud(goal);
  if (!drive) { still(goal); return; }
  if (quiet > 2.5 && (odd = !odd)) return; // half rate while someone is reading

  /* the car keeps rolling a little when the page rests, and never quite stops dead */
  if (!calm) creep = quiet > .35 ? creep + (7 - creep) * (1 - Math.exp(-dt / 7)) : creep * Math.exp(-dt / .5);
  const target = goal + creep;
  if (!cutting && Math.abs(target - at) > (calm ? 1 : 1100)) { cut(() => { at = road(window.scrollY); }); return; } // this has drawn the new view already
  if (!calm && !cutting) { // a critically damped spring: quick to follow, no overshoot
    const w = 7.5, x = at - target, k = Math.exp(-w * dt), q = (vel + w * x) * dt;
    at = target + (x + q) * k; vel = (vel - w * q) * k;
  }
  /* keep it smooth: give up sharpness first, then shadows. Not while the road
     is still being got ready, which is slow only once. Done before drawing, because a new size wipes the canvas. */
  if (quiet < 2.5 && raw < 200 && !drive.prepare(0)) slowFrames = clamp(slowFrames + (raw > 23 ? 1 : -1.5), 0, 60);
  if (slowFrames >= 45) { slowFrames = 0; if (ratio > .8) { ratio = Math.max(.75, ratio * .8); size(); } else drive.renderer.shadowMap.enabled = false; }

  const phone = W < 700;
  drive.setShift(side(y), lift(y), phone ? .94 : 1);
  drive.frame(at, dt, clock);
}

/** Jump along the road: the old view dissolves into the new one. */
const ghost = $('#drive-ghost');
function cut(change) {
  cutting = true;
  drive.frame(at, .001, clock); // drawn now, so that it can be copied before the browser clears it
  if (ghost.width !== canvas.width || ghost.height !== canvas.height) { ghost.width = canvas.width; ghost.height = canvas.height; }
  ghost.getContext('2d').drawImage(canvas, 0, 0);
  ghost.classList.add('is-on');
  change(); vel = creep = 0;
  drive.setShift(side(window.scrollY), lift(window.scrollY), W < 700 ? .94 : 1); drive.snap(); drive.frame(at, .001, clock);
  void ghost.offsetWidth; ghost.classList.remove('is-on');
  setTimeout(() => { cutting = false; }, calm ? 500 : 0);
}

function size() {
  if (!drive) return;
  drive.resize(canvas.clientWidth, canvas.clientHeight, ratio);
}

/* where the 3D scene can't run, a painted still for each part of the trip */
const STILLS = [[0, 'hero'], [250, 'delhi'], [700, 'bengaluru'], [1240, 'expressway'], [1500, 'closed'], [1900, 'flight'], [3150, 'duke'], [3480, 'homes'], [3630, 'bridge'], [3770, 'chess'], [3920, 'cards'], [4300, 'sunrise']];
let stillsOn = false;
function still(s) {
  if (!stillsOn) return;
  let key = 'hero'; STILLS.forEach(([a, k]) => { if (s >= a) key = k; });
  if (key === stillKey) return; stillKey = key;
  $$('.scene__still').forEach(p => p.classList.remove('is-on'));
  let p = $(`.scene__still[data-key="${key}"]`) || (key === 'hero' && $('.scene__still'));
  if (!p) { p = document.createElement('picture'); p.className = 'scene__still'; p.dataset.key = key; const i = new Image(); i.alt = ''; i.src = `./assets/scene/${key}.jpg`; p.append(i); scene.append(p); void p.offsetWidth; }
  p.classList.add('is-on');
}

async function start() {
  const phone = Math.min(screen.width, screen.height) < 700 || (navigator.hardwareConcurrency || 8) < 4;
  try {
    const probe = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: query.get('gl') !== '1' });
    if (!probe) throw new Error('no fast WebGL');
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    const { createDrive } = await import('./drive/stage.js');
    ratio = Math.min(devicePixelRatio || 1, phone ? 1.6 : 2);
    const d = await createDrive(canvas, { base: './', reduced: calm, lite: phone, start: road(window.scrollY) });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); drive = null; scene.classList.remove('is-live'); stillsOn = true; });
    /* Behind the picture, get the whole road ready, so that nothing is left to prepare while someone is scrolling.
       The picture shows the same view, so there is time while nobody has scrolled. A slow machine sets off after
       four seconds, or two once the page has moved, and gets the rest ready in small pieces on the way. */
    for (const t0 = performance.now(); d.prepare(12, road(window.scrollY), window.scrollY >= 40) && performance.now() - t0 < (window.scrollY < 40 ? 4000 : 2000);) await new Promise(r => setTimeout(r));
    if (d.renderer.getContext().isContextLost()) throw new Error('the graphics card gave up');
    drive = d; window.__drive = d; size(); measure(); at = road(window.scrollY);
    drive.setShift(side(window.scrollY), lift(window.scrollY), W < 700 ? .94 : 1); drive.snap(); drive.frame(at, 0, clock); showSigns();
    scene.classList.add('is-live');
  } catch (e) { stillsOn = true; still(road(window.scrollY)); }
}

/* ================= THE BARS ================= */

const bar = { arrow: $('#hud-arrow'), dist: $('#hud-dist'), name: $('#hud-maneuver'), date: $('#odo'), line: $('#hud-line'), done: $('#trip-done'), car: $('#trip-car'), links: $$('#trip a'), road: 0, cur: -1 };
const marks = bar.links.map(a => byId[a.dataset.at]);
bar.links.forEach((a, i) => { a.parentElement.style.left = i / (marks.length - 1) * 100 + '%'; });
/* The page is only touched where something changes, and things only move by transform, so the browser never has to lay it out again. */
const shown = new Map(), changed = (el, v) => shown.get(el) !== v && !!shown.set(el, v);
const say = (el, v) => { if (changed(el, v)) el.textContent = v; }, move = (el, v) => { if (changed(el, v)) el.style.transform = v; };
const thousands = n => String(n).replace(/\B(?=(\d{3})+$)/g, ','); // toLocaleString holds up the first frame that uses it

function hud(s) {
  let i = stops.length - 1; while (i && stops[i].from > s + 1) i--;
  const here = stops[i], next = stops[i + 1]; // the chapter this is, and the next turn
  if (next) {
    const d = next.from - s; let to = d >= 1000 ? `In ${(d / 1000).toFixed(1)} km` : d > 12 ? `In ${Math.round(d / 10) * 10} m` : 'Now';
    if (s > 2005 && s < 3000) to = `${thousands(Math.round(14000 * (3000 - s) / 99500) * 100)} km to go`; // the flight counts real kilometres
    say(bar.dist, to); say(bar.name, next.name);
  } else { say(bar.dist, 'You have arrived'); say(bar.name, 'Your team'); }
  move(bar.arrow, `rotate(${!next || next.id === 'flight' ? 0 : next.id === 'recalculating' ? 90 : next.side === 'left' ? -38 : 38}deg)`);

  /* the date, between one chapter and the next */
  const yr = next ? lerp(here.year, next.year, clamp((s - here.from) / (next.from - here.from))) : here.year, y0 = Math.floor(yr);
  say(bar.date, `${MONTHS[Math.min(11, Math.floor((yr - y0) * 12))]} ${y0}`);

  /* the trip */
  let p = 1; for (let j = 0; j < marks.length - 1; j++) if (s < marks[j + 1].from) { p = (j + clamp((s - marks[j].from) / (marks[j + 1].from - marks[j].from))) / (marks.length - 1); break; }
  const far = `scaleX(${p.toFixed(4)})`; move(bar.done, far); move(bar.line, far); move(bar.car, `translateX(${(p * bar.road).toFixed(2)}px)`);
  const cur = Math.min(marks.length - 1, Math.floor(p * (marks.length - 1) + .001));
  if (cur !== bar.cur) { bar.links[bar.cur]?.removeAttribute('aria-current'); bar.links[cur].setAttribute('aria-current', 'true'); bar.cur = cur; }
}

/* ================= GETTING AROUND ================= */

/** Follow a link inside the page: near ones scroll, far ones cut to the place. */
function go(id, push = true) {
  const el = document.getElementById(id); if (!el) return;
  const land = () => { window.scrollTo({ top: id === 'top' ? 0 : el.getBoundingClientRect().top + window.scrollY - parseFloat(getComputedStyle(el).scrollMarginTop || 0), behavior: 'instant' }); };
  if (push) history.pushState(null, '', id === 'top' ? location.pathname + location.search : '#' + id);
  if (drive && !cutting) {
    cutting = true; main.animate([{ opacity: 1 }, { opacity: 0, offset: .35 }, { opacity: 0, offset: .5 }, { opacity: 1 }], { duration: 620 });
    setTimeout(() => cut(() => { land(); at = road(window.scrollY); }), 225);
  }
  else land();
  el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true });
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault(); cruise.stop(); go(a.getAttribute('href').slice(1));
});
window.addEventListener('popstate', () => go(location.hash.slice(1) || 'top', false));

/** "Drive for me": the page scrolls itself, slowly past the cards and quicker between them. */
const cruise = {
  on: false, y: 0, v: 0, btn: $('#cruise'),
  start() { if (window.scrollY > end - 4) go('top'); this.on = true; this.y = window.scrollY; this.v = 0; this.label(); },
  stop() { if (!this.on) return; this.on = false; this.label(); },
  label() { this.btn.setAttribute('aria-pressed', String(this.on)); this.btn.lastElementChild.textContent = this.on ? 'Pause' : 'Drive for me'; $('use', this.btn).setAttribute('href', this.on ? '#i-pause' : '#i-play'); },
  step(dt) {
    const mid = this.y + H * .55, card = stops.find(s => mid > s.top - H * .1 && mid < s.bottom + H * .1);
    let want = H * .36;
    if (card) { const words = card.words || (card.words = card.el.innerText.split(/\s+/).length); want = clamp((card.bottom - card.top + H * .2) / (words / 3.4), 26, H * .22); }
    this.v = lerp(this.v, want, 1 - Math.exp(-dt * 2.2)); this.y += this.v * dt;
    if (this.y >= end) { this.stop(); return; }
    window.scrollTo({ top: this.y, behavior: 'instant' });
  },
};
cruise.btn.addEventListener('click', () => cruise.on ? cruise.stop() : cruise.start());
$('[data-cruise]').addEventListener('click', () => cruise.start()); // on phones it lives in the menu
['wheel', 'touchstart'].forEach(ev => window.addEventListener(ev, () => cruise.stop(), { passive: true }));
window.addEventListener('keydown', e => { if (cruise.on && !e.target.closest('#cruise')) cruise.stop(); });

/* ================= DIALOGS AND MENU ================= */

const express = $('#express'), film = $('#film'), video = $('#film-video');
const dialogOpen = () => express.open || film.open;
$$('[data-express]').forEach(b => b.addEventListener('click', () => { cruise.stop(); express.showModal(); }));
$$('[data-film]').forEach(b => b.addEventListener('click', () => { cruise.stop(); film.showModal(); video.play().catch(() => {}); }));
[express, film].forEach(d => {
  $$('[data-close]', d).forEach(b => b.addEventListener('click', () => d.close()));
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
});
film.addEventListener('close', () => video.pause());

const menuBtn = $('#menu-btn'), menu = $('#menu');
const setMenu = open => { menu.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open)); };
menuBtn.addEventListener('click', () => setMenu(menu.hidden));
menu.addEventListener('click', e => { if (e.target.closest('a, button')) setMenu(false); });
document.addEventListener('click', e => { if (!e.target.closest('.hud-top')) setMenu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); menuBtn.focus(); } });

/* the teaser only plays while it is on screen, and not at all for people who prefer less motion */
const teaser = $('.filmcard__teaser');
if (calm) { teaser.removeAttribute('autoplay'); teaser.pause(); }
else new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? teaser.play().catch(() => {}) : teaser.pause())).observe(teaser);

$('#copy-email').addEventListener('click', async e => {
  const b = e.currentTarget, mail = $('#email').textContent.trim();
  try { await navigator.clipboard.writeText(mail); b.textContent = 'Copied'; }
  catch { const r = document.createRange(); r.selectNodeContents($('#email')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Selected'; }
  setTimeout(() => { b.textContent = 'Copy email'; }, 2200);
});

/* ================= THE SPEED SIGNS ================= */

const tsi = { camera: true, feature: true, cam: $('#tsi-camera'), feat: $('#tsi-feature'), row: $('#tsi-road'), pct: $('#tsi-pct'), cap: $('#tsi-caption'), timers: [] };
const LIMITS = [50, 80, 30, 60, 80, 50, 70, 30, 90, 60, 50, 80, 60, 30, 70, 50, 90, 60, 80, 50];
const GAPS_BEFORE = new Set([2, 7, 11, 14, 18]), GAPS_AFTER = new Set([14]); // 75% and 95% of twenty
tsi.row.innerHTML = LIMITS.map(l => `<span class="tsi__sign">${l}</span>`).join('');
function showSigns() {
  const gaps = tsi.camera ? new Set() : tsi.feature ? GAPS_AFTER : GAPS_BEFORE;
  [[tsi.cam, tsi.camera], [tsi.feat, tsi.feature]].forEach(([b, on]) => { b.setAttribute('aria-pressed', String(on)); $('b', b).textContent = on ? 'on' : 'off'; });
  [...tsi.row.children].forEach((s, i) => s.classList.toggle('is-unknown', gaps.has(i)));
  tsi.pct.textContent = Math.round((20 - gaps.size) / 20 * 100) + '%';
  tsi.cap.textContent = tsi.camera ? 'of signs known. The camera sees them all.' : tsi.feature ? 'of signs known without the camera.' : 'of signs known from the old map data.';
  drive?.setSigns([1, 1, 1, 1, 1, 1, 1, 1].map((_, i) => tsi.camera || tsi.feature || !(i === 1 || i === 4))); // the signs beside the road follow along
}
const byHand = fn => () => { tsi.timers.forEach(clearTimeout); fn(); showSigns(); };
tsi.cam.addEventListener('click', byHand(() => { tsi.camera = !tsi.camera; }));
tsi.feat.addEventListener('click', byHand(() => { tsi.feature = !tsi.feature; }));
if (calm) { tsi.camera = false; } else {
  const io = new IntersectionObserver(es => { // plays once: camera goes blind, then the map fills in
    if (!es.some(e => e.isIntersecting)) return; io.disconnect();
    tsi.timers = [setTimeout(() => { tsi.camera = tsi.feature = false; showSigns(); }, 1100), setTimeout(() => { tsi.feature = true; showSigns(); }, 3200)];
  }, { threshold: .7 });
  io.observe($('#tsi'));
}
showSigns();

/* ================= THE FACTORY CHART ================= */

(function () {
  const box = $('#factory-chart .linechart__plot'); if (!box) return;
  // cash minus debt in $ thousands, from the game's own daily history
  const D = [[1, 5.3], [13, 41.1], [26, 5.5], [39, 60.2], [52, 105.2], [65, 61.8], [78, 87.7], [91, 13.4], [104, 25], [117, 45.2], [130, 5.6], [143, 17], [150, 55.8], [151, -570], [156, -510.3], [169, -358], [182, -160.4], [195, 114.8], [208, 168], [221, 368.9], [234, 319.9], [247, 544.5], [256, 667.5], [257, 41], [260, 169.9], [273, 726.3], [286, 1305.8], [299, 1644.2], [312, 1960.8], [325, 2165.3], [338, 2482.5], [351, 2834.9], [364, 3022.3], [377, 3414.4], [390, 3643.6], [403, 3996.2], [416, 4353.9], [429, 4562.5], [442, 4944], [455, 5291.8], [468, 5527.6], [481, 5899.3], [486, 5996]];
  const REST = [4409.6, 3962.7, 2550.1, 2511.7, 764.7, 656.6, 575.3, 488.7];
  let w = 540; const h = 262, L = 40, R = 90, T = 14, B = 28, x = d => L + (d - 1) / 485 * (w - L - R), y = v => T + (6200 - v) / 6900 * (h - T - B);
  const money = v => (v < 0 ? '−' : '') + (Math.abs(v) >= 1000 ? '$' + (Math.abs(v) / 1000).toFixed(1) + 'M' : '$' + Math.round(Math.abs(v)) + 'K');
  let svg, g, tip;
  function draw() {
    if (!box.clientWidth || (svg && Math.abs(box.clientWidth - w) < 2)) return; w = box.clientWidth;
    const line = D.map(([d, v], i) => `${i ? 'L' : 'M'}${x(d).toFixed(1)} ${y(v).toFixed(1)}`).join('');
    box.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Line chart. Our cash minus debt hovers near zero until day 150, drops to minus $570,000 when we take the loan, then climbs to $6.0 million on day 486. The second-placed team finished on $4.4 million.">
      ${[2000, 4000, 6000].map(v => `<line class="grid" x1="${L}" x2="${w - R}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 8}" y="${y(v) + 5}" text-anchor="end">$${v / 1000}M</text>`).join('')}
      <line class="zero" x1="${L}" x2="${w - R}" y1="${y(0)}" y2="${y(0)}"/><text class="axis" x="${L - 8}" y="${y(0) + 5}" text-anchor="end">0</text>
      ${(w < 420 ? [1, 150, 300, 486] : [1, 100, 200, 300, 400, 486]).map(d => `<text class="axis" x="${x(d)}" y="${h - 4}" text-anchor="middle">${d === 1 ? 'Day 1' : d}</text>`).join('')}
      <path class="line" d="${line}"/>
      ${REST.map(v => `<circle class="others" cx="${x(486) + 12}" cy="${y(v)}" r="5"/>`).join('')}
      <circle class="dot" cx="${x(486)}" cy="${y(5996)}" r="6"/><text x="${x(486) + 13}" y="${y(5996) + 5}">$6.0M, 1st</text><text x="${x(486) + 24}" y="${y(4409.6) + 5}">$4.4M, 2nd</text>
      <circle class="dot" cx="${x(151)}" cy="${y(-570)}" r="5"/><text x="${x(151) + 12}" y="${y(-570) + 6}">Day 150: we borrow $700K</text>
      <g class="hover" visibility="hidden"><line class="cross" y1="${T}" y2="${h - B}"/><circle class="dot" r="5"/></g></svg><div class="linechart__tip" aria-hidden="true"></div>`;
    svg = $('svg', box); g = $('.hover', box); tip = $('.linechart__tip', box);
  }
  draw(); new ResizeObserver(draw).observe(box);
  const move = e => {
    const r = svg.getBoundingClientRect(), k = w / r.width, d = 1 + (((e.clientX - r.left) * k - L) / (w - L - R)) * 485;
    if (d < -8 || d > 500) return leave();
    const p = D.reduce((a, b) => Math.abs(b[0] - d) < Math.abs(a[0] - d) ? b : a), px = x(p[0]), py = y(p[1]);
    g.setAttribute('visibility', 'visible'); $('line', g).setAttribute('x1', px); $('line', g).setAttribute('x2', px); $('circle', g).setAttribute('cx', px); $('circle', g).setAttribute('cy', py);
    tip.textContent = `Day ${p[0]}: ${money(p[1])}`; tip.style.opacity = 1;
    tip.style.transform = `translate(${clamp(px / k - tip.offsetWidth / 2, 0, r.width - tip.offsetWidth)}px, ${Math.max(0, py / k - 48)}px)`;
  };
  const leave = () => { g.setAttribute('visibility', 'hidden'); tip.style.opacity = 0; };
  box.addEventListener('pointermove', move); box.addEventListener('pointerdown', move); box.addEventListener('pointerleave', leave);
})();

/* ================= GO ================= */

let sizeW = 0, sizeH = 0;
function relayout() { // phones change their height as the address bar hides: that alone is no reason to jump
  const w = document.documentElement.clientWidth, h = window.innerHeight;
  if (w !== sizeW || Math.abs(h - sizeH) > 140) { sizeW = w; sizeH = h; size(); }
  measure();
}
window.addEventListener('resize', relayout);
new ResizeObserver(() => measure()).observe(main);
document.fonts?.ready.then(measure);
relayout();
if (location.hash) go(location.hash.slice(1), false);
requestAnimationFrame(t => { last = t; tick(t); });
if (query.get('still') === '1') { stillsOn = true; still(road(window.scrollY)); } else start();
