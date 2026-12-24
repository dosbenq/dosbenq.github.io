/* The road itself: one line from Delhi to today, measured in metres.
 * It is drawn like a road plan, as a list of straights and bends. */
import * as THREE from './vendor/three.module.min.js';
import { clamp, lerp, smooth } from './kit.js';

/* [length in metres, bend in degrees], a positive bend turns right */
const PLAN = [
  [240, 0], [90, 50], [150, -84], [60, 0],            // Delhi: the boulevard, then round India Gate   -> 540
  [90, 26], [120, 0], [60, -20],                      // the highway south                             -> 810
  [140, 0], [120, -28], [130, 22], [60, 0],           // Bengaluru                                     -> 1260
  [130, 30], [120, -8],                               // the expressway                                -> 1510
  [70, 0], [70, 88], [60, 0],                         // road closed, turn right for the airport       -> 1710
  [420, 0],                                           // runway                                        -> 2130
  [260, -12], [300, 16], [240, 0],                    // the ocean                                     -> 2930
  [280, 0],                                           // landing                                       -> 3210
  [110, -36], [120, 24], [180, 0],                    // Durham and Duke                               -> 3620
  [130, 28], [140, -30], [150, 14], [130, 0],         // projects                                      -> 4170
  [170, -22], [140, 12], [320, 0],                    // sunrise                                       -> 4800
];

export const S = {
  start: -140, end: 4800,
  closed: 1580,              // where the old road is closed
  load: 1790, unload: 3090,  // the car is inside the plane between these two
  runway: [1700, 2150], runwayUS: [2905, 3125],
  lift: 2005, cruise: 2440, descend: 2600, touch: 3000,
  altitude: 96,
  sea: [2215, 2820],
};

const N = S.end - S.start + 1;
const X = new Float32Array(N), Z = new Float32Array(N), H = new Float32Array(N), K = new Float32Array(N);
(() => {
  const raw = new Float32Array(N);
  let i = -S.start;
  PLAN.forEach(([len, deg]) => { const k = -deg * Math.PI / 180 / len; for (let j = 0; j < len && i < N; j++) raw[i++] = k; });
  // ease every bend in and out, the way a driver turns the wheel
  const R = 24;
  for (let a = 0; a < N; a++) { let s = 0, w = 0; for (let j = -R; j <= R; j++) { const q = a + j; if (q < 0 || q >= N) continue; const g = 1 + Math.cos(j / R * Math.PI); s += raw[q] * g; w += g; } K[a] = s / w; }
  let h = 0; const o = -S.start;
  H[o] = 0; X[o] = 0; Z[o] = 0;
  for (let a = o + 1; a < N; a++) { h += K[a]; H[a] = h; X[a] = X[a - 1] + Math.sin(h); Z[a] = Z[a - 1] + Math.cos(h); }
  for (let a = o - 1; a >= 0; a--) { H[a] = 0; X[a] = 0; Z[a] = Z[a + 1] - 1; }
})();

const read = (A, s) => { const q = clamp(s - S.start, 0, N - 1.001), i = Math.floor(q); return A[i] + (A[i + 1] - A[i]) * (q - i); };

/** Height of the route: zero on the ground, up and over the ocean in the plane. */
export const altitude = s => S.altitude * Math.min(smooth(S.lift, S.cruise, s), 1 - smooth(S.descend, S.touch, s));
export const heading = s => read(H, s);
export const bend = s => read(K, s);
export const roadX = s => read(X, s);
export const roadZ = s => read(Z, s);

/** World position at distance s, moved d metres to the right of the centre line. */
export function at(s, d = 0, y = 0, out = new THREE.Vector3()) {
  const h = heading(s);
  return out.set(roadX(s) - Math.cos(h) * d, y, roadZ(s) + Math.sin(h) * d);
}
/** A matrix at that place, facing along the road (turned by ry). */
export function frame(s, d = 0, y = 0, ry = 0, scale = 1) {
  const p = at(s, d, y);
  return new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading(s) + ry), new THREE.Vector3(scale, scale, scale));
}
/** Nearest point of the route to a place on the ground: [distance, s]. */
export function nearest(x, z, from = S.start, to = S.end, step = 8) {
  let best = 1e9, bs = from;
  for (let s = from; s <= to; s += step) { const dx = x - roadX(s), dz = z - roadZ(s), q = dx * dx + dz * dz; if (q < best) { best = q; bs = s; } }
  return [Math.sqrt(best), bs];
}

/** Which side of the road we drive on: left in India, right in the US, centred in the plane. */
export const lane = s => s < 2400
  ? lerp(-2.05, 0, smooth(S.load - 60, S.load - 17, s))
  : lerp(0, 2.05, smooth(S.unload + 14, S.unload + 48, s));

/** A flat strip that follows the road, for tarmac, kerbs and paths. v counts metres / vScale. */
export function ribbon(from, to, d0, d1, y, vScale = 12, step = 3) {
  const pos = [], uv = [], nor = [], idx = [], p = new THREE.Vector3();
  const n = Math.max(1, Math.round((to - from) / step));
  for (let i = 0; i <= n; i++) {
    const s = lerp(from, to, i / n);
    [d0, d1].forEach((d, k) => { at(s, d, y, p); pos.push(p.x, p.y, p.z); uv.push(k, s / vScale); nor.push(0, 1, 0); });
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // d grows to the right; make sure the strip faces up whichever way round it was asked for
  if (d1 < d0) g.setIndex(idx.map((_, i) => idx[i - (i % 3) + [0, 2, 1][i % 3]]));
  return g;
}
