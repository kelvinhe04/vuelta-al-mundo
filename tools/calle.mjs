// Comprueba qué lugares tienen vista de calle de Google para mostrar el botón solo donde funciona -> datos/calle.json
// node tools/calle.mjs [cuántos]   (retoma donde quedó)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { leerFichas } from './fichas.mjs';

const F = 'datos/calle.json', S = existsSync(F) ? JSON.parse(readFileSync(F, 'utf8')) : {}, P = leerFichas(), tope = +process.argv[2] || 1e9, cola = [];
for (const [c, p] of Object.entries(P)) { const l = JSON.parse(readFileSync(`public/datos/paises/${c}.json`)).l; for (const x of p.l) { const y = l.find((z) => z.n === x.e), k = `${c}/${x.t}`; if (y && x.km < 22 && !(k in S)) cola.push([k, y.c0]); } }
cola.length = Math.min(cola.length, tope); const total = cola.length;
const nav = await chromium.launch({ headless: true, executablePath: process.env.LOCALAPPDATA + '/ms-playwright/chromium-1255/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let n = 0, si = 0; const t0 = Date.now();
await Promise.all(Array.from({ length: 4 }, async () => {
  const q = await nav.newPage({ viewport: { width: 360, height: 240 } });
  for (let x; (x = cola.shift());) {
    const [k, [a, o]] = x; let r = null, txt = '';
    try {
      await q.setContent(`<iframe width=340 height=220 src="https://maps.google.com/maps?layer=c&cbll=${a},${o}&cbp=12,0,,0,0&hl=en&output=svembed"></iframe>`, { timeout: 15000 });
      for (let i = 0; i < 40 && r === null; i++) {
        await q.waitForTimeout(300); const f = q.frames().find((z) => /google\.[a-z.]+\/maps/.test(z.url())); if (!f) continue;
        txt = await f.evaluate(() => document.body?.innerText || '').catch(() => '');
        if (/no street view available|no imagery/i.test(txt)) r = 0; else if (/View on Google Maps/i.test(txt)) r = 1;
      }
    } catch { /* se deja sin resolver y se reintenta otro día */ }
    if (process.env.VER) console.log(k, r, JSON.stringify(txt.slice(0, 160)));
    if (r !== null) S[k] = r ? [a, o] : 0; si += r || 0;
    if (++n % 40 === 0) { writeFileSync(F, JSON.stringify(S, null, 0)); console.log(`${n}/${total}, con vista ${si}, ${((Date.now() - t0) / 1000).toFixed(0)} s`); }
  }
}));
writeFileSync(F, JSON.stringify(S)); console.log(`fin: ${n} revisados, ${si} con vista de calle, sin respuesta ${n - Object.keys(S).length < 0 ? 0 : n - Object.keys(S).length}`);
await nav.close();
