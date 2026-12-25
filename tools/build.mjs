// Builds the launcher for Windows and Mac into dist/. Runs on Linux or Mac. Needs makensis (nsis) for the Windows installer and rcodesign for Mac signing.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync as run } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => path.join(root, ...p), only = process.argv[2];
const V = JSON.parse(fs.readFileSync(at('launcher/package.json'))).version, stage = at('build/stage');
// The launcher plus every current game, so a fresh install can play right away.
fs.rmSync(stage, { recursive: true, force: true }); fs.cpSync(at('launcher'), stage, { recursive: true, filter: f => !f.startsWith(at('launcher/seed')) });
const seed = path.join(stage, 'seed'); for (const d of ['packages', 'art']) fs.mkdirSync(path.join(seed, d), { recursive: true }); fs.copyFileSync(at('catalog.json'), path.join(seed, 'catalog.json'));
for (const g of JSON.parse(fs.readFileSync(at('catalog.json'))).games) for (const f of [g.package.path, g.art.path]) fs.copyFileSync(at(f), path.join(seed, f));
fs.writeFileSync(path.join(stage, 'NOTICE.txt'), 'Cousin Arcade uses Electron (MIT), fflate (MIT), and the Bungee and Figtree typefaces (SIL Open Font License). Games include their own credits.\n');
if (only === 'stage') process.exit();
const { packager } = await import('@electron/packager'), { flipFuses, FuseVersion, FuseV1Options: F } = await import('@electron/fuses'); fs.mkdirSync(at('dist'), { recursive: true });
for (const [platform, arch] of [['win32', 'x64'], ['darwin', 'arm64'], ['darwin', 'x64']]) {
  if (only && only !== `${platform}-${arch}`) continue; const mac = platform === 'darwin';
  const [out] = await packager({ dir: stage, out: at('build/out'), overwrite: true, platform, arch, name: 'Cousin Arcade', executableName: 'Cousin Arcade', appVersion: V, buildVersion: V, icon: at('build/icon'), asar: true, prune: false, appBundleId: 'com.mandeepbajwa.cousinarcade', appCategoryType: 'public.app-category.games', appCopyright: 'Mandeep Bajwa', protocols: [{ name: 'Cousin Arcade invite', schemes: ['cousinarcade'] }], win32metadata: { CompanyName: 'Mandeep Bajwa', FileDescription: 'Cousin Arcade', ProductName: 'Cousin Arcade' }, electronVersion: JSON.parse(fs.readFileSync(at('node_modules/electron/package.json'))).version });
  const bin = path.join(out, mac ? 'Cousin Arcade.app' : 'Cousin Arcade.exe');
  await flipFuses(bin, { version: FuseVersion.V1, [F.RunAsNode]: false, [F.EnableNodeOptionsEnvironmentVariable]: false, [F.EnableNodeCliInspectArguments]: false, [F.OnlyLoadAppFromAsar]: true });
  if (mac) {
    const lp = path.join(out, 'Cousin Arcade.app/Contents/Resources'); void lp;
    run(process.env.RCODESIGN || 'rcodesign', ['sign', '--entitlements-xml-file', at('build/mac.entitlements'), bin], { stdio: 'inherit' });
    const z = at('dist', `Cousin-Arcade-Mac-${arch === 'arm64' ? 'Apple-Silicon' : 'Intel'}.zip`); fs.rmSync(z, { force: true }); run('zip', ['-qry9', z, 'Cousin Arcade.app'], { cwd: out });
  } else run('makensis', ['-V2', `-DVERSION=${V}`, `-DSRC=${out}`, `-DOUT=${at('dist/Cousin-Arcade-Windows-Setup.exe')}`, at('build/windows.nsi')], { stdio: 'inherit' });
}
