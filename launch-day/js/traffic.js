// Everything that moves: cars on their streets, riders at the kerb, depots.
import { KIND } from './engine.js';
export const TINT = { ride: 0xe4002b, pickup: 0xffa400, spare: 0xffffff, move: 0x7ecbf0, charge: 0x77838d };

export function buildTraffic(city, world, routes) {
  const { THREE, scene, uni } = city, MAX = 640, C = Object.fromEntries(Object.entries(TINT).map(([k, v]) => [k, new THREE.Color(v)]));
  // ---- the car: a small van with a dark glasshouse and a sensor on the roof, 1 unit long
  const geo = (() => { const pos = [], nor = [], col = [], idx = []; const box = (w, h, l, x, y, z, c, taper = 1) => { const b = new THREE.BoxGeometry(w, h, l), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const top = p.getY(i) > 0 ? taper : 1, o = pos.length / 3; pos.push(p.getX(i) * (top === 1 ? 1 : .9) + x, p.getY(i) + y, p.getZ(i) * top + z); nor.push(b.attributes.normal.getX(i), b.attributes.normal.getY(i), b.attributes.normal.getZ(i)); col.push(c, c, c); } const base = pos.length / 3 - p.count; for (const i of b.index.array) idx.push(base + i); };
    box(.44, .17, 1, 0, .17, 0, 1); box(.40, .17, .66, 0, .34, -.04, .16, .78); box(.36, .03, .48, 0, .44, -.04, 1); box(.16, .09, .16, 0, .50, -.02, .2); box(.40, .05, .02, 0, .2, .505, 1.6); for (const x of [-.2, .2]) for (const z of [-.3, .3]) box(.08, .18, .2, x, .09, z, .1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g; })();
  const carMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true }); carMat.onBeforeCompile = sh => { sh.uniforms.uGlow = uni.uGlow; sh.fragmentShader = 'uniform float uGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (.22 + uGlow * .75);'); };
  const cars = new THREE.InstancedMesh(geo, carMat, MAX); cars.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); cars.frustumCulled = false; cars.renderOrder = 30; cars.count = 0; scene.add(cars);

  // ---- soft disc under each car: a shadow by day, a pool of light by night
  const dots = (n, order, vs, fs, extra = {}) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { ...uni, uRatio: { value: 1 }, uSize: { value: 1 } }, vertexShader: vs, fragmentShader: fs, ...extra })); m.frustumCulled = false; m.renderOrder = order; g.setDrawRange(0, 0); scene.add(m); return m; };
  const HALO = dots(MAX, 12, 'attribute vec4 tint; uniform float uRatio,uGlow,uSize; varying vec4 vT; void main(){ vT = tint; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = uSize * uRatio * mix(1.5, 3., uGlow); }',
    'varying vec4 vT; uniform float uGlow; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = pow(max(0., 1. - d), 1.6); gl_FragColor = vec4(mix(vec3(.05, .1, .16), vT.rgb, uGlow), a * mix(.62, .85, uGlow) * vT.a); \n#include <colorspace_fragment>\n}');
  // ---- riders: a dot with a ring that runs down as their patience does; a cross when they give up
  const RIDER = dots(6000, 40, 'attribute vec4 tint; uniform float uRatio; varying vec4 vT; void main(){ vT = tint; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = uRatio * mix(17., 13., step(1.5, tint.y)) * tint.z; }',
    `varying vec4 vT; uniform float uGlow; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float d = length(p); vec3 blue = vec3(.0, .30, .60), red = vec3(.80, .0, .02);
      if (vT.y > 1.5) { float c = min(abs(p.x - p.y), abs(p.x + p.y)); if (c > .34 || d > .95) discard; gl_FragColor = vec4(mix(red, vec3(1., .12, .10), uGlow), vT.w); }
      else { if (d > 1.) discard; float a = atan(p.x, -p.y) / 6.28318; a = a < 0. ? a + 1. : a; vec3 col = mix(blue, red, smoothstep(.45, .7, vT.x)); float ring = smoothstep(.56, .62, d); vec3 body = d < .30 ? col : vec3(1.); gl_FragColor = vec4(mix(body, a > vT.x ? col : mix(col, vec3(1.), .72), ring), vT.w); }
      \n#include <colorspace_fragment>\n}`);
  // ---- where people gave up, kept on the map
  const LOST = dots(20000, 13, 'attribute vec4 tint; uniform float uRatio,uSize; varying vec4 vT; void main(){ vT = tint; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = uRatio * uSize; }', 'varying vec4 vT; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(.86, .0, .03, vT.w * pow(max(0., 1. - d), 1.3)); \n#include <colorspace_fragment>\n}');
  // ---- depots: the six-pointed star from the city flag
  const star = (() => { const s = new THREE.Shape(); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + Math.PI / 2, r = i % 2 ? .46 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } const g = new THREE.ExtrudeGeometry(s, { depth: .22, bevelEnabled: true, bevelThickness: .05, bevelSize: .05, bevelSegments: 1 }); g.translate(0, 0, -.11); return g; })();
  const starMat = new THREE.MeshLambertMaterial({ color: 0xe4002b, emissive: 0x7a0014, transparent: true, depthTest: false }), poleMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false }), depotG = [];
  function setDepots(list) { while (depotG.length > list.length) scene.remove(depotG.pop()); list.forEach((d, i) => { if (!depotG[i]) { const g = new THREE.Group(), p = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1, 8).translate(0, .5, 0), poleMat), s = new THREE.Mesh(star, starMat); s.position.y = 1.6; p.renderOrder = 41; s.renderOrder = 42; g.add(p, s); g.userData.s = s; scene.add(g); depotG[i] = g; } depotG[i].position.set(d.x / 100, 0, -d.y / 100); }); city.touch(); }

  let run = null, legsOf = [], ptr = null, paths = new Map(), pos = null, active = [], rp = 0, lostN = 0, lastT = -1, day = null;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  function show(r, d) {                                               // take the log of a finished simulation
    const keep = run && d === day; run = r; day = d; const L = r.legs, n = r.plan.cars; legsOf = Array.from({ length: n }, () => []); for (let i = 0; i < L.car.length; i++) if (L.kind[i] !== 9 && L.t1[i] > L.t0[i]) legsOf[L.car[i]].push(i); for (const a of legsOf) a.sort((x, y) => L.t0[x] - L.t0[y]);
    ptr = new Int32Array(n); paths.clear(); if (!keep || !pos || pos.length !== n * 4) pos = new Float32Array(n * 4).fill(NaN); cars.count = n; active = []; rp = 0; lostN = 0; lastT = -1; LOST.geometry.setDrawRange(0, 0);
  }
  function hide() { run = null; cars.count = 0; for (const p of [HALO, RIDER, LOST]) p.geometry.setDrawRange(0, 0); city.touch(); }
  const legPath = i => { let p = paths.get(i); if (p === undefined) { const L = run.legs; p = L.kind[i] === KIND.CHARGE ? null : routes.path(routes.near(world, L.x0[i], L.y0[i]), routes.near(world, L.x1[i], L.y1[i])); paths.set(i, p); if (paths.size > 4000) paths.clear(); } return p; };

  const out = { x: 0, z: 0, a: 0, state: 'spare', req: -1 };
  function where(c, T) {
    const L = run.legs, a = legsOf[c]; let k = ptr[c]; while (k < a.length && L.t1[a[k]] <= T) k++; ptr[c] = k; const i = a[k];
    if (i === undefined || L.t0[i] > T) { const j = a[k - 1]; if (j === undefined) { const f = a[0], d = run.plan.depots[c % run.plan.depots.length], w = c * 2.39996, r = 14 * Math.sqrt(c / run.plan.depots.length); out.x = (f === undefined ? d.x + Math.cos(w) * r : L.x0[f]) / 100; out.z = -(f === undefined ? d.y + Math.sin(w) * r : L.y0[f]) / 100; } else { const p = legPath(j); if (p) { out.x = p.x.at(-1); out.z = p.z.at(-1); } else { out.x = L.x1[j] / 100; out.z = -L.y1[j] / 100; } }
      out.a = NaN; out.state = i !== undefined && L.kind[i] === KIND.TRIP ? 'pickup' : 'spare'; out.req = -1; return out; }
    const kd = L.kind[i]; out.state = kd === KIND.TRIP ? 'ride' : kd === KIND.PICKUP ? 'pickup' : kd === KIND.MOVE ? 'move' : 'charge'; out.req = L.req[i]; const p = legPath(i), f = (T - L.t0[i]) / (L.t1[i] - L.t0[i]);
    if (!p || p.x.length < 2) { out.x = L.x1[i] / 100; out.z = -L.y1[i] / 100; out.a = NaN; return out; }
    let lo = 0, hi = p.t.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p.t[m] <= f) lo = m; else hi = m; } const g = (f - p.t[lo]) / Math.max(1e-6, p.t[hi] - p.t[lo]); out.x = p.x[lo] + (p.x[hi] - p.x[lo]) * g; out.z = p.z[lo] + (p.z[hi] - p.z[lo]) * g; out.a = Math.atan2(p.x[hi] - p.x[lo], p.z[hi] - p.z[lo]); return out;
  }
  const count = { ride: 0, pickup: 0, spare: 0, move: 0, charge: 0 };
  let follow = -1; const patience = i => run.patience[i];
  function draw(T, now, quiet) {
    const cam = city.cam, px = uni.uPx.value, ratio = city.renderer.getPixelRatio(); for (const p of [HALO, RIDER, LOST]) p.material.uniforms.uRatio.value = ratio;
    for (const g of depotG) { const s = Math.max(.35, cam.dist * px * 15); g.scale.setScalar(s); g.userData.s.quaternion.copy(city.camera.quaternion); }
    if (!run) return; if (T < lastT) { ptr.fill(0); active = []; rp = 0; lostN = 0; pos.fill(NaN); }
    const len = Math.max(.075, cam.dist * px * (cam.dist > 60 ? 12 : 12 + (60 - cam.dist) * .12)), n = run.plan.cars, hp = HALO.geometry.attributes.position.array, ht = HALO.geometry.attributes.tint.array; HALO.material.uniforms.uSize.value = Math.max(10, len / Math.max(1e-6, cam.dist * px)); for (const k in count) count[k] = 0;
    for (let c = 0; c < n; c++) {
      const o = where(c, T), j = c * 4; count[o.state]++; let x = o.x, z = o.z; const jump = Math.abs(pos[j] - x) + Math.abs(pos[j + 1] - z); if (jump < 6) { x = pos[j] + (x - pos[j]) * .55; z = pos[j + 1] + (z - pos[j + 1]) * .55; } pos[j] = x; pos[j + 1] = z;
      if (o.a === o.a) { let d = o.a - (pos[j + 2] || 0); d = Math.atan2(Math.sin(d), Math.cos(d)); pos[j + 2] = (pos[j + 2] || 0) + d * .4; }
      const a = pos[j + 2] || (pos[j + 2] = c), side = len * .16, ox = -Math.cos(a) * side, oz = Math.sin(a) * side, big = o.state === 'spare' || o.state === 'charge' ? .82 : 1;
      m4.compose(v.set(x + ox, 0, z + oz), q.setFromAxisAngle(up, a), sc.setScalar(len * big * (c === follow ? 1.7 : 1))); cars.setMatrixAt(c, m4); const t = C[o.state]; cars.instanceColor.array.set([t.r, t.g, t.b], c * 3); hp.set([x + ox, 0, z + oz], c * 3); ht.set([t.r, t.g, t.b, o.state === 'charge' ? .4 : 1], c * 4);
    }
    cars.count = quiet ? 0 : n; cars.instanceMatrix.needsUpdate = cars.instanceColor.needsUpdate = HALO.geometry.attributes.position.needsUpdate = HALO.geometry.attributes.tint.needsUpdate = true; HALO.geometry.setDrawRange(0, quiet ? 0 : n);
    // riders
    const ids = run.ids, w = world; while (rp < ids.length && day.t[ids[rp]] <= T) { active.push(rp); if (run.by[rp] < 0 && lostN < 20000) { const o = day.o[ids[rp]]; LOST.geometry.attributes.position.array.set([w.nx[o] / 100, 0, -w.ny[o] / 100], lostN * 3); LOST.geometry.attributes.tint.array[lostN * 4 + 3] = .5; lostN++; } rp++; }
    LOST.geometry.attributes.position.needsUpdate = LOST.geometry.attributes.tint.needsUpdate = true; LOST.geometry.setDrawRange(0, lostN); LOST.material.uniforms.uSize.value = Math.min(30, Math.max(quiet ? 15 : 9, .9 / (cam.dist * px)));
    const rpA = RIDER.geometry.attributes.position.array, rt = RIDER.geometry.attributes.tint.array; let k = 0; const live = [];
    for (const r of active) { const i = ids[r], t0 = day.t[i], got = run.by[r] >= 0, end = got ? run.pick[r] + 50 : t0 + 540; if (T > end) continue; live.push(r); if (k >= 6000) continue; const o = day.o[i], f = (T - t0) / 60 / patience(r); rpA.set([w.nx[o] / 100, len * .6, -w.ny[o] / 100], k * 3); rt.set([got ? Math.min(.99, f) : 0, got ? 0 : 2, Math.min(1, (T - t0) / 40 + .4), got ? 1 : Math.min(1, (end - T) / 200)], k * 4); k++; }
    active = live; RIDER.geometry.attributes.position.needsUpdate = RIDER.geometry.attributes.tint.needsUpdate = true; RIDER.geometry.setDrawRange(0, quiet ? 0 : k); lastT = T; city.touch();
  }
  return { show, hide, follow: c => { follow = c; }, draw, setDepots, count, carAt: c => pos && [pos[c * 4], pos[c * 4 + 1], pos[c * 4 + 2]], stateOf: (c, T) => ({ ...where(c, T) }), nearestCar: (p, T) => { let b = 1e9, k = -1; for (let c = 0; c < run.plan.cars; c++) { const d = Math.hypot(pos[c * 4] - p.x / 100, pos[c * 4 + 1] + p.y / 100); if (d < b) { b = d; k = c; } } return [k, b]; }, get waiting() { return active.filter(r => run.by[r] >= 0).length; } };
}
