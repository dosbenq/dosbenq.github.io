// Shortest-time paths on the street network, so cars follow real streets. A* with typed arrays.
const MPH = { 1: 50 / 1.6, 9: 30 / 1.6, 2: 27, 3: 22, 4: 17 }, MS = .44704;

export function buildRoutes(geo, net) {
  const n = net.nx.length, m = geo.ef.length, S = geo.meta.scale, bend = new Uint32Array(m + 1); for (let e = 0; e < m; e++) bend[e + 1] = bend[e] + geo.en[e];
  const deg = new Uint32Array(n + 1), add = (u) => deg[u + 1]++;
  for (let e = 0; e < m; e++) { if (geo.ed[e] !== 2) add(geo.ef[e]); if (geo.ed[e] !== 1) add(geo.et[e]); }
  for (let i = 0; i < n; i++) deg[i + 1] += deg[i];
  const fill = deg.slice(), to = new Uint16Array(deg[n]), via = new Int32Array(deg[n]), cost = new Float32Array(deg[n]);
  for (let e = 0; e < m; e++) {
    const a = geo.ef[e], b = geo.et[e], sec = Math.hypot(net.nx[a] - net.nx[b], net.ny[a] - net.ny[b]) / (MPH[geo.ec[e]] * MS) + (geo.ec[e] === 1 ? 0 : 3);
    if (geo.ed[e] !== 2) { const k = fill[a]++; to[k] = b; via[k] = e + 1; cost[k] = sec; }
    if (geo.ed[e] !== 1) { const k = fill[b]++; to[k] = a; via[k] = -e - 1; cost[k] = sec; }
  }
  const byCell = new Map(); for (let i = 0; i < n; i++) if (net.nca[i] & 128) { const c = net.ncell[i]; if (!byCell.has(c)) byCell.set(c, []); byCell.get(c).push(i); }
  const near = (w, x, y) => { let c = w.cellAt(x, y), b = 1e18, k = -1; for (const i of byCell.get(c) || w.curb) { const d = (net.nx[i] - x) ** 2 + (net.ny[i] - y) ** 2; if (d < b) { b = d; k = i; } } return k; };

  const g = new Float32Array(n), seen = new Uint32Array(n), done = new Uint32Array(n), from = new Int32Array(n), edge = new Int32Array(n); let stamp = 0;
  let hk = new Float32Array(1 << 16), hv = new Uint16Array(1 << 16), hn = 0;
  const push = (k, v) => { if (hn === hk.length) return; let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
  const pop = () => { const v = hv[0], k = hk[--hn], x = hv[hn]; let i = 0; while (true) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = x; return v; };

  /** Path from node a to node b: { x, z, t } in scene units, with t running from 0 to 1 by driving time. */
  function path(a, b) {
    if (a < 0 || b < 0) return null; if (a === b) return { x: [net.nx[a] / 100], z: [-net.ny[a] / 100], t: [0] };
    stamp++; hn = 0; const bx = net.nx[b], by = net.ny[b], H = i => Math.hypot(net.nx[i] - bx, net.ny[i] - by) / 14.6;
    g[a] = 0; seen[a] = stamp; from[a] = -1; push(H(a), a); let ok = false;
    while (hn) { const u = pop(); if (done[u] === stamp) continue; done[u] = stamp; if (u === b) { ok = true; break; }
      for (let k = deg[u]; k < deg[u + 1]; k++) { const v = to[k], c = g[u] + cost[k]; if (seen[v] !== stamp || c < g[v] - 1e-3) { seen[v] = stamp; g[v] = c; from[v] = u; edge[v] = via[k]; push(c + H(v), v); } } }
    if (!ok) return null;
    const nodes = []; for (let v = b; v !== -1; v = from[v]) nodes.push(v); nodes.reverse();
    const x = [net.nx[a] / 100], z = [-net.ny[a] / 100], t = [0], total = g[b];
    for (let i = 1; i < nodes.length; i++) {
      const v = nodes[i], e = Math.abs(edge[v]) - 1, fwd = edge[v] > 0, c = geo.en[e], t0 = g[nodes[i - 1]] / total, t1 = g[v] / total;
      for (let j = 0; j < c; j++) { const p = (bend[e] + (fwd ? j : c - 1 - j)) * 2; x.push(geo.ep[p] * S / 100); z.push(-geo.ep[p + 1] * S / 100); t.push(t0 + (t1 - t0) * (j + 1) / (c + 1)); }
      x.push(net.nx[v] / 100); z.push(-net.ny[v] / 100); t.push(t1);
    }
    return { x, z, t };
  }
  return { path, near };
}
