// Put a new game, or a new version of a game, in the launcher.
//
//   node tools/ship.mjs <id> <folder with the built game> --version 1.2 --note "What changed" --note "Another change"
//
// A game that is not in catalog.json yet needs its details once, as a JSON file: --details details.json
// (name, tagline, about, players, color, ink, room, and optionally base and vendor; see README.md).
// Options: --art cover.jpg replaces the cover picture. Then commit and push. Launchers pick it up within minutes.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), opt = { note: [] }, pos = [];
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) { const k = args[i].slice(2), v = args[++i]; if (k === 'note') opt.note.push(v); else opt[k] = v; } else pos.push(args[i]);
const [id, src] = pos, die = m => { console.error(m); process.exit(1); };
if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(id || '') || !src) die('Usage: node tools/ship.mjs <id> <folder> --version 1.0 --note "What changed"');
if (!/^\d+(\.\d+){1,2}$/.test(opt.version || '')) die('Give a version such as --version 1.1');
if (!fs.existsSync(path.join(src, 'index.html'))) die('That folder has no index.html');
const catFile = path.join(root, 'catalog.json'), cat = JSON.parse(fs.readFileSync(catFile, 'utf8'));
let g = cat.games.find(g => g.id === id);
if (!g) { if (!opt.details) die('New game: give its details with --details details.json'); g = { id }; cat.games.push(g); }
if (opt.details) Object.assign(g, JSON.parse(fs.readFileSync(opt.details, 'utf8')), { id });
if (g.version === opt.version) die(`${id} is already at ${opt.version}. Pick a higher version.`);
g.base ||= `https://mandeep-bajwa.github.io/cousin-arcade/play/${id}/`;
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

// Everything the game serves, leaving out sources, tests and repository files.
const skip = /^(\.|node_modules$|src$|test$|tests$|tools$|README|LICENSE$|package(-lock)?\.json$|build\.)/i, files = {};
(function walk(d, rel) { for (const f of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) { if (!rel && skip.test(f.name) || f.name.startsWith('.') || f.isSymbolicLink()) continue; const p = path.join(d, f.name), r = rel + f.name; if (f.isDirectory()) walk(p, r + '/'); else files[r] = fs.readFileSync(p); } })(src, '');
// Outside files the game loads (a library from a CDN) travel inside the package, so it also starts offline.
const vendor = {}; for (const [url, file] of Object.entries(g.vendor || {})) { const n = '_vendor/' + path.basename(file); files[n] = fs.readFileSync(path.join(root, file)); vendor[url] = n; }
files['arcade.json'] = Buffer.from(JSON.stringify({ id, version: opt.version, vendor }));
const zip = Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, [new Uint8Array(v), { mtime: '2020-01-01T12:00:00' }]])), { level: 9 }));
const name = `packages/${id}-${opt.version}.zip`; fs.writeFileSync(path.join(root, name), zip);
if (opt.art) { const a = `art/${id}${path.extname(opt.art)}`; if (path.resolve(opt.art) !== path.join(root, a)) fs.copyFileSync(opt.art, path.join(root, a)); g.art = { path: a, sha256: sha(fs.readFileSync(path.join(root, a))) }; }
if (!g.art) die('Give a cover picture with --art cover.jpg');
g.version = opt.version; g.package = { path: name, sha256: sha(zip), size: zip.length };
const today = new Date().toISOString().slice(0, 10); g.added ||= today; g.updated = today;
if (opt.note.length) g.notes = [{ version: opt.version, date: today, items: opt.note }, ...(g.notes || [])].slice(0, 10);
cat.rev = (cat.rev || 0) + 1; fs.writeFileSync(catFile, JSON.stringify(cat, null, 2) + '\n');
// Keep the last two versions of each game in the repository; anyone still downloading the older one can finish.
const mine = fs.readdirSync(path.join(root, 'packages')).filter(f => new RegExp(`^${id}-\\d[\\d.]*\\.zip$`).test(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })); for (const f of mine.slice(0, -2)) if (path.join('packages', f) !== path.normalize(name)) fs.unlinkSync(path.join(root, 'packages', f));
console.log(`${g.name} ${g.version}: ${Object.keys(files).length} files, ${(zip.length / 1e6).toFixed(2)} MB. Catalog is now number ${cat.rev}. Commit and push to release it.`);
