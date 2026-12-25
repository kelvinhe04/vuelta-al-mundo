// Paso 2: elige candidato para los títulos sin artículo exacto. Lugares: deben caer en el país. Personas: humanos, mejor si están ligados al país.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { lotes, sparql } from './red.mjs';
import { leerFichas } from './fichas.mjs';

const P = leerFichas(), R = JSON.parse(readFileSync('.cache/resueltos.json')), busca = existsSync('datos/buscar.json') ? JSON.parse(readFileSync('datos/buscar.json', 'utf8')) : {};
const G = JSON.parse(readFileSync('originales/ne_10m_admin_0_countries.geojson')).features, cajas = {}, qp = {};
for (const f of G) {
  const c = f.properties.ADM0_A3 === 'CYN' ? 'CYN' : f.properties.ISO_A2_EH, b = cajas[c] ??= [];
  qp[c] ??= f.properties.WIKIDATAID;
  for (const p of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) { const x = p[0].map((a) => a[0]), y = p[0].map((a) => a[1]); b.push([Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]); }
}
const cerca = (c, lon, lat) => (cajas[c] || []).some((b) => lon > b[0] - .6 && lon < b[2] + .6 && lat > b[1] - .6 && lat < b[3] + .6);
const dudas = [];
for (const [c, p] of Object.entries(P)) for (const k of ['l', 'p', 'a', 'i']) for (const x of p[k]) { const cl = (k === 'p' ? 'p:' : '') + x.t; if (!R[cl]) dudas.push({ c, k, t: x.t, cl, s: (busca[x.t] ?? x.t).replace(/ \([^)]*\)$/, '').replace(/["\\]/g, '') }); }
const filas = {};
for (const lengua of ['es', 'en']) for (const l of lotes([...new Set(dudas.map((x) => x.s))], 40)) {
  const d = await sparql(`SELECT ?s ?item ?itemLabel ?itemDescription ?num ?n ?coord ?h (GROUP_CONCAT(DISTINCT ?pais;separator=",") AS ?ps) WHERE { VALUES ?s { ${l.map((x) => `"${x}"`).join(' ')} }
    SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch"; mwapi:search ?s; mwapi:language "${lengua}"; mwapi:limit "7". ?item wikibase:apiOutputItem mwapi:item. ?num wikibase:apiOrdinal true. }
    ?item wikibase:sitelinks ?n. OPTIONAL { ?item wdt:P625 ?coord } OPTIONAL { ?item wdt:P31 wd:Q5. BIND(1 AS ?h) } OPTIONAL { ?item wdt:P27|wdt:P19/wdt:P17|wdt:P495 ?pais }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". } } GROUP BY ?s ?item ?itemLabel ?itemDescription ?num ?n ?coord ?h`);
  for (const r of d) (filas[r.s] ??= []).push(r);
}
const ok = {}, mal = [];
for (const x of dudas) {
  const f = filas[x.s] || [];
  let e;
  if (x.k === 'l') e = f.filter((r) => { const m = r.coord?.match(/Point\(([-\d.eE]+) ([-\d.eE]+)\)/); return m && cerca(x.c, +m[1], +m[2]); }).sort((a, b) => b.n - a.n)[0];
  else if (x.k === 'p') e = null;
  else e = f.filter((r) => r.h).sort((a, b) => (b.ps.includes(qp[x.c]) - a.ps.includes(qp[x.c])) || b.n - a.n)[0];
  if (e) { ok[x.cl] = e.item; e.usado = 1; if (x.k !== 'l' && !e.ps.includes(qp[x.c])) mal.push(`? ${x.c} ${x.k} «${x.t}» -> ${e.item} ${e.itemLabel} (${(e.itemDescription || '').slice(0, 60)})`); }
  else mal.push(`X ${x.c} ${x.k} «${x.t}»: ${f.slice(0, 5).map((r) => `${r.item} ${r.itemLabel} (${(r.itemDescription || '').slice(0, 30)})`).join('; ')}`);
}
writeFileSync('.cache/elegidos.json', JSON.stringify(ok, null, 1));
console.log(`${dudas.length} dudas, ${Object.keys(ok).length} elegidas, ${mal.length} por mirar`);
console.log([...new Set(mal)].sort().join('\n'));
