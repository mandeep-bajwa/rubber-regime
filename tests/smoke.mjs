// node tests/smoke.mjs <path to the installed launcher>   Two launchers: every game opens, hosts, is joined by invite, and starts.
import { Launcher, wait, until, out } from './cdp.mjs'; import { GAMES, HOST, JOIN } from './games.mjs';
const exe = process.argv[2], opt = { args: (process.env.ARGS || '').split('|').filter(Boolean), pre: (process.env.PRE || '').split('|').filter(Boolean) }; let bad = 0; const ok = (n, v, x = '') => { console.log((v ? 'ok    ' : 'FAIL  ') + n + (x ? '  ' + x : '')); if (!v) bad++; };
const help = g => { g.until = x => until(() => g.ev(x), 40000, x.slice(0, 60)); return g; };
const A = await new Launcher(exe, 'a', opt).start(), B = await new Launcher(exe, 'b', opt).start();
await until(() => Object.keys(A.state().installed).length >= 4 && Object.keys(B.state().installed).length >= 4, 60000, 'games installed'); ok('four games installed on first start', true, (await A.spines()).join(' | ')); await wait(4000); console.log('      ' + (await A.ui.text('#check')) + ', ' + (await A.ui.text('#lv'))); await A.ui.shot('launcher');
for (const [id, G] of Object.entries(GAMES)) { let g, j; try {
  g = help(await A.play(G.name, id)); await wait(3500); const code = await G.host(g); ok(`${G.name}: room opened through the connection service`, !!code, code);
  await B.pick(G.name); await B.join(code); j = help(await B.game(id)); await wait(3500); await G.join(j);
  ok(`${G.name}: both players see each other`, await until(async () => (await g.text()).includes(JOIN) && (await j.text()).includes(HOST), 45000, 'players').catch(e => (console.log('      host: ' + ''), 0)));
  if (G.start) await g.click(G.start); else await g.ev(`[...document.querySelectorAll('#lobby button')].filter(b=>b.offsetParent&&/start|begin|launch/i.test(b.innerText)).at(-1).click()`); await wait(9000);
  await g.shot(id + '-host'); await j.shot(id + '-join'); ok(`${G.name}: match running, no errors`, !g.errors.length && !j.errors.length, [...g.errors, ...j.errors].join(' ; ')); console.log('      ' + JSON.stringify(await j.ev(`(()=>{const c=document.createElement('canvas').getContext('webgl2');const e=c&&c.getExtension('WEBGL_debug_renderer_info');return e?c.getParameter(e.UNMASKED_RENDERER_WEBGL):'none'})()`)));
} catch (e) { ok(G.name, false, e.message); if (g) { await g.shot(id + '-problem'); console.log((await g.text().catch(() => '')).slice(0, 300)); } if (j) await j.shot(id + '-problem2'); } if (j) await j.close(); if (g) await g.close(); await wait(1500); }
await A.stop(); await B.stop(); console.log(bad ? `${bad} failed` : 'All good', out); process.exit(bad ? 1 : 0);
