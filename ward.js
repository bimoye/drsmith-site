/* The ward: a field of sick little websites behind the first screen. They lie toppled and scrambled until your pointer
   passes, then they stand up, straighten out and light up. Left alone, they slowly get sick again. */
import {
  AmbientLight, BoxGeometry, Color, DirectionalLight, Fog, InstancedBufferAttribute, InstancedMesh, Mesh, MeshStandardMaterial,
  Object3D, PerspectiveCamera, Plane, PlaneGeometry, Raycaster, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const box = document.getElementById('ward');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 48rem)').matches;

// colours come from the page's own tokens
const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
const tone = (name) => {
  dot.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); dot.fillRect(0, 0, 1, 1);
  const [r, g, b] = dot.getImageData(0, 0, 1, 1).data; return new Color().setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
};

function start() {
  let renderer;
  try { renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch { return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.domElement.setAttribute('aria-hidden', 'true');
  box.append(renderer.domElement);

  const ground = tone('--ward-ground');
  const scene = new Scene(); scene.background = ground; scene.fog = new Fog(ground, 7, 19);
  const camera = new PerspectiveCamera(38, 1, 0.1, 60);
  scene.add(new AmbientLight(tone('--ward-sky'), 1.15));
  const key = new DirectionalLight(tone('--ward-key'), 2.1); key.position.set(-4, 7, 6); scene.add(key);
  const rim = new DirectionalLight(tone('--color-mark'), 0.8); rim.position.set(5, 3, -6); scene.add(rim);
  const floor = new Mesh(new PlaneGeometry(90, 90), new MeshStandardMaterial({ color: tone('--ward-floor'), roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);

  const gapX = small ? 0.92 : 0.98, gapZ = 1.02, cols = small ? 13 : 30, rows = small ? 17 : 19, n = cols * rows;
  const geo = new BoxGeometry(0.66, 0.9, 0.045); geo.translate(0, 0.45, 0);
  const heal = new Float32Array(n), vel = new Float32Array(n), seed = new Float32Array(n), want = new Float32Array(n);
  const spot = Array.from({ length: n });
  const mat = new MeshStandardMaterial({ color: tone('--ward-sick'), roughness: 0.55, metalness: 0.02 });
  const uni = { uPage: { value: tone('--ward-page') }, uMint: { value: tone('--color-mark') }, uInk: { value: tone('--ward-ink') }, uDim: { value: tone('--ward-dim') } };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aHeal; attribute float aSeed; varying float vHeal; varying float vSeed; varying vec2 vPage; varying float vFront;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vHeal = clamp(aHeal, 0.0, 1.0); vSeed = aSeed; vPage = vec2(position.x / 0.66 + 0.5, position.y / 0.9); vFront = step(0.5, normal.z);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 uPage, uMint, uInk, uDim; varying float vHeal; varying float vSeed; varying vec2 vPage; varying float vFront;
      float hash(float x) { return fract(sin(x * 127.1 + vSeed * 311.7) * 43758.5453); }
      float bar(vec2 p, vec2 c, vec2 h, float r) { vec2 q = abs((p - c) * vec2(0.66, 0.9)) - h * vec2(0.66, 0.9) + r; return 1.0 - smoothstep(-0.004, 0.006, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 glow = vec3(0.0);
      if (vFront > 0.5) {
        float sick = 1.0 - vHeal;
        vec2 p = vPage;
        // a sick page is torn into strips that slide out of line
        p.x += sick * (hash(floor(p.y * 9.0)) - 0.5) * 0.34;
        vec3 page = mix(diffuseColor.rgb, uPage, vHeal), ink = mix(uDim, uInk, vHeal), hi = mix(uDim, uMint, vHeal);
        float flip = step(0.5, hash(2.0)), two = step(0.6, hash(3.0));
        vec3 c = page;
        c = mix(c, hi, bar(p, vec2(0.5, 0.94), vec2(0.5, 0.06), 0.0));
        c = mix(c, ink, bar(p, vec2(0.34, 0.8), vec2(0.24, 0.028), 0.008));
        c = mix(c, ink, bar(p, vec2(0.28, 0.725), vec2(0.18, 0.028), 0.008));
        c = mix(c, hi, bar(p, vec2(0.22, 0.63), vec2(0.12, 0.034), 0.03));
        c = mix(c, mix(uDim, uMint * 0.55 + uPage * 0.3, vHeal), bar(p, vec2(mix(0.5, 0.72, two), 0.42), vec2(mix(0.4, 0.18, two), 0.12), 0.02));
        c = mix(c, ink, two * bar(p, vec2(0.27, 0.48), vec2(0.17, 0.016), 0.006));
        c = mix(c, ink, two * bar(p, vec2(0.25, 0.42), vec2(0.15, 0.016), 0.006));
        c = mix(c, ink, two * bar(p, vec2(0.27, 0.36), vec2(0.17, 0.016), 0.006));
        for (int i = 0; i < 3; i++) c = mix(c, mix(uDim, uInk, vHeal * 0.75), bar(p, vec2(0.2 + 0.3 * float(i), 0.16), vec2(0.12, 0.075), 0.02));
        c = mix(c, page, sick * step(0.62, hash(floor(p.y * 9.0) + 20.0)) * 0.85); // missing pieces
        diffuseColor.rgb = c;
        glow = c * vHeal * 0.16;
      }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += glow;');
  };
  const mesh = new InstancedMesh(geo, mat, n); mesh.frustumCulled = false;
  const rnd = (a, b) => a + Math.random() * (b - a);
  for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
    const flat = Math.random() < 0.55, way = Math.random() < 0.5 ? -1 : 1;
    spot[i] = { x: (c - (cols - 1) / 2) * gapX + (r % 2) * gapX * 0.5 + rnd(-0.12, 0.12), z: 3.2 - r * gapZ + rnd(-0.12, 0.12), rx: flat ? rnd(-1.45, -1.05) : rnd(-0.75, -0.2), ry: rnd(-0.7, 0.7), rz: flat ? rnd(-0.2, 0.2) : way * rnd(0.12, 0.42), lean: rnd(-0.1, 0.1), s: rnd(0.9, 1.1) };
    seed[i] = Math.random();
  }
  const aHeal = new InstancedBufferAttribute(heal, 1); aHeal.setUsage(35048);
  geo.setAttribute('aHeal', aHeal); geo.setAttribute('aSeed', new InstancedBufferAttribute(seed, 1));
  scene.add(mesh);

  const ray = new Raycaster(), ndc = new Vector2(), plane = new Plane(new Vector3(0, 1, 0), -0.35), hit = new Vector3();
  const look = new Vector2(), lookTo = new Vector2(), at = { x: 1.6, z: -1.5, tx: 1.6, tz: -1.5, last: -1e9 }, pose = new Object3D(), base = new Vector3();
  let moving = !calm, seen = true, raf = 0, last = 0, time = 0;

  function point(e) {
    const b = renderer.domElement.getBoundingClientRect();
    if (e.clientY > b.bottom || e.clientY < b.top) return;
    ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2); lookTo.copy(ndc);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(plane, hit) && hit.z > -18) { at.tx = hit.x; at.tz = hit.z; at.last = performance.now(); }
  }
  // a finger that turns out to be scrolling is cancelled by the browser before this fires
  let press = 0; const drop = () => clearTimeout(press);
  addEventListener('pointermove', point, { passive: true }); addEventListener('pointercancel', drop); addEventListener('pointerdown', (e) => { drop(); if (e.pointerType === 'touch') press = setTimeout(() => point(e), 130); else point(e); }, { passive: true });

  function step(dt, now) {
    if (now - at.last > 2600) { at.tx = Math.sin(time * 0.33) * (small ? 2 : 5.2); at.tz = (small ? -5 : -2.2) + Math.cos(time * 0.47) * (small ? 2 : 2.6); } // a slow round when nobody is visiting
    const e = Math.min(1, dt * 7); at.x += (at.tx - at.x) * e; at.z += (at.tz - at.z) * e;
    const R = small ? 1.7 : 2.3;
    for (let i = 0; i < n; i++) {
      const s = spot[i], d = Math.hypot(s.x - at.x, (s.z - at.z) * 0.85), near = Math.max(0, 1 - d / R);
      want[i] = Math.max(want[i] - dt * 0.16, Math.min(1, near * 2.4));
      vel[i] += ((want[i] - heal[i]) * 62 - vel[i] * 9.5) * dt; heal[i] += vel[i] * dt;
    }
  }
  function place() {
    for (let i = 0; i < n; i++) {
      const s = spot[i], h = heal[i], k = 1 - h;
      pose.position.set(s.x, 0.02 + Math.max(0, h) * 0.03, s.z); pose.rotation.set(s.rx * k - 0.06 * h, s.ry * k + s.lean * h, s.rz * k); pose.scale.setScalar(s.s);
      pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true; aHeal.needsUpdate = true;
    camera.position.set(base.x + look.x * 0.5, base.y + look.y * 0.2, base.z); camera.lookAt(look.x * 0.25, 0.1, -2.2);
    renderer.render(scene, camera);
  }
  function frame(now) {
    raf = 0; const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60); last = now; time += dt;
    const e = Math.min(1, dt * 2.4); look.x += (lookTo.x - look.x) * e; look.y += (lookTo.y - look.y) * e;
    for (let k = 0; k < 2; k++) step(dt / 2, now);
    place(); wake();
  }
  function wake() { if (moving && seen && !document.hidden && !raf) raf = requestAnimationFrame(frame); }
  function still() { // a calm picture: one healthy patch, everything at rest
    for (let i = 0; i < n; i++) { const s = spot[i]; heal[i] = want[i] = Math.min(1, Math.max(0, 1 - Math.hypot(s.x - (small ? 0.4 : 2.6), s.z + 2.4) / 2.6) * 2.4); vel[i] = 0; }
    look.set(0, 0); place();
  }
  function fit() {
    const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 52 : 38; base.set(0, w < h ? 4.6 : 4.1, w < h ? 6.4 : 6.2); camera.updateProjectionMatrix();
    if (moving) place(); else still();
  }
  new ResizeObserver(fit).observe(box);
  new IntersectionObserver(([x]) => { seen = x.isIntersecting; last = 0; wake(); }).observe(box);
  document.addEventListener('visibilitychange', () => { last = 0; wake(); });
  fit(); box.classList.add('is-live'); wake();

  const buttons = document.querySelectorAll('[data-ward]');
  const mark = () => buttons.forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.ward === 'live') === moving)));
  buttons.forEach((b) => b.addEventListener('click', () => { moving = b.dataset.ward === 'live'; mark(); if (moving) { last = 0; wake(); } else { cancelAnimationFrame(raf); raf = 0; still(); } }));
  document.querySelector('.feel').hidden = false; mark();
}
if (box) start();
