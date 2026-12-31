/* The industrial estate: four open-roofed factories round one roundabout, drawn with three.js.
 * It shows the season as it is: each machine is one machine, lit when it has work and grey when it stands idle. */
import * as THREE from '../../drive/vendor/three.module.min.js';
import { Batch, xf, rng, lerp, clamp, smooth, canvasTexture, glowTexture } from '../../drive/kit.js';

export const COLOURS = ['#d4321d', '#2673c4', '#1f8a50', '#eeb01c'];
export const NAMES = ['Red', 'Blue', 'Green', 'Yellow'];
const LOTS = [[-34, -25], [34, -25], [-34, 25], [34, 25]];
const W = 46, D = 30, ROWS = [-7.6, .4, 8.4], LEFT = -13.5, RIGHT = 20, MAX = 16;
const VAN = 8;                       // orders carried by each van on the road
const PAINT = [0xf4efe4, 0xe3e7e9, 0xc9d6dc, 0xf0d9b8, 0xd8c4b0, 0xb9c7b4];

/* the season as a day: calm morning, bright noon at the peak, dusk when the buyers have gone */
const LIGHT = [
  { d: 0, top: 0x4b93c6, low: 0xffe6bd, fog: 0xf0d9b4, sun: 0xffd9a6, si: 2.7, sky: 0xdce9f4, gnd: 0xc4a070, hi: 1.25, az: -62, el: 27, n: 0 },
  { d: 55, top: 0x2f86cc, low: 0xdcedf0, fog: 0xd2e4e6, sun: 0xfff1d6, si: 3.1, sky: 0xd6ebfa, gnd: 0xb5a678, hi: 1.35, az: -34, el: 50, n: 0 },
  { d: 110, top: 0x2f86cc, low: 0xeaeadb, fog: 0xdbe2d8, sun: 0xffecc9, si: 3.1, sky: 0xd6ebfa, gnd: 0xb5a678, hi: 1.35, az: 24, el: 44, n: 0 },
  { d: 145, top: 0x3a7fa9, low: 0xffcf87, fog: 0xecc48f, sun: 0xffc27c, si: 3, sky: 0xdde6ea, gnd: 0xbd9a70, hi: 1.55, az: 56, el: 22, n: .2 },
  { d: 180, top: 0x1b4a6b, low: 0xf3a469, fog: 0xc7937a, sun: 0xffb07a, si: 2.3, sky: 0xc3d6e4, gnd: 0x9a8272, hi: 1.75, az: 68, el: 13, n: .8 },
];
const _a = new THREE.Color(), _b = new THREE.Color(), _m = new THREE.Matrix4(), _v = new THREE.Vector3();
const mixHex = (x, y, t, out) => out.copy(_a.set(x)).lerp(_b.set(y), t);

function board(text, bg, ink = '#fff', w = 512, h = 128) {
  return canvasTexture(w, h, g => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = ink; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${h * .62}px Overpass, sans-serif`;
    g.fillText(text, w / 2, h * .56);
  });
}

export async function createEstate(canvas, { lite = false, reduced = false } = {}) {
  await Promise.race([document.fonts?.load('800 40px Overpass'), new Promise(r => setTimeout(r, 1500))]);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = .98;
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xffffff, 150, 430);
  const camera = new THREE.PerspectiveCamera(30, 1, 2, 900);
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(lite ? 1024 : 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .12; sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -78, right: 78, top: 62, bottom: -62, near: 10, far: 330 });
  scene.add(sun, sun.target, hemi);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 p;uniform vec3 top,low;void main(){float h=max(normalize(p).y,0.);gl_FragColor=vec4(mix(low,top,smoothstep(0.,.4,h)),1.);\n#include <colorspace_fragment>\n}',
  })); scene.add(sky);

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: 0, flatShading: false });
  const r = rng(11), land = new Batch(), flatB = new Batch();

  /* ---------- ground, roads, trees ---------- */
  const plane = (w, d, c, x, y, z) => flatB.box(w, .1, d, c, x, y - .1, z);
  plane(1400, 1400, 0x98a862, 0, 0, 0);
  for (let i = 0; i < 26; i++) plane(40 + r() * 70, 26 + r() * 40, [0xa3b068, 0x8c9e5a, 0xb8ae6c, 0x9dac62][i % 4], (r() - .5) * 560, .02 + i * .0012, -90 - r() * 260);
  const road = 0x4a5057, pave = 0xcfc6b4, line = 0xf3efe2;
  plane(1400, 15, pave, 0, .08, 0); plane(15, 1400, pave, 0, .09, 0);
  plane(1400, 11, road, 0, .13, 0); plane(11, 1400, road, 0, .14, 0);
  for (let x = -300; x < 300; x += 9) if (Math.abs(x) > 15) { plane(4, .3, line, x, .17, 0); plane(.3, 4, line, 0, .17, x); }
  flatB.cyl(15.5, .1, pave, 0, .1, 0, 48); flatB.cyl(13.4, .1, road, 0, .15, 0, 48); flatB.cyl(6.4, .5, pave, 0, .1, 0, 40); flatB.cyl(5.7, .56, 0x7f9a47, 0, .12, 0, 40);
  const tree = (x, z, k) => { land.cyl(.35 * k, 2.4 * k, 0x6b4a2c, x, 0, z, 6); const c = [0x3f7a35, 0x4c8a3b, 0x5a9140, 0x377031][Math.floor(r() * 4)]; land.ball(2.1 * k, c, x, 3.6 * k, z, 1, .95); land.ball(1.4 * k, c, x + 1.1 * k, 4.5 * k, z + .5 * k, 1); };
  for (let i = 0; i < 230; i++) {
    const x = (r() - .5) * 330, z = -48 - r() * 130; if (Math.abs(x) < 11) continue; tree(x, z, .8 + r() * .7);
  }
  for (let i = 0; i < 44; i++) { const s = i % 2 ? 1 : -1; tree(s * (64 + r() * 60), (r() < .5 ? -1 : 1) * (12 + r() * 60), .7 + r() * .6); }
  for (let x = -62; x <= 62; x += 7.2) if (Math.abs(x) > 12) { tree(x, 46 + r() * 1.5, .62); if (Math.abs(x) > 14) tree(x + 2, -45 - r() * 2, .7); }
  /* the town the buyers come from, far behind */
  for (let i = 0; i < 46; i++) { const h = 6 + r() * r() * 34; land.box(7 + r() * 8, h, 7 + r() * 6, [0xd8c4a4, 0xc9b79c, 0xb9b3a6, 0xe0cda9, 0xa9aeb0][i % 5], -170 + i * 7.6 + r() * 5, 0, -205 - r() * 40); }
  for (let i = -5; i <= 5; i++) if (i) for (const [x, z] of [[i * 13.5, 6.9], [6.9, i * 11]]) if (Math.hypot(x, z) > 17) { land.cyl(.13, 6, 0x5a6068, x, 0, z, 6); land.box(z === 6.9 ? .3 : 1.8, .18, z === 6.9 ? 1.8 : .3, 0x5a6068, x - (z === 6.9 ? 0 : .8), 5.9, z - (z === 6.9 ? .8 : 0)); }

  /* ---------- the four buildings ---------- */
  const tint = COLOURS.map(c => new THREE.Color(c)), windowsLit = new THREE.MeshBasicMaterial({ color: 0xffdf9e, transparent: true, opacity: 0 });
  const glassB = new Batch();
  LOTS.forEach(([cx, cz], i) => land.at(xf(cx, 0, cz), () => glassB.at(xf(cx, 0, cz), () => {
    const c = COLOURS[i], wall = 0xe9e2d3, dark = 0x3c4248, back = cz < 0, H = back ? 7.5 : 4.2;
    land.box(W + 3, .35, D + 3, 0xbdb5a5, 0, 0, 0); land.box(W, .5, D, 0xd9d3c6, 0, 0, 0);
    for (let k = 0; k < 3; k++) { land.box(RIGHT - LEFT + 5, .06, 5.2, 0xc6c4bd, (RIGHT + LEFT) / 2, .5, ROWS[k]); land.box(RIGHT - LEFT + 5, .5, 1.1, dark, (RIGHT + LEFT) / 2, .5, ROWS[k] + 2.75); land.box(RIGHT - LEFT + 5, .08, .8, 0x6d757c, (RIGHT + LEFT) / 2, 1, ROWS[k] + 2.75); land.box(6, .1, 5.4, 0xb79a6c, -18.6, .5, ROWS[k]); }
    land.box(W, H, .8, wall, 0, .5, -D / 2 + .4); land.box(W, .7, 1.2, c, 0, .5 + H, -D / 2 + .4);
    for (const s of [-1, 1]) { land.box(.8, 2.1, D, wall, s * (W / 2 - .4), .5, 0); land.box(1.2, .45, D, c, s * (W / 2 - .4), 2.6, 0); land.box(.8, H - 2.1, 5, wall, s * (W / 2 - .4), 2.6, -D / 2 + 2.9); land.box(1.2, .5, 5.8, c, s * (W / 2 - .4), .5 + H, -D / 2 + 2.9); }
    land.box(W, .5, .8, wall, 0, .5, D / 2 - .4); land.box(W, .3, 1, c, 0, 1, D / 2 - .4);
    const n = 11; for (let k = 0; k < n; k++) { const x = (k - (n - 1) / 2) * 3.9; if (Math.abs(x) < 7.4 && back) continue; land.box(2.8, H * .36, .1, 0x7fa3b5, x, H * .52, -D / 2 + .86); glassB.box(2.8, H * .36, .1, 0xffffff, x, H * .52, -D / 2 + .92); }
    const sx = i % 2 ? 1 : -1; /* chimneys and water tank on the outer corner */
    land.cyl(1.15, back ? 15 : 10, 0xb8674a, sx * 19.6, .5, -D / 2 - 2.6, 14, .85); land.cyl(1, .8, 0xf2ede0, sx * 19.6, back ? 13.4 : 8.6, -D / 2 - 2.6, 14, .98);
    land.box(4.4, 3.2, 3, 0x9aa4a8, sx * 14, .3, -D / 2 - 2.2); land.cyl(1.5, 4.4, 0xcfd4d2, sx * 9.4, .3, -D / 2 - 2.2, 14);
  })));
  for (let i = 0; i < 4; i++) { /* name boards on the back walls */
    const m = new THREE.Mesh(new THREE.PlaneGeometry(13, 3.25), new THREE.MeshStandardMaterial({ map: board(NAMES[i].toUpperCase(), COLOURS[i], i === 3 ? '#231a02' : '#fff'), roughness: .8 }));
    const back = LOTS[i][1] < 0; m.position.set(LOTS[i][0], back ? 5 : 3.2, LOTS[i][1] - D / 2 + .95); if (!back) m.scale.setScalar(.72); scene.add(m);
  }
  const ground = flatB.mesh(mat, { cast: false }); scene.add(ground, land.mesh(mat));
  const panes = new THREE.Mesh(glassB.geometry(), windowsLit); scene.add(panes);

  /* roofs: closed over the factories you are not allowed to look into */
  const roofs = LOTS.map(([cx, cz], i) => {
    const b = new Batch(), n = 5, step = (D + 2) / n, slope = Math.atan2(2.4, step);
    b.box(W + 2, 5.2, D + 1, 0xe9e2d3, 0, .4, 0); b.box(W + 2.4, .7, D + 1.4, COLOURS[i], 0, 5.5, 0);
    for (let k = 0; k < n; k++) { const z = -D / 2 - 1 + (k + .5) * step; b.box(W + 1.4, 2.5, .3, 0x7fa3b5, 0, 6, z + step / 2 - .3); b.at(xf(0, 7.3, z, -slope, 0, 0), q => q.box(W + 1.8, .3, Math.hypot(2.4, step), new THREE.Color(0xc6c9c4).lerp(tint[i], k % 2 ? .66 : .56).getHex(), 0, 0, 0)); }
    for (const x of [-14, 0, 14]) b.box(7, 3.6, .2, 0x7d858a, x, .4, D / 2 + .5);
    const m = b.mesh(mat), sign = new THREE.Mesh(new THREE.PlaneGeometry(11, 2.75), new THREE.MeshStandardMaterial({ map: board(NAMES[i].toUpperCase(), COLOURS[i], i === 3 ? '#231a02' : '#fff'), roughness: .8 }));
    sign.position.set(0, 5.4, D / 2 + 1.7); m.add(sign); m.position.set(cx, 0, cz); m.visible = false; scene.add(m); return m;
  });
  let covered = [];

  /* market board in the middle of the roundabout */
  const mb = document.createElement('canvas'); mb.width = 512; mb.height = 300; const mg = mb.getContext('2d'), mt = new THREE.CanvasTexture(mb); mt.colorSpace = THREE.SRGBColorSpace; mt.anisotropy = 4;
  const post = new Batch(); post.box(.6, 7.5, .6, 0x5a6068, -4, .5, 0); post.box(.6, 7.5, .6, 0x5a6068, 4, .5, 0); post.box(11.4, 6.7, .5, 0xf3efe2, 0, 5.2, 0); scene.add(post.mesh(mat));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 6.2), new THREE.MeshBasicMaterial({ map: mt, toneMapped: false })); face.position.set(0, 8.55, .3); scene.add(face);
  let shown = '';
  function marketBoard(big, small) {
    const key = big + small; if (key === shown) return; shown = key;
    mg.fillStyle = '#0f6b43'; mg.fillRect(0, 0, 512, 300); mg.strokeStyle = '#fff'; mg.lineWidth = 7; mg.strokeRect(12, 12, 488, 276);
    mg.fillStyle = '#fff'; mg.textAlign = 'center'; mg.font = '900 150px Overpass, sans-serif'; mg.fillText(big, 256, 172); mg.font = '700 46px Overpass, sans-serif'; mg.fillText(small, 256, 246); mt.needsUpdate = true;
  }

  /* ---------- machines: three kinds, each a still body and a moving part ---------- */
  const white = 0xffffff, body = [new Batch(), new Batch(), new Batch()], move = [new Batch(), new Batch(), new Batch()];
  body[0].cyl(.95, .55, 0x4a5058, 0, 0, 0, 14); body[0].cyl(.72, .9, white, 0, .5, 0, 14, .55);                                       // assembly: a robot arm
  move[0].at(xf(0, 1.2, 0, 0, 0, -.35), b => { b.box(.5, 2.4, .55, white, 0, 0, 0); b.cyl(.42, .7, 0x4a5058, 0, 2.05, 0, 10); }); move[0].at(xf(.86, 3.35, 0, 0, 0, -1.9), b => { b.box(.38, 1.9, .42, white, 0, 0, 0); b.box(.62, .3, .62, 0x4a5058, 0, 1.8, 0); });
  body[1].box(2.1, 2.7, 1.5, white, 0, 0, -.2); body[1].box(1.7, .12, .5, 0x4a5058, 0, 1, .75); body[1].box(1.75, 1.05, .08, 0x20303a, 0, 1.4, .56); // software: a loading cabinet with a screen
  move[1].box(1.45, .16, .05, white, 0, 0, .63); move[1].box(.9, .16, .05, white, -.27, .3, .63); move[1].box(1.2, .16, .05, white, -.12, .6, .63);
  body[2].box(.5, 2.5, 2.1, white, -1.05, 0, 0); body[2].box(.5, 2.5, 2.1, white, 1.05, 0, 0); body[2].box(2.6, .55, 2.1, white, 0, 2.4, 0); body[2].box(1.6, .7, 1.7, 0x4a5058, 0, 0, 0); // testing: an arch with a scanning light
  move[2].box(1.55, .14, 1.9, white, 0, 0, 0);
  const mMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 }), glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const N = 4 * MAX, inst = (b, m, n, cast = true) => { const x = new THREE.InstancedMesh(b.geometry(), m, n); x.castShadow = cast; x.receiveShadow = cast; x.frustumCulled = false; x.count = 0; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); x.setColorAt(0, _a.set(0xffffff)); scene.add(x); return x; };
  const bodies = body.map(b => inst(b, mMat, N)), movers = move.map((b, k) => inst(b, k ? glow : mMat, N, !k));
  const crate = new Batch(); crate.box(1.05, .82, 1.05, 0xc89a5b); crate.box(1.09, .12, 1.09, 0xa87a40, 0, .34, 0); const boxes = inst(crate, mat, 900);
  const pal = new Batch(); pal.box(2.4, .25, 2.4, 0x9c7a4a); pal.box(2.1, 2, 2.1, 0xe2cfa6, 0, .25, 0); pal.box(2.16, .22, 2.16, 0x8a6a3c, 0, .55, 0); pal.box(2.16, .22, 2.16, 0x8a6a3c, 0, 1.7, 0); const parcels = inst(pal, mat, 200); // machines on order, still wrapped
  const unit = new Batch(); unit.box(.7, .36, .56, 0x26323b); unit.box(.56, .05, .42, 0x6fd0e8, 0, .36, 0); const units = inst(unit, mat, 420, false);
  /* vans */
  const van = new Batch(); van.box(2, 1.7, 3.3, white, 0, .5, -.5); van.box(1.9, 1.15, 1.2, white, 0, .5, 1.75); van.box(1.7, .55, .1, 0x2a3b46, 0, 1.02, 2.36); van.box(2.04, .5, .8, 0x2a3b46, 0, 1.05, 1.6); for (const x of [-.95, .95]) for (const z of [-1.4, 1.5]) van.box(.3, .8, .8, 0x24292e, x, .05, z);
  van.box(.4, .2, .06, 0xffe9b0, -.6, .75, 2.37); van.box(.4, .2, .06, 0xffe9b0, .6, .75, 2.37);
  const vans = inst(van, mat, 90);
  /* chimney smoke */
  const puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: .55, depthWrite: false }), 40); puff.frustumCulled = false; scene.add(puff);

  /* ---------- state, eased so that a day a second still reads calmly ---------- */
  const view = LOTS.map(() => ({ n: [0, 0, 0], due: [0, 0, 0], busy: [0, 0, 0], q: [0, 0, 0], ship: 0, pop: [[], [], []] }));
  const traffic = [], owed = [0, 0, 0, 0, 0]; let day = 0, clock = 0, focus = null, aim = { x: 0, z: 0, k: 1 }, yaw = 0, want = 0, w = 1, h = 1, turn = 0, last = null, flow = 1;
  function reset() { traffic.length = 0; owed.fill(0); view.forEach(v => { v.busy = [0, 0, 0]; v.q = [0, 0, 0]; v.ship = 0; v.pop = [[], [], []]; }); last = null; }
  /** Read the season. Called every frame while it plays, and once after a jump. */
  function show(g, jump = false) {
    day = g.day; const dt = last && !jump ? Math.max(0, g.day - last.day) : 0;
    g.f.forEach((f, i) => {
      const v = view[i]; v.n = f.machines; v.due = f.due; v.t = f.busy.map((b, s) => b / f.machines[s]); v.tq = f.queue.map(q => q.length);
      if (jump) { v.busy = f.report ? [...f.report.use] : [0, 0, 0]; v.q = [...v.tq]; for (let s = 0; s < 3; s++) v.pop[s] = f.machines[s] ? Array(f.machines[s]).fill(1) : []; }
      if (last && dt) owed[i] += Math.max(0, f.orders - last.orders[i]) / VAN;
    });
    if (last && dt) owed[4] += Math.max(0, g.lost - last.lost) / VAN;
    if (dt) { const all = g.orders - last.all; flow = lerp(flow, all / dt, Math.min(1, dt / 4)); } else if (jump) flow = g.track.length ? g.track.at(-1).orders / g.R.step : 15;
    last = { day: g.day, orders: g.f.map(f => f.orders), lost: g.lost, all: g.orders };
  }
  const post3 = (x, z) => [x, z];
  const slots = [0, 2, 1, 3], gate = [0, 0, 0, 0];
  function send(i) { // a van comes in from one end of the crossroads, stops at the factory's bay and leaves
    if (traffic.length > 80) return; const side = r() < .5 ? -1 : 1, up = r() < .5;
    const g = i < 4 ? (i < 2 ? 0 : 1) : up ? (side < 0 ? 2 : 3) : side < 0 ? 1 : 0; if (clock < gate[g]) return void owed[i]++; gate[g] = clock + .13; // vans keep their distance
    const lane = 2.7; let p;
    if (i === 4) p = up ? [post3(-side * lane, -side * 130), post3(-side * lane, side * 130)] : [post3(-side * 150, side * lane), post3(side * 150, side * lane)];
    else {
      const [cx, cz] = LOTS[i], z = Math.sign(cz) * lane, dir = cz > 0 ? 1 : -1, bay = Math.sign(cz) * 7.6, x = cx + (slots[i] = (slots[i] + 1) % 5) * 6.4 - 12.8; // keep to one side of the road
      p = [post3(-dir * 150, z), post3(x - dir * 9, z), post3(x, bay), post3(x + dir * 9, z), post3(dir * 150, z)];
    }
    const len = [0]; for (let k = 1; k < p.length; k++) len.push(len[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]));
    traffic.push({ p, len, s: 0, stop: i < 4 ? .55 + r() * .3 : 0, at: i < 4 ? len[2] : Infinity, c: PAINT[Math.floor(r() * PAINT.length)], v: 62, a: null });
  }
  const spot = (i, s, k, n) => { const gap = Math.min(4.3, (RIGHT - LEFT - 1) / Math.max(1, n - 1)); return [LOTS[i][0] + LEFT + 1 + k * gap, .5, LOTS[i][1] + ROWS[s] - .2]; };
  const IDLE = new THREE.Color(0x7d858a), OFF = new THREE.Color(0x222a30);

  function machines(dt) {
    const t = clock, count = [0, 0, 0]; let nb = 0, np = 0, nu = 0;
    view.forEach((v, i) => {
      for (let s = 0; s < 3; s++) {
        const n = v.n[s], due = v.due[s]; if (!v.t) continue;
        const e = 1 - Math.exp(-dt * 3.2); v.busy[s] += (v.t[s] - v.busy[s]) * e; v.q[s] += (v.tq[s] - v.q[s]) * (1 - Math.exp(-dt * 5));
        const lit = v.busy[s] * n, pop = v.pop[s]; while (pop.length < n) pop.push(0); pop.length = n;
        for (let k = 0; k < Math.min(n, MAX); k++) {
          pop[k] = Math.min(1, pop[k] + dt * 2.4); const on = clamp(lit - k + .35), z = pop[k] < 1 ? 1 + .25 * Math.sin(pop[k] * Math.PI) : 1, sc = smooth(0, .7, pop[k]) * z, [x, y, zz] = spot(i, s, k, n + due), q = count[s]++, gap = Math.min(1, (RIGHT - LEFT) / Math.max(1, n + due - 1) / 3.4), g = sc * gap * 1.42;
          bodies[s].setMatrixAt(q, _m.compose(_v.set(x, y, zz), Q0, S1.setScalar(g || .001))); bodies[s].setColorAt(q, _a.copy(IDLE).lerp(tint[i], on));
          const ph = t * (2.3 + k * .13) + k * 2.1 + i + s;
          if (s === 0) { Q1.setFromAxisAngle(UP, on * Math.sin(ph) * 1.1 + (1 - on) * .5); movers[0].setMatrixAt(q, _m.compose(_v.set(x, y, zz), Q1, S1.setScalar(g || .001))); movers[0].setColorAt(q, _a.copy(IDLE).lerp(tint[i], on)); }
          else if (s === 1) { movers[1].setMatrixAt(q, _m.compose(_v.set(x, y + 1.52 * g, zz), Q0, S1.set(g * (.55 + .45 * Math.abs(Math.sin(ph))), g, g))); movers[1].setColorAt(q, _a.copy(OFF).lerp(_b.set(0x8ff0c0), on)); }
          else { movers[2].setMatrixAt(q, _m.compose(_v.set(x, y + (.95 + .6 * (1 + Math.sin(ph * 1.6)) * on) * g, zz), Q0, S1.setScalar(g || .001))); movers[2].setColorAt(q, _a.copy(OFF).lerp(_b.set(0xffe27a), on)); }
        }
        for (let k = 0; k < Math.min(due, MAX - n) && np < 200; k++) { const [x, y, zz] = spot(i, s, n + k, n + due), g = Math.min(1, (RIGHT - LEFT) / Math.max(1, n + due - 1) / 3.4) * 1.3; parcels.setMatrixAt(np, _m.compose(_v.set(x, y, zz), Q0, S1.setScalar(g))); np++; }
        for (let k = 0; k < Math.min(40, Math.round(v.q[s])) && nb < 900; k++) { const l = Math.floor(k / 8), c = k % 8; boxes.setMatrixAt(nb++, _m.compose(_v.set(LOTS[i][0] - 20.4 + (c % 4) * 1.15, .6 + l * .86, LOTS[i][1] + ROWS[s] - 1.2 + Math.floor(c / 4) * 1.2), Q0, S1.setScalar(1))); }
        const run = v.busy[s] * Math.min(1, v.n[s] / 3), dots = Math.round(9 * run); /* units riding the belt */
        for (let k = 0; k < dots && nu < 420; k++) { const u = ((t * .11 + k / 9 + s * .37 + i * .21) % 1); units.setMatrixAt(nu++, _m.compose(_v.set(LOTS[i][0] + LEFT - 2 + u * (RIGHT - LEFT + 4), 1.1, LOTS[i][1] + ROWS[s] + 2.75), Q0, S1.setScalar(1))); }
      }
    });
    for (let s = 0; s < 3; s++) for (const x of [bodies[s], movers[s]]) { x.count = count[s]; x.instanceMatrix.needsUpdate = true; x.instanceColor.needsUpdate = true; }
    boxes.count = nb; boxes.instanceMatrix.needsUpdate = true; parcels.count = np; parcels.instanceMatrix.needsUpdate = true; units.count = nu; units.instanceMatrix.needsUpdate = true;
  }
  const Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), S1 = new THREE.Vector3();
  function roads(dt) {
    for (let i = 0; i < 5; i++) { owed[i] = Math.min(owed[i], 6); if (owed[i] >= 1) { owed[i]--; send(i); } }
    let n = 0;
    for (let k = traffic.length - 1; k >= 0; k--) {
      const c = traffic[k];
      if (c.s >= c.at && c.stop > 0) c.stop -= dt; else { const near = c.at < Infinity ? clamp(Math.abs(c.s - c.at) / 26, .22, 1) : 1; c.s += c.v * near * dt; }
      const L = c.len.at(-1); if (c.s >= L) { traffic.splice(k, 1); continue; }
      let j = 1; while (c.len[j] < c.s) j++; const u = (c.s - c.len[j - 1]) / (c.len[j] - c.len[j - 1]), A = c.p[j - 1], B = c.p[j]; let x = lerp(A[0], B[0], u), z = lerp(A[1], B[1], u), a = Math.atan2(B[0] - A[0], B[1] - A[1]);
      const R = Math.hypot(x, z); if (R < 10) { const push = Math.sqrt(100 - Math.min(99, (Math.abs(z) < Math.abs(x) || c.p.length > 2 || Math.abs(A[1]) < 9 ? x * x : z * z))); if (Math.abs(A[1] - B[1]) < Math.abs(A[0] - B[0])) z = Math.sign(z || 1) * Math.max(Math.abs(z), push); else x = Math.sign(x || 1) * Math.max(Math.abs(x), push); } // round the island
      if (c.a == null) c.a = a; if (c.px != null && Math.hypot(x - c.px, z - c.pz) > .01) a = Math.atan2(x - c.px, z - c.pz); let d = a - c.a; d = Math.atan2(Math.sin(d), Math.cos(d)); c.a += d * Math.min(1, dt * 11); c.px = x; c.pz = z;
      Q1.setFromAxisAngle(UP, c.a); vans.setMatrixAt(n, _m.compose(_v.set(x, .16, z), Q1, S1.setScalar(1.12))); vans.setColorAt(n++, _a.set(c.c));
    }
    vans.count = n; vans.instanceMatrix.needsUpdate = true; if (n) vans.instanceColor.needsUpdate = true;
    for (let i = 0; i < 4; i++) for (let k = 0; k < 10; k++) { const work = covered.includes(i) ? .7 : view[i].busy[0], u = (clock * .12 + k / 10) % 1, back = LOTS[i][1] < 0, sx = i % 2 ? 1 : -1; puff.setMatrixAt(i * 10 + k, _m.compose(_v.set(LOTS[i][0] + sx * 19.6 + u * 5 + Math.sin(k * 3 + clock * .4) * u, (back ? 15.6 : 10.8) + u * 9, LOTS[i][1] - D / 2 - 2.6 - u * 2), Q0, S1.setScalar((.5 + u * 1.7) * Math.sin(Math.PI * Math.min(1, u * 1.05)) * work + .001))); }
    puff.instanceMatrix.needsUpdate = true;
  }
  const L = {};
  function light() {
    let k = 0; while (k < LIGHT.length - 2 && day > LIGHT[k + 1].d) k++; const A = LIGHT[k], B = LIGHT[k + 1], t = clamp((day - A.d) / (B.d - A.d));
    mixHex(A.top, B.top, t, sky.material.uniforms.top.value); mixHex(A.low, B.low, t, sky.material.uniforms.low.value); mixHex(A.fog, B.fog, t, scene.fog.color); mixHex(A.sun, B.sun, t, sun.color); mixHex(A.sky, B.sky, t, hemi.color); mixHex(A.gnd, B.gnd, t, hemi.groundColor);
    sun.intensity = lerp(A.si, B.si, t); hemi.intensity = lerp(A.hi, B.hi, t); windowsLit.opacity = lerp(A.n, B.n, t); const az = lerp(A.az, B.az, t) * Math.PI / 180, el = lerp(A.el, B.el, t) * Math.PI / 180;
    sun.position.set(Math.sin(az) * Math.cos(el) * 170, Math.sin(el) * 170, Math.cos(az) * Math.cos(el) * 170); L.n = lerp(A.n, B.n, t);
  }
  /** Where to stand: the whole estate, or one factory. `pad` keeps the subject clear of the panels, in pixels. */
  let pad = { l: 0, r: 0, t: 0, b: 0 };
  function lens(dt) {
    const tall = w / h < .9, iw = Math.max(200, w - pad.l - pad.r), ih = Math.max(200, h - pad.t - pad.b), halfV = Math.tan(camera.fov * Math.PI / 360), one = focus != null;
    const spanX = one ? 60 : tall ? 118 : 146, spanZ = one ? 44 : tall ? 98 : 88, dist = Math.max(spanX * h / iw / (2 * halfV) / 1, spanZ * h / ih / (2 * halfV) * .78);
    const goal = { x: one ? LOTS[focus][0] : 0, z: one ? LOTS[focus][1] + 1 : 1, k: dist }, e = dt > 0 ? 1 - Math.exp(-dt * 2.2) : 1; for (const q in goal) aim[q] += (goal[q] - aim[q]) * e;
    yaw += (want - yaw) * (dt > 0 ? 1 - Math.exp(-dt * 6) : 1); const a = yaw + (reduced ? 0 : Math.sin(turn * .1) * .05), p = tall ? 56 : 41, pr = p * Math.PI / 180;
    camera.position.set(aim.x + Math.sin(a) * Math.cos(pr) * aim.k, Math.sin(pr) * aim.k, aim.z + Math.cos(a) * Math.cos(pr) * aim.k); camera.lookAt(aim.x, 0, aim.z);
    scene.fog.near = aim.k * 1.15; scene.fog.far = aim.k * 1.15 + 330; camera.setViewOffset(w, h, (pad.r - pad.l) / 2, (pad.b - pad.t) / 2, w, h);
  }
  function size() {
    w = canvas.clientWidth || 1; h = canvas.clientHeight || 1; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, lite ? 1.75 : 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  size();
  return {
    show, reset, size, marketBoard, renderer,
    /** Close the roofs over some factories, given as a list of indexes. */
    cover(list) { covered = list; roofs.forEach((m, i) => { m.visible = list.includes(i); }); },
    focus(i, now) { focus = i; if (now) lens(0); }, pad(p) { pad = { ...pad, ...p }; }, turn(d) { want = clamp(want + d, -.7, .7); }, settle() { lens(0); },
    draw(dt, playing = true) { clock += dt * (playing ? 1 : .25); turn += dt; light(); machines(dt); roads(playing ? dt : dt * .6); lens(dt); renderer.render(scene, camera); },
    flow: () => flow,
    /** Where a factory's label goes on screen. */
    label(i) { camera.updateMatrixWorld(); _v.set(LOTS[i][0], LOTS[i][1] < 0 ? 9.5 : 6.5, LOTS[i][1] - D / 2).project(camera); return [(_v.x + 1) / 2 * w, (1 - _v.y) / 2 * h]; },
  };
}
