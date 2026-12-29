/* Light, sky, camera and movement. createDrive() returns an object the page talks to:
 * tell it how far along the road the reader is and it drives the car there. */
import * as THREE from './vendor/three.module.min.js';
import { BOX, sight, lerp, clamp, smooth, canvasTexture, glowTexture } from './kit.js';
import { S, at, heading, bend, lane, altitude, roadX, roadZ } from './route.js';
import { buildCar } from './car.js';
import { buildPlane, cloudGeometry } from './props.js';
import { buildWorld } from './world.js';
import { keyAt, viewAt, aimAt, PHONE_REACH } from './camera.js';

/* ---------- the day, from dawn in Delhi to the next sunrise ----------
 * top, middle and horizon of the sky; fog; sunlight colour and strength; light from the sky
 * and from the ground; how night it is; where the sun is (degrees from the road, height). */
const DAY = [
  { s: -140, top: 0x4d8fbe, mid: 0xf3c48d, low: 0xffe3b4, fog: 0xf4d3a4, sun: 0xffcf94, si: 2.9, sky: 0xd9e6f2, gnd: 0xc79a6a, hi: 1.25, n: 0, az: 32, el: 17, disc: 1 },
  { s: 430, top: 0x4b93c6, mid: 0xf1cf9f, low: 0xffe9c4, fog: 0xf2d8b0, sun: 0xffdcae, si: 3.0, sky: 0xdce9f4, gnd: 0xc4a070, hi: 1.3, n: 0, az: 40, el: 24, disc: .8 },
  { s: 680, top: 0x2f86cc, mid: 0x9fd0ec, low: 0xe6f1ee, fog: 0xd6e6e4, sun: 0xfff1d6, si: 3.2, sky: 0xd6ebfa, gnd: 0xb5a678, hi: 1.35, n: 0, az: 60, el: 42, disc: .3 },
  { s: 1130, top: 0x2b80c9, mid: 0x93c9ec, low: 0xe2f0f2, fog: 0xcfe3e8, sun: 0xfff4e0, si: 3.2, sky: 0xd6ebfa, gnd: 0xa8a97c, hi: 1.35, n: 0, az: -55, el: 46, disc: .2 },
  { s: 1330, top: 0x3f8fc6, mid: 0xf3d08f, low: 0xffdd97, fog: 0xf0d39c, sun: 0xffc06a, si: 3.3, sky: 0xe2e8ea, gnd: 0xc09a66, hi: 1.35, n: .04, az: -28, el: 16, disc: 1 },
  { s: 1540, top: 0x2f749f, mid: 0xefa562, low: 0xffc678, fog: 0xe3a870, sun: 0xffa75a, si: 2.7, sky: 0xc6d8e2, gnd: 0xb0875c, hi: 1.4, n: .35, az: -30, el: 8, disc: 1 },
  { s: 1900, top: 0x1b5577, mid: 0xdd7f48, low: 0xffab61, fog: 0xc98258, sun: 0xff985a, si: 2.3, sky: 0xa3bfd0, gnd: 0x94725a, hi: 1.5, n: .62, az: 20, el: 6, disc: 1 },
  { s: 2380, top: 0x1a4f72, mid: 0xd98350, low: 0xffb26a, fog: 0xc98a63, sun: 0xffa566, si: 2.4, sky: 0x9dbbd0, gnd: 0x7c7068, hi: 1.4, n: .6, az: 30, el: 7, disc: 1 },
  { s: 2680, top: 0x0d2c47, mid: 0x3c5f76, low: 0xd08a5c, fog: 0x4f5f69, sun: 0xd99a74, si: 1.3, sky: 0x86a6bd, gnd: 0x46525a, hi: 1.3, n: .85, az: 40, el: 8, disc: .35 },
  { s: 2960, top: 0x071627, mid: 0x12293d, low: 0x35556b, fog: 0x1d3547, sun: 0xaecbe4, si: 1.15, sky: 0x86a9c6, gnd: 0x3a4b56, hi: 1.55, n: 1, az: 130, el: 44, disc: 0 },
  { s: 4110, top: 0x071627, mid: 0x12293d, low: 0x37586e, fog: 0x1e3648, sun: 0xaecbe4, si: 1.15, sky: 0x86a9c6, gnd: 0x3a4b56, hi: 1.55, n: 1, az: 120, el: 42, disc: 0 },
  { s: 4260, top: 0x1f5a7e, mid: 0xdc9a66, low: 0xffc078, fog: 0xc99a76, sun: 0xffb274, si: 2, sky: 0xaac4d2, gnd: 0x87775a, hi: 1.35, n: .55, az: 6, el: 5, disc: .7 },
  { s: 4430, top: 0x3d86b3, mid: 0xf7c887, low: 0xffe2a4, fog: 0xf1cd97, sun: 0xffc27a, si: 2.9, sky: 0xd8e4ec, gnd: 0xb0955c, hi: 1.15, n: .06, az: 5, el: 9, disc: 1 },
  { s: 4800, top: 0x4793c4, mid: 0xfad49a, low: 0xffecb9, fog: 0xf6dcae, sun: 0xffcf8e, si: 3.2, sky: 0xdfeaf2, gnd: 0xb89f66, hi: 1.25, n: 0, az: 3, el: 12, disc: 1 },
];

/* A surface that faces away from the sun gets none of its light, so there is no need to look up its shadow. */
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap', '( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) ? getShadow( directionalShadowMap');

export async function createDrive(canvas, { base = './', reduced = false, lite = false, start = 70 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: !!window.__keep, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = .98;

  /* lettering on the road signs needs its fonts first */
  const face = (n, f) => { const x = new FontFace(n, `url(${base}drive/fonts/${f})`); document.fonts.add(x); return x.load(); };
  const image = src => new Promise(res => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 1024; c.height = 576; c.getContext('2d').drawImage(i, 0, 0, 1024, 576); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }; i.onerror = () => res(null); i.src = src; });
  const wait = (p, ms) => Promise.race([Promise.allSettled(p), new Promise(r => setTimeout(r, ms, []))]);
  const pics = [image(base + 'assets/projects/gapfinder.jpg'), image(base + 'assets/projects/pointsmax.jpg')];
  await wait([face('Sign Devanagari', 'sign-devanagari.woff2'), face('Sign Kannada', 'sign-kannada.woff2'), document.fonts.load('800 40px Overpass'), document.fonts.load('600 40px Overpass'), document.fonts.load('900 40px Overpass'), ...pics], 3500);
  const pause = () => new Promise(r => setTimeout(r)); // lets the page move between the larger pieces of work
  const got = await Promise.race([Promise.all(pics), new Promise(r => setTimeout(r, 50, [null, null]))]);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 60, 430);
  const camera = new THREE.PerspectiveCamera(34, 1, .5, 1500);

  /* reflections for the paintwork: a plain sky above, warm ground below */
  const pm = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){vec3 d=normalize(p);float h=d.y;vec3 c=h>0.?mix(vec3(1.35,1.28,1.15),vec3(.3,.48,.78),pow(h,.45)):mix(vec3(.52,.47,.4),vec3(.2,.19,.18),pow(-h,.4));c+=vec3(1.8)*smoothstep(.93,.99,dot(d,normalize(vec3(.5,.6,.6))));gl_FragColor=vec4(c,1.);}' })));
  const env = pm.fromScene(envScene, .015).texture; pm.dispose(); await pause();

  /* sky dome */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, haze: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, sunC: { value: new THREE.Color() }, disc: { value: 0 }, stars: { value: 0 }, t: { value: 0 } },
    vertexShader: 'varying vec3 p; void main(){ p=position; vec4 q=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=q.xyww; }',
    fragmentShader: `varying vec3 p; uniform vec3 top,mid,low,haze,sun,sunC; uniform float disc,stars,t;
      float h31(vec3 q){ return fract(sin(dot(q,vec3(127.1,311.7,74.7)))*43758.5453); }
      void main(){ vec3 d=normalize(p); float h=max(d.y,0.);
        vec3 c=mix(haze,low,smoothstep(-.004,.028,d.y)); c=mix(c,mid,smoothstep(.02,.1,h)); c=mix(c,top,smoothstep(.045,.36,h));
        float a=max(dot(d,sun),0.);
        c+=sunC*(pow(a,7.)*.2+pow(a,60.)*.3)*disc*smoothstep(-.03,.05,d.y);
        c=mix(c,mix(sunC,vec3(1.,.98,.9),.72),smoothstep(.99905,.99935,a)*smoothstep(.3,.6,disc));
        if(stars>.01){ vec3 g=floor(d*170.); float r=h31(g); vec3 f=fract(d*170.)-.5; float tw=.65+.35*sin(t*1.7+r*90.);
          c+=vec3(.9,.95,1.)*step(.9925,r)*smoothstep(.32,.0,length(f))*stars*tw*smoothstep(.03,.25,d.y)*(.4+r*.6);
          vec3 m=normalize(vec3(-.52,.36,.62)); float q=dot(d,m); vec3 m2=normalize(vec3(-.505,.372,.62)); float moon=smoothstep(.99962,.99972,q)*(1.-smoothstep(.99948,.99962,dot(d,m2)));
          c+=vec3(1.,.96,.84)*moon*stars+vec3(.5,.6,.7)*pow(max(q,0.),900.)*.12*stars; }
        gl_FragColor=vec4(c,1.); #include <colorspace_fragment>
      }`.replace('; #include', ';\n#include').replace('fragment>\n', 'fragment>\n'),
  }));
  sky.renderOrder = 10; sky.frustumCulled = false; scene.add(sky); // after everything solid, so that only the sky you can see is painted

  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(lite ? 1024 : 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; sun.shadow.radius = 3;
  const sc = sun.shadow.camera; sc.near = 1; sc.far = 260;
  scene.add(sun, sun.target, hemi);

  /* a few far clouds that travel with the sky */
  const puffMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8, fog: false, depthWrite: false }), puffPre = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, fog: false });
  const puffs = new THREE.Group(); scene.add(puffs);
  [[-62, 92, 1.5], [-34, 150, 1], [-12, 118, .8], [17, 165, 1.25], [41, 100, 1.05], [70, 140, 1.4], [105, 110, 1.2], [150, 130, 1.3], [-105, 120, 1.2], [-150, 150, 1.1]].forEach(([deg, y, k], i) => {
    const m = new THREE.Mesh(cloudGeometry(i), puffMat), pre = new THREE.Mesh(m.geometry, puffPre), q = deg * Math.PI / 180; m.renderOrder = -4; pre.renderOrder = -5; m.add(pre); m.position.set(Math.sin(q) * 720, y, Math.cos(q) * 720); m.scale.set(6.4 * k, 4 * k, 6.4 * k); m.lookAt(0, y, 0); puffs.add(m);
  });
  await pause(); const world = buildWorld({ lite, images: { gapfinder: got[0], pointsmax: got[1] } });
  const sapling = new THREE.InstancedMesh(BOX, world.leaf, 1); scene.add(sapling); // only for getting the road ready, below
  scene.add(world.root); await pause();
  const car = buildCar({ env }); scene.add(car.group); await pause();
  const planeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .08, envMap: env, envMapIntensity: .55 });
  const nameTex = canvasTexture(1024, 128, g => { g.fillStyle = '#23272c'; g.font = '800 84px Overpass, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('THE LONG WAY ROUND', 512, 70); });
  const plane = buildPlane(planeMat, null, nameTex); scene.add(plane.group); await pause();
  const navL = [[14.9, 0xff2a18], [-14.9, 0x33ff88], [0, 0xffffff]].map(([x, c]) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(x, x ? 5.95 : 11, x ? .6 : -15.4); m.scale.setScalar(2.4); plane.group.add(m); return m; });

  let W = 1, H = 1, ratio = 1, shift = { x: 0, y: 0, zoom: 1 }, shiftNow = { x: 0, y: 0, zoom: 1 };
  function resize(w, h, dpr) {
    W = w; H = h; ratio = dpr; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    camera.aspect = w / h; world.glowMat.uniforms.px.value = h * dpr * .62;
  }

  const view = {}, c1 = new THREE.Color(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), sunDir = new THREE.Vector3();
  const mix = (o, k, a, b, t) => o.set(a[k]).lerp(c1.set(b[k]), t);
  const state = { s: start, v: 0, spin: 0, steer: 0, roll: 0, pitch: 0, brake: 0, reverse: 0, t: 0, lookK: 0 };

  function place(s, dt, t) {
    /* where the car is: on its side of the road, up the ramp, or inside the plane */
    const l = lane(s), hd = heading(s);
    const rampUp = smooth(S.load - 14.2, S.load - 8.4, s), rampDown = 1 - smooth(S.unload + 7.4, S.unload + 13.6, s);
    const alt = altitude(s), floor = plane.floor * (s < 2400 ? rampUp : rampDown);
    const p = at(s, l, alt + floor, v1);
    car.group.position.copy(p);
    const slope = (altitude(s + 2) - altitude(s - 2)) / 4;
    const rampSlope = s < 2400 ? (smooth(S.load - 14.2, S.load - 8.4, s + 1) - smooth(S.load - 14.2, S.load - 8.4, s - 1)) * plane.floor / 2 : -(smooth(S.unload + 7.4, S.unload + 13.6, s + 1) - smooth(S.unload + 7.4, S.unload + 13.6, s - 1)) * plane.floor / 2;
    const laneTurn = Math.atan((lane(s + 1) - lane(s - 1)) / 2);
    car.group.rotation.set(-Math.atan(slope + rampSlope), hd - laneTurn, 0, 'YXZ');
    car.body.visible = !(s > S.load + 40 && s < S.unload - 30);
    car.setPlate(s > 2400);

    /* the plane waits, carries the car across, then stays where it landed */
    const ps = clamp(s, S.load, S.unload), pa = altitude(ps), psl = (altitude(ps + 3) - altitude(ps - 3)) / 6;
    plane.group.visible = s > 1450 && s < 3420;
    if (plane.group.visible) {
      const air = smooth(2, 26, pa);
      plane.group.position.copy(at(ps, 0, pa + (reduced ? 0 : Math.sin(t * .9) * .35 * air)));
      plane.group.rotation.set(-Math.atan(psl * .5) - .045 * smooth(S.lift - 30, S.lift + 40, ps) * (1 - smooth(2100, 2300, ps)), heading(ps), (bend(ps) * 26 + (reduced ? 0 : Math.sin(t * .63) * .018)) * air, 'YXZ');
      const back = 1 - smooth(S.load + 1, S.load + 24, s), nose = smooth(S.unload - 34, S.unload - 5, s);
      plane.ramp.rotation.x = lerp(.62, -.285, back); plane.front.rotation.x = lerp(-1.5, .285, nose); plane.front.visible = nose > .02;
      plane.belly.rotation.x = -.42 * back; plane.belly.scale.x = lerp(1, .3, back); plane.belly.visible = back < .9;
      plane.visor.rotation.x = -1.28 * nose;
      plane.gear.visible = pa < 14; plane.gear.position.y = smooth(3, 14, pa) * 1.4;
      const power = smooth(S.load - 60, S.load + 30, s) * (1 - smooth(S.unload - 2, S.unload + 60, s));
      plane.props.forEach((m, i) => { m.rotation.z += dt * (2 + power * 34) * (power > .01 ? 1 : 0); });
      plane.disc.opacity = power * .16;
      const n = world.night.value; navL.forEach((m, i) => { m.material.opacity = (i === 2 ? (Math.sin(t * 5) > .6 ? 1 : .1) : .9) * clamp(.25 + n); });
    }
    return { p, hd };
  }

  /* ---------- getting the road ready ----------
   * The first time the graphics card meets a shader, a picture or a shape it stops to take it in, and the
   * reader feels that as a hitch in the scrolling. So the whole road is built, its shaders are compiled and
   * everything on it is drawn once out of sight, a small piece at a time, before the car gets there. */
  const READY = 1, scout = new THREE.PerspectiveCamera(); scout.layers.set(READY);
  [sun, hemi, car.beam].forEach(l => l.layers.enable(READY)); // the same lights, or the shaders would be different ones
  /* All shadows share one material, and three.js looks again at which shader that needs only when it passes from
   * planted things to built ones. With a sapling in front of each new kind of thing, every one of those gets its turn. */
  sapling.layers.set(READY); sapling.castShadow = true; sapling.frustumCulled = false; sapling.setColorAt(0, new THREE.Color());
  function firstDraw(things, shadows) { // into one pixel, which the next real frame paints over
    const undo = [], set = (o, key, v) => { undo.push([o, key, o[key]]); o[key] = v; };
    things.forEach(o => { o.layers.enable(READY); set(o, 'frustumCulled', false); for (let q = o; q; q = q.parent) set(q, 'visible', true); });
    renderer.shadowMap.autoUpdate = shadows; renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true); sight.whole = true;
    renderer.render(scene, scout);
    renderer.setScissorTest(false); renderer.shadowMap.autoUpdate = true; sight.whole = false;
    undo.reverse().forEach(([o, key, v]) => { o[key] = v; }); things.forEach(o => o.layers.disable(READY));
  }
  const WAIT = 1, gl = renderer.getContext(); // WAIT: nothing to do for now, the browser or the graphics card is busy
  function* caughtUp() { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); while (!gl.isContextLost() && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED) yield WAIT; gl.deleteSync(f); }
  function* readying() {
    while (world.buildSome(state.s)) yield;
    const things = [], seen = new Set(), fresh = q => !seen.has(q) && !!seen.add(q), made = o => [o.material].flat(), shape = o => `${!!o.isInstancedMesh} ${made(o).map(m => m.side + ' ' + !!m.map)}`, spare = new THREE.WebGLRenderTarget(1, 1);
    scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isSprite) && o !== sapling) things.push(o); });
    for (const o of things) if (fresh(o.material)) { renderer.compile(o, camera, scene); yield; } // the browser compiles these side by side, off the page's own thread
    /* three.js only asks for the shaders that draw shadows when the first shadow falls, and then waits for them. Asking now, in the same terms, avoids that wait. */
    for (const o of things) if (o.castShadow && fresh('shadow ' + shape(o))) {
      const { material } = o, { fog } = scene; o.material = made(o).map(m => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.map || null, side: [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide][m.side] }));
      scene.fog = null; renderer.setRenderTarget(spare); renderer.compile(o, camera, scene); renderer.setRenderTarget(null); scene.fog = fog; o.material = material; yield;
    }
    while (!renderer.info.programs.every(p => p.isReady())) yield WAIT;
    yield* caughtUp(); // or the first question to the card has to wait for everything asked before
    let some = [], bytes = 0, looks = 0; // looks: a new material on a new kind of shape, which the card needs a moment for
    for (const o of things) {
      if (!fresh(o.geometry) && o.isSprite) continue;
      const kind = `${!!o.isInstancedMesh} ${Object.keys(o.geometry.attributes)}`;
      if (o.castShadow && fresh(shape(o))) { made(o).forEach(m => fresh(m.uuid + kind)); firstDraw([o], true); yield; yield* caughtUp(); continue; }
      some.push(o); made(o).forEach(m => { if (fresh(m.uuid + kind)) looks++; }); Object.values(o.geometry.attributes).forEach(q => { if (fresh(q)) bytes += q.array.byteLength; }); made(o).forEach(m => { if (m.map && fresh(m.map)) bytes += m.map.image.width * m.map.image.height * 4; });
      if (bytes > 3e6 || looks >= (gentle ? 1 : 8)) { firstDraw(some, false); some = []; bytes = looks = 0; yield; yield* caughtUp(); }
    }
    firstDraw(some, false); yield* caughtUp(); sapling.removeFromParent();
  }
  let work = readying(), gentle = false;
  function prepare(ms, s = state.s, moving = true) { // s: where the car will be, to begin with what is around it. Smaller pieces while the page is moving
    state.s = s; gentle = moving;
    for (const until = performance.now() + ms; work && performance.now() < until;) { const { value, done } = work.next(); if (done) work = null; if (value === WAIT) break; }
    return !!work;
  }

  /** Draw one frame: s is the car's place on the road, dt the time since the last frame. */
  function frame(s, dt, t) {
    const v = dt > 0 ? (s - state.s) / dt : 0, acc = dt > 0 ? (v - state.v) / dt : 0; state.s = s; state.t = t;
    const ease = (cur, to, rate) => cur + (to - cur) * (1 - Math.exp(-rate * dt));
    state.v = ease(state.v, v, 14);
    if (work) prepare(4);
    world.buildNear(s);
    const { p, hd } = place(s, dt, t);

    /* the car leans, squats, dives and steers like a car */
    const ground = 1 - smooth(S.load - 4, S.load + 2, s) * (1 - smooth(S.unload - 2, S.unload + 4, s));
    const speed = clamp(state.v, -60, 60), k = bend(s + clamp(speed * .12, -6, 6));
    const laneK = (lane(s + 5) - lane(s)) / 5;
    state.steer = ease(state.steer, clamp(k * 26 - laneK * 1.2, -.55, .55) * ground, 9);
    state.roll = ease(state.roll, clamp(k * Math.abs(speed) * .16, -.055, .055) * ground, 6);
    state.pitch = ease(state.pitch, clamp(-acc * .0009, -.03, .03) * ground, 5);
    state.brake = ease(state.brake, (v < 26 && acc < -18 && v > .4) || (Math.abs(v) < .25 && s > 90) ? 1 : 0, 10);
    state.reverse = ease(state.reverse, v < -1.5 ? 1 : 0, 10);
    car.tilt.rotation.set(state.pitch, 0, state.roll);
    const bump = reduced ? 0 : (Math.sin(s * 1.9) * .006 + Math.sin(s * .73) * .008) * clamp(Math.abs(speed) / 10) + Math.sin(t * 38) * .0012 * ground;
    car.tilt.position.y = bump;
    state.spin += (ground > .5 ? v * dt : 0) / car.wheelRadius;
    car.wheels.forEach(w => { w.spin.rotation.x = state.spin * w.side; w.holder.rotation.y = w.front ? state.steer : 0; });

    /* time of day */
    const [a, b, q] = keyAt(DAY, s), n = lerp(a.n, b.n, q), u = sky.material.uniforms;
    mix(u.top.value, 'top', a, b, q); mix(u.mid.value, 'mid', a, b, q); mix(u.low.value, 'low', a, b, q); mix(u.sunC.value, 'sun', a, b, q);
    u.disc.value = lerp(a.disc, b.disc, q); u.stars.value = smooth(.6, 1, n); u.t.value = t;
    mix(scene.fog.color, 'fog', a, b, q); u.haze.value.copy(scene.fog.color);
    const high = smooth(10, 70, altitude(s)); scene.fog.near = lerp(lerp(70, 46, n), 120, high); scene.fog.far = lerp(lerp(470, 330, n), 900, high);
    mix(sun.color, 'sun', a, b, q); sun.intensity = lerp(a.si, b.si, q) * 1.35;
    mix(hemi.color, 'sky', a, b, q); mix(hemi.groundColor, 'gnd', a, b, q); hemi.intensity = lerp(a.hi, b.hi, q) * lerp(1.95, 1.25, n);
    const az = lerp(a.az, b.az, q) * Math.PI / 180, el = lerp(a.el, b.el, q) * Math.PI / 180, sh = heading(clamp(s + 40, -100, 4700));
    // the sun hangs over the road ahead, a little to one side
    sunDir.set(Math.sin(sh - az) * Math.cos(el), Math.sin(el), Math.cos(sh - az) * Math.cos(el)); u.sun.value.copy(sunDir);
    const lift = Math.max(sunDir.y, .34); // low suns still have to light the scene from above
    const reach = lerp(lite ? 34 : 48, 60, high); sc.left = sc.bottom = -reach; sc.right = sc.top = reach; sc.updateProjectionMatrix();
    v2.copy(p).addScaledVector(v1.set(Math.sin(hd), 0, Math.cos(hd)), 14);
    const tx = reach * 2 / sun.shadow.mapSize.x; v2.x = Math.round(v2.x / tx) * tx; v2.z = Math.round(v2.z / tx) * tx; // keeps shadow edges still while driving
    sun.target.position.copy(v2); sun.position.set(v2.x + sunDir.x * 120, v2.y + lift * 120, v2.z + sunDir.z * 120);
    car.setLights(smooth(.2, .7, n) * ground, state.brake * ground, state.reverse * ground);
    car.paint.envMapIntensity = lerp(.75, .22, n); planeMat.envMapIntensity = lerp(.55, .2, n); car.contact.visible = ground > .5;

    /* camera: a smoothed heading, so corners swing the view gently */
    viewAt(s, view);
    const aim = aimAt(s);
    Object.keys(shiftNow).forEach(key => { shiftNow[key] = dt > 0 ? ease(shiftNow[key], shift[key], 3.2) : shift[key]; });
    const tall = clamp((1.15 - W / H) / .65); // 0 on wide windows, 1 on phones, which turn to face India Gate
    const breathe = reduced ? 0 : 1, ca2 = (180 - lerp(view.az, 183, tall * smooth(95, 135, s) * (1 - smooth(215, 285, s)))) * Math.PI / 180 + aim + breathe * Math.sin(t * .17) * .02, cel = view.el * Math.PI / 180 + breathe * Math.sin(t * .23) * .006;
    const r = view.r * lerp(1, PHONE_REACH + .5 * smooth(1800, 1900, s) * (1 - smooth(3060, 3160, s)), tall) * shiftNow.zoom; // room for the wings
    const cx = Math.sin(ca2 + Math.PI), cz = Math.cos(ca2 + Math.PI), look = v2.copy(car.group.position).addScaledVector(v1.set(Math.sin(aim), 0, Math.cos(aim)), view.ahead * lerp(1, .42, tall));
    look.y += view.up + 2.2 * smooth(S.load - 50, S.load + 10, s) * (1 - smooth(S.unload - 10, S.unload + 50, s)); // a little higher for the plane
    camera.position.set(p.x + cx * Math.cos(cel) * r, Math.max(1.2, car.group.position.y + 1 + Math.sin(cel) * r), p.z + cz * Math.cos(cel) * r);
    camera.position.x = car.group.position.x + cx * Math.cos(cel) * r; camera.position.z = car.group.position.z + cz * Math.cos(cel) * r;
    camera.lookAt(look);
    camera.setViewOffset(W, H, -shiftNow.x * W, -shiftNow.y * H, W, H);
    camera.updateProjectionMatrix();
    sky.position.copy(camera.position);
    puffs.position.set(camera.position.x, camera.position.y * .7, camera.position.z); puffs.rotation.y = heading(clamp(s, 0, 4700)) * .85 + t * .0012;
    puffMat.opacity = .62 * (1 - smooth(.3, .85, n)) * (1 - high * .6); puffs.visible = puffMat.opacity > .01;
    puffMat.color.copy(u.low.value).lerp(c1.setHex(0xffffff), lerp(.75, .1, smooth(0, .5, n)));

    world.cloudTint.copy(u.low.value).lerp(c1.setHex(0xffffff), .25);
    world.update(s, t, n, s);
    if (altitude(s) > 5) world.seaColor.setHex(0x2a6b8c).lerp(c1.setHex(0x12304a), smooth(.4, .95, n));
    renderer.render(scene, camera);
    return v;
  }

  return {
    frame, resize, renderer, state, scene, camera, world,
    /** Slide the picture sideways or up so the car stays clear of the text. Fractions of the screen. */
    setShift(x, y = 0, zoom = 1) { shift = { x, y, zoom }; },
    snap() { shiftNow = { ...shift }; },
    setSigns: l => world.setSigns(l),
    /** Get more of the road ready, for about this many milliseconds. False once all of it is. */
    prepare,
    dispose() { renderer.dispose(); },
  };
}
