/* The drawings on the page: plain SVG, redrawn at the width they are given so the type never scales. */
export const RACE = '#d4321d', OWNER = '#2673c4', INK = '#16202a', DIM = '#55616c', GRID = '#ddd8cb';
export const FACTORY = ['#d4321d', '#2673c4', '#1f8a50', '#eeb01c'];
export const MARKETS = ['Small, early peak', 'Small, late peak', 'Medium, early peak', 'Medium, late peak', 'Large, early peak', 'Large, late peak'];
export const usd = n => { const a = Math.abs(n), s = n < 0 && Math.round(a / 1000) ? '−' : ''; if (a < 500) return '$0'; return a >= 999500 ? `${s}$${(a / 1e6).toFixed(2)}m` : `${s}$${Math.round(a / 1000)}k`; };
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" fill="${o.c || INK}" font-size="${o.s || 15}" font-weight="${o.w || 500}" text-anchor="${o.a || 'start'}">${esc(s)}</text>`;
const svg = (w, h, label, body) => `<svg viewBox="0 0 ${w} ${h}" height="${h}" role="img" aria-label="${esc(label)}">${body}</svg>`;

/** Draw now and again whenever the box changes width. */
export function fit(el, draw) {
  let was = 0; const go = () => { const w = Math.round(el.clientWidth - parseFloat(getComputedStyle(el).paddingLeft) * 2); if (w > 40 && w !== was) { was = w; draw(el, w); } };
  new ResizeObserver(go).observe(el); go();
}

export function gap(el, w, { race, owner, best }) {
  const small = w < 620, row = small ? 66 : 50, top = 58, L = small ? 0 : 176, R = small ? 0 : 128, h = top + row * race.length + 26, x = v => L + 12 + (v + 200000) / 950000 * (w - L - R - 24);
  let b = '';
  const key = [[RACE, 'Four rivals'], [OWNER, 'One owner'], [null, small ? 'Best plan' : 'Best plan, with hindsight']]; let kx = L;
  for (const [c, name] of key) { b += c ? `<circle cx="${kx + 8}" cy="13" r="8" fill="${c}"/>` : `<path d="M${kx + 8} 3v20" stroke="${INK}" stroke-width="3"/>`; b += txt(kx + 22, 18, name, { w: 700 }); kx += 22 + name.length * 8.2 + 20; }
  for (const v of [-200, 0, 200, 400, 600]) { const X = x(v * 1000); b += `<path d="M${X} ${top - 8}V${h - 24}" stroke="${v ? GRID : '#8b949a'}" stroke-width="${v ? 1 : 2}"/>` + txt(X, h - 4, usd(v * 1000), { a: v === -200 ? 'start' : 'middle', c: DIM, s: 14 }); }
  if (!small) b += txt(w, top - 18, 'Lost to rivalry', { a: 'end', w: 700, c: DIM });
  race.forEach((v, i) => {
    const y = top + row * (i + .5) + (small ? 12 : 0), o = owner[i], less = usd(o - v);
    b += `<g><title>${MARKETS[i]}: rivals ${usd(v)}, one owner ${usd(o)}, best plan ${usd(best[i])}</title><rect x="0" y="${y - row / 2}" width="${w}" height="${row}" fill="transparent"/>`;
    if (small) b += `<rect x="0" y="${y - 33}" width="${w}" height="20" fill="#fffdf7"/>` + txt(0, y - 18, MARKETS[i], { w: 700 }) + txt(w, y - 18, `${less} lost`, { a: 'end', w: 700, c: DIM }); else b += txt(0, y + 5, MARKETS[i], { w: 700, s: 16 }) + txt(w, y + 6, less, { a: 'end', w: 800, s: 18 });
    b += `<path d="M${x(v)} ${y}H${x(o)}" stroke="#c9c2b2" stroke-width="6"/><path d="M${x(best[i])} ${y - 11}v22" stroke="${INK}" stroke-width="3"/><circle cx="${x(v)}" cy="${y}" r="9" fill="${RACE}" stroke="#fffdf7" stroke-width="2"/><circle cx="${x(o)}" cy="${y}" r="9" fill="${OWNER}" stroke="#fffdf7" stroke-width="2"/></g>`;
  });
  el.innerHTML = svg(w, h, 'Average profit per factory in six markets. ' + race.map((v, i) => `${MARKETS[i]}: rivals ${usd(v)}, one owner ${usd(owner[i])}, best plan ${usd(best[i])}`).join('. '), b);
}

export function owned(el, w, { race, owner }) {
  const h = 320, L = 30, R = 12, T = 50, B = 34, x = i => L + i * 10 / 180 * (w - L - R), y = v => h - B - v / 12 * (h - T - B), step = a => a.map((v, i) => `${i ? 'H' + x(i) + 'V' : 'M' + x(0) + ' '}${y(v)}`).join('') + `H${x(18)}`;
  let b = txt(0, 16, 'Machines owned or on order, per factory', { w: 700 });
  for (const v of [0, 4, 8, 12]) b += `<path d="M${L} ${y(v)}H${w - R}" stroke="${v ? GRID : '#8b949a'}"/>` + txt(L - 8, y(v) + 5, v, { a: 'end', c: DIM, s: 14 });
  for (const d of [0, 60, 120, 180]) b += txt(x(d / 10), h - 8, `Day ${d}`, { a: d === 180 ? 'end' : d ? 'middle' : 'start', c: DIM, s: 14 });
  b += `<path d="${step(owner)}" fill="none" stroke="${OWNER}" stroke-width="3" stroke-linejoin="round"/><path d="${step(race)}" fill="none" stroke="${RACE}" stroke-width="3" stroke-linejoin="round"/>`;
  b += `<circle cx="${x(0)}" cy="${y(race[0])}" r="6" fill="${RACE}"/><circle cx="${x(0)}" cy="${y(owner[0])}" r="6" fill="${OWNER}"/>` + txt(x(9.4), y(11.5), 'Four rivals', { w: 700 }) + txt(x(11.2), y(5.4), 'One owner', { w: 700, a: 'end' });
  b += `<g class="hair" visibility="hidden"><path stroke="${INK}"/><circle r="5" fill="${RACE}"/><circle r="5" fill="${OWNER}"/></g><text class="read" x="0" y="37" font-size="15" fill="${DIM}" font-weight="600"></text><rect x="${L}" y="${T}" width="${w - L - R}" height="${h - T - B}" fill="transparent"/>`;
  el.innerHTML = svg(w, h, `Machines per factory over the season. Rivals start with ${race[0]} and peak at ${Math.max(...race)}. One owner starts with ${owner[0]} and peaks at ${Math.max(...owner)}.`, b);
  const s = el.firstChild, g = s.querySelector('.hair'), read = s.querySelector('.read'), rest = 'All factories start with 3.'; read.textContent = rest;
  s.onpointermove = e => { const k = s.getBoundingClientRect(), i = Math.max(0, Math.min(17, Math.floor((e.clientX - k.left - L) / (w - L - R) * 18))), X = x(i + .5); g.setAttribute('visibility', 'visible'); g.children[0].setAttribute('d', `M${X} ${T}V${h - B}`);[race, owner].forEach((a, q) => { g.children[q + 1].setAttribute('cx', X); g.children[q + 1].setAttribute('cy', y(a[i])); }); read.textContent = `Day ${i * 10}: rivals ${race[i].toFixed(1)}, one owner ${owner[i].toFixed(1)}`; };
  s.onpointerleave = () => { g.setAttribute('visibility', 'hidden'); read.textContent = rest; };
}

const robot = c => `<g fill="${c}"><path d="M5 32h24v6H5z"/><path d="M12 32V22h10v10z"/><path d="M14 23 9 9l5-2 6 15z"/><path d="m9 4 17 6-2 5L8 10z"/><path d="M22 11h7v8h-3v-4h-4z"/></g>`;
export function crowd(el, rows) {
  el.innerHTML = rows.map(([n, text, c]) => `<div><p style="flex:1 0 100%"><b>${n.toFixed(1)}</b>${text}</p>${Array.from({ length: Math.ceil(n) }, (_, i) => { const part = Math.min(1, n - i); return `<svg viewBox="0 0 34 40" aria-hidden="true"><svg width="${34 * part}" height="40" viewBox="0 0 ${34 * part} 40">${robot(c)}</svg></svg>`; }).join('')}</div>`).join('');
}

export function swap(el, s) {
  const cell = (v, t, c, r) => `<div class="cell ${c}"><small>Rivals ${r}</small><b>${usd(v * 1000)}</b><span>${t}</span></div>`;
  el.innerHTML = `<div class="h h--blank"></div><div class="h h--blank">Rivals hold back</div><div class="h h--blank">Rivals rush</div>
    <div class="h h--side">You hold back</div>${cell(s.HH, 'Everyone waits, everyone earns well.', '', 'hold back')}${cell(s.HR, 'They fill up on the buyers you left.', 'cell--worst', 'rush')}
    <div class="h h--side">You rush</div>${cell(s.RH, `You win big. Each rival is left with ${usd(s.RHothers * 1000)}.`, 'cell--best', 'hold back')}${cell(s.RR, 'Where four AIs actually end up.', 'cell--end', 'rush')}`;
}

export function bars(el, w, rows) {
  const small = w < 620, row = small ? 74 : 60, L = small ? 0 : 330, h = rows.length * row, max = Math.max(...rows.map(r => r.v)), x = v => v / max * (w - L - 84);
  el.innerHTML = svg(w, h, rows.map(r => `${r.name}: ${usd(r.v)}`).join('. '), rows.map((r, i) => { const y = i * row + (small ? 24 : 9), b = x(r.v); return txt(0, small ? y - 7 : y + 11, r.name, { w: 700, s: 16 }) + txt(0, small ? y + 45 : y + 30, r.sub, { c: DIM }) + `<path d="M${L} ${y}h${b - 4}q4 0 4 4v20q0 4-4 4h${4 - b}z" fill="${r.c}"/>` + txt(L + b + 10, y + 20, usd(r.v), { w: 800, s: 18 }); }).join(''));
}

/** Buyers against what the factories could make, over one season. pts: [{ day, buyers, make }] */
export function market(el, w, h, pts, { now = null, axis = true, legend = true } = {}) {
  const T = legend ? 20 : 6, B = axis ? 18 : 2, R = 4, top = Math.max(...pts.map(p => Math.max(p.buyers, p.make))) * 1.06, x = d => d / 180 * (w - R), y = v => h - B - v / top * (h - T - B);
  const area = `M0 ${y(0)}` + pts.map((p, i) => `${i ? '' : `L0 ${y(p.buyers)}`}L${x(p.day + 5)} ${y(p.buyers)}`).join('') + `L${x(180)} ${y(pts.at(-1).buyers)}V${y(0)}Z`, line = pts.map((p, i) => `${i ? `H${x(p.day)}V` : 'M0 '}${y(p.make)}`).join('') + `H${x(180)}`;
  const id = 'k' + Math.random().toString(36).slice(2, 8), draw = `<path d="${area}" fill="#efc88a"/><path d="${line}" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`;
  let b = `<g opacity="${now == null ? 1 : .32}">${draw}</g>`;
  if (now != null) b += `<clipPath id="${id}"><rect class="past" x="0" y="0" width="${x(now)}" height="${h}"/></clipPath><g clip-path="url(#${id})">${draw}</g><g class="now" transform="translate(${x(now)})"><path d="M0 ${T - 4}V${h - B}" stroke="${RACE}" stroke-width="3"/><circle cy="${T - 4}" r="6" fill="${RACE}"/></g>`;
  b += `<path d="M0 ${y(0)}H${w - R}" stroke="#8b949a"/>`;
  if (axis) for (const d of w < 330 ? [0, 90, 180] : [0, 60, 120, 180]) b += txt(x(d), h - 2, `Day ${d}`, { a: d === 180 ? 'end' : d ? 'middle' : 'start', c: DIM, s: 13, w: 600 });
  if (legend) b += `<rect x="0" y="2" width="13" height="10" fill="#efc88a"/>` + txt(18, 12, 'Buyers', { s: 13.5, w: 700 }) + `<path d="M74 8h16" stroke="${INK}" stroke-width="2.5"/>` + txt(95, 12, w < 360 ? 'Capacity' : 'What the four factories can make', { s: 13.5, w: 700 });
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${b}</svg>`;
  const past = el.querySelector('.past'), mark = el.querySelector('.now');
  return d => { past?.setAttribute('width', x(d)); mark?.setAttribute('transform', `translate(${x(d)})`); };
}

export function orders(el, vals, c) {
  const w = 300, h = 54, max = Math.max(20, ...vals), bw = w / 18;
  el.innerHTML = `<svg class="orders" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Orders every 10 days so far: ${vals.join(', ')}">` + Array.from({ length: 18 }, (_, i) => { const v = vals[i], b = v == null ? 2 : Math.max(2, v / max * (h - 2)); return `<rect x="${i * bw + 1}" y="${h - b}" width="${bw - 2}" height="${b}" fill="${v == null ? GRID : i === vals.length - 1 ? c : INK}" opacity="${v == null || i === vals.length - 1 ? 1 : .55}"/>`; }).join('') + '</svg>';
}
