// Draws the charts on the "How it works" page from data/results.json (written by pipeline/facts.mjs).
const F = await (await fetch('data/results.json')).json(), $ = s => document.querySelector(s), tip = $('#tip'), narrow = innerWidth < 700;
const RED = '#e4002b', SKY = '#2196c9', OCHRE = '#b7791f', num = n => n.toLocaleString('en-US'), usd = n => (n < 0 ? '−$' : '$') + num(Math.abs(n));
const show = (e, t) => { tip.textContent = t; tip.classList.add('on'); const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.transform = `translate(${Math.min(innerWidth - w - 8, Math.max(8, e.clientX - w / 2))}px, ${Math.max(8, e.clientY - h - 16)}px)`; }, hide = () => tip.classList.remove('on');
const table = (head, rows) => `<details><summary>Show the numbers</summary><table><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></details>`;
const hover = (box, sel) => { box.addEventListener('pointermove', e => { const t = e.target.closest(sel); t ? show(e, t.dataset.t) : hide(); }); box.addEventListener('pointerleave', hide); };

/* riders picked up by fleet size and by rule */
{
  const W = narrow ? 380 : 1000, H = narrow ? 330 : 430, l = 40, r = narrow ? 14 : 190, t = 22, b = 44, x = c => l + (c - 60) / 240 * (W - l - r), y = s => t + (100 - s) / 50 * (H - t - b);
  const set = [['forecast', 'Follow last week', RED], ['spread', 'Spread out, stay put', SKY], ['stay', 'Stay put', SKY, '7 5'], ['depot', 'Back to the depot', OCHRE]]; let g = '';
  for (const s of [50, 60, 70, 80, 90, 100]) g += `<line class="g" x1="${l}" x2="${W - r}" y1="${y(s)}" y2="${y(s)}"/><text x="${l - 8}" y="${y(s) + 5}" text-anchor="end">${s}%</text>`;
  for (const c of narrow ? [60, 140, 220, 300] : [60, 100, 140, 180, 220, 260, 300]) g += `<text x="${x(c)}" y="${H - 18}" text-anchor="middle">${c}</text>`; g += `<text x="${(l + W - r) / 2}" y="${H}" text-anchor="middle">Cars</text><line class="p" x1="${l}" x2="${W - r}" y1="${y(95)}" y2="${y(95)}"/><text x="${l + 4}" y="${y(95) + (narrow ? 17 : -7)}">Promise: 95%</text>`;
  for (const [k, n, c, dash] of set) { const P = F.curve[k], e = P.at(-1)[1].share; g += `<polyline fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''} points="${P.map(p => x(p[0]) + ',' + y(p[1].share)).join(' ')}"/>`; if (!narrow) g += `<text class="v" x="${x(300) + 12}" y="${y(e) + 5}">${n}</text>`; }
  for (const [k, c, col, dx, dy] of [['forecast', 180, RED, narrow ? -8 : -14, narrow ? -10 : -12], ['spread', 300, SKY, -10, 24]]) { const s = F.curve[k].find(p => p[0] === c)[1].share; g += `<circle cx="${x(c)}" cy="${y(s)}" r="7" fill="${col}" stroke="#fff" stroke-width="2"/><text class="v" x="${x(c) + dx}" y="${y(s) + dy}" text-anchor="${dx < 0 ? 'end' : 'start'}">${c} cars, ${s.toFixed(1)}%</text>`; }
  g += `<line id="cx" class="g" y1="${t}" y2="${H - b}" style="stroke:var(--ink);opacity:0"/>`;
  const box = $('#c-curve'); box.innerHTML = `${narrow ? `<div class="legend">${set.map(s => `<span><i style="background:${s[3] ? `repeating-linear-gradient(90deg, ${s[2]} 0 4px, #fff 4px 7px)` : s[2]}"></i>${s[1]}</span>`).join('')}</div>` : ''}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Lines of riders picked up against number of cars for four rules">${g}</svg>` + table(['Cars', ...set.map(s => s[1])], F.curve.stay.map((p, i) => [p[0], ...set.map(s => F.curve[s[0]][i][1].share.toFixed(1) + '%')]));
  const svg = box.querySelector('svg'), cx = svg.querySelector('#cx'); svg.addEventListener('pointermove', e => { const q = svg.getBoundingClientRect(), c = Math.min(300, Math.max(60, Math.round((((e.clientX - q.left) / q.width * W - l) / (W - l - r) * 240 + 60) / 20) * 20)), i = (c - 60) / 20; cx.setAttribute('x1', x(c)); cx.setAttribute('x2', x(c)); cx.style.opacity = .5; show(e, `${c} cars\n` + set.map(s => `${s[1]}: ${F.curve[s[0]][i][1].share.toFixed(1)}%`).join('\n')); }); svg.addEventListener('pointerleave', () => { hide(); cx.style.opacity = 0; });
}

/* the dispatchers */
{
  const box = $('#c-disp'); box.innerHTML = `<div class="legend"><span><i style="background:${SKY}"></i>A fixed rule</span><span><i style="background:${RED}"></i>An AI model</span></div><div class="bars">${[...F.disp].reverse().map(([n, s, served, k]) => `<span>${n}</span><div data-t="${n}\n${num(served)} riders of 6,366"><i style="width:${s * .86}%;background:${k === 'ai' ? RED : SKY}"></i><b>${s.toFixed(1)}%</b></div>`).join('')}</div>`; hover(box, '[data-t]');
}

/* the planners */
const WHO = [['opus', 'Opus'], ['sonnet', 'Sonnet'], ['haiku', 'Haiku']], star = '<i class="star won"></i>';
{
  let h = narrow ? '' : `<span></span>${Array.from({ length: 12 }, (_, i) => `<span class="n">${i + 1}</span>`).join('')}`; const box = $('#c-tries');
  for (const [k, n] of WHO) { const T = F.plans[k].tries; h += `<span class="who">${n}</span>`; for (let i = 0; i < 12; i++) { const t = T[i]; h += t ? `<div class="cell${t[0] === 4 ? ' win' : ''}" data-t="${n}, try ${i + 1}\n${t[0]} of 4 stars\nParade day: ${t[2]}% picked up">${star.repeat(t[0])}</div>` : `<div class="cell none" data-t="${n} stopped after ${T.length} tries"></div>`; } }
  box.innerHTML = `<div class="tries">${h}</div>`; hover(box, '[data-t]');
  const list = [...WHO.map(([k, n]) => [k, 'Claude ' + n, `${F.plans[k].tries.length} tries`]), ['search', 'Computer search', `${num(F.searchTries)} tries`], ['both', 'Search from Opus’s plan', `${num(F.bothTries)} more tries`]].sort((a, b) => F.plans[b[0]].best.rides - F.plans[a[0]].best.rides);
  $('#c-maps').innerHTML = list.map(([k, n, t]) => { const b = F.plans[k].best, on = new Set(b.plan.areas); return `<div><svg viewBox="-2 -2 231 280" role="img" aria-label="${b.plan.areas.map(a => F.names[a]).join(', ')}">${Object.entries(F.areas).sort((p, q) => on.has(+p[0]) - on.has(+q[0])).map(([a, d]) => `<path d="${d}"${on.has(+a) ? ' class="on"' : ''} data-t="${F.names[a]}"/>`).join('')}</svg><h3>${n}</h3><p>${num(b.rides)} rides over three days. ${b.plan.cars} cars, ${b.plan.areas.length} areas, ${t}.</p></div>`; }).join(''); hover($('#c-maps'), '[data-t]');
}

/* drive times against the records */
{
  const box = $('#c-check'), days = [['thursday', 'Thursday'], ['rain', 'Rain'], ['parade', 'Parade']], pick = $('#daypick');
  const draw = d => {
    const C = F.check[d], B = C.bins.filter(b => b[0] <= 45), W = narrow ? 380 : 1000, H = narrow ? 360 : 440, l = 34, r = narrow ? 8 : 150, t = 14, b = 44, x = m => l + m / 46 * (W - l - r), y = m => t + (60 - Math.min(60, m)) / 60 * (H - t - b), band = (i, j, o) => `<path fill="${SKY}" opacity="${o}" d="M${B.map(p => x(p[0]) + ' ' + y(p[i])).join('L')}L${[...B].reverse().map(p => x(p[0]) + ' ' + y(p[j])).join('L')}Z"/>`; let g = '';
    for (const m of [0, 15, 30, 45, 60]) g += `<line class="g" x1="${l}" x2="${W - r}" y1="${y(m)}" y2="${y(m)}"/><text x="${l - 8}" y="${y(m) + 5}" text-anchor="end">${m}</text>`; for (const m of [0, 15, 30, 45]) g += `<text x="${x(m)}" y="${H - 18}" text-anchor="middle">${m}</text>`; g += `<text x="${(l + W - r) / 2}" y="${H}" text-anchor="middle">Recorded minutes</text>`;
    g += band(1, 5, .2) + band(2, 4, .35) + `<line class="p" x1="${x(0)}" y1="${y(0)}" x2="${x(46)}" y2="${y(46)}"/><polyline fill="none" stroke="${RED}" stroke-width="3" points="${B.map(p => x(p[0]) + ',' + y(p[3])).join(' ')}"/>`; const z = B.at(-1); if (!narrow) g += `<text class="v" x="${x(46) + 8}" y="${y(46) + 1}">Perfect</text><text class="v" x="${x(z[0]) + 14}" y="${y(z[3]) + 12}">Simulator</text><text x="${x(z[0]) + 14}" y="${y(z[3]) + 30}">middle trip</text>`;
    box.innerHTML = `<div class="legend"><span><i style="background:${RED}"></i>Middle trip</span><span><i style="background:#98cde6"></i>Half of trips</span><span><i style="background:#d3eaf4"></i>Eight in ten</span></div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Simulated against recorded minutes">${g}</svg>`; const svg = box.querySelector('svg'); svg.addEventListener('pointermove', e => { const q = svg.getBoundingClientRect(), m = ((e.clientX - q.left) / q.width * W - l) / (W - l - r) * 46, p = B.reduce((a, c) => Math.abs(c[0] - m) < Math.abs(a[0] - m) ? c : a); show(e, `${num(p[6])} trips took ${p[0] - 1} to ${p[0] + 1} min\nSimulator’s middle: ${p[3]} min`); }); svg.addEventListener('pointerleave', hide);
    $('#check-note').textContent = `On this day the typical trip is off by ${Math.round(C.median)}%, and all ${num(C.n)} trips together come to ${Math.round(C.ratio * 100)}% of the recorded time. Short trips come out slightly slow and long ones slightly fast, partly because the city hides exact addresses.`;
    for (const c of pick.children) c.setAttribute('aria-pressed', String(c.dataset.d === d));
  };
  pick.innerHTML = days.map(([d, n]) => `<button data-d="${d}">${n}</button>`).join(''); pick.onclick = e => e.target.dataset.d && draw(e.target.dataset.d); draw('thursday');
}

/* sensitivity */
{
  const rows = [...F.sens, ['Rainy Thursday', ...F.sensDay.rain], ['St Patrick’s Saturday', ...F.sensDay.parade]], W = narrow ? 380 : 1000, l = narrow ? 8 : 270, r = narrow ? 14 : 20, rh = narrow ? 58 : 42, H = rows.length * rh + 34, x = s => l + (s - 40) / 60 * (W - l - r); let g = '';
  for (const s of [40, 60, 80, 100]) g += `<line class="g" x1="${x(s)}" x2="${x(s)}" y1="6" y2="${H - 24}"/><text x="${x(s)}" y="${H - 4}" text-anchor="middle">${s}%</text>`;
  rows.forEach(([n, a, b], i) => { const y = i * rh + (narrow ? 42 : 26); g += `<text class="v" x="0" y="${narrow ? y - 16 : y + 5}">${n}</text><line x1="${x(a.share)}" x2="${x(b.share)}" y1="${y}" y2="${y}" stroke="#b9cad7" stroke-width="3"/><circle cx="${x(b.share)}" cy="${y}" r="8" fill="${SKY}" stroke="#fff" stroke-width="2"/><circle cx="${x(a.share)}" cy="${y}" r="8" fill="${RED}" stroke="#fff" stroke-width="2"/><rect x="0" y="${y - rh / 2}" width="${W}" height="${rh}" fill="transparent" data-t="${n}\n180 following last week: ${a.share}%\n300 spread out: ${b.share}%"/>`; });
  const box = $('#c-sens'); box.innerHTML = `<div class="legend"><span><i style="background:${RED}"></i>180 cars, follow last week</span><span><i style="background:${SKY}"></i>300 cars, spread out, stay put</span></div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Riders picked up by both fleets under other conditions">${g}</svg>` + table(['', '180, follow', '300, stay'], rows.map(r => [r[0], r[1].share + '%', r[2].share + '%'])); hover(box, '[data-t]');
}
{ const c = F.cost; $('#cost-note').textContent = `These costs are guesses, not anyone’s real figures. At them, 180 cars earn ${usd(c[0][1])} on the Thursday. At $2.00 a mile they lose ${usd(-c[2][1])}.`; }
