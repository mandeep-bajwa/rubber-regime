/* Rumble: last one on the platform wins the round. Also plays itself behind the menu. */
const ARENAS = [
  { n: 'Wrecking roof', t: 'A crane swings a steel ball across the deck. Duck.' },
  { n: 'Conveyor works', t: 'Two belts run off opposite edges, straight into the sea.' },
  { n: 'Crumble yard', t: 'The floor falls out one slab at a time.' }
];
const CREW = [
  { n: 'Tomato', col: PAL.tom, vest: PAL.cream, hat: 1, hatCol: PAL.yel }, { n: 'Violet', col: PAL.vio, vest: PAL.yel, hat: 3, hatCol: PAL.ink },
  { n: 'Minty', col: PAL.mint, vest: PAL.ink, hat: 5, hatCol: PAL.tom }, { n: 'Mustard', col: PAL.yel, vest: PAL.vio, hat: 6, hatCol: PAL.steel },
  { n: 'Pinky', col: PAL.pink, vest: PAL.teal, hat: 4, hatCol: PAL.ink }, { n: 'Slate', col: PAL.steel, vest: PAL.tom, hat: 1, hatCol: PAL.vio }, { n: 'Teal', col: 0x1fa3b0, vest: PAL.cream, hat: 3, hatCol: PAL.tom }
];
const PADK = [{ up: 'KeyW', dn: 'KeyS', lf: 'KeyA', rt: 'KeyD', pu: 'KeyF', gr: 'KeyG', bu: 'KeyR', ju: 'Space' }, { up: 'ArrowUp', dn: 'ArrowDown', lf: 'ArrowLeft', rt: 'ArrowRight', pu: 'KeyK', gr: 'KeyL', bu: 'KeyI', ju: 'KeyJ' }];
class Rumble {
  constructor(o) {
    Object.assign(this, { arena: 0, humans: 1, need: 3, demo: false, client: false, slot: 0, crew: null }, o);
    /* crew: one entry per fighter, slot is the online player in control or null for a bot */
    this.net = !!this.crew; this.crew = (this.crew || CREW.slice(0, 4).map(c => ({ n: c.n, slot: null }))).map((c, i) => ({ ...CREW[i], ...c })); this.N = this.crew.length; this.score = this.crew.map(() => 0); this.tape = new Tape(.07); this.I = {}; this.round = 0; this.t = 0; this.camx = 0; this.build(); this.next();
  }
  build() {
    const a = this.arena; G.clear([0x58c4cf, 0xffb27a, 0xb9a5f0][a], 60, 190); const st = G.stat, m = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshPhongMaterial({ color: [0x1597a5, 0xe0633f, 0x5b46b8][a], shininess: 60 })); m.rotation.x = -Math.PI / 2; m.position.y = -12; G.world.add(m);
    this.hw = a === 2 ? 11.7 : 12; this.hd = a === 2 ? 9.1 : 8;
    if (a < 2) { st.box(0, -1.2, 0, 24, 1.2, 16, 0, a ? 0x8a7f9c : 0xe9dcc4); st.box(0, -6, 0, 20, 4.8, 12, 0, a ? 0x5c5270 : 0xc9614a); for (let x = -9; x <= 9; x += 3) for (const z of [-6.05, 6.05]) st.box(x, -4.2, z, 1.4, 1.8, .1, 0, 0xffe9a8); for (const [x, z, w, d] of [[0, -7.85, 24, .3], [0, 7.85, 24, .3], [-11.85, 0, .3, 16], [11.85, 0, .3, 16]]) st.box(x, -.05, z, w, .1, d, 0, PAL.yel); }
    if (a === 0) { for (let x = -10; x < 12; x += 4) for (let z = -6; z < 8; z += 4) if ((x + z) % 8 === 0) st.box(x, -.04, z, 3.8, .06, 3.8, 0, 0xdccaa9); st.post(0, -14, -20, 1.4, 34, PAL.tom); st.box(0, 19, -9, 2, 1.6, 30, 0, PAL.tom); st.box(0, 18, -20, 4, 3, 4, 0, PAL.cream); }
    if (a === 1) { for (const z of [-4.2, 4.2]) { st.box(0, -.02, z, 24.4, .06, 4, 0, 0x3b3050); } for (const x of [-9, 9]) { st.post(x, -12, -14, 1.2, 26, 0x6b5b7c); st.sph(x, 14.5, -14, 1.6, PAL.pink); } }
    for (let i = 0; i < 26; i++) { const an = i / 26 * TAU, r = rnd(60, 110), h = rnd(8, 34); st.box(Math.cos(an) * r, -12, Math.sin(an) * r, rnd(8, 16), h, rnd(8, 16), an, [[0x2f9fae, 0x3bb0bb], [0xd9764f, 0xe88a5c], [0x7a63cf, 0x8f79de]][a][i % 2]); }
    st.end();
  }
  next() {
    this.round++; this.t = 0; this.over = 0; this.tiles = null; this.ring = new Ring({ ground: (x, z) => this.ground(x, z), friend: () => false, kill: false, onFall: b => this.fell(b), floorY: -11.5 });
    if (this.arena === 2) { this.tiles = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) this.tiles.push({ x: (i - 4) * 2.6, z: (j - 3) * 2.6, y: 0, st: 0, t: 0, c: (i + j) % 2 }); this.crack = 6; }
    this.crew.forEach((c, i) => { const a = (i + .5) / this.N * TAU, x = Math.cos(a) * 8, z = Math.sin(a) * 5, b = new Body(x, 1.5, z, { ...c, team: i, speed: 6, yaw: Math.atan2(-x, -z), hp: 1e6 }); b.wantYaw = b.yaw; b.i = i; b.name = c.n; b.slot = c.slot; b.human = this.net ? (c.slot !== null ? 1 : 0) : !this.demo && i < this.humans ? i + 1 : 0; b.mine = this.net ? c.slot === this.slot : !!b.human; b.think = rnd(0, .5); this.ring.bodies.push(b); });
    this.ball = { x: 0, y: 1.6, z: 0, ph: rnd(0, 6) }; if (!this.demo && !this.client) $('toasts').textContent = '', Net.banner(`Round ${this.round}`, 'Last one standing', 1.6);
  }
  tileAt(x, z) { const i = Math.round(x / 2.6) + 4, j = Math.round(z / 2.6) + 3; return i < 0 || j < 0 || i > 8 || j > 6 ? null : this.tiles[i * 7 + j]; }
  ground(x, z) { if (this.arena === 2) { const t = this.tileAt(x, z); return t && t.st < 2 ? 0 : VOID; } return Math.abs(x) < this.hw && Math.abs(z) < this.hd ? 0 : VOID; }
  fell(b) { FX.splash(b.x, -11.5, b.z); FX.word(b.x, -8, b.z, 'SPLOOSH', '#e9ffff', 34); shake(.2); if (b.last && !b.last.gone && !this.demo && b.last !== b) Net.say(null, `${b.last.name} dunked ${b.name}`); }
  edge(b) { // nearest way off
    if (this.tiles) { let best = null, bd = 1e9; for (const t of this.tiles) if (t.st >= 2) { const d = Math.hypot(t.x - b.x, t.z - b.z); if (d < bd) { bd = d; best = t; } } const ex = Math.min(this.hw - Math.abs(b.x), this.hd - Math.abs(b.z)); if (best && bd < ex) return [best.x, best.z]; }
    return this.hw - Math.abs(b.x) < this.hd - Math.abs(b.z) ? [Math.sign(b.x || 1) * (this.hw + 2), b.z] : [b.x, Math.sign(b.z || 1) * (this.hd + 2)];
  }
  bot(b, dt) {
    b.think -= dt; const foes = this.ring.bodies.filter(o => o !== b && !o.gone); if (!foes.length) { b.mx = b.mz = 0; b.cheer = .2; return; }
    if (b.heldBy) { b.heldBy && (b.grip -= dt * .25); return; }
    let tx, tz, run = b.speed * .9;
    if (b.held) { const e = this.edge(b); tx = e[0]; tz = e[1]; const d = Math.hypot(tx - b.x, tz - b.z); if (d < 3.6) { b.wantYaw = b.yaw = Math.atan2(tx - b.x, tz - b.z); this.ring.toss(b); b.mx = b.mz = 0; return; } }
    else {
      if (!b.foe || b.foe.gone || b.think <= 0) { b.think = rnd(.8, 2); b.foe = foes.slice().sort((p, q) => (Math.hypot(p.x - b.x, p.z - b.z) - (p.ko > 0 ? 4 : 0)) - (Math.hypot(q.x - b.x, q.z - b.z) - (q.ko > 0 ? 4 : 0)))[Math.random() < .8 ? 0 : Math.random() * foes.length | 0]; }
      tx = b.foe.x; tz = b.foe.z; const d = Math.hypot(tx - b.x, tz - b.z);
      if (d < 1.7) { b.wantYaw = Math.atan2(tx - b.x, tz - b.z); if (b.foe.ko > 0) { if (Math.random() < .06) this.ring.grab(b); } else if (Math.random() < (this.demo ? .06 : .045)) Math.random() < .15 ? b.start('butt', .5) : b.start('punch', .34); if (d < 1.1) run = 0; }
    }
    let dx = tx - b.x, dz = tz - b.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    if (this.ground(b.x + dx * 1.3, b.z + dz * 1.3) <= VOID && !b.held) { const m = this.safe(b); dx = m[0]; dz = m[1]; run = b.speed * .7; }
    if (this.arena === 0 && Math.abs(this.ball.x - b.x) < 4 && Math.abs(this.ball.z - b.z) < 2.6) { dx = 0; dz = b.z > this.ball.z ? 1 : -1; if (this.ground(b.x, b.z + dz * 2) <= VOID) dz = -dz; run = b.speed; }
    if (this.tiles) { const t = this.tileAt(b.x, b.z); if (t && t.st) { const m = this.safe(b); dx = m[0]; dz = m[1]; run = b.speed; if (Math.random() < .02) b.jump(); } }
    b.mx = dx * run; b.mz = dz * run; if (run > .5) b.wantYaw = Math.atan2(dx, dz);
  }
  safe(b) { let bx = 0, bz = 0, bd = 1e9; if (this.tiles) for (const t of this.tiles) if (!t.st) { const d = Math.hypot(t.x - b.x, t.z - b.z); if (d < bd) { bd = d; bx = t.x; bz = t.z; } } const l = Math.hypot(bx - b.x, bz - b.z) || 1; return [(bx - b.x) / l, (bz - b.z) / l]; }
  hears() { return true; }
  keys(b) {
    const K = PADK[b.human - 1], pad = In.pads[this.humans === 1 ? 0 : In.pads.length > 1 ? b.human - 1 : b.human === 2 ? 0 : 9], k = In.k, h = In.hit, one = this.humans === 1; let x = (k[K.rt] ? 1 : 0) - (k[K.lf] ? 1 : 0), z = (k[K.dn] ? 1 : 0) - (k[K.up] ? 1 : 0); if (one) { x += (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0); z += (k.ArrowDown ? 1 : 0) - (k.ArrowUp ? 1 : 0); } if (pad) { x += pad.x; z += pad.y; }
    const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
    const pu = h[K.pu] || (one && In.bhit[0]) || (pad && (pad.hit[2] || pad.hit[7])), bu = h[K.bu] || (pad && pad.hit[3]), ju = h[K.ju] || (pad && pad.hit[0]), gh = k[K.gr] || (one && In.b[2]) || (pad && (pad.now[1] || pad.now[5])); return { x, z, g: gh ? 1 : 0, e: (pu ? 1 : 0) | (bu ? 2 : 0) | (ju ? 4 : 0) };
  }
  human(b, I) {
    const { x, z } = I, pu = I.e & 1, bu = I.e & 2, ju = I.e & 4, gh = I.g; I.e = 0; b.mx = x * b.speed; b.mz = z * b.speed; if (Math.hypot(x, z) > .1) b.wantYaw = Math.atan2(x, z);
    if (b.heldBy) { if (pu || bu || ju) { b.grip -= .22; snd.squeak(); } return; } if (b.ko > 0) { if (pu || ju) b.ko -= .15; return; }
    if (pu) { if (b.held) this.ring.toss(b); else b.start('punch', .32); } if (bu && !b.held) b.start('butt', .48); if (ju) b.jump();
    b.reach = gh && !b.held ? 1 : 0; if (gh && !b.held && !b.gl) { if (this.ring.grab(b)) b.gl = 1; } if (!gh) { if (b.gl && b.held) this.ring.toss(b, .75); b.gl = 0; }
  }
  /* everyone at this computer is out: holding Space runs the rest of the round quickly */
  get idle() { return !this.net && !this.demo && !this.over && this.ring.bodies.every(b => !b.human || b.gone); }
  step(dt) { this.one(dt); if (this.idle && In.k.Space) for (let i = 0; i < 3 && this.idle; i++) this.one(dt); }
  input() { if (this.demo) return; for (const b of this.ring.bodies) if (b.human && !b.gone) { if (b.mine) { const I = this.keys(b); if (this.client) Net.intent(I); else this.human(b, I); } else if (!this.client) this.human(b, this.I[b.slot] || { x: 0, z: 0, g: 0, e: 0 }); } if (!this.net && this.done && (In.hit.Enter || In.hit.Space)) Menu.restart(); }
  ballAt() { const w = this.ball; w.vx = Math.cos(w.ph) * 11.7; w.x = Math.sin(w.ph) * 13; w.z = Math.sin(w.ph * .37) * 5.5; w.y = 1.7 + (1 - Math.cos(w.x / 17)) * 17; }
  drop(dt) { for (const t of this.tiles) if (t.st === 2 && t.y > -30) { t.v = (t.v || 0) + 22 * dt; t.y -= t.v * dt; } }
  one(dt) {
    if (this.client) return this.replay(dt); this.t += dt; const B = this.ring.bodies; for (const b of B) if (!b.gone && !b.human) { if (b.ok || b.heldBy) this.bot(b, dt); else b.mx = b.mz = 0; }
    if (this.t < 1.1 && !this.demo) for (const b of B) { b.mx = b.mz = 0; }
    if (this.arena === 0) { const w = this.ball; if (this.t < 2.5) w.ph = -1.5; w.ph += dt * .9; this.ballAt(); if (w.y < 4) for (const b of B) if (!b.gone && !b.heldBy && Math.hypot(b.x - w.x, b.z - w.z, b.y - w.y) < 2 && (b.ballT || 0) < this.t) { b.ballT = this.t + .7; this.ring.hurt(b, 1, 120, w.vx, 4, (b.z - w.z) * 4, 13, b); shake(.3); } }
    if (this.arena === 1) for (const b of B) if (!b.gone && b.grounded !== undefined && b.y < 1.4 && !b.heldBy && Math.abs(b.x) < 12 && Math.abs(Math.abs(b.z) - 4.2) < 2) b.shift(Math.sign(b.z) * (3 + Math.min(2, this.t * .03)) * dt, 0, 0);
    if (this.tiles) { this.crack -= dt; if (this.crack <= 0) { this.crack = Math.max(.55, 1.8 - this.t * .02); const L = this.tiles.filter(t => !t.st); if (L.length > 5) { const t = L.sort((a, b) => Math.hypot(b.x, b.z) + rnd(-7, 7) - Math.hypot(a.x, a.z))[0]; t.st = 1; t.t = 1.5; } } for (const t of this.tiles) { if (t.st === 1) { t.t -= dt; if (t.t <= 0) { t.st = 2; t.v = 0; snd.hit(.6); } } } this.drop(dt); }
    this.ring.step(dt); const live = B.filter(b => !b.gone);
    if (live.length <= 1 && !this.over) { this.over = .01; if (!live[0] && !this.demo) Net.banner('Nobody wins', 'Everyone went in the sea', 2.2); if (live[0]) { live[0].cheer = 9; this.score[live[0].i]++; if (!this.demo) { const w = this.score[live[0].i] >= this.need; if (w) { this.done = true; snd.ready(); const L = live[0], tally = `First to ${this.need} rounds: ${this.crew.map((c, i) => c.n + ' ' + this.score[i]).join(', ')}`; if (this.net) { Net.finale(p => p.slot === L.slot, 'Undisputed champion', tally, true); Net.finale(p => p.slot !== L.slot, `${L.name} takes the belt`, tally, false); } else Net.finale(null, L.human ? (this.humans > 1 ? `Player ${L.human} takes the belt` : 'Undisputed champion') : `${L.name} takes the belt`, tally, L.human); } else Net.banner(`${live[0].name} wins`, this.crew.map((c, i) => c.n + ' ' + this.score[i]).join('   '), 2.2); } } }
    if (this.over && !this.done) { this.over += dt; if (this.over > 2.8) this.next(); }
    if (this.demo && this.t > 60) this.next();
  }
  draw(d) {
    for (const b of this.ring.bodies) if (!b.gone) { b.draw(d); if (b.human) d.ring(b.x, .04, b.z, .8, b.mine && this.net ? 0xffffff : b.col); }
    if (this.arena === 0) { const w = this.ball; d.sph(w.x, w.y, w.z, 1.25, 0x4a4258); d.cyl(w.x, w.y + 1, w.z, 0, 19, 0, .09, PAL.ink); d.ring(w.x, .05, w.z, 1.3, 0x7a5a50); }
    if (this.arena === 1) for (const g of [-1, 1]) for (let i = 0; i < 9; i++) { let x = ((i * 2.7 + G.time * 3) % 24.3) - 12.15; d.box(x * g, .035, g * 4.2, .5, .03, 3.4, 0, PAL.yel); }
    if (this.tiles) for (const t of this.tiles) if (t.y > -14) { const j = t.st === 1 ? .06 : 0; d.box(t.x + rnd(-j, j), t.y - .9, t.z + rnd(-j, j), 2.54, .9, 2.54, 0, t.st ? PAL.tom : t.c ? 0xfff1d6 : 0xe5d3f5); }
  }
  camera(dt) {
    const L = this.ring.bodies.filter(b => !b.gone); let x = 0, z = 0; for (const b of L) { x += b.x; z += b.z; } if (L.length) { x /= L.length; z /= L.length; } this.camx = lerp(this.camx, x * .35, .03); this.camz = lerp(this.camz || 0, z * .3, .03); G.light(0, 0, 0, 20);
    if (this.demo) { const a = G.time * .12, wide = G.W > 760, off = wide ? 7 : 0; const px = Math.sin(a) * 19, pz = Math.cos(a) * 19; const ox = -Math.cos(a) * off, oz = Math.sin(a) * off; G.look(px + ox, wide ? 8.5 : 14, pz + oz, ox, wide ? 1 : -4, oz); }
    else { const k = Math.max(1, 1.45 / G.cam.aspect); G.look(this.camx, 15.5 * k, 19 * k + this.camz, this.camx, -.4, this.camz); }
  }
  hud(o) {
    if (this.demo) return; const cw = Math.min(150, (G.W - 16) / this.N); this.crew.forEach((c, i) => { const b = this.ring.bodies[i], x = G.W / 2 + (i - (this.N - 1) / 2) * cw + (150 - cw) / 2 * .9, y = G.W < 860 || this.N > 5 ? 66 : 20; o.globalAlpha = b.gone ? .4 : 1; o.fillStyle = '#2a1836'; o.beginPath(); o.roundRect(x - 68, y, cw - 8, 46, 12); o.fill(); o.fillStyle = '#' + c.col.toString(16).padStart(6, '0'); o.beginPath(); o.arc(x - 46, y + 23, 13, 0, 7); o.fill(); o.fillStyle = '#fff1d6'; o.font = '600 14px Rubik,sans-serif'; o.textAlign = 'left'; o.fillText((this.net ? (b.mine ? 'You' : c.n) : (b.human ? 'P' + b.human + ' ' : '') + c.n).slice(0, 12), x - 26, y + 19); for (let k = 0; k < this.need; k++) { o.fillStyle = k < this.score[i] ? '#ffc52e' : '#59456a'; o.beginPath(); o.arc(x - 20 + k * 17, y + 33, 5.5, 0, 7); o.fill(); } o.globalAlpha = 1; });
    if (this.idle) { o.font = '700 16px Rubik,sans-serif'; o.textAlign = 'center'; o.lineWidth = 5; o.strokeStyle = '#2a1836'; const t = In.k.Space ? 'Speeding up' : 'You are out. Hold Space to speed up'; o.strokeText(t, G.W / 2, G.Hh - 40); o.fillStyle = '#ffc52e'; o.fillText(t, G.W / 2, G.Hh - 40); }
    if (this.net) for (const b of this.ring.bodies) if (b.human && !b.mine && !b.gone) { const p = G.project(b.p[0], b.p[1] + .75, b.p[2]); if (p) { o.font = '700 14px Rubik,sans-serif'; o.textAlign = 'center'; o.lineWidth = 4; o.strokeStyle = '#2a1836'; o.strokeText(b.name, p.x, p.y); o.fillStyle = '#fff'; o.fillText(b.name, p.x, p.y); } }
    for (const b of this.ring.bodies) if (b.mine && !b.gone) { const p = G.project(b.p[0], b.p[1] + .9, b.p[2]); if (p) { if (b.heldBy || b.ko > 0) { o.font = '700 15px Rubik,sans-serif'; o.textAlign = 'center'; o.lineWidth = 4; o.strokeStyle = '#2a1836'; o.strokeText('Mash punch!', p.x, p.y - 6); o.fillStyle = '#fff'; o.fillText('Mash punch!', p.x, p.y - 6); } else if (b.stun > 5) { o.fillStyle = '#2a1836'; o.fillRect(p.x - 26, p.y - 10, 52, 8); o.fillStyle = '#ff8fb0'; o.fillRect(p.x - 24, p.y - 8, 48 * b.stun / 100, 4); } } }
  }
  /* ----- online ----- */
  snap() { const w = new Wr(); w.u8(2); w.f32(this.t + this.round * 1000); w.u16(this.round); w.f32(this.t); w.f32(this.ball.ph); w.u8(this.N); for (const b of this.ring.bodies) { w.u8(this.score[b.i]); w.u8((b.gone ? 1 : 0) | (b.ko > 0 ? 2 : 0) | (b.heldBy ? 4 : 0)); w.body(b); } if (this.tiles) for (const t of this.tiles) w.u8(t.st); return w.done(); }
  read(buf) { const r = new Rd(buf); r.u8(); const s = { t: r.f32(), round: r.u16(), rt: r.f32(), ph: r.f32(), b: [], ti: [] }; for (let n = r.u8(); n--;) s.b.push({ score: r.u8(), fl: r.u8(), body: r.body() }); while (!r.end) s.ti.push(r.u8()); if (this.lastR !== undefined && this.lastR !== s.round) { this.tape = new Tape(.07); } this.lastR = s.round; this.tape.add(s); }
  replay(dt) {
    const T = this.tape.at(); if (!T) return; const [A, B, k] = T; if (B.round !== this.round) { this.round = B.round - 1; this.next(); } this.t = B.rt; B.b.forEach((c, i) => { const b = this.ring.bodies[i]; if (!b) return; mixBody(b, A.b[i].body, c.body, k); b.gone = !!(c.fl & 1); b.ko = c.fl & 2 ? 1 : 0; b.heldBy = c.fl & 4 ? 1 : null; this.score[i] = c.score; }); this.ball.ph = lerp(A.ph, B.ph, k); this.ballAt(); if (this.tiles) { B.ti.forEach((s, i) => { this.tiles[i].st = s; }); this.drop(dt); }
  }
  setCrew(l) { l.forEach((c, i) => { Object.assign(this.crew[i], c); const b = this.ring.bodies[i]; b.name = c.n; b.slot = c.slot; b.human = c.slot !== null ? 1 : 0; b.mine = c.slot === this.slot; }); }
  list() { return this.crew.map(c => ({ n: c.n, slot: c.slot })); }
  joined(p) { const i = this.crew.findIndex(c => c.slot === null); if (i >= 0) { const l = this.list(); l[i] = { n: p.name, slot: p.slot }; this.setCrew(l); Net.all({ m: 'crew', l }); } return { arena: this.arena, crew: this.list() }; }
  left(slot) { const l = this.list(), i = l.findIndex(c => c.slot === slot); if (i >= 0) { l[i] = { n: CREW[i].n, slot: null }; this.setCrew(l); Net.all({ m: 'crew', l }); } }
  heard(slot, I) { const o = this.I[slot]; if (o) I.e |= o.e; this.I[slot] = I; }
}
