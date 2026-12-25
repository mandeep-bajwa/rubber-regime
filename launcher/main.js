const { app, BrowserWindow, ipcMain, session, shell, Menu, powerSaveBlocker, net, screen, dialog } = require('electron');
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const cfg = require('./config.js'), { Store, okId } = require('./store.js');
const MAC = process.platform === 'darwin', SCHEME = 'cousinarcade';

app.setAppUserModelId('com.mandeepbajwa.cousinarcade');
app.commandLine.appendSwitch('ignore-gpu-blocklist'); app.commandLine.appendSwitch('force_high_performance_gpu');
// A game hosting friends has to keep running while another window covers it (second name).
// Lets players in the same house find each other directly instead of going out through the internet and back.
app.commandLine.appendSwitch('disable-features', 'WebRtcHideLocalIpsWithMdns,CalculateNativeWinOcclusion');

let ui = null, store = null, pending = null; const open = new Map(), roots = new Map(), ready = new Set();
start();

function start() {
  app.on('second-instance', (_e, argv) => { showUi(); const l = argv.find(a => a.startsWith(SCHEME + ':')); if (l) link(l); });
  app.on('open-url', (e, u) => { e.preventDefault(); if (store) { showUi(); link(u); } else pending = u; });
  app.on('window-all-closed', () => { if (!MAC) app.quit(); });
  app.on('activate', () => showUi());
  app.whenReady().then(() => {
    if (app.isPackaged) app.setAsDefaultProtocolClient(SCHEME);
    store = new Store(app.getPath('userData'), ARCADE.seed, (u, o) => net.fetch(u, o));
    menu(); let t = 0; store.on('change', () => { clearTimeout(t); t = setTimeout(push, 30); }); showUi();
    // First start: put in every game that came with the launcher.
    (async () => { await store.art(); for (const g of store.cat.games) if (!store.state.installed[g.id] && !store.state.removed[g.id] && fs.existsSync(path.join(ARCADE.seed, g.package.path))) await store.install(g.id).catch(() => { }); await store.refresh(); })();
    setInterval(() => store.refresh(), 20 * 60e3);
    const l = pending || process.argv.find(a => a.startsWith(SCHEME + ':')); if (l) link(l);
  });
}

function menu() {
  if (!MAC) return Menu.setApplicationMenu(null);
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'togglefullscreen' }, { label: 'Games', click: () => showUi() }, { type: 'separator' }, { role: 'front' }] }]));
}

/* ----- the launcher window ----- */
function showUi() {
  if (!app.isReady()) return; if (ui) { if (ui.isMinimized()) ui.restore(); ui.show(); return ui.focus(); }
  const S = store.state, area = screen.getPrimaryDisplay().workAreaSize, size = S.size || {}; ui = new BrowserWindow({ width: Math.max(900, Math.min(size.w || 1180, area.width)), height: Math.max(600, Math.min(size.h || 760, area.height)), minWidth: 900, minHeight: 600, title: 'Cousin Arcade', backgroundColor: '#221650', show: false, icon: MAC ? undefined : path.join(__dirname, 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, spellcheck: false } });
  ui.once('ready-to-show', () => ui.show());  ui.on('closed', () => ui = null); ui.on('close', () => { if (!ui.isMaximized()) { const [w, h] = ui.getSize(); S.size = { w, h }; store.save(); } });
  // The first time a new launcher opens, say so.
  ui.webContents.once('did-finish-load', () => { if (S.ran ? ARCADE.newer(ARCADE.version, S.ran) : ARCADE.version !== ARCADE.builtIn) setTimeout(() => ui && ui.webContents.send('say', `Launcher updated to ${ARCADE.version}`), 700); if (S.ran !== ARCADE.version) { S.ran = ARCADE.version; store.save(); } });
  ui.on('focus', () => { if (store && Date.now() - store.checked > 60e3) store.refresh(); });
  ui.webContents.on('will-navigate', e => e.preventDefault()); ui.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  ui.loadFile(path.join(__dirname, 'ui', 'index.html'));
}
function view() {
  const S = store.state, c = store.cat;
  return {
    version: ARCADE.version, checking: !!store.checking, online: store.online, settings: S.settings, launcher: store.next ? { version: store.next.version, notes: (c.launcher && c.launcher.notes) || [] } : store.needsInstall ? { version: store.needsInstall, install: true } : null,
    games: c.games.map(g => { const i = S.installed[g.id], a = store.artFile(g), st = S.stats[g.id] || {}; return { id: g.id, name: g.name, tagline: g.tagline, about: g.about, players: g.players, color: g.color, ink: g.ink, version: g.version, size: g.package.size, notes: g.notes || [], room: g.room || null, art: fs.existsSync(a) ? pathToFileURL(a).href : '', installed: i ? i.version : null, updated: !!(i && i.fresh), stale: store.stale(g), busy: store.busy.has(g.id) ? store.busy.get(g.id) : null, error: store.errors[g.id] || '', running: open.has(g.id), isNew: !S.seen.includes(g.id), last: st.last || 0, minutes: Math.round((st.ms || 0) / 6e4) }; })
  };
}
const push = () => { if (ui) ui.webContents.send('view', view()); };

const on = (n, f) => ipcMain.handle(n, async (e, ...a) => { if (!ui || e.sender !== ui.webContents) throw new Error('No'); return f(...a); });
on('view', () => { ARCADE.ok(); return view(); });
on('install', async id => { await store.install(String(id)).catch(() => { }); });
on('play', id => play(String(id)));
on('join', (text, sel) => join(String(text), sel && String(sel)));
on('remove', id => { if (!open.has(id)) store.remove(String(id)); });
on('seen', id => { if (store.game(id) && !store.state.seen.includes(id)) { store.state.seen.push(id); store.save(); push(); } const i = store.state.installed[id]; if (i && i.fresh) { i.fresh = 0; store.save(); push(); } });
on('refresh', () => store.refresh());
on('set', (k, v) => { if (k === 'fullscreen') { store.state.settings.fullscreen = !!v; store.save(); push(); } });
on('get-launcher', () => { if (!store.next) return shell.openExternal(cfg.downloads); if (open.size) return { error: 'Close your game first, then restart the launcher.' }; app.relaunch(); app.exit(0); });

/* ----- invites ----- */
// Accepts a room link from any of the games, a cousinarcade:// link, or a bare code for the game being looked at.
function parse(text, sel) {
  text = text.trim(); let m = text.match(/cousinarcade:\/*join\/([a-z0-9-]+)\/([A-Za-z0-9]{3,12})/); if (m) return { id: m[1], code: m[2].toUpperCase() };
  m = text.match(/https:\/\/\S+/); if (m) { const g = store.cat.games.find(g => m[0].startsWith(g.base)); if (!g) return null; const c = m[0].slice(g.base.length).match(/[#=]([A-Za-z0-9]{3,12})/); return { id: g.id, code: c ? c[1].toUpperCase() : '' }; }
  const c = text.replace(/[\s-]/g, '').toUpperCase(), g = store.game(sel); return g && /^[A-Z0-9]{3,12}$/.test(c) ? { id: g.id, code: c } : null;
}
async function join(text, sel) {
  const j = parse(text, sel); if (!j || !okId.test(j.id)) return { error: 'That is not an invite. Paste the whole link, or type the room code.' };
  if (!store.game(j.id)) await store.refresh(); const g = store.game(j.id); if (!g) return { error: 'That game is not in the arcade yet.' };
  if (j.code && g.room && !new RegExp(g.room.code).test(j.code)) return { error: `That does not look like a ${g.name} code. ${g.room.hint || ''}`.trim() };
  return play(g.id, j.code);
}
async function link(u) { const r = await join(u); if (r && r.error && ui) { const say = () => ui && ui.webContents.send('say', r.error); ui.webContents.isLoading() ? ui.webContents.once('did-finish-load', () => setTimeout(say, 300)) : say(); } }

/* ----- running a game ----- */
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', mp4: 'video/mp4', webm: 'video/webm', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', wasm: 'application/wasm', txt: 'text/plain; charset=utf-8' };
// Each game keeps its own saves and gets its files from its installed folder at its usual web address.
function gameSession(id) {
  const ses = session.fromPartition('persist:game-' + id); if (ready.has(id)) return ses; ready.add(id);
  const send = async (root, rel) => { const f = path.resolve(root, rel); if (f !== root && !f.startsWith(root + path.sep)) return new Response('Not found', { status: 404 }); try { return new Response(await fs.promises.readFile(f), { headers: { 'content-type': TYPES[path.extname(f).slice(1).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } }); } catch { return new Response('Not found', { status: 404 }); } };
  ses.protocol.handle('https', req => {
    const r = roots.get(id), u = req.url.split(/[?#]/)[0]; if (u.startsWith(r.base)) { let rel; try { rel = decodeURIComponent(u.slice(r.base.length)); } catch { return new Response('Bad address', { status: 400 }); } return send(r.root, rel && !rel.endsWith('/') ? rel : rel + 'index.html'); }
    const v = r.vendor[u]; if (v) return send(r.root, v); return ses.fetch(req, { bypassCustomProtocolHandlers: true });
  });
  const allow = new Set(['pointerLock', 'fullscreen', 'clipboard-sanitized-write', 'keyboardLock', 'screen-wake-lock']);
  ses.setPermissionRequestHandler((_w, p, cb) => cb(allow.has(p))); ses.setPermissionCheckHandler((_w, p) => allow.has(p));
  ses.on('will-download', e => e.preventDefault());
  return ses;
}
async function play(id, code) {
  const g = store.game(id); if (!g) return { error: 'That game is not in the arcade.' };
  const was = open.get(id); if (was && !code) { if (was.isMinimized()) was.restore(); was.focus(); return {}; }
  // Everyone in a room should have the same version, so look for an update before starting.
  if (Date.now() - store.checked > 60e3) await Promise.race([store.refresh(), new Promise(r => setTimeout(r, 5000))]);
  if (!store.state.installed[id] || store.stale(store.game(id))) try { await store.install(id); } catch { if (!store.state.installed[id]) return { error: store.errors[id] }; }
  const now = store.game(id), i = store.state.installed[id], again = open.get(id); if (again) { if (!code) { again.focus(); return {}; } again.arcadeSwap = true; again.destroy(); }
  const root = store.folder(id, i.sha256); let vendor = {}; try { vendor = JSON.parse(fs.readFileSync(path.join(root, 'arcade.json'), 'utf8')).vendor || {}; } catch { }
  roots.set(id, { root, vendor, base: i.base }); const area = screen.getPrimaryDisplay().workAreaSize;
  const win = new BrowserWindow({ width: Math.min(1600, area.width - 80), height: Math.min(950, area.height - 60), minWidth: 640, minHeight: 420, title: now.name, backgroundColor: '#000', fullscreen: store.state.settings.fullscreen, fullscreenable: true, icon: MAC ? undefined : path.join(__dirname, 'icon.png'), webPreferences: { session: gameSession(id), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required', disableBlinkFeatures: 'WebShare', devTools: !app.isPackaged } });
  open.set(id, win); const awake = powerSaveBlocker.start('prevent-display-sleep'), t0 = Date.now(), st = store.state.stats[id] ||= {}; st.last = t0; store.save(); push();
  win.on('page-title-updated', e => e.preventDefault());
  win.on('closed', () => { powerSaveBlocker.stop(awake); st.ms = (st.ms || 0) + Date.now() - t0; store.save(); if (open.get(id) === win) open.delete(id); push(); if (!open.size && ui) showUi(); });
  const wc = win.webContents, web = u => /^https:\/\//.test(u) && shell.openExternal(u);
  wc.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  wc.on('will-navigate', (e, u) => { if (!u.startsWith(i.base)) { e.preventDefault(); web(u); } }); wc.setWindowOpenHandler(({ url }) => { web(url); return { action: 'deny' }; });
  // Ask without freezing: the game, and everyone connected to it, keeps going while the question is open.
  let asking = false; wc.on('will-prevent-unload', async () => { if (asking) return; asking = true; const r = await dialog.showMessageBox(win, { type: 'question', buttons: ['Keep playing', 'Close game'], defaultId: 0, cancelId: 0, message: `Close ${now.name}?`, detail: 'You are in an online game. Closing it may end the match for everyone else.' }); asking = false; if (r.response === 1 && !win.isDestroyed()) win.destroy(); });
  wc.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit' && !win.isDestroyed()) { win.destroy(); if (ui) ui.webContents.send('say', `${now.name} stopped unexpectedly. Press Play to start it again.`); } });
  const room = code && now.room ? now.room.link.replace('{code}', encodeURIComponent(code)) : '';
  win.loadURL(i.base + room).catch(() => { }); return {};
}
