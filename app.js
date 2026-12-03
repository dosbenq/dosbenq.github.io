/* app.js: the drive. Builds the route from the stop pins, moves the car (a
   plane over the ocean) with scroll, blends the sky from dawn to sunrise,
   draws the city maps and keeps the HUD in sync. */
'use strict';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = t => t * t * (3 - 2 * t);

/* ============ SKY THEMES ============ */
// sx/sy: sun position as fractions of the viewport; kx/ky: how wide and tall its glow is drawn
// (1 = a round glow); sun: its opacity; stars: their opacity; mid: an optional middle colour.
// Cream text sits on dawn, dusk and night, so their lower colours stay deep (cream needs a
// background under ~12% luminance to pass AA); the sun glow carries the warmth, parked where
// that stop has no text. Dawn is cool blue-violet to rose with a wide, pale horizon glow;
// dusk is deep indigo to ember with a compact red sun, so the two never read alike.
// `narrow` overrides apply at <= 860px, where text fills the width, so the glow is kept
// faint and low.
const SKIES = {
  dawn:    { label: 'Dawn',        top: '#2e3b8c', mid: '#5a3f86', bottom: '#783d5a', core: '#ffecc8', glow: '#ff9f86', sx: .70, sy: 1.04, kx: 1.5, ky: .6,  sun: .95, stars: .2,  narrow: { sx: .5, sy: 1.1, sun: .6 } },
  day:     { label: 'Midday',      top: '#6fa8dc', bottom: '#dcebf5', core: '#fffbe6', glow: '#ffe7a3', sx: .84, sy: .12, kx: 1, ky: 1, sun: .90, stars: 0 },
  golden:  { label: 'Golden hour', top: '#e9a964', bottom: '#f8e2bf', core: '#fff1c9', glow: '#ffb35c', sx: .86, sy: .62, kx: 1, ky: 1, sun: .90, stars: 0 },
  dusk:    { label: 'Dusk',        top: '#10163a', bottom: '#702a26', core: '#ffc48a', glow: '#ff5a3c', sx: .86, sy: 1.0,  kx: .85, ky: .85, sun: .9, stars: .4,  narrow: { sx: .8, sy: 1.06, sun: .5 } },
  night:   { label: 'Night',       top: '#070c18', bottom: '#16223d', core: '#f2f4ff', glow: '#8aa4d6', sx: .80, sy: .18, kx: 1, ky: 1, sun: .16, stars: 1 },
  sunrise: { label: 'Sunrise',     top: '#2b4a7a', bottom: '#f6b27a', core: '#fff1c2', glow: '#ff9a5a', sx: .50, sy: .98, kx: 1, ky: 1, sun: .95, stars: .1 },
};

/* ============ ROUTE + CAR + HUD + SKY ============ */
(function () {
  const drive = document.getElementById('drive');
  const svg = document.getElementById('route');
  const planned = document.getElementById('route-planned');
  const casing = document.getElementById('route-casing');
  const driven = document.getElementById('route-driven');
  const car = document.getElementById('car');
  const carShape = document.getElementById('car-shape');
  const planeShape = document.getElementById('plane-shape');
  const hud = document.querySelector('.hud-top');
  const hudDist = document.getElementById('hud-dist');
  const hudManeuver = document.getElementById('hud-maneuver');
  const hudArrow = document.getElementById('hud-arrow');
  const odo = document.getElementById('odo');
  const skyLabel = document.getElementById('sky-label');
  const horizon = document.getElementById('horizon-list');
  const sky = document.getElementById('sky');

  const allStops = [...document.querySelectorAll('.stop')];
  const hudStops = allStops.filter(s => !s.classList.contains('hero'));
  const flightIdx = allStops.findIndex(s => s.id === 'flight');
  const dukeIdx = allStops.findIndex(s => s.id === 'duke');
  let pts = [];          // pin centre per stop, in drive coordinates
  let bands = [];        // top/bottom of each stop, in drive coordinates
  let totalLen = 0;
  let shownLen = 0;
  let lastKey = '';

  function measure() {
    const box = drive.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    pts = allStops.map(stop => {
      const r = stop.querySelector('.stop__pin').getBoundingClientRect();
      return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top };
    });
    bands = allStops.map(stop => {
      const r = stop.getBoundingClientRect();
      const cs = getComputedStyle(stop);
      const top = r.top - box.top, bottom = r.bottom - box.top;
      // ct/cb: the box inside the section padding, where its text and panels live
      return { top, bottom, ct: top + parseFloat(cs.paddingTop), cb: bottom - parseFloat(cs.paddingBottom) };
    });
    // the sky changes only inside the text-free gap between two sections
    skyZones = skyRuns.map((run, j) => {
      if (!j) return null;
      let zs = bands[skyRuns[j - 1].last].cb + 6, ze = bands[run.first].ct - 6;
      if (ze - zs < 24) { const m = (zs + ze) / 2; zs = m - 12; ze = m + 12; }
      return { zs, ze, d: ze - zs };
    });
    layoutSky();
    const narrow = window.innerWidth <= 860;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const dy = b.y - a.y;
      let bendA = narrow ? (i % 2 ? 14 : -14) : 0;
      let bendB = -bendA;
      if (i === dukeIdx && i - 1 === flightIdx) { // the flight sweeps wide across the sky
        bendA = bendB = narrow ? 0 : box.width * 0.34;
      }
      d += ` C ${a.x + bendA} ${a.y + dy * 0.5} ${b.x + bendB} ${b.y - dy * 0.5} ${b.x} ${b.y}`;
    }
    [planned, casing, driven].forEach(p => p.setAttribute('d', d));
    totalLen = driven.getTotalLength();
    driven.style.strokeDasharray = casing.style.strokeDasharray = `${totalLen} ${totalLen}`;
    update(true);
  }

  // y along the path only increases, so binary search for the length at a given y
  function lengthAtY(y) {
    if (y <= pts[0].y) return 0;
    if (y >= pts[pts.length - 1].y) return totalLen;
    let lo = 0, hi = totalLen;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2;
      if (driven.getPointAtLength(mid).y < y) lo = mid; else hi = mid;
    }
    return lo;
  }

  const carY = () => window.innerHeight * 0.55 - drive.getBoundingClientRect().top;

  function fmtDist(px) {
    const m = Math.max(0, Math.round(px / 10) * 10); // 1px = 1m on this map
    return m >= 1000 ? `In ${(m / 1000).toFixed(1)} km` : `In ${m} m`;
  }
  function fmtYear(y) {
    const year = Math.floor(y);
    return `${MONTHS[Math.min(11, Math.floor((y - year) * 12))]} ${year}`;
  }

  /* --- sky: one full-viewport layer per run of stops that share a sky. The next
     layer is wiped in from below, and the wipe is confined to the text-free gap
     between two sections, so text on screen always sits on its own section's sky:
     cream text never meets the light sky, navy text never meets the dark one.
     A layer is two nested boxes: the outer one carries a soft-edged mask that never
     changes and slides down the screen with `transform`; the inner one holds the sky
     and slides back the same distance, so the sky itself stays put while the edge
     moves. Scrolling then only moves composited layers; no mask is repainted. Every
     layer but the first starts hidden, so a script error leaves the dawn sky. --- */
  const skyRuns = [];
  allStops.forEach((stop, i) => {
    const last = skyRuns[skyRuns.length - 1];
    if (last && last.key === stop.dataset.sky) last.last = i;
    else skyRuns.push({ key: stop.dataset.sky, first: i, last: i });
  });
  let skyZones = [];
  sky.textContent = '';
  skyRuns.forEach((run, j) => {
    const S = SKIES[run.key];
    run.el = document.createElement('div');
    run.el.className = 'sky__layer';
    run.in = document.createElement('div');
    run.in.className = 'sky__inner';
    run.in.style.background = `linear-gradient(${S.top}, ${S.mid ? S.mid + ' 55%, ' : ''}${S.bottom})`;
    const starsEl = document.createElement('div');
    starsEl.className = 'sky__stars';
    starsEl.style.opacity = S.stars;
    run.sun = document.createElement('div');
    run.sun.className = 'sky__sun';
    run.sun.style.setProperty('--sun-core', S.core);
    run.sun.style.setProperty('--sun-glow', S.glow);
    run.in.append(starsEl, run.sun);
    run.el.append(run.in);
    run.state = j ? 'hide' : 'base';
    if (j) run.el.style.display = 'none';
    sky.append(run.el);
  });

  const EASE = [[0, 0], [.25, .156], [.5, .5], [.75, .844], [1, 1]]; // smoothstep, as mask stops
  // Sizes and positions that follow the viewport (it changes height on its own when a phone's
  // address bar hides), so this runs from measure() and from every window resize.
  function layoutSky() {
    const W = window.innerWidth, H = window.innerHeight, narrow = W <= 860;
    skyRuns.forEach((run, j) => {
      const S = Object.assign({}, SKIES[run.key], narrow ? SKIES[run.key].narrow : null);
      const z = skyZones[j];
      run.in.style.height = H + 'px';
      if (z) {
        run.el.style.height = (H + z.d) + 'px'; // tall enough to still cover the screen when the edge sits above it
        run.el.style.setProperty('--wipe', 'linear-gradient(to bottom,' + EASE.map(([t, a]) => `rgba(0,0,0,${a}) ${(z.d * t).toFixed(1)}px`).join(',') + ')');
      }
      run.sun.style.transform = `translate(${S.sx * W}px, ${S.sy * H}px) translate(-50%, -50%) scale(${S.kx}, ${S.ky})`;
      run.sunY = S.sy * H;
      run.reach = .21 * Math.max(W, H) * S.ky; // how far the glow reaches above and below its centre
      run.sunOpacity = S.sun;
      run.shown = null;
    });
  }

  function paintSky() {
    if (!skyZones.length) return;
    const top = drive.getBoundingClientRect().top, H = window.innerHeight;
    let covered = 0; // topmost layer that already fills the whole viewport
    skyRuns.forEach((run, j) => { if (j && skyZones[j].ze + top <= 0) covered = j; });
    skyRuns.forEach((run, j) => {
      const z = skyZones[j];
      const edge = j ? Math.round(z.zs + top) : 0; // screen y where this layer starts to show through
      const state = j < covered ? 'hide' : j === covered ? 'base' : edge >= H ? 'hide' : 'wipe';
      if (state !== run.state) {
        run.state = state;
        run.el.style.display = state === 'hide' ? 'none' : '';
        run.el.classList.toggle('is-wipe', state === 'wipe');
        if (state !== 'wipe') { run.el.style.transform = run.in.style.transform = ''; run.edge = null; }
      }
      if (state === 'wipe' && edge !== run.edge) {
        run.edge = edge;
        run.el.style.transform = `translateY(${edge}px)`;
        run.in.style.transform = `translateY(${-edge}px)`;
      }
      // A sun's glow dims as the next sky's edge approaches it and comes in once its own edge
      // has gone past, so the edge never cuts through a glow and smears it.
      let k = 1;
      if (j) k *= smooth(clamp((run.sunY - edge) / Math.min(run.reach, run.sunY + z.d)));
      if (j < skyRuns.length - 1) k *= 1 - smooth(clamp((run.sunY + run.reach - (skyZones[j + 1].zs + top)) / (1.25 * run.reach)));
      const op = (run.sunOpacity * k).toFixed(2);
      if (op !== run.shown) { run.shown = op; run.sun.style.opacity = op; }
    });
    // the HUD names the sky of the section at the 30% line, switching mid-gap
    const y = H * 0.3 - top;
    let cur = 0;
    skyRuns.forEach((run, j) => { if (j && (skyZones[j].zs + skyZones[j].ze) / 2 <= y) cur = j; });
    skyLabel.textContent = SKIES[skyRuns[cur].key].label;
  }

  function updateHud(y) {
    const pos = clamp(y, pts[0].y, pts[pts.length - 1].y);
    let nextIdx = -1;
    allStops.forEach((stop, i) => {
      const reached = pos >= pts[i].y - 2;
      stop.classList.toggle('is-reached', reached);
      if (!reached && nextIdx === -1 && i > 0) nextIdx = i;
    });

    let year = parseFloat(allStops[0].dataset.year);
    for (let i = 1; i < pts.length; i++) {
      if (pos <= pts[i].y) {
        const a = parseFloat(allStops[i - 1].dataset.year), b = parseFloat(allStops[i].dataset.year);
        year = a + (b - a) * (pos - pts[i - 1].y) / Math.max(1, pts[i].y - pts[i - 1].y);
        break;
      }
      year = parseFloat(allStops[i].dataset.year);
    }
    odo.textContent = fmtYear(year);

    const key = nextIdx + ':' + Math.round((nextIdx > -1 ? pts[nextIdx].y - pos : 0) / 50);
    if (key === lastKey) return;
    lastKey = key;

    if (nextIdx === -1) {
      hud.classList.add('is-arrived');
      hudDist.textContent = 'Arrived';
      hudManeuver.textContent = 'You have arrived';
      hudArrow.style.transform = 'rotate(0deg)';
      horizon.innerHTML = '<li>Nothing ahead</li>';
      return;
    }
    hud.classList.remove('is-arrived');
    const next = allStops[nextIdx];
    hudDist.textContent = pos <= pts[0].y + 2 && nextIdx === 1 ? 'Start · ' + fmtDist(pts[1].y - pos).toLowerCase() : fmtDist(pts[nextIdx].y - pos);
    const maneuverText = (window.innerWidth <= 560 && next.dataset.maneuverShort) || next.dataset.maneuver;
    if (hudManeuver.textContent !== maneuverText) hudManeuver.textContent = maneuverText; // a live region: only touch it when the stop changes
    const dx = pts[nextIdx].x - pts[nextIdx - 1].x;
    hudArrow.style.transform = `rotate(${Math.abs(dx) < 20 ? 0 : dx > 0 ? 40 : -40}deg)`;

    horizon.innerHTML = hudStops
      .filter(s => !s.classList.contains('is-reached'))
      .slice(1, 3) // the next stop is already in the banner
      .map(s => `<li>${s.dataset.short} <span>${fmtDist(pts[allStops.indexOf(s)].y - pos).replace('In ', '')}</span></li>`)
      .join('') || '<li>Nothing after this</li>'; // the banner already names the final stop
  }

  function draw(len) {
    const off = String(totalLen - len);
    driven.style.strokeDashoffset = off;
    casing.style.strokeDashoffset = off;
    const p = driven.getPointAtLength(len);
    const q = driven.getPointAtLength(Math.min(totalLen, len + 2));
    const angle = len >= totalLen ? 0 : Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI + 90;
    const flying = flightIdx > -1 && p.y > pts[flightIdx].y + 4 && p.y < pts[dukeIdx].y - 24;
    planeShape.setAttribute('display', flying ? 'inline' : 'none');
    carShape.setAttribute('display', flying ? 'none' : 'inline');
    const planeScale = window.innerWidth <= 860 ? 1.1 : 1.5;
    car.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${angle}) scale(${flying ? planeScale : 1})`);
  }

  let raf = 0;
  function update(snap) {
    if (!pts.length) return;
    const y = carY();
    const target = lengthAtY(y);
    if (snap || reduceMotion) shownLen = target;
    else shownLen += (target - shownLen) * 0.18;
    draw(shownLen);
    updateHud(y);
    paintSky();
    if (!snap && !reduceMotion && Math.abs(target - shownLen) > 0.5) raf = requestAnimationFrame(() => update(false));
    else raf = 0;
  }

  window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => update(false)); }, { passive: true });
  window.addEventListener('resize', () => { layoutSky(); update(true); });
  new ResizeObserver(() => measure()).observe(drive);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  measure();
})();

/* ============ CITY MAPS ============ */
(function () {
  const rng = seed => () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };

  let avoid = [];   // content boxes in the current region, so labels never sit under text
  function label(ctx, text, x, y, size, color, angle = 0) {
    if (window.innerWidth <= 860) return;
    ctx.font = `600 ${size}px "Overpass Mono", ui-monospace, monospace`;
    const len = ctx.measureText(text).width + text.length * size * 0.25;
    const w = angle ? size : len, h = angle ? len : size;
    const box = { l: x - 12, t: y - h - 12, r: x + w + 12, b: y + 12 };
    if (avoid.some(a => box.l < a.r && box.r > a.l && box.t < a.b && box.b > a.t)) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.font = `600 ${size}px "Overpass Mono", ui-monospace, monospace`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(size * 0.25)}px`;
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  // a jittered street grid, rotated, with random gaps so it reads as a city
  function streets(ctx, w, h, r, color, step, angle) {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(angle);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    const span = Math.max(w, h) * 1.2;
    for (let dir = 0; dir < 2; dir++) {
      for (let s = -span / 2; s < span / 2; s += step * (0.6 + r() * 0.8)) {
        ctx.beginPath();
        let t = -span / 2;
        while (t < span / 2) {
          const len = 40 + r() * 220;
          if (r() > 0.25) {
            const wob = (r() - 0.5) * 6;
            if (dir) { ctx.moveTo(s, t); ctx.lineTo(s + wob, t + len); }
            else { ctx.moveTo(t, s); ctx.lineTo(t + len, s + wob); }
          }
          t += len + r() * 30;
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function ring(ctx, cx, cy, rx, ry, color, width, wobble, phase) {
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.04) {
      const k = 1 + wobble * Math.sin(3 * a + phase) + wobble * 0.5 * Math.sin(7 * a + phase * 2);
      const x = cx + Math.cos(a) * rx * k, y = cy + Math.sin(a) * ry * k;
      a === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function river(ctx, pts, color, width) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // A filled blob (lake, forest) that never sits behind text. If its spot
  // collides with a content box it slides to the nearest clear spot, then
  // shrinks, and is skipped if nothing fits. Returns where it landed (so the
  // caller can label it) or null.
  let mapSize = { w: 0, h: 0 };
  let placed = [];  // blobs already drawn in this region, so moved ones don't pile up
  function blob(ctx, cx, cy, rad, color, r) {
    // always consume the same random numbers, so skipping one never reshapes the rest of the map
    const f = [];
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.3) f.push(0.75 + r() * 0.4);
    const PAD = 16, cw = mapSize.w, ch = mapSize.h;
    // On phones the text spans the full width, so a blob has nowhere to dodge to: there the
    // maps stay faint (a blob is 7-25% opacity) and blobs only keep clear of each other.
    const dodge = window.innerWidth > 860;
    const hits = (x, y, k) => {
      const l = x - rad * k * 1.15 - PAD, rt = x + rad * k * 1.15 + PAD, t = y - rad * k * 0.92 - PAD, b = y + rad * k * 0.92 + PAD;
      return avoid.some(a => (dodge || a.band) && l < a.r && rt > a.l && t < a.b && b > a.t)
        || placed.some(p => l < p.r && rt > p.l && t < p.b && b > p.t);
    };
    let spot = null;
    const reach = Math.max(120, Math.min(cw, ch) * 0.3);
    for (const k of [1, 0.75, 0.55]) {
      for (let d = 0; d <= reach && !spot; d += 16) {
        const steps = d ? 16 : 1;
        for (let i = 0; i < steps; i++) {
          const x = cx + Math.cos(i / steps * Math.PI * 2) * d, y = cy + Math.sin(i / steps * Math.PI * 2) * d;
          if (x < 0 || x > cw || y < 0 || y > ch || hits(x, y, k)) continue;
          spot = { x, y, k };
          break;
        }
      }
      if (spot) break;
    }
    if (!spot) return null;
    const R = rad * spot.k;
    ctx.beginPath();
    f.forEach((v, i) => {
      const a = i * 0.3;
      const x = spot.x + Math.cos(a) * R * v, y = spot.y + Math.sin(a) * R * v * 0.8;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    placed.push({ l: spot.x - R * 1.15, r: spot.x + R * 1.15, t: spot.y - R * 0.92, b: spot.y + R * 0.92 });
    return { x: spot.x, y: spot.y, rad: R };
  }

  const LIGHT = a => `rgba(236,229,211,${a})`;
  const DARK = a => `rgba(22,33,58,${a})`;
  const WATER = a => `rgba(120,175,230,${a})`;

  const CITIES = {
    delhi(ctx, w, h) {
      const r = rng(28);
      streets(ctx, w, h, r, LIGHT(0.05), 70, 0.12);
      const cx = w * 0.6, cy = h * 0.5;
      [0.18, 0.34, 0.55].forEach((k, i) => ring(ctx, cx, cy, w * k, h * k * 0.9, LIGHT(0.13), 3 - i * 0.5, 0.05, i));
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2 + 0.2;
        river(ctx, [[cx + Math.cos(a) * w * 0.05, cy + Math.sin(a) * h * 0.05], [cx + Math.cos(a) * w * 0.8, cy + Math.sin(a) * h * 0.8]], LIGHT(0.08), 2);
      }
      const yam = [];
      for (let y = -20; y <= h + 20; y += 20) yam.push([w * 0.9 + Math.sin(y / 260) * 50 + Math.sin(y / 90) * 10, y]);
      river(ctx, yam, WATER(0.16), 38);
      label(ctx, 'NEW DELHI', w * 0.62, h * 0.08 + 40, 26, LIGHT(0.28));
      label(ctx, '28.61°N 77.21°E', w * 0.62, h * 0.08 + 66, 13, LIGHT(0.28));
      label(ctx, 'YAMUNA', w * 0.9 - 24, h * 0.35, 12, LIGHT(0.3), Math.PI / 2);
      label(ctx, 'RING ROAD', cx + w * 0.18 + 10, cy - 20, 11, LIGHT(0.25));
    },
    bengaluru(ctx, w, h) {
      const r = rng(12);
      streets(ctx, w, h, r, DARK(0.06), 60, -0.3);
      const cx = w * 0.45, cy = h * 0.5;
      ring(ctx, cx, cy, w * 0.46, h * 0.44, DARK(0.16), 4, 0.06, 1.7);
      ring(ctx, cx, cy, w * 0.2, h * 0.2, DARK(0.12), 2.5, 0.08, 0.4);
      [['ULSOOR LAKE', 0.55, 0.38, 50], ['HEBBAL LAKE', 0.35, 0.1, 60], ['BELLANDUR LAKE', 0.78, 0.72, 90], ['SANKEY TANK', 0.22, 0.6, 40]].forEach(([n, x, y, s]) => {
        const b = blob(ctx, w * x, h * y, s, WATER(0.25), r);
        if (b) label(ctx, n, b.x - b.rad, b.y + b.rad + 18, 11, DARK(0.35));
      });
      label(ctx, 'BENGALURU', w * 0.06, h * 0.04 + 40, 26, DARK(0.3));
      label(ctx, '12.97°N 77.59°E', w * 0.06, h * 0.04 + 66, 13, DARK(0.3));
      label(ctx, 'OUTER RING ROAD', cx + w * 0.3, cy - h * 0.36, 11, DARK(0.3));
    },
    ocean(ctx, w, h) {
      const r = rng(7);
      ctx.strokeStyle = LIGHT(0.08);
      ctx.lineWidth = 1;
      for (let y = 80; y < h; y += 180) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      for (let i = -2; i < 12; i++) {
        ctx.beginPath();
        for (let y = 0; y <= h; y += 20) { const x = w * (i / 10) + Math.sin(y / h * Math.PI) * 60; y ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
      }
      ctx.strokeStyle = LIGHT(0.1);
      for (let i = 0; i < 160; i++) {
        const x = r() * w, y = r() * h;
        ctx.beginPath(); ctx.arc(x, y, 8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      }
      label(ctx, 'ARABIAN SEA · ATLANTIC', w * 0.06, h * 0.55, 14, LIGHT(0.25));
      label(ctx, 'BLR → RDU · 14,000 KM · 35,000 FT', w * 0.06, h * 0.55 + 24, 12, LIGHT(0.25));
    },
    durham(ctx, w, h) {
      const r = rng(35);
      [[0.12, 0.2, 160], [0.08, 0.35, 120], [0.2, 0.55, 140], [0.9, 0.8, 130]].forEach(([x, y, s]) => blob(ctx, w * x, h * y, s, 'rgba(105,213,174,0.07)', r));
      streets(ctx, w, h, r, LIGHT(0.05), 64, -0.35);
      const eno = [];
      for (let x = -20; x <= w + 20; x += 20) eno.push([x, h * 0.04 + Math.sin(x / 140) * 26 + Math.sin(x / 60) * 6]);
      river(ctx, eno, WATER(0.16), 14);
      river(ctx, [[0, h * 0.3], [w * 0.4, h * 0.22], [w, h * 0.12]], LIGHT(0.14), 5);
      river(ctx, [[w * 0.05, h], [w * 0.35, h * 0.6], [w * 0.62, h * 0.18], [w * 0.7, 0]], LIGHT(0.12), 4);
      label(ctx, 'DURHAM, NC', w * 0.06, h * 0.04 + 90, 26, LIGHT(0.28));
      label(ctx, '35.99°N 78.90°W', w * 0.06, h * 0.04 + 116, 13, LIGHT(0.28));
      label(ctx, 'ENO RIVER', w * 0.3, h * 0.04 - 18 + 40, 11, LIGHT(0.3));
      label(ctx, 'DUKE FOREST', w * 0.06, h * 0.2 + 4, 11, LIGHT(0.3));
      label(ctx, 'I-85', w * 0.8, h * 0.15 - 10, 12, LIGHT(0.3));
      label(ctx, 'DURHAM FWY', w * 0.36, h * 0.5, 11, LIGHT(0.25), -1.1);
    },
  };

  const regions = [...document.querySelectorAll('.region')];
  const painted = new Map(); // region -> the size (and pixel ratio) its canvas was last drawn for
  function paint() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const narrow = window.innerWidth <= 860;
    regions.forEach(region => {
      const canvas = region.querySelector('.region__map');
      const draw = CITIES[region.dataset.city];
      if (!canvas || !draw) return;
      const cw = region.clientWidth, ch = region.clientHeight;
      const key = `${cw}x${ch}@${dpr}${narrow ? 'n' : ''}`;
      if (painted.get(region) === key) return; // width or height unchanged: nothing to redraw
      painted.set(region, key);
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      const ctx = canvas.getContext('2d');
      const rb = region.getBoundingClientRect();
      avoid = [...region.querySelectorAll('.stop__body > *, .hero__copy > *, .filmcard, .newlane__inner, .dest, .shot')].map(el => {
        const r = el.getBoundingClientRect();
        // The destination sits on the light sunrise sky, where a dark map blob reads as a grey
        // patch beside the panel: keep the whole band clear.
        if (el.classList.contains('dest')) return { l: 0, t: r.top - rb.top, r: cw, b: r.bottom - rb.top, band: true };
        return { l: r.left - rb.left, t: r.top - rb.top, r: r.right - rb.left, b: r.bottom - rb.top };
      });
      placed = [];
      mapSize = { w: cw, h: ch };
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      draw(ctx, cw, ch);
    });
  }
  // A region can change height without the window changing width (a short-window media query
  // reflows the hero, fonts finish loading), so watch the regions as well as the window. Neither
  // fires on scroll, and paint() skips any region whose size is unchanged.
  let t = 0;
  const later = () => { clearTimeout(t); t = setTimeout(paint, 200); };
  window.addEventListener('resize', later);
  if ('ResizeObserver' in window) { const ro = new ResizeObserver(later); regions.forEach(r => ro.observe(r)); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { painted.clear(); paint(); });
  paint();
})();

/* ============ EXPRESS LANE ============ */
(function () {
  const dialog = document.getElementById('express');
  if (!dialog || !dialog.showModal) return;
  document.querySelectorAll('[data-express]').forEach(b => b.addEventListener('click', () => dialog.showModal()));
  dialog.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
})();

/* ============ FILM ============ */
(function () {
  const dialog = document.getElementById('film');
  const video = document.getElementById('film-video');
  if (!dialog || !dialog.showModal) return;
  document.querySelectorAll('[data-film]').forEach(b => b.addEventListener('click', () => {
    dialog.showModal();
    video.play().catch(() => {});
  }));
  dialog.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => video.pause());
})();

/* ============ TRAFFIC SIGN INFORMATION DEMO ============ */
(function () {
  const road = document.getElementById('tsi-road');
  if (!road) return;
  const camBtn = document.getElementById('tsi-camera');
  const featBtn = document.getElementById('tsi-feature');
  const pct = document.getElementById('tsi-pct');
  const caption = document.getElementById('tsi-caption');
  const limits = [50, 80, 30, 60, 80, 50, 70, 30, 90, 60, 50, 80, 60, 30, 70, 50, 90, 60, 80, 50];
  const missingBefore = new Set([2, 7, 11, 14, 18]); // 15 of 20 known = 75%
  const missingAfter = new Set([14]);                // 19 of 20 known = 95%
  road.innerHTML = limits.map(l => `<span class="tsi__sign">${l}</span>`).join('');
  const signs = [...road.children];
  let camera = true, after = true;

  function render() {
    camBtn.setAttribute('aria-pressed', String(camera));
    camBtn.querySelector('b').textContent = camera ? 'ON' : 'OFF';
    featBtn.setAttribute('aria-pressed', String(after));
    featBtn.querySelector('b').textContent = after ? 'ON' : 'OFF';
    const missing = camera ? new Set() : (after ? missingAfter : missingBefore);
    signs.forEach((s, i) => s.classList.toggle('is-unknown', missing.has(i)));
    pct.textContent = Math.round(((20 - missing.size) / 20) * 100) + '%';
    caption.textContent = camera
      ? 'known · the camera sees them all'
      : after
        ? 'known from map data, with my feature'
        : 'known from map data alone';
  }
  // Once, when the demo comes into view: the camera goes blind (75% known),
  // then my feature fills the gaps (95%). Any click hands control to the visitor.
  let timers = [];
  const takeOver = () => { timers.forEach(clearTimeout); timers = []; };
  camBtn.addEventListener('click', () => { takeOver(); camera = !camera; render(); });
  featBtn.addEventListener('click', () => { takeOver(); after = !after; render(); });
  if (reduceMotion || !('IntersectionObserver' in window)) {
    camera = false;
  } else {
    const io = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      io.disconnect();
      timers.push(setTimeout(() => { camera = false; after = false; render(); }, 900));
      timers.push(setTimeout(() => { after = true; render(); }, 2600));
    }, { threshold: 0.6 });
    io.observe(road);
  }
  render();
})();

/* ============ GAUGE + COUNTERS (final values are in the HTML; these replay them) ============ */
(function () {
  const ARC = 157; // half-circle of radius 50
  const setGauge = (g, v) => {
    g.querySelector('.gauge__fill').style.strokeDashoffset = String(ARC * (1 - v / 50));
    g.querySelector('.gauge__val').textContent = Math.round(v);
  };
  const run = (from, to, onTick) => {
    if (reduceMotion) { onTick(to); return; }
    const start = performance.now(), dur = 1400;
    const tick = now => {
      const t = Math.min(1, (now - start) / dur);
      onTick(from + (to - from) * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target;
      io.unobserve(el);
      const from = +el.dataset.from, to = +el.dataset.to;
      if (el.classList.contains('gauge')) run(from, to, v => setGauge(el, v));
      else run(from, to, v => { el.textContent = Math.round(v); });
    });
  }, { threshold: 0.6 });
  document.querySelectorAll('.gauge, .count').forEach(el => io.observe(el));
})();

/* ============ COPY EMAIL ============ */
(function () {
  const btn = document.getElementById('copy-email');
  const email = document.getElementById('email');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const text = email.textContent.trim();
    const done = () => { btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = 'Copy email'; }, 1800); };
    const fallback = () => {
      const range = document.createRange();
      range.selectNodeContents(email);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      btn.textContent = 'Selected: press Ctrl+C';
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  });
})();

/* ============ TEASER: no autoplaying loop for visitors who asked for less motion ============ */
(function () {
  const teaser = document.querySelector('.filmcard__teaser');
  if (!teaser || !reduceMotion) return;
  teaser.removeAttribute('autoplay');
  teaser.pause();
})();

/* ============ SKIP LINK ============ */
(function () {
  const link = document.querySelector('.skip-link');
  const main = document.getElementById('drive');
  if (!link || !main) return;
  // <main> is focusable only while the skip link is moving focus into it. A permanent tabindex made
  // "click a paragraph, press Tab" jump back to the first link in main and scroll to the top.
  const release = () => {
    main.removeAttribute('tabindex');
    main.removeEventListener('blur', release);
    document.removeEventListener('pointerdown', release, true);
  };
  link.addEventListener('click', () => {
    main.setAttribute('tabindex', '-1');
    main.addEventListener('blur', release);
    document.addEventListener('pointerdown', release, true);
    main.focus({ preventScroll: true });
  });
})();
