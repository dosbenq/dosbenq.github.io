/* Everything beside the road: landmarks, vehicles, trees and signs.
 * Each function adds its shapes to a Batch, standing at the batch's current origin. */
import * as THREE from './vendor/three.module.min.js';
import { Batch, xf, lerp, clamp, rng, roundBox, canvasTexture } from './kit.js';

/* ================= landmarks ================= */

/** India Gate, about three quarters of its real height. Front faces +z. */
export function indiaGate(b) {
  const stone = 0xdcb68a, dark = 0xb98a5e, base = 0xb0694a, H = 27, W = 21, D = 8;
  b.box(W + 9, .7, D + 8, base, 0, 0, 0); b.box(W + 5, .6, D + 4.5, 0xc27b58, 0, .7, 0);
  b.at(xf(0, 1.3, 0), () => {
    const s = new THREE.Shape(); s.moveTo(-W / 2, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, H - 6); s.lineTo(-W / 2, H - 6); s.closePath();
    const a = new THREE.Path(); a.moveTo(-3.6, 0); a.lineTo(-3.6, 12.4); a.absarc(0, 12.4, 3.6, Math.PI, 0, true); a.lineTo(3.6, 0); a.closePath(); s.holes.push(a);
    const g = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: false, curveSegments: 20 });
    b.add(g, stone, xf(0, 0, -D / 2));
    // ribs around the arch
    [[4.05, .35], [3.75, .18]].forEach(([r, o]) => [1, -1].forEach(k => {
      b.add(new THREE.TorusGeometry(r, .16, 6, 24, Math.PI), dark, xf(0, 12.4, k * (D / 2 + o * .3)));
      [-1, 1].forEach(q => b.box(.3, 12.4, .3, dark, q * r, 0, k * (D / 2 + o * .3)));
    }));
    [1, -1].forEach(k => { // the small side arches, seen as deep shade
      b.box(.12, 7.4, 2.6, 0x6d4a34, k * (W / 2 + .01), 0, 0);
      b.add(new THREE.CylinderGeometry(1.3, 1.3, .12, 20), 0x6d4a34, xf(k * (W / 2 + .01), 7.4, 0, 0, 0, Math.PI / 2));
      [-6.9, 6.9].forEach(x => { b.box(3.2, .3, .25, dark, x, 3.1, k * (D / 2 + .1)); b.box(3.2, .3, .25, dark, x, 14.4, k * (D / 2 + .1)); b.box(2.2, 9.6, .16, 0xe5c59c, x, 4, k * (D / 2 + .04)); });
    });
    b.box(W + 1.1, .55, D + 1.1, dark, 0, H - 6, 0); b.box(W + 1.9, .5, D + 1.9, stone, 0, H - 5.45, 0); b.box(W + .8, .4, D + .8, dark, 0, H - 4.95, 0);
    b.box(W - 1.4, 2.3, D - .8, stone, 0, H - 4.55, 0); b.box(W - .7, .4, D - .2, dark, 0, H - 2.25, 0);
    b.box(W - 5, 1.2, D - 2.2, stone, 0, H - 1.85, 0); b.box(W - 8, 1, D - 3.4, stone, 0, H - .65, 0);
    b.add(new THREE.SphereGeometry(2.6, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), dark, xf(0, H + .3, 0, 0, 0, 0, 1, .4, 1));
  });
}

/** Qutub Minar: five tapering, fluted storeys with balconies. */
export function qutub(b) {
  const tiers = [[4.3, 3.35, 15], [3.2, 2.7, 9], [2.6, 2.2, 7], [2.1, 1.75, 6], [1.65, 1.2, 5.4]];
  let y = .8; b.cyl(5.4, .8, 0x9c5a3c, 0, 0, 0, 24);
  tiers.forEach(([r0, r1, h], i) => {
    const g = new THREE.CylinderGeometry(r1, r0, h, 48, 1), p = g.attributes.position;
    if (i < 3) for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), q = 1 + .06 * Math.abs(Math.sin(a * 12)); p.setX(k, p.getX(k) * q); p.setZ(k, p.getZ(k) * q); }
    g.computeVertexNormals();
    b.add(g, i < 3 ? [0xb96542, 0xc06b47, 0xb96542][i] : 0xe6d3b8, xf(0, y + h / 2, 0));
    y += h;
    b.cyl(r1 * 1.42, .5, 0x9c5a3c, 0, y - .5, 0, 24, r1 * 1.5); b.cyl(r1 * 1.5, .7, 0xd9a47c, 0, y, 0, 24);
    y += .4;
    if (i > 2) b.cyl(r0 * 1.02, .5, 0xb96542, 0, y - h * .6, 0, 24);
  });
  b.add(new THREE.SphereGeometry(1.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xe6d3b8, xf(0, y, 0));
}

/** A sandstone tomb with a white onion dome, for the Delhi skyline. */
export function domeTomb(b, w = 20, tint = 0xc9805c) {
  b.box(w * 1.25, 1.6, w * 1.25, 0xa8623f); b.box(w, w * .48, w, tint, 0, 1.6);
  [0, 1, 2, 3].forEach(k => b.at(xf(0, 1.6, 0, 0, k * Math.PI / 2), () => {
    b.box(w * .3, w * .4, .3, 0x5f3524, 0, 0, w / 2); b.box(w * .4, w * .54, .5, 0xe8d5bd, 0, 0, w / 2 - .1);
    b.box(w * .26, w * .36, .3, 0x5f3524, 0, 0, w / 2 + .1);
    [-.34, .34].forEach(x => b.box(w * .14, w * .2, .3, 0x5f3524, x * w, w * .05, w / 2));
    b.cyl(w * .06, w * .1, 0xe8d5bd, w * .42, w * .48, w * .42, 8); b.ball(w * .07, 0xf2e9da, w * .42, w * .6, w * .42, 1);
  }));
  b.cyl(w * .24, w * .16, 0xe8d5bd, 0, 1.6 + w * .48, 0, 24);
  const dome = [[.235, 0], [.27, .06], [.268, .13], [.22, .22], [.12, .3], [.03, .36], [.008, .44], [0, .46]].map(p => new THREE.Vector2(p[0] * w, p[1] * w));
  b.add(new THREE.LatheGeometry(dome, 28), 0xf6efe2, xf(0, 1.6 + w * .64, 0));
}

/** The Lotus Temple: three rings of white petals. */
export function lotus(b) {
  b.cyl(20, 1, 0xd8cdb8, 0, 0, 0, 9); b.cyl(16, .25, 0x7fb4c4, 0, 1, 0, 9);
  const petal = (h, w, lean) => {
    const g = new THREE.PlaneGeometry(1, 1, 6, 8), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2, v = p.getY(i) + .5, half = w * Math.pow(Math.sin(Math.min(1, .16 + v * .84) * Math.PI), .75) * (1 - v * .25);
      p.setXYZ(i, u * half, v * h, lean * Math.sin(v * 1.9) * (1 - .22 * u * u) - Math.abs(u) * half * .35);
    }
    g.computeVertexNormals(); return g;
  };
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2;
    [[petal(9, 4.4, 3.4), 9.5, 0, 0], [petal(13, 4.2, 2.2), 6.6, .5, .35], [petal(18, 3.5, -1.6), 4.6, .5, 0]].forEach(([g, r, tw]) => {
      const an = a + tw * Math.PI / 9 * 2 * .5; const m = xf(Math.sin(an) * r, 1, Math.cos(an) * r, 0, an);
      b.add(g, 0xfbf7ee, m); const back = g.clone(); back.setIndex([...g.index.array].reverse()); const n = back.attributes.normal; for (let k = 0; k < n.count; k++) n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k)); b.add(back, 0xeee6d6, m);
    });
  }
}

/** Duke Chapel. The tower faces +z; gl is a second batch for the glowing windows. */
export function dukeChapel(b, gl) {
  const st = 0xa39a84, dk = 0x7e7663, lt = 0xb9b09a;
  const lancet = (x, y, z, w, h, ry = 0) => gl.at(xf(x, y, z, 0, ry), () => {
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h * .7); s.quadraticCurveTo(w / 2, h * .92, 0, h); s.quadraticCurveTo(-w / 2, h * .92, -w / 2, h * .7); s.closePath();
    gl.add(new THREE.ShapeGeometry(s, 6), 0xffffff);
  });
  const pin = (x, y, z, r, h) => { b.box(r * 1.5, h * .35, r * 1.5, lt, x, y, z); b.cone(r, h * .75, dk, x, y + h * .35, z, 4, Math.PI / 4); };
  // tower
  b.box(11, 40, 11, st, 0, 0, 0);
  [-1, 1].forEach(sx => [-1, 1].forEach(sz => {
    b.box(2.6, 41, 2.6, lt, sx * 5.2, 0, sz * 5.2);
    b.box(3.4, 24, 1.5, dk, sx * 6.1, 0, sz * 5.2); b.box(1.5, 24, 3.4, dk, sx * 5.2, 0, sz * 6.1);
    pin(sx * 5.2, 41, sz * 5.2, 1.5, 8);
  }));
  [0, 1, 2, 3].forEach(k => b.at(xf(0, 0, 0, 0, k * Math.PI / 2), () => {
    b.box(9, .7, .6, dk, 0, 24, 5.6); b.box(9, .7, .6, dk, 0, 38.6, 5.6);
    for (let i = -2; i <= 2; i++) b.box(1, 1.7, .7, lt, i * 1.75, 40, 5.3);
    pin(0, 40.4, 5.2, .8, 4.4);
    [-1.7, 1.7].forEach(x => b.box(.5, 13, .5, lt, x * 2, 25, 5.55));
  }));
  [0, 1, 2, 3].forEach(k => gl.at(xf(0, 0, 0, 0, k * Math.PI / 2), () => { [-1.75, 1.75].forEach(x => { lancet(x, 26, 5.56, 2.1, 11.5); }); lancet(0, 15, 5.56, 1.6, 7); }));
  // door and the great window
  b.box(5.4, 8.4, 1.2, lt, 0, 0, 5.6); lancet(0, .3, 6.26, 3, 6.6);
  // nave
  const roofG = (w, h, d) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); return g; };
  b.box(13, 14, 46, st, 0, 0, -28); b.add(roofG(14, 6.5, 46), 0x55524a, xf(0, 14, -51));
  b.box(34, 14, 12, st, 0, 0, -38); b.add(roofG(13, 6.5, 34), 0x55524a, xf(-17, 14, -38, 0, Math.PI / 2));
  for (let i = 0; i < 6; i++) [-1, 1].forEach(s => {
    b.box(1.6, 12, 1, dk, s * 7.2, 0, -8 - i * 4.4); pin(s * 7.2, 12, -8 - i * 4.4, .7, 3.6);
    lancet(s * 6.56, 3.4, -10.2 - i * 4.4, 1.9, 8.4, s * Math.PI / 2);
  });
  lancet(-17.06, 3, -38, 5, 10, -Math.PI / 2); lancet(17.06, 3, -38, 5, 10, Math.PI / 2);
}

/** The low railway bridge on South Gregson Street, with its yellow crash beam. */
export function lowBridge(b, span = 17) {
  const steel = 0x5a6b66, conc = 0x9b968a;
  [-1, 1].forEach(s => { b.box(3, 5.2, 7, conc, s * (span / 2 + 1.5), 0, 0); b.box(3.6, .5, 7.6, 0x857f73, s * (span / 2 + 1.5), 5.2, 0); });
  b.box(span + 7, 1.7, .5, steel, 0, 4.15, 3); b.box(span + 7, 1.7, .5, steel, 0, 4.15, -3); b.box(span + 7, .3, 6, 0x3d4744, 0, 4.3, 0);
  for (let i = -10; i <= 10; i++) [3.28, -3.28].forEach(z => b.box(.12, 1.7, .12, 0x4a5955, i * (span + 6) / 21, 4.15, z));
  [3, -3].forEach(z => { b.box(span + 7, .16, .8, 0x4a5955, 0, 5.8, z); b.box(span + 7, .16, .8, 0x4a5955, 0, 4.05, z); });
  [-.9, .9].forEach(z => b.box(60, .16, .12, 0x9a9a98, 0, 6.2, z));                                   // rails
  for (let i = -24; i <= 24; i++) b.box(.3, .14, 3, 0x4b3a2c, i * 1.2, 6.06, 0);                        // sleepers
  [-1, 1].forEach(s => { b.box(20, 6, 9, 0x5c6b48, s * (span / 2 + 13), 0, 0); });                      // embankment
  // crash beam, a few metres before the bridge
  [-1, 1].forEach(z => {
    b.at(xf(0, 0, z * 9.5), () => {
      [-1, 1].forEach(s => b.box(.5, 4.4, .5, 0x8a8f8c, s * (span / 2 - .6), 0, 0));
      for (let i = 0; i < 12; i++) b.box(span / 12, .62, .5, i % 2 ? 0x1c1c1c : 0xf2b91f, -span / 2 + (i + .5) * span / 12, 3.76, 0);
    });
  });
}

/** Chess pieces as sculptures. r is the base radius. */
export function chessPiece(b, kind, color, r = 1.5) {
  const v = p => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0] * r, q[1] * r)), 28);
  const foot = [[0, 0], [1, 0], [1.02, .22], [.86, .34], [.88, .5], [.62, .66], [.46, .95]];
  if (kind === 'pawn') b.add(v([...foot, [.32, 1.7], [.3, 1.95], [.56, 2.05], [.5, 2.18], [.36, 2.24], [.52, 2.5], [.55, 2.75], [.42, 3.05], [.2, 3.2], [0, 3.24]]), color);
  if (kind === 'rook') { b.add(v([...foot, [.42, 2.3], [.46, 2.5], [.72, 2.62], [.72, 3.35], [.54, 3.35], [.54, 3.05], [0, 3.05]]), color); }
  if (kind === 'bishop') { b.add(v([...foot, [.34, 2.3], [.3, 2.5], [.6, 2.62], [.52, 2.76], [.34, 2.84], [.54, 3.2], [.5, 3.6], [.28, 4.05], [.1, 4.2], [.14, 4.34], [.1, 4.48], [0, 4.52]]), color); }
  if (kind === 'queen' || kind === 'king') {
    b.add(v([...foot, [.4, 2.4], [.34, 3.1], [.68, 3.26], [.6, 3.42], [.4, 3.5], [.5, 4.1], [.72, 4.55], [.62, 4.6], [.3, 4.72], [.12, 4.95], [0, 5]]), color);
    if (kind === 'king') { b.box(.16 * r, .72 * r, .16 * r, color, 0, 4.9 * r, 0); b.box(.5 * r, .16 * r, .16 * r, color, 0, 5.2 * r, 0); }
    else for (let i = 0; i < 8; i++) b.ball(.1 * r, color, Math.cos(i * Math.PI / 4) * .68 * r, 4.62 * r, Math.sin(i * Math.PI / 4) * .68 * r, 1);
  }
  if (kind === 'knight') {
    b.add(v([...foot, [.5, 1.05], [0, 1.1]]), color);
    const s = new THREE.Shape();
    s.moveTo(-.55, 1); s.lineTo(.62, 1); s.bezierCurveTo(.74, 1.7, .86, 2.4, .62, 3); s.bezierCurveTo(.5, 3.4, .2, 3.68, -.08, 3.72);
    s.lineTo(-.12, 4); s.lineTo(-.3, 3.66); s.bezierCurveTo(-.55, 3.5, -.66, 3.2, -.78, 2.95); s.lineTo(-1.02, 2.62); s.bezierCurveTo(-1.08, 2.4, -.92, 2.26, -.74, 2.36);
    s.lineTo(-.42, 2.52); s.bezierCurveTo(-.24, 2.5, -.12, 2.46, -.02, 2.36); s.bezierCurveTo(-.08, 1.9, -.5, 1.6, -.55, 1);
    b.add(new THREE.ExtrudeGeometry(s, { depth: .44, bevelEnabled: true, bevelThickness: .13, bevelSize: .09, bevelSegments: 3, curveSegments: 8 }), color, xf(0, 0, -.22 * r, 0, 0, 0, r));
  }
}

/* ================= vehicles (all face +z) ================= */

const tyre = (b, x, z, r = .34, w = .22) => { b.add(new THREE.CylinderGeometry(r, r, w, 18), 0x17191c, xf(x, r, z, 0, 0, Math.PI / 2)); b.add(new THREE.CylinderGeometry(r * .55, r * .55, w + .02, 14), 0xb9bdc2, xf(x, r, z, 0, 0, Math.PI / 2)); };

/** A Delhi auto-rickshaw: green body, yellow top. */
export function autoRickshaw(b) {
  const G = 0x2f8a4a, Y = 0xf3b81e, K = 0x1b1d20;
  tyre(b, 0, 1.02, .24, .13); tyre(b, .56, -.72, .25, .14); tyre(b, -.56, -.72, .25, .14);
  b.add(roundBox(1.25, .58, 1.3, .12), G, xf(0, .6, -.62)); b.add(roundBox(1.2, .1, 1.5, .04), K, xf(0, .36, .1));
  b.add(roundBox(1.0, .72, .3, .13), G, xf(0, .72, .92, -.16)); b.add(roundBox(.5, .3, .5, .1), G, xf(0, .42, 1.05));
  b.add(roundBox(1.28, .16, 2.05, .07), Y, xf(0, 1.72, -.18)); b.add(roundBox(1.26, .66, .1, .04), Y, xf(0, 1.34, -1.2));
  [-1, 1].forEach(s => { b.add(roundBox(.06, .6, .5, .025), Y, xf(s * .6, 1.4, -.95)); b.box(.05, .84, .05, K, s * .56, .88, .82, 0, -.1); b.box(.05, .72, .05, K, s * .6, .95, -.62); });
  b.box(.98, .5, .02, 0x9fc3cf, 0, 1.14, .84, 0, -.1);
  b.add(roundBox(1.02, .4, .2, .06), 0x3a3f45, xf(0, 1.0, -.98)); b.add(roundBox(1.02, .16, .46, .05), 0x3a3f45, xf(0, .86, -.72));
  b.add(new THREE.SphereGeometry(.09, 12, 8), 0xfff3cf, xf(0, .84, 1.1));
  b.add(roundBox(.3, .5, .24, .08), 0x9a7b52, xf(0, 1.05, .12)); b.add(new THREE.SphereGeometry(.12, 12, 10), 0x8a5a3c, xf(0, 1.42, .14)); // driver in khaki
}

/** A European tractor and trailer, for the traffic-sign chapter. */
export function euTruck(b, cab = 0x2e5f8a) {
  const K = 0x17191d, W = 0xeef1f2;
  b.add(roundBox(2.4, 2.75, 2.1, .16), cab, xf(0, 2.15, 4.3)); b.add(roundBox(2.3, .55, 1.5, .2), cab, xf(0, 3.72, 4.05));
  b.box(2.1, .95, .06, 0x1a2630, 0, 2.35, 5.33); b.add(roundBox(2.36, .7, .12, .05), K, xf(0, 1.35, 5.36)); b.add(roundBox(2.44, .42, .3, .08), 0x2a2e33, xf(0, .72, 5.3));
  [-1, 1].forEach(s => { b.box(.05, .8, .8, 0x1a2630, s * 1.19, 2.45, 4.6); b.add(roundBox(.34, .2, .1, .04), 0xfff4d6, xf(s * .85, .98, 5.42)); b.add(roundBox(.14, .5, .24, .05), K, xf(s * 1.42, 2.65, 5.15)); });
  for (let i = 0; i < 4; i++) b.box(1.7, .05, .04, 0xb7bdc2, 0, 1.12 + i * .15, 5.43);
  b.box(2.2, .3, 9.4, K, 0, .85, -1.2);
  b.add(roundBox(2.5, 2.72, 8.9, .05), W, xf(0, 2.52, -1.6)); b.box(2.52, .22, 8.8, cab, 0, 1.25, -1.6);
  [[4.6], [2.2], [-3.2], [-4.3], [-5.4]].forEach(([z]) => [-1, 1].forEach(s => tyre(b, s * 1.02, z, .5, .34)));
  b.box(.3, .16, .05, 0xc2261a, .9, .95, -6.08); b.box(.3, .16, .05, 0xc2261a, -.9, .95, -6.08);
}

/** The kind of painted lorry you share an Indian highway with. */
export function indianTruck(b) {
  const O = 0xe2672a, B = 0x2467a8, Y = 0xf4c22b, K = 0x1a1c1f, R = 0xc6322a;
  b.add(roundBox(2.3, 1.5, 1.7, .12), O, xf(0, 1.65, 3.1)); b.add(roundBox(2.4, .6, 1.5, .1), Y, xf(0, 2.65, 2.95)); b.box(2.42, .5, .2, B, 0, 2.95, 3.65);
  b.box(1.95, .55, .06, 0x1c2831, 0, 1.75, 3.94); b.add(roundBox(2.35, .4, .25, .07), Y, xf(0, .8, 3.95)); b.add(roundBox(1.3, .5, .08, .04), 0xd9dde0, xf(0, 1.24, 3.97));
  [-1, 1].forEach(s => { b.add(new THREE.SphereGeometry(.13, 12, 8), 0xfff3cf, xf(s * .85, 1.18, 3.96)); b.box(.05, .5, .7, 0x1c2831, s * 1.15, 1.75, 3.2); b.box(.07, .9, 5.9, B, s * 1.2, 1.2, -.75); b.box(.08, .5, 5.9, O, s * 1.2, 2.1, -.75); b.box(.09, .14, 5.9, Y, s * 1.2, 2.0, -.75); for (let i = 0; i < 6; i++) b.box(.1, 1.5, .1, K, s * 1.22, 1.15, -3.5 + i * 1.1); for (let i = 0; i < 5; i++) b.add(new THREE.CylinderGeometry(.24, .24, .03, 8), i % 2 ? R : Y, xf(s * 1.25, 1.62, -2.95 + i * 1.1, 0, 0, Math.PI / 2)); });
  b.box(2.3, .3, 6, K, 0, .9, -.8); b.box(2.4, 1.5, .1, B, 0, 1.15, -3.72);
  b.add(roundBox(2.2, .9, 5.6, .3), 0xb79a63, xf(0, 2.75, -.8));
  [[3.1], [-1.8], [-2.9]].forEach(([z]) => [-1, 1].forEach(s => tyre(b, s * .98, z, .48, .32)));
}

export function bus(b, main = 0xc23b2e, len = 9) {
  b.add(roundBox(2.4, 2.5, len, .18), main, xf(0, 1.72, 0)); b.box(2.44, .9, len - 1.1, 0x1c2832, 0, 1.72, -.1); b.box(2.1, 1.25, .06, 0x1c2832, 0, 1.5, len / 2 - .01); b.box(2.46, .16, len - .3, 0xf0ead8, 0, 1.36, 0);
  for (let i = 0; i < 7; i++) b.box(2.46, .92, .12, main, 0, 1.71, -len / 2 + 1.1 + i * (len - 2.2) / 6);
  [-1, 1].forEach(s => { [len * .32, -len * .3].forEach(z => tyre(b, s * 1.02, z, .46, .3)); b.add(roundBox(.3, .16, .06, .03), 0xfff3cf, xf(s * .85, .86, len / 2 + .01)); });
}

/** A plain car for traffic, light enough to have several on the road. */
export function plainCar(b, color, taxi = false) {
  b.add(roundBox(1.72, .56, 4.1, .16), color, xf(0, .64, 0)); b.add(roundBox(1.5, .56, 2.15, .2), 0x1d2a33, xf(0, 1.1, -.25)); b.add(roundBox(1.36, .1, 1.5, .05), taxi ? 0xf3b81e : color, xf(0, 1.38, -.28));
  [-1, 1].forEach(s => { [-.98, .12].forEach(z => b.box(.05, .5, .09, color, s * .74, .88, z)); [1.28, -1.28].forEach(z => tyre(b, s * .77, z, .33, .2)); b.add(roundBox(.32, .13, .06, .03), 0xfff3cf, xf(s * .6, .72, 2.04)); b.add(roundBox(.3, .13, .06, .03), 0xb5241a, xf(s * .62, .74, -2.04)); });
}

export function boxTruck(b, color = 0xf1efe7, stripe = 0xf08a1f) {
  b.add(roundBox(2.1, 1.5, 1.7, .16), color, xf(0, 1.25, 2.6)); b.box(1.8, .62, .06, 0x1c2831, 0, 1.4, 3.44); b.add(roundBox(2.35, 2.6, 5, .05), color, xf(0, 2.25, -.8)); b.box(2.38, .34, 4.9, stripe, 0, 2.1, -.8);
  b.box(2.1, .3, 6.6, 0x1a1c1f, 0, .6, 0); b.add(roundBox(2.15, .26, .2, .06), 0x3b4046, xf(0, .62, 3.45));
  [-1, 1].forEach(s => { [2.5, -2.1].forEach(z => tyre(b, s * .92, z, .4, .28)); b.box(.05, .5, .7, 0x1c2831, s * 1.05, 1.5, 2.8); b.add(roundBox(.26, .16, .06, .03), 0xfff3cf, xf(s * .78, .98, 3.46)); });
}

export function metroCar(b, stripe = 0xd8402f, len = 17) {
  b.add(roundBox(2.8, 2.9, len, .3), 0xdde2e6, xf(0, 1.75, 0)); b.box(2.84, .85, len - 1.4, 0x1d2932, 0, 1.75, 0); b.box(2.86, .26, len - .8, stripe, 0, 1.1, 0);
  for (let i = 0; i < 5; i++) b.box(2.87, 1.9, .12, 0xb9c1c8, 0, .72, -len / 2 + 2.4 + i * (len - 4.8) / 4);
}

/** The freighter that takes the car across the ocean: nose and tail both open. */
export function buildPlane(mat, glassMat, tailTexture) {
  const plane = new THREE.Group(), W = 0xf4f1ea, C = 0xe23a26, G = 0xc9cdd0, K = 0x23272c;
  const R = 2.5, CY = 2.95, FLOOR = 1.55;
  const tube = (z0, z1, r0, r1, y0, y1, color, a0 = 0, a1 = Math.PI * 2, seg = 36, inner = true) => {
    const pos = [], idx = [], n = 8;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= seg; i++) { const t = j / n, a = lerp(a0, a1, i / seg), r = lerp(r0, r1, t); pos.push(Math.sin(a) * r, lerp(y0, y1, t) + Math.cos(a) * r, lerp(z0, z1, t)); }
    for (let j = 0; j < n; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const out = [[g, color]];
    if (inner) { const k = g.clone(); k.setIndex([...idx].reverse()); const q = k.attributes.normal; for (let i = 0; i < q.count; i++) q.setXYZ(i, -q.getX(i), -q.getY(i), -q.getZ(i)); out.push([k, 0x8d9499]); }
    return out;
  };
  const put = (b, list, m) => list.forEach(([g, c]) => b.add(g, c, m));
  const b = new Batch();
  put(b, tube(-8, 7.6, R, R, CY, CY, W));
  b.box(3.7, .16, 15.6, 0x6b7177, 0, FLOOR - .16, -.2);
  // coral cheat line and windows
  [-1, 1].forEach(s => { b.add(new THREE.CylinderGeometry(R + .02, R + .02, 15.6, 6, 1, true, s > 0 ? 1.46 : Math.PI + 1.46, .16), C, xf(0, CY, -.2, Math.PI / 2, 0, 0, 1, 1, 1)); for (let i = 0; i < 7; i++) b.add(new THREE.CylinderGeometry(.17, .17, .05, 14), K, xf(s * (R - .1), CY + .85, -5 + i * 1.7, 0, 0, Math.PI / 2 - s * .32)); });
  // upswept tail (upper shell) and fin
  put(b, tube(-15, -8, .9, R, CY + 1.7, CY, W, -Math.PI * .62, Math.PI * .62));
  b.add(new THREE.SphereGeometry(.9, 18, 12), W, xf(0, CY + 1.7, -15));
  const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(5.2, 0); fin.lineTo(2.2, 5.6); fin.lineTo(-.4, 5.6); fin.closePath();
  b.add(new THREE.ExtrudeGeometry(fin, { depth: .34, bevelEnabled: true, bevelSize: .06, bevelThickness: .08, bevelSegments: 2 }), C, xf(.17, CY + 2.1, -15.4, 0, -Math.PI / 2));
  b.add(roundBox(9.6, .2, 2, .09), W, xf(0, CY + 7.6, -15.1)); b.add(roundBox(9.7, .22, .5, .1), C, xf(0, CY + 7.6, -14.2));
  // wings, engines, landing gear pods
  b.add(roundBox(2.7, .9, 4.6, .4), W, xf(0, CY + 2.35, .4));
  [-1, 1].forEach(s => {
    const g = new THREE.BoxGeometry(13.6, .34, 3, 8, 1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = (p.getX(i) + 6.8) / 13.6; p.setZ(i, p.getZ(i) * lerp(1, .52, t)); p.setY(i, p.getY(i) * lerp(1.2, .5, t) + t * .2); }
    g.computeVertexNormals(); b.add(g, W, s > 0 ? xf(1 + 6.8, CY + 2.62, .4) : new THREE.Matrix4().makeScale(-1, 1, 1).multiply(xf(1 + 6.8, CY + 2.62, .4)));
    b.add(roundBox(1.6, .24, 1.7, .1), C, xf(s * 14.2, CY + 2.86, .4));
    [4.4, 8.9].forEach(x => { b.add(new THREE.CapsuleGeometry(.62, 2.7, 6, 18), G, xf(s * x, CY + 2.3, 1.3, Math.PI / 2)); b.add(new THREE.CylinderGeometry(.5, .5, .1, 18), K, xf(s * x, CY + 2.3, 3.2, Math.PI / 2)); });
    b.add(new THREE.CapsuleGeometry(.85, 4.6, 6, 16), W, xf(s * 2.45, 1.5, -.6, Math.PI / 2, 0, 0, 1, 1, .9));
  });
  const body = b.mesh(mat); plane.add(body);
  // landing gear, folded away in the air
  const lg = new Batch(); [-1, 1].forEach(s => [-1.7, 0].forEach(z => tyre(lg, s * 2.35, z, .52, .4)));
  [-.3, .3].forEach(x => tyre(lg, x, 6.4, .4, .24)); lg.box(.18, 1.2, .18, G, 0, .5, 6.4);
  const gear = lg.mesh(mat); plane.add(gear);
  // rear ramp, hinged at the cargo floor
  const ramp = new THREE.Group(); ramp.position.set(0, FLOOR - .08, -8);
  const rb = new Batch(); rb.box(3.3, .14, 5.6, 0x7b8186, 0, -.07, -2.8); for (let i = 0; i < 8; i++) rb.box(3, .04, .1, 0x565c61, 0, .06, -.6 - i * .62);
  ramp.add(rb.mesh(mat)); plane.add(ramp);
  // the lower half of the tail, which folds up inside when the ramp comes down
  const belly = new THREE.Group(); belly.position.set(0, CY + 1.7, -15);
  const bb = new Batch(); put(bb, tube(0, 7, .9, R, 0, -1.7, W, Math.PI * .6, Math.PI * 1.4)); belly.add(bb.mesh(mat)); plane.add(belly);
  // nose visor, hinged above the cargo hold, with the cockpit on top
  const visor = new THREE.Group(); visor.position.set(0, CY + 1.9, 7.6);
  const vb = new Batch(); vb.at(xf(0, -1.9 - CY, -7.6), () => {
    const nose = new THREE.SphereGeometry(R, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2);
    vb.add(nose, W, xf(0, CY, 7.6, Math.PI / 2, 0, 0, 1, 1.75, 1));
    const inn = nose.clone(); inn.setIndex([...nose.index.array].reverse()); const q = inn.attributes.normal; for (let i = 0; i < q.count; i++) q.setXYZ(i, -q.getX(i), -q.getY(i), -q.getZ(i)); vb.add(inn, 0x8d9499, xf(0, CY, 7.62, Math.PI / 2, 0, 0, .985, 1.72, .985));
    vb.add(new THREE.SphereGeometry(.62, 18, 12), C, xf(0, CY, 11.4, 0, 0, 0, 1, 1, .95));
    [-1.05, -.35, .35, 1.05].forEach(x => vb.add(roundBox(.62, .5, .08, .06), K, xf(x, CY + 1.55 - Math.abs(x) * .2, 9.75 - Math.abs(x) * .32, -.85, x * .42)));
  });
  visor.add(vb.mesh(mat)); plane.add(visor);
  const front = new THREE.Group(); front.position.set(0, FLOOR - .08, 7.6);
  const fb = new Batch(); fb.box(3.2, .14, 5.6, 0x7b8186, 0, -.07, 2.8); front.add(fb.mesh(mat)); plane.add(front);
  // propellers
  const props = []; const pb = new Batch(); [0, 1, 2, 3].forEach(i => pb.add(roundBox(.26, 1.75, .06, .025, 2), K, new THREE.Matrix4().makeRotationZ(i * Math.PI / 2).multiply(xf(0, .95, 0, 0, .3)))); pb.add(new THREE.ConeGeometry(.24, .6, 14), C, xf(0, 0, .2, Math.PI / 2));
  const pg = pb.geometry();
  const disc = new THREE.MeshBasicMaterial({ color: 0xdfe3e6, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  [-8.9, -4.4, 4.4, 8.9].forEach(x => { const m = new THREE.Mesh(pg, mat); m.position.set(x, CY + 2.3, 3.4); plane.add(m); props.push(m); const d = new THREE.Mesh(new THREE.CircleGeometry(1.8, 28), disc); d.position.set(x, CY + 2.3, 3.42); plane.add(d); });
  // name on the side
  if (tailTexture) [-1, 1].forEach(s => { const m = new THREE.Mesh(new THREE.PlaneGeometry(6.4, .8), new THREE.MeshLambertMaterial({ map: tailTexture, transparent: true })); m.position.set(s * (R + .03), CY + .02, -1); m.rotation.y = s * Math.PI / 2; m.position.y = CY + .1; m.position.x = s * (R + .035); plane.add(m); });
  return { group: plane, ramp, belly, visor, front, gear, props, disc, floor: FLOOR };
}

/* ================= trees ================= */

export const TREES = {
  round() { const b = new Batch(); b.cyl(.22, 2.6, 0x7a5a41, 0, 0, 0, 7, .15); b.ball(1.7, 0x5f8f45, 0, 3.7, 0, 1); b.ball(1.25, 0x6fa04e, 1, 3.1, .4, 1); b.ball(1.2, 0x55843e, -.95, 3.2, -.4, 1); b.ball(1.1, 0x7aab55, .1, 4.7, .3, 1); return b.geometry(); },
  jamun() { const b = new Batch(); b.cyl(.28, 2.8, 0x6e5240, 0, 0, 0, 7, .2); b.ball(2.3, 0x4e7f3f, 0, 4.7, 0, 1, .85); b.ball(1.7, 0x5c9048, 1.2, 4, .8, 1, .85); b.ball(1.7, 0x477639, -1.3, 4.1, -.5, 1, .85); b.ball(1.5, 0x69a050, .2, 5.9, -.2, 1, .8); return b.geometry(); },
  tall() { const b = new Batch(); b.cyl(.2, 6, 0xb3a58f, 0, 0, 0, 6, .1); [[0, 6.2, 1.2], [.6, 5, .95], [-.6, 5.5, .9], [.1, 7.6, .95], [-.3, 4.2, .7]].forEach(([x, y, r], i) => b.ball(r, [0x7f9d62, 0x8fae6c][i % 2], x, y, i % 2 ? .3 : -.3, 1, 1.25)); return b.geometry(); },
  palm() {
    const b = new Batch(); let x = 0, y = 0;
    for (let i = 0; i < 6; i++) { b.add(new THREE.CylinderGeometry(.16 - i * .012, .18 - i * .012, 1.3, 7), i % 2 ? 0x9b7f5e : 0x8c7152, xf(x, y + .62, 0, 0, 0, -.05 * i)); x += .05 * i * 1.2; y += 1.2; }
    for (let i = 0; i < 9; i++) { // fronds: folded strips that droop
      const a = i / 9 * Math.PI * 2 + .2, pos = [], idx = [], L = 2.9;
      for (let k = 0; k <= 5; k++) { const t = k / 5, w = .5 * Math.sin((t * .86 + .1) * Math.PI), d = L * t, h = .75 * Math.sin(t * 1.9) - 1.5 * t * t; [-1, 0, 1].forEach(q => pos.push(q * w, h - Math.abs(q) * w * .5, d)); if (k < 5) { const o = k * 3; idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o + 1, o + 2, o + 4, o + 2, o + 5, o + 4); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex([...idx, ...idx.map((_, j) => idx[j - (j % 3) + [0, 2, 1][j % 3]])]); const n = new Float32Array(pos.length); for (let j = 1; j < n.length; j += 3) n[j] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
      b.add(g, i % 2 ? 0x5c9447 : 0x6ca653, xf(x, y, 0, 0, a));
    }
    b.ball(.16, 0x9a6a35, x + .15, y - .15, .12, 1); b.ball(.16, 0x9a6a35, x - .15, y - .18, -.05, 1);
    return b.geometry();
  },
  gulmohar() { const b = new Batch(); b.cyl(.26, 2.4, 0x7a6350, 0, 0, 0, 7, .18); [-1, 1].forEach(s => b.add(new THREE.CylinderGeometry(.09, .14, 2.2, 6), 0x7a6350, xf(s * .7, 3, 0, 0, 0, -s * .75))); [[0, 4.5, 0, 1.9], [1.7, 4.1, .3, 1.4], [-1.7, 4.15, -.2, 1.45], [.3, 4.2, 1.6, 1.3], [-.3, 4.2, -1.6, 1.3]].forEach(([x, y, z, r], i) => b.ball(r, [0xe5572f, 0xef7034, 0xd94a2b, 0xf0843e, 0x7da04c][i], x, y, z, 1, .5)); return b.geometry(); },
  pine() { const b = new Batch(); b.cyl(.24, 7, 0x6b4e3a, 0, 0, 0, 6, .12); [[1.7, 2.6, 5.1], [1.45, 2.5, 6.6], [1.1, 2.4, 8.1], [.7, 2.1, 9.5]].forEach(([r, h, y], i) => b.cone(r, h, [0x3f6b46, 0x477750, 0x3b6543, 0x4d8057][i], 0, y, 0, 7, i)); return b.geometry(); },
  oak() { const b = new Batch(); b.cyl(.3, 2.6, 0x6a5242, 0, 0, 0, 7, .22); b.ball(2.1, 0x5d8a48, 0, 4.2, 0, 1); b.ball(1.6, 0x6b9a51, 1.4, 3.6, .5, 1); b.ball(1.6, 0x527d40, -1.4, 3.7, -.4, 1); b.ball(1.5, 0x75a45a, 0, 5.6, .2, 1); b.ball(1.3, 0x5d8a48, .2, 3.6, -1.5, 1); return b.geometry(); },
  bush() { const b = new Batch(); b.ball(.8, 0x6a9a4c, 0, .5, 0, 1, .8); b.ball(.6, 0x5b8a42, .7, .4, .2, 1, .8); b.ball(.55, 0x7bab58, -.6, .4, -.1, 1, .8); return b.geometry(); },
  cloud: () => cloudGeometry(3),
};

/** A soft, flat-bottomed cloud. */
export function cloudGeometry(seed) {
  const b = new Batch(), r = rng(seed * 31 + 7), ball = new THREE.SphereGeometry(1, 18, 12);
  [[0, 5], [5.2, 3.9], [-5, 3.8], [9.6, 2.5], [-9.2, 2.6], [2.6, 3.8], [-2.4, 3.6]].forEach(([x, q], i) => { const k = q * (.85 + r() * .35); b.add(ball, 0xffffff, xf(x + r() - .5, k * .42 + (i > 4 ? 1.8 : 0), (r() - .5) * 3, 0, 0, 0, k, k * .74, k)); });
  for (let i = 1; i < b.pos.length; i += 3) if (b.pos[i] < 0) b.pos[i] *= .18;
  return b.geometry();
}

/* ================= signs ================= */

const F = 'Overpass, "Highway Gothic", Arial, sans-serif';
function plate(g, w, h, bg, edge = '#fff', r = 22, inset = 9) {
  g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, w, h, r + inset); g.fill();
  g.strokeStyle = edge; g.lineWidth = 6; g.beginPath(); g.roundRect(inset, inset, w - inset * 2, h - inset * 2, r); g.stroke();
}
/** A road sign. lines: [{t, size, y, x, align, color, font, weight}] in a w by h canvas. */
export function signTexture(w, h, bg, lines, { edge = '#fff', arrow = null } = {}) {
  return canvasTexture(w, h, g => {
    plate(g, w, h, bg, edge);
    lines.forEach(l => {
      g.fillStyle = l.color || '#fff'; g.textAlign = l.align || 'center'; g.textBaseline = 'middle';
      g.font = `${l.weight || 800} ${l.size}px ${l.font ? l.font + ', ' : ''}${F}`;
      g.fillText(l.t, l.x ?? w / 2, l.y, w - 50);
    });
    if (arrow) { const [x, y, s, rot] = arrow; g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * .8, -s * .1); g.lineTo(s * .3, -s * .1); g.lineTo(s * .3, s); g.lineTo(-s * .3, s); g.lineTo(-s * .3, -s * .1); g.lineTo(-s * .8, -s * .1); g.closePath(); g.fill(); g.restore(); }
  });
}
export const speedTexture = (n, known = true) => canvasTexture(128, 128, g => {
  g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fillStyle = known ? '#fff' : '#cfd3d6'; g.fill();
  g.lineWidth = 15; g.strokeStyle = known ? '#d3261c' : '#9aa1a6'; g.beginPath(); g.arc(64, 64, 53, 0, 7); g.stroke();
  g.fillStyle = known ? '#17191c' : '#8b9297'; g.font = `800 58px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(known ? n : '?', 64, 69);
});
