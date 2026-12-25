// Lee los textos de datos/*.txt
import { readFileSync, readdirSync } from 'node:fs';

const partes = (s) => s.split(';').map((x) => x.trim()).filter(Boolean);
const titulo = (s) => { const [t, e] = s.split('|').map((x) => x.trim()); return { t, e: e || t.replace(/ \([^)]*\)$/, '') }; };
const anio = (s) => { const m = s.match(/^(\d+)( a\. C\.)?$/); if (!m) throw new Error('año raro: ' + s); return m[2] ? -m[1] : +m[1]; };

export function leerFichas() {
  const paises = {};
  let p;
  for (const f of readdirSync('datos').filter((f) => f.endsWith('.txt')).sort()) for (const linea of readFileSync('datos/' + f, 'utf8').split('\n')) {
    if (!linea.trim()) continue;
    if (linea.startsWith('# ')) { p = paises[linea.slice(2).trim()] = { h: '', t: [], l: [], p: [], a: [], i: [] }; continue; }
    const k = linea[0], v = linea.slice(2).trim();
    if (k === 'h') p.h = v;
    else if (k === 't') p.t = partes(v).map((x) => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1), anio(x.slice(0, i))]; }).sort((a, b) => a[2] - b[2]).map((x) => x.slice(0, 2));
    else if (k === 'l') p.l = partes(v).map((x) => { const i = x.lastIndexOf('@'); return { ...titulo(x.slice(0, i)), km: +x.slice(i + 1) }; });
    else if (k === 'p') p.p = partes(v).map(titulo);
    else if (k === 'a' || k === 'i') p[k] = partes(v).map((x) => { const i = x.indexOf('='); return { ...titulo(x.slice(0, i)), d: x.slice(i + 1) }; });
    else throw new Error('línea rara: ' + linea);
  }
  return paises;
}
