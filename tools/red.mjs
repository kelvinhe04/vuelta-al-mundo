// Peticiones a Wikipedia, Wikidata y Commons con caché en disco, pocas a la vez y con reintentos.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

mkdirSync('.cache', { recursive: true });
export const AGENTE = 'vuelta-al-mundo-build/1.0 (static educational globe; build script)';
export const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
// Wikimedia admite 10 consultas por minuto a programas sin datos de contacto: van de una en una y espaciadas
const PAUSA = 6300; let cola = Promise.resolve(), ultima = 0;
export const hechas = { nuevas: 0, faltan: 0 };

async function enTurno(url) {
  for (let i = 0; i < 12; i++) {
    const e = ultima + PAUSA - Date.now(); if (e > 0) await dormir(e);
    ultima = Date.now(); const r = await fetch(url, { headers: { 'User-Agent': AGENTE, 'Accept-Encoding': 'gzip' } }).catch(() => null);
    if (r?.ok) return r.json();
    await dormir((Number(r?.headers.get('retry-after')) || 10) * 1000 + 500);
  }
  throw new Error('sin respuesta: ' + url.slice(0, 200));
}
export async function api(sitio, params) {
  const url = `https://${sitio}/w/api.php?` + new URLSearchParams({ format: 'json', formatversion: 2, ...params });
  const f = `.cache/${createHash('sha1').update(url).digest('hex')}.json`;
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  hechas.faltan++; const p = cola.then(() => enTurno(url)); cola = p.catch(() => {}); const d = await p; hechas.faltan--; hechas.nuevas++;
  if (hechas.nuevas % 10 === 0) console.log(new Date().toTimeString().slice(0, 5), 'consultas hechas', hechas.nuevas, 'en cola', hechas.faltan);
  if (d?.error) throw new Error(JSON.stringify(d.error).slice(0, 300));
  writeFileSync(f, JSON.stringify(d));
  return d;
}
// Archivos sueltos (banderas, miniaturas), pocos a la vez
let activas = 0; const espera = [];
export async function bajar(url) {
  if (activas >= 1) await new Promise((r) => espera.push(r)); else activas++;
  try {
    for (let i = 0; i < 8; i++) {
      const r = await fetch(url, { headers: { 'User-Agent': AGENTE } }).catch(() => null);
      if (r?.ok) return Buffer.from(await r.arrayBuffer());
      if (r && [400, 404].includes(r.status)) return null;
      await dormir((Number(r?.headers.get('retry-after')) || 3 * 2 ** i) * 1000 + 500);
    }
    return null;
  } finally { const s = espera.shift(); if (s) s(); else activas--; }
}

export const lotes = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

export async function sparql(q) {
  const f = `.cache/${createHash('sha1').update(q).digest('hex')}.json`;
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  for (let i = 0; i < 6; i++) {
    const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', headers: { 'User-Agent': AGENTE, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ query: q }) }).catch(() => null);
    if (r?.ok) {
      const d = (await r.json()).results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value.replace('http://www.wikidata.org/entity/', '')])));
      writeFileSync(f, JSON.stringify(d));
      return d;
    }
    if (r?.status === 400) throw new Error((await r.text()).slice(0, 400));
    await dormir((Number(r?.headers.get('retry-after')) || 4 * (i + 1)) * 1000);
  }
  throw new Error('Wikidata no respondió');
}
