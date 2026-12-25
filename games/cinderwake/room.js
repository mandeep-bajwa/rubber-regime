var LOCALROOM = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all2) => {
    for (var name2 in all2)
      __defProp(target, name2, { get: all2[name2], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // netlify/server/rooms.mjs
  var rooms_exports = {};
  __export(rooms_exports, {
    GRACE: () => GRACE,
    KEEP: () => KEEP,
    TURN: () => TURN,
    gone: () => gone,
    hear: () => hear,
    stats: () => stats
  });

  // ../../../tmp/shim/crypto.js
  var randomBytes = (n) => {
    const b = crypto.getRandomValues(new Uint8Array(n));
    return { toString: () => [...b].map((v) => v.toString(16).padStart(2, "0")).join("") };
  };
  var randomInt = (a, b) => b === void 0 ? Math.floor(Math.random() * a) : a + Math.floor(Math.random() * (b - a));

  // netlify/server/rooms.mjs
  var TURN = 200;
  var GRACE = 15e3;
  var KEEP = 8e3;
  var LET = "ABCDEFGHJKMNPQRSTUVWXYZ";
  var MAXP = 6;
  var MAXR = 60;
  var rooms = /* @__PURE__ */ new Map();
  var timer = null;
  var int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  var name = (s) => (typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g, "").trim().slice(0, 16) : "") || "Commander";
  var code = () => {
    for (; ; ) {
      let c = "";
      for (let i = 0; i < 4; i++) c += LET[randomInt(LET.length)];
      if (!rooms.has(c)) return c;
    }
  };
  var put = (p, m) => {
    if (p.con) {
      try {
        p.con.send(JSON.stringify(m));
      } catch (e) {
      }
    }
  };
  var all = (r, m) => {
    const s = JSON.stringify(m);
    for (const p of r.ps) if (p.con) {
      try {
        p.con.send(s);
      } catch (e) {
      }
    }
  };
  var people = (r) => r.ps.filter((p) => !p.gone);
  var stats = () => ({ rooms: rooms.size, people: [...rooms.values()].reduce((n, r) => n + r.ps.filter((p) => p.con).length, 0) });
  var CFG = { ty: [0, 3], bots: [0, 5], lv: [0, 3], map: [0, 9], big: [0, 5], md: [0, 5], cr: [0, 1], sp: [0, 1], gh: [0, 1] };
  var GMAX = 8;
  var cap = (r) => r.gal ? GMAX : MAXP;
  var gcmd = (r, c) => {
    const g = r.g;
    if (!g) return;
    g.k++;
    g.log.push([g.k, c]);
    all(r, { t: "g", k: g.k, c });
  };
  var glog = (r) => ({ t: "gl", id: r.g.id, seed: r.g.seed, lv: r.g.lv, k0: r.g.k0, base: r.g.base, l: r.g.log });
  var gin = (r, p) => {
    if (p.gin) return;
    p.gin = 1;
    gcmd(r, [-1, "in", p.s, p.n]);
  };
  var gout = (r, p) => {
    if (!p.gin) return;
    p.gin = 0;
    gcmd(r, [-1, "out", p.s]);
  };
  var okSnap = (s) => typeof s === "string" && s.length > 50 && s.length < 58e3 && s[0] === "{";
  function gstart(r, lv, base) {
    r.g = { id: randomBytes(4).toString("hex"), seed: 1 + randomInt(99998), lv, k: 0, k0: 0, base: base || "", log: [] };
    r.st = "gal";
    all(r, glog(r));
    if (base) gcmd(r, [-1, "new"]);
    for (const p of r.ps) {
      p.gin = 0;
      if (!p.gone && p.con) gin(r, p);
    }
    tick();
  }
  function gfight(r, m) {
    if (r.st !== "gal" || m.id === r.g.bid || !int(m.id, 0, 1e7) || !int(m.big, 0, 5) || !int(m.map, 0, 9) || !int(m.lv, 0, 3) || !int(m.bots, 1, 2) || !int(m.f, 0, 1) || !int(m.foe, 1, 3) || !int(m.cash, 0, 6e4) || !int(m.vt, 0, 10) || !int(m.fr, 0, 1) || !int(m.g, 0, 30)) return;
    const ps = r.ps.filter((p) => !p.gone && p.con), n = m.fr ? Math.min(1, ps.length) : Math.min(4, 6 - m.bots, ps.length), A = [];
    if (m.fr) m.bots = 1;
    if (!n) return;
    r.g.bid = m.id;
    for (let i = 0; i < n; i++) {
      const ss = ps.filter((p, j) => j % n === i);
      A.push({ f: ss[0].f, sp: ss[0].sp, tm: 0, ss: ss.map((p) => p.s), c: i });
    }
    for (let i = 0; i < m.bots; i++) A.push({ ai: 1, f: m.f, sp: 0, tm: 1, ss: [], c: 4 + i, foe: m.foe });
    for (const p of r.ps) {
      p.done = ps.includes(p) ? 0 : 1;
      p.out = 0;
    }
    r.st = "play";
    r.turn = 0;
    r.hist = [];
    r.cur = [];
    r.hs = /* @__PURE__ */ new Map();
    r.at = Date.now();
    r.wait = 0;
    r.win = void 0;
    r.meta = { t: "go", c: r.code, id: randomBytes(4).toString("hex"), seed: 1 + randomInt(9998), cfg: { ty: 2, bots: m.bots, lv: m.lv, map: m.map, big: m.big, md: 0, cr: 0, sp: 1, gh: 1 }, gal: { cash: m.cash, vt: m.vt, foe: m.foe, fr: m.fr, g: m.g }, A, ps: ps.map((p) => ({ s: p.s, n: p.n })) };
    all(r, r.meta);
    news(r);
    tick();
  }
  function tidy(r) {
    if (r.gal) {
      r.total = 0;
      return;
    }
    const c = r.cfg, n = people(r).length, own = c.ty === 3 ? 1 : n;
    c.bots = Math.max(c.ty > 1 ? 1 : n < 2 ? 1 : 0, Math.min(c.bots, MAXP - own));
    if (c.md === 4 && c.ty < 2) c.md = 0;
    r.total = own + c.bots;
  }
  var view = (r) => ({ t: "room", c: r.code, host: r.host, st: r.st, gal: r.gal ? 1 : 0, cfg: r.cfg, total: r.total, ps: people(r).map((p) => ({ s: p.s, n: p.n, f: p.f, sp: p.sp, tm: p.tm, on: !!p.con, busy: r.st === "play" && !p.done })) });
  var news = (r) => {
    tidy(r);
    all(r, view(r));
  };
  function drop(r, p) {
    p.gone = 1;
    if (r.st === "play") {
      if (!p.out && !p.done) {
        r.cur.push([-1, "G", p.s]);
        p.out = 1;
      }
    }
    if (r.g) gout(r, p);
    if (r.host === p.s) {
      const h = r.ps.find((q) => !q.gone && q.con) || people(r)[0];
      if (h) r.host = h.s;
    }
    if (r.st === "lobby") r.ps = r.ps.filter((q) => q !== p);
  }
  function deal(r) {
    const c = r.cfg, ps = people(r), A = [], mix = (l) => {
      for (let i = l.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [l[i], l[j]] = [l[j], l[i]];
      }
      return l;
    };
    if (c.ty === 3) A.push({ f: (ps.find((p) => p.s === r.host) || ps[0]).f, sp: (ps.find((p) => p.s === r.host) || ps[0]).sp, tm: 0, ss: ps.map((p) => p.s) });
    else for (const p of ps) A.push({ f: p.f, sp: p.sp, tm: c.ty === 1 ? p.tm : c.ty === 2 ? 0 : A.length, ss: [p.s] });
    for (let i = 0; i < c.bots; i++) {
      const n0 = A.filter((a) => a.tm === 0).length, n1 = A.filter((a) => a.tm === 1).length;
      A.push({ ai: 1, f: randomInt(2), sp: 0, tm: c.ty === 0 ? A.length : c.ty === 1 ? n0 < n1 ? 0 : 1 : 1, ss: [] });
    }
    A.forEach((a, i) => {
      a.c = i;
    });
    if (new Set(A.map((a) => a.tm)).size < 2) return null;
    mix(A);
    if (c.ty) A.sort((a, b) => a.tm - b.tm);
    return A;
  }
  function go(r) {
    const A = deal(r);
    if (!A) return "Put at least one player or computer on each team.";
    for (const p of r.ps) {
      p.done = 0;
      p.out = 0;
    }
    r.st = "play";
    r.turn = 0;
    r.hist = [];
    r.cur = [];
    r.hs = /* @__PURE__ */ new Map();
    r.at = Date.now();
    r.wait = 0;
    r.meta = { t: "go", c: r.code, id: randomBytes(4).toString("hex"), seed: 1 + randomInt(9998), cfg: { ...r.cfg }, A, ps: people(r).map((p) => ({ s: p.s, n: p.n })) };
    all(r, r.meta);
    tick();
    return "";
  }
  function done(r) {
    if (r.st === "play" && !r.ps.some((p) => !p.gone && !p.done)) {
      if (r.gal) {
        r.st = "gal";
        r.hist = [];
        r.meta = null;
        const w = r.win;
        r.win = void 0;
        r.g.bid = 0;
        gcmd(r, [-1, "res", w ? 1 : 0]);
        news(r);
        return;
      }
      r.st = "lobby";
      r.ps = r.ps.filter((p) => !p.gone);
      r.hist = [];
      if (r.ps.length) {
        if (!r.ps.some((p) => p.s === r.host)) r.host = r.ps[0].s;
      }
      news(r);
    }
  }
  function beat() {
    const now = Date.now();
    for (const r of rooms.values()) {
      for (const p of [...r.ps]) if (!p.con && !p.gone && now - p.off > (r.st === "lobby" ? 2e4 : GRACE)) {
        drop(r, p);
        news(r);
        done(r);
      }
      if (!r.ps.some((p) => p.con)) {
        r.idle = r.idle || now;
        if (now - r.idle > 12e4) rooms.delete(r.code);
        if (r.st === "play") {
          r.at = now;
        }
        continue;
      }
      r.idle = 0;
      if (r.st !== "play") continue;
      if (r.wait) {
        if (now < r.wait) {
          r.at = now;
          continue;
        }
        r.wait = 0;
        r.at = now;
      }
      let n = 0;
      while (now - r.at >= TURN && n++ < 10) {
        r.at += TURN;
        const l = r.cur;
        r.cur = [];
        const k = r.turn++;
        if (l.length) {
          r.hist.push([k, l]);
          while (r.hist.length && r.hist[0][0] < k - KEEP) r.hist.shift();
        }
        all(r, { t: "t", k, l });
      }
      if (n > 10) r.at = now;
    }
    if (!rooms.size) {
      clearInterval(timer);
      timer = null;
    }
  }
  function tick() {
    if (!timer) timer = setInterval(beat, 25);
  }
  var gjoin = (r, p, m) => {
    if (!r.g) return;
    if (m.gid === r.g.id && int(m.gk, r.g.k0, r.g.k)) put(p, { t: "gl", id: r.g.id, more: 1, l: r.g.log.filter((q) => q[0] > m.gk) });
    else put(p, glog(r));
    gin(r, p);
  };
  var since = (r, k) => ({ t: "cat", k: r.turn, l: r.hist.filter((h) => h[0] >= k) });
  function gone(con) {
    const r = con.room, p = con.p;
    if (!p || p.con !== con) return;
    p.con = null;
    p.off = Date.now();
    con.p = null;
    if (rooms.has(r.code)) news(r);
  }
  function hear(con, text) {
    if (typeof text !== "string" || text.length > 6e4) return;
    const now = Date.now();
    con.w = con.w && now - con.w < 1e3 ? con.w : now;
    con.n = con.w === now ? 1 : (con.n || 0) + 1;
    if (con.n > 60) return;
    let m;
    try {
      m = JSON.parse(text);
    } catch (e) {
      return;
    }
    if (!m || typeof m !== "object") return;
    const say = (s) => {
      try {
        con.send(JSON.stringify({ t: "err", s }));
      } catch (e) {
      }
    };
    if (m.t === "ping") {
      try {
        con.send('{"t":"pong"}');
      } catch (e) {
      }
      return;
    }
    let r = con.room, p = con.p;
    if (!p) {
      const c = typeof m.c === "string" ? m.c.toUpperCase() : "";
      const sit = (room) => {
        const used = new Set(room.ps.map((q2) => q2.s));
        let s = 0;
        while (used.has(s)) s++;
        const t = people(room), q = { s, tok: randomBytes(12).toString("hex"), n: name(m.n), f: m.f === 1 ? 1 : 0, sp: int(m.sp, 0, 2) ? m.sp : 0, tm: t.filter((x) => x.tm === 0).length > t.filter((x) => x.tm === 1).length ? 1 : 0, con, off: 0 };
        room.ps.push(q);
        con.room = room;
        con.p = q;
        q.done = 1;
        put(q, { t: "you", s, tok: q.tok, c: room.code });
        news(room);
        gjoin(room, q, {});
        tick();
      };
      if (m.t === "new") {
        if (rooms.size >= MAXR) return say("Every room is taken right now. Try again in a few minutes.");
        r = { code: code(), ps: [], host: 0, st: "lobby", cfg: { ty: 0, bots: 1, lv: 1, map: 0, big: 0, md: 0, cr: 0, sp: 1, gh: 1 }, cur: [], hist: [], turn: 0, gal: m.gal ? 1 : 0 };
        rooms.set(r.code, r);
        sit(r);
        return;
      }
      r = rooms.get(c);
      if (m.t === "join") {
        if (!r) return say("No room with that code. Check the four letters.");
        if (r.st === "play" && !r.gal) return say("That battle has already started. Ask them to tell you when it ends.");
        if (r.gal) r.ps = r.ps.filter((q) => !q.gone || r.st === "play" && !q.done);
        if (r.ps.length >= cap(r)) return say("That room is full. " + (r.gal ? "Eight" : "Six") + " players is the limit.");
        sit(r);
        return;
      }
      if (m.t === "back") {
        if (!r && m.meta && Array.isArray(m.meta.A) && Array.isArray(m.meta.ps) && m.meta.ps.length <= MAXP && m.meta.cfg && /^[A-Z]{4}$/.test(c) && int(m.k, 0, 1e6) && rooms.size < MAXR && Object.keys(CFG).every((q) => int(m.meta.cfg[q], ...CFG[q]))) {
          r = { code: c, ps: [], host: int(m.host, 0, 5) ? m.host : 0, st: "play", cfg: { ...m.meta.cfg }, cur: [], hist: [], turn: 0, hs: /* @__PURE__ */ new Map(), at: now, wait: now + (globalThis.P2PWAIT || 3e3), meta: m.meta, fresh: 1 };
          for (const q of m.meta.ps.slice(0, MAXP)) if (int(q.s, 0, 5)) r.ps.push({ s: q.s, tok: null, n: name(q.n), f: 0, sp: 0, tm: 0, con: null, off: now });
          rooms.set(c, r);
          tidy(r);
          tick();
        }
        if (!r && okSnap(m.gs) && int(m.gk, 0, 1e7) && int(m.lv, 0, 5) && /^[a-f0-9]{8}$/.test(m.gid) && int(m.s, 0, GMAX - 1) && /^[A-Z]{4}$/.test(c) && rooms.size < MAXR) {
          r = { code: c, ps: [], host: m.s, st: "gal", gal: 1, fresh: 1, cfg: { ty: 2, bots: 1, lv: 1, map: 0, big: 0, md: 0, cr: 0, sp: 1, gh: 1 }, cur: [], hist: [], turn: 0, g: { id: randomBytes(4).toString("hex"), seed: 1, lv: m.lv, k: m.gk, k0: m.gk, base: m.gs, log: [] } };
          rooms.set(c, r);
          gcmd(r, [-1, "new"]);
          tick();
        }
        if (r && r.gal && r.fresh && int(m.s, 0, GMAX - 1) && !r.ps.some((q) => q.s === m.s)) {
          r.ps.push({ s: m.s, tok: null, n: name(m.n), f: m.f === 1 ? 1 : 0, sp: 0, tm: 0, con: null, off: now, gin: 0, done: 1 });
        }
        if (!r) return say("That room has closed.");
        p = r.ps.find((q) => typeof m.tok === "string" && m.tok.length === 24 && (q.tok === m.tok || r.fresh && q.tok === null && q.s === m.s));
        if (!p) return say("That room has closed.");
        p.tok = m.tok;
        if (p.con && p.con !== con) {
          const o = p.con;
          o.p = null;
          try {
            o.close();
          } catch (e) {
          }
        }
        p.con = con;
        con.room = r;
        con.p = p;
        if (r.fresh && r.wait && int(m.k, 0, 1e6) && m.k > r.turn) {
          r.turn = m.k;
          r.hist = Array.isArray(m.l) ? m.l.filter((h) => Array.isArray(h) && int(h[0], 0, 1e6) && Array.isArray(h[1])).slice(-300) : [];
          for (const q of r.ps) if (q.con && q !== p) put(q, since(r, 0));
        }
        if (p.gone) {
          p.gone = 0;
        }
        if (p.out && !p.done) {
          p.out = 0;
          r.cur.push([-1, "B", p.s]);
        }
        put(p, { t: "you", s: p.s, tok: p.tok, c: r.code });
        gjoin(r, p, m);
        if (r.gal && r.st === "play" && !p.done && m.id !== r.meta.id) {
          if (r.turn > KEEP - 10) {
            p.done = 1;
          } else {
            put(p, r.meta);
            put(p, since(r, 0));
          }
        }
        if (r.st === "play" && int(m.k, 0, 1e6) && m.k < r.turn - KEEP) {
          say("That battle has closed to late returns.");
          return;
        }
        if (r.st === "play" && !p.done && m.id === (r.meta && r.meta.id)) put(p, since(r, int(m.k, 0, 1e6) ? m.k : 0));
        news(r);
        return;
      }
      return;
    }
    const boss = r.host === p.s;
    if (m.t === "c" && r.st === "play" && !p.done) {
      if (!Array.isArray(m.l)) return;
      for (const c of m.l.slice(0, 40)) if (Array.isArray(c) && typeof c[0] === "string" && JSON.stringify(c).length < 3e3 && r.cur.length < 400) r.cur.push([p.s, ...c]);
    } else if (m.t === "h" && r.st === "play") {
      if (!int(m.k, 0, 1e6) || !Number.isInteger(m.h)) return;
      let h = r.hs.get(m.k);
      if (!h) {
        r.hs.set(m.k, h = { v: m.h });
        r.hs.delete(m.k - 400);
      } else if (h.v !== m.h) put(p, { t: "off" });
    } else if (m.t === "over" && r.st === "play") {
      if (m.q && !p.done && !p.out) {
        r.cur.push([-1, "G", p.s]);
        p.out = 1;
      }
      p.done = 1;
      if (r.gal && !m.q && !p.out && r.win === void 0) r.win = m.w ? 1 : 0;
      put(p, view(r));
      done(r);
      if (r.st === "play") news(r);
    } else if (m.t === "bye") {
      con.p = null;
      p.con = null;
      drop(r, p);
      news(r);
      done(r);
      if (!people(r).length) rooms.delete(r.code);
    } else if (m.t === "g" && r.g) {
      if (Array.isArray(m.c) && typeof m.c[0] === "string" && m.c.length < 7 && JSON.stringify(m.c).length < 200) gcmd(r, [p.s, ...m.c]);
    } else if (m.t === "snap" && r.g) {
      if (okSnap(m.s) && int(m.k, r.g.k0 + 1, r.g.k)) {
        r.g.k0 = m.k;
        r.g.base = m.s;
        r.g.log = r.g.log.filter((q) => q[0] > m.k);
      }
    } else if (m.t === "gh" && r.g) {
      if (!int(m.k, 0, 1e7) || !Number.isInteger(m.h)) return;
      const h = r.g.hs || (r.g.hs = /* @__PURE__ */ new Map()), v = h.get(m.k);
      if (v === void 0) {
        h.set(m.k, m.h);
        if (h.size > 60) h.delete(h.keys().next().value);
      } else if (v !== m.h) put(p, glog(r));
    } else if (m.t === "fight" && r.g) gfight(r, m);
    else if (m.t === "me" && r.st === "gal") {
      if (m.n !== void 0) p.n = name(m.n);
      if (int(m.f, 0, 1)) p.f = m.f;
      if (int(m.sp, 0, 2)) p.sp = m.sp;
      news(r);
    } else if (m.t === "kick" && r.st === "gal" && boss) {
      const q = r.ps.find((x) => x.s === m.s && x !== p);
      if (q) {
        put(q, { t: "out", s: "The room leader removed you." });
        if (q.con) q.con.p = null;
        q.con = null;
        q.tok = "x";
        drop(r, q);
        news(r);
      }
    } else if (r.st === "play" || r.st === "gal") return;
    else if (m.t === "gstart" && r.gal && boss) {
      if (m.base !== void 0 && !okSnap(m.base)) return say("That saved galaxy could not be read.");
      gstart(r, int(m.lv, 0, 5) ? m.lv : 1, m.base);
      news(r);
    } else if (m.t === "me") {
      if (m.n !== void 0) p.n = name(m.n);
      if (int(m.f, 0, 1)) p.f = m.f;
      if (int(m.sp, 0, 2)) p.sp = m.sp;
      if (int(m.tm, 0, 1)) p.tm = m.tm;
      news(r);
    } else if (m.t === "cfg" && boss) {
      for (const k in CFG) if (int(m[k], ...CFG[k])) r.cfg[k] = m[k];
      news(r);
    } else if (m.t === "kick" && boss) {
      const q = r.ps.find((x) => x.s === m.s && x !== p);
      if (q) {
        put(q, { t: "out", s: "The room leader removed you." });
        if (q.con) {
          q.con.p = null;
        }
        q.con = null;
        drop(r, q);
        news(r);
      }
    } else if (m.t === "go" && boss && !r.gal) {
      tidy(r);
      const e = go(r);
      if (e) say(e);
      else news(r);
    }
  }
  return __toCommonJS(rooms_exports);
})();
