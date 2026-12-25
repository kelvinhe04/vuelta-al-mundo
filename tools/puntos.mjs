// Sitios conocidos de todo el mundo (Wikidata, CC0) para poder tocar cualquier zona -> public/datos/puntos.json
// Paso 1: candidatos por popularidad. Paso 2: reparto parejo por el globo. Paso 3: nombre, tipo, país y artículo.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { lotes, sparql } from './red.mjs';

const RAD = Math.PI / 180, cand = new Map();
for (const [a, b] of [[60, 9999], [50, 60], [45, 50], [40, 45], [35, 40], [30, 35]]) {
  for (const r of await sparql(`SELECT ?s ?k ?n WHERE { ?s wikibase:sitelinks ?n . hint:Prior hint:rangeSafe true . FILTER(?n >= ${a} && ?n < ${b}) ?s wdt:P625 ?k }`)) {
    const m = /^Point\((\S+) (\S+)\)/.exec(r.k); if (!m || cand.has(r.s)) continue; // las coordenadas de otros astros llevan prefijo
    cand.set(r.s, { q: r.s, o: +m[1], a: +m[2], n: +r.n });
  }
  console.log(`${a} enlaces o más: ${cand.size}`);
}
// Celdas de unos 250 km de lado: en cada una entran los más conocidos, así también hay puntos en los desiertos
const celdas = new Map();
for (const x of cand.values()) { const f = Math.floor((x.a + 90) / 2.25), w = 2.25 / Math.max(.05, Math.cos(((f + .5) * 2.25 - 90) * RAD)), k = `${f}/${Math.floor((x.o + 180) / w)}`; (celdas.get(k) || celdas.set(k, []).get(k)).push(x); }
const elegidos = [...celdas.values()].flatMap((l) => l.sort((a, b) => b.n - a.n).filter((x, i) => i < 26 || x.n >= 75));
console.log(celdas.size, 'celdas,', elegidos.length, 'candidatos');
writeFileSync('.cache/puntos-1.json', JSON.stringify(elegidos));
async function detallar(l) {
  const cola = lotes(l.map((x) => x.q).sort(), 350), n = cola.length, det = {}, tipos = {}; let hechos = 0;
  const uno = async (q) => {
    const v = `VALUES ?s { ${q.map((x) => 'wd:' + x).join(' ')} }`;
    for (const r of await sparql(`SELECT ?s (SAMPLE(?le) AS ?es) (SAMPLE(?li) AS ?en) (SAMPLE(?ae) AS ?wt) (SAMPLE(?ai) AS ?we) (SAMPLE(?iso) AS ?c) (MAX(?p) AS ?pob) (MAX(?h) AS ?alt) (SAMPLE(?im) AS ?i) WHERE { ${v} OPTIONAL { ?s rdfs:label ?le FILTER(lang(?le)="es") } OPTIONAL { ?s rdfs:label ?li FILTER(lang(?li)="en") } OPTIONAL { ?x schema:about ?s; schema:isPartOf <https://es.wikipedia.org/>; schema:name ?ae } OPTIONAL { ?y schema:about ?s; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?ai } OPTIONAL { ?s wdt:P17/wdt:P297 ?iso } OPTIONAL { ?s wdt:P1082 ?p } OPTIONAL { ?s wdt:P2044 ?h } OPTIONAL { ?s wdt:P18 ?im } } GROUP BY ?s`)) det[r.s] = r;
    for (const r of await sparql(`SELECT ?s ?t ?tl WHERE { ${v} ?s wdt:P31 ?t . OPTIONAL { ?t rdfs:label ?tl FILTER(lang(?tl)="es") } }`)) (tipos[r.s] ??= []).push([r.t, r.tl || '']);
    if (++hechos % 10 === 0) console.log(`${hechos}/${n} lotes`);
  };
  await Promise.all([0, 1, 2, 3].map(async () => { for (let q; (q = cola.shift());) await uno(q); }));
  return l.map((x) => ({ ...x, ...det[x.q], t: tipos[x.q] || [] }));
}

/* 4. Clasificar por tipo y quedarse con lo que se puede visitar */
export const GRUPOS = [['Ciudad', 16], ['Pueblo', 5], ['Isla', 60], ['Volcán', 15], ['Montaña', 18], ['Lago', 45], ['Río', 12], ['Mar', 1500], ['Desierto', 480], ['Cascada', 2.6], ['Parque', 45], ['Paisaje natural', 26], ['Sitio arqueológico', 1.7], ['Templo', .9], ['Castillo o palacio', 1.1], ['Museo', .9], ['Puente', 1.5], ['Torre', 1.2], ['Estadio', 1.1], ['Monumento', 1]];
const G = Object.fromEntries(GRUPOS.map(([n], i) => [n, i]));
const NO = /lengua|idioma|dialecto|estado desaparecido|estado soberano|^país|^pais|estado hist|organizaci|batalla|temporada|terremoto|maremoto|evento|edición|período|imperio|^república|^colonia$|reino|ducado|dinast|califat|sultanato|universidad|facultad|escuela|colegio|aeropuerto|aeródromo|base aérea|metro$|red de|línea de|ferrocarril|editor|guerra|masacre|matanza|atentado|accidente|asedio|sitio de |conflicto|tratado|conferencia|elecci|expo|olímpic|campeonato|torneo|copa |empresa|equipo|club|banco|hospital|partido|ley|satélite|misión espacial|cráter lunar|fósil|cultura arqueol|pueblo indígena|etnia|grupo étnico|cometa|meteorito|serie|película|obra literaria|zona de operaciones|agencia|autopista|carretera|protectorado|territorio dependiente|continente|biblioteca|parlamento europeo/i;
const URBE = /ciudad|municip|comuna|villa|pueblo|asentamiento|localidad|capital|kreisstadt|metr[óo]poli|lugar designado|núcleo|aldea|barrio|poblaci|selo|town|urbano|gemeinde|freguesia|sede de condado|balneario|suburbio|entidad singular/i;
const NAT = [[/volc|estratovol/i, 'Volcán'], [/^isla|isla |islote|atol[óo]n|archipi[ée]lago|grupo de islas|cayo/i, 'Isla'], [/monta[ñn]a|^pico|cordillera|^cerro|^sierra|macizo|cumbre|monte|puerto de monta/i, 'Montaña'], [/cascada|catarata/i, 'Cascada'], [/^lago|lago |embalse|laguna|^salar|mar interior/i, 'Lago'], [/^r[íi]o|afluente|curso de agua/i, 'Río'], [/desierto|erg$/i, 'Desierto'], [/parque nacional|reserva|[áa]rea protegida|parque natural|parque estatal|zoológico|jard[íi]n|^parque/i, 'Parque'], [/^mar$|^mar |^océano|golfo|bah[íi]a|estrecho|oc[ée]ano|fosa|ensenada|sonda|arrecife/i, 'Mar'], [/cabo|pen[íi]nsula|valle|ca[ñn][óo]n|cueva|glaciar|playa|fiordo|bosque|g[ée]iser|meseta|llanura|depresi[óo]n|oasis|formaci[óo]n|acantilado|garganta|manantial|cr[áa]ter|punto geogr|punta|istmo|delta|humedal|estepa|selva/i, 'Paisaje natural'],
  [/iglesia|catedral|mezquita|templo|bas[íi]lica|monasterio|abad[íi]a|sinagoga|pagoda|santuario|convento|capilla/i, 'Templo'], [/castillo|palacio|fortaleza|fuerte|ciudadela|alc[áa]zar|kremlin|residencia/i, 'Castillo o palacio'], [/museo|galer[íi]a/i, 'Museo'], [/puente|viaducto|acueducto/i, 'Puente'], [/rascacielos|torre|observatorio|faro/i, 'Torre'], [/estadio|circuito|arena/i, 'Estadio'], [/yacimiento|sitio arqueol|ciudad antigua|ruina|polis|pir[áa]mide|tumba|necr[óo]polis|megal/i, 'Sitio arqueológico'], [/monumento|estatua|escultura|mausoleo|memorial|patrimonio|atracci[óo]n|punto de referencia|plaza|edificio|teatro|[óo]pera|presa|canal|central|campo de concentraci|campo de exterminio|puerta|muralla|muro|calle|avenida|parque de atracciones|cementerio|mercado|casa|cosm[óo]dromo|prisi[óo]n|estaci[óo]n/i, 'Monumento']];
// hechos históricos, regiones y seres que Wikidata ubica en un punto pero que no son un sitio
const HECHO = /^(guerra|protestas?|conferencia|asalto|batalla|masacre|matanza|incidente|revoluci|euromaid|monstruo|crisis|accidente|atentado|incendio|erupci|vuelo |asedio|sitio de|cumbre de|juegos |gran premio|copa |iglesia (ortodoxa|cat[óo]lica|anglicana)|ant[áa]rtida$|imperio|reino|camino de|cometa|pacto|tratado|motín|golpe|levantamiento|campaña|operaci|explosi|naufragio|jeddah tower|monte bazard|utc|caribe$|polinesia$|melanesia$|micronesia$|antillas$|oceanía$|casa de estuardo|real academia|anexo:|distrito|municipio de |condado|provincia|departamento)/i;
function clase(x) {
  const t = x.t.map(([, l]) => l).filter(Boolean), urbe = t.some((l) => URBE.test(l) && !NO.test(l) && !/^(provincia|distrito|condado|regi[óo]n|departamento|estado) /i.test(l));
  if (t.some((l) => /^pa[íi]s|estado soberano|estado desaparecido|lengua|idioma|batalla|aeropuerto|aeródromo|terremoto|organizaci|evento|temporada|atentado|accidente|universidad/i.test(l)) && !(urbe && +x.pob > 1000)) return null;
  if (urbe && +x.pob > 0) return +x.pob >= 20000 ? 'Ciudad' : 'Pueblo';
  const m = t.filter((l) => !NO.test(l)); for (const [r, g] of NAT) if (m.some((l) => r.test(l))) return g;
  if (urbe) return 'Pueblo';
  return +x.pob > 0 && !t.some((l) => /provincia|distrito|condado|regi[óo]n|departamento|[óo]blast|estado|prefectura|gobernaci|cant[óo]n|sujeto|divisi|subdivisi|administrativ|territorio/i.test(l)) ? (+x.pob >= 20000 ? 'Ciudad' : 'Pueblo') : null;
}
const propios = new Map(); // los lugares con ficha propia mandan sobre los de la lista general
const { paises } = JSON.parse(readFileSync('public/datos/indice.json')), fijos = [];
for (const p of paises) JSON.parse(readFileSync(`public/datos/paises/${p.id}.json`)).l.forEach((x, i) => { const f = { n: x.n, a: x.c0[0], o: x.c0[1], v: 70, f: [p.id, i] }; fijos.push(f); if (x.wt) propios.set(x.wt, f); if (x.en) propios.set('en:' + x.en, f); });
// País de cada punto: el del mapa; si cae en la orilla, el que dice Wikidata
const mapas = paises.map(({ id }) => ({ id, p: JSON.parse(readFileSync(`public/datos/contornos/${id}.json`)).map((p) => ({ p, c: p[0].reduce((m, [x, y]) => [Math.min(m[0], x), Math.min(m[1], y), Math.max(m[2], x), Math.max(m[3], y)], [999, 999, -999, -999]) })) })), ids = new Set(paises.map((p) => p.id));
function en(lat, lon) {
  for (const { id, p } of mapas) for (const { p: anillos, c } of p) {
    if (lon < c[0] || lon > c[2] || lat < c[1] || lat > c[3]) continue;
    let d = false; for (const a of anillos) for (let i = 0, j = a.length - 1; i < a.length; j = i++) if ((a[i][1] > lat) !== (a[j][1] > lat) && lon < (a[j][0] - a[i][0]) * (lat - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) d = !d;
    if (d) return id;
  } return null;
}
const nombres = new Set(paises.map((p) => p.n)), cuenta = {}; let puntos = [];
const sumar = (lista) => { for (const x of lista) {
  const f = propios.get(x.wt) || propios.get('en:' + x.we); if (f) { f.v = Math.max(f.v, x.n); continue; }
  const g = clase(x), n0 = (x.es || x.en || '').replace(/\s*\([^)]*\)$/, ''), n = n0 && n0[0].toUpperCase() + n0.slice(1);
  if (!g || !n || /^condado|^provincia|^distrito de|^departamento|^regi[óo]n /i.test(n) || HECHO.test(n) || nombres.has(n)) continue;
  const mar = g === 'Mar', c = mar ? '' : en(x.a, x.o) || (ids.has(x.c) ? x.c : '');
  cuenta[g] = (cuenta[g] || 0) + 1; puntos.push({ n, a: x.a, o: x.o, v: x.n, g: G[g], t: x.wt ? (x.wt === n ? 0 : x.wt) : 'en:' + x.we, c });
} };
sumar(await detallar(elegidos));
// Segunda tanda: los países con pocos puntos suman los siguientes más conocidos
const base = JSON.parse(readFileSync('.cache/base.json')), con = {}; for (const x of puntos) con[x.c] = (con[x.c] || 0) + 1;
const pocos = paises.filter((p) => (con[p.id] || 0) < 70 && base[p.id]?.q).map((p) => p.id), extra = new Map(), turnos = [...pocos];
await Promise.all([0, 1, 2, 3].map(async () => { for (let c; (c = turnos.shift());) for (const r of await sparql(`SELECT ?s ?k ?n WHERE { ?s wdt:P17 wd:${base[c].q}; wikibase:sitelinks ?n; wdt:P625 ?k . FILTER(?n >= 4) } ORDER BY DESC(?n) LIMIT 170`)) { const m = /^Point\((\S+) (\S+)\)/.exec(r.k); if (m && !cand.has(r.s) && !extra.has(r.s)) extra.set(r.s, { q: r.s, o: +m[1], a: +m[2], n: +r.n }); } }));
console.log(pocos.length, 'países con pocos puntos,', extra.size, 'candidatos más'); sumar(await detallar([...extra.values()]));
const vistos = new Set(); puntos = [...puntos.filter((x) => { const k = `${x.n}/${x.a.toFixed(1)}/${x.o.toFixed(1)}`; return !vistos.has(k) && vistos.add(k); }), ...fijos].sort((a, b) => b.v - a.v);
writeFileSync('public/datos/puntos.json', JSON.stringify({ g: GRUPOS, p: puntos.map((x) => [x.n, +x.a.toFixed(4), +x.o.toFixed(4), x.f ? -1 : x.g, x.f || x.t, ...(x.f ? [] : [x.c])]) }));
console.log(puntos.length, 'puntos', cuenta);
