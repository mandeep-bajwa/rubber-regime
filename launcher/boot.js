// Starts the newest launcher code. The installed app carries one copy; updates are saved next to the player's games.
// An update that fails to open its window twice is set aside and the previous one runs instead.
const { app } = require('electron'), fs = require('fs'), path = require('path');
app.setName('Cousin Arcade');
const here = require('./package.json').version, dir = path.join(app.getPath('userData'), 'launcher'), file = path.join(dir, 'current.json');
const num = v => String(v).split('.').map(Number), newer = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const read = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } }, write = o => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(o)); fs.renameSync(file + '.tmp', file); };
// shell: what this installed app can run. Raise it only when launcher code needs a newly installed app (for example a new Electron).
global.ARCADE = { shell: 1, builtIn: here, version: here, seed: path.join(__dirname, 'seed'), dir, newer, ok() { const c = read(); if (c.tries) { c.tries = 0; write(c); } }, set(c) { const o = read(); write({ ...c, tries: 0, bad: o.bad || [], prev: ARCADE.version !== here && o.version ? { version: o.version, dir: o.dir, sha256: o.sha256 } : undefined }); }, isBad: s => (read().bad || []).includes(s) };
// Only one launcher runs at a time; a second start must not count as a failed try.
if (!app.requestSingleInstanceLock()) app.quit(); else {
  // Set the current update aside: go back to the one before it, or to the copy that came with the app.
  const drop = c => { const n = { ...c.prev, tries: 0, bad: [...(c.bad || []), c.sha256].slice(-10) }; write(n); return n; };
  const fits = c => c.version && newer(c.version, here) && /^[0-9a-f]{16}$/.test(c.dir || '') && fs.existsSync(path.join(dir, c.dir, 'main.js'));
  let c = read(), root = __dirname; if (fits(c) && (c.tries || 0) >= 2) c = drop(c);
  if (fits(c)) { write({ ...c, tries: (c.tries || 0) + 1 }); root = path.join(dir, c.dir); ARCADE.version = c.version; }
  try { require(path.join(root, 'main.js')); } catch (e) { if (root === __dirname) throw e; drop(read()); app.relaunch(); app.exit(0); }
}
