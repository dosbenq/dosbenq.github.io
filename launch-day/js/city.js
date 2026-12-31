// The 3D city: lake, river, parks, streets, buildings and the light of the day. One unit is 100 metres.
import * as THREE from '../vendor/three.module.min.js';
const { ShapeUtils, Vector2, Color } = THREE;
export const U = 100;

// The day's light. Hours, then colours: sky, land, water, park, building, street, big street; then sun, fill, glow.
const LOOK = [
  //h     sky       land      water     park      wall      road      main      sunCol    sun  fillCol   fill glow
  [0,    0x0d1c30, 0x3c5068, 0x123a5c, 0x34533f, 0x7d92ab, 0x5d7189, 0x8a93a0, 0x9fc0ff, .55, 0x6d93c9, 1.0, 1],
  [5.6,  0x14273e, 0x445a72, 0x15426a, 0x395a45, 0x8499b0, 0x64788f, 0x8f98a4, 0x9fc0ff, .55, 0x7399cc, 1.1, 1],
  [6.6,  0xf0a878, 0xc9b8a8, 0x3f86ad, 0x7f9a6c, 0xf0dcc8, 0xa89f98, 0x98908a, 0xffa468, 1.6, 0xa9bcd8, 1.5, .55],
  [7.6,  0xfbe3c6, 0xe6dccb, 0x4aa6d2, 0x9dbc7e, 0xfdf3e4, 0xbdb5a8, 0xa79f93, 0xffdcb4, 2.8, 0xdfe6ee, 2.5, .04],
  [10,   0xcfe8f4, 0xece7dc, 0x46b0e0, 0xa4c987, 0xfffcf5, 0xc8c2b6, 0xaca598, 0xfff1d8, 2.5, 0xd9e8f7, 1.65, 0],
  [15.5, 0xcbe5f2, 0xece6d9, 0x43abdc, 0xa3c784, 0xfffaf0, 0xc8c1b3, 0xaca495, 0xffecca, 2.5, 0xd7e6f6, 1.6, 0],
  [17.3, 0xf6cf9a, 0xe8d9c0, 0x4a9fc6, 0x9db877, 0xfdeacb, 0xbdb09c, 0xa39786, 0xffbf78, 2.5, 0xc4d2e6, 1.4, .1],
  [18.3, 0xea8f5e, 0x9aa6a8, 0x2f6c94, 0x66805d, 0xd6c6b4, 0x8a8c88, 0x84857c, 0xffa878, 1.3, 0x9ebcc0, 1.4, .6],
  [18.7, 0x9c8f86, 0x6e838d, 0x265b82, 0x546f55, 0xa3abb0, 0x788489, 0x8b9094, 0xe0c4a8, .8, 0x8db2c8, 1.25, .88],
  [19.1, 0x35556e, 0x4f6d7d, 0x1d4d74, 0x44614c, 0x8c9fae, 0x718296, 0x8f98a4, 0xb0d0e8, .7, 0x7aa6c4, 1.15, 1],
  [20.5, 0x122339, 0x41566e, 0x143f63, 0x37563f, 0x8095ad, 0x60748c, 0x8b94a1, 0x9fc0ff, .55, 0x6f95ca, 1.0, 1],
  [24,   0x0d1c30, 0x3c5068, 0x123a5c, 0x34533f, 0x7d92ab, 0x5d7189, 0x8a93a0, 0x9fc0ff, .55, 0x6d93c9, 1.0, 1],
];
const COLS = ['sky', 'land', 'water', 'park', 'wall', 'road', 'main', 'sunCol', null, 'fillCol'];

const tick = () => new Promise(r => setTimeout(r));
const readRings = (R, N, P, s) => {                                   // [polygon][ring] -> Vector2[]
  const out = []; let n = 0, p = 0;
  for (const c of R) { const rs = []; for (let k = 0; k < c; k++) { const a = []; for (let i = 0; i < N[n]; i++, p += 2) a.push(new Vector2(P[p] * s / U, P[p + 1] * s / U)); n++; rs.push(a); } out.push(rs); }
  return out;
};
function flat(polys, id) {
  const pos = [], idx = [], ids = [];
  polys.forEach((rs, k) => { const base = pos.length / 3; let all = []; const [o, ...h] = rs; if (ShapeUtils.isClockWise(o)) o.reverse(); h.forEach(r => { if (!ShapeUtils.isClockWise(r)) r.reverse(); });
    const f = ShapeUtils.triangulateShape(o, h); all = o.concat(...h); for (const v of all) { pos.push(v.x, 0, -v.y); if (id) ids.push(id[k]); } for (const t of f) idx.push(base + t[0], base + t[1], base + t[2]); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); if (id) g.setAttribute('area', new THREE.Float32BufferAttribute(ids, 1)); g.setIndex(idx); return g;
}

export async function buildCity({ canvas, geo, towers, net, low = false }) {
  const S = geo.meta.scale, renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 1.75 : 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 1, 900); scene.fog = new THREE.Fog(0xffffff, 200, 700); scene.background = new Color();
  const sun = new THREE.DirectionalLight(0xffffff, 2), fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.5); scene.add(sun, sun.target, fill);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(low ? 1536 : 3072); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;

  // One small texture holds a number for each neighbourhood: how far it has risen (0 closed, 1 open) and how much it glows.
  const zoneData = new Uint8Array(128 * 4), zoneTex = new THREE.DataTexture(zoneData, 128, 1); zoneTex.minFilter = zoneTex.magFilter = THREE.NearestFilter; zoneTex.needsUpdate = true;
  const uni = { uZone: { value: zoneTex }, uGlow: { value: 0 }, uWet: { value: 0 }, uPx: { value: .001 }, uCam: { value: new THREE.Vector3() }, uDim: { value: 1 }, uTime: { value: 0 }, uMain: { value: new Color() }, uWarm: { value: new Color(0xffb45c) }, uAccent: { value: new Color(0x2aa0dc) }, uFocus: { value: .0 } };
  let programs = 0;
  const inject = (mat, { vs = '', vbody = '', fs = '', color = '', glow = '' }) => { const key = 'ld' + programs++; mat.customProgramCacheKey = () => key; mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, uni);
    sh.vertexShader = 'uniform sampler2D uZone; uniform float uPx,uTime,uGlow; uniform vec3 uCam;\n' + vs + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vbody);
    sh.fragmentShader = 'uniform float uGlow,uWet,uDim,uTime,uFocus; uniform vec3 uWarm,uMain,uAccent;\n' + fs + '\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + color).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + glow); }; return mat; };
  const ground = (g, mat, order) => { const m = new THREE.Mesh(g, mat); mat.depthTest = false; mat.depthWrite = false; m.renderOrder = order; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  const lam = o => new THREE.MeshLambertMaterial(o), ZONE = 'texture2D(uZone, vec2((area + .5) / 128., .5))';

  // ---- ground, from the bottom up
  const M = {};
  const plane = new THREE.PlaneGeometry(1600, 1600); plane.rotateX(-Math.PI / 2);
  ground(plane, M.beyond = lam({}), 0);
  M.water = inject(lam({}), { vs: 'varying vec3 vW;', vbody: 'vW = position;', fs: 'varying vec3 vW;', color: `float r = sin(vW.x * 2.1 + uTime * .5 + sin(vW.z * 1.3)) * sin(vW.z * 1.7 - uTime * .4 + sin(vW.x * .9)); float far = smoothstep(.0, .5, fwidth(vW.x)); diffuseColor.rgb *= 1. + .055 * r * (1. - far) + .03 * sin(vW.x * .11 + vW.z * .07);` });
  const lakeBox = new THREE.PlaneGeometry(700, 1600); lakeBox.rotateX(-Math.PI / 2); lakeBox.translate(350 + 194, 0, 0); ground(lakeBox, M.water, 1);
  const lakeN = flat(readRings(geo.lakeR, geo.lakeN, geo.lakeP, S)); ground(lakeN, M.water, 1);
  const cityPolys = readRings(geo.cityR, geo.cityN, geo.cityP, S);
  ground(flat(cityPolys), M.city = lam({}), 2);
  const areaPolys = readRings(geo.areaR, geo.areaN, geo.areaP, S), areaIds = Array.from(geo.areaId);
  M.area = inject(lam({}), { vs: 'attribute float area; varying vec4 vZ;', vbody: `vZ = ${ZONE};`, fs: 'varying vec4 vZ;', color: 'diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.), vec3(.76, .81, .86), uFocus), diffuseColor.rgb * 1.04, vZ.r); diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, vZ.g * .42);' });
  ground(flat(areaPolys, areaIds), M.area, 3); await tick();
  ground(flat(readRings(geo.parkR, geo.parkN, geo.parkP, S)), M.park = lam({}), 4);
  M.river = M.water.clone(); M.river.onBeforeCompile = M.water.onBeforeCompile; M.river.customProgramCacheKey = M.water.customProgramCacheKey; ground(flat(readRings(geo.riverR, geo.riverN, geo.riverP, S)), M.river, 5); await tick();

  // ---- streets: ribbons with a real width, never thinner than a hairline on screen
  const W = { 1: .24, 9: .09, 2: .17, 3: .12, 4: .075 }, streets = cls => {
    const pos = [], off = [], idx = [], ar = []; let p = 0;
    for (let e = 0; e < geo.ef.length; e++) {
      const pts = [[net.nx[geo.ef[e]] / U, -net.ny[geo.ef[e]] / U]]; for (let k = 0; k < geo.en[e]; k++, p += 2) pts.push([geo.ep[p] * S / U, -geo.ep[p + 1] * S / U]); pts.push([net.nx[geo.et[e]] / U, -net.ny[geo.et[e]] / U]);
      if (!cls.includes(geo.ec[e])) continue; const w = W[geo.ec[e]] / 2, a = net.nca[geo.ef[e]] & 127;
      for (let k = 0; k + 1 < pts.length; k++) { const [x0, z0] = pts[k], [x1, z1] = pts[k + 1], l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / l, nz = (x1 - x0) / l, b = pos.length / 3;
        for (const [x, z, s] of [[x0, z0, 1], [x0, z0, -1], [x1, z1, 1], [x1, z1, -1]]) { pos.push(x, 0, z); off.push(nx * s, nz * s, w); ar.push(a); } idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('off', new THREE.Float32BufferAttribute(off, 3)); g.setAttribute('area', new THREE.Float32BufferAttribute(ar, 1)); g.setIndex(idx); return g;
  };
  const road = (min, fade, glow) => inject(lam({ transparent: true }), { vs: 'attribute vec3 off; attribute float area; varying float vA; varying float vZ; varying float vD; varying vec2 vQ;', vbody: `vZ = ${ZONE}.r; float d = distance(uCam, position); vD = d; float need = d * uPx * ${min}; float w = max(off.z, need); transformed.xz += off.xy * w; vA = clamp(off.z / need * ${fade}, 0., 1.); vQ = transformed.xz;`, fs: 'varying float vA,vZ,vD; varying vec2 vQ;', color: 'diffuseColor.a *= vA * mix(mix(1., .45, uFocus), 1., vZ);', glow: `float near = 1. - smoothstep(6., 42., vD), pool = pow(.5 + .5 * sin((vQ.x + vQ.y) * 9.), 2.5); totalEmissiveRadiance += uWarm * uGlow * ${glow} * mix(.35, 1., vZ) * mix(1., .3 + .3 * pool, near);` });
  ground(streets([4]), M.lane = road('.45', '1.25', '.03'), 6); await tick();
  ground(streets([3]), M.collector = road('.6', '1.7', '.10'), 7); ground(streets([2, 9]), M.main = road('.8', '3.', '.34'), 8); ground(streets([1]), M.express = road('1.1', '4.', '.5'), 9); await tick();

  // ---- buildings from the city's footprints; closed neighbourhoods stay low, open ones rise
  const wallMat = inject(lam({ transparent: true }), {
    vs: 'attribute float area; attribute float seed; varying vec3 vP; varying float vS,vZ,vH; varying vec3 vNw;',
    vbody: `vec4 z = ${ZONE}; vZ = z.r; vH = position.y; transformed.y *= mix(.16, 1., z.r); vP = position; vS = seed; vNw = normal;`,
    fs: `varying vec3 vP; varying float vS,vZ,vH; varying vec3 vNw; float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`,
    color: `float side = step(abs(vNw.y), .5), u = dot(vP.xz, vec2(-vNw.z, vNw.x)); vec2 win = vec2(u / .042, vP.y / .039); vec2 fw = fwidth(win); float aa = 1. - smoothstep(.35, .9, max(fw.x, fw.y));
      vec2 f = fract(win); float pane = step(.18, f.x) * step(f.x, .82) * step(.24, f.y) * step(f.y, .84);
      vec3 tint = mix(vec3(.90, .95, 1.), vec3(1., .965, .92), step(.45, fract(vS * 7.13))); tint = mix(tint, vec3(.96, .86, .78), step(.8, fract(vS * 3.7)) * step(vH, 60.) * .8);
      diffuseColor.rgb *= mix(vec3(1.), tint, vZ); float shade = mix(.62, .86, step(.5, fract(vS * 5.1)));
      diffuseColor.rgb *= mix(1., mix(mix(1., shade, .55), mix(1., shade, pane), aa), side * vZ * step(.09, vP.y + side * .09)); diffuseColor.rgb *= mix(mix(1., .82, uFocus), 1., vZ);
      diffuseColor.rgb *= mix(1., mix(.80, 1., smoothstep(0., 1.6, vP.y)), side * vZ);`,
    glow: `float on = .10 + .30 * fract(vS * 11.7), far = 1. - smoothstep(.5, 1.6, max(fw.x, fw.y) / 5.); vec2 big = floor(win / vec2(4., 5.)); float b1 = h21(big + vS * 37.); b1 = b1 * b1 * b1;
      float lit = step(h21(floor(win) + vS * 91.), on) * pane * 1.5, mid = b1 * 1.1 * on * 2.2, avg = on * .45; totalEmissiveRadiance += mix(uWarm, vec3(1., .93, .82), step(.6, fract(vS * 17.3)) * .8) * side * uGlow * vZ * mix(mix(avg, mid, far), lit, aa);` });
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depthMat.onBeforeCompile = sh => { sh.uniforms.uZone = uni.uZone; sh.vertexShader = 'uniform sampler2D uZone; attribute float area;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.y *= mix(.16, 1., ${ZONE}.r);`); };
  M.wall = wallMat; const T = towers, tiles = new Map(); let dp = 0;
  const tileOf = (x, z) => { const k = Math.floor(x / 40) + ',' + Math.floor(z / 40); if (!tiles.has(k)) tiles.set(k, { pos: [], nor: [], ar: [], sd: [], idx: [] }); return tiles.get(k); };
  const prism = (pts, y0, y1, a, sd, top = pts) => {                  // pts: [[x,z]...] clockwise seen from above
    const t = tileOf(pts[0][0], pts[0][1]), n = pts.length;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, [ax, az] = pts[i], [bx, bz] = pts[j], [cx, cz] = top[i], [dx, dz] = top[j], l = Math.hypot(bx - ax, bz - az) || 1, nx = (bz - az) / l, nz = -(bx - ax) / l, b = t.pos.length / 3;
      t.pos.push(ax, y0, az, bx, y0, bz, cx, y1, cz, dx, y1, dz); for (let k = 0; k < 4; k++) { t.nor.push(-nx, 0, -nz); t.ar.push(a); t.sd.push(sd); } t.idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    const b = t.pos.length / 3, v = top.map(p => new Vector2(p[0], p[1])); for (const p of top) { t.pos.push(p[0], y1, p[1]); t.nor.push(0, 1, 0); t.ar.push(a); t.sd.push(sd); }
    for (const [i, j, k] of ShapeUtils.triangulateShape(v, [])) { const up = (v[j].x - v[i].x) * (v[k].y - v[i].y) - (v[j].y - v[i].y) * (v[k].x - v[i].x) < 0; up ? t.idx.push(b + i, b + j, b + k) : t.idx.push(b + i, b + k, b + j); }
  };
  for (let i = 0; i < T.n.length; i++) {
    let x = T.x[i], y = T.y[i]; const pts = [[x * S / U, -y * S / U]]; for (let k = 1; k < T.n[i]; k++, dp += 2) { x += T.d[dp]; y += T.d[dp + 1]; pts.push([x * S / U, -y * S / U]); }
    prism(pts.reverse(), 0, T.h[i] / 1000, T.area[i], (i * .61803) % 1); if (i % 8000 === 0) await tick();
  }
  { // two towers people know by shape
    const w = towers.meta.landmarks['SEARS TOWER'], xs = w.map(p => p[0]), ys = w.map(p => p[1]), x0 = Math.min(...xs) / U, x1 = Math.max(...xs) / U, z0 = -Math.max(...ys) / U, z1 = -Math.min(...ys) / U, s = (x1 - x0) / 3, r = (z1 - z0) / 3;
    const tall = [[2.0, 3.6, 2.7], [2.7, 4.42, 4.42], [2.7, 3.6, 2.0]]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const a = x0 + i * s, b = z0 + j * r; prism([[a, b], [a, b + r], [a + s, b + r], [a + s, b]].reverse(), 0, tall[i][j], 32, .31); }
    for (const k of [1.2, 1.8]) { const a = x0 + k * s, b = z0 + 1.5 * r; prism([[a, b], [a, b + .05], [a + .05, b + .05], [a + .05, b]].reverse(), 4.42, 5.27, 32, .1); }
    const hx = 47.23, hz = -65.31, q = (a, b) => [[hx - a, hz - b], [hx - a, hz + b], [hx + a, hz + b], [hx + a, hz - b]].reverse(); prism(q(.40, .25), 0, 3.44, 8, .3, q(.245, .15)); for (const k of [-.1, .1]) prism([[hx + k, hz], [hx + k, hz + .05], [hx + k + .05, hz + .05], [hx + k + .05, hz]].reverse(), 3.44, 4.57, 8, .1);
  }
  for (const t of tiles.values()) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(t.nor.map(v => Math.round(v * 127))), 3, true)); g.setAttribute('area', new THREE.BufferAttribute(new Uint8Array(t.ar), 1)); g.setAttribute('seed', new THREE.Float32BufferAttribute(t.sd, 1)); g.setIndex(t.idx);
    const m = new THREE.Mesh(g, wallMat); m.customDepthMaterial = depthMat; m.castShadow = m.receiveShadow = true; m.renderOrder = 20; scene.add(m);
  }
  await tick();

  // ---- houses arrive later, on screens that can carry them, and only show close up
  const houseTiles = [];
  function addHouses(H) {
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, .5, 0); { const ix = Array.from(box.index.array); ix.splice(18, 6); box.setIndex(ix); }
    const hm = inject(lam({ transparent: true }), { vs: 'attribute float area; varying float vZ; varying float vY;', vbody: `vZ = ${ZONE}.r; transformed.y *= mix(.3, 1., vZ); vY = position.y;`, fs: 'varying float vZ,vY;', color: 'diffuseColor.rgb = mix(diffuse, diffuseColor.rgb, .35 + .65 * vZ); diffuseColor.rgb *= mix(mix(1., .82, uFocus), 1., vZ) * mix(.86, 1., vY);', glow: 'totalEmissiveRadiance += uWarm * uGlow * vZ * .10 * (1. - vY);' }); M.house = hm;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new Color(), tint = [0xffffff, 0xf3e2d2, 0xe9cdb8, 0xf7efe2, 0xe4e6e6, 0xdcb9a2].map(h => new Color(h));
    H.tile.forEach((k, i) => { const a = H.start[i], b = i + 1 < H.start.length ? H.start[i + 1] : H.x.length; houseTiles.push({ cx: (H.meta.x0 + (k % 32 + .5) * H.meta.tile) / U, cz: -(H.meta.y0 + (Math.floor(k / 32) + .5) * H.meta.tile) / U, make() {
      const g = box.clone(), n = b - a, mesh = new THREE.InstancedMesh(g, hm, n), ar = new Uint8Array(n);
      for (let j = 0; j < n; j++) { const s = a + j; q.setFromAxisAngle(up, H.a[s] / 255 * Math.PI / 2); mesh.setMatrixAt(j, m4.compose(v.set(H.x[s] * S / U, 0, -H.y[s] * S / U), q, sc.set(H.w[s] / 4 / U, (H.f[s] * 3.3 + 1.5) / U, H.d[s] / 4 / U))); mesh.setColorAt(j, c.copy(tint[(s * 7919) % 6])); ar[j] = H.area[s]; }
      g.setAttribute('area', new THREE.InstancedBufferAttribute(ar, 1)); mesh.renderOrder = 19; mesh.receiveShadow = true; mesh.computeBoundingSphere(); return mesh; } }); });
    look(hourNow, weather); dirty = true;
  }

  // ---- the edge of the service area: only the outer line, never the seams between two open neighbourhoods
  const segs = new Map(); areaPolys.forEach((rs, k) => rs.forEach(r => r.forEach((p, i) => { const q = r[(i + 1) % r.length], a = p.x.toFixed(3) + p.y.toFixed(3), b = q.x.toFixed(3) + q.y.toFixed(3), key = a < b ? a + b : b + a; if (!segs.has(key)) segs.set(key, { p, q, ids: [] }); segs.get(key).ids.push(areaIds[k]); })));
  const lineMat = new THREE.ShaderMaterial({ uniforms: { ...uni, uC: { value: new Color(0xffffff) }, uW: { value: 2.4 }, uA: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec2 off; uniform float uPx,uW; uniform vec3 uCam; void main(){ vec3 p = position; float d = distance(uCam, p); p.xz += off * max(d * uPx * uW, .015); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }', fragmentShader: 'uniform vec3 uC; uniform float uA; void main(){ gl_FragColor = vec4(uC, uA); \n#include <colorspace_fragment>\n }' });
  const ribbon = list => { const pos = [], off = [], idx = []; for (const { p, q } of list) { const l = Math.hypot(q.x - p.x, q.y - p.y) || 1, dx = (q.x - p.x) / l, dz = -(q.y - p.y) / l, nx = -dz, nz = dx, b = pos.length / 3; for (const [v, e, s] of [[p, -1, 1], [p, -1, -1], [q, 1, 1], [q, 1, -1]]) { pos.push(v.x, 0, -v.y); off.push(nx * s + dx * e * .7, nz * s + dz * e * .7); } idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('off', new THREE.Float32BufferAttribute(off, 2)); g.setIndex(idx); return g; };
  const thin = lineMat.clone(); thin.uniforms = { ...uni, uC: { value: new Color(0xffffff) }, uW: { value: .55 }, uA: { value: .5 } };
  const seams = new THREE.Mesh(ribbon([...segs.values()]), thin); seams.renderOrder = 10; seams.frustumCulled = false; scene.add(seams);
  const edge = new THREE.Mesh(new THREE.BufferGeometry(), lineMat); edge.renderOrder = 11; edge.frustumCulled = false; scene.add(edge);

  const level = new Float32Array(128), goal = new Float32Array(128), warm = new Float32Array(128); let zoneMoving = false;
  function setZone(ids, instant) { goal.fill(0); for (const i of ids) goal[i] = 1; if (instant) level.set(goal); zoneMoving = true; edge.geometry.dispose(); edge.geometry = ribbon([...segs.values()].filter(s => { const n = s.ids.filter(i => goal[i]).length; return n === 1; })); }
  let hover = 0; const setHover = i => { if (i !== hover) { hover = i; zoneMoving = true; } };

  // ---- light
  let hourNow = 12, weather = 'clear', dirty = true; const sunV = new THREE.Vector3(), tmp = new Color(), cur = {};
  const greenRiver = new Color(0x2fd157), gray = new Color(0xa9b4bc);
  function look(h, w = weather, rise = 6.9, set = 18.4) {
    hourNow = h; weather = w; const ph = h < 12 ? h - (rise - 6.9) : h - (set - 18.4); let i = 0; while (i < LOOK.length - 2 && LOOK[i + 1][0] <= ph) i++; const a = LOOK[i], b = LOOK[i + 1], k = Math.min(1, Math.max(0, (ph - a[0]) / (b[0] - a[0])));
    COLS.forEach((n, j) => { if (n) { (cur[n] ||= new Color()).setHex(a[j + 1]).lerp(tmp.setHex(b[j + 1]), k); } }); const num = j => a[j] + (b[j] - a[j]) * k; let si = num(9), fi = num(11), gl = num(12);
    if (w === 'rain') { const day = 1 - gl; cur.sky.lerp(tmp.copy(gray).multiplyScalar(.25 + .75 * day), .8); si *= .25; fi *= 1.12; cur.fillCol.lerp(tmp.setHex(0xb9c6d2), .6); cur.land.lerp(tmp.setHex(0x8b969c), .35 * day); cur.water.lerp(tmp.setHex(0x557f95), .6 * day); cur.wall.lerp(tmp.setHex(0xc9d0d3), .5 * day); cur.park.lerp(tmp.setHex(0x7c9474), .5 * day); gl = Math.max(gl, .22); }
    scene.background.copy(cur.sky); scene.fog.color.copy(cur.sky); M.beyond.color.copy(cur.land).multiplyScalar(.86).lerp(cur.sky, w === 'rain' ? .4 : .45 - .33 * Math.min(1, gl * 1.6)); M.city.color.copy(cur.land).multiplyScalar(.97); M.area.color.copy(cur.land); M.water.color.copy(cur.water); M.river.color.copy(cur.water); if (w === 'parade' && h > 9.5) M.river.color.lerp(greenRiver, Math.min(1, (h - 9.5) / .8) * (gl > .5 ? .45 : .92));
    M.park.color.copy(cur.park); M.wall.color.copy(cur.wall); if (M.house) M.house.color.copy(cur.wall); M.lane.color.copy(cur.road); M.collector.color.copy(cur.road).lerp(cur.main, .5); M.main.color.copy(cur.main); M.express.color.copy(cur.main).multiplyScalar(.92); uni.uGlow.value = gl;
    sun.color.copy(cur.sunCol); sun.intensity = si; fill.color.copy(cur.fillCol); fill.groundColor.copy(cur.land).multiplyScalar(.7); fill.intensity = fi;
    const day = Math.min(1, Math.max(0, (h - rise) / (set - rise))), up = h > rise && h < set, az = up ? Math.PI * (day * 1.04 - .02) : Math.PI * .75, el = up ? Math.max(.16, Math.sin(day * Math.PI) * .82) : .9; sunV.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.abs(Math.sin(az)) * Math.cos(el) * .8 + .12).normalize(); dirty = true;
  }

  // ---- camera: drag to move, wheel or pinch to zoom, right-drag or two fingers to turn
  const cam = { x: 38, z: -52, dist: 60, az: 0, tilt: .9, goal: null }, lim = { min: 3, max: 520 }; let size = [1, 1];
  const place = () => { cam.tilt = Math.min(1.36, Math.max(.05, cam.tilt)); cam.dist = Math.min(lim.max, Math.max(lim.min, cam.dist)); cam.x = Math.min(150, Math.max(-160, cam.x)); cam.z = Math.min(230, Math.max(-215, cam.z));
    const r = Math.sin(cam.tilt) * cam.dist; camera.position.set(cam.x + Math.sin(cam.az) * r, Math.max(.4, Math.cos(cam.tilt) * cam.dist), cam.z + Math.cos(cam.az) * r); camera.lookAt(cam.x, 0, cam.z); camera.near = Math.max(.1, cam.dist * .04); camera.far = cam.dist * 5 + 500; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    scene.fog.near = cam.dist * 1.5 + 30; scene.fog.far = cam.dist * 3.2 + 330; uni.uCam.value.copy(camera.position); uni.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / size[1]; };
  const ray = new THREE.Raycaster(), hit = new THREE.Vector3(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), nd = new Vector2();
  const pick = (px, py) => { nd.set(px / size[0] * 2 - 1, 1 - py / size[1] * 2); ray.setFromCamera(nd, camera); return ray.ray.intersectPlane(floor, hit) ? { x: hit.x * U, y: -hit.z * U } : null; };
  const inRing = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i].y > y) !== (r[j].y > y) && x < (r[j].x - r[i].x) * (y - r[i].y) / (r[j].y - r[i].y) + r[i].x) c = !c; return c; };
  const areaAt = p => { if (!p) return 0; const x = p.x / U, y = p.y / U; for (let k = 0; k < areaPolys.length; k++) if (inRing(areaPolys[k][0], x, y)) return areaIds[k]; return 0; };
  const project = (x, y, h = 0) => { hit.set(x / U, h, -y / U).project(camera); return [(hit.x + 1) / 2 * size[0], (1 - hit.y) / 2 * size[1], hit.z]; };
  const flyTo = (g, ms = 1400) => { cam.goal = { from: { x: cam.x, z: cam.z, dist: cam.dist, az: cam.az, tilt: cam.tilt }, to: { x: cam.x, z: cam.z, dist: cam.dist, az: cam.az, tilt: cam.tilt, ...g }, t0: performance.now(), ms }; if (ms === 0) { Object.assign(cam, cam.goal.to); cam.goal = null; } };
  function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; size = [w, h]; renderer.setSize(w, h, false); camera.aspect = w / h; dirty = true; inset(...pad); }
  let pad = [0, 0, 0, 0]; function inset(l, t, r, b) { pad = [l, t, r, b]; const [w, h] = size; if (l || t || r || b) camera.setViewOffset(w, h, (r - l) / 2, (b - t) / 2, w, h); else camera.clearViewOffset(); place(); dirty = true; }

  let lastShadow = '', shadowAt = 0, housesOn = 0;
  function shadows(now) {
    const r = Math.min(95, cam.dist * .75 + 4), key = [Math.round(cam.x / r * 14), Math.round(cam.z / r * 14), Math.round(Math.log2(r) * 5), Math.round(sunV.x * 70), Math.round(sunV.y * 70), zoneMoving ? now : 0].join();
    if (key === lastShadow || now - shadowAt < (low ? 220 : 60)) return; lastShadow = key; shadowAt = now; const c = sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 420; c.updateProjectionMatrix();
    const fx = cam.x - Math.sin(cam.az) * r * .18, fz = cam.z - Math.cos(cam.az) * r * .18; sun.target.position.set(fx, 0, fz); sun.position.set(fx + sunV.x * 200, sunV.y * 200, fz + sunV.z * 200); sun.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true;
  }
  function houses() { if (!houseTiles.length) return; const show = cam.dist < 95, reach = Math.min(75, cam.dist * 1.1 + 12); let made = 0;
    for (const t of houseTiles) { const d = Math.hypot(t.cx - cam.x, t.cz - cam.z), on = show && d < reach; if (on && !t.mesh && made < 1) { t.mesh = t.make(); scene.add(t.mesh); made++; dirty = true; } if (t.mesh) t.mesh.visible = on; if (t.mesh && d > 130) { scene.remove(t.mesh); t.mesh.dispose(); t.mesh = null; } } }
  const zoneStep = dt => { if (!zoneMoving) return; let move = false; for (let i = 0; i < 128; i++) { const d = goal[i] - level[i]; if (Math.abs(d) > .004) { level[i] += d * Math.min(1, dt * 5); move = true; } else level[i] = goal[i]; const hv = i && i === hover ? 1 : 0, g = warm[i] + (hv - warm[i]) * Math.min(1, dt * 14); if (Math.abs(g - warm[i]) > .002) move = true; warm[i] = g; zoneData[i * 4] = level[i] * 255; zoneData[i * 4 + 1] = warm[i] * 255; } zoneTex.needsUpdate = true; zoneMoving = move; dirty = true; };
  function frame(now, dt, force) {
    if (cam.goal) { const g = cam.goal, k = Math.min(1, (now - g.t0) / g.ms), e = k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2; for (const n of ['x', 'z', 'az', 'tilt']) cam[n] = g.from[n] + (g.to[n] - g.from[n]) * e; cam.dist = Math.exp(Math.log(g.from.dist) + (Math.log(g.to.dist) - Math.log(g.from.dist)) * e); if (k === 1) cam.goal = null; place(); dirty = true; }
    zoneStep(dt); houses(); uni.uTime.value = now / 1000 % 1000; if (!dirty && !force) return false; shadows(now); renderer.render(scene, camera); dirty = false; return true;
  }
  look(12); place(); resize();
  return { THREE, scene, camera, renderer, cam, uni, lim, look, frame, resize, inset, place, quality(r) { renderer.setPixelRatio(r); resize(); }, pick, areaAt, project, flyTo, setZone, setHover, addHouses, touch: () => { dirty = true; }, focus: v => { uni.uFocus.value = v; dirty = true; }, lineColor: c => lineMat.uniforms.uC.value.set(c), seamAlpha: a => { thin.uniforms.uA.value = a; }, areaIds, get moving() { return !!cam.goal; }, get glow() { return uni.uGlow.value; }, get size() { return size; } };
}
