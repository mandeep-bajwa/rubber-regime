// Release new launcher code to everyone:  node tools/ship-launcher.mjs 1.2.0 --note "What changed"
// Raises the version, packs launcher/ (without the bundled games) and points the catalog at it. Then commit and push.
// Launchers download it in the background and switch the next time they start.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url'; import { zipSync } from 'fflate';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => path.join(root, ...p), [ver, ...r] = process.argv.slice(2), notes = r.filter((_, i) => r[i - 1] === '--note');
if (!/^\d+\.\d+\.\d+$/.test(ver || '')) { console.error('Give a version such as 1.2.0'); process.exit(1); }
const pj = JSON.parse(fs.readFileSync(at('launcher/package.json'))); pj.version = ver; fs.writeFileSync(at('launcher/package.json'), JSON.stringify(pj, null, 2) + '\n');
const shell = +fs.readFileSync(at('launcher/boot.js'), 'utf8').match(/shell: (\d+)/)[1], files = {};
(function walk(d, rel) { for (const f of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) { if (f.name === 'seed') continue; if (f.isDirectory()) walk(path.join(d, f.name), rel + f.name + '/'); else files[rel + f.name] = [new Uint8Array(fs.readFileSync(path.join(d, f.name))), { mtime: '2020-01-01T12:00:00' }]; } })(at('launcher'), '');
const zip = Buffer.from(zipSync(files, { level: 9 })), name = `packages/launcher-${ver}.zip`; fs.writeFileSync(at(name), zip);
const cat = JSON.parse(fs.readFileSync(at('catalog.json'))); cat.launcher = { version: ver, shell, notes, package: { path: name, sha256: crypto.createHash('sha256').update(zip).digest('hex'), size: zip.length } }; cat.rev++; fs.writeFileSync(at('catalog.json'), JSON.stringify(cat, null, 2) + '\n');
console.log(`Launcher ${ver}: ${(zip.length / 1e6).toFixed(2)} MB. Catalog is now number ${cat.rev}. Commit and push to release it.`);
