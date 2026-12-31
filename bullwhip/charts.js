/* Small SVG charts, drawn to the width they are given. All numbers come from this folder's data. */
export const usd = v => '$' + (v >= 1000 ? Math.round(v).toLocaleString('en-US') : v % 1 ? v.toFixed(2) : v);
export const INK = { you: 'var(--you)', haiku: 'var(--haiku)', sonnet: 'var(--sonnet)', opus: 'var(--opus)', crowd: 'var(--crowd)' };
export const NAME = { haiku: 'Haiku', sonnet: 'Sonnet', opus: 'Opus' };

/** Side-step dots that would overlap: returns a vertical offset for each x. */
export function swarm(xs, d) {
  const put = [], out = new Array(xs.length);
  xs.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]).forEach(([x, i]) => {
    for (let k = 0; ; k++) { const y = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * d * .5; if (put.every(p => (p[0] - x) ** 2 + (p[1] - y) ** 2 >= d * d * .98)) { put.push([x, y]); out[i] = y; return; } }
  });
  return out;
}

/** Every AI team as a dot, one row per model and desk, on a log scale of dollars. */
export function costChart(w, sum) {
  const slim = w < 700, L = slim ? 0 : 196, R = slim ? 66 : 92, lo = Math.log10(150), hi = Math.log10(16000), X = v => L + 8 + (Math.log10(v) - lo) / (hi - lo) * (w - L - R - 16);
  const r = slim ? 6 : 7, rows = sum.groups.map(g => { const xs = g.games.map(o => X(o.cost)), ys = swarm(xs, r * 2 + 2); return { g, xs, ys, h: Math.max(slim ? 40 : 50, Math.max(...ys.map(Math.abs)) * 2 + r * 2 + 16) + (slim ? 24 : 0) }; });
  let y = 48, s = ''; const H = y + rows.reduce((a, o) => a + o.h, 0) + 34;
  for (const v of slim ? [200, 1000, 10000] : [200, 500, 1000, 2000, 5000, 10000]) s += `<line class="grid" x1="${X(v)}" x2="${X(v)}" y1="42" y2="${H - 30}"/><text x="${X(v)}" y="${H - 10}" text-anchor="middle">${usd(v)}</text>`;
  const ref = (v, t, anchor, dx) => `<line class="ref" x1="${X(v)}" x2="${X(v)}" y1="26" y2="${H - 30}"/><text class="strong" x="${X(v) + dx}" y="16" text-anchor="${anchor}">${t}</text>`;
  s += ref(sum.bestTeam, `${slim ? 'Best' : 'Best rule'} ${usd(sum.bestTeam)}`, 'start', slim ? -12 : -6) + ref(sum.paper.cost, `${slim ? 'Students' : '1989 students'} ${usd(sum.paper.cost)}`, 'middle', slim ? 10 : 0);
  s += `<text class="strong" x="${w}" y="16" text-anchor="end">Mean</text>`;
  for (const { g, xs, ys, h } of rows) {
    const cy = y + (slim ? 24 : 0) + (h - (slim ? 24 : 0)) / 2, label = NAME[g.model] + (g.tally ? ', with the line' : '');
    s += `<line class="grid" x1="0" x2="${w}" y1="${y}" y2="${y}"/><text class="strong" x="0" y="${slim ? y + 20 : cy + 6}" style="font-size:17px">${label}</text><text class="big" x="${w}" y="${cy + 6}" text-anchor="end">${usd(Math.round(g.mean))}</text><rect data-row="${sum.groups.indexOf(g)}" x="${L}" y="${y}" width="${w - L - R}" height="${h}" fill="transparent" class="hit" />`;
    g.games.forEach((o, i) => { s += `<g class="hit" tabindex="0" role="button" data-team="${o.id}" data-tip="${label}, team ${i + 1}: ${usd(o.cost)}. Biggest brewery order ${o.peak}." aria-label="Watch ${label}, team ${i + 1}, ${usd(o.cost)}"><circle r="${r + 4}" cx="${xs[i]}" cy="${cy + ys[i]}" fill="transparent"/><circle class="dot" r="${g.tally ? r - 1.5 : r}" cx="${xs[i]}" cy="${cy + ys[i]}" fill="${g.tally ? 'var(--paper)' : INK[g.model]}" stroke="${g.tally ? INK[g.model] : 'var(--paper)'}" stroke-width="${g.tally ? 3 : 1.5}"/></g>`; });
    y += h;
  }
  return `<svg viewBox="0 0 ${w} ${H}" role="group" aria-label="Cost of each team’s 36 week season">${s}</svg>`;
}

/** Share of the crates on order that each kind of player counted. */
export function countChart(w, sum) {
  const rows = [['1989 students', sum.paper.beta, 'var(--ink)', false], ...sum.groups.filter(g => !g.tally || g.model === 'haiku').map(g => [NAME[g.model] + (g.tally ? ', with the line' : ''), g.beta, INK[g.model], g.tally])];
  const H = rows.length * 58 + 8, R = 58, X = v => v * (w - R); let s = '';
  rows.forEach(([n, v, c, hollow], i) => { const y = i * 58, x = X(v); s += `<text class="strong" x="0" y="${y + 18}" style="font-size:17px">${n}</text><rect x="0" y="${y + 27}" width="${X(1)}" height="16" rx="3" fill="var(--soft)"/><path d="M${hollow ? 1.5 : 0} ${y + 27 + (hollow ? 1.5 : 0)}H${x - 5}q4 0 4 4v${hollow ? 5 : 8}q0 4 -4 4H${hollow ? 1.5 : 0}z" fill="${hollow ? '#f7e2b0' : c}" ${hollow ? `stroke="${c}" stroke-width="3"` : ''}/><text class="big" x="${w}" y="${y + 42}" text-anchor="end">${Math.round(v * 100)}%</text>`; });
  return `<svg viewBox="0 0 ${w} ${H}" role="img" aria-label="${rows.map(r => `${r[0]} ${Math.round(r[1] * 100)}%`).join(', ')}">${s}</svg>`;
}

/** Where this season's cost falls among the 44 student rules, the six recordings and the best rule. */
export function fieldChart(w, { crowd, ai, you, best }) {
  const slim = w < 700, top = Math.max(...crowd, ...ai.map(a => a.cost), you), step = [20, 50, 100, 200, 500, 1000, 2000].find(s => top / s <= (slim ? 4 : 8)) || 5000, max = Math.ceil(top * 1.03 / step) * step, X = v => 12 + v / max * (w - 24), r = slim ? 5 : 7;
  const xs = crowd.map(X), ys = swarm(xs, r * 2 + 1.5), spread = Math.max(...ys.map(Math.abs)) + r, yA = 74, axs = ai.map(a => X(a.cost)), ays = swarm(axs, 20), aH = Math.max(...ays.map(Math.abs)) + 12, yC = yA + aH + 38 + spread, H = yC + spread + 40; let s = '';
  for (let v = 0; v <= max; v += step) s += `<line class="grid" x1="${X(v)}" x2="${X(v)}" y1="34" y2="${H - 28}"/><text x="${X(v)}" y="${H - 8}" text-anchor="${v ? v === max ? 'end' : 'middle' : 'start'}">${usd(v)}</text>`;
  xs.forEach((x, i) => { s += `<circle cx="${x}" cy="${yC + ys[i]}" r="${r}" fill="var(--crowd)" stroke="var(--paper)" stroke-width="1.5" data-tip="A 1989 student’s rule: ${usd(crowd[i])}"/>`; });
  s += `<line class="ref" x1="${X(best)}" x2="${X(best)}" y1="34" y2="${H - 28}"/>`;
  ai.forEach((a, i) => { s += `<circle cx="${axs[i]}" cy="${yA + ays[i]}" r="9" fill="${INK[a.model]}" stroke="var(--paper)" stroke-width="2" data-tip="${NAME[a.model]}, run ${a.run}: ${usd(a.cost)}"/>`; });
  const x = X(you), a = x < 80 ? 'start' : x > w - 80 ? 'end' : 'middle';
  s += `<line x1="${x}" x2="${x}" y1="26" y2="${H - 28}" stroke="var(--you)" stroke-width="3"/><text class="big" x="${a === 'start' ? x - 4 : a === 'end' ? x + 4 : x}" y="18" text-anchor="${a}">You ${usd(you)}</text>`;
  return `<svg viewBox="0 0 ${w} ${H}" role="img" aria-label="You ${usd(you)}. Best rule ${usd(best)}. ${ai.map(q => `${NAME[q.model]} ${usd(q.cost)}`).join(', ')}. Student rules from ${usd(Math.min(...crowd))} to ${usd(Math.max(...crowd))}.">${s}</svg>`;
}

/** Orders week by week. series: [{name, color, data, dash}] */
export function lineChart(w, series, weeks) {
  const H = 300, L = 34, top = Math.max(8, ...series.flatMap(s => s.data)), step = [2, 5, 10, 20, 50, 100, 200, 500].find(s => top / s <= 4.5) || 1000, max = Math.ceil(top / step) * step, X = i => L + 8 + i / (weeks - 1) * (w - L - 20), Y = v => H - 30 - v / max * (H - 46); let s = '';
  for (let v = 0; v <= max; v += step) s += `<line class="grid" x1="${L}" x2="${w}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end">${v}</text>`;
  for (let i = 0; i < weeks; i += w < 500 ? 8 : 4) s += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${i ? i + 1 : 'Week 1'}</text>`;
  for (const q of series) s += `<path d="${q.data.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('')}" fill="none" stroke="${q.color}" stroke-width="${q.wide || 2}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const slot = (w - L - 20) / (weeks - 1);
  for (let i = 0; i < weeks; i++) s += `<rect x="${X(i) - slot / 2}" y="0" width="${slot}" height="${H - 28}" fill="transparent" data-tip="Week ${i + 1}. ${series.map(q => `${q.name} ${q.data[i]}`).join(', ')}."/>`;
  return `<svg viewBox="0 0 ${w} ${H}" role="img" aria-label="Orders each week. The table below has the numbers.">${s}</svg>`;
}
