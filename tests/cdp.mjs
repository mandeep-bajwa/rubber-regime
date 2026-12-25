// Drives the real, packaged launcher from outside, on any system.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const until = async (f, ms, what) => { const t = Date.now(); let last; while (Date.now() - t < ms) { try { const v = await f(); if (v) return v; } catch (e) { last = e; } await wait(250); } throw new Error('Timed out: ' + what + (last ? ' (' + last.message + ')' : '')); };
export const out = process.env.OUT || path.join(os.tmpdir(), 'arcade-shots'); fs.mkdirSync(out, { recursive: true });
class Page {
  constructor(t, name) { this.name = name; this.id = t.id; this.n = 0; this.w = new Map(); this.errors = []; this.s = new WebSocket(t.webSocketDebuggerUrl); this.open = new Promise((ok, no) => { this.s.onopen = ok; this.s.onerror = no; }); this.s.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const p = this.w.get(m.id); this.w.delete(m.id); if (!p) return; m.error ? p[1](new Error(m.error.message)) : p[0](m.result); } else if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; this.errors.push((d.exception && d.exception.description || d.text).slice(0, 400)); } }; }
  send(method, params = {}) { return new Promise((ok, no) => { const id = ++this.n; this.w.set(id, [ok, no]); this.s.send(JSON.stringify({ id, method, params })); setTimeout(() => { if (this.w.delete(id)) no(new Error(method + ' got no answer')); }, 60000); }); }
  async ev(x) { const r = await this.send('Runtime.evaluate', { expression: typeof x === 'function' ? `(${x})()` : x, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception.description || r.exceptionDetails.text).slice(0, 300)); return r.result.value; }
  click(sel) { return this.ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)throw new Error('No ${sel.replace(/'/g, '')}');e.click();return true})()`); }
  fill(sel, v) { return this.ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`); }
  text(sel = 'body') { return this.ev(`document.querySelector(${JSON.stringify(sel)}).innerText`); }
  key(code, key, down) { return this.send('Input.dispatchKeyEvent', { type: down ? 'keyDown' : 'keyUp', code, key, windowsVirtualKeyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 32 }); }
  async hold(code, key, ms) { await this.key(code, key, true); await wait(ms); await this.key(code, key, false); }
  async shot(n) { try { const r = await this.send('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); fs.writeFileSync(path.join(out, n + '.jpg'), Buffer.from(r.data, 'base64')); } catch (e) { console.log('   (no picture: ' + e.message + ')'); } }
  async close() { try { await this.ev(`Event.prototype.preventDefault=()=>{}`); await this.send('Page.close'); } catch { } }
}
let port = 9400;
export class Launcher {
  constructor(exe, name, { dir, args = [], pre = [], env = {} } = {}) { this.exe = exe; this.name = name; this.dir = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'arcade-' + name + '-')); this.args = args; this.pre = pre; this.env = env; }
  async start() {
    this.port = ++port; this.p = spawn(this.exe, [...this.pre, `--remote-debugging-port=${this.port}`, `--user-data-dir=${this.dir}`, ...this.args], { stdio: 'ignore', env: { ...process.env, ...this.env } }); this.p.on('error', e => console.log('start failed', e.message)); this.pages = new Map();
    this.ui = await this.page(u => u.startsWith('file:') && u.includes('/ui/index.html'), 60000, 'ui'); await until(() => this.ui.ev(`!!document.querySelector('.sp')`), 30000, 'launcher list'); return this;
  }
  async list() { return (await (await fetch(`http://127.0.0.1:${this.port}/json/list`)).json()).filter(t => t.type === 'page'); }
  async page(f, ms = 30000, name = 'page') { const t = await until(async () => (await this.list()).find(t => f(t.url) && !this.pages.has(t.id)), ms, name + ' window'); const p = new Page(t, name); await p.open; await p.send('Runtime.enable'); this.pages.set(t.id, p); return p; }
  spines() { return this.ui.ev(`[...document.querySelectorAll('.sp')].map(e=>e.innerText.replace(/\\s+/g,' ').trim())`); }
  pick(name) { return this.ui.ev(`(()=>{const e=[...document.querySelectorAll('.sp')].find(e=>e.querySelector('b').innerText.toLowerCase()===${JSON.stringify(name.toLowerCase())});if(!e)throw new Error('No game ${name}');e.click();return true})()`); }
  state() { return JSON.parse(fs.readFileSync(path.join(this.dir, 'state.json'), 'utf8')); }
  async play(name, id) { await this.pick(name); await wait(300); await this.ui.click('#play'); return this.game(id); }
  async game(id) { const g = await this.page(u => u.startsWith(`https://mandeep-bajwa.github.io/${id}/`), 45000, id);
    // test machines have no graphics card and no screen refresh to wait for: hold drawing to a normal pace so it does not starve everything else
    if (process.env.SIMPLE === '1') await g.ev(`(()=>{const r=requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>setTimeout(()=>r(f),45)})()`); await until(() => g.ev(`document.readyState==='complete'`), 60000, id + ' load'); return g; }
  async join(text) { await this.ui.fill('#code', text); await this.ui.click('#join button'); }
  // close every open game
  async closeGames() { try { for (const t of await this.list()) if (!t.url.startsWith('file:')) { const p = this.pages.get(t.id); p ? await p.close() : await fetch(`http://127.0.0.1:${this.port}/json/close/${t.id}`); } } catch { } await wait(1200); }
  async stop() { if (!this.p) return; try { for (const t of await this.list()) if (!t.url.startsWith('file:')) await this.pages.get(t.id)?.close(); await this.ui.close(); } catch { } const p = this.p; await Promise.race([new Promise(r => p.exitCode !== null ? r() : p.on('exit', r)), wait(6000)]); if (p.exitCode === null) p.kill(); await wait(800); }
}
