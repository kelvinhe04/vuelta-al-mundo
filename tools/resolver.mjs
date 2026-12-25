// Paso 1: comprueba que cada título exista en Wikipedia en español y guarda su elemento de Wikidata.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { api, lotes, sparql } from './red.mjs';
import { leerFichas } from './fichas.mjs';

const alias = existsSync('datos/alias.json') ? JSON.parse(readFileSync('datos/alias.json', 'utf8')) : {};
const P = leerFichas(), pedidos = new Map();
for (const [c, p] of Object.entries(P)) for (const k of ['l', 'p', 'a', 'i']) for (const x of p[k]) {
  const cl = (k === 'p' ? 'p:' : '') + x.t; if (!pedidos.has(cl)) pedidos.set(cl, { k, c, t: alias[cl] ?? alias[x.t] ?? x.t });
}
const titulos = [...new Set([...pedidos.values()].map((x) => x.t).filter((t) => !/^Q\d+$/.test(t)))];
const res = {};
await Promise.all(lotes(titulos, 50).map(async (l) => {
  const d = (await api('es.wikipedia.org', { action: 'query', titles: l.join('|'), redirects: 1, prop: 'pageprops|coordinates', ppprop: 'wikibase_item|disambiguation', colimit: 'max' })).query;
  const mapa = Object.fromEntries([...(d.normalized || []), ...(d.redirects || [])].map((x) => [x.from, x.to]));
  const pag = Object.fromEntries(d.pages.map((x) => [x.title, x]));
  for (const t of l) { let q = t; for (let i = 0; i < 4 && mapa[q]; i++) q = mapa[q]; const g = pag[q]; res[t] = g?.missing || !g ? null : { t: g.title, q: g.pageprops?.wikibase_item, x: g.pageprops && 'disambiguation' in g.pageprops ? 1 : 0 }; }
}));
// Lo que falta se busca en Wikidata por nombre
const faltan = [...pedidos.values()].filter((x) => !/^Q\d+$/.test(x.t) && (!res[x.t] || res[x.t].x || !res[x.t].q));
const unicos = [...new Map(faltan.map((x) => [x.t, x])).values()];
const lit = (t) => '"' + t.replace(/ \([^)]*\)$/, '').replace(/["\\]/g, '') + '"';
const linea = [];
for (const l of lotes(unicos, 30)) {
  const d = await sparql(`SELECT ?s ?item ?itemLabel ?itemDescription ?num ?w WHERE { VALUES ?s { ${[...new Set(l.map((x) => lit(x.t)))].join(' ')} }
    SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch"; mwapi:search ?s; mwapi:language "es"; mwapi:limit "4". ?item wikibase:apiOutputItem mwapi:item. ?num wikibase:apiOrdinal true. }
    OPTIONAL { ?w schema:about ?item; schema:isPartOf <https://es.wikipedia.org/>. }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". } }`);
  for (const x of l) linea.push(`${x.c} ${x.k} «${x.t}»${res[x.t]?.x ? ' [desambiguación]' : ''}: ${d.filter((r) => `"${r.s}"` === lit(x.t)).sort((a, b) => a.num - b.num).map((r) => `${r.item} ${r.itemLabel} (${(r.itemDescription || '').slice(0, 45)})${r.w ? ' es=' + decodeURIComponent(r.w.split('/').pop()) : ''}`).join(' ; ')}`);
}
writeFileSync('.cache/resueltos.json', JSON.stringify(Object.fromEntries([...pedidos].map(([k, v]) => [k, /^Q\d+$/.test(v.t) ? { q: v.t } : res[v.t] && !res[v.t].x && res[v.t].q ? res[v.t] : null]))));
console.log(`${titulos.length} títulos, ${unicos.length} por revisar`);
console.log(linea.sort().join('\n'));
