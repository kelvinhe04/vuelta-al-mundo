// Propone fotos de Commons para lo que quedó sin foto; la elegida se anota en datos/fotos.json
import { api, dormir } from './red.mjs';
import { PIDE, ficha } from '../src/commons.js';
const otra = async (f) => { for (let i = 0; i < 5; i++) try { return await f(); } catch { await dormir(8000 * (i + 1)); } return {}; }; // la búsqueda a veces está saturada
for (const a of process.argv.slice(2)) {
  const [k, q] = a.split('='), d = await otra(() => api('commons.wikimedia.org', { action: 'query', generator: 'search', gsrsearch: `${q} filetype:bitmap`, gsrnamespace: 6, gsrlimit: 12, ...PIDE }));
  console.log('\n' + k); for (const p of (d.query?.pages || []).sort((x, y) => x.index - y.index)) { const f = ficha(p.imageinfo?.[0]); if (f && f.w >= 900 && f.h < f.w * 1.1) console.log('  ', p.title.slice(5), f.w + 'x' + f.h, f.l, f.q ? '*' : ''); }
}
