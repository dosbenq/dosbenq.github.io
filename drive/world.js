/* The places along the road, in the order Aditya lived in them.
 * Each place is a zone: one group that is only drawn while the car is near it. */
import * as THREE from './vendor/three.module.min.js';
import { Batch, sliced, trimmed, xf, lerp, clamp, smooth, rng, canvasTexture, windowTextures, glowTexture, roundBox } from './kit.js';
import { S, at, frame, heading, nearest, ribbon, roadX, roadZ, altitude } from './route.js';
import { blocksView } from './camera.js';
import * as P from './props.js';

export function buildWorld({ lite = false, images = {} } = {}) {
  const root = new THREE.Group();
  const night = { value: 0 }, time = { value: 0 }, flood = { value: 0 };

  /* ---------- shared materials ---------- */
  const withFlood = (m, k) => { // stone that is lit from below at night: the vertex colour becomes the glow
    m.onBeforeCompile = sh => { sh.uniforms.uFlood = flood; sh.fragmentShader = 'uniform float uFlood;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * vec3(1.0,.86,.66) * uFlood * ${k.toFixed(2)};`); };
    m.customProgramCacheKey = () => 'flood' + k; return m;
  };
  const matte = new THREE.MeshLambertMaterial({ vertexColors: true });
  const stone = withFlood(new THREE.MeshLambertMaterial({ vertexColors: true }), .5);
  const leaf = new THREE.MeshLambertMaterial({ vertexColors: true });
  leaf.onBeforeCompile = sh => {
    sh.uniforms.uTime = time;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * .13 + instanceMatrix[3].z * .17;
        float amt = .018 * max(0., position.y - 1.);
        transformed.x += sin(uTime * 1.3 + ph) * amt; transformed.z += cos(uTime * 1.05 + ph * 1.7) * amt * .7;
      #endif`);
  };
  const cloudTint = new THREE.Color(0xffffff), puff = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: cloudTint, emissiveIntensity: .42 }); puff.emissive = cloudTint;
  const bulb = new THREE.MeshBasicMaterial({ color: 0xffe3ae });         // lamp heads and lit windows
  const glassGlow = new THREE.MeshBasicMaterial({ color: 0xffc878 });
  const facades = {};
  const facade = (name, seed, o) => { const t = windowTextures(seed, o); facades[name] = new THREE.MeshLambertMaterial({ map: t.day, emissiveMap: t.night, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true }); };
  facade('tower', 3, { wall: '#c3d2da', glass: '#5f8ea6', frame: '#e8f0f3', win: [.04, .1, .92, .8], lit: .42, band: '#9fb4bf' });
  facade('teal', 5, { wall: '#d9dfe0', glass: '#3f7480', frame: '#eef2f2', win: [.06, .22, .88, .56], lit: .35 });
  facade('concrete', 7, { wall: '#d8cbb6', glass: '#6a7f88', frame: '#efe6d6', win: [.2, .24, .6, .5], lit: .3 });
  facade('brick', 11, { wall: '#9a5340', glass: '#46525a', frame: '#d9c4ac', win: [.24, .2, .52, .62], lit: .4, arch: true });
  facade('gothic', 13, { wall: '#948c79', glass: '#4a4f52', frame: '#beb49e', win: [.28, .16, .44, .66], lit: .5, arch: true });
  facade('delhi', 17, { wall: '#e3c8a2', glass: '#7d6b58', frame: '#f3e3c8', win: [.24, .26, .5, .48], lit: .25 });
  facade('red', 19, { wall: '#b96a4d', glass: '#6b7f88', frame: '#ecd9c0', win: [.12, .24, .76, .5], lit: .3, band: '#e6cfb0' });

  const treeGeo = {}; const tree = k => treeGeo[k] || (treeGeo[k] = P.TREES[k]());

  /* ---------- zones ---------- */
  const zones = [];
  const tickers = [];
  /* Each stretch of road is described first and built when it is needed, so the page can start quickly.
   * A build pauses at every yield, so that it can be spread over many frames. */
  const pending = [];
  const zone = (from, to, build, pad = 330) => pending.push({ from: from - pad, to: to + pad, work: raise(from, to, build, pad) });
  function* raise(from, to, build, pad) {
    const g = new THREE.Group(); g.visible = false; root.add(g);
    const along = (x, zz) => nearest(x, zz, Math.max(S.start, from - 60), Math.min(S.end, to + 60), 10)[1];
    const plant = {}, put = new Batch({ along }), flooded = new Batch({ along }), lamps = new Batch(), walls = {};
    const pools = [], points = [];
    const z = {
      group: g, put, flooded, lamps,
      wall: n => walls[n] || (walls[n] = new Batch({ uv: true, along })),
      on: (s, d, ry, fn, y = 0, sc = 1) => { const m = frame(s, d, y, ry, sc); put.at(m, fn); },
      tree(kind, x, zz, scale = 1, tint = 1, y = 0) { if (kind !== 'cloud' && blocksView(x, zz, (kind === 'bush' ? 1.2 : kind === 'palm' ? 3.4 : 2.9) * scale)) return; (plant[kind] || (plant[kind] = [])).push([x, zz, scale, tint, y]); },
      treeAt(kind, s, d, scale = 1, tint = 1) { const p = at(s, d); z.tree(kind, p.x, p.z, scale, tint, groundHeight(p.x, p.z)); },
      light(p, color = 0xffc873, size = 7, pool = 0) { points.push([p.x, p.y, p.z, color, size]); if (pool) pools.push([p.x, p.z, pool, color]); },
      lampPost(s, d, { h = 7, color = 0x2a2e33, arm = 1.6, warm = 0xffc873, pool = 9 } = {}) {
        const dir = d > 0 ? 1 : -1, foot = at(s, d), head = at(s, d - dir * arm); if (blocksView(foot.x, foot.z, 2) || (arm && blocksView(head.x, head.z, 1))) return;
        put.at(frame(s, d), b => { b.cyl(.09, h, color, 0, 0, 0, 7, .06); b.cyl(.16, .5, color, 0, 0, 0, 8); if (arm) b.box(arm, .08, .1, color, dir * arm / 2, h, 0); });
        const hd = arm ? d - dir * arm : d; // the arm reaches over the road
        lamps.at(frame(s, hd), b => { arm ? b.box(.75, .07, .26, 0xffffff, 0, h - .06, 0) : b.ball(.3, 0xffffff, 0, h + .2, 0, 2); });
        z.light(at(s, hd, h - .1), warm, 6, pool);
      },
      mesh(m) { g.add(m); return m; },
      sign(tex, w, h, s, d, y, { ry = Math.PI, back = 0x6f767b, posts = true, glow = .55 } = {}) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex, transparent: true, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0 }));
        m.applyMatrix4(frame(s, d, y + h / 2, ry)); m.userData.glow = glow; g.add(m); signs.push(m);
        put.at(frame(s, d, 0, ry), b => { b.box(w * .97, h * .96, .08, back, 0, y + h * .02, -.09); if (posts) [-1, 1].forEach(k => b.cyl(.09, y + h * .9, 0x7e858a, k * w * .3, 0, -.2, 8)); });
        return m;
      },
      gantry(s, boards, { left = -7.4, right = 7.4, h = 6.2 } = {}) {
        put.at(frame(s), b => {
          [left, right].forEach(d => { b.box(.42, h + 1.5, .42, 0x8b949a, -d, 0, 0); b.box(1, .4, 1, 0x9b9d9c, -d, 0, 0); });
          [h + .1, h + 1.2].forEach(y => b.box(right - left, .2, .3, 0x8b949a, 0, y, 0));
          for (let d = left; d < right; d += 1.3) b.box(.1, 1.1, .1, 0x8b949a, -(d + .65), h + .2, 0, 0, 0, .6);
        });
        boards.forEach(([tex, w, bh, d]) => z.sign(tex, w, bh, s - .3, d, h - .5, { posts: false }));
      },
      tick: fn => tickers.push({ from: from - pad, to: to + pad, fn }),
    };
    yield* build(z); yield;
    if (!put.empty) { g.add(put.mesh(matte)); yield; }
    if (!flooded.empty) { g.add(flooded.mesh(stone)); yield; }
    if (!lamps.empty) { const m = lamps.mesh(bulb, { cast: false, receive: false }); g.add(m); }
    for (const [k, b] of Object.entries(walls)) { g.add(b.mesh(facades[k])); yield; }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), T = new THREE.Vector3(), C = new THREE.Color(), up = new THREE.Vector3(0, 1, 0), r = rng(from + 99);
    for (const [k, list] of Object.entries(plant)) { // a bed per hundred metres of road, so that only the ones in view are drawn
      const beds = new Map(), cloud = k === 'cloud';
      list.forEach(([x, zz, sc, tint, y]) => {
        const v = sc * (.88 + r() * .26); M.compose(T.set(x, y, zz), Q.setFromAxisAngle(up, r() * 6.28), V.set(v, v * (.92 + r() * .2), v));
        const q = tint * (.9 + r() * .2), key = Math.floor(along(x, zz) / 100); if (!beds.has(key)) beds.set(key, []);
        beds.get(key).push([M.clone(), C.setRGB(q, q * (.97 + r() * .05), q * .97).clone()]);
      });
      for (const bed of beds.values()) {
        const m = new THREE.InstancedMesh(tree(k), cloud ? puff : leaf, bed.length); bed.forEach(([at, tint], i) => { m.setMatrixAt(i, at); m.setColorAt(i, tint); });
        m.castShadow = m.receiveShadow = !cloud; m.computeBoundingSphere(); m.boundingSphere.radius += .5; g.add(m); // half a metre for the wind
      }
      yield;
    }
    if (points.length) {
      const geo = new THREE.BufferGeometry(), c = new THREE.Color();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(p => p.slice(0, 3)), 3));
      geo.setAttribute('tint', new THREE.Float32BufferAttribute(points.flatMap(p => { c.set(p[3]); return [c.r, c.g, c.b]; }), 3));
      geo.setAttribute('size', new THREE.Float32BufferAttribute(points.map(p => p[4]), 1));
      const m = new THREE.Points(geo, glowMat); m.frustumCulled = false; m.renderOrder = 5; g.add(m); glowers.push(m);
    }
    if (pools.length) {
      const b = new Batch({ uv: true }), pg = new THREE.PlaneGeometry(1, 1); pools.forEach(([x, zz, rad, c]) => b.add(pg, c, xf(x, .06, zz, -Math.PI / 2, 0, 0, rad * 2, rad * 2, 1)));
      const m = b.mesh(poolMat, { cast: false, receive: false }); m.renderOrder = 2; g.add(m); glowers.push(m);
    }
    zones.push({ from: from - pad, to: to + pad, g });
    return z;
  }
  const signs = [], glowers = [];
  const glowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { map: { value: glowTexture() }, k: night, px: { value: 1 } },
    vertexShader: 'attribute float size; attribute vec3 tint; varying vec3 vT; varying float vF; uniform float px; void main(){ vT=tint; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; vF=exp(p.z*.0045); gl_PointSize=min(size*px/-p.z,260.); }',
    fragmentShader: 'uniform sampler2D map; uniform float k; varying vec3 vT; varying float vF; void main(){ float a=texture2D(map,gl_PointCoord).a; gl_FragColor=vec4(vT*a*k*vF*.75,1.); }',
  });
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTexture(), vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });

  /* ---------- ground ---------- */
  const n2 = (x, z) => Math.sin(x * .021 + 1.3) * Math.cos(z * .017 - .7) * .6 + Math.sin(x * .047 - z * .031) * .3 + Math.sin(z * .083 + x * .061) * .14;
  const coastal = (s, x, z) => { // below zero is sea
    const w = n2(x * 1.4, z * 1.4) * 34; return s < 2500 ? S.sea[0] - s + w : s - S.sea[1] + w;
  };
  const rise = s => s < 540 ? .8 : s < 800 ? 5 : s < 1300 ? 1.5 : s < 1640 ? 7 : s < 2500 ? 1.5 : s < 3230 ? 3 : s < 3560 ? 6 : s < 4180 ? 5 : 26;
  const clear = s => (s > 1640 && s < 2500) || (s > 2800 && s < 3180) ? 70 : s > 4180 ? 20 : 34;
  let heightCache = null;
  function groundHeight(x, z, near = null) {
    const [d, s] = near || nearest(x, z, S.start, S.end, 24);
    const sea = coastal(s, x, z), c = clear(s);
    const k = smooth(c, c + 110, d), hill = (n2(x, z) * .55 + .45) * rise(s) * k;
    return hill * smooth(0, 60, sea) - 7 * (1 - smooth(-14, 16, sea)) + (s > 4180 ? 30 * smooth(120, 420, d) * (.6 + .4 * Math.sin(x * .013 + z * .009)) : 0);
  }
  const C = h => new THREE.Color(h);
  const PALETTE = [ // [s, close to the road, further out, patches]
    [0, C(0x93ae5d), C(0xd2b98e), C(0xa9b06a)], [470, C(0xa3ad66), C(0xcdb488), C(0xb79f70)], [600, C(0xc7ab63), C(0x9fae55), C(0xe0b836)], [790, C(0x9aa95c), C(0x89a552), C(0xc9b04a)],
    [900, C(0x86ab5c), C(0x7fa05a), C(0xb8b6a4)], [1250, C(0x86a75a), C(0x7a9d57), C(0xa8a88c)], [1560, C(0xa39a5a), C(0x8f9a55), C(0xb99a5c)], [2100, C(0xa7a562), C(0x98a05c), C(0xb8a869)], [2300, C(0xd8c394), C(0xcdb98a), C(0xd8c394)],
    [2780, C(0xc9b78c), C(0xb7ab7e), C(0xc9b78c)], [2950, C(0x84986c), C(0x6a8463), C(0x78906a)], [3300, C(0x7f9670), C(0x657f62), C(0x728b69)], [4150, C(0x82986c), C(0x69835f), C(0x86986a)], [4500, C(0x9db457), C(0x86a552), C(0xc4b65c)], [4800, C(0xa8b85a), C(0x90a854), C(0xccba62)],
  ];
  const tone = (s, i) => { let k = 1; while (k < PALETTE.length - 1 && PALETTE[k][0] < s) k++; const a = PALETTE[k - 1], b = PALETTE[k]; return a[i + 1].clone().lerp(b[i + 1], clamp((s - a[0]) / (b[0] - a[0]))); };
  function terrain(from, to, margin, cell) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let s = from; s <= to; s += 10) { const x = roadX(s), z = roadZ(s); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    x0 -= margin; x1 += margin; z0 -= margin; z1 += margin;
    const nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell), pos = [], col = [], idx = [], where = [], id = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
    const r = rng(5);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * cell, z = z0 + j * cell, near = nearest(x, z, from, to, 20);
      if (near[0] > margin * 1.05) continue;
      const h = groundHeight(x, z, near), [d, s] = near;
      const c = tone(s, 0).lerp(tone(s, 1), smooth(26, 90, d)), p = n2(x * 2.3 + 40, z * 2.1);
      c.lerp(tone(s, 2), clamp((p - .1) * 2.4) * smooth(16, 40, d)); c.multiplyScalar(.95 + r() * .09);
      id[j * (nx + 1) + i] = pos.length / 3; pos.push(x, h - .05, z); col.push(c.r, c.g, c.b); where.push(s);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = id[j * (nx + 1) + i], b = id[j * (nx + 1) + i + 1], c = id[(j + 1) * (nx + 1) + i], d = id[(j + 1) * (nx + 1) + i + 1]; if (a < 0 || b < 0 || c < 0 || d < 0) continue; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : idx); g.computeVertexNormals();
    const slices = new Map(); for (let i = 0; i < idx.length; i += 3) { const k = Math.floor(where[idx[i]] / 40); if (!slices.has(k)) slices.set(k, []); slices.get(k).push(idx[i], idx[i + 1], idx[i + 2]); }
    const m = trimmed(new THREE.Mesh(sliced(g, slices), matte)); m.receiveShadow = true; root.add(m); return m;
  }
  const land = [[terrain(S.start, 2330, 330, lite ? 14 : 10), -999, 2560], [terrain(2740, S.end, 380, lite ? 15 : 11), 2440, 9999]];

  /* ---------- sea ---------- */
  const seaMat = new THREE.MeshLambertMaterial({ color: 0x2b6f8f });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600, 1, 1), seaMat); sea.rotation.x = -Math.PI / 2; sea.position.y = -2.4; root.add(sea);
  seaMat.onBeforeCompile = sh => {
    sh.uniforms.uTime = time; sh.vertexShader = 'varying vec2 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=(modelMatrix*vec4(position,1.)).xz;');
    sh.fragmentShader = 'varying vec2 vW; uniform float uTime;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float w = sin(vW.x*.09+uTime*.7+sin(vW.y*.05)*2.)*sin(vW.y*.12-uTime*.5+sin(vW.x*.04)*2.5);
      float w2 = sin(vW.x*.31-uTime*1.1+vW.y*.17)*sin(vW.y*.27+uTime*.8);
      diffuseColor.rgb *= 1. + w*.09; diffuseColor.rgb += smoothstep(.86,1.,w*.7+w2*.5)*.22;`);
  };

  /* ---------- tarmac ---------- */
  const roadTex = (centre, edge, base, dash) => canvasTexture(256, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const r = rng(9); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '0,0,0'},${.03 + r() * .05})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 3); }
    g.fillStyle = 'rgba(0,0,0,.07)'; [.2, .36, .62, .78].forEach(x => g.fillRect(w * x - 9, 0, 18, h)); // tyre-worn tracks
    g.fillStyle = edge; g.fillRect(9, 0, 5, h); g.fillRect(w - 14, 0, 5, h);
    g.fillStyle = centre; if (dash) { g.fillRect(w / 2 - 3, 0, 6, h * .5); } else { g.fillRect(w / 2 - 7, 0, 5, h); g.fillRect(w / 2 + 2, 0, 5, h); }
  }, { repeat: true, aniso: 8 });
  const lay = (from, to, d0, d1, y, mat, v = 12, step) => { const m = new THREE.Mesh(ribbon(from, to, d0, d1, y, v, step), mat); m.receiveShadow = true; m.frustumCulled = false; root.add(m); land.push([m, from - 420, to + 420]); return m; };
  const flatMat = c => new THREE.MeshLambertMaterial({ color: c });
  const tarIndia = new THREE.MeshLambertMaterial({ map: roadTex('#f4f1e6', '#f4f1e6', '#7a7e82', true) }), tarUS = new THREE.MeshLambertMaterial({ map: roadTex('#f1bd3a', '#f4f1e6', '#72767a', false) });
  lay(S.start, 1712, -4.6, 4.6, .02, tarIndia); lay(3118, S.end, -4.6, 4.6, .02, tarUS);
  const sand = flatMat(0xcfa87a), kerb = flatMat(0xe4ddcf), dust = flatMat(0xb89a6b), grit = flatMat(0x8d8a80);
  lay(S.start, 470, -6.4, -4.6, .015, kerb); lay(S.start, 470, 4.6, 6.4, .015, kerb);
  lay(S.start, 300, -12.5, -8.6, .012, sand); lay(S.start, 300, 8.6, 12.5, .012, sand);
  lay(470, 812, -7.4, -4.6, .012, dust); lay(470, 812, 4.6, 7.4, .012, dust);
  lay(812, 1712, -6.6, -4.6, .015, kerb); lay(812, 1712, 4.6, 6.6, .015, kerb);
  lay(812, 1210, -11, -6.6, .01, flatMat(0xb8b3a6)); lay(812, 1210, 6.6, 11, .01, flatMat(0xb8b3a6));
  lay(3118, S.end, -6.2, -4.6, .015, grit); lay(3118, S.end, 4.6, 6.2, .015, grit);
  lay(3330, 4120, 6.2, 9, .02, kerb); lay(3330, 4120, -9, -6.2, .02, kerb);
  const rwy = canvasTexture(256, 1024, (g, w, h) => { g.fillStyle = '#6a6f74'; g.fillRect(0, 0, w, h); const r = rng(4); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${r() < .5 ? 255 : 0},${r() < .5 ? 255 : 0},${r() < .5 ? 255 : 0},.035)`; g.fillRect(r() * w, r() * h, 3, 6); } g.fillStyle = '#eceae0'; g.fillRect(8, 0, 4, h); g.fillRect(w - 12, 0, 4, h); g.fillRect(w / 2 - 3, 0, 6, h * .55); }, { repeat: true });
  const rwyMat = new THREE.MeshLambertMaterial({ map: rwy }), bar = flatMat(0xeceae0), apron = flatMat(0x8f938f);
  [[1712, S.runway[1] + 40], [S.runwayUS[0], S.runwayUS[1]]].forEach(([a, b], k) => { lay(a, b, -15, 15, .018, rwyMat, 34); lay(a - 6, b + 6, -19, 19, .01, apron); const q = k ? a + 6 : a + 118; for (let i = -5; i <= 5; i++) if (i) lay(q, q + 24, i * 2.3 - .7, i * 2.3 + .7, .03, bar); });
  lay(1712, 1830, -46, 46, .006, apron); lay(3040, 3122, -40, 40, .006, apron);

  /* ---------- helpers ---------- */
  const scatter = function* (z, kinds, from, to, dMin, dMax, count, seed, { size = [.8, 1.25], gap = 6, tint = 1, avoid = [] } = {}) {
    const r = rng(seed), n = Math.round(count * (lite ? .6 : 1));
    for (let i = 0, tries = 0; i < n && tries < n * 5; tries++) {
      const s = lerp(from, to, r()), side = r() < .5 ? -1 : 1, d = side * lerp(dMin, dMax, Math.pow(r(), 1.35)), p = at(s, d);
      if (avoid.some(([a, b, c, e]) => s > a && s < b && d > c && d < e)) continue;
      const [near] = nearest(p.x, p.z, Math.max(S.start, s - 260), Math.min(S.end, s + 260), 10); if (near < dMin - 1) continue;
      z.tree(kinds[Math.floor(r() * kinds.length)], p.x, p.z, lerp(size[0], size[1], r()), tint, groundHeight(p.x, p.z)); if (!(++i % 12)) yield;
    }
  };
  const block = (z, style, s, d, w, h, dep, o = {}) => { // a building beside the road, front towards it
    const p = at(s, d), ry = heading(s) + (d > 0 ? Math.PI / 2 : -Math.PI / 2) + (o.turn || 0);
    z.wall(style).facade(w, h, dep, p.x, o.y || 0, p.z, ry, o.bay || 3.2, o.floor || 3.4, o.tint || 0xffffff);
    z.put.at(new THREE.Matrix4().compose(new THREE.Vector3(p.x, 0, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1)), b => {
      b.box(w + .5, .5, dep + .5, o.roof || 0xb9b4a8, 0, (o.y || 0) + h, 0); if (o.plain) return;
      b.box(w * .3, 1.8, dep * .3, 0xa7a79f, w * .18, h + .5, 0); b.cyl(.9, 1.7, 0x2f343a, -w * .26, h + .5, dep * .12, 10); b.box(w + .3, 1, dep + .3, 0x8f8a7e, 0, 0, 0);
    });
  };
  const traffic = [];
  const vehicle = (fn, from, to, d, pace, offset, sc = 1, lights = true) => { // goes round and round on its own stretch of road
    const b = new Batch(); fn(b); const m = b.mesh(matte); m.scale.setScalar(sc); root.add(m);
    if (lights) { const mk = (x, zz, c, sz) => { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); p.position.set(x, .75, zz); p.scale.setScalar(sz); m.add(p); return p; }; m.userData.lamps = [mk(.6, 2.15, 0xfff0c8, 1.6), mk(-.6, 2.15, 0xfff0c8, 1.6), mk(.6, -2.15, 0xff3420, 1), mk(-.6, -2.15, 0xff3420, 1)]; }
    traffic.push({ m, from, to, d, pace, offset, drift: .06 + traffic.length % 6 * .01 }); return m;
  };
  /* One lane and no overtaking: everyone in it keeps the same pace and only drifts a little (SWAY metres) towards
   * the one in front and back again. Start them more than 2 x SWAY and a lorry's length apart and they never touch. */
  const SWAY = 16, whereabouts = (v, t) => v.to - (t * v.pace + v.offset + SWAY * Math.sin(t * v.drift)) % (v.to - v.from);
  const PASS = (q, d) => q > 3600 && q < 3800 ? d - 3.3 * smooth(3672, 3701, q) * (1 - smooth(3724, 3754, q)) : d; // round the box truck at the low bridge

  /* ================= NEW DELHI, dawn ================= */
  zone(-140, 560, function* (z) {
    const gateS = 300, gate = at(240, 0).clone(); // the gate stands straight ahead of the boulevard; the road goes round it
    const h0 = heading(200), fwd = 84; gate.x += Math.sin(h0) * fwd; gate.z += Math.cos(h0) * fwd;
    z.flooded.at(new THREE.Matrix4().compose(gate, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h0 + Math.PI), new THREE.Vector3(1, 1, 1)), b => P.indiaGate(b)); yield;
    z.put.at(new THREE.Matrix4().compose(gate, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h0), new THREE.Vector3(1, 1, 1)), b => { b.cyl(27, .16, 0xd8b78c, 0, 0, 0, 48); b.cyl(31, .1, 0xb87552, 0, 0, 0, 48); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; b.cyl(.32, 1, 0xc98f67, Math.cos(a) * 29, 0, Math.sin(a) * 29, 8); b.ball(.34, 0xc98f67, Math.cos(a) * 29, 1.1, Math.sin(a) * 29, 1); } }); yield;
    for (let s = -130; s < 232; s += 15) [-1, 1].forEach(k => { // the formal avenue
      if (k > 0 || s > 118) { z.treeAt('jamun', s, k * 16.5, 1.02); z.treeAt('jamun', s + 7, k * 27, 1.12); } // open sky on the left, where the page's first words sit
      if (s % 2 === 0 || true) z.treeAt('jamun', s + 3, k * 60, 1.2);
    }); yield;
    for (let s = -122; s < 232; s += 30) [-1, 1].forEach(k => {
      if (k < 0 && s < 84) return;
      const d = k * 12.9; z.put.at(frame(s, d), b => { b.cyl(.13, 5.4, 0x2c3035, 0, 0, 0, 8, .08); b.cyl(.3, .7, 0xb98a5e, 0, 0, 0, 8); b.box(1.7, .1, .1, 0x2c3035, 0, 5.1, 0); b.ball(.12, 0x2c3035, 0, 5.5, 0, 1); });
      [-.8, .8].forEach(q => { z.lamps.at(frame(s, d + q), b => b.ball(.3, 0xfff4dd, 0, 4.95, 0, 2)); }); z.light(at(s, d, 5), 0xffd89a, 5, 5);
    }); yield;
    [-1, 1].forEach(k => { const g = ribbon(-140, 232, k * 38, k * 50, .03, 10); const m = new THREE.Mesh(g, flatMat(0x9cc7cf)); z.mesh(m); [[36.6, 38], [50, 51.4]].forEach(([a, b]) => z.mesh(new THREE.Mesh(ribbon(-140, 232, k * a, k * b, .2, 10), flatMat(0xd9b48c)))); }); yield;
    for (let s = -120; s < 230; s += 10) [-1, 1].forEach(k => z.put.at(frame(s, k * 13.6), b => { b.cyl(.2, .8, 0xd0a077, 0, 0, 0, 8); b.box(.06, .06, 10, 0x6b6a66, 0, .62, 5); })); yield;
    // round the gate: trees, low sandstone buildings and domes behind
    yield* scatter(z, ['jamun', 'round', 'jamun'], 236, 560, 15, 62, 74, 3, { avoid: [[225, 420, -78, -12], [408, 500, 18, 60]] });
    const r = rng(21); for (let i = 0; i < 34; i++) { const s = lerp(-100, 560, r()), d = (r() < .5 ? -1 : 1) * lerp(95, 210, r()); if (s > 200 && s < 430 && d < 0 && d > -150) continue; block(z, r() < .6 ? 'delhi' : 'red', s, d, lerp(14, 30, r()), lerp(7, 17, r()), lerp(12, 20, r()), { turn: (r() - .5) * .5 }); } yield;
    z.put.at(frame(520, -128, 0, .3), b => P.domeTomb(b, 26)); z.put.at(frame(170, 150, 0, -.4), b => P.domeTomb(b, 20, 0xd29a70)); yield;
    z.flooded.at(frame(505, 84, 0, 0, 1.12), b => P.qutub(b)); yield;
    z.put.at(frame(566, -86, 0, .6, .92), b => P.lotus(b)); yield;
    // IIIT Delhi: brick, white bands and glass
    block(z, 'red', 446, 34, 44, 17, 15, { floor: 3.4 }); block(z, 'tower', 446, 48, 16, 25, 13, { roof: 0xd9d3c4 }); block(z, 'red', 482, 42, 18, 13.6, 30);
    z.sign(P.signTexture(1024, 200, '#12324a', [{ t: 'IIIT DELHI', size: 120, y: 108 }], { edge: '#12324a' }), 13, 2.54, 446, 25.4, 12.2, { ry: Math.PI / 2, posts: false, glow: .8 });
    z.put.at(frame(446, 24.8), b => { b.box(1.6, .5, 14, 0xe6dccb, 0, 5.2, 0); [-6, 0, 6].forEach(q => b.cyl(.28, 5.2, 0xe6dccb, 0, 0, q, 10)); });
    z.gantry(118, [[P.signTexture(900, 340, '#0f6b43', [{ t: 'नई दिल्ली', size: 96, y: 104, font: '"Sign Devanagari"', weight: 700 }, { t: 'NEW DELHI', size: 110, y: 232 }]), 6.6, 2.5, -2.4]]);
    [[1, 104], [1, 110], [1, 198], [1, 392]].forEach(([k, s]) => z.on(s, k * 7.4, Math.PI, b => P.autoRickshaw(b))); yield;
    // flag on its tall mast
    z.on(268, 58, 0, b => { b.cyl(.35, 34, 0xe8e6e0, 0, 0, 0, 10, .15); });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(9, 6, 16, 1), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: canvasTexture(192, 128, g => { ['#f28c28', '#ffffff', '#1d8a46'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * 43, 192, 43); }); g.strokeStyle = '#1b3f8b'; g.lineWidth = 3; g.beginPath(); g.arc(96, 64, 16, 0, 7); g.stroke(); for (let i = 0; i < 24; i++) { g.lineWidth = 1; g.beginPath(); g.moveTo(96, 64); g.lineTo(96 + Math.cos(i * .2618) * 16, 64 + Math.sin(i * .2618) * 16); g.stroke(); } }) }));
    const fp = at(268, 58, 30.5); flag.position.copy(fp); z.mesh(flag); const base = flag.geometry.attributes.position.array.slice();
    flag.rotation.y = heading(268) - .5; z.tick(t => { const a = flag.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const u = (base[i * 3] + 4.5) / 9; a.setZ(i, Math.sin(u * 7 - t * 3.4) * .7 * u); a.setX(i, base[i * 3] + 4.6); } a.needsUpdate = true; });
  });

  /* ================= THE HIGHWAY, morning ================= */
  zone(540, 830, function* (z) {
    yield* scatter(z, ['tall', 'round', 'tall'], 548, 822, 12, 24, 34, 8, { size: [.9, 1.3], avoid: [[654, 698, 8, 26]] }); yield* scatter(z, ['round', 'tall', 'bush'], 545, 830, 60, 190, 60, 9);
    const r = rng(33); // fields in stripes: mustard, wheat, earth
    for (let i = 0; i < 26; i++) { const s = lerp(560, 815, r()), d = (r() < .5 ? -1 : 1) * lerp(44, 120, r()), p = at(s, d), c = [0xe6bd36, 0xe6bd36, 0x8fae4e, 0xb68b56][Math.floor(r() * 4)], w = lerp(16, 30, r()), h = lerp(20, 34, r()); z.put.at(new THREE.Matrix4().compose(new THREE.Vector3(p.x, groundHeight(p.x, p.z) - .1, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading(s) + (r() - .5) * .3), new THREE.Vector3(1, 1, 1)), b => { for (let k = 0; k < 9; k++) b.box(w / 11, .7 + r() * .2, h, c, -w / 2 + (k + .5) * w / 9, 0, 0); }); } yield;
    // a dhaba with charpoys, and a lorry stopped for tea
    z.on(676, 21, Math.PI / 2 + .1, b => { b.box(13, 3.4, 6, 0xf0d9b0, 0, 0, 0); b.box(15, .22, 9, 0xb24a34, 0, 3.5, 1.4, 0, .06); [-6.6, 0, 6.6].forEach(x => b.cyl(.12, 3.4, 0x6b4a34, x, 0, 5.4, 6)); b.box(4, 2.3, .1, 0x4a3426, -3, 0, 3.02); b.box(3.4, 1.4, .1, 0x2f6d7d, 3, 1, 3.02); [-4, 0, 4].forEach(x => { b.box(2.2, .14, 1, 0xcfa15f, x, .5, 8.4); [-1, 1].forEach(q => b.cyl(.06, .6, 0x5b3f2c, x + q, 0, 8.4, 6)); }); }); yield;
    z.sign(P.signTexture(900, 220, '#c33c26', [{ t: 'CHAI  ·  DHABA', size: 112, y: 116, color: '#ffe9a8' }], { edge: '#ffe9a8' }), 8.4, 2, 676, 16.6, 3.9, { ry: Math.PI / 2 + .1, posts: false });
    z.on(704, 9.2, Math.PI, b => P.indianTruck(b)); yield;
    z.on(640, 34, .5, b => { b.box(1.5, 1, 2.6, 0xc23a2c, 0, .7, 0); b.box(1.3, 1.2, 1.2, 0xc23a2c, 0, 1.3, -.7); [-1, 1].forEach(s => { b.add(new THREE.CylinderGeometry(.85, .85, .4, 18), 0x1a1b1d, xf(s * .95, .85, -.8, 0, 0, Math.PI / 2)); b.add(new THREE.CylinderGeometry(.42, .42, .25, 14), 0x1a1b1d, xf(s * .7, .42, 1.1, 0, 0, Math.PI / 2)); }); b.cyl(.07, 1.2, 0x333333, .3, 1.7, .9, 6); }); // tractor
    const stone = (s, a, km) => { const t = canvasTexture(256, 320, g => { g.fillStyle = '#f2b91f'; g.fillRect(0, 0, 256, 120); g.fillStyle = '#f7f4ea'; g.fillRect(0, 120, 256, 200); g.fillStyle = '#16181b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 40px Overpass, Arial'; g.fillText('NH 44', 128, 72); g.font = '800 44px Overpass, Arial'; g.fillText(a, 128, 178, 236); g.font = '900 72px Overpass, Arial'; g.fillText(km, 128, 252); }); z.on(s, -6.9, Math.PI, b => { b.box(1.3, 1.25, .34, 0xf7f4ea, 0, 0, 0); b.add(new THREE.CylinderGeometry(.65, .65, .34, 20, 1, false, 0, Math.PI), 0xf2b91f, xf(0, 1.25, 0, Math.PI / 2, 0, Math.PI / 2)); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.55), new THREE.MeshLambertMaterial({ map: t })); m.applyMatrix4(frame(s - .19, -6.9, .8, Math.PI)); z.mesh(m); };
    stone(590, 'BENGALURU', '2150'); stone(735, 'BENGALURU', '1075');
    z.sign(P.signTexture(1000, 420, '#0f6b43', [{ t: 'ಬೆಂಗಳೂರು', size: 92, y: 112, font: '"Sign Kannada"', weight: 700, x: 430 }, { t: 'BENGALURU', size: 112, y: 262, x: 430 }], { arrow: [880, 210, 92, 0] }), 7.6, 3.2, 790, -10.6, 2.7);
    [560, 585, 610, 635, 660, 685, 710, 735, 760, 785].forEach(s => z.on(s, 27, 0, b => { b.cyl(.14, 8, 0x8b8478, 0, 0, 0, 6, .1); b.box(2.2, .12, .12, 0x8b8478, 0, 7.2, 0); })); // wires' poles
  });

  /* ================= BENGALURU, day ================= */
  const speedSigns = [];
  zone(810, 1270, function* (z) {
    // rain trees, gulmohar in flower and coconut palms line the road
    for (let s = 826; s < 1210; s += 17) [-1, 1].forEach(k => { const r = Math.abs(Math.sin(s * 3.7 + k)); z.treeAt(r < .42 ? 'gulmohar' : r < .72 ? 'palm' : 'round', s + r * 5, k * (13 + r * 3), 1.05 + r * .25); }); yield;
    yield* scatter(z, ['palm', 'round', 'gulmohar', 'bush'], 820, 1262, 22, 66, 92, 12, { avoid: [[880, 960, 18, 60]] });
    const r = rng(77); // office parks near, a taller skyline behind
    [[846, 52, 26, 38, 22, 'tower'], [886, 64, 22, 54, 22, 'teal'], [1000, 50, 30, 30, 20, 'concrete'], [1040, 66, 24, 60, 24, 'tower'], [1092, 52, 34, 34, 22, 'teal'], [1150, 60, 24, 48, 22, 'tower'], [1205, 56, 30, 26, 20, 'concrete'],
     [838, -64, 28, 46, 24, 'teal'], [880, -60, 32, 30, 20, 'concrete'], [930, -68, 22, 62, 22, 'tower'], [978, -60, 30, 38, 22, 'teal'], [1030, -64, 26, 52, 24, 'tower'], [1082, -60, 34, 28, 22, 'concrete'], [1130, -68, 24, 58, 24, 'teal'], [1186, -60, 28, 36, 22, 'tower'], [1240, -66, 24, 44, 22, 'teal']].forEach(([s, d, w, h, dep, st]) => { block(z, st, s, d, w, h, dep); if (h > 40) block(z, st, s, d * 1.03, w * .62, 7, dep * .62, { y: h + .4, plain: true }); });
    for (let i = 0; i < 54; i++) { const s = lerp(790, 1300, r()), d = (r() < .5 ? -1 : 1) * lerp(105, 250, r()), h = lerp(22, 92, r() * r() + .1); block(z, ['tower', 'teal', 'concrete'][Math.floor(r() * 3)], s, d, lerp(16, 28, r()), h, lerp(16, 26, r()), { plain: true, turn: (r() - .5) * .3 }); } yield;
    // the office where the five years happened
    block(z, 'tower', 920, 38, 46, 27, 20, { floor: 3.4, roof: 0xe9eef0 }); block(z, 'teal', 920, 27, 20, 7, 9, { plain: true });
    z.sign(P.signTexture(1024, 220, '#f7f7f4', [{ t: 'HARMAN', size: 150, y: 120, color: '#15181c', weight: 900 }], { edge: '#f7f7f4' }), 15, 3.2, 920, 27.4, 21.6, { ry: Math.PI / 2, posts: false, glow: .8 });
    // metro on its viaduct, running alongside
    const deck = ribbon(800, 1262, -35.6, -28.4, 10.9, 10); const dm = new THREE.Mesh(deck, flatMat(0xc9c5ba)); dm.receiveShadow = true; z.mesh(dm);
    const under = new THREE.Mesh(ribbon(800, 1262, -28.4, -35.6, 9.8, 10), new THREE.MeshLambertMaterial({ color: 0x9d998e, side: THREE.DoubleSide })); under.castShadow = true; z.mesh(under);
    for (let s = 800; s < 1262; s += 6) [-28.3, -35.7].forEach(d => z.on(s + 3, d, 0, b => b.box(.24, 1.7, 6.3, 0xd7d3c8), 9.8)); yield;
    for (let s = 806; s < 1262; s += 26) z.on(s, -32, 0, b => { b.cyl(1.05, 9, 0xb9b5aa, 0, 0, 0, 14); b.box(6.6, 1, 2, 0xb9b5aa, 0, 8.9, 0); }); yield;
    const cars = [0, 1, 2].map(() => { const b = new Batch(); P.metroCar(b); const m = b.mesh(matte); z.mesh(m); return m; });
    z.tick(t => { const s0 = 800 + ((t * 17) % 620); cars.forEach((m, i) => { const s = clamp(s0 - i * 17.6, 800, 1261); m.visible = s > 801 && s < 1260; const p = at(s, -32, 10.9); m.position.copy(p); m.rotation.y = heading(s); }); });
    // speed signs for the traffic-sign demo: some the map knows, some it does not
    [80, 50, 60, 30, 70, 50, 80, 60].forEach((n, i) => { const s = 946 + i * 30, known = P.speedTexture(n), blank = P.speedTexture(n, false); const m = new THREE.Mesh(new THREE.CircleGeometry(.92, 28), new THREE.MeshLambertMaterial({ map: known, emissiveMap: known, emissive: 0xffffff, emissiveIntensity: .12 })); m.applyMatrix4(frame(s - .1, 7.5, 3.5, Math.PI)); z.mesh(m); z.on(s, 7.5, 0, b => { b.cyl(.07, 4.2, 0x8a9197, 0, 0, 0, 8); b.add(new THREE.CylinderGeometry(.94, .94, .05, 28), 0x7e858a, xf(0, 3.5, .06, Math.PI / 2)); }); speedSigns.push({ m, known, blank }); }); yield;
    [826, 1180].forEach(s => z.on(s, 9.2, Math.PI / 2, b => { b.box(7, .2, 2.4, 0x2f6f73, 0, 2.9, 0); [-3, 3].forEach(x => b.cyl(.09, 2.9, 0x555c61, x, 0, .9, 8)); b.box(6.4, 1.8, .08, 0x9fc4cc, 0, .7, .95); b.box(4.6, .12, .6, 0xc98f4a, 0, .6, .4); })); // bus shelters
  });

  /* ================= THE EXPRESSWAY, golden hour ================= */
  zone(1250, 1640, function* (z) {
    yield* scatter(z, ['palm', 'round', 'tall', 'bush', 'gulmohar'], 1256, 1660, 14, 150, 150, 41, { avoid: [[1575, 1660, -40, 14]] });
    [[1292, 'CHINA', 'Predictive cruise', '#0b4f8a'], [1352, 'KOREA', 'School-zone warning', '#0b4f8a'], [1412, 'EUROPE', 'Speed assistance', '#0b4f8a']].forEach(([s, a, t, c]) => z.gantry(s, [[P.signTexture(1100, 360, c, [{ t: a, size: 132, y: 128 }, { t, size: 84, y: 258, weight: 600 }]), 8.2, 2.68, -1.8]], { left: -8.4, right: 8.4, h: 6.6 })); yield;
    for (let s = 1258; s < 1560; s += 4) [-6.9, 6.9].forEach(d => z.on(s, d, 0, b => { b.box(.1, .34, 4.1, 0xc9ced1, 0, .5, 0); b.box(.12, .7, .12, 0x9aa1a5, 0, 0, 0); })); yield;
    for (let s = 1264; s < 1640; s += 34) z.lampPost(s, 8.4, { h: 9, arm: 3, color: 0x8b949a, pool: 11 }); yield;
    const r = rng(55); for (let i = 0; i < 30; i++) { const s = lerp(1230, 1420, r()), d = (r() < .5 ? -1 : 1) * lerp(120, 260, r()); block(z, ['tower', 'teal', 'concrete'][Math.floor(r() * 3)], s, d, lerp(16, 26, r()), lerp(16, 66, r() * r() + .1), 20, { plain: true }); } yield;
    // the old road carries on, but it is closed: turn right
    const e = 1580, h = heading(1572), o = at(1574);
    const stub = new Batch({ uv: true }); const g = new THREE.PlaneGeometry(9.2, 90); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 7.5); stub.add(g, 0xffffff, xf(0, .017, 45, -Math.PI / 2, Math.PI)); const sm = new THREE.Mesh(stub.geometry(), tarIndia); sm.position.set(o.x, 0, o.z); sm.rotation.y = h; sm.receiveShadow = true; z.mesh(sm);
    z.put.at(new THREE.Matrix4().compose(o, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h), new THREE.Vector3(1, 1, 1)), b => {
      [0, 1].forEach(q => { b.at(xf(q * 5 - 2.5, 0, 25 + q * .8, 0, q * -.1), () => { [.55, 1.05, 1.55].forEach(y => { for (let i = 0; i < 8; i++) b.box(.58, .32, .08, i % 2 ? 0xf6f3ea : 0xe04a24, -2.03 + i * .58, y, 0); }); [-1.9, 1.9].forEach(x => { b.box(.12, 1.95, .12, 0x33383c, x, 0, .09); b.box(.14, .1, 1.3, 0x33383c, x, 0, .09); }); }); });
      [-4.4, -3, 3.2, 4.6, 5.8].forEach((x, i) => { b.cone(.24, .8, 0xe8562a, x, .05, 19 + (i % 2) * 1.6, 14); b.box(.56, .06, .56, 0x24272a, x, 0, 19 + (i % 2) * 1.6); b.cyl(.17, .14, 0xf6f3ea, x, .34, 19 + (i % 2) * 1.6, 14, .13); });
      b.box(5, 2.2, .1, 0x3a3d40, 0, 2.3, 26.6); [-2, 2].forEach(x => b.box(.14, 2.6, .14, 0x33383c, x, 0, 26.7));
    });
    const cs = P.signTexture(900, 400, '#f3a51d', [{ t: 'ROAD CLOSED', size: 124, y: 204, color: '#17191c' }], { edge: '#17191c' }); const cm = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.2), new THREE.MeshLambertMaterial({ map: cs, transparent: true, emissiveMap: cs, emissive: 0xffffff, emissiveIntensity: .25 })); cm.position.copy(o).add(new THREE.Vector3(Math.sin(h) * 26.5, 3.4, Math.cos(h) * 26.5)); cm.rotation.y = h + Math.PI; z.mesh(cm); 
    [[-2.5], [2.5]].forEach(([x], i) => { const p = o.clone().add(new THREE.Vector3(Math.sin(h) * 25 + Math.cos(h) * x, 2.1, Math.cos(h) * 25 - Math.sin(h) * x)); z.light(p, 0xff9a2e, 7); });
    z.sign(P.signTexture(900, 420, '#0b4f8a', [{ t: 'AIRPORT', size: 128, y: 150, x: 360 }, { t: 'Durham, 14,000 km', size: 66, y: 278, x: 360, weight: 600 }], { arrow: [770, 210, 96, Math.PI / 2] }), 7, 3.27, 1562, -10.4, 2.4);
  });

  /* ================= THE AIRPORT, dusk ================= */
  zone(1640, 2260, function* (z) {
    block(z, 'tower', 1772, 74, 100, 13, 24, { bay: 4, floor: 6, roof: 0xe9e4d8, plain: true });
    z.on(1772, 60, 0, b => { b.box(16, 1, 106, 0xf0ebdf, 6, 14, 0, 0, 0, .09); for (let k = -48; k <= 48; k += 12) b.cyl(.35, 14, 0xe4dfd2, 12, 0, k, 10); });
    z.on(1700, 62, 0, b => { b.cyl(2.3, 26, 0xe7e2d6, 0, 0, 0, 16, 1.7); b.cyl(3.4, 1, 0x9aa0a3, 0, 26, 0, 16, 4.4); b.cyl(4.3, 3, 0x24333d, 0, 27, 0, 16, 4.7); b.cyl(4.9, .7, 0xe7e2d6, 0, 30, 0, 16); b.cyl(.2, 6, 0xc9463a, 0, 30.6, 0, 6); }); yield;
    z.light(at(1700, 62, 36.8), 0xff3b24, 9); for (let k = 0; k < 8; k++) z.light(at(1700 + Math.cos(k * .785) * 4.4, 62 + Math.sin(k * .785) * 4.4, 28.4), 0xffe2a4, 5);
    const blr = P.signTexture(900, 200, '#0b2f4a', [{ t: 'BLR  Bengaluru', size: 108, y: 108 }], { edge: '#0b2f4a' }); // read from the expressway, then again from the runway
    [[53.6, 1], [53.8, -1]].forEach(([d, k]) => z.sign(blr, 15, 3.3, 1772, d, 15.4, { ry: k * Math.PI / 2, posts: false, glow: 1 }));
    for (let s = 1716; s < 2196; s += 16) [-16.4, 16.4].forEach(d => { z.lamps.at(frame(s, d), b => b.ball(.16, 0xffffff, 0, .2, 0, 1)); z.light(at(s, d, .3), s > 2080 ? 0xff5a3c : 0xffe0a0, 3.4); }); yield;
    yield* scatter(z, ['palm', 'round', 'tall', 'bush'], 1660, 2240, 82, 230, 90, 61);
    z.on(1860, 30, 0, b => { b.cyl(.09, 6, 0xc9463a, 0, 0, 0, 8); for (let i = 0; i < 5; i++) b.add(new THREE.CylinderGeometry(.42 - i * .05, .46 - i * .05, .62, 12, 1, true), i % 2 ? 0xf6f3ea : 0xe8562a, xf(0, 5.8 - i * .05, .4 + i * .62, Math.PI / 2 + .1)); });
    [[1748, -34, .5], [1812, 40, 2.4]].forEach(([s, d, ry]) => z.on(s, d, ry, b => { b.box(1.8, 1.2, 3, 0xf3b81e, 0, .4, 0); b.box(1.6, 1, 1, 0x26343d, 0, 1.6, 1); [-1, 1].forEach(k => [-1, 1].forEach(q => b.add(new THREE.CylinderGeometry(.4, .4, .3, 14), 0x17191c, xf(k * .9, .4, q, 0, 0, Math.PI / 2)))); }));
    for (let i = 0; i < 4; i++) z.on(1738 - i * 4.2, -36, .1, b => { b.box(2, .3, 3, 0x5f666b, 0, .4, 0); [0xa9713f, 0x2f6f73, 0x8f3b32].forEach((c, k) => b.box(1.6, .5, .9, c, 0, .7 + (k % 2) * .2, -1 + k)); }); yield;
  });

  /* ================= OVER THE OCEAN ================= */
  zone(2230, 2880, function* (z) {
    const r = rng(17);
    for (let i = 0; i < (lite ? 46 : 78); i++) { const s = lerp(2270, 2720, r()), side = r() < .5 ? -1 : 1, near = r() < .22; const d = side * (near ? lerp(34, 60, r()) : lerp(60, 330, r())); const p = at(s, d); z.tree('cloud', p.x, p.z, near ? lerp(.7, 1.3, r()) : lerp(1.2, 3.2, r()), 1, near ? lerp(70, 104, r()) : lerp(26, 84, r())); }
    for (let i = 0; i < 14; i++) { const s = lerp(2290, 2780, r()), d = (r() - .5) * 420; z.on(s, d, r() * 6, b => { b.box(5, 2, 22, 0x39454d, 0, -1.6, 0); b.box(4, 3.4, 4, 0xd8d5cb, 0, 0, -7); b.box(4.4, 2.4, 11, [0xb5492f, 0x2f6f73, 0xc99a3a][i % 3], 0, .4, 2.4); }); z.light(at(s, d, 5), 0xffd28a, 10); } yield;
  }, 170);

  /* ================= DURHAM, night ================= */
  zone(2880, 3330, function* (z) {
    yield* scatter(z, ['pine', 'pine', 'oak'], 2850, 3125, 48, 220, 150, 71, { size: [.9, 1.5] }); yield* scatter(z, ['pine', 'pine', 'pine', 'oak'], 3126, 3330, 12, 120, 130, 72, { size: [.95, 1.5] });
    for (let s = 2908; s < 3122; s += 14) [-16.4, 16.4].forEach(d => { z.lamps.at(frame(s, d), b => b.ball(.16, 0xffffff, 0, .2, 0, 1)); z.light(at(s, d, .3), 0xffe6b4, 3.6); }); yield;
    for (let i = 0; i < 9; i++) z.light(at(2870 + i * 4, 0, .4), 0xbfe8ff, 5);
    block(z, 'teal', 3070, -72, 80, 11, 22, { bay: 4, floor: 5.5, plain: true, roof: 0xd9d6cc });
    z.sign(P.signTexture(900, 200, '#0b2f4a', [{ t: 'RDU  Raleigh–Durham', size: 92, y: 108 }], { edge: '#0b2f4a' }), 15, 3.3, 3070, -60.6, 12.6, { ry: -Math.PI / 2, posts: false, glow: 1 });
    z.sign(P.signTexture(1000, 460, '#0f6b43', [{ t: 'Durham', size: 150, y: 140, x: 400, weight: 700 }, { t: 'Duke University', size: 96, y: 310, x: 400, weight: 700 }], { arrow: [860, 230, 104, 0] }), 8, 3.7, 3196, 11, 2.7);
    for (let s = 3150; s < 3335; s += 30) z.lampPost(s, (s / 30 | 0) % 2 ? 8.6 : -8.6, { h: 7.4 }); yield;
  });
  zone(3320, 3640, function* (z) {
    // Duke Chapel, floodlit, at the end of its lawn
    const m = frame(3428, -46, 0, -2.45); const gl = new Batch(); z.flooded.at(m, b => gl.at(m, () => P.dukeChapel(b, gl))); z.mesh(gl.mesh(glassGlow, { cast: false, receive: false })); yield;
    z.light(at(3424, -40, 32), 0xffd9a0, 44); z.light(at(3416, -34, 3), 0xffd9a0, 22, 24);
    [[3352, -40, 30, 13, 15], [3500, -58, 34, 13, 15], [3348, 34, 34, 12, 14], [3392, 40, 30, 14, 14]].forEach(([s, d, w, h, dep]) => { block(z, 'gothic', s, d, w, h, dep, { bay: 2.6, floor: 4.2, roof: 0x55524a, plain: true }); z.on(s, d, d > 0 ? -Math.PI / 2 : Math.PI / 2, b => { for (let i = -w / 2; i <= w / 2; i += w / 6) b.box(.7, 1.2, dep + .4, 0xb3a994, i, h + .4, 0); b.box(5, h + 5, 5, 0x9a927e, w * .28, 0, 0); for (let q = 0; q < 4; q++) b.cone(.6, 2.4, 0x6e6757, w * .28 + (q % 2 ? 2 : -2), h + 5, q < 2 ? 2 : -2, 4, .78); }); }); yield;
    yield* scatter(z, ['oak', 'oak', 'pine'], 3330, 3560, 12, 34, 34, 81, { avoid: [[3366, 3470, -70, -8], [3530, 3570, -60, -8]] }); yield* scatter(z, ['pine', 'oak'], 3330, 3640, 78, 190, 90, 82);
    for (let s = 3345; s < 3620; s += 27) [-1, 1].forEach(k => { if ((s + (k > 0 ? 13 : 0)) % 2 || k > 0) z.lampPost(s + (k > 0 ? 13 : 0), k * 9.6, { h: 4.4, arm: 0, pool: 6.5 }); }); yield;
    // homes with parcels waiting on the step: the returns model
    const home = (s, d, c, roof) => z.on(s, d, d > 0 ? Math.PI / 2 : -Math.PI / 2, b => {
      b.box(10, 5.6, 8, c, 0, .6, 0); const sh = new THREE.Shape(); sh.moveTo(-5.8, 0); sh.lineTo(5.8, 0); sh.lineTo(0, 4); sh.closePath(); b.add(new THREE.ExtrudeGeometry(sh, { depth: 9, bevelEnabled: false }), roof, xf(0, 6.2, -4.5)); b.box(10.6, .6, 11.4, 0xb8b0a0, 0, 0, 1.2);
      b.box(10.4, .2, 3.2, roof, 0, 3.4, 5.4); [-4.8, -1.6, 1.6, 4.8].forEach(x => b.box(.22, 2.8, .22, 0xf4f0e6, x, .6, 6.6)); b.box(1.2, 2.4, .1, 0x7b3b2b, -1, .6, 4.02);
      [[2.2, 5.4, .9], [3.1, 5.2, .6], [2.5, 5.3, .5, .9]].forEach(([x, q, w, y = 0]) => { b.box(w, w * .8, w, 0xc6935a, x, .6 + y, q, .2); b.box(w * .16, w * .82, w * 1.02, 0xe9cf9f, x, .6 + y, q, .2); });
    });
    [[3582, 24, 0xdfe6e4, 0x4a5358], [3604, 25, 0xe9d9b4, 0x6b4a3a], [3626, 24, 0xc7d6dc, 0x3f474d]].forEach(([s, d, c, q]) => { home(s, d, c, q); [-3.4, .8, 3.4].forEach(x => { z.lamps.at(frame(s, d, 0, Math.PI / 2), b => b.box(1.2, 1.4, .06, 0xffd58c, x === .8 ? 3.3 : x, 2, 4.03)); }); z.light(at(s, d - 6.4, 3), 0xffd08a, 8, 6); }); yield;
    z.on(3593, 14.5, .5, b => { b.add(roundBox(2, 1.9, 4.6, .3), 0xf4f1ea, xf(0, 1.4, 0)); b.box(1.7, .7, .06, 0x1c2831, 0, 1.6, 2.29); b.box(2.04, .3, 4, 0x1f8a80, 0, 1.1, -.2); [-1, 1].forEach(k => [-1.5, 1.5].forEach(q => b.add(new THREE.CylinderGeometry(.36, .36, .24, 16), 0x17191c, xf(k * .9, .36, q, 0, 0, Math.PI / 2)))); }); yield;
    // the factory from the simulation: saw-tooth roof, kits on the line
    z.on(3560, -34, Math.PI / 2, b => { for (let i = 0; i < 5; i++) { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(6.4, 0); sh.lineTo(6.4, 3.4); sh.closePath(); b.add(new THREE.ExtrudeGeometry(sh, { depth: 18, bevelEnabled: false }), 0x77534a, xf(-16 + i * 6.4, 7.4, -9)); } b.cyl(1.2, 21, 0x9a5340, 21, 0, -4, 16, .85); b.cyl(1, 1, 0xf0e6d4, 21, 17, -4, 16, .95); b.box(30, .5, 1.6, 0x4b5156, 0, 1, 14.4); for (let x = -14; x <= 14; x += 4) b.box(.2, 1, 1.4, 0x3a3f44, x, 0, 14.4); }); yield;
    z.wall('brick').facade(32, 7.4, 18, at(3560, -34).x, 0, at(3560, -34).z, heading(3560) - Math.PI / 2, 3.2, 3.7);
    const kits = Array.from({ length: 7 }, (_, i) => { const b = new Batch(); b.box(1.1, .8, 1.1, [0xe23a26, 0xf3b81e, 0x2f6f73][i % 3]); b.box(1.14, .16, 1.14, 0xf4f1ea, 0, .3); const q = b.mesh(matte); z.mesh(q); return q; });
    z.tick(t => kits.forEach((q, i) => { const u = ((t * 1.7 + i * 4.3) % 30) - 15; q.position.copy(at(3560 - u, -34 + 14.4, 1.5)); q.rotation.y = heading(3560); }));
    for (let i = 0; i < 4; i++) z.light(at(3548 + i * 8, -19, 5), 0xffd08a, 7, 7);
    const puffs = Array.from({ length: 5 }, () => { const b = new Batch(); b.ball(1.3, 0xffffff, 0, 0, 0, 1); const q = b.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .5 }), { cast: false }); z.mesh(q); return q; });
    z.tick(t => puffs.forEach((q, i) => { const u = (t * .16 + i / 5) % 1; q.position.copy(at(3560 - 21 + u * 5, -34 - 4 + u * 3, 22 + u * 13)); q.scale.setScalar(.7 + u * 1.9); q.material.opacity = .4 * (1 - u); }));
  });

  /* ================= THINGS I BUILT ================= */
  zone(3620, 4180, function* (z) {
    for (let s = 3640; s < 4180; s += 26) z.lampPost(s + 4, (s / 26 | 0) % 2 ? 9.6 : -9.6, { h: 6.4, arm: 1.5 }); yield;
    yield* scatter(z, ['oak', 'pine', 'oak', 'bush'], 3630, 4180, 14, 40, 60, 91, { avoid: [[3640, 3720, -40, 40], [3795, 3905, 6, 60], [3935, 4035, -60, -6]] }); yield* scatter(z, ['pine', 'oak', 'pine'], 3630, 4180, 60, 190, 130, 92);
    // 1. the low bridge
    z.on(3690, 0, 0, b => P.lowBridge(b)); yield;
    const cl = P.signTexture(640, 420, '#f3b81e', [{ t: 'LOW BRIDGE', size: 88, y: 116, color: '#17191c' }, { t: '12′ 4″', size: 176, y: 272, color: '#17191c', weight: 900 }], { edge: '#17191c' });
    z.sign(cl, 4.4, 2.9, 3664, 10, 1.9); z.sign(cl, 3.2, 2.1, 3680.2, 0, 4.42, { posts: false });
    // a box truck that can't fit waits before it, hazard lights on; the traffic goes round it (PASS, below)
    z.on(3712, -2.5, Math.PI, b => P.boxTruck(b)); [-1.05, 1.05].forEach(k => z.light(at(3706.6, -2.5 + k, 1), 0xff9a2e, 4)); yield;
    const tr = [0, 1, 2, 3].map(i => { const b = new Batch(); b.add(roundBox(2.6, 2.8, 13, .2), [0x2f5d7c, 0xa9713f, 0x5f666b, 0x8f3b32][i], xf(0, 1.9, 0)); b.box(2.2, .5, 12, 0x1c1f22, 0, .2, 0); const m = b.mesh(matte); z.mesh(m); return m; });
    const bh = heading(3690), bp = at(3690); z.tick(t => tr.forEach((m, i) => { const u = ((t * 9) % 190) - 95 - i * 13.8; m.visible = Math.abs(u) < 30; m.position.set(bp.x + Math.cos(bh) * u, 6.28, bp.z - Math.sin(bh) * u); m.rotation.y = bh + Math.PI / 2; }));
    [3683, 3697].forEach(s => z.light(at(s, 0, 3.8), 0xffd08a, 6, 9));
    [[3660, 40, 24, 14, 18], [3728, 36, 30, 11, 18], [3650, -40, 28, 12, 18], [3730, -42, 26, 16, 18], [3758, 40, 20, 17, 16]].forEach(([s, d, w, h, dep]) => block(z, 'brick', s, d, w, h, dep, { bay: 3, floor: 3.7, roof: 0x6b4034, plain: true })); yield;
    z.on(3745, -66, 0, b => { b.cyl(4.6, 6, 0xf4f1ea, 0, 21, 0, 24); b.cone(5, 2.6, 0xc9463a, 0, 27, 0, 24); b.cyl(.5, 21, 0x9aa1a5, 0, 0, 0, 10); for (let i = 0; i < 5; i++) { const a = i * 1.2566; b.add(new THREE.CylinderGeometry(.18, .22, 21.6, 6), 0x9aa1a5, xf(Math.cos(a) * 4, 10.6, Math.sin(a) * 4)); } b.cyl(4.7, .5, 0xc9463a, 0, 22, 0, 24); }); yield;
    // 2. the chess park
    const cs = 3850, cd = 30, M = frame(cs, cd, 0, -Math.PI / 2);
    z.put.at(M, b => { b.box(35, .5, 35, 0x3d2c22, 0, 0, 0); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) b.box(4, .12, 4, (i + j) % 2 ? 0x8a5a3c : 0xe9d8b8, -14 + i * 4, .5, -14 + j * 4); }); yield;
    z.flooded.at(M, b => { const W = 0xf3ead8, K = 0x5d4a40; const p = (k, c, i, j, r = 1.35) => b.at(xf(-14 + i * 4, .6, -14 + j * 4, 0, c === W ? 0 : Math.PI), () => P.chessPiece(b, k, c, r)); p('king', W, 6, 7, 1.55); p('rook', W, 5, 7); p('knight', W, 5, 5, 1.6); p('queen', W, 3, 4, 1.55); p('bishop', W, 2, 3, 1.5); p('pawn', W, 6, 6); p('pawn', W, 7, 6); p('pawn', W, 4, 4); p('king', K, 6, 0, 1.55); p('rook', K, 5, 0); p('pawn', K, 5, 1); p('pawn', K, 6, 1); p('pawn', K, 7, 1); p('knight', K, 5, 2, 1.6); p('bishop', K, 2, 1, 1.5); p('queen', K, 1, 0, 1.55); }); yield;
    [[cs - 14, 14], [cs + 14, 14], [cs, 30], [cs - 14, 44], [cs + 14, 44]].forEach(([s, d]) => z.light(at(s, d, 1.4), 0xffd9a0, 12, 13));
    if (images.gapfinder) board(z, images.gapfinder, 3884, 17, 11.4, 6.4, 3.6);
    // 3. three cards turning, as in the film
    const cards = [['#1f5fae', 'CARD POINTS'], ['#e23a26', 'AIRLINE MILES'], ['#1f8a80', 'HOTEL POINTS']].map(([c, t], i) => {
      const tex = canvasTexture(640, 400, g => { g.fillStyle = c; g.fillRect(0, 0, 640, 400); g.fillStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.arc(560, 60, 250, 0, 7); g.fill(); g.fillStyle = '#f0c56a'; g.beginPath(); g.roundRect(54, 120, 92, 70, 12); g.fill(); g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 3; g.strokeRect(84, 120, 32, 70); g.fillStyle = '#fff'; g.font = '800 54px Overpass, Arial'; g.fillText(t, 54, 330); });
      const face = new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0 }), side = new THREE.MeshLambertMaterial({ color: 0xe9e4d8 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(7.4, 4.65, .22), [side, side, side, side, face, face]); m.castShadow = true; const p = at(3966 + i * 19, -21 - (i % 2) * 6, 5.4 + (i % 2) * .8); m.position.copy(p); z.mesh(m); signs.push({ material: face, userData: { glow: .75 } });
      z.put.at(new THREE.Matrix4().makeTranslation(p.x, 0, p.z), b => { b.cyl(2, .7, 0x8f8a7e, 0, 0, 0, 24); b.cyl(.16, 2.7, 0xb9bdc2, 0, .7, 0, 10); }); z.light(new THREE.Vector3(p.x, 1.6, p.z), 0xffe0b0, 14, 10); return m;
    });
    z.tick(t => cards.forEach((m, i) => { m.rotation.y = heading(3985) + Math.PI + .5 + Math.sin(t * .5 + i * 1.3) * .75; m.position.y = 5.4 + (i % 2) * .8 + Math.sin(t * .9 + i) * .22; }));
    if (images.pointsmax) board(z, images.pointsmax, 4048, -17, 11.4, 6.4, 3.6);
  });
  function board(z, tex, s, d, w, h, y) { // a drive-in screen showing the real app
    const ry = d > 0 ? -Math.PI + .5 : Math.PI - .5; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0 }));
    m.applyMatrix4(frame(s, d, y + h / 2, ry)); m.userData.glow = .8; z.mesh(m); signs.push(m);
    z.put.at(frame(s, d, 0, ry), b => { b.box(w + .7, h + .7, .3, 0x24282c, 0, y - .35, -.22); [-1, 1].forEach(k => b.box(.45, y, .45, 0x3a3f44, k * w * .3, 0, -.3)); b.box(w + .7, .2, 1.4, 0x3a3f44, 0, y - .8, .3); });
    z.light(at(s, d, y + h / 2), 0xbcd6ff, 26);
  }

  /* ================= SUNRISE ================= */
  zone(4170, 4800, function* (z) {
    yield* scatter(z, ['oak', 'round', 'pine', 'bush'], 4180, 4800, 13, 210, 230, 95, { avoid: [[4540, 4800, -26, 26]] });
    for (let s = 4190; s < 4790; s += 5) [-7.6, 7.6].forEach(d => z.on(s, d, 0, b => { b.box(.14, 1.1, .14, 0xe9e2d0, 0, 0, 0); [.42, .86].forEach(y => b.box(.07, .13, 5, 0xe9e2d0, 0, y, 2.5)); })); yield;
    z.sign(P.signTexture(1000, 460, '#0f6b43', [{ t: 'Next stop', size: 108, y: 140, x: 400, weight: 600 }, { t: 'Your team', size: 148, y: 306, x: 400, weight: 800 }], { arrow: [860, 230, 104, 0] }), 8, 3.7, 4400, 11.4, 2.6);
    // the chequered flag from the end of the film
    const ck = canvasTexture(256, 192, g => { for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { g.fillStyle = (i + j) % 2 ? '#17191c' : '#f6f3ea'; g.fillRect(i * 32, j * 32, 32, 32); } });
    [[4622, 8.8], [4622, -8.8]].forEach(([s, d], q) => {
      z.on(s, d, 0, b => { b.cyl(.13, 9.6, 0xf4f1ea, 0, 0, 0, 10, .1); b.ball(.24, 0xf3b81e, 0, 9.75, 0, 1); });
      const f = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.4, 14, 1), new THREE.MeshLambertMaterial({ map: ck, side: THREE.DoubleSide })), o = f.geometry.attributes.position.array.slice(); f.position.copy(at(s, d, 7.7)); f.rotation.y = heading(s) + (q ? Math.PI : 0); z.mesh(f);
      z.tick(t => { const a = f.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const u = (o[i * 3] + 2.3) / 4.6; a.setZ(i, Math.sin(u * 6 - t * 4.2 + q) * .42 * u); a.setX(i, o[i * 3] + 2.35); } a.needsUpdate = true; });
    });
    const sq = ribbon(4619, 4625, -4.6, 4.6, .04, 6, 3), ckr = canvasTexture(256, 128, g => { for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) { g.fillStyle = (i + j) % 2 ? '#17191c' : '#f6f3ea'; g.fillRect(i * 21.4, j * 21.4, 21.4, 21.4); } }, { repeat: true }); z.mesh(new THREE.Mesh(sq, new THREE.MeshLambertMaterial({ map: ckr })));
  });

  /* ---------- traffic, always moving, always in the other lane ---------- */
  const convoy = (from, to, d, pace, list) => list.forEach(([fn, offset]) => vehicle(fn, from, to, d, pace, offset));
  convoy(-130, 780, 2.2, 10.5, [[P.autoRickshaw, 0], [b => P.plainCar(b, 0xf4f1ea, true), 90], [P.autoRickshaw, 200], [b => P.bus(b, 0xc23b2e), 330], [b => P.plainCar(b, 0x2f6f73), 450], [P.autoRickshaw, 560]]);
  convoy(800, 1568, 2.2, 12, [[b => P.plainCar(b, 0xf4f1ea), 0], [b => P.bus(b, 0x2f6d9d), 130], [P.autoRickshaw, 240], [b => P.plainCar(b, 0x8a9197), 350], [b => P.plainCar(b, 0xf3b81e), 520], [P.indianTruck, 640]]);
  convoy(3140, 4180, -2.2, 12, [[b => P.plainCar(b, 0x2f5d8a), 0], [b => P.bus(b, 0xf3b81e, 8), 260], [b => P.plainCar(b, 0xe9e4d8), 520], [b => P.plainCar(b, 0x4f7a5a), 800]]);
  const euB = new Batch(); P.euTruck(euB); const lorry = euB.mesh(matte); lorry.visible = false; root.add(lorry);
  const aside = s => -2.15 - 6.85 * smooth(1140, 1190, s); // far enough for the camera to see the car over it

  let signList = null;
  const setSigns = list => { signList = list; speedSigns.forEach((q, i) => { const ok = list[i % list.length]; const t = ok ? q.known : q.blank; q.m.material.map = t; q.m.material.emissiveMap = t; q.m.material.emissiveIntensity = ok ? .22 : .05; }); };
  let current = null; // the stretch being built
  const finish = z => { pending.splice(pending.indexOf(z), 1); if (current === z) current = null; if (signList) setSigns(signList); };
  return {
    root, night, flood, time, leaf, cloudTint, glowMat, seaColor: seaMat.color,
    setSigns,
    /** Build whatever can be seen from s, now. */
    buildNear(s) { for (let i = pending.length - 1; i >= 0; i--) { const z = pending[i]; if (s > z.from && s < z.to) { while (!z.work.next().done); finish(z); } } },
    /** Build one more piece, starting with the stretch closest to s. False once the whole road stands. */
    buildSome(s) {
      if (!pending.length) return false;
      const gap = z => s < z.from ? z.from - s : (s - z.to) * 1.5;
      current = current || pending.reduce((a, b) => gap(b) < gap(a) ? b : a);
      if (current.work.next().done) finish(current);
      return true;
    },
    update(s, t, n, carS) {
      time.value = t; night.value = n; flood.value = n; poolMat.opacity = n * .5;
      bulb.color.setHex(0x8f8c84).lerp(tmpC.setHex(0xffe0a6), clamp(n * 1.6)); glassGlow.color.setHex(0x4d5356).lerp(tmpC.setHex(0xffc25e), clamp(n * 1.3));
      Object.values(facades).forEach(m => { m.emissiveIntensity = n * .85; });
      signs.forEach(m => { m.material.emissiveIntensity = n * m.userData.glow; });
      glowers.forEach(m => { m.visible = n > .03; });
      zones.forEach(z => { z.g.visible = s > z.from && s < z.to; }); land.forEach(([m, a, b]) => { m.visible = s > a && s < b; });
      tickers.forEach(k => { if (s > k.from && s < k.to) k.fn(t); });
      sea.visible = s > 1800 && s < 3200; if (sea.visible) sea.position.set(roadX(s), -2.4, roadZ(s));
      traffic.forEach(v => {
        const q = whereabouts(v, t);
        v.m.visible = Math.abs(q - s) < 300; if (!v.m.visible) return;
        at(q, PASS(q, v.d), 0, v.m.position); v.m.rotation.y = heading(q) + Math.PI - Math.atan((PASS(q + 1, v.d) - PASS(q - 1, v.d)) / 2);
        const e = Math.min(q - v.from, v.to - q); v.m.scale.setScalar(clamp(e / 14)); // slips away at the ends of its stretch
        if (v.m.userData.lamps) v.m.userData.lamps.forEach((l, i) => { l.material.opacity = n * (i < 2 ? .9 : .7); });
      });
      // the lorry in front waits for the car, leads it past the speed signs, then pulls over to let it by
      lorry.visible = carS > 700 && carS < 1290;
      if (lorry.visible) { const ls = clamp(carS + 27, 905, 1196); at(ls, aside(ls), 0, lorry.position); lorry.rotation.y = heading(ls) - Math.atan((aside(ls + 1) - aside(ls - 1)) / 2); lorry.scale.setScalar(smooth(700, 760, carS)); }
    },
  };
}
const tmpC = new THREE.Color();
