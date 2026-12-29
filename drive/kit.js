/* Building blocks for the drive: seeded random numbers, a geometry batcher that
 * turns many small shapes into one mesh, and textures painted on a canvas. */
import * as THREE from './vendor/three.module.min.js';

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3(), _v = new THREE.Vector3();
const _c = new THREE.Color();

/** A matrix from position, rotation (radians) and scale. */
export function xf(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
}

/* ---------- drawing only what can be seen ----------
 * A stretch of scenery is one long shape, so that it costs one call to the graphics card. Its triangles
 * lie in the order of the road, in slices, and each time only the run of slices that the camera can see
 * is drawn, or for the shadows, the run that the sunlight around the car falls on. */
const SLICE = 20, PATCH = 50; // metres
export const sight = { whole: false }; // true: draw everything, for getting the road ready
const _f = new THREE.Frustum(), _f4 = new THREE.Matrix4();

/** A geometry's triangles, given as a map from slice number to corner numbers, put in order. */
export function sliced(g, slices) {
  const pos = g.attributes.position.array, runs = [], idx = [];
  [...slices.keys()].sort((x, y) => x - y).forEach(k => {
    const patches = new Map(), list = slices.get(k); // where a slice has anything at all, as a few balls
    for (let i = 0; i < list.length; i += 3) { const q = list[i] * 3, key = Math.floor(pos[q] / PATCH) * 4096 + Math.floor(pos[q + 2] / PATCH); if (!patches.has(key)) patches.set(key, new THREE.Box3()); const box = patches.get(key); for (let j = 0; j < 3; j++) box.expandByPoint(_v.fromArray(pos, list[i + j] * 3)); }
    runs.push({ start: idx.length, end: idx.length + list.length, balls: [...patches.values()].map(box => { const ball = box.getBoundingSphere(new THREE.Sphere()); ball.radius += .05; return ball; }) });
    for (const i of list) idx.push(i);
  });
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.userData.runs = runs; return g;
}
function trim(g, camera) {
  const runs = g.userData.runs; let a = 0, b = runs.length - 1;
  if (!sight.whole) {
    _f.setFromProjectionMatrix(_f4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const seen = r => r.balls.some(ball => _f.intersectsSphere(ball));
    while (a <= b && !seen(runs[a])) a++; while (b > a && !seen(runs[b])) b--;
  }
  if (a > b) g.setDrawRange(0, 0); else g.setDrawRange(runs[a].start, runs[b].end - runs[a].start);
}
/** Let a mesh with a sliced geometry, which stands still at the origin, draw only what is in view. */
export function trimmed(m) {
  m.onBeforeRender = (r, scene, camera, g) => trim(g, camera); m.onBeforeShadow = (r, o, camera, sun, g) => trim(g, sun); return m;
}

/** Collects shapes into a single vertex-coloured geometry. One batch is one draw call.
 *  With along(x, z), the place on the road nearest to a point, it is sliced as above. */
export class Batch {
  constructor({ uv = false, along = null } = {}) {
    this.pos = []; this.nor = []; this.col = []; this.uvs = uv ? [] : null; this.idx = [];
    this.along = along; this.slices = new Map();
    this.stack = [];
    this.base = new THREE.Matrix4();
  }
  /** Everything added inside fn is placed relative to m. */
  at(m, fn) {
    this.stack.push(this.base.clone());
    this.base.multiply(m);
    fn(this);
    this.base.copy(this.stack.pop());
    return this;
  }
  add(geo, color = 0xffffff, m = null, shade = 0) {
    const g = geo.index || !geo.attributes ? geo : geo;
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    _m.copy(this.base);
    if (m) _m.multiply(m);
    _n.getNormalMatrix(_m);
    if (this.along) { const k = Math.floor(this.along(_m.elements[12], _m.elements[14]) / SLICE); if (!this.slices.has(k)) this.slices.set(k, []); this.idx = this.slices.get(k); }
    const start = this.pos.length / 3;
    _c.set(color);
    const flip = _m.determinant() < 0;
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(_m);
      this.pos.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(n, i).applyMatrix3(_n).normalize();
      this.nor.push(_v.x, _v.y, _v.z);
      const k = shade ? 1 - shade + shade * clamp(p.getY(i)) : 1;
      this.col.push(_c.r * k, _c.g * k, _c.b * k);
      if (this.uvs) this.uvs.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    }
    const put = (a, b, c) => flip ? this.idx.push(start + a, start + c, start + b) : this.idx.push(start + a, start + b, start + c);
    if (g.index) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) put(ix[i], ix[i + 1], ix[i + 2]); }
    else for (let i = 0; i < p.count; i += 3) put(i, i + 1, i + 2);
    return this;
  }
  /* shorthand shapes, all standing on y = 0 of their own origin */
  box(w, h, d, color, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    return this.add(BOX, color, xf(x, y + h / 2, z, rx, ry, rz, w, h, d));
  }
  cyl(r, h, color, x = 0, y = 0, z = 0, seg = 12, r2 = r) {
    return this.add(cylGeo(seg, r2 / r), color, xf(x, y + h / 2, z, 0, 0, 0, r, h, r));
  }
  cone(r, h, color, x = 0, y = 0, z = 0, seg = 8, ry = 0) {
    return this.add(coneGeo(seg), color, xf(x, y + h / 2, z, 0, ry, 0, r, h, r));
  }
  ball(r, color, x = 0, y = 0, z = 0, detail = 1, sy = 1) {
    return this.add(icoGeo(detail), color, xf(x, y, z, 0, 0, 0, r, r * sy, r));
  }
  /** A box whose UVs count bays and floors, for the window textures. */
  facade(w, h, d, x, y, z, ry, bay = 3, floor = 3.2, tint = 0xffffff, cells = 8) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv, n = g.attributes.normal;
    const ou = Math.floor(Math.abs(x * 7.3 + z * 3.1)) % cells, ov = Math.floor(Math.abs(x * 1.7 + z * 5.9)) % cells;
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(n.getY(i)) > .5) { uv.setXY(i, 0.002, 0.002); continue; }
      const span = Math.abs(n.getX(i)) > .5 ? d : w;
      uv.setXY(i, (uv.getX(i) * Math.max(1, Math.round(span / bay)) + ou) / cells, (uv.getY(i) * Math.max(1, Math.round(h / floor)) + ov) / cells);
    }
    return this.add(g, tint, xf(x, y + h / 2, z, 0, ry, 0));
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    if (this.along) return sliced(g, this.slices);
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat, { cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(this.geometry(), mat);
    m.castShadow = cast; m.receiveShadow = receive;
    return this.along ? trimmed(m) : m;
  }
  get empty() { return !this.pos.length; }
}

export const BOX = new THREE.BoxGeometry(1, 1, 1);
const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const flat = g => { const n = g.toNonIndexed(); n.computeVertexNormals(); return n; };
export const cylGeo = (seg = 12, taper = 1) => memo(`c${seg}/${taper.toFixed(3)}`, () => new THREE.CylinderGeometry(taper, 1, 1, seg));
export const coneGeo = (seg = 8) => memo(`k${seg}`, () => flat(new THREE.ConeGeometry(1, 1, seg)));
export const icoGeo = (d = 1) => memo(`i${d}`, () => {
  // a slightly lumpy ball: reads as foliage or rock, never as a perfect sphere
  const g = new THREE.IcosahedronGeometry(1, d), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i);
    const k = 1 + .11 * Math.sin(_v.x * 5.1 + _v.y * 3.3) * Math.cos(_v.z * 4.7 + _v.y * 2.1);
    p.setXYZ(i, _v.x * k, _v.y * k, _v.z * k);
  }
  g.computeVertexNormals();
  return g;
});

/** A box with soft edges. */
export function roundBox(w, h, d, r = .06, seg = 3) {
  return memo(`r${w},${h},${d},${r},${seg}`, () => {
    const g = new THREE.BoxGeometry(1, 1, 1, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1);
    const p = g.attributes.position, nn = g.attributes.normal;
    const ax = [w / 2, h / 2, d / 2], n = seg * 2 + 1;
    const remap = (v, half) => { // spread the grid so all the bend happens in the corners
      const i = Math.round((v + .5) * n);
      if (i <= seg) return -half + r - r * Math.cos(i / seg * Math.PI / 2) * 1;
      return half - r + r * Math.sin((i - seg - 1) / seg * Math.PI / 2);
    };
    for (let i = 0; i < p.count; i++) {
      const q = [remap(p.getX(i), ax[0]), remap(p.getY(i), ax[1]), remap(p.getZ(i), ax[2])];
      const c = q.map((v, k) => clamp(v, -ax[k] + r, ax[k] - r));
      _v.set(q[0] - c[0], q[1] - c[1], q[2] - c[2]);
      if (_v.lengthSq() < 1e-9) _v.set(nn.getX(i), nn.getY(i), nn.getZ(i));
      _v.normalize();
      p.setXYZ(i, c[0] + _v.x * r, c[1] + _v.y * r, c[2] + _v.z * r);
      nn.setXYZ(i, _v.x, _v.y, _v.z);
    }
    return g;
  });
}

/* ---------- canvas textures ---------- */
export function canvasTexture(w, h, paint, { repeat = false, srgb = true, aniso = 4 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

/** Day and night versions of a wall of windows, 8 by 8 bays per tile. */
export function windowTextures(seed, { wall, glass, frame, win = [.18, .2, .64, .6], lit = .38, glow = ['#ffd48a', '#ffe7b8', '#ffc46b'], arch = false, band = null }) {
  const N = 8, S = 48, r = rng(seed);
  const on = Array.from({ length: N * N }, () => r() < lit ? glow[Math.floor(r() * glow.length)] : null);
  const cell = (g, i, fill, f2) => {
    const x = (i % N) * S, y = Math.floor(i / N) * S;
    const [a, b, c, d] = win;
    g.fillStyle = fill;
    g.beginPath();
    if (arch) {
      g.moveTo(x + a * S, y + (b + d) * S); g.lineTo(x + a * S, y + (b + d * .35) * S);
      g.quadraticCurveTo(x + a * S, y + b * S, x + (a + c / 2) * S, y + b * S * .9);
      g.quadraticCurveTo(x + (a + c) * S, y + b * S, x + (a + c) * S, y + (b + d * .35) * S);
      g.lineTo(x + (a + c) * S, y + (b + d) * S);
    } else g.rect(x + a * S, y + b * S, c * S, d * S);
    g.fill();
    if (f2) { g.strokeStyle = f2; g.lineWidth = 2; g.stroke(); }
  };
  const day = canvasTexture(N * S, N * S, g => {
    g.fillStyle = wall; g.fillRect(0, 0, N * S, N * S);
    if (band) { g.fillStyle = band; for (let i = 0; i < N; i++) g.fillRect(0, i * S, N * S, 5); }
    for (let i = 0; i < N * N; i++) {
      const k = .82 + r() * .3;
      _c.set(glass).multiplyScalar(k);
      cell(g, i, '#' + _c.getHexString(), frame);
    }
    g.fillStyle = wall; g.fillRect(0, N * S - 3, 3, 3);
  }, { repeat: true });
  const night = canvasTexture(N * S, N * S, g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, N * S, N * S);
    on.forEach((c, i) => { if (c) cell(g, i, c); });
  }, { repeat: true });
  return { day, night };
}

/** A soft round glow, for lamps, headlights on the road and the sun. */
export const glowTexture = () => memo('glow', () => canvasTexture(128, 128, g => {
  const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(.25, 'rgba(255,255,255,.55)');
  f.addColorStop(.6, 'rgba(255,255,255,.14)'); f.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = f; g.fillRect(0, 0, 128, 128);
}));
