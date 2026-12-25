/* Engine: helpers, instanced drawing, sound, input, floppy bodies, brawling rules. */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const $ = id => document.getElementById(id);
const VOID = -1e6;
const PAL = { tom: 0xf0432c, vio: 0x6c4be6, yel: 0xffc52e, cream: 0xfff1d6, ink: 0x2a1836, teal: 0x14808a, mint: 0x5fd0a5, pink: 0xff8fb0, steel: 0x8b93a8, dark: 0x3b3050, brick: 0xc65a3a, wood: 0xb9793f };

/* ---------- player settings ---------- */
const SET = { sfx: 1, mus: .8, look: 1, shake: 1, gfx: 0 }; try { const s = JSON.parse(localStorage.getItem('rr-set') || '{}'); for (const k in SET) if (typeof s[k] === 'number' && isFinite(s[k])) SET[k] = s[k]; } catch (e) { }
const saveSet = () => { try { localStorage.setItem('rr-set', JSON.stringify(SET)); } catch (e) { } };

/* ---------- drawing: every shape is an instance of a few simple meshes ---------- */
class Batch {
  constructor(scene, geo, cap, mat, shadow) {
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.castShadow = m.receiveShadow = shadow; m.count = 0;
    this.cap = cap; this.n = 0; this.M = m.instanceMatrix.array; this.C = m.instanceColor.array; scene.add(m);
  }
  end() {
    const m = this.mesh; m.count = this.n; m.visible = this.n > 0; if (!this.n) return;
    m.instanceMatrix.updateRange.count = this.n * 16; m.instanceColor.updateRange.count = this.n * 3;
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  }
}
class DrawSet {
  constructor(scene, cap) {
    const mat = new THREE.MeshPhongMaterial({ shininess: 45, specular: 0x333333 });
    const flat = new THREE.MeshPhongMaterial({ shininess: 8, specular: 0x111111, flatShading: true });
    this.S = new Batch(scene, new THREE.SphereGeometry(1, 14, 10), cap, mat, true);
    this.C = new Batch(scene, new THREE.CylinderGeometry(1, 1, 1, 12), cap, mat, true);
    this.B = new Batch(scene, new THREE.BoxGeometry(1, 1, 1), cap, flat, true);
    this.H = new Batch(scene, new THREE.SphereGeometry(1, 14, 7, 0, TAU, 0, Math.PI / 2), 600, new THREE.MeshPhongMaterial({ shininess: 60, specular: 0x444444, side: THREE.DoubleSide }), true);
    this.K = new Batch(scene, new THREE.ConeGeometry(1, 1, 9), Math.min(cap, 3000), flat, true);
    const ring = new THREE.RingGeometry(.82, 1, 28); ring.rotateX(-Math.PI / 2);
    this.R = new Batch(scene, ring, 400, new THREE.MeshBasicMaterial({ transparent: true, opacity: .95, depthWrite: false }), false);
    this.all = [this.S, this.C, this.B, this.H, this.K, this.R]; this.f = null; this.flash = 0;
  }
  begin() { for (const b of this.all) b.n = 0; this.f = null; this.flash = 0; }
  end() { for (const b of this.all) b.end(); }
  put(b, ax, ay, az, bx, by, bz, cx, cy, cz, x, y, z, col) {
    if (b.n >= b.cap) return;
    const f = this.f, M = b.M; let o = b.n * 16;
    if (f) {
      const e = f.elements, r = (i, u, v, w) => e[i] * u + e[i + 4] * v + e[i + 8] * w;
      M[o] = r(0, ax, ay, az); M[o + 1] = r(1, ax, ay, az); M[o + 2] = r(2, ax, ay, az);
      M[o + 4] = r(0, bx, by, bz); M[o + 5] = r(1, bx, by, bz); M[o + 6] = r(2, bx, by, bz);
      M[o + 8] = r(0, cx, cy, cz); M[o + 9] = r(1, cx, cy, cz); M[o + 10] = r(2, cx, cy, cz);
      M[o + 12] = r(0, x, y, z) + e[12]; M[o + 13] = r(1, x, y, z) + e[13]; M[o + 14] = r(2, x, y, z) + e[14];
    } else {
      M[o] = ax; M[o + 1] = ay; M[o + 2] = az; M[o + 4] = bx; M[o + 5] = by; M[o + 6] = bz;
      M[o + 8] = cx; M[o + 9] = cy; M[o + 10] = cz; M[o + 12] = x; M[o + 13] = y; M[o + 14] = z;
    }
    M[o + 3] = M[o + 7] = M[o + 11] = 0; M[o + 15] = 1;
    o = b.n * 3; const w = this.flash;
    b.C[o] = lerp((col >> 16 & 255) / 255, 1, w); b.C[o + 1] = lerp((col >> 8 & 255) / 255, 1, w); b.C[o + 2] = lerp((col & 255) / 255, 1, w);
    b.n++;
  }
  sph(x, y, z, r, col) { this.put(this.S, r, 0, 0, 0, r, 0, 0, 0, r, x, y, z, col); }
  ell(x, y, z, sx, sy, sz, yaw, col, b = this.S) { const s = Math.sin(yaw), c = Math.cos(yaw); this.put(b, c * sx, 0, -s * sx, 0, sy, 0, s * sz, 0, c * sz, x, y, z, col); }
  /* box: x,y,z is the middle of the bottom face */
  box(x, y, z, sx, sy, sz, yaw, col) { this.ell(x, y + sy / 2, z, sx, sy, sz, yaw, col, this.B); }
  cone(x, y, z, r, h, col) { this.put(this.K, r, 0, 0, 0, h, 0, 0, 0, r, x, y + h / 2, z, col); }
  post(x, y, z, r, h, col) { this.put(this.C, r, 0, 0, 0, h, 0, 0, 0, r, x, y + h / 2, z, col); }
  ring(x, y, z, r, col) { this.put(this.R, r, 0, 0, 0, 1, 0, 0, 0, r, x, y, z, col); }
  cyl(ax, ay, az, bx, by, bz, r, col, b = this.C, r2 = r) {
    let dx = bx - ax, dy = by - ay, dz = bz - az; const l = Math.hypot(dx, dy, dz) || 1e-5;
    const ux = dx / l, uy = dy / l, uz = dz / l;
    let px, py, pz; if (Math.abs(uy) < .99) { const h = Math.hypot(ux, uz); px = uz / h; py = 0; pz = -ux / h; } else { px = 1; py = 0; pz = 0; const d = ux; px -= ux * d; py -= uy * d; pz -= uz * d; const h = Math.hypot(px, py, pz); px /= h; py /= h; pz /= h; }
    const qx = py * uz - pz * uy, qy = pz * ux - px * uz, qz = px * uy - py * ux;
    this.put(b, px * r, py * r, pz * r, dx, dy, dz, qx * r2, qy * r2, qz * r2, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, col);
  }
  bar(ax, ay, az, bx, by, bz, w, col, t = w) { this.cyl(ax, ay, az, bx, by, bz, w, col, this.B, t); }
}

/* ---------- the shared stage ---------- */
const lockMouse = () => { try { const p = $('gl').requestPointerLock(); p && p.catch && p.catch(() => { }); } catch (e) { } };
const G = { mode: null, shake: 0, slow: 1, fx: [], words: [], time: 0, paused: false, focus: new THREE.Vector3(), span: 40 };
G.boot = () => {
  const r = G.r = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, preserveDrawingBuffer: false });
  r.setPixelRatio(Math.min(devicePixelRatio, 1.75)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  G.scene = new THREE.Scene(); G.cam = new THREE.PerspectiveCamera(42, 1, .3, 900);
  G.hemi = new THREE.HemisphereLight(0xffffff, 0x8a7a9a, .56); G.scene.add(G.hemi);
  const s = G.sun = new THREE.DirectionalLight(0xfff0d8, .52); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -.0006; s.shadow.normalBias = .03;
  G.scene.add(s, s.target);
  G.world = new THREE.Group(); G.scene.add(G.world);
  G.stat = new DrawSet(G.scene, 7000); G.d = new DrawSet(G.scene, 7000);
  G.over = $('over'); G.o = G.over.getContext('2d');
  addEventListener('resize', G.size); G.size();
};
G.size = () => {
  const w = innerWidth, h = innerHeight, p = Math.min(devicePixelRatio, 2);
  G.W = w; G.Hh = h; G.r.setSize(w, h, false); G.cam.aspect = w / h; G.cam.updateProjectionMatrix();
  G.over.width = w * p; G.over.height = h * p; G.o.setTransform(p, 0, 0, p, 0, 0);
};
G.clear = (sky, near, far) => {
  G.world.children.slice().forEach(c => { G.world.remove(c); c.geometry && c.geometry.dispose(); [].concat(c.material || []).forEach(m => { m.map && m.map.dispose(); m.dispose(); }); });
  G.stat.begin(); G.fx.length = 0; G.words.length = 0; G.shake = 0;
  G.scene.background = new THREE.Color(sky); G.scene.fog = new THREE.Fog(sky, near, far);
  G.hemi.intensity = .56; G.sun.intensity = .52; G.sun.color.set(0xfff0d8);
};
G.light = (x, y, z, span) => {
  const s = G.sun, c = s.shadow.camera, st = span * 2 / 2048 * 8; x = Math.round(x / st) * st; z = Math.round(z / st) * st;
  s.position.set(x + span * .5, y + span * 1.6, z + span * .55); s.target.position.set(x, y, z); s.target.updateMatrixWorld();
  if (G.span !== span) { G.span = span; c.left = c.bottom = -span; c.right = c.top = span; c.near = 1; c.far = span * 4; c.updateProjectionMatrix(); }
};
const _v = new THREE.Vector3();
G.project = (x, y, z) => { _v.set(x, y, z).project(G.cam); return _v.z > 1 ? null : { x: (_v.x + 1) / 2 * G.W, y: (1 - _v.y) / 2 * G.Hh }; };
G.look = (px, py, pz, tx, ty, tz) => { const k = G.shake * SET.shake; G.cam.position.set(px + rnd(-k, k), py + rnd(-k, k), pz + rnd(-k, k)); G.cam.lookAt(tx, ty, tz); };

/* ---------- effects ---------- */
const FX = {
  add(x, y, z, vx, vy, vz, r, col, life, kind = 0) { if (G.fx.length < 700) G.fx.push({ x, y, z, vx, vy, vz, r, col, life, max: life, kind }); },
  puff(x, y, z, n, col, sp = 3, r = .25) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU); this.add(x, y, z, Math.cos(a) * rnd(0, sp), rnd(.2, 1) * sp, Math.sin(a) * rnd(0, sp), rnd(.5, 1) * r, col, rnd(.35, .9)); } },
  stars(x, y, z, n = 5) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU); this.add(x, y, z, Math.cos(a) * rnd(2, 5), rnd(2, 6), Math.sin(a) * rnd(2, 5), .12, pick([PAL.yel, 0xffffff]), rnd(.3, .6), 1); } },
  boom(x, y, z, r) { this.puff(x, y + .4, z, 16, 0xffe08a, r * 3, .5); this.puff(x, y + .4, z, 12, 0x6b5b74, r * 2, .7); this.stars(x, y + .5, z, 8); this.add(x, y + .15, z, 0, 0, 0, r * 1.4, 0xffffff, .3, 2); shake(.35); snd.boom(); },
  splash(x, y, z) { this.puff(x, y, z, 16, 0xe9ffff, 7, .35); this.add(x, y + .1, z, 0, 0, 0, 4, 0xffffff, .7, 2); snd.splash(); },
  word(x, y, z, t, col = '#ffc52e', size = 26) { if (G.words.length < 26 && !G.words.some(w => w.life > .45 && Math.hypot(w.x - x, w.z - z) < 2.2)) G.words.push({ x, y, z, t, col, size, life: .8, rot: rnd(-.25, .25) }); },
  step(dt) {
    const g = G.fx; for (let i = g.length; i--;) { const p = g[i]; p.life -= dt; if (p.life <= 0) { g[i] = g[g.length - 1]; g.pop(); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.kind === 0) { p.vy -= 5 * dt; p.vx *= .96; p.vz *= .96; } else if (p.kind === 1) p.vy -= 16 * dt; }
    for (let i = G.words.length; i--;) { const w = G.words[i]; w.life -= dt; w.y += dt * 1.6; if (w.life <= 0) G.words.splice(i, 1); }
    G.shake = Math.max(0, G.shake - dt * 1.4) * .93;
  },
  draw(d) {
    for (const p of G.fx) { const k = p.life / p.max; if (p.kind === 2) d.ring(p.x, p.y, p.z, p.r * (1.15 - k), p.col); else if (p.kind === 1) d.box(p.x, p.y, p.z, p.r * 1.6, p.r * 1.6, p.r * 1.6, p.life * 14, p.col); else d.sph(p.x, p.y, p.z, p.r * Math.min(1, k * 1.8), p.col); }
  },
  drawWords() {
    const o = G.o; o.textAlign = 'center'; o.lineJoin = 'round';
    for (const w of G.words) { const p = G.project(w.x, w.y, w.z); if (!p) continue; const k = w.life / .8, s = w.size * (k > .8 ? 1 + (1 - k) * 2 : 1.4) * Math.min(1, k * 3); o.save(); o.translate(p.x, p.y); o.rotate(w.rot); o.font = `${s}px "Dela Gothic One",sans-serif`; o.lineWidth = s * .28; o.strokeStyle = '#2a1836'; o.strokeText(w.t, 0, 0); o.fillStyle = w.col; o.fillText(w.t, 0, 0); o.restore(); }
  }
};
const shake = k => { G.shake = Math.min(.8, G.shake + k); };

/* ---------- sound, all synthesised ---------- */
const snd = {
  on: true, music: true, last: {},
  init() { if (this.a) { this.a.resume && this.a.resume(); return; } try { const a = this.a = new (window.AudioContext || webkitAudioContext)(); this.m = a.createGain(); this.mm = a.createGain(); this.vol(); const c = a.createDynamicsCompressor(); this.m.connect(c); this.mm.connect(c); c.connect(a.destination); const b = this.nb = a.createBuffer(1, a.sampleRate, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.next = a.currentTime + .1; this.beat = 0; } catch (e) { this.a = null; } },
  vol() { this.on = SET.sfx > 0; this.music = SET.mus > 0; if (this.m) { this.m.gain.value = .5 * SET.sfx; this.mm.gain.value = .62 * SET.mus; } },
  gate(k, gap) { if (!this.a || !this.on) return false; const t = this.a.currentTime; if (t - (this.last[k] || 0) < gap) return false; this.last[k] = t; return true; },
  tone(type, f0, f1, dur, vol, at = 0) { const a = this.a, t = a.currentTime + at, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(this.out || this.m); o.start(t); o.stop(t + dur + .02); },
  noise(f, q, dur, vol, at = 0, type = 'lowpass') { const a = this.a, t = a.currentTime + at, s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(); s.buffer = this.nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(b); b.connect(g); g.connect(this.out || this.m); s.start(t, Math.random()); s.stop(t + dur + .02); },
  whoosh() { if (this.gate('w', .06)) this.noise(900, 2, .12, .12, 0, 'bandpass'); },
  hit(v = 1) { if (this.gate('h', .035)) { this.tone('sine', rnd(150, 200), 50, .14, .45 * v); this.noise(1400, 1, .06, .25 * v); } },
  squeak() { if (this.gate('q', .12)) { const f = rnd(420, 760); this.tone('triangle', f, f * 1.7, .09, .13); this.tone('triangle', f * 1.6, f * .8, .11, .1, .09); } },
  ko() { if (this.gate('k', .15)) { this.tone('sine', 900, 140, .5, .2); this.tone('sine', 240, 40, .25, .5); } },
  boom() { if (this.gate('b', .08)) { this.noise(420, .7, .7, .8); this.tone('sine', 120, 28, .5, .7); } },
  splash() { if (this.gate('s', .1)) { this.noise(1800, .6, .5, .3, 0, 'bandpass'); this.tone('sine', 300, 700, .15, .1, .1); } },
  cash() { if (this.gate('c', .12)) { this.tone('square', 990, 985, .06, .05); this.tone('square', 1480, 1475, .12, .05, .06); } },
  click() { if (this.gate('l', .03)) this.tone('square', 330, 240, .05, .08); },
  ready() { if (this.gate('r', .2)) [523, 659, 784].forEach((f, i) => this.tone('square', f, f, .12, .07, i * .09)); },
  alarm() { if (this.gate('a', 3)) for (let i = 0; i < 3; i++) this.tone('sawtooth', 380, 620, .28, .09, i * .34); },
  deny() { if (this.gate('d', .15)) this.tone('square', 150, 110, .18, .12); },
  engine(v, on) {
    if (!this.a) return; const a = this.a;
    if (!this.eg) { const o = this.eo = a.createOscillator(), o2 = this.eo2 = a.createOscillator(), g = this.eg = a.createGain(), f = this.ef = a.createBiquadFilter(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g); g.connect(this.m); o.start(); o2.start(); }
    const gear = (v % 14) / 14; const hz = 48 + v * .9 + gear * 46; this.eo.frequency.setTargetAtTime(hz, a.currentTime, .05); this.eo2.frequency.setTargetAtTime(hz * .5, a.currentTime, .05); this.ef.frequency.setTargetAtTime(300 + v * 14, a.currentTime, .1);
    this.eg.gain.setTargetAtTime(on && this.on ? .11 : 0, a.currentTime, .08);
  },
  /* a wobbly tuba march; faster and rowdier on the road */
  tune(road) {
    if (!this.a || !this.music || this.a.state !== 'running') { if (this.a) this.next = this.a.currentTime + .1; return; }
    const a = this.a; if (this.next < a.currentTime - .5) this.next = a.currentTime + .05;
    const st = road ? .115 : .165; this.out = this.mm;
    while (this.next < a.currentTime + .25) {
      const b = this.beat++, at = this.next - a.currentTime; this.next += st;
      const root = [0, 0, 5, 0, -4, -2, 0, 7][(b >> 4) % 8], hz = n => 55 * 2 ** ((n + 3) / 12), i = b % 16;
      if (road) { if (i % 2 === 0) this.tone('sawtooth', hz(root + (i % 8 === 6 ? 10 : i % 8 === 4 ? 7 : 0)), hz(root), .1, .09, at); if (i % 8 === 4) this.noise(1900, .8, .1, .1, at); }
      else { if (i % 4 === 0) this.tone('triangle', hz(root + (i % 8 ? 7 : 0)), hz(root + (i % 8 ? 7 : 0)) * .97, .2, .24, at); if (i % 4 === 2) { this.tone('square', hz(root + 24), hz(root + 24), .06, .022, at); this.tone('square', hz(root + 31), hz(root + 31), .06, .02, at); } if (i === 12 || i === 14 || i === 15) this.noise(2400, .8, .05, .06, at); }
      if (i % 8 === 0) this.tone('sine', 110, 40, .12, .25, at);
      const mel = road ? [12, 0, 15, 17, 0, 15, 12, 10] : [24, 0, 24, 26, 27, 0, 31, 0, 29, 27, 26, 0, 24, 0, 19, 0]; const m = mel[(road ? b >> 1 : b) % mel.length];
      if (m && (b >> 6) % 2 && (!road || b % 2 === 0)) this.tone('square', hz(root + m + (road ? 12 : 0)), hz(root + m + (road ? 12 : 0)) * 1.01, st * 1.2, .028, at);
    }
    this.out = null;
  }
};

/* ---------- input ---------- */
const In = {
  k: {}, hit: {}, x: 0, y: 0, dx: 0, dy: 0, b: [0, 0, 0], bhit: [0, 0, 0], bup: [0, 0, 0], wheel: 0, inside: false, ex: 0, ey: 0, win: false, ui: false, pads: [], padPrev: [],
  init() {
    const typing = e => /INPUT|SELECT|TEXTAREA/.test(e.target.tagName);
    addEventListener('keydown', e => { if (typing(e) && e.code !== 'Escape') return; if (/^(Arrow|Space|Tab|Slash|Quote)/.test(e.code) || (e.ctrlKey && /Digit/.test(e.code))) e.preventDefault(); if (!e.repeat) { this.k[e.code] = 1; this.hit[e.code] = 1; } });
    addEventListener('keyup', e => { this.k[e.code] = 0; }); addEventListener('blur', () => { this.k = {}; this.b = [0, 0, 0]; this.win = false; });
    /* where the mouse is in the whole window, side panel included, so every edge can scroll the map */
    addEventListener('pointermove', e => { this.ex = e.clientX; this.ey = e.clientY; this.win = e.pointerType !== 'touch'; this.ui = e.target !== $('gl'); }); document.documentElement.addEventListener('pointerleave', () => { this.win = false; });
    const c = $('gl');
    c.addEventListener('pointerdown', e => { this.touch = e.pointerType === 'touch'; this.x = e.clientX; this.y = e.clientY; this.b[e.button] = 1; this.bhit[e.button] = 1; this.shift = e.shiftKey; try { c.setPointerCapture(e.pointerId); } catch (_) { } snd.init(); e.preventDefault(); document.activeElement && document.activeElement.blur(); window.focus(); });
    c.addEventListener('pointermove', e => { this.dx += e.movementX || 0; this.dy += e.movementY || 0; if (!document.pointerLockElement) { this.x = e.clientX; this.y = e.clientY; } this.inside = true; });
    c.addEventListener('pointerup', e => { this.b[e.button] = 0; this.bup[e.button] = 1; });
    c.addEventListener('pointercancel', () => { this.b = [0, 0, 0]; });
    c.addEventListener('pointerleave', () => { this.inside = false; });
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('wheel', e => { this.wheel += e.deltaY; e.preventDefault(); }, { passive: false });
  },
  poll() { let g = []; try { g = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : []; } catch (e) { } this.pads = g.map((p, i) => { const pr = this.padPrev[i] || [], now = p.buttons.map(b => b.pressed); const o = { x: Math.abs(p.axes[0]) > .2 ? p.axes[0] : 0, y: Math.abs(p.axes[1]) > .2 ? p.axes[1] : 0, now, hit: now.map((b, j) => b && !pr[j]) }; this.padPrev[i] = now; return o; }); },
  end() { this.hit = {}; this.bhit = [0, 0, 0]; this.bup = [0, 0, 0]; this.wheel = this.dx = this.dy = 0; }
};

/* ---------- floppy bodies: 11 points, springs pulling them toward a pose ---------- */
const HEAD = 0, CHEST = 1, PELV = 2, HL = 3, HR = 4, EL = 5, ER = 6, KL = 7, KR = 8, FL = 9, FR = 10;
const STICKS = [[HEAD, CHEST, .48], [CHEST, PELV, .46], [HEAD, PELV, .9], [CHEST, EL, .44], [CHEST, ER, .44], [EL, HL, .36], [ER, HR, .36], [PELV, KL, .4], [PELV, KR, .4], [KL, FL, .36], [KR, FR, .36], [KL, KR, .3]];
const LEASH = [[PELV, CHEST, .46], [CHEST, HEAD, .48], [CHEST, EL, .44], [CHEST, ER, .44], [EL, HL, .36], [ER, HR, .36], [PELV, KL, .4], [PELV, KR, .4], [KL, FL, .36], [KR, FR, .36]];
const RAD = [.3, .28, .28, .14, .14, .1, .1, .1, .1, .12, .12];
const T = new Float32Array(33), KP = new Float32Array(11);
class Body {
  constructor(x, y, z, o = {}) {
    Object.assign(this, { s: 1, team: 0, col: PAL.tom, vest: PAL.cream, hat: 0, hatCol: PAL.ink, hp: 100, tough: 100, speed: 5, power: 1, yaw: 0 }, o);
    this.maxhp = this.hp; this.p = new Float32Array(33); this.q = new Float32Array(33);
    this.mx = this.mz = 0; this.stun = this.ko = this.stag = 0; this.stiff = 1; this.phase = rnd(0, 6); this.wantYaw = this.yaw;
    this.act = null; this.held = this.heldBy = null; this.air = 0; this.thrown = 0; this.flash = 0; this.carry = 0; this.cheer = 0; this.grounded = true; this.reach = 0;
    this.place(x, y, z);
  }
  place(x, y, z) { const s = this.s; this.pose(); for (let i = 0; i < 11; i++) { this.p[i * 3] = this.q[i * 3] = x + T[i * 3]; this.p[i * 3 + 1] = this.q[i * 3 + 1] = y + .76 * s + T[i * 3 + 1]; this.p[i * 3 + 2] = this.q[i * 3 + 2] = z + T[i * 3 + 2]; } }
  get x() { return this.p[6]; } get y() { return this.p[7]; } get z() { return this.p[8]; }
  get ok() { return !this.dead && this.ko <= 0 && this.stiff > .55 && !this.heldBy; }
  set(i, r, u, f, k) { const s = this.s, S = Math.sin(this.yaw), C = Math.cos(this.yaw); i *= 3; T[i] = (-C * r + S * f) * s; T[i + 1] = u * s; T[i + 2] = (S * r + C * f) * s; KP[i / 3] = k; }
  /* targets are relative to the pelvis; r is to the body's right */
  pose() {
    const v = this.spd || 0, w = Math.min(1, v / 3.2), a = this.act, ph = this.phase, sw = Math.sin(ph) * w, cw = Math.cos(ph) * w, bob = Math.abs(cw) * .05;
    this.set(PELV, 0, 0, 0, .2); this.set(CHEST, Math.sin(ph) * .05 * w, .46 + bob, .06 * w, .26); this.set(HEAD, Math.sin(ph + 1) * .05, .93 + bob, .08 * w, .2);
    this.set(FL, -.17, -.64 + Math.max(0, cw) * .28, sw * .42, .42); this.set(FR, .17, -.64 + Math.max(0, -cw) * .28, -sw * .42, .42);
    this.set(KL, -.19, -.3 + Math.max(0, cw) * .16, .12 + sw * .2, .2); this.set(KR, .19, -.3 + Math.max(0, -cw) * .16, .12 - sw * .2, .2);
    this.set(HL, -.46, .12, .16 - sw * .34, .1); this.set(HR, .46, .12, .16 + sw * .34, .1); this.set(EL, -.42, .28, 0, .06); this.set(ER, .42, .28, 0, .06);
    if (this.cheer > 0) { const c = Math.sin(G.time * 14 + ph) * .15; this.set(HL, -.4, 1.35 + c, 0, .3); this.set(HR, .4, 1.35 - c, 0, .3); }
    if (this.held || this.carry) { this.set(HL, -.3, 1.3, .12, .5); this.set(HR, .3, 1.3, .12, .5); this.set(EL, -.42, .85, .05, .2); this.set(ER, .42, .85, .05, .2); }
    else if (this.reach) { this.set(HL, -.2, .5, .78, .4); this.set(HR, .2, .5, .78, .4); this.set(CHEST, 0, .44, .18, .3); }
    if (this.air > 0) { this.set(KL, -.24, -.12, .24, .2); this.set(KR, .24, -.2, .1, .2); if (!this.held && !a) { this.set(HL, -.65, .75, .1, .15); this.set(HR, .65, .75, .1, .15); } }
    if (a) {
      const t = a.t / a.d;
      if (a.k === 'punch') { const L = a.arm ? HL : HR, sg = a.arm ? -1 : 1; if (t < .35) { this.set(L, sg * .5, .5, -.45, .4); this.set(CHEST, 0, .46, -.06, .3); } else { const low = a.low ? -.45 : .5; this.set(L, sg * .05, low, a.low ? .55 : 1.0, .75); this.set(CHEST, sg * -.08, .42, a.low ? .3 : .26, .4); this.set(HEAD, 0, .84, .3, .3); } }
      else if (a.k === 'butt') { if (t < .4) { this.set(HEAD, 0, .85, -.32, .4); this.set(CHEST, 0, .44, -.16, .4); } else { this.set(HEAD, 0, .72, .72, .7); this.set(CHEST, 0, .38, .36, .5); } }
      else if (a.k === 'throwx') { const u = t < .4; this.set(HR, .35, u ? 1.1 : .75, u ? -.5 : .8, .6); this.set(CHEST, 0, .45, u ? -.1 : .22, .4); }
      else if (a.k === 'slam') { const u = t < .5; this.set(HL, -.25, u ? 1.45 : -.45, u ? -.1 : .75, .6); this.set(HR, .25, u ? 1.45 : -.45, u ? -.1 : .75, .6); this.set(CHEST, 0, u ? .5 : .3, u ? -.08 : .4, .5); }
    }
  }
  start(k, d, o) { if (!this.ok || this.act) return false; this.act = Object.assign({ k, d, t: 0, fired: false }, o); if (k === 'punch') { this.arm = !this.arm; this.act.arm = this.arm; } return true; }
  shift(x, y, z) { for (let i = 0; i < 33; i += 3) { this.p[i] += x; this.q[i] += x; this.p[i + 1] += y; this.q[i + 1] += y; this.p[i + 2] += z; this.q[i + 2] += z; } }
  kick(vx, vy, vz, part = -1, dt = 1 / 60) { for (let i = 0; i < 11; i++) { const m = i === part ? 1.7 : 1; this.q[i * 3] -= vx * dt * m; this.q[i * 3 + 1] -= vy * dt * m; this.q[i * 3 + 2] -= vz * dt * m; } }
  vel(vx, vy, vz, dt = 1 / 60) { for (let i = 0; i < 11; i++) { this.q[i * 3] = this.p[i * 3] - vx * dt; this.q[i * 3 + 1] = this.p[i * 3 + 1] - vy * dt; this.q[i * 3 + 2] = this.p[i * 3 + 2] - vz * dt; } }
  jump(v = 9.5) { if (this.ok && this.grounded && this.air <= 0) { this.air = .25; this.grounded = false; for (let i = 0; i < 11; i++) this.q[i * 3 + 1] = this.p[i * 3 + 1] - v / 60; snd.squeak(); return true; } }
  solve(n = 3) {
    const p = this.p, s = this.s;
    for (let k = 0; k < n; k++) for (const c of STICKS) { const a = c[0] * 3, b = c[1] * 3; let x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2]; const l = Math.hypot(x, y, z) || 1e-4, L = c[2] * s; if (c[0] === KL && c[1] === KR && l > L) continue; if (c[0] === HEAD && c[1] === PELV && l > L * .8) continue; const f = (l - L) / l * .5; x *= f; y *= f; z *= f; p[a] += x; p[a + 1] += y; p[a + 2] += z; p[b] -= x; p[b + 1] -= y; p[b + 2] -= z; }
  }
  /* hard limit so a limb never stretches past a third over its length */
  leash() { const p = this.p, s = this.s; for (const [a, b, l] of LEASH) { const i = a * 3, j = b * 3, x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], d = Math.hypot(x, y, z), m = l * s * 1.3; if (d > m) { const f = m / d; p[j] = p[i] + x * f; p[j + 1] = p[i + 1] + y * f; p[j + 2] = p[i + 2] + z * f; } } }
  timers(dt) {
    this.flash = Math.max(0, this.flash - dt * 6); this.stag = Math.max(0, this.stag - dt); this.thrown = Math.max(0, this.thrown - dt); this.cheer = Math.max(0, this.cheer - dt);
    if (this.ko > 0) { this.ko -= dt; this.stiff = 0; this.act = null; if (this.ko <= 0) this.stun = 0; } else { this.stiff = Math.min(1, this.stiff + dt * 1.5); this.stun = Math.max(0, this.stun - dt * 9); }
    if (this.act) { this.act.t += dt; if (this.act.t >= this.act.d) this.act = null; }
  }
  step(dt, env) {
    this.timers(dt);
    const p = this.p, q = this.q, s = this.s, limp = this.dead || this.ko > 0 || !!this.heldBy, st = limp ? 0 : this.stiff, grav = 26 * dt * dt;
    const pvx = p[6] - q[6], pvy = p[7] - q[7], pvz = p[8] - q[8]; this.spd = Math.hypot(pvx, pvz) / dt;
    const damp = limp ? 1 : .9;
    for (let i = 0; i < 33; i += 3) {
      let vx = p[i] - q[i], vy = p[i + 1] - q[i + 1], vz = p[i + 2] - q[i + 2];
      if (limp) { vx *= .996; vy *= .998; vz *= .996; } else { vx = pvx + (vx - pvx) * damp; vz = pvz + (vz - pvz) * damp; vy = pvy + (vy - pvy) * damp; }
      const m = .9; if (vx > m) vx = m; else if (vx < -m) vx = -m; if (vy > m) vy = m; else if (vy < -m) vy = -m; if (vz > m) vz = m; else if (vz < -m) vz = -m;
      q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2]; p[i] += vx; p[i + 1] += vy - grav; p[i + 2] += vz;
    }
    const gy = env.ground(p[6], p[8], this); const stand = gy + .76 * s;
    this.air = Math.max(0, this.air - dt); this.grounded = gy > VOID && p[7] < stand + .22 * s && p[7] > gy - .4 && this.air <= 0;
    if (!limp) {
      this.phase += this.spd * dt * 2.7 / s; this.yaw += clamp(angDiff(this.wantYaw, this.yaw), -11 * dt, 11 * dt);
      const slow = (this.held ? .62 : 1) * (this.act ? .75 : 1) * st, g = this.grounded ? (this.stag > 0 ? .03 : .16) : .025;
      const ax = (this.mx * slow * dt - (p[6] - q[6])) * g, az = (this.mz * slow * dt - (p[8] - q[8])) * g;
      if (this.grounded || this.mx || this.mz) for (let i = 0; i < 33; i += 3) { p[i] += ax; p[i + 2] += az; }
      this.pose(); if (!this.grounded && gy <= VOID) { const w = G.time * 25; this.set(HL, -.7, .6 + Math.sin(w) * .4, 0, .2); this.set(HR, .7, .6 + Math.cos(w) * .4, 0, .2); }
      if (this.grounded) { const lift = (stand - p[7]) * .22 * st; p[7] += lift; if (p[7] - q[7] > .12) q[7] = p[7] - .12; }
      let sx = 0, sy = 0, sz = 0; for (let i = 0; i < 11; i++) { if (i === PELV) continue; const k = KP[i] * st, j = i * 3, a = (p[6] + T[j] - p[j]) * k, b = (p[7] + T[j + 1] - p[j + 1]) * k, c = (p[8] + T[j + 2] - p[j + 2]) * k; p[j] += a; p[j + 1] += b; p[j + 2] += c; sx += a; sy += b; sz += c; }
      // muscles may not push the whole body around: hand back the net force, minus what the ground can hold up
      sx /= 11; sz /= 11; sy = Math.max(0, sy / 11 - (this.grounded ? grav : 0)); for (let i = 0; i < 33; i += 3) { p[i] -= sx; p[i + 1] -= sy; p[i + 2] -= sz; }
    }
    this.solve(limp ? 5 : 3); this.leash(); this.floor(env, limp);
  }
  floor(env, limp) {
    const p = this.p, q = this.q; for (let i = 0; i < 11; i++) { const j = i * 3, g = env.ground(p[j], p[j + 2], this); if (g <= VOID) continue; const r = RAD[i] * this.s; if (p[j + 1] < g + r && p[j + 1] > g - 1.6) { const dy = q[j + 1] - p[j + 1]; p[j + 1] = g + r; q[j + 1] = p[j + 1] - Math.max(0, dy * (limp ? .35 : 0)); if (limp) { q[j] += (p[j] - q[j]) * .12; q[j + 2] += (p[j + 2] - q[j + 2]) * .12; } } }
  }
  /* sit on something that moves: the frame carries the body, springs do the wobble */
  ride(dt, x, y, z, yaw, lean, a) {
    this.timers(dt); this.yaw = yaw; const p = this.p, q = this.q; if (this.rx === undefined || Math.hypot(x - p[6], y - p[7], z - p[8]) > 3) this.shift(x - p[6], y - p[7], z - p[8]); else this.shift(x - this.rx, y - this.ry, z - this.rz); this.rx = x; this.ry = y; this.rz = z;
    for (let i = 0; i < 33; i++) { const v = (p[i] - q[i]) * .82; q[i] = p[i]; p[i] += v; } for (let i = 1; i < 33; i += 3) p[i] -= .003;
    const L = lean; this.set(PELV, 0, 0, 0, .7); this.set(CHEST, L * .4, .4, .26, .4); this.set(HEAD, L * .7, .8, .42, .3);
    this.set(HL, -.42, .3, .72, .6); this.set(HR, .42, .3, .72, .6); this.set(EL, -.5, .3, .35, .2); this.set(ER, .5, .3, .35, .2); this.set(KL, -.32, -.1, .36, .5); this.set(KR, .32, -.1, .36, .5); this.set(FL, -.3, -.42, .02, .5); this.set(FR, .3, -.42, .02, .5);
    if (a) { const g = a.side, w = a.t < .16, arm = g > 0 ? HR : HL, leg = g > 0 ? FR : FL; if (a.k === 'kick') { this.set(leg, g * (w ? .35 : 1.05), w ? -.1 : .05, .2, .7); this.set(CHEST, -g * .2, .42, .1, .5); } else if (a.k === 'grab') { this.set(arm, g * 1.05, .4, .4, .7); } else { this.set(arm, g * (w ? .3 : 1.15), w ? .9 : .42, w ? -.4 : .35, .75); this.set(CHEST, g * (w ? -.15 : .3), .42, .15, .5); } }
    for (let i = 0; i < 11; i++) { const k = KP[i], j = i * 3; p[j] += (x + T[j] - p[j]) * k; p[j + 1] += (y + T[j + 1] - p[j + 1]) * k; p[j + 2] += (z + T[j + 2] - p[j + 2]) * k; } this.solve(2);
  }
  draw(d) {
    const p = this.p, s = this.s, S = Math.sin(this.yaw), C = Math.cos(this.yaw), rx = -C, rz = S, c = this.col, v = this.vest; d.flash = this.flash;
    const P = i => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], ch = P(CHEST), pe = P(PELV), h = P(HEAD);
    d.cyl(...ch, ...pe, .3 * s, v); d.sph(...ch, .31 * s, v); d.sph(...pe, .32 * s, v === c ? c : this.pants || c);
    const limb = (a, e, b, off, r, end, o, ec) => { const E = P(e), B = P(b); d.cyl(a[0] + rx * off * s, a[1] + o * s, a[2] + rz * off * s, ...E, r * s, c); d.cyl(...E, ...B, r * s, c); d.sph(...E, r * s, c); d.sph(...B, end * s, ec); };
    limb(ch, EL, HL, -.24, .115, .17, .06, c); limb(ch, ER, HR, .24, .115, .17, .06, c); limb(pe, KL, FL, -.15, .135, .17, -.05, this.boots || PAL.ink); limb(pe, KR, FR, .15, .135, .17, -.05, this.boots || PAL.ink);
    d.sph(...h, .32 * s, c);
    let ux = h[0] - ch[0], uy = h[1] - ch[1], uz = h[2] - ch[2]; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    let fx = S, fy = 0, fz = C; const fd = fx * ux + fz * uz; fx -= ux * fd; fy -= uy * fd; fz -= uz * fd; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    const wx = fy * uz - fz * uy, wy = fz * ux - fx * uz, wz = fx * uy - fy * ux, out = this.ko > 0 || this.dead;
    for (const g of [-1, 1]) { const at = (r, u, f) => [h[0] + (wx * r + ux * u + fx * f) * s, h[1] + (wy * r + uy * u + fy * f) * s, h[2] + (wz * r + uz * u + fz * f) * s]; if (out) d.cyl(...at(g * .12 - .06, .1, .3), ...at(g * .12 + .06, .02, .3), .022 * s, PAL.ink); else { d.sph(...at(g * .12, .05, .25), .095 * s, 0xffffff); d.sph(...at(g * .115, .045, .325), .042 * s, 0x1a1020); } }
    const hat = (b, r, u0, hh, col) => d.put(b, wx * r * s, wy * r * s, wz * r * s, ux * hh * s, uy * hh * s, uz * hh * s, fx * r * s, fy * r * s, fz * r * s, h[0] + ux * u0 * s, h[1] + uy * u0 * s, h[2] + uz * u0 * s, col);
    if (this.hat === 1) { hat(d.H, .37, .06, .36, this.hatCol); hat(d.C, .43, .08, .05, this.hatCol); }
    if (this.hat === 2) { hat(d.C, .33, .2, .12, this.hatCol); hat(d.H, .33, .24, .16, this.hatCol); }
    if (this.hat === 3) { hat(d.C, .46, .22, .05, this.hatCol); hat(d.C, .29, .42, .42, this.hatCol); hat(d.C, .3, .28, .09, v); }
    if (this.hat === 4) { hat(d.H, .38, -.02, .42, this.hatCol); hat(d.C, .385, 0, .07, v); }
    if (this.hat === 5) { hat(d.K, .3, .5, .6, this.hatCol); d.sph(h[0] + ux * .82 * s, h[1] + uy * .82 * s, h[2] + uz * .82 * s, .1 * s, PAL.cream); }
    if (this.hat === 6) { hat(d.C, .33, .2, .1, this.hatCol); for (const g of [-1, 1]) d.cyl(h[0] + wx * g * .28 * s, h[1] + (wy * g * .28 + .2) * s, h[2] + wz * g * .28 * s, h[0] + (wx * g * .5 + ux * .45) * s, h[1] + (wy * g * .5 + uy * .45) * s, h[2] + (wz * g * .5 + uz * .45) * s, .06 * s, PAL.cream); }
    if (this.carry) { const L = P(HL), R = P(HR); d.box((L[0] + R[0]) / 2, (L[1] + R[1]) / 2 + .02, (L[2] + R[2]) / 2, .62, .5, .62, this.yaw, this.carry); d.box((L[0] + R[0]) / 2, (L[1] + R[1]) / 2 + .2, (L[2] + R[2]) / 2, .66, .1, .66, this.yaw, PAL.cream); }
    if (out && !this.dead) for (let i = 0; i < 3; i++) { const a = G.time * 5 + i * TAU / 3; d.sph(h[0] + Math.cos(a) * .5 * s, h[1] + .45 * s, h[2] + Math.sin(a) * .5 * s, .06, PAL.yel); }
    d.flash = 0;
  }
}

/* ---------- brawling rules shared by the war and the rumble ---------- */
const BONKS = ['BONK', 'POW', 'WHAP', 'DOOF', 'SPLAT', 'THWACK'];
class Ring {
  constructor(o) { this.bodies = []; Object.assign(this, { friend: (a, b) => a.team === b.team, solid: null, extra: null, onFall: null, onDead: null, onKO: null, cares: () => true, floorY: -13, kill: true }, o); }
  hurt(b, dmg, stun, dx, dy, dz, f, att, part = CHEST) {
    if (b.dead) return; if (b.ko > 0) dmg *= 1.4; b.hp -= dmg; b.stun += stun / b.tough * 100; b.flash = .8; b.stag = .22; b.last = att; b.hurtT = G.time; const l = Math.hypot(dx, dy, dz) || 1, m = f / (b.s * b.s); b.kick(dx / l * m, dy / l * m, dz / l * m, part);
    if (this.cares(b)) { snd.hit(); FX.stars(b.p[0], b.p[1], b.p[2], 3); if (Math.random() < .28) FX.word(b.p[0], b.p[1] + .7, b.p[2], pick(BONKS)); }
    if (b.hp <= 0 && this.kill) { this.release(b); this.free(b); b.dead = true; b.deadT = 0; b.kick(dx / l * 3, 4, dz / l * 3); snd.ko(); this.onDead && this.onDead(b, att); }
    else if (b.stun >= 100 && b.ko <= 0) { b.ko = 3.4 + rnd(0, 1); b.stun = 0; this.release(b); b.kick(dx / l * 2.5, 2.5, dz / l * 2.5); if (this.cares(b)) { snd.ko(); FX.word(b.p[0], b.p[1] + 1, b.p[2], 'KO!', '#ffffff', 34); } this.onKO && this.onKO(b, att); }
    if (b.act && stun > 15) b.act = null;
  }
  strike(a, k) {
    const S = Math.sin(a.yaw), C = Math.cos(a.yaw), s = a.s, R = (k === 'butt' ? 1.35 : 1.55) * s + .35; let best = null, bd = 9;
    for (const b of this.bodies) { if (b === a || b.dead || b.heldBy === a || this.friend(a, b)) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) - (b.riding ? .4 : 0); if (d > R + b.s * .2 || Math.abs(b.y - a.y) > 1.6 * s) continue; if (d > .5 && (dx * S + dz * C) / d < .35) continue; const w = d + (b.ko > 0 ? .7 : 0); if (w < bd) { bd = w; best = b; } }
    if (best) { const m = a.power; if (k === 'butt') this.hurt(best, 12 * m, 48, S, .25, C, 6, a, HEAD); else this.hurt(best, 7 * m, 21 * Math.sqrt(m), S, .2, C, 4.4 * Math.sqrt(m), a, Math.random() < .5 ? HEAD : CHEST); return true; }
    return this.extra ? this.extra(a, a.x + S * R * .7, a.z + C * R * .7, k) : false;
  }
  blast(x, y, z, r, dmg, f, att, team) {
    for (const b of this.bodies) { if (b.dead || b.team === team) continue; const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, b.y - y, dz); if (d > r) continue; const k = 1 - d / r * .7; this.hurt(b, dmg * k, 110 * k, dx, 1.2 + d * .3, dz, f * k, att); }
  }
  grab(a, needKO) {
    if (!a.ok || a.held || a.carry) return false; const S = Math.sin(a.yaw), C = Math.cos(a.yaw); let best = null, bd = 2 * a.s + .1;
    for (const b of this.bodies) { if (b === a || b.dead || b.heldBy || b.riding || this.friend(a, b) || (needKO && b.ko <= 0) || b.held === a) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < bd && (d < .8 || (dx * S + dz * C) / d > .1) && Math.abs(b.y - a.y) < 1.8) { bd = d; best = b; } }
    if (!best) return false; this.release(best); a.held = best; best.heldBy = a; best.grip = best.ko > 0 ? 1 : 1.3; best.act = null; best.last = a; snd.squeak(); return true;
  }
  release(a) { const b = a.held; if (b) { a.held = null; b.heldBy = null; } return b; }
  free(b) { const a = b.heldBy; if (a) { a.held = null; b.heldBy = null; } }
  toss(a, pw = 1) { const b = this.release(a); if (!b) return false; const S = Math.sin(a.yaw), C = Math.cos(a.yaw), m = pw * clamp(a.s / b.s, .6, 1.5); b.vel(S * 11 * m, 6.5, C * 11 * m); b.ko = Math.max(b.ko, 1.5); b.stiff = 0; b.thrown = 1.3; b.last = a; b.tossTeam = a.team; snd.whoosh(); snd.squeak(); if (this.cares(a)) FX.word(b.x, b.y + 1, b.z, 'YEET', '#ff8fb0'); return true; }
  step(dt) {
    const B = this.bodies;
    for (let i = B.length; i--;) {
      const b = B[i]; G.em = [b.x, b.z]; if (b.riding) { if (b.act && !b.act.fired) b.act.fired = true; continue; } b.step(dt, this); const a = b.act;
      if (a && !a.fired && a.t > a.d * .5) { a.fired = true; if (a.k === 'punch' || a.k === 'butt') { snd.whoosh(); const hit = this.strike(b, a.k); if (hit && a.k === 'butt') b.stun += 12; } else if (a.on) a.on(); }
      if (b.held) { const c = b.held; if (!b.ok || c.dead) { this.release(b); } else { const tx = (b.p[9] + b.p[12]) / 2, ty = Math.max(b.p[10], b.p[13], b.p[1]) + .3 * c.s, tz = (b.p[11] + b.p[14]) / 2, vx = b.p[6] - b.q[6], vz = b.p[8] - b.q[8]; for (const k of [1, 2]) { const j = k * 3, sg = (k === 1 ? .22 : -.22) * c.s, gx = tx - Math.cos(b.yaw) * sg, gz = tz + Math.sin(b.yaw) * sg; c.p[j] += (gx - c.p[j]) * .4; c.p[j + 1] += (ty - c.p[j + 1]) * .4; c.p[j + 2] += (gz - c.p[j + 2]) * .4; c.q[j] = c.p[j] - vx; c.q[j + 1] = c.p[j + 1]; c.q[j + 2] = c.p[j + 2] - vz; } if (c.ko <= 0) { c.grip -= dt; for (let k = 3; k < 11; k++) c.p[k * 3 + 1] += Math.sin(G.time * 40 + k) * .03; if (c.grip <= 0) { this.release(b); this.hurt(b, 2, 35, -Math.sin(b.yaw), .2, -Math.cos(b.yaw), 4, c); c.stiff = .6; } } } }
      if (this.solid && !b.heldBy) this.solid(b);
      if (b.y < this.floorY && !b.gone) { b.gone = true; this.release(b); this.free(b); this.onFall && this.onFall(b); }
    }
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j]; if (a.dead || b.dead || a.heldBy || b.heldBy || a.riding || b.riding) continue; const dx = b.p[6] - a.p[6], dz = b.p[8] - a.p[8], m = .4 * (a.s + b.s); if (dx > m || dx < -m || dz > m || dz < -m) continue; const d = Math.hypot(dx, dz) || .01; if (d > m || Math.abs(a.y - b.y) > 1.1) continue;
      for (const [t, o] of [[a, b], [b, a]]) if (t.thrown > .1 && t.spd > 4 && o.ko <= 0 && o.team !== t.tossTeam) { t.thrown = 0; this.hurt(o, 12, 75, o.x - t.x, .5, o.z - t.z, 7, t.last || t); this.hurt(t, 8, 10, 0, 1, 0, 1, t.last || t); }
      const f = (m - d) / d * (a.ko > 0 || b.ko > 0 ? .06 : .2), w = b.s * b.s / (a.s * a.s + b.s * b.s); const X = dx * f, Z = dz * f; for (let k = 0; k < 33; k += 3) { a.p[k] -= X * w * 2; a.p[k + 2] -= Z * w * 2; b.p[k] += X * (1 - w) * 2; b.p[k + 2] += Z * (1 - w) * 2; }
    }
    G.em = null;
  }
}

/* ---------- shared props ---------- */
const FRAME = new THREE.Matrix4(), _e = new THREE.Euler(), _qt = new THREE.Quaternion(), _p3 = new THREE.Vector3(), _s3 = new THREE.Vector3();
const frame = (x, y, z, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) => FRAME.compose(_p3.set(x, y, z), _qt.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ')), _s3.set(sx, sy, sz));
function drawBike(d, x, y, z, yaw, pitch, roll, col, spin, siren) {
  d.f = frame(x, y, z, yaw, pitch, roll);
  for (const w of [-.72, .72]) { d.cyl(-.11, .4, w, .11, .4, w, .4, 0x241c2c); d.cyl(-.125, .4, w, .125, .4, w, .2, 0xd9dbe6); const c = Math.cos(spin) * .32, s = Math.sin(spin) * .32; d.bar(.0, .4 - c, w - s, 0, .4 + c, w + s, .27, 0xd9dbe6, .05); }
  d.bar(0, .55, -.35, 0, .62, .42, .24, 0x555064, .34); d.ell(0, .86, .2, .22, .2, .4, 0, col); d.ell(0, .84, -.42, .19, .1, .46, 0, PAL.ink); d.bar(0, .8, -.72, 0, .98, -1.02, .2, col, .07);
  d.cyl(-.13, .42, .72, -.12, 1.05, .46, .045, 0xd9dbe6); d.cyl(.13, .42, .72, .12, 1.05, .46, .045, 0xd9dbe6); d.cyl(-.42, 1.08, .42, .42, 1.08, .42, .04, PAL.ink); d.sph(0, .95, .66, .15, 0xfff3b0); d.cyl(.2, .36, -.2, .24, .44, -1.05, .075, 0xd9dbe6);
  if (siren) { const f = Math.sin(G.time * 16) > 0; d.box(-.12, 1, -.86, .16, .14, .16, 0, f ? 0xff3030 : 0x551010); d.box(.12, 1, -.86, .16, .14, .16, 0, f ? 0x102055 : 0x3080ff); }
  d.f = null;
}
function canvasTex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; }

/* ---------- online: the host records effects as they happen and replays them on every other screen ---------- */
const REC = { on: false, d: 0, ex: -1, list: [] };
G.near = (x, z) => !G.mode || !G.mode.hears || G.mode.hears(x, z);
for (const n of ['puff', 'stars', 'boom', 'splash', 'word']) { const f = FX[n]; FX[n] = function (...a) { if (REC.on && !REC.d && REC.list.length < 90) REC.list.push([REC.ex, 'f', n, ...a.map(v => typeof v === 'number' ? Math.round(v * 100) / 100 : v)]); if (!G.near(a[0], a[2])) return; REC.d++; try { f.apply(this, a); } finally { REC.d--; } }; }
{ const f = FX.add; FX.add = function (...a) { if (REC.on && !REC.d && a[9] === 2 && REC.list.length < 90) REC.list.push([REC.ex, 'f', 'add', ...a.map(v => Math.round(v * 100) / 100)]); f.apply(this, a); }; }
for (const n of ['hit', 'ko', 'boom', 'splash', 'whoosh', 'squeak']) { const f = snd[n]; snd[n] = function (...a) { const e = G.em; if (REC.on && !REC.d && REC.list.length < 90) REC.list.push([REC.ex, 's', n, e ? Math.round(e[0]) : null, e ? Math.round(e[1]) : 0]); if (e && !REC.d && !G.near(e[0], e[1])) return; f.apply(this, a); }; }
class Wr {
  constructor(n = 24000) { this.b = new ArrayBuffer(n); this.v = new DataView(this.b); this.o = 0; }
  u8(x) { this.v.setUint8(this.o, clamp(Math.round(x), 0, 255)); this.o++; } i8(x) { this.v.setInt8(this.o, clamp(Math.round(x), -127, 127)); this.o++; } u16(x) { this.v.setUint16(this.o, x); this.o += 2; } i16(x) { this.v.setInt16(this.o, clamp(Math.round(x), -32767, 32767)); this.o += 2; } f32(x) { this.v.setFloat32(this.o, x); this.o += 4; }
  xy(x) { this.i16(x * 200); } ang(a) { this.i16(angDiff(a, 0) * 10000); } u01(x) { this.u8(clamp(x, 0, 1) * 255); }
  body(b) { const p = b.p; for (let k = 6; k < 9; k++) this.xy(p[k]); for (let i = 0; i < 11; i++) if (i !== PELV) for (let k = 0; k < 3; k++) this.i8((p[i * 3 + k] - p[6 + k]) * 50); this.ang(b.yaw); this.u01(b.flash); this.u8(b.stun); }
  done() { return this.b.slice(0, this.o); }
}
class Rd {
  constructor(b) { this.v = new DataView(b); this.o = 0; } get end() { return this.o >= this.v.byteLength; }
  u8() { return this.v.getUint8(this.o++); } i8() { return this.v.getInt8(this.o++); } u16() { this.o += 2; return this.v.getUint16(this.o - 2); } i16() { this.o += 2; return this.v.getInt16(this.o - 2); } f32() { this.o += 4; return this.v.getFloat32(this.o - 4); }
  xy() { return this.i16() / 200; } ang() { return this.i16() / 10000; } u01() { return this.u8() / 255; }
  body() { const p = new Float32Array(33); for (let k = 6; k < 9; k++) p[k] = this.xy(); for (let i = 0; i < 11; i++) if (i !== PELV) for (let k = 0; k < 3; k++) p[i * 3 + k] = p[6 + k] + this.i8() / 50; return { p, yaw: this.ang(), flash: this.u01(), stun: this.u8() }; }
}
const mixBody = (b, a, c, k) => { const d = Math.hypot(c.p[6] - a.p[6], c.p[7] - a.p[7], c.p[8] - a.p[8]); if (d > 5) k = 1; for (let i = 0; i < 33; i++) b.p[i] = b.q[i] = lerp(a.p[i], c.p[i], k); b.yaw = a.yaw + angDiff(c.yaw, a.yaw) * k; b.flash = lerp(a.flash, c.flash, k); b.stun = c.stun; };
/* playback buffer: show the world a moment late so motion stays smooth between updates */
class Tape {
  constructor(delay) { this.l = []; this.delay = delay; this.off = null; }
  add(s) { const d = s.t - performance.now() / 1000; this.off = this.off === null || Math.abs(d - this.off) > 1 ? d : this.off + (d - this.off) * (d > this.off ? .2 : .04); this.l.push(s); if (this.l.length > 40) this.l.shift(); }
  get now() { return performance.now() / 1000 + (this.off || 0); }
  at() { const l = this.l; if (!l.length) return null; const t = this.now - this.delay; while (l.length > 2 && l[1].t <= t) l.shift(); const a = l[0], b = l[1] || a; return [a, b, b === a ? 1 : clamp((t - a.t) / (b.t - a.t || 1), 0, 1)]; }
}
