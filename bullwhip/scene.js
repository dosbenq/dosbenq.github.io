/* The road from the brewery to the shop, in 3D. The page tells it what is where; it moves the
 * trucks, crates and orders. Goods roll left, orders fly right. */
import * as THREE from '../drive/vendor/three.module.min.js';
import { Batch, BOX, xf, rng, lerp, clamp, smooth, roundBox, canvasTexture, glowTexture } from '../drive/kit.js';
import { TREES, cloudGeometry, signTexture } from '../drive/props.js';

const GAP = 36, STEP = GAP / 3;
export const X = [0, 1, 2, 3].map(i => (i - 1.5) * GAP);          // shop, wholesaler, distributor, brewery
const BUYERS = X[0] - 27;                                         // the customers' row in the order field
const WAVE = 1.55, HIGH = .46, FIELD = -17;                       // order columns: spacing, metres per crate, first row
const NAMES = ['SHOP', 'WHOLESALER', 'DISTRIBUTOR', 'BREWERY'];
const roadZ = x => 10 + 1.5 * Math.sin(x / 23 + .6);
/* Trucks stand at evenly spaced stops and all roll on by one stop a week. Stop 1 is the brewery's
 * dock, 4, 7 and 10 the others'; the two stops before a dock are "in two weeks" and "next week". */
const stopX = k => k <= 0 ? 118 : k >= 11 ? -128 : X[3] + STEP - STEP * k;
const dock = i => 10 - 3 * i, farStop = i => 8 - 3 * i, nearStop = i => 9 - 3 * i;

const MOODS = {
  classic: { top: 0x3b86b8, mid: 0xb4d5de, low: 0xf8e5c0, fog: 0xecdcb8, ground: 0xd3c690, field: 0xe3b867, sun: 0xffe6c4, sky: 0xdce9f4, gnd: 0xc4a070, si: 3.0, hi: 1.25, glow: .05, az: -34, el: 38 },
  heatwave: { top: 0x2577c4, mid: 0x93c9ec, low: 0xfff0cc, fog: 0xf5e3b4, ground: 0xd8c88a, field: 0xecc877, sun: 0xfff2d6, sky: 0xd6ebfa, gnd: 0xc8a868, si: 3.5, hi: 1.3, glow: 0, az: -30, el: 52 },
  ordinary: { top: 0x4b93c6, mid: 0xa8d4e6, low: 0xeaf2e4, fog: 0xd9e8d8, ground: 0xa3c47c, field: 0xb4cb7c, sun: 0xfff3dd, sky: 0xd9ebf7, gnd: 0x9caa74, si: 3.1, hi: 1.3, glow: 0, az: -38, el: 42 },
  dusk: { top: 0x1f5a7e, mid: 0xe0a06c, low: 0xffc885, fog: 0xd9a883, ground: 0xcfb98c, field: 0xd9ad70, sun: 0xffc595, sky: 0xc4d6e2, gnd: 0xb0957a, si: 3.1, hi: 1.75, glow: 1, az: -56, el: 26 },
};
const TINTS = { classic: [[5.6, 1.05, .5], [4.6, 1.5, .5], [3.6, .62, .5], [1.5, 1.05, .8], [5.2, 1.9, .6]], heatwave: [[1.1, 1.02, .8], [1.2, 1.08, .75], [1, 1, .85]], ordinary: [[1, 1.08, .9], [1.1, 1.15, .9], [2.1, 1.35, 2.0], [.95, 1, .9]] };

/* ---------- buildings, standing at their own origin, front to +z ---------- */
const BRICK = 0xa8553a, CREAM = 0xf0e2c4, DARK = 0x33404a, TRIM = 0xf7eedb;
function shop(b, g) {
  b.box(13, .3, 11, 0xcfc4ad, 0, 0, 1); b.box(12, 4.2, 8.4, CREAM, 0, .3, 0); b.box(12, 3.6, 8.4, 0xc7664a, 0, 4.5, 0);
  b.box(12.6, .5, 9, TRIM, 0, 4.3, 0); b.box(12.6, .7, 9, TRIM, 0, 8, 0); b.box(11.4, .3, 7.8, 0x7d7466, 0, 8.45, 0);
  g.box(7, 2.5, .1, 0xffffff, -2, .95, 4.22); b.box(7.3, .18, .3, DARK, -2, .8, 4.25); for (let i = 0; i < 5; i++) b.box(.14, 2.6, .22, DARK, -5.5 + i * 1.75, .9, 4.25); b.box(7.2, .16, .22, DARK, -2, 3.42, 4.25);
  b.box(1.9, 3.1, .14, 0x7a2f22, 3.7, .3, 4.22); g.box(1.3, 1.5, .1, 0xffffff, 3.7, 1.55, 4.28);
  for (let i = 0; i < 12; i++) b.at(xf(-5.6 + i * 1.02, 4.1, 4.2, 0, .5), () => b.box(1.02, .09, 2.2, i % 2 ? 0xd4321d : 0xfffaf0, 0, 0, 1.1));
  [-4, 0, 4].forEach(x => { g.box(1.5, 1.9, .1, 0xffffff, x, 5.3, 4.22); b.box(1.9, .18, .4, TRIM, x, 5.1, 4.3); b.box(1.9, .22, .3, TRIM, x, 7.25, 4.25); b.box(.09, 1.9, .16, TRIM, x, 5.3, 4.25); });
  b.box(2, .12, .6, 0x8a6440, -4.4, .8, 6); [-5.2, -3.6].forEach(x => b.box(.12, .5, .5, DARK, x, .3, 6));
  b.cyl(.38, .8, 0x9a5b3c, 5.4, .3, 5.3, 10); b.ball(.62, 0x5f8f45, 5.4, 1.45, 5.3, 1); b.cyl(.38, .8, 0x9a5b3c, 1.9, .3, 5.3, 10); b.ball(.62, 0x6fa04e, 1.9, 1.45, 5.3, 1);
}
function wholesaler(b, g) {
  b.box(15.4, .3, 12, 0xc9bfa9, 0, 0, 1); b.box(14, 5.6, 9, BRICK, 0, .3, 0);
  const s = new THREE.Shape(); s.moveTo(-7.5, 0); s.lineTo(7.5, 0); s.lineTo(0, 3.4); s.closePath();
  b.add(new THREE.ExtrudeGeometry(s, { depth: 9, bevelEnabled: false }), BRICK, xf(0, 5.9, -4.5));
  [-1, 1].forEach(k => b.box(8.7, .32, 10, 0x4c5a62, k * 3.85, 7.55, 0, 0, 0, -k * .425));
  b.box(.5, .3, 10.1, 0x3b474e, 0, 9.35, 0);
  [-4.5, 0, 4.5].forEach(x => { b.box(3.5, 3.6, .2, TRIM, x, .3, 4.45); b.box(3, 3.2, .16, 0xb8bfc0, x, .3, 4.56); for (let i = 0; i < 7; i++) b.box(3, .05, .06, 0x8d9698, x, .7 + i * .42, 4.67); b.box(.25, .5, .3, 0x22282c, x - 1.6, .5, 4.7); b.box(.25, .5, .3, 0x22282c, x + 1.6, .5, 4.7); });
  g.add(new THREE.CylinderGeometry(1, 1, .12, 20), 0xffffff, xf(0, 7.2, 4.56, Math.PI / 2)); b.add(new THREE.TorusGeometry(1.05, .13, 6, 24), TRIM, xf(0, 7.2, 4.6));
  [-5, -2.5, 2.5, 5].forEach(x => { g.box(1, .8, .1, 0xffffff, x, 4.75, 4.52); b.box(1.2, .12, .2, TRIM, x, 4.62, 4.56); });
}
function distributor(b, g) {
  b.box(18.5, .3, 12, 0xc4c1b6, 0, 0, 1); b.box(17, 5.4, 9, 0x3f7d6a, 0, .3, 0); b.box(17.1, 1, 9.1, 0xe9e4d2, 0, .3, 0);
  for (let i = 0; i < 28; i++) b.box(.08, 4.3, .06, 0x356b5b, -8.3 + i * .615, 1.3, 4.52);
  for (let i = 0; i < 4; i++) { // a sawtooth roof with glass facing the morning
    const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(4.25, 0); s.lineTo(0, 2.3); s.closePath();
    b.add(new THREE.ExtrudeGeometry(s, { depth: 9, bevelEnabled: false }), 0xdcd8ca, xf(-8.5 + i * 4.25, 5.7, -4.5)); g.box(.08, 1.7, 8.2, 0xffffff, -8.55 + i * 4.25, 5.95, 0);
  }
  [-5.6, -1.9, 1.9, 5.6].forEach((x, i) => { b.box(2.9, 3.5, .2, 0xf3b81e, x, .3, 4.5); b.box(2.5, 3.1, .16, 0xeef0ec, x, .3, 4.62); g.box(1.9, .4, .08, 0xffffff, x, 2.5, 4.74); });
  b.box(17.4, .3, 1.4, 0xe9e4d2, 0, 4.4, 5.1);
}
function brewery(b, g) {
  b.box(17, .3, 12, 0xcabfa8, 1, 0, 1); b.box(12, 7.4, 9, 0x9c4a33, 0, .3, 0); b.box(12.6, .5, 9.6, TRIM, 0, 7.5, 0); b.box(12.2, .9, 9.2, 0x8c412d, 0, 8, 0);
  b.box(5, 13.4, 5, 0xa8553a, -4.2, .3, -1); b.box(5.6, .5, 5.6, TRIM, -4.2, 13.4, -1); b.add(new THREE.ConeGeometry(4.1, 3.2, 4), 0x3f6b5c, xf(-4.2, 15.5, -1, 0, Math.PI / 4));
  [-1.7, .8, 3.3].forEach(x => { g.box(1.4, 3.6, .1, 0xffffff, x + .9, 1.6, 4.52); g.add(new THREE.CylinderGeometry(.7, .7, .1, 16), 0xffffff, xf(x + .9, 5.2, 4.52, Math.PI / 2)); b.box(1.8, .2, .35, TRIM, x + .9, 1.45, 4.6); b.box(.1, 4.2, .16, DARK, x + .9, 1.6, 4.56); b.box(1.4, .1, .16, DARK, x + .9, 3.4, 4.56); });
  b.box(2.6, 3.4, .16, 0x5b3a26, -4.2, .3, 4.52); b.box(3, .3, .3, TRIM, -4.2, 3.7, 4.55); g.add(new THREE.CylinderGeometry(.95, .95, .1, 22), 0xffffff, xf(-4.2, 11.4, 1.54, Math.PI / 2)); b.add(new THREE.TorusGeometry(1, .12, 6, 24), TRIM, xf(-4.2, 11.4, 1.57));
  b.cyl(1.1, 17, 0x9c4a33, 3.7, .3, -3, 14, .75); b.cyl(.95, .6, TRIM, 3.7, 16.2, -3, 14); b.cyl(.9, .5, 0x3a2a22, 3.7, 17.1, -3, 14);
}

export function createScene(canvas, { reduced = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__keep });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = .98;
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xffffff, 120, 460);
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 1600), rand = rng(1989);
  const put = o => (scene.add(o), o);

  /* sky */
  const sky = put(new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, haze: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, sunC: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 p; void main(){ p=position; vec4 q=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=q.xyww; }',
    fragmentShader: 'varying vec3 p; uniform vec3 top,mid,low,haze,sun,sunC; void main(){ vec3 d=normalize(p); float h=max(d.y,0.); vec3 c=mix(haze,low,smoothstep(-.004,.03,d.y)); c=mix(c,mid,smoothstep(.01,.085,h)); c=mix(c,top,smoothstep(.05,.36,h)); float a=max(dot(d,sun),0.); c+=sunC*(pow(a,7.)*.16+pow(a,60.)*.25)*smoothstep(-.03,.05,d.y); gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}',
  }))); sky.frustumCulled = false; sky.renderOrder = 10;
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .07; sun.shadow.radius = 3; sun.shadow.camera.near = 1; sun.shadow.camera.far = 420;
  scene.add(sun, sun.target, hemi);

  /* land */
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86 });
  const land = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1 });
  const crop = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, map: canvasTexture(128, 128, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#fff' : '#dcd6c6'; g.fillRect(0, i * 16, w, 16); } }, { repeat: true }) });
  {
    const g = new THREE.PlaneGeometry(900, 640, 90, 64); g.rotateX(-Math.PI / 2); const p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); const away = Math.max(smooth(105, 230, Math.abs(x)), smooth(85, 200, -z), smooth(30, 120, z) * .35) * smooth(18, 80, Math.abs(z - 10)); // hills all round, but a flat valley for the road
      p.setY(i, away * (9 + 9 * Math.sin(x * .021 + 1) * Math.cos(z * .025) + 4 * Math.sin(x * .05 + z * .04)) - .02); const k = .93 + rand() * .1; col.push(k, k, k); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); const m = put(new THREE.Mesh(g, land)); m.receiveShadow = true;
    const f = new THREE.PlaneGeometry(172, 62); f.rotateX(-Math.PI / 2); const u = f.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 14, u.getY(i) * 10);
    const c = put(new THREE.Mesh(f, crop)); c.position.set(-14, .03, FIELD - 27); c.receiveShadow = true;
  }
  /* road */
  const road = new Batch();
  { const strip = (w, y, color, from = -440, to = 440, n = 260) => { const pos = [], idx = []; for (let i = 0; i <= n; i++) { const x = lerp(from, to, i / n), z = roadZ(x); pos.push(x, y, z - w / 2, x, y, z + w / 2); if (i < n) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); road.add(g, color); };
    strip(8.6, .05, 0xcdbf9f); strip(7, .09, 0x4a5258); strip(.14, .12, 0xf5f0e0); // edge and middle lines
    for (let x = -300; x < 300; x += 4) strip(.16, .125, 0x4a5258, x, x + 1.7, 2);
    X.forEach((x, i) => road.box([15, 17, 20, 19][i], .1, 6, 0xb9b0a0, x + (i === 3 ? 1 : 0), .01, 5.6)); X.forEach((x, i) => { if (i < 3) road.box(9.4, .12, 9.4, 0xc9bda3, x + 14.6, 0, -.6); else road.box(9.4, .12, 9.4, 0xc9bda3, x + 21, 0, -.6); road.box(5.6, .12, 9.4, 0xc9bda3, x - 12.2, 0, -.6); }); }
  put(road.mesh(mat, { cast: false }));
  /* buildings and signs */
  const solid = new Batch(), panes = new Batch();
  [shop, wholesaler, distributor, brewery].forEach((f, i) => { const m = xf(X[i], 0, 0); solid.at(m, () => panes.at(m, () => f(solid, panes))); });
  put(solid.mesh(mat));
  const glass = new THREE.MeshStandardMaterial({ color: 0x5d7f93, roughness: .25, metalness: .1, emissive: 0xffc46b, emissiveIntensity: 0 }); put(panes.mesh(glass, { cast: false }));
  const signAt = [[9.6, 9.4], [10.6, 12.4], [9.9, 13], [11.4, 9.4]], posts = new Batch(); // height, width
  NAMES.forEach((n, i) => { const [y, w] = signAt[i], h = 2.5, z = i === 3 ? 4.2 : 3.6, x = X[i] + (i === 3 ? 2.6 : 0); const m = put(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: signTexture(1024, Math.round(1024 * h / w), '#0f6b43', [{ t: n, size: 640 * h / w, y: 1024 * h / w * .53 }]), transparent: true, roughness: .6, side: THREE.DoubleSide }))); m.position.set(x, y + h / 2, z); m.castShadow = true; [-.36, .36].forEach(k => posts.box(.18, 3, .18, 0x59646b, x + w * k, y - 1.6, z - .14)); });
  put(posts.mesh(mat));
  /* what is brewing: two copper tanks beside the brewery, each with a gauge */
  const copper = new Batch(), tankX = [X[3] + 9.2, X[3] + 13.8];
  tankX.forEach(x => { copper.cyl(2, 5, 0xc87a46, x, .9, -.5, 22); copper.add(new THREE.SphereGeometry(2, 22, 8, 0, 7, 0, Math.PI / 2), 0xd48a55, xf(x, 5.9, -.5, 0, 0, 0, 1, .6, 1)); copper.cyl(.35, 1.4, 0xa85f33, x, 6.9, -.5, 10); [1.7, 3.4, 5.2].forEach(y => copper.cyl(2.06, .14, 0xa85f33, x, y, -.5, 22)); [[-1.3, 1], [1.3, 1], [0, -1.6]].forEach(([q, z]) => copper.box(.25, 1, .25, DARK, x + q, 0, z - .5)); copper.box(.72, 4.4, .16, 0x2a333a, x, 1.2, 1.5); });
  put(copper.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .36, metalness: .35 })));
  const gauges = tankX.map(x => { const m = put(new THREE.Mesh(BOX, new THREE.MeshStandardMaterial({ color: 0xf3b81e, emissive: 0xf3a01e, emissiveIntensity: .5 }))); m.position.set(x, 1.3, 1.62); m.scale.set(.46, .01, .1); return m; });

  /* trees, hills' edge, clouds */
  const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), groves = [];
  { const spots = { round: [], oak: [], pine: [], bush: [] };
    const clear = (x, z) => z > 17.5 || z < FIELD - 60 || (x < -103 || x > 76) && Math.abs(z - roadZ(x)) > 8;
    for (let n = 0; n < 520; n++) { const x = (rand() - .5) * 420, z = lerp(-190, 64, rand()); if (!clear(x, z) || (z > 17 && z < 36 && rand() < .5)) continue; const front = z > 0; const kind = front ? (rand() < .72 ? 'bush' : 'round') : ['round', 'oak', 'pine', 'oak'][Math.floor(rand() * 4)]; if (front && kind !== 'bush' && z < 34) continue; spots[kind].push([x, z]); }
    X.forEach(x => { [[-9, -9], [9.5, -8.5]].forEach(([a, c]) => spots.round.push([x + a, c - 1])); });
    const o = new THREE.Object3D(), ray = new THREE.Raycaster(), ground = scene.children.find(c => c.material === land);
    for (const [k, list] of Object.entries(spots)) { const m = new THREE.InstancedMesh(TREES[k](), leaf, list.length); list.forEach(([x, z], i) => { let y = 0; if (Math.abs(x) > 100 || z < -80 || z > 28) { ray.set(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0)); const h = ray.intersectObject(ground)[0]; y = h ? h.point.y : 0; } o.position.set(x, y - .1, z); o.rotation.y = rand() * 6; o.scale.setScalar((k === 'bush' ? .8 : 1.05) + rand() * .7); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = true; m.receiveShadow = true; groves.push(m); put(m); } }
  /* the near side of the road: a fence, straw bales and tufts of grass */
  { const f = new Batch(); for (let x = -240; x < 240; x += 3.2) { const z = roadZ(x) + 7.6; f.box(.2, 1.3, .2, 0xe9dfc8, x, 0, z, rand() * .2); f.at(xf(x + 1.6, 0, (z + roadZ(x + 3.2) + 7.6) / 2, 0, Math.atan2(roadZ(x) - roadZ(x + 3.2), 3.2)), () => { f.box(3.25, .16, .08, 0xe9dfc8, 0, .5, 0); f.box(3.25, .16, .08, 0xe9dfc8, 0, .95, 0); }); }
    for (let n = 0; n < 34; n++) { const x = lerp(-110, 110, rand()), z = lerp(26, 62, rand()), a = rand() * 6; f.add(new THREE.CylinderGeometry(1.25, 1.25, 1.7, 18), 0xe2b95f, xf(x, 1.2, z, 0, a, Math.PI / 2)); f.add(new THREE.CylinderGeometry(.8, .8, 1.74, 14), 0xc99a45, xf(x, 1.2, z, 0, a, Math.PI / 2)); }
    put(f.mesh(mat));
    const blade = new Batch(); for (let i = 0; i < 5; i++) blade.add(new THREE.ConeGeometry(.09, .9, 3), 0xffffff, xf(Math.cos(i * 1.3) * .22, .4, Math.sin(i * 1.3) * .22, Math.sin(i * 1.3) * .3, 0, -Math.cos(i * 1.3) * .3)); const g = new THREE.InstancedMesh(blade.geometry(), land, 900), o = new THREE.Object3D(); for (let n = 0; n < 900; n++) { const x = lerp(-125, 110, rand()), z = lerp(19, 70, Math.pow(rand(), 1.3)); o.position.set(x, 0, z); o.rotation.y = rand() * 6; o.scale.setScalar(.7 + rand() * .9); o.updateMatrix(); g.setMatrixAt(n, o.matrix); g.setColorAt(n, new THREE.Color().setScalar(.62 + rand() * .3)); } g.receiveShadow = true; put(g); }
  const puff = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .85, fog: false }), clouds = new THREE.Group(); put(clouds);
  [[-60, 104, 1.3], [-32, 150, 1], [-8, 112, .9], [18, 150, 1.2], [46, 108, 1.1], [75, 140, 1.4]].forEach(([d, y, k], i) => { const m = new THREE.Mesh(cloudGeometry(i), puff), a = d * Math.PI / 180; m.position.set(Math.sin(a) * 620, y, -Math.cos(a) * 620); m.scale.set(5.6 * k, 3.4 * k, 5.6 * k); m.lookAt(0, y, 0); clouds.add(m); });

  /* smoke from the chimney */
  const smoke = Array.from({ length: 7 }, (_, i) => { const s = put(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xf6efe4, transparent: true, depthWrite: false, opacity: 0 }))); s.userData.o = i / 7; return s; });

  /* ---------- the things that move ---------- */
  const crateTex = canvasTexture(128, 128, (g, w, h) => { g.fillStyle = '#d9a25c'; g.fillRect(0, 0, w, h); ['#c98f49', '#e3b06d', '#cf974f'].forEach((c, i) => { g.fillStyle = c; g.fillRect(8, 10 + i * 38, w - 16, 32); }); g.fillStyle = '#8a5a2b'; g.fillRect(0, 0, w, 7); g.fillRect(0, h - 7, w, 7); g.fillRect(0, 0, 9, h); g.fillRect(w - 9, 0, 9, h); [[14, 26], [w - 14, 26], [14, 102], [w - 14, 102]].forEach(([x, y]) => { g.fillStyle = '#5f3d1c'; g.beginPath(); g.arc(x + (x < 64 ? 6 : -6), y, 3, 0, 7); g.fill(); }); g.fillStyle = '#0f6b43'; g.beginPath(); g.arc(64, 64, 21, 0, 7); g.fill(); g.fillStyle = '#fff4d8'; g.font = '900 30px Overpass, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('B', 64, 67); });
  const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: .8 });
  const O = new THREE.Object3D(), tone = new THREE.Color();
  const many = (geo, m, n, cast = true) => { const x = new THREE.InstancedMesh(geo, m, n); x.count = 0; x.castShadow = cast; x.receiveShadow = true; x.frustumCulled = false; return put(x); };
  const YARD = 520, C = 1.24, crates = X.map(() => many(BOX, crateMat, YARD));
  crates.forEach((m, i) => { for (let n = 0; n < YARD; n++) { const c = n % 25, y = Math.floor(n / 25), a = c % 5, d = Math.floor(c / 5); O.position.set(X[i] + (i === 3 ? 21 : 14.6) + (a - 2) * C * 1.12, .12 + (y + .5) * C * .86, -.6 + (2 - d) * C * 1.12); O.rotation.y = (rand() - .5) * .09; O.scale.set(C, C * .84, C); O.updateMatrix(); m.setMatrixAt(n, O.matrix); m.setColorAt(n, tone.setScalar(.88 + rand() * .2)); } });
  /* crates that are owed: hollow red frames where the goods should be */
  const frame = canvasTexture(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(212,50,29,.16)'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d4321d'; g.lineWidth = 16; g.strokeRect(6, 6, w - 12, h - 12); });
  const owedMat = new THREE.MeshBasicMaterial({ map: frame, transparent: true, depthWrite: false, side: THREE.DoubleSide }), OWE = 160, owed = X.map(() => many(BOX, owedMat, OWE, false));
  owed.forEach((m, i) => { m.receiveShadow = false; for (let n = 0; n < OWE; n++) { const c = n % 15, y = Math.floor(n / 15); O.position.set(X[i] - 12.2 + (c % 3 - 1) * C * 1.16, .14 + (y + .5) * C * .9, -.6 + (2 - Math.floor(c / 3)) * C * 1.16); O.rotation.set(0, 0, 0); O.scale.set(C, C * .84, C); O.updateMatrix(); m.setMatrixAt(n, O.matrix); } });
  /* covered yards: during a season you can't see what the others hold */
  const tarpGeo = roundBox(8, 3.4, 8, .5), tarps = X.map((x, i) => { const g = new THREE.Group(); const m = new THREE.Mesh(tarpGeo, new THREE.MeshStandardMaterial({ color: 0x4d6a78, roughness: .9 })); m.position.y = 1.7; m.castShadow = m.receiveShadow = true; g.add(m); [-2, 2].forEach(q => { const r = new THREE.Mesh(roundBox(.16, 3.5, 8.12, .06), new THREE.MeshStandardMaterial({ color: 0xe9dcc0 })); r.position.set(q, 1.72, 0); g.add(r); }); g.position.set(x + (i === 3 ? 21 : 14.6), .1, -.6); return put(g); });
  /* people waiting at the shop */
  const folk = [0xd4321d, 0x1b4f8f, 0xf3b81e, 0x0f6b43, 0xfff1d6, 0x6b4226, 0x2a8a92], body = many(new THREE.CapsuleGeometry(.36, .8, 3, 10), new THREE.MeshStandardMaterial({ roughness: .9 }), 40), head = many(new THREE.SphereGeometry(.3, 12, 8), new THREE.MeshStandardMaterial({ roughness: .8 }), 40);
  for (let n = 0; n < 40; n++) { const px = X[0] - 7.5 - (n % 8) * 1.35 - rand() * .3, pz = 3.9 - Math.floor(n / 8) * 1.4 + rand() * .3; O.rotation.set(0, 0, 0); O.scale.setScalar(1); O.position.set(px, .85, pz); O.updateMatrix(); body.setMatrixAt(n, O.matrix); body.setColorAt(n, tone.set(folk[n * 3 % 7])); O.position.y = 1.85; O.updateMatrix(); head.setMatrixAt(n, O.matrix); head.setColorAt(n, tone.set([0xe8b48c, 0x9b6a45, 0xc98f63, 0x6f4a30][n % 4])); }

  /* trucks: twelve in a row, 12 metres apart */
  const chassis = new Batch(), cab = new Batch();
  { const b = chassis, K = 0x22282c; b.box(6.8, .3, 1.5, K, .3, .62, 0); b.box(5.1, .2, 2.5, 0x8a6440, 1.05, .92, 0); b.box(.16, 1.1, 2.5, 0x6d4d30, -1.55, 1.1, 0); [-1.24, 1.24].forEach(z => b.box(5.1, .3, .08, 0x6d4d30, 1.05, 1.1, z));
    [-2.5, 1.7, 2.9].forEach(x => [-1.02, 1.02].forEach(z => { b.add(new THREE.CylinderGeometry(.5, .5, .36, 16), 0x17191d, xf(x, .5, z, Math.PI / 2)); b.add(new THREE.CylinderGeometry(.22, .22, .4, 10), 0xc9cfd2, xf(x, .5, z, Math.PI / 2)); }));
    b.box(.06, .7, 2, 0x23323d, -3.56, 1.75, 0); [-1.17, 1.17].forEach(z => b.box(.9, .6, .05, 0x23323d, -2.85, 1.8, z)); [-.8, .8].forEach(z => b.box(.08, .2, .34, 0xfff4d6, -3.58, 1, z)); b.box(.1, .24, 2.3, 0xd6dadb, -3.6, .66, 0);
    cab.add(roundBox(1.75, 1.75, 2.3, .2), 0xffffff, xf(-2.68, 1.65, 0)); }
  const TR = 12, rig = many(chassis.geometry(), mat, TR), cabs = many(cab.geometry(), new THREE.MeshStandardMaterial({ roughness: .42, metalness: .05 }), TR), loads = many(BOX, crateMat, TR * 180), covers = many(roundBox(5.2, 1.5, 2.6, .3), new THREE.MeshStandardMaterial({ color: 0x4d6a78, roughness: .9 }), TR);
  const cabInk = [0xd4321d, 0xf1efe7, 0x1b4f8f, 0xf3b81e]; for (let n = 0; n < TR; n++) cabs.setColorAt(n, tone.set(cabInk[n % 4]));
  const L = .8, seatOnBed = n => { const c = n % 18; return [-1.05 + (c % 6) * L * 1.04, 1.04 + (Math.floor(n / 18) + .5) * L * .86, (Math.floor(c / 6) - 1) * L * 1.02]; };
  /* orders: paper envelopes */
  const paper = new Batch(); paper.box(1.9, 1.25, .1, 0xfffaf0, 0, -.6, 0); paper.box(.02, .02, .02, 0xfffaf0); [-1, 1].forEach(s => paper.add(BOX, 0xcfc4ad, xf(s * .46, .24, .06, 0, 0, s * -.6, 1.12, .05, .02))); paper.add(new THREE.CylinderGeometry(.2, .2, .06, 14), 0xd4321d, xf(0, -.02, .08, Math.PI / 2));
  const mail = [0, 1, 2, 3].map(() => { const m = paper.mesh(mat); m.visible = false; return put(m); });
  /* the order field: one column a week, as tall as the order */
  const WEEKS = 36, cols = many(BOX, new THREE.MeshStandardMaterial({ roughness: .75 }), 5 * WEEKS), tall = new Float32Array(5 * WEEKS), want = new Float32Array(5 * WEEKS); cols.count = 5 * WEEKS;
  const colX = r => r ? X[r - 1] : BUYERS, colZ = w => FIELD - w * WAVE;

  /* ---------- camera: frame a set of points inside the free part of the window ---------- */
  let W = 1, H = 1, safe = { l: 0, t: 0, r: 0, b: 0 }, view = { name: 'intro', seat: 0 }, swing = 0, swingNow = 0;
  const goal = { p: new THREE.Vector3(0, 60, 120), t: new THREE.Vector3() }, now = { p: new THREE.Vector3(-60, 70, 190), t: new THREE.Vector3() }, probe = new THREE.PerspectiveCamera(30, 1, 1, 1600), q = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3();
  let reach = 100, peak = 24, weeksShown = 24;
  function aim() {
    const tallScreen = W / H < .8, pts = []; let az, el;
    const box = (x0, x1, y0, y1, z0, z1) => { for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) pts.push(new THREE.Vector3(x, y, z)); };
    if (view.name === 'seat') { const i = view.seat, x = X[i]; if (i === 3) box(x - 15, x + 24, 0, 13, -4, 12); else box(x - 14, x + (tallScreen ? 27 : 30), 0, i ? 11.5 : 10.5, -4, 13); az = tallScreen ? -.6 : -.42; el = tallScreen ? .42 : .36; reach = 34; }
    else if (view.name === 'field') { const top = Math.max(14, peak * HIGH + 3), back = colZ(weeksShown); box(BUYERS - 3, X[3] + 6, 0, 4, back, 14); pts.push(new THREE.Vector3(X[3], top, back * .5), new THREE.Vector3(X[3], top, FIELD)); az = tallScreen ? -.9 : -.5; el = tallScreen ? .5 : .46; reach = 92; }
    else { box(X[0] - 12, X[3] + 17, 0, 15, -4, 13); const wide = (W - safe.l - safe.r) / Math.max(1, H - safe.t - safe.b); az = wide < .95 ? -1.0 : wide < 1.9 ? -.8 : -.42; el = wide < .95 ? .44 : wide < 1.9 ? .3 : .25; reach = 84; }
    az += swingNow; dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const cx = (safe.l + (W - safe.l - safe.r) / 2) / W * 2 - 1, cy = 1 - (safe.t + (H - safe.t - safe.b) / 2) / H * 2, hx = (W - safe.l - safe.r) / W, hy = (H - safe.t - safe.b) / H;
    probe.aspect = W / H; probe.updateProjectionMatrix(); const tan = Math.tan(15 * Math.PI / 180); let d = 120; const t = goal.t.set(0, 0, 0); pts.forEach(p => t.add(p)); t.divideScalar(pts.length);
    for (let k = 0; k < 18; k++) {
      probe.position.copy(t).addScaledVector(dir, d); probe.lookAt(t); probe.updateMatrixWorld(); probe.matrixWorldInverse.copy(probe.matrixWorld).invert();
      let a = 9, b = -9, c = 9, e = -9; for (const p of pts) { q.copy(p).project(probe); a = Math.min(a, q.x); b = Math.max(b, q.x); c = Math.min(c, q.y); e = Math.max(e, q.y); }
      d *= clamp(Math.max((b - a) / 2 / hx, (e - c) / 2 / hy), .6, 1.7);
      right.setFromMatrixColumn(probe.matrixWorld, 0); up.setFromMatrixColumn(probe.matrixWorld, 1); t.addScaledVector(right, ((a + b) / 2 - cx) * d * tan * probe.aspect * .9).addScaledVector(up, ((c + e) / 2 - cy) * d * tan * .9);
    }
    goal.p.copy(t).addScaledVector(dir, d);
  }

  /* ---------- state ---------- */
  const mood = { ...MOODS.classic }; ['top', 'mid', 'low', 'fog', 'ground', 'field', 'sun', 'sky', 'gnd'].forEach(k => mood[k] = new THREE.Color(MOODS.classic[k]));
  let season = 'classic', dusk = false, state = null, from = null, clock = 0, span = 1, done = null, mine = -1, open = true, first = true, tarpK = X.map(() => 0);
  const shown = { inv: [12, 12, 12, 12], back: [0, 0, 0, 0], near: 4, far: 4 };
  const zero = () => [0, 0, 0, 0];
  const sees = i => open || i === mine;

  function paintTrees() { const t = TINTS[season], r = rng(7); groves.forEach(m => { for (let i = 0; i < m.count; i++) { const c = t[Math.floor(r() * t.length)], k = .9 + r() * .2; m.setColorAt(i, tone.setRGB(c[0] * k, c[1] * k, c[2] * k)); } m.instanceColor.needsUpdate = true; }); }
  paintTrees();

  function trucks(k) { // k: 0 at last week's stops, 1 at this week's
    const s = state, at = new Array(TR).fill(0), hid = new Array(TR).fill(false); let n = 0;
    for (let i = 0; i < 3; i++) { at[farStop(i)] = s.far[i]; at[nearStop(i)] = s.near[i]; at[dock(i)] = k < .86 ? s.got[i] : 0; const show = sees(i); hid[nearStop(i)] = hid[dock(i)] = !show; hid[farStop(i)] = !show && !sees(i + 1); if (!show && !sees(i + 1)) hid[dock(i)] = true; }
    if (k <= 0) at[dock(0)] = at[dock(1)] = at[dock(2)] = 0;
    for (let t = 0; t < TR; t++) {
      const stop = t, x = lerp(stopX(stop - 1), stopX(stop), k), z = roadZ(x) - 1.75, turn = Math.atan(-(roadZ(x + 1) - roadZ(x - 1)) / 2), bump = k > 0 && k < 1 && !reduced ? Math.sin(x * 2.1) * .03 : 0;
      O.position.set(x, .1 + bump, z); O.rotation.set(0, turn, 0); O.scale.setScalar(t ? 1 : .001); O.updateMatrix(); rig.setMatrixAt(t, O.matrix); cabs.setMatrixAt(t, O.matrix); const base = O.matrix.clone();
      const covered = hid[t] && t > 1 && t < 11; O.position.set(1.05, 1.75, 0); O.rotation.set(0, 0, 0); O.scale.setScalar(covered ? 1 : .001); O.updateMatrix(); O.matrix.premultiply(base); covers.setMatrixAt(t, O.matrix);
      if (!covered) { const c = Math.min(180, at[t]); for (let j = 0; j < c && n < loads.instanceMatrix.count; j++) { const [a, b, d] = seatOnBed(j); O.position.set(a, b, d); O.scale.set(L, L * .84, L); O.updateMatrix(); O.matrix.premultiply(base); loads.setMatrixAt(n++, O.matrix); } }
    }
    rig.count = cabs.count = covers.count = TR; loads.count = n;
    [rig, cabs, covers, loads].forEach(m => m.instanceMatrix.needsUpdate = true);
  }
  function yards(k) {
    const f = from || state, e = smooth(.12, .9, k);
    for (let i = 0; i < 4; i++) { const v = sees(i); crates[i].count = v ? Math.min(YARD, Math.round(lerp(f.inv[i], state.inv[i], e))) : 0; owed[i].count = v ? Math.min(OWE, Math.round(lerp(f.back[i], state.back[i], e))) : 0; }
    body.count = head.count = sees(0) ? Math.min(40, Math.round(lerp(f.back[0], state.back[0], e))) : 0;
    const lv = v => .02 + 4.1 * (1 - Math.exp(-v / 16)); [[lerp(f.near[3], state.near[3], e), 0], [lerp(f.far[3], state.far[3], e), 1]].forEach(([v, j]) => { const h = sees(3) ? lv(v) : .02; gauges[j].scale.y = h; gauges[j].position.y = 1.3 + h / 2; });
  }
  function letters(k) {
    mail.forEach((m, i) => { const u = clamp(k * 1.7 - (i * .05)); m.visible = k > 0 && k < 1 && u > 0 && u < 1; if (!m.visible) return; const a = X[i] + 2, b = i === 3 ? X[3] + 11 : X[i + 1] - 2, e = u * u * (3 - 2 * u); m.position.set(lerp(a, b, e), 9 + Math.sin(e * Math.PI) * (i === 3 ? 5 : 8), 6); m.rotation.set(0, -.35, Math.sin(u * 9) * .12); const s = 1.35 * smooth(0, .12, u) * (1 - smooth(.9, 1, u)); m.scale.setScalar(Math.max(.01, s)); });
  }

  const c1 = new THREE.Color();
  let last = 0, live = false, raf = 0, sm = 0, dpr = 1, slow = 0;
  function frame3(t) {
    raf = live ? requestAnimationFrame(frame3) : 0;
    const dt = Math.min(.1, (t - last) / 1000 || .016); last = t; draw(dt, t / 1000);
    if (dt > .034 && !document.hidden) { if (++slow > 45 && dpr > 1) { dpr = Math.max(1, dpr * .8); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); slow = 0; } } else slow = Math.max(0, slow - 1);
  }
  function draw(dt, t) {
    const k1 = reduced || first ? 1 : 1 - Math.exp(-dt * 2.6);
    if (Math.abs(swing - swingNow) > .0005) { swingNow += (swing - swingNow) * (reduced ? 1 : 1 - Math.exp(-dt * 7)); aim(); }
    now.p.lerp(goal.p, k1); now.t.lerp(goal.t, k1); sm = first ? reach : lerp(sm, reach, k1); first = false;
    const idle = reduced ? 0 : 1; camera.position.copy(now.p); camera.position.x += Math.sin(t * .13) * idle * sm * .012; camera.position.y += Math.sin(t * .17) * idle * sm * .006; camera.lookAt(now.t);
    /* light */
    const m = MOODS[dusk ? 'dusk' : season], k2 = reduced ? 1 : 1 - Math.exp(-dt * 1.6);
    for (const k of ['top', 'mid', 'low', 'fog', 'ground', 'field', 'sun', 'sky', 'gnd']) mood[k].lerp(c1.set(m[k]), k2); for (const k of ['si', 'hi', 'glow', 'az', 'el']) mood[k] = lerp(mood[k], m[k], k2);
    const u = sky.material.uniforms; u.top.value.copy(mood.top); u.mid.value.copy(mood.mid); u.low.value.copy(mood.low); u.haze.value.copy(mood.fog); u.sunC.value.copy(mood.sun);
    const a = mood.az * Math.PI / 180, e = mood.el * Math.PI / 180; dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); u.sun.value.copy(dir);
    sun.color.copy(mood.sun); sun.intensity = mood.si; hemi.color.copy(mood.sky); hemi.groundColor.copy(mood.gnd); hemi.intensity = mood.hi; scene.fog.color.copy(mood.fog); land.color.copy(mood.ground); crop.color.copy(mood.field); glass.emissiveIntensity = mood.glow * .9;
    const far = now.p.distanceTo(now.t); scene.fog.near = far + 60; scene.fog.far = far + 420;
    const cx = view.name === 'seat' ? now.t.x : -8, cz = view.name === 'field' ? -24 : 0; sun.target.position.set(cx, 0, cz); sun.position.set(cx, 0, cz).addScaledVector(dir, 190);
    const s = sun.shadow.camera, half = sm * 1.12; if (Math.abs(s.right - half) > .5) { s.left = s.bottom = -half; s.right = s.top = half; s.updateProjectionMatrix(); }
    sky.position.copy(camera.position); clouds.position.x = idle * Math.sin(t * .01) * 30;
    /* the week turning */
    if (state && clock < 1) { clock = Math.min(1, clock + dt / span); const k = clock * clock * (3 - 2 * clock); trucks(clock >= 1 ? 1 : k); yards(clock); letters(clock); if (clock >= 1) { trucks(1); const f = done; done = null; f && f(); } }
    tarps.forEach((g, i) => { const to = sees(i) ? 0 : 1; if (Math.abs(tarpK[i] - to) > .001) { tarpK[i] = reduced ? to : lerp(tarpK[i], to, 1 - Math.exp(-dt * 5)); } g.visible = tarpK[i] > .02; g.scale.set(1, Math.max(.01, tarpK[i]), 1); });
    let moved = false; for (let i = 0; i < tall.length; i++) if (Math.abs(tall[i] - want[i]) > .004) { tall[i] = reduced ? want[i] : lerp(tall[i], want[i], 1 - Math.exp(-dt * 7)); moved = true; }
    if (moved || cols.userData.dirty) { cols.userData.dirty = false; for (let r = 0; r < 5; r++) for (let w = 0; w < WEEKS; w++) { const i = r * WEEKS + w, h = tall[i] * HIGH; O.rotation.set(0, 0, 0); O.position.set(colX(r), h / 2, colZ(w)); O.scale.set(5, Math.max(.001, h), 1.16); O.updateMatrix(); cols.setMatrixAt(i, O.matrix); cols.setColorAt(i, tone.set(r === 0 ? 0xfff3d6 : r - 1 === mine ? 0xd4321d : 0xf3b81e)); } cols.instanceMatrix.needsUpdate = true; cols.instanceColor.needsUpdate = true; }
    smoke.forEach(p => { const f = reduced ? p.userData.o : (t * .09 + p.userData.o) % 1; p.position.set(X[3] + 3.7 + f * 9, 18 + f * 13, -3 - f * 2); p.scale.setScalar(2.4 + f * 7); p.material.opacity = .5 * smooth(0, .1, f) * (1 - f); });
    renderer.render(scene, camera); api.onframe && api.onframe();
  }

  const api = {
    onframe: null,
    resize(w, h, ratio) { W = w; H = h; dpr = ratio; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); aim(); },
    setSafe(s) { safe = { ...safe, ...s }; aim(); },
    setSeason(s) { if (s === season) return; season = s; paintTrees(); },
    setDusk(on) { dusk = on; },
    setView(name, seat = 0) { view = { name, seat }; swing = 0; aim(); },
    setSwing(v) { swing = clamp(v, -.6, .6); if (reduced) { swingNow = swing; aim(); } },
    get swing() { return swing; },
    /** Whose desk you sit at, and whether every yard is open to see. */
    setEyes(seat, all) { mine = seat; open = all; cols.userData.dirty = true; if (state) { yards(clock); trucks(clock >= 1 || !from ? 1 : clock); } },
    /** Show a week. With ms, roll there from the week before. */
    show(next, ms = 0) {
      if (done) { const f = done; done = null; f(); }
      from = state || next; state = { near: [...next.near], far: [...next.far], inv: [...next.inv], back: [...next.back], got: [...next.got] };
      if (!ms || reduced) { clock = 1; trucks(1); yards(1); letters(1); return Promise.resolve(); }
      clock = 0; span = ms / 1000; return new Promise(r => { done = r; });
    },
    /** rows: customers, then the four seats; each a list of weekly orders. n: weeks to show. */
    setField(rows, n) { for (let r = 0; r < 5; r++) for (let w = 0; w < WEEKS; w++) want[r * WEEKS + w] = rows && w < n ? rows[r][w] ?? 0 : 0; if (rows) { const p = Math.max(12, ...rows.flat()); if (p !== peak || rows[0].length !== weeksShown) { peak = p; weeksShown = rows[0].length; aim(); } } },
    /** Where a thing is on screen, in CSS pixels. */
    place(kind, i, extra = 0) {
      const r = { stock: () => [X[i] + (i === 3 ? 21 : 14.6), Math.ceil(Math.max(1, Math.min(YARD, state ? state.inv[i] : 0)) / 25) * C * .86 + 1.6, -.6], owed: () => [X[i] - 12.2, Math.ceil(Math.min(OWE, state ? state.back[i] : 0) / 15) * C * .9 + 1.6, -.6],
        near: () => i === 3 ? [tankX[0], 9.6, -.5] : [stopX(nearStop(i)) + .6, 2.6 + Math.ceil(extra / 18) * .7, roadZ(stopX(nearStop(i))) - 1.7], far: () => i === 3 ? [tankX[1], 9.6, -.5] : [stopX(farStop(i)) + .6, 2.6 + Math.ceil(extra / 18) * .7, roadZ(stopX(farStop(i))) - 1.7],
        roof: () => [X[i], [13.6, 14.4, 13.6, 19][i], 3], row: () => [colX(i), 0, FIELD + 3.4], column: () => [colX(i), (tall[i * WEEKS + extra] || 0) * HIGH + 1.2, colZ(extra)] }[kind]();
      q.set(...r).project(camera); return { x: (q.x + 1) / 2 * W, y: (1 - q.y) / 2 * H, on: q.z < 1 };
    },
    draw(ms = 16) { draw(ms / 1000, performance.now() / 1000); },
    run(on) { if (on === live) return; live = on; if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(frame3); } },
    settle() { first = true; },
    info: () => renderer.info.render,
  };
  return api;
}
