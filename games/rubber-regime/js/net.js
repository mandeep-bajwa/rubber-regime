/* Online rooms. One player hosts: their browser runs the match, everyone else connects straight to it (PeerJS / WebRTC). */
const SITE = 'https://mandeep-bajwa.github.io/rubber-regime/';
const KINDS = ['war', 'rumble', 'road'];
const Net = {
  MAX: 7, on: false, host: false, slot: 0, tm: 0, players: [], code: '', live: null, kind: 0, acc: 0, uiA: 0, pend: null, rtt: .1,
  can: () => /(^|\.)github\.io$|^127\.|^localhost$/.test(location.hostname),
  cid() { try { let c = sessionStorage.getItem('rr-id'); if (!c) sessionStorage.setItem('rr-id', c = Math.random().toString(36).slice(2)); return c; } catch (e) { return this._c ||= Math.random().toString(36).slice(2); } },
  clean: n => String(n || '').replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 12) || 'Cousin',
  lib() { return window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/peerjs.min.js'; s.onload = ok; s.onerror = () => no(new Error('The connection library did not load. Refresh and try again.')); document.head.append(s); }); },
  mk(id) { const o = window.PEER_OPT || {}; return id ? new Peer(id, o) : new Peer(o); },
  name(slot) { const p = this.players.find(p => p.slot === slot); return p ? p.name : ''; },

  /* ----- opening and joining ----- */
  async open(name) {
    this.leave(true); await this.lib(); const tryIt = n => new Promise((ok, no) => {
      const A = 'ABCDEFGHJKMNPQRSTUVWXYZ', code = Array.from({ length: 5 }, () => A[Math.random() * A.length | 0]).join(''), p = this.mk('rubber-regime-' + code); let up = false; const to = setTimeout(() => { if (!up) { p.destroy(); no(new Error('Could not reach the connection service. Try again in a moment.')); } }, 15000);
      p.on('open', () => { if (up) return; up = true; clearTimeout(to); this.peer = p; this.code = code; ok(); }); p.on('connection', c => this.accept(c)); p.on('disconnected', () => { if (this.peer === p) setTimeout(() => { if (this.peer === p && !p.destroyed && p.disconnected) p.reconnect(); }, 2000); });
      p.on('error', e => { if (up) return; clearTimeout(to); p.destroy(); if (e.type === 'unavailable-id' && n) tryIt(n - 1).then(ok, no); else no(new Error('Could not open a room. Check your connection and try again.')); });
    }); await tryIt(3);
    Object.assign(this, { on: true, host: true, slot: 0, tm: 0, live: null, players: [{ slot: 0, name: this.clean(name), tm: 0 }] }); this.push();
  },
  async join(code, name) {
    code = String(code).toUpperCase().replace(/[^A-Z]/g, ''); if (code.length !== 5) throw new Error('The room code is five letters.'); this.leave(true); await this.lib(); this.last = [code, name];
    /* reaching the connection service and reaching the host each get their own time, and a slow first go is tried once more */
    const knock = () => new Promise((ok, no) => {
      const p = this.mk(); this.peer = p; let up = false; const fail = (t, slow) => { if (up) return; up = true; clearTimeout(to); p.destroy(); if (this.peer === p) this.peer = null; no(Object.assign(new Error(t), { slow })); }; let to = setTimeout(() => fail('Could not reach the connection service. Try again in a moment.', 1), 20000);
      p.on('error', e => fail(e.type === 'peer-unavailable' ? 'No room with that code. Check it with the host.' : 'Connection problem. Try again.', e.type !== 'peer-unavailable'));
      p.on('open', () => { clearTimeout(to); to = setTimeout(() => fail('Could not connect to the host. If it keeps failing, try a different Wi-Fi or a phone hotspot.', 1), 25000); const c = this.conn = p.connect('rubber-regime-' + code, { reliable: true, serialization: 'raw' }); c.on('open', () => c.send(JSON.stringify({ m: 'hi', name: this.clean(name), cid: this.cid() }))); c.on('data', d => { this.seen = performance.now(); if (typeof d !== 'string') { const m = G.mode; if (m && m.client && m.read && new DataView(d).getUint8(0) === (m instanceof War ? 1 : 2)) m.read(d); return; } let m; try { m = JSON.parse(d); } catch (e) { return; } if (m.m === 'full') return fail('That room is full. It holds seven players.'); if (!up && m.m === 'lobby') { up = true; clearTimeout(to); Object.assign(this, { on: true, host: false, code }); ok(); } this.fromHost(m); }); c.on('close', () => { if (up && this.conn === c) this.lost(); else fail('The host closed the connection.'); }); });
    });
    const me = this.last; try { await knock(); } catch (e) { if (!e.slow || this.last !== me) throw e; Lobby.err('Still connecting...'); await knock(); }
  },
  accept(c) {
    let p = null; c.on('data', d => {
      let m; if (typeof d !== 'string' || d.length > 20000) return; try { m = JSON.parse(d); } catch (e) { return; } if (!m || typeof m !== 'object') return;
      if (m.m === 'hi' && !p) { const old = this.players.find(q => q.cid && q.cid === m.cid); if (old) this.gone(old, true); let s = 1; while (this.players.some(q => q.slot === s)) s++; if (s >= this.MAX) { c.send(JSON.stringify({ m: 'full' })); return setTimeout(() => c.close(), 500); } const n0 = [0, 1].map(t => this.players.filter(q => q.tm === t).length); p = { slot: s, name: this.uniq(this.clean(m.name)), tm: old ? old.tm : this.live === 'war' && G.mode && !(G.mode.vs || (Menu.saved && Menu.saved.vs)) ? 0 : this.live && n0[1] ? (n0[1] < n0[0] ? 1 : 0) : 0, cid: m.cid, conn: c, rtt: .1, seen: performance.now() }; this.players.push(p); this.players.sort((a, b) => a.slot - b.slot); this.push(); this.say(q => q !== p, `${p.name} joined`); if (this.live && G.mode && !G.mode.demo && !G.mode.done) this.begin(p, this.live, G.mode.joined(p)); return; }
      if (p) { p.seen = performance.now(); this.fromPlayer(p, m); }
    }); c.on('close', () => { if (p && this.players.includes(p)) this.gone(p); });
  },
  uniq(n) { let k = 2, r = n; while (this.players.some(p => p.name.toLowerCase() === r.toLowerCase())) r = n.slice(0, 10) + ' ' + k++; return r; },
  gone(p, quiet) { this.players = this.players.filter(q => q !== p); try { p.conn.close(); } catch (e) { } if (G.mode && G.mode.left && this.live) G.mode.left(p.slot); if (Menu.saved && Menu.saved.left) Menu.saved.left(p.slot); this.push(); if (!quiet) this.say(null, `${p.name} left`); },
  leave(quiet) { if (this.host) this.all({ m: 'over' }); const p = this.peer; this.peer = this.conn = null; Object.assign(this, { on: false, host: false, slot: 0, tm: 0, live: null, players: [], pend: null }); REC.list.length = 0; if (p) setTimeout(() => p.destroy(), quiet ? 0 : 300); },
  lost() { const l = this.last; this.leave(true); Menu.show(); $('end').querySelector('h2').textContent = 'Lost the host'; $('end').querySelector('p').textContent = 'The host closed the game or the connection dropped.'; $('eA').hidden = false; $('eA').textContent = 'Rejoin'; $('eM').hidden = false; $('eM').textContent = 'Main menu'; $('end').hidden = false; Menu.rejoin = l; },

  /* ----- messages ----- */
  raw(p, d) { try { if (p.conn && p.conn.open) p.conn.send(d); } catch (e) { } },
  send(m) { if (this.conn && this.conn.open) try { this.conn.send(JSON.stringify(m)); } catch (e) { } },
  to(slot, m) { const p = this.players.find(p => p.slot === slot && p.conn); if (p) this.raw(p, JSON.stringify(m)); },
  all(m) { const s = JSON.stringify(m); for (const p of this.players) if (p.conn) this.raw(p, s); },
  toTeam(tm, m) { if (this.host) for (const p of this.players) if (p.tm === tm && p.conn) this.raw(p, JSON.stringify(m)); },
  say(f, t, bad, s) { const me = { slot: 0, tm: this.tm }; if (!f || f(this.on ? this.players[0] || me : me)) { toast(t, bad); if (s && snd[s]) snd[s](); } if (this.host) for (const p of this.players) if (p.conn && (!f || f(p))) this.raw(p, JSON.stringify({ m: 't', t, b: bad ? 1 : 0, s })); },
  banner(a, b, t) { banner(a, b, t); if (this.host) this.all({ m: 'ban', a, b, t }); },
  finale(f, t, p, good) { const me = { slot: 0, tm: this.tm }; if (!f || f(this.players[0] || me)) endCard(t, p, good); if (this.host) for (const q of this.players) if (q.conn && (!f || f(q))) this.raw(q, JSON.stringify({ m: 'end', t, p, g: good ? 1 : 0 })); },
  push() { const L = { m: 'lobby', pl: this.players.map(p => ({ slot: p.slot, name: p.name, tm: p.tm })), kind: this.kind, o: [opt.diff, opt.arena, opt.route], live: this.live }; if (this.host) for (const p of this.players) if (p.conn) this.raw(p, JSON.stringify({ ...L, you: p.slot })); Lobby.draw(); },
  lag(slot) { const r = slot ? (this.players.find(p => p.slot === slot) || { rtt: .1 }).rtt : this.rtt; return clamp(r / 2, 0, .3); },

  fromPlayer(p, m) {
    const M = G.mode, num = o => Object.values(o).every(v => typeof v !== 'number' || isFinite(v));
    if (m.m === 'ping') return this.raw(p, JSON.stringify({ m: 'pong', k: m.k })); if (m.m === 'pong') { p.rtt = lerp(p.rtt, clamp((performance.now() - m.k) / 1000, 0, 1), .3); return; }
    if (m.m === 'tm' && !this.live) { p.tm = m.v ? 1 : 0; return this.push(); } if (!this.live || !M || M.demo) return;
    if (m.m === 'cmd' && M instanceof War && m.c && num(m.c) && (!m.c.ids || Array.isArray(m.c.ids)) && (m.c.c !== 'order' || (Array.isArray(m.c.ids) && ['move', 'amove', 'atk', 'haul', 'stop'].includes(m.c.k) && (m.c.k === 'stop' || m.c.k === 'atk' || m.c.k === 'haul' || (typeof m.c.x === 'number' && typeof m.c.z === 'number'))))) return M.exec(p.slot, p.tm, m.c);
    if (m.m === 'i' && M.heard && !(M instanceof Road)) { const I = {}; for (const k of ['f', 'r', 'x', 'z']) I[k] = clamp(+m[k] || 0, -1, 1); I.yaw = +m.yaw || 0; I.g = m.g ? 1 : 0; I.e = m.e & 7; return M.heard(p.slot, I); }
    if (M instanceof Road && ['rs', 'sw', 'by'].includes(m.m)) M.heard(p.slot, m);
  },
  fromHost(m) {
    const M = G.mode;
    if (m.m === 'ping') return this.send({ m: 'pong', k: m.k }); if (m.m === 'pong') { this.rtt = lerp(this.rtt, clamp((performance.now() - m.k) / 1000, 0, 1), .3); return; }
    if (m.m === 'lobby') { this.players = m.pl; this.slot = m.you; this.kind = m.kind; this.o = m.o; const me = m.pl.find(p => p.slot === m.you); this.tm = me ? me.tm : 0; const was = this.live; this.live = m.live; if (was && !m.live) Menu.lobby(); else Lobby.draw(); return; }
    if (m.m === 'over') return this.lost(); if (m.m === 'start') { this.live = m.k; Menu.play(m.k, { ...m.o, client: true, slot: this.slot }); return; }
    if (m.m === 't') { toast(m.t, m.b); if (m.s && snd[m.s]) snd[m.s](); return; } if (m.m === 'ban') return banner(m.a, m.b, m.t); if (m.m === 'end') return endCard(m.t, m.p, m.g); if (!M || !M.client) return;
    if (m.m === 'ev') { for (const [k, n, ...a] of m.l) { if (k === 'f' && FX[n]) FX[n](...a); if (k === 's' && snd[n]) { G.em = a[0] === null ? null : [a[0], a[1]]; snd[n](); G.em = null; } } return; }
    if (m.m === 'crew' && M.setCrew) return M.setCrew(m.l); if (m.m === 'ui' && M.setUI) return M.setUI(m); if (m.m === 'out' && M.drop) return M.drop(m.t);
    if (m.m === 'mark' && M.ping) return M.ping(m.x, m.z); if (M instanceof Road) { if (m.m === 'rd') M.readRd(m); if (m.m === 'hit') M.took(m); if (m.m === 'wp') { M.me.wp = m.v; if (m.v) { snd.ready(); toast('You grabbed a club'); } } if (m.m === 'bust') { M.done = true; M.me.out = true; } }
  },
  intent(I) { const p = this.pend; this.pend = { ...I, e: I.e | (p ? p.e : 0) }; },

  /* ----- starting a match (host) ----- */
  begin(p, k, o) { p.in = true; this.raw(p, JSON.stringify({ m: 'start', k, o: { ...o, tm: p.tm } })); },
  start(k, extra) {
    if (!this.host) return; let o; const crew = n => { const L = this.players.map(p => ({ n: p.name, slot: p.slot })); const B = k === 'road' ? FOES.map(f => f[0]) : CREW.map(c => c.n); for (let i = 0; L.length < n; i++) if (!L.some(c => c.n === B[i % B.length])) L.push({ n: B[i % B.length], slot: null }); return L; };
    if (k === 'war') { if (!this.players.some(p => p.tm === 0)) this.players.forEach(p => p.tm = 0); this.tm = this.players[0].tm; o = { diff: opt.diff, vs: this.players.some(p => p.tm === 1) }; } if (k === 'rumble') o = { arena: opt.arena, crew: crew(Math.max(4, this.players.length)) }; if (k === 'road') o = { route: opt.route, crew: crew(7), seed: Math.random() * 2e9 | 0, ...extra };
    this.live = k; this.push(); for (const p of this.players) if (p.conn) this.begin(p, k, o); REC.list.length = 0; Menu.play(k, { ...o, slot: 0, tm: this.tm });
  },
  resume(w) { this.live = 'war'; this.push(); for (const p of this.players) if (p.conn) this.begin(p, 'war', w.joined(p)); REC.list.length = 0; },

  /* ----- regular traffic, called every frame ----- */
  tick(dt) {
    if (!this.on) return; const M = G.mode, now = performance.now(); this.pa = (this.pa || 0) + dt; this.acc += dt;
    if (this.pa > 1) { this.pa = 0; if (this.host) { this.all({ m: 'ping', k: now }); for (const p of this.players.slice()) if (p.conn && now - p.seen > 14000) this.gone(p); } else { this.send({ m: 'ping', k: now }); if (now - this.seen > 14000) return this.lost(); } }
    if (!this.live || !M || M.demo) return; const war = M instanceof War, road = M instanceof Road;
    if (this.host) {
      if (this.acc < (war ? 1 / 12 : road ? 1 / 20 : 1 / 30)) return; this.acc = 0; const P = this.players.filter(p => p.conn && p.in); if (!P.length) { REC.list.length = 0; return; } const S = M.snap(), d = road ? JSON.stringify(S) : S;
      for (const p of P) { const l = REC.list.filter(e => e[0] !== p.slot).map(e => e.slice(1)); const dc = p.conn.dataChannel; if (!dc || dc.bufferedAmount < 150000) { this.raw(p, d); if (l.length) this.raw(p, JSON.stringify({ m: 'ev', l })); } } REC.list.length = 0;
      if (war && (this.uiA += war ? 1 / 12 : 0) > .3) { this.uiA = 0; this.all(M.uiState()); }
    } else if (road) { if (this.acc > 1 / 20 && M.synced) { this.acc = 0; this.send({ m: 'rs', a: M.pack(M.me) }); } }
    else if (this.pend && (this.pend.e || this.acc > 1 / 30)) { this.acc = 0; this.send({ m: 'i', ...this.pend }); this.pend = null; }
  }
};
/* keep a hosted match alive when the host switches tabs */
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' }))); w.onmessage = () => { if (document.hidden && Net.on && G.r) beat(performance.now(), false); }; } catch (e) { }

const Lobby = {
  draw() {
    if ($('lob').hidden) return; const L = $('lobP'); L.textContent = ''; $('lobC').textContent = Net.code; const H = Net.host, kd = Net.kind;
    for (const p of Net.players) { const li = document.createElement('li'), dot = document.createElement('i'), n = document.createElement('span'); dot.style.background = '#' + (kd ? CREW[Net.players.indexOf(p)].col : TEAM[p.tm].c).toString(16).padStart(6, '0'); n.textContent = p.name + (p.slot === 0 ? ' (host)' : '') + (p.slot === Net.slot ? ', you' : ''); li.append(dot, n); if (!kd) { const me = p.slot === Net.slot, t = document.createElement(me ? 'button' : 'em'); t.textContent = me ? `${TEAM[p.tm].n}: switch` : TEAM[p.tm].n; if (me) t.onclick = () => { if (H) { p.tm = Net.tm = 1 - p.tm; Net.push(); } else Net.send({ m: 'tm', v: 1 - p.tm }); }; li.append(t); } L.append(li); }
    const o = H ? [opt.diff, opt.arena, opt.route] : Net.o || [0, 0, 0]; $('lobO').hidden = !H; $('lobS').hidden = !H; for (const [i, id] of ['lDiff', 'lAr', 'lRd'].entries()) $(id).hidden = i !== kd; [...$('lKind').children].forEach((b, i) => b.setAttribute('aria-pressed', i === kd)); for (const [i, id] of ['lDiff', 'lAr', 'lRd'].entries()) [...$(id).children].forEach((b, j) => b.setAttribute('aria-pressed', j === o[i]));
    const vs = Net.players.some(p => p.tm === 1) && Net.players.some(p => p.tm === 0); $('lobT').textContent = (H ? '' : `Waiting for the host. Next up: ${['War', 'Rumble', 'Highway'][kd]}, ${[DIFF, ARENAS, ROADS][kd][o[kd]].n}. `) + (kd === 0 ? (vs ? 'Tomatoes against Plums. Each side shares one base, one bank and one army.' : 'Everyone shares one base against the computer. Switch someone to the Plums for a cousin war.') : kd === 1 ? 'Everyone for themselves. Bots fill in up to four fighters.' : 'Everyone for themselves. Bots fill the empty bikes.');
  },
  err(t) { $('onE').textContent = t || ''; },
  async go(f) { snd.init(); this.err(''); const n = Net.clean($('onN').value); if (!$('onN').value.trim()) { this.err('Type your name first.'); return $('onN').focus(); } try { localStorage.setItem('rr-name', n); } catch (e) { } $('onH').disabled = $('onJ').disabled = true; this.err('Connecting...'); try { await f(n); this.err(''); if (!Net.live) Menu.lobby(); } catch (e) { Net.leave(true); this.err(e.message); } $('onH').disabled = $('onJ').disabled = false; }
};
