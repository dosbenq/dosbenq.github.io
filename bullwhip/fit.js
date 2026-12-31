// Fits Sterman's ordering rule to one seat's orders by least squares.
// Each row: {seen, stock (inventory minus backlog), line (ordered, not received), order}
function sse(rows, th, al, be, s, cap = Infinity) {
  let e = 4, q = 0;
  for (const r of rows) {
    e = th * r.seen + (1 - th) * e;
    const d = Math.max(0, e + al * (s - r.stock - be * r.line)) - r.order;
    q += d * d; if (q > cap) return q;
  }
  return q;
}
export function fit(rows) {
  const seeds = [];
  for (let th = 0; th <= 1.001; th += .2) for (let al = 0; al <= 1.001; al += .125) for (let be = 0; be <= 1.001; be += .125)
    for (let s = 0; s <= 80; s += 5) seeds.push([sse(rows, th, al, be, s), th, al, be, s]);
  seeds.sort((a, b) => a[0] - b[0]);
  let best = seeds[0];
  for (const x of seeds.slice(0, 12)) {               // pattern search from the best starting points
    let b = x.slice(), step = [.1, .06, .06, 3];
    for (let k = 0; k < 400 && step[1] > .0004; k++) {
      let moved = false;
      for (let j = 0; j < 4; j++) for (const sg of [1, -1]) {
        const c = b.slice(); c[j + 1] = Math.max(0, Math.min(j === 3 ? 200 : 1, c[j + 1] + sg * step[j]));
        c[0] = sse(rows, c[1], c[2], c[3], c[4], b[0]);
        if (c[0] < b[0] - 1e-9) { b = c; moved = true; }
      }
      if (!moved) step = step.map(v => v / 2);
    }
    if (b[0] < best[0]) best = b;
  }
  const m = rows.reduce((a, r) => a + r.order, 0) / rows.length, tot = rows.reduce((a, r) => a + (r.order - m) ** 2, 0);
  const [q, theta, alpha, beta, s] = best;
  return { theta, alpha, beta, s, r2: tot ? 1 - q / tot : null };
}
