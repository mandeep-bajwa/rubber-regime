// How to host, join and start each game, using only its own buttons.
const S = 'Hosty', J = 'Joiny';
export const GAMES = {
  'cousin-crossfire': { name: 'Cousin Crossfire',
    async host(g) { await g.ev(`document.getElementById('hX').click()`).catch(() => { }); await g.click('#tabO'); await g.fill('#nick', S); await g.click('#host'); return g.until(`(document.body.innerText.match(/code:\\s*([A-Z2-9]{5})/i)||[])[1]`); },
    async join(g) { await g.ev(`document.getElementById('hX').click()`).catch(() => { }); await g.fill('#nick', J); await g.click('#codeGo'); }, start: '#begin' },
  cinderwake: { name: 'Cinderwake',
    async host(g) { await g.click('#online'); await g.fill('#nick', S); await g.click('#newR'); return g.until(`(document.getElementById('codeB').innerText.match(/^[A-Z]{4}$/)||[])[0]`); },
    async join(g) { await g.ev(`document.getElementById('lobby').hidden&&document.getElementById('online').click()`); await g.fill('#nick', J); await g.click('#joinR'); } },
  'rubber-regime': { name: 'Rubber Regime',
    async host(g) { await g.fill('#onN', S); await g.click('#onH'); return g.until(`(document.getElementById('lobC').innerText.match(/^[A-Z]{5}$/)||[])[0]`); },
    async join(g) { await g.fill('#onN', J); await g.click('#onJ'); }, start: '#lobS' },
  thawbreakers: { name: 'Thawbreakers',
    async host(g) { await g.fill('#name', S); await g.click('#bhost'); return g.until(`(document.body.innerText.match(/room code\\s*([A-Z]{5})/i)||[])[1]`); },
    async join(g) { await g.fill('#name', J); await g.click('#bjoin'); }, start: '#bstart' }
};
export const HOST = S, JOIN = J;
