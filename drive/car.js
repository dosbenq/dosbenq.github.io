/* The red car from the film, built in 3D. No model file: the body is lofted from
 * a handful of curves (roofline, hood, sills, wheel arches), so it can be reshaped
 * by editing numbers here. Units are metres. The car faces +z. */
import * as THREE from './vendor/three.module.min.js';
import { Batch, xf, lerp, clamp, smooth, roundBox, canvasTexture, glowTexture } from './kit.js';

const FRONT = 1.98, REAR = -1.92;      // bumpers
const AXLE_F = 1.24, AXLE_R = -1.2;    // wheels
const WHEEL_R = .35, ARCH = .435, HALF = .86, SILL = .3, BELT = .93;

/** Straight-line interpolation through points, softened. */
function curve(points) {
  return x => {
    if (x <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      const [x1, y1] = points[i], [x0, y0] = points[i - 1];
      if (x <= x1) {
        const m = k => { // Catmull-Rom style slopes keep the panels free of kinks
          const a = points[Math.max(0, k - 1)], b = points[Math.min(points.length - 1, k + 1)];
          return (b[1] - a[1]) / (b[0] - a[0] || 1);
        };
        const h = x1 - x0, t = (x - x0) / h, t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m(i - 1) + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * m(i);
      }
    }
    return points[points.length - 1][1];
  };
}

const deck = curve([[-1.92, .93], [-1.7, .95], [-1.2, .95], [.6, .95], [1.0, .945], [1.4, .9], [1.75, .84], [1.98, .78]]);
const plan = curve([[-1.92, .79], [-1.5, .845], [-1, HALF], [.9, HALF], [1.4, .845], [1.75, .81], [1.98, .765]]);

function lowEdge(z) {
  const arch = c => { const d = Math.abs(z - c); return d < ARCH ? WHEEL_R + Math.sqrt(ARCH * ARCH - d * d) : 0; };
  const sill = SILL + .06 * smooth(1.6, 1.95, z) + .06 * smooth(-1.6, -1.9, z);
  return Math.max(sill, arch(AXLE_F), arch(AXLE_R));
}

/** Body shell: rings of points from the left sill, over the top, to the right sill. */
function bodyGeometry() {
  const zs = [];
  const near = [AXLE_R - ARCH, AXLE_R + ARCH, AXLE_F - ARCH, AXLE_F + ARCH];
  const zMin = REAR + .14, zMax = FRONT - .16;
  for (let z = zMin; z < zMax; z += .06) zs.push(z);
  near.forEach(v => zs.push(v - .001, v + .001, v - .02, v + .02, v - .008, v + .008));
  zs.push(zMax); zs.sort((a, b) => a - b);
  const st = zs.map(z => ({ z, inset: 0 }));
  const cap = (z0, r, dir) => Array.from({ length: 7 }, (_, i) => {
    const a = (i + 1) / 7 * Math.PI / 2;
    return { z: z0 + dir * r * Math.sin(a), inset: r * (1 - Math.cos(a)) };
  });
  const rings = [...cap(zMin, .14, -1).reverse(), ...st, ...cap(zMax, .16, 1)];
  const SIDE = 9, CORNER = 7, TOP = 4, n = (SIDE + CORNER + TOP) * 2 + 1;
  const pos = [], idx = [];
  rings.forEach(({ z, inset }) => {
    const zi = clamp(z, zMin, zMax);
    const w = plan(z) - inset, y0 = lowEdge(z) + inset * .5, top = deck(zi) - inset, r = .13;
    const half = [];
    for (let i = 0; i <= SIDE; i++) {
      const y = lerp(y0, Math.max(top - r, y0 + .001), i / SIDE);
      const bulge = .028 * Math.sin(clamp((y - .3) / .58) * Math.PI); // the flank is gently curved
      const crease = -.012 * smooth(.66, .7, y);
      half.push([w - .028 + bulge + crease, y]);
    }
    for (let i = 1; i <= CORNER; i++) {
      const a = i / CORNER * Math.PI / 2;
      half.push([w - .04 - r + r * Math.cos(a), top - r + r * Math.sin(a)]);
    }
    const edge = half[half.length - 1][0];
    for (let i = 1; i <= TOP; i++) { const k = i / TOP; half.push([edge * (1 - k), top + .035 * (1 - (1 - k) * (1 - k))]); }
    const ring = [...half.map(p => [p[0], p[1]]), ...half.slice(0, -1).reverse().map(p => [-p[0], p[1]])];
    ring.forEach(p => pos.push(p[0], p[1], z));
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const close = (j, flip) => { // the flat noses of the two bumpers
    let cx = 0, cy = 0;
    for (let i = 0; i < n; i++) { cx += pos[(j * n + i) * 3]; cy += pos[(j * n + i) * 3 + 1]; }
    const k = pos.length / 3; pos.push(cx / n, cy / n, rings[j].z + (flip ? -.012 : .012));
    for (let i = 0; i < n - 1; i++) flip ? idx.push(k, j * n + i + 1, j * n + i) : idx.push(k, j * n + i, j * n + i + 1);
    flip ? idx.push(k, j * n, j * n + n - 1) : idx.push(k, j * n + n - 1, j * n);
  };
  close(0, true); close(rings.length - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Cabin: one surface, split into painted frame, black seals and glass so every edge lines up. */
const roof = curve([[-1.8, .95], [-1.66, 1.13], [-1.48, 1.325], [-1.36, 1.4], [-1.1, 1.435], [-.5, 1.455], [.1, 1.45], [.32, 1.42], [.45, 1.355], [.75, 1.15], [1.02, .945]]);
function cabinGeometry() {
  const zs = new Set(), add = (...v) => v.forEach(x => zs.add(+x.toFixed(4)));
  for (let z = -1.8; z <= 1.02; z += .06) add(z);
  const seams = [-1.74, -1.72, -1.4, -1.38, -1.16, -1.14, -.36, -.34, -.24, -.22, .72, .74, .38, .4, .94, .96, 1.02];
  add(...seams);
  const z = [...zs].sort((a, b) => a - b);
  const sideT = [0, .1, .13, .3, .5, .7, .84, .87, 1], topT = [];
  for (let i = 0; i <= 5; i++) topT.push(i / 5); // around the roof edge
  const across = [.93, .9, .6, .3, 0];           // roof edge towards the middle
  const cols = sideT.length + topT.length - 1 + across.length;
  const n = cols * 2 - 1;
  const pos = [], P = [];
  z.forEach(zz => {
    const h = Math.max(roof(zz) - BELT + .02, .004);
    const wBelt = plan(zz) - .055, wTop = wBelt - .3 * clamp(h / .52) * .52;
    const r = Math.min(.075, h * .45), half = [];
    sideT.forEach(t => { const y = BELT - .02 + t * (h - r); half.push([lerp(wBelt, wTop + .02, t * (h - r) / Math.max(h, .001)), y]); });
    topT.slice(1).forEach(t => { const a = t * Math.PI / 2; const b = half[sideT.length - 1]; half.push([b[0] - r + r * Math.cos(a), b[1] + r * Math.sin(a)]); });
    const e = half[half.length - 1];
    across.forEach(k => half.push([e[0] * k, e[1] + .03 * (1 - k * k) * clamp(h / .4)]));
    const ring = [...half, ...half.slice(0, -1).reverse().map(p => [-p[0], p[1]])];
    ring.forEach(p => pos.push(p[0], p[1], zz));
  });
  const S = sideT.length - 1, C = cols - 1;
  const between = (v, a, b) => v > a && v < b;
  const kind = (zm, i) => {
    const c = i < C ? i : 2 * C - 1 - i; // mirror to one half
    if (c < S) {
      const t = (sideT[c] + sideT[c + 1]) / 2;
      const front = between(zm, -.24, .74), back = between(zm, -1.16, -.34);
      if ((front || back) && between(t, .1, .87)) {
        const seal = t < .13 || t > .84 || between(zm, -.24, -.22) || between(zm, .72, .74) || between(zm, -1.16, -1.14) || between(zm, -.36, -.34);
        return seal ? 1 : 2;
      }
      return 0;
    }
    const inner = c - S - (topT.length - 1); // strips across the top, from the edge inwards
    if (inner >= 1) {
      if (between(zm, .38, .96)) return inner === 1 || zm < .4 || zm > .94 ? 1 : 2;
      if (between(zm, -1.74, -1.38)) return inner === 1 || zm > -1.4 || zm < -1.72 ? 1 : 2;
    }
    return 0;
  };
  const idx = [[], [], []];
  for (let j = 0; j < z.length - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx[kind((z[j] + z[j + 1]) / 2, i)].push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex([...idx[0], ...idx[1], ...idx[2]]);
  g.computeVertexNormals();
  return idx.map(ix => { const k = g.clone(); k.setIndex(ix); return k; });
}

/** A rounded strip that follows the outline of the car: the bumpers. */
function bumper(dir, y, h, out, depth) {
  const pts = [], zEnd = dir > 0 ? FRONT : REAR, from = dir > 0 ? AXLE_F + ARCH + .04 : AXLE_R - ARCH - .04;
  const r = .15;
  for (let i = 0; i <= 6; i++) { const z = lerp(from, zEnd - dir * r, i / 6); pts.push([plan(z) - .012, z]); }
  const w = plan(zEnd) - .012;
  for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2; pts.push([w - r + r * Math.cos(a), zEnd - dir * r + dir * r * Math.sin(a)]); }
  for (let i = 1; i <= 4; i++) pts.push([(w - r) * (1 - i / 4), zEnd + dir * .012 * i / 4]);
  const line = [...pts, ...pts.slice(0, -1).reverse().map(p => [-p[0], p[1]])];
  const prof = []; const pr = Math.min(h, depth) * .42;
  for (let q = 0; q < 4; q++) for (let i = 0; i <= 3; i++) {
    const a = (q + i / 3) * Math.PI / 2;
    const cx = (q === 0 || q === 3 ? 1 : -1) * (depth / 2 - pr), cy = (q < 2 ? 1 : -1) * (h / 2 - pr);
    prof.push([cx + Math.cos(a) * pr, cy + Math.sin(a) * pr]);
  }
  const pos = [], idx = [], n = prof.length;
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
    let nx = (b[1] - a[1]) * -1, nz = b[0] - a[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    if (nx * p[0] + nz * (p[1] - (zEnd - dir * .9)) < 0) { nx = -nx; nz = -nz; }
    prof.forEach(([o, v]) => pos.push(p[0] + nx * (out + o), y + v, p[1] + nz * (out + o)));
  });
  for (let j = 0; j < line.length - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, d = b + n;
    dir > 0 ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** The dark hollow above a wheel: a half drum, open towards the outside (+z before it is turned). */
function wheelWell() {
  const back = new THREE.CircleGeometry(ARCH + .002, 28, 0, Math.PI), n = 28, pos = [], nor = [], idx = [];
  const bp = back.attributes.position;
  for (let i = 0; i < bp.count; i++) { pos.push(bp.getX(i), bp.getY(i), 0); nor.push(0, 0, 1); }
  idx.push(...back.index.array);
  const k = pos.length / 3;
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI, x = Math.cos(a) * (ARCH + .002), y = Math.sin(a) * (ARCH + .002);
    pos.push(x, y, 0, x, y, .3); nor.push(-Math.cos(a), -Math.sin(a), 0, -Math.cos(a), -Math.sin(a), 0);
    if (i < n) { const q = k + i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3, q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** Tyre and alloy, hub at the origin, axle along x. The outer face is +x. */
function wheelBatch() {
  const b = new Batch(), turn = xf(0, 0, 0, 0, 0, -Math.PI / 2);
  const tyre = [[.225, -.1], [.3, -.105], [.335, -.09], [.35, -.05], [.35, .05], [.335, .09], [.3, .105], [.225, .1]];
  b.add(new THREE.LatheGeometry(tyre.map(p => new THREE.Vector2(p[0], p[1])), 36), 0x15171b, turn);
  const rim = [[.05, .045], [.2, .05], [.215, .085], [.235, .098], [.24, .08], [.22, -.09]];
  b.add(new THREE.LatheGeometry(rim.slice(2).map(p => new THREE.Vector2(p[0], p[1])).reverse(), 36), 0xd9dde2, turn);
  b.add(new THREE.CylinderGeometry(.2, .2, .02, 28), 0x22262c, xf(-.01, 0, 0, 0, 0, -Math.PI / 2));
  b.add(new THREE.CylinderGeometry(.15, .15, .02, 24), 0x70767e, xf(.004, 0, 0, 0, 0, -Math.PI / 2)); // brake disc
  for (let i = 0; i < 5; i++) { // five split spokes
    const a = i / 5 * Math.PI * 2;
    [-.13, .13].forEach(o => b.add(roundBox(.03, .19, .036, .012, 2), 0xe3e6ea, xf(.056, Math.cos(a + o * .9) * .13, Math.sin(a + o * .9) * .13, a + o * .35, 0, 0)));
  }
  b.add(new THREE.CylinderGeometry(.045, .055, .05, 20), 0xeceff2, xf(.06, 0, 0, 0, 0, -Math.PI / 2));
  return b;
}

const plateTexture = (text, bg, ink, border) => canvasTexture(256, 64, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = border; g.lineWidth = 5; g.strokeRect(4, 4, w - 8, h - 8);
  g.fillStyle = ink; g.font = '800 40px Overpass, Arial Narrow, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 3, w - 24);
});

export const CORAL = 0xe23a26;

/**
 * Returns the car as a group with handles the drive uses:
 * wheels (spin and steer), lights (day and night), tilt (body roll and pitch),
 * body (everything you can see of it).
 */
export function buildCar({ paint = CORAL, luggage = true, env = null } = {}) {
  const car = new THREE.Group(), body = new THREE.Group(), tilt = new THREE.Group();
  car.add(body); body.add(tilt);
  const paintMat = new THREE.MeshPhysicalMaterial({ color: paint, roughness: .42, metalness: .05, clearcoat: 1, clearcoatRoughness: .08, envMap: env, envMapIntensity: .75 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: .6, envMap: env });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x18242e, roughness: .04, metalness: 0, transparent: true, opacity: .62, envMap: env, envMapIntensity: 1.5, clearcoat: 1 });
  const parts = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45, metalness: .15, envMap: env, envMapIntensity: .9 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xdfe4e8, roughness: .16, metalness: .95, envMap: env, envMapIntensity: 1.3 });
  const solid = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; tilt.add(o); return o; };

  solid(bodyGeometry(), paintMat);
  const [frame, seal, panes] = cabinGeometry();
  solid(frame, paintMat); solid(seal, trim, false);
  const g = solid(panes, glass, false); g.renderOrder = 3; g.receiveShadow = false;

  const b = new Batch(), c = new Batch();
  /* underneath, wheel wells and the cabin floor */
  b.box(1.5, .3, 3.5, 0x101216, 0, .26, 0);
  b.box(1.46, .06, 2.5, 0x1b1e23, 0, .9, -.4);
  [AXLE_F, AXLE_R].forEach(z => [-1, 1].forEach(s => {
    b.add(wheelWell(), 0x0b0c0f, xf(s * .54, WHEEL_R, z, 0, s * Math.PI / 2, 0));
    b.add(new THREE.TorusGeometry(ARCH + .004, .022, 8, 26, Math.PI), paint, xf(s * (plan(z) - .004), WHEEL_R, z, 0, Math.PI / 2, 0)); // arch lips
  }));
  /* seats, wheel and the driver: dark hair, black jacket, like the film */
  [-.36, .36].forEach(x => {
    b.add(roundBox(.5, .5, .16, .06), 0x3a2f2a, xf(x, 1.06, -.42, -.18));
    b.add(roundBox(.24, .16, .1, .04), 0x3a2f2a, xf(x, 1.33, -.47, -.1));
  });
  b.add(roundBox(1.15, .42, .16, .06), 0x3a2f2a, xf(0, 1.02, -1.18, -.2));
  b.add(roundBox(1.3, .14, .26, .05), 0x17191d, xf(0, .95, .56));
  b.add(new THREE.TorusGeometry(.17, .018, 8, 24), 0x0f1013, xf(.36, 1.06, .34, -.35));
  b.add(roundBox(.42, .42, .24, .1), 0x1c1b1f, xf(.36, 1.04, -.22, -.08));       // jacket
  b.add(new THREE.SphereGeometry(.118, 18, 14), 0xc98b62, xf(.36, 1.31, -.16, 0, 0, 0, 1, 1.12, 1));
  b.add(new THREE.SphereGeometry(.128, 18, 12, 0, Math.PI * 2, 0, Math.PI * .52), 0x271a14, xf(.36, 1.335, -.175, -.28));

  /* bumpers, grille, trim */
  const bump = [bumper(1, .455, .13, .02, .07), bumper(-1, .475, .13, .02, .07)];
  bump.forEach(k => b.add(k, 0x1a1d22));
  b.add(roundBox(.92, .15, .04, .018), 0x121418, xf(0, .665, FRONT - .012, -.1));
  c.add(roundBox(.94, .016, .03, .006, 2), 0xffffff, xf(0, .7, FRONT + .008, -.1));
  c.add(roundBox(.94, .016, .03, .006, 2), 0xffffff, xf(0, .632, FRONT + .014, -.1));
  b.add(roundBox(.62, .07, .04, .02), 0x0d0f12, xf(0, .37, FRONT - .03));
  [-1, 1].forEach(s => {
    c.add(new THREE.TorusGeometry(.118, .018, 10, 30), 0xffffff, xf(s * .585, .675, FRONT - .018, -.06));
    b.add(new THREE.CylinderGeometry(.115, .115, .05, 28), 0x20252b, xf(s * .585, .675, FRONT - .035, Math.PI / 2 - .06));
    // mirrors
    b.add(roundBox(.1, .11, .15, .045), paint, xf(s * .93, 1.0, .66, 0, s * -.12));
    b.add(roundBox(.12, .025, .04, .01, 2), 0x14161a, xf(s * .85, .97, .67));
    // door seams, handles, side strip
    [.8, -.29, -1.02].forEach((z, i) => b.add(roundBox(.004, i === 2 ? .3 : .5, .011, .001, 1), 0x7d2016, xf(s * (plan(z) - .004), i === 2 ? .79 : .67, z)));
    c.add(roundBox(.022, .026, .17, .01, 2), 0xffffff, xf(s * (HALF - .004), .795, -.1));
    c.add(roundBox(.022, .026, .15, .01, 2), 0xffffff, xf(s * (HALF - .006), .795, -.9));
    b.add(roundBox(.022, .05, 1.52, .01, 2), 0x1a1d22, xf(s * (HALF - .002), .5, .02));
    c.add(roundBox(.012, .012, 1.5, .004, 1), 0xffffff, xf(s * (HALF + .01), .5, .02));
    // roof rails
    c.add(roundBox(.03, .03, 1.5, .012, 2), 0xffffff, xf(s * .56, 1.51, -.52));
    [-1.12, .08].forEach(z => c.add(roundBox(.04, .07, .07, .012, 2), 0xffffff, xf(s * .565, 1.47, z)));
  });
  [-1.0, -.52, -.04].forEach(z => c.add(roundBox(1.16, .025, .05, .01, 2), 0xffffff, xf(0, 1.53, z)));
  c.add(new THREE.CylinderGeometry(.03, .03, .14, 14, 1, true), 0xffffff, xf(-.5, .335, REAR + .01, Math.PI / 2));
  b.add(roundBox(.5, .012, .02, .004, 1), 0x0f1114, xf(.2, .962, 1.0, 0, -.12));
  b.add(roundBox(.5, .012, .02, .004, 1), 0x0f1114, xf(-.36, .962, .98, 0, -.12));

  if (luggage) { // packed for the long way round
    const y = 1.545, bag = (w, h, d, col, x, z, ry, strap) => {
      b.add(roundBox(w, h, d, .05), col, xf(x, y + h / 2, z, 0, ry));
      [-.28, .28].forEach(k => b.add(roundBox(.045, h + .02, d + .02, .02, 2), strap, xf(x + Math.cos(ry) * k * w, y + h / 2, z - Math.sin(ry) * k * w, 0, ry)));
      b.add(roundBox(.16, .02, .05, .008, 2), strap, xf(x, y + h + .012, z, 0, ry));
    };
    bag(.86, .2, .56, 0xa9713f, .02, -.88, .03, 0x5b3a20);
    bag(.62, .17, .42, 0x2f6f73, -.18, -.27, -.05, 0xd9b66a);
    b.add(new THREE.CylinderGeometry(.105, .105, .5, 18), 0xd8a24a, xf(.32, y + .105, -.27, Math.PI / 2, 0, 0));
    [-.13, .13].forEach(k => b.add(new THREE.CylinderGeometry(.109, .109, .03, 18), 0x5b3a20, xf(.32, y + .105, -.27 + k, Math.PI / 2)));
    b.add(roundBox(.5, .05, .5, .012, 2), 0x3b2a1e, xf(.02, y + .226, -.88, 0, .16)); // a folded chess board on top
  }
  solid(b.geometry(), parts); solid(c.geometry(), chrome);

  /* lights: brighter at night, driven by setLights() */
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff7e6, emissive: 0xffe2a8, emissiveIntensity: .35, roughness: .15 });
  const tail = new THREE.MeshStandardMaterial({ color: 0x9b1712, emissive: 0xff1408, emissiveIntensity: .25, roughness: .3 });
  const reverse = new THREE.MeshStandardMaterial({ color: 0xe8e8e6, emissive: 0xffffff, emissiveIntensity: 0, roughness: .3 });
  const amber = new THREE.MeshStandardMaterial({ color: 0xe08a1e, emissive: 0xff9a2a, emissiveIntensity: .1, roughness: .3 });
  const L = new Batch(), T = new Batch(), R = new Batch(), A = new Batch();
  [-1, 1].forEach(s => {
    L.add(new THREE.SphereGeometry(.104, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0xffffff, xf(s * .585, .675, FRONT - .014, Math.PI / 2 - .06, 0, 0, 1, .34, 1));
    A.add(roundBox(.13, .05, .04, .016), 0xffffff, xf(s * .6, .5, FRONT + .012));
    T.add(roundBox(.11, .24, .05, .022), 0xffffff, xf(s * .66, .735, REAR - .004, 0, s * -.12));
    A.add(roundBox(.105, .07, .054, .018), 0xffffff, xf(s * .66, .655, REAR - .007, 0, s * -.12));
    R.add(roundBox(.1, .05, .05, .016), 0xffffff, xf(s * .545, .64, REAR - .004));
  });
  T.add(roundBox(.42, .03, .03, .01, 2), 0xffffff, xf(0, 1.385, -1.42)); // high brake light
  solid(L.geometry(), lamp, false); solid(T.geometry(), tail, false); solid(R.geometry(), reverse, false); solid(A.geometry(), amber, false);

  /* number plates: Delhi, then North Carolina once across the ocean */
  const plates = [plateTexture('DL 16 AA 2016', '#f4f4ee', '#15171b', '#15171b'), plateTexture('MEM · 2027', '#eef3fa', '#0b3b8c', '#b3232a')];
  const plateMat = new THREE.MeshStandardMaterial({ map: plates[0], roughness: .5 });
  const pg = new THREE.PlaneGeometry(.46, .115);
  const pr = solid(pg, plateMat, false); pr.position.set(0, .7, REAR - .024); pr.rotation.y = Math.PI;
  const pf = solid(pg, plateMat, false); pf.position.set(0, .5, FRONT + .07);

  /* wheels */
  const wg = wheelBatch().geometry();
  const wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .35, envMap: env, envMapIntensity: .8 });
  const wheels = [[1, AXLE_F], [-1, AXLE_F], [1, AXLE_R], [-1, AXLE_R]].map(([s, z]) => {
    const steer = new THREE.Group(), spin = new THREE.Mesh(wg, wheelMat);
    spin.castShadow = true;
    if (s < 0) steer.rotation.y = Math.PI;
    const holder = new THREE.Group();
    holder.position.set(s * .755, WHEEL_R, z);
    holder.add(steer); steer.add(spin); body.add(holder);
    return { holder, spin, side: s, front: z > 0 };
  });

  /* headlight pools and cones, only visible at night */
  const glow = glowTexture();
  const night = new THREE.Group(); car.add(night);
  const coneMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { k: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 vUv; uniform float k; void main(){ float a=pow(vUv.y,1.8)*.3*k; gl_FragColor=vec4(1.,.9,.68,a); }',
  });
  [-1, 1].forEach(s => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.35, 9, 28, 1, true), coneMat);
    cone.position.set(s * .7, .52, FRONT + 4.5); cone.rotation.x = -Math.PI / 2 + .045; cone.rotation.z = 0; cone.scale.set(1, 1, .42);
    night.add(cone);
  });
  const sprite = (x, y, z, size, color) => {
    const m = new THREE.SpriteMaterial({ map: glow, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const o = new THREE.Sprite(m); o.position.set(x, y, z); o.scale.setScalar(size); night.add(o); return m;
  };
  const head = [-1, 1].map(s => sprite(s * .585, .675, FRONT + .08, 1.1, 0xffe9b8));
  const rear = [-1, 1].map(s => sprite(s * .66, .72, REAR - .08, .9, 0xff3a22));
  const beam = new THREE.SpotLight(0xffe6b4, 0, 46, .42, .75, 1.1);
  beam.position.set(0, .9, FRONT); beam.target.position.set(0, .1, FRONT + 16);
  car.add(beam, beam.target); // never hide this: with one light fewer, every material needs a new shader and the page stalls

  /* a soft contact shadow so the car never looks like it floats */
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 5.1), new THREE.MeshBasicMaterial({ map: glow, color: 0x000000, transparent: true, opacity: .55, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2; contact.position.y = .03; contact.renderOrder = 1; car.add(contact);

  return {
    group: car, body, beam, tilt, wheels, paint: paintMat, wheelRadius: WHEEL_R, contact,
    setPlate(us) { const t = plates[us ? 1 : 0]; if (plateMat.map !== t) { plateMat.map = t; plateMat.needsUpdate = true; } },
    setLights(nightAmount, braking, reversing) {
      lamp.emissiveIntensity = lerp(.35, 5, nightAmount);
      tail.emissiveIntensity = lerp(.2, .9, nightAmount) + braking * 1.6;
      reverse.emissiveIntensity = reversing * 3;
      amber.emissiveIntensity = lerp(.1, .5, nightAmount);
      coneMat.uniforms.k.value = nightAmount;
      head.forEach(m => { m.opacity = nightAmount * .85; });
      rear.forEach(m => { m.opacity = nightAmount * .4 + braking * .35 * (.4 + nightAmount * .6); });
      beam.intensity = nightAmount * 120;
      night.visible = nightAmount > .02 || braking > .02;
    },
  };
}
