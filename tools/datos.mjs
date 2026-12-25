// Paso 3: reúne nombres, fechas, coordenadas, textos y fotos, y escribe public/datos/paises/*.json e indice.json
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { api, bajar, lotes, sparql } from './red.mjs';
import { PIDE, ficha as fichaDe } from '../src/commons.js';
import { leerFichas } from './fichas.mjs';
import zonaDe from '@photostructure/tz-lookup';

const lee = (f, d = {}) => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d;
const P = leerFichas(), base = lee('.cache/base.json'), R = lee('.cache/resueltos.json'), E = lee('.cache/elegidos.json'), FIJO = lee('datos/fijos.json'), TEXTOS = lee('datos/textos.json'), CALLE = { ...lee('datos/calle.json'), ...lee('datos/miradores.json') }, EXTRA = lee('datos/coordenadas.json');
const rapido = process.argv.includes('--rapido'); // sin textos ni fotos, para probar el globo
for (const d of ['public/datos/paises', 'public/banderas', 'public/img']) mkdirSync(d, { recursive: true });
const q = (k, x) => { const cl = (k === 'p' ? 'p:' : '') + x.t; return cl in FIJO ? FIJO[cl] : R[cl]?.q ?? E[cl] ?? null; };
const dist = (a, b) => { const r = Math.PI / 180, s = Math.sin((b[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(s)); };
const punto = (s) => { const m = s?.match(/Point\(([-\d.eE]+) ([-\d.eE]+)\)/); return m && [+(+m[2]).toFixed(5), +(+m[1]).toFixed(5)]; };
const LANG = 'SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en,mul,fr,pt". }';

/* 1. Elementos: imagen, coordenadas, fechas y artículos */
const Q = {}, todos = new Set();
for (const p of Object.values(P)) for (const k of ['l', 'p', 'a', 'i']) for (const x of p[k]) { x.q = q(k, x); if (x.q) todos.add(x.q); }
await Promise.all(lotes([...todos].sort(), 220).map(async (l) => {
  const v = `VALUES ?s { ${l.map((x) => 'wd:' + x).join(' ')} }`;
  const [a, b] = await Promise.all([
    sparql(`SELECT ?s ?sLabel ?sDescription (SAMPLE(?im) AS ?img) (SAMPLE(?co) AS ?coord) (MIN(?na) AS ?nac) (MIN(?mu) AS ?mue) (SAMPLE(?hu) AS ?hum) WHERE { ${v} OPTIONAL { ?s wdt:P18 ?im } OPTIONAL { ?s wdt:P625 ?co } OPTIONAL { ?s wdt:P569 ?na } OPTIONAL { ?s wdt:P570 ?mu } OPTIONAL { ?s wdt:P31 wd:Q5. BIND(1 AS ?hu) } ${LANG} } GROUP BY ?s ?sLabel ?sDescription`),
    sparql(`SELECT ?s ?w WHERE { ${v} ?w schema:about ?s; schema:isPartOf ?sitio. VALUES ?sitio { <https://es.wikipedia.org/> <https://en.wikipedia.org/> <https://fr.wikipedia.org/> <https://pt.wikipedia.org/> <https://de.wikipedia.org/> } }`)]);
  for (const r of a) Q[r.s] = { n: r.sLabel, d: r.sDescription, img: r.img && decodeURIComponent(r.img.split('/').pop()), c: punto(r.coord), nac: r.nac, mue: r.mue, hum: r.hum, w: {} };
  for (const r of b) if (Q[r.s]) Q[r.s].w[r.w.slice(8, 10)] = decodeURIComponent(r.w.split('/wiki/')[1]).replace(/_/g, ' ');
}));
/* 2. Países */
const qp = Object.fromEntries(Object.entries(base).filter(([, b]) => b.q).map(([c, b]) => [b.q, c])), vp = `VALUES ?s { ${Object.keys(qp).map((x) => 'wd:' + x).join(' ')} }`;
const [cap, pob, area, len, mon] = await Promise.all([
  sparql(`SELECT ?s ?c ?cLabel ?co ?r WHERE { ${vp} ?s p:P36 ?st. ?st ps:P36 ?c; wikibase:rank ?r. FILTER NOT EXISTS { ?st pq:P582 ?f } FILTER(?r != wikibase:DeprecatedRank) OPTIONAL { ?c wdt:P625 ?co } ${LANG} }`),
  sparql(`SELECT ?s ?n ?f WHERE { ${vp} ?s p:P1082 ?st. ?st ps:P1082 ?n; wikibase:rank ?r. OPTIONAL { ?st pq:P585 ?f } FILTER(?r != wikibase:DeprecatedRank) }`),
  sparql(`SELECT ?s ?n WHERE { ${vp} ?s p:P2046 ?st. ?st a wikibase:BestRank; psn:P2046/wikibase:quantityAmount ?n }`),
  sparql(`SELECT ?s ?c ?cLabel WHERE { ${vp} ?s p:P37 ?st. ?st ps:P37 ?c; a wikibase:BestRank. FILTER NOT EXISTS { ?st pq:P582 ?f } ${LANG} }`),
  sparql(`SELECT ?s ?c ?cLabel WHERE { ${vp} ?s p:P38 ?st. ?st ps:P38 ?c; a wikibase:BestRank. FILTER NOT EXISTS { ?st pq:P582 ?f } ${LANG} }`)]);
// Artículo de cada capital, para su foto y su texto
const artCap = Object.fromEntries((await Promise.all(lotes([...new Set(cap.map((r) => r.c))].sort(), 250).map((l) => sparql(`SELECT ?s ?w WHERE { VALUES ?s { ${l.map((x) => 'wd:' + x).join(' ')} } ?w schema:about ?s; schema:isPartOf <https://es.wikipedia.org/> }`)))).flat().map((r) => [r.s, decodeURIComponent(r.w.split('/wiki/')[1]).replace(/_/g, ' ')])), CAPITALES = lee('datos/capitales.json');
const de = (t, c) => t.filter((r) => qp[r.s] === c);

/* 3. Textos de Wikipedia para los lugares */
const lugares = Object.entries(P).flatMap(([c, p]) => p.l.map((x) => ({ c, x })));
const textos = {};
const frases = (t) => {
  let s = t.split('\n').find((x) => x.length > 60) || t.split('\n')[0] || '';
  for (let i = 0; i < 4; i++) s = s.replace(/\s*[([][^()[\]]*[)\]]/g, '');
  s = s.replace(/\s+([,.;:])/g, '$1').replace(/,\s*,/g, ',').replace(/\s{2,}/g, ' ').replace(/​/g, '').trim();
  const f = s.match(/.+?[.!?](?=\s+[A-ZÁÉÍÓÚÑ¿«"]|$)/g) || [s]; let o = '';
  for (let i = 0; i < f.length; i++) { // no cortar en abreviaturas
    let x = f[i]; while (/(\b[A-Z]|\b(?:a|d|C|c|St|Sta|Sto|Sr|Dr|km|aprox|núm|n|h|m|EE|UU|s|S|ca))\.$/.test(x) && f[i + 1]) x += f[++i];
    if (o && (o + x).length > 430) break; o += x; if (o.length > 300) break;
  }
  return o.trim();
};
if (!rapido) {
  // Resúmenes guardados título por título: un cambio pequeño solo consulta lo nuevo
  const resumen = lee('.cache/resumen.json'), tit = [...new Set(lugares.map(({ x }) => Q[x.q]?.w.es).filter(Boolean))];
  await Promise.all(lotes(tit.filter((t) => !(t in resumen)).sort(), 20).map(async (l) => {
    const d = (await api('es.wikipedia.org', { action: 'query', prop: 'extracts', exintro: 1, explaintext: 1, exlimit: 20, redirects: 1, titles: l.join('|') })).query, m = Object.fromEntries([...(d.normalized || []), ...(d.redirects || [])].map((r) => [r.from, r.to])), g = Object.fromEntries(d.pages.map((y) => [y.title, y.extract]));
    for (const t of l) { let a = t; for (let i = 0; i < 3 && m[a]; i++) a = m[a]; resumen[t] = g[a] || ''; }
  }));
  writeFileSync('.cache/resumen.json', JSON.stringify(resumen));
  for (const t of tit) if (resumen[t]) textos[t] = frases(resumen[t]);
}

/* 4. Fotos: la principal y las del artículo, con autor y licencia */
const info = lee('.cache/info.json'); // lo ya consultado, foto por foto: así un cambio pequeño no repite todo
async function pedirInfo(nombres) {
  await Promise.all(lotes([...new Set(nombres)].filter((n) => !(n in info)).sort(), 50).map(async (l) => {
    const d = (await api('commons.wikimedia.org', { action: 'query', titles: l.map((n) => 'File:' + n).join('|'), ...PIDE })).query, m = {};
    for (const p of d.pages) m[p.title.slice(5)] = p.imageinfo?.[0];
    for (const x of d.normalized || []) m[x.from.slice(5)] = m[x.to.slice(5)];
    for (const n of l) info[n] = m[n] ?? null;
  }));
  writeFileSync('.cache/info.json', JSON.stringify(info));
}
const ficha = (n) => fichaDe(info[n]);
// vistas aéreas, nocturnas, interiores y panorámicas que Wikidata tiene aparte
const extra = {};
if (!rapido) {
  for (const l of lotes([...new Set(lugares.map(({ x }) => x.q).filter(Boolean))].sort(), 300)) for (const r of await sparql(`SELECT ?s ?i WHERE { VALUES ?s { ${l.map((x) => 'wd:' + x).join(' ')} } ?s wdt:P8592|wdt:P4291|wdt:P5775|wdt:P3451 ?i }`)) (extra[r.s] ??= []).push(decodeURIComponent(r.i.split('/').pop()));
  await pedirInfo([...todos].flatMap((k) => [Q[k]?.img, ...(extra[k] || []).slice(0, 2)]).filter(Boolean));
  console.log('fotos principales listas');
  // A quien le falta foto se le busca la principal de su artículo en inglés o en español
  const falta = [...todos].filter((k) => { const y = Q[k]?.img && ficha(Q[k].img); return Q[k] && (!y || y.w < 500); });
  for (const w of ['en', 'es', 'fr']) {
    const t = [...new Set(falta.filter((k) => !Q[k].alt).map((k) => Q[k].w[w]).filter(Boolean))].sort();
    for (const l of lotes(t, 50)) {
      const d = (await api(`${w}.wikipedia.org`, { action: 'query', prop: 'pageimages', piprop: 'name', pilicense: 'free', pilimit: 50, redirects: 1, titles: l.join('|') })).query, m = {}, g = Object.fromEntries(d.pages.map((p) => [p.title, p.pageimage]));
      for (const r of [...(d.normalized || []), ...(d.redirects || [])]) m[r.from] = r.to;
      for (const k of falta) { let a = Q[k].w[w]; if (Q[k].alt || !l.includes(a)) continue; for (let i = 0; i < 3 && m[a]; i++) a = m[a]; const n = g[a]?.replace(/_/g, ' '); if (n && (/\.(jpe?g|png|webp|tiff?)$/i.test(n)) && !/map|flag|logo|locat|coat|icon/i.test(n)) Q[k].alt = n; }
    }
  }
  const propias = lee('datos/fotos.json'); // foto elegida a mano: título -> archivo de Commons
  await pedirInfo([...falta.map((k) => Q[k].alt), ...Object.values(propias)].filter(Boolean));
  for (const k of falta) { const y = Q[k].alt && ficha(Q[k].alt), z = Q[k].img && ficha(Q[k].img); if (y && y.w > (z?.w || 0)) Q[k].img = Q[k].alt; }
for (const p of Object.values(P)) for (const g of ['l', 'p', 'a', 'i']) for (const x of p[g]) x.foto = propias[x.e] || propias[x.t];
}
/* 5. Panorámicas de 360° cerca de cada lugar */
const esferas = lee('.cache/esferas.json', []);
const usadas = new Set();
function esfera(x, c) {
  const lim = Math.min(1.6, Math.max(.35, x.km * .18)), v = esferas.map((e) => ({ e, d: dist(c, e.c) })).filter((v) => v.d < lim && !usadas.has(v.e.n) && !/interior|toilet|metro|station|parking|office/i.test(v.e.n)).sort((a, b) => (a.d - (a.e.q ? .25 : 0)) - (b.d - (b.e.q ? .25 : 0)))[0]?.e;
  if (!v) return null; usadas.add(v.n); const { u, o, w, a, l, p } = v; return { u, o, w, a, l, p, n: x.e };
}

/* 6. Banderas: dibujo y colores */
async function bandera(c) {
  const iso = c.toLowerCase(), a = `node_modules/flag-icons/flags/4x3/${iso}.svg`, b = `public/banderas/${c}.svg`;
  if (existsSync(a)) copyFileSync(a, b); else if (!existsSync(b)) { const s = c === 'CYN' && await bajar('https://commons.wikimedia.org/wiki/Special:FilePath/Flag_of_the_Turkish_Republic_of_Northern_Cyprus.svg'); if (!s) { console.log('sin bandera', c); return ['#b8303a', '#ffffff', '#24529b']; } writeFileSync(b, s); }
  const { data } = await sharp(b).resize(48, 36, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true }), h = new Map();
  for (let i = 0; i < data.length; i += 3) { const k = [data[i], data[i + 1], data[i + 2]].map((v) => v >> 4).join(); const e = h.get(k) || [0, 0, 0, 0]; e[0]++; e[1] += data[i]; e[2] += data[i + 1]; e[3] += data[i + 2]; h.set(k, e); }
  const col = [...h.values()].map((e) => ({ n: e[0], r: e[1] / e[0], g: e[2] / e[0], b: e[3] / e[0] })).sort((a, b) => b.n - a.n), out = [];
  for (const x of col) if (x.n > 20 && out.length < 3 && !out.some((y) => Math.hypot(x.r - y.r, x.g - y.g, x.b - y.b) < 70)) out.push(x);
  const hex = out.map((x) => '#' + [x.r, x.g, x.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')), claro = (s) => parseInt(s.slice(1, 3), 16) * .3 + parseInt(s.slice(3, 5), 16) * .59 + parseInt(s.slice(5), 16) * .11;
  if (hex.length === 1) hex.push('#ffffff', hex[0]); if (hex.length === 2) hex.push(hex[0]);
  if (hex[0] !== hex[2]) { const i = hex.findIndex((s) => claro(s) > 225); if (i >= 0 && i !== 1) [hex[i], hex[1]] = [hex[1], hex[i]]; }
  return hex;
}

/* 7. Escribir */
const NOMBRES = { SZ: 'Esuatini', TW: 'Taiwán', SX: 'Sint Maarten', MF: 'San Martín', SH: 'Santa Elena, Ascensión y Tristán de Acuña', CYN: 'Chipre del Norte', CZ: 'Chequia', FM: 'Micronesia', MM: 'Myanmar', BD: 'Bangladés', CN: 'China', CI: 'Costa de Marfil', CD: 'República Democrática del Congo', CG: 'República del Congo', MK: 'Macedonia del Norte', PS: 'Palestina', TL: 'Timor Oriental', VA: 'Ciudad del Vaticano', KR: 'Corea del Sur', KP: 'Corea del Norte', HK: 'Hong Kong', MO: 'Macao', EH: 'Sahara Occidental', IE: 'Irlanda', GE: 'Georgia', BH: 'Baréin', QA: 'Catar', SA: 'Arabia Saudita', US: 'Estados Unidos', PF: 'Polinesia Francesa', WF: 'Wallis y Futuna', TF: 'Tierras Australes Francesas', ...lee('datos/nombres.json') };
const CONT = { 'North America': 'América', 'South America': 'América', Europe: 'Europa', Africa: 'África', Asia: 'Asia', Oceania: 'Oceanía', Antarctica: 'Antártida', 'Seven seas (open ocean)': 'Territorio insular' };
const CIFRAS = lee('datos/cifras.json'), ZONAS = lee('datos/zonas.json'); // cifras del Banco Mundial y husos de los países que tienen varios
// Territorios que dependen de otro Estado o sin reconocimiento amplio: se ven en el ranking, pero sin número
const TERRITORIO = new Set('GL PR BM KY TC AW CW SX MF BL AI MS VG VI PM FK GS FO GG JE IM AX EH SH HK MO NC PF CK NU GU MP AS WF PN NF AQ CYN TF'.split(' '));
const AJUSTE = lee('datos/ajustes.json'); // capital, idiomas o moneda corregidos a mano
const may = (s) => s[0].toUpperCase() + s.slice(1), anio = (s) => { if (!s || !/^-?\d/.test(s)) return null; const y = parseInt(s, 10); return y < 0 ? `${-y} a. C.` : `${y}`; };
const aviso = [], indice = [], creditos = [], mini = (y) => y.w <= 330 ? y.o : y.u.replace('{}', 330);
for (const [c, p] of Object.entries(P)) {
  const b = base[c]; if (!b) { aviso.push('sin mapa ' + c); continue; }
  const aj = AJUSTE[c] || {}, caps = de(cap, c).sort((x, y) => y.r.includes('Preferred') - x.r.includes('Preferred')), pp = de(pob, c).filter((r) => r.f).sort((x, y) => y.f.localeCompare(x.f))[0], ar = de(area, c)[0];
  const f = { id: c, n: NOMBRES[c] || b.es, r: b.r, b: b.b, cont: CONT[b.cont] || b.cont, h: p.h, t: p.t, col: await bandera(c) };
  const k = aj.cap ? { cLabel: aj.cap[0], co: `Point(${aj.cap[2]} ${aj.cap[1]})` } : aj.cap === null ? null : caps[0]; if (k) f.cap = { n: k.cLabel, c: punto(k.co) || undefined };
  // capitales: [nombre, papel, latitud, longitud, artículo]
  if (CAPITALES[c]) f.caps = CAPITALES[c]; else if (f.cap) { if (!f.cap.c) aviso.push('capital sin coordenadas ' + c); else f.caps = [[f.cap.n, 'Capital', ...f.cap.c, artCap[k.c] || f.cap.n]]; }
  const cif = CIFRAS[c] || {}, po = cif.pob || ('pob' in aj ? aj.pob : (pp && [Math.round(+pp.n), +pp.f.slice(0, 4)])); if (po) f.pob = po; else if (!('pob' in aj)) aviso.push('sin población ' + c);
  const sup = aj.area || (ar && +(+ar.n / 1e6).toPrecision(6)); if (sup) f.area = sup; else aviso.push('sin superficie ' + c);
  const nom = (t, r) => [...new Set(de(t, c).map((y) => y.cLabel.replace(r, '')))].filter((s) => !/^Q\d+$/.test(s)).slice(0, 4).map(may);
  if (cif.pib) f.pib = cif.pib; if (cif.vida) f.vida = cif.vida; if (TERRITORIO.has(c)) f.ter = 1;
  const donde = f.cap?.c || [b.r[1], b.r[0]]; f.z = ZONAS[c] || [[(f.cap?.n || f.n).split(',')[0], zonaDe(...donde)]];
  f.len = aj.len || nom(len, /^(idioma|lengua) /i); f.mon = aj.mon || nom(mon, /^$/);
  f.l = p.l.map((x) => {
    const e = Q[x.q], c0 = EXTRA[x.t] || e?.c; if (!c0) { aviso.push(`sin coordenadas ${c} «${x.t}» ${x.q || ''} ${e?.n || ''}`); return null; }
    if (!(c0[1] > b.b[0] - 3 && c0[1] < b.b[2] + 3 && c0[0] > b.b[1] - 3 && c0[0] < b.b[3] + 3) && b.b[2] - b.b[0] < 300) aviso.push(`FUERA ${c} «${x.t}» ${x.q} ${e?.n} ${c0} caja ${b.b}`);
    const orden = [...new Set([x.foto || e?.img, ...(extra[x.q] || []).slice(0, 2)].filter(Boolean))].map(ficha).filter((y) => y && y.w >= 330).map(({ h: _h, q: _q, ...y }) => y);
    const w = e?.w.es ? 'es' : ['en', 'fr', 'pt', 'de'].find((i) => e?.w[i]), d = TEXTOS[x.t] || textos[e?.w.es]; if (!d && !rapido) aviso.push(`sin texto ${c} «${x.t}» (${e?.d || ''})`); if (!orden.length && !rapido) aviso.push(`sin foto ${c} «${x.t}»`);
    return { n: x.e, km: x.km, c0, d, w: w && `https://${w}.wikipedia.org/wiki/${encodeURIComponent(e.w[w].replace(/ /g, '_'))}`, f: orden, wt: e?.w.es, en: e?.w.en, e: esfera(x, c0) || undefined, s: CALLE[`${c}/${x.t}`] || undefined };
  }).filter(Boolean);
  f.p = p.p.map((x) => { const e = Q[x.q], y = (x.foto || e?.img) && ficha(x.foto || e.img); if (!e) aviso.push(`producto sin elemento ${c} «${x.t}» ${x.q}`); else if (!y && !rapido) aviso.push(`producto sin foto «${x.t}» ${x.q}`); if (y) creditos.push([c, x.e, y]); return { n: x.e, m: y ? mini(y) : undefined }; });
  for (const g of ['a', 'i']) f[g] = p[g].map((x) => {
    const e = Q[x.q], y = (x.foto || e?.img) && ficha(x.foto || e.img), w = e?.w.es ? 'es' : ['en', 'fr', 'pt', 'de'].find((i) => e?.w[i]), n = anio(e?.nac), m = anio(e?.mue); if (!e) aviso.push(`persona sin elemento ${c} «${x.t}»`);
    if (y) creditos.push([c, x.e, y]); return { n: x.e, d: x.d, v: e?.hum && n ? m ? `${n}–${m}` : `Nació en ${n}` : undefined, m: y ? mini(y) : undefined, w: w && `https://${w}.wikipedia.org/wiki/${encodeURIComponent(e.w[w].replace(/ /g, '_'))}` };
  });
  f.l.forEach((x) => { if (x.f[0]) creditos.push([c, x.n, x.f[0]]); });
  writeFileSync(`public/datos/paises/${c}.json`, JSON.stringify(f));
  indice.push({ id: c, n: f.n, k: b.n, r: b.r, caps: f.caps, m: [f.area || 0, f.pob?.[0] || 0, f.pib?.[0] || 0, f.vida?.[0] || 0], ...(f.ter ? { ter: 1 } : {}), l: f.l.map((x) => x.n), lm: f.l.map((x) => x.f[0]) });
}
const EMPEZAR = [['PE', 'Machu Picchu'], ['IT', 'Coliseo'], ['EG', 'Guiza'], ['FR', 'Eiffel'], ['JO', 'Petra'], ['IN', 'Taj Mahal'], ['AU', 'pera de S'], ['JP', 'Fuji'], ['BR', 'Cristo'], ['KH', 'Angkor'], ['US', 'Cañón'], ['CN', 'Muralla'], ['GR', 'Parten'], ['ES', 'Alhambra'], ['TZ', 'Kilimanjaro'], ['MX', 'Chich'], ['TR', 'Capadocia'], ['CL', 'Paine'], ['PA', 'Canal']];
const empezar = EMPEZAR.map(([c, s]) => { const i = indice.find((x) => x.id === c), k = i?.l.findIndex((n) => n.includes(s)); return k >= 0 && (rapido || i.lm[k]) ? { id: c, i: k, n: i.l[k], m: `inicio/${c}.webp`, f: i.lm[k] } : (aviso.push(`empezar: ${c} ${s}`), null); }).filter(Boolean);
writeFileSync('public/datos/indice.json', JSON.stringify({ paises: indice.map(({ lm, ...x }) => x), empezar: empezar.map(({ f, ...x }) => x) }));
writeFileSync('.cache/miniaturas.json', JSON.stringify(Object.fromEntries(empezar.map((x) => [x.m, x.f]))));
// Página de créditos: autor y licencia de cada foto que se muestra en miniatura
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), porPais = indice.map((p) => { const v = creditos.filter((x) => x[0] === p.id); return v.length ? `<details><summary>${esc(p.n)}</summary><ul>${v.map(([, n, y]) => `<li>${esc(n)}: <a href="${esc(y.p)}">${esc(y.a)}</a>, ${esc(y.l)}</li>`).join('')}</ul></details>` : ''; }).join('\n');
writeFileSync('public/creditos.html', `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Créditos, Vuelta al mundo</title><link rel="icon" href="icono.svg">
<style>body{margin:0;background:#dbe7f1;color:#14284b;font:17px/1.55 system-ui,sans-serif}main{max-width:44rem;margin:auto;padding:40px 22px 70px}h1{font-size:34px;line-height:1.1;margin:0 0 18px}h2{font-size:22px;margin:34px 0 8px}a{color:inherit}summary{cursor:pointer;font-weight:600;padding:5px 0}ul{margin:4px 0 14px;padding-left:20px}li{font-size:15px}</style><main>
<h1>Créditos</h1><p><a href="./">Volver al globo</a></p>
<h2>El globo</h2><ul><li>Tierra de día y de noche: NASA Earth Observatory, dominio público.</li><li>Imágenes satelitales de cerca: Esri, Maxar, Earthstar Geographics y la comunidad de usuarios de GIS.</li><li>Relieve: <a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles en AWS</a>, con datos de Mapzen, USGS, JAXA, Copernicus y otros.</li><li>Nubes y Vía Láctea: <a href="https://www.solarsystemscope.com/textures/">Solar System Scope</a>, CC BY 4.0, con ajustes de tamaño y tono.</li><li>Estrellas: <a href="https://github.com/ofrohn/d3-celestial">d3-celestial</a>, BSD.</li><li>Fronteras: <a href="https://www.naturalearthdata.com/">Natural Earth</a>, dominio público. Crimea se dibuja como parte de Ucrania, según las Naciones Unidas. Las fronteras no expresan una posición sobre territorios en disputa.</li><li>Banderas: <a href="https://github.com/lipis/flag-icons">flag-icons</a>, MIT.</li><li>Letra Georama: Google Fonts, OFL.</li></ul>
<h2>Textos y datos</h2><p>Las descripciones de los lugares son extractos de Wikipedia en español, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es">CC BY-SA 4.0</a>, recortados; cada ficha enlaza a su artículo. Superficie, idiomas, fechas y la lista de sitios que se pueden tocar: Wikidata, CC0. Población, economía y esperanza de vida: <a href="https://data.worldbank.org/">Banco Mundial</a>, CC BY 4.0; donde no hay dato suyo, la población es de Wikidata.</p><p>El nombre del punto que tocas lo da Nominatim, con datos de los <a href="https://www.openstreetmap.org/copyright">colaboradores de OpenStreetMap</a>, ODbL: tu navegador le envía las coordenadas tocadas. Zonas horarias: <a href="https://github.com/photostructure/tz-lookup">tz-lookup</a>, CC0.</p>
<h2>Fotos</h2><p>Todas vienen de Wikimedia Commons. Se muestran recortadas y conservan su licencia. Al abrir un lugar se ve el autor de cada foto grande.</p>
${porPais}</main></html>`);
writeFileSync('.cache/avisos.txt', aviso.join('\n'));
console.log(`${indice.length} países, ${indice.reduce((s, x) => s + x.l.length, 0)} lugares, ${creditos.length} fotos, ${aviso.length} avisos, ${usadas.size} panorámicas`);
