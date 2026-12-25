// Ficha de un punto cualquiera del mundo: qué es, qué hora es, a qué altura está, fotos y qué hay cerca.
import { PIDE, ficha, masFotos, sirve } from './commons.js';
import { KM, RAD, angulo } from './geo.js';
import { asa, desdeArriba, equis, mostrar, pintarFotos } from './hoja.js';
import { desfase, dia, diferencia, esDia, reloj, utc, zonaDe } from './hora.js';
import { mar } from './mares.js';
import { tituloDe } from './puntos.js';
import { $, h, miles } from './util.js';

const json = async (u, q) => { const r = await fetch(u + '?' + new URLSearchParams(q)); if (!r.ok) throw new Error(r.status); return r.json(); };
const wiki = (l, q) => json(`https://${l}.wikipedia.org/w/api.php`, { action: 'query', format: 'json', formatversion: 2, origin: '*', redirects: 1, ...q });
const LATINO = /^[\p{Script=Latin}\p{N}\p{P}\p{Zs}\p{Sk}]+$/u, may = (s) => s && s[0].toUpperCase() + s.slice(1);
// OpenStreetMap a veces solo tiene el nombre en inglés: «Tamanrasset District» pasa a «Distrito de Tamanrasset»
const DIV = { District: 'Distrito', Rayon: 'Distrito', Province: 'Provincia', Region: 'Región', County: 'Condado', Department: 'Departamento', Prefecture: 'Prefectura', Governorate: 'Gobernación', Municipality: 'Municipio', State: 'Estado', Island: 'Isla', Islands: 'Islas' };
const enEs = (s) => s.replace(/^(?:d'|de )?(.+) (District|Rayon|Province|Region|County|Department|Prefecture|Governorate|Municipality|State|Islands?)$/i, (_, n, k) => `${DIV[k[0].toUpperCase() + k.slice(1).toLowerCase()]} ${/^isla/i.test(DIV[k] || '') ? '' : 'de '}${n}`);
export const distancia = (km) => km < 1 ? `${Math.max(10, Math.round(km * 100) * 10)} m` : `${miles(km < 10 ? Math.round(km * 10) / 10 : Math.round(km))} km`;

/* Nombre del punto: OpenStreetMap, una consulta por segundo como máximo y solo cuando alguien toca */
const nombres = new Map(); let turno = Promise.resolve();
function nombrar(a, o, zoom, sigue) {
  const k = `${a.toFixed(3)},${o.toFixed(3)},${zoom}`; if (nombres.has(k)) return nombres.get(k);
  const p = turno.then(() => { if (!sigue()) throw new Error('ya no hace falta'); return json('https://nominatim.openstreetmap.org/reverse', { format: 'jsonv2', lat: a.toFixed(5), lon: o.toFixed(5), zoom, 'accept-language': 'es,en', extratags: 1 }); }); turno = p.catch(() => {}).then(() => new Promise((r) => setTimeout(r, 1100)));
  nombres.set(k, p); p.catch(() => nombres.delete(k)); return p;
}
export async function buscarEnMapa(q) {
  const p = turno.then(() => json('https://nominatim.openstreetmap.org/search', { format: 'jsonv2', q, limit: 1, 'accept-language': 'es,en', extratags: 1 })); turno = p.catch(() => {}).then(() => new Promise((r) => setTimeout(r, 1100)));
  const [x] = await p; if (!x) return null; const [s, n, w, e] = x.boundingbox.map(Number), km = Math.max((n - s) * 111, (e - w) * 111 * Math.cos(x.lat * RAD));
  return { a: +x.lat, o: +x.lon, n: x.name && LATINO.test(x.name) ? x.name : q, donde: x.display_name.split(', ').slice(1).filter((y) => LATINO.test(y) && !/\d{3}/.test(y)).slice(-3).join(', '), km: Math.max(3, Math.min(1500, km * 1.3)), wd: x.extratags?.wikidata };
}
/* Altura del terreno o profundidad del mar */
async function cota(a, o, z = 11) {
  const n = 2 ** z, X = (o / 360 + .5) * n, Y = (1 - Math.asinh(Math.tan(Math.max(-85, Math.min(85, a)) * RAD)) / Math.PI) / 2 * n;
  const b = await createImageBitmap(await (await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${Math.floor(X) % n}/${Math.floor(Y)}.png`)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  c.drawImage(b, -Math.floor(X % 1 * 256), -Math.floor(Y % 1 * 256)); const p = c.getImageData(0, 0, 1, 1).data; b.close(); return p[0] * 256 + p[1] + p[2] / 256 - 32768;
}
const recortar = (t) => { t = (t || '').replace(/\s*\[[^\]]*\]/g, '').replace(/ ?\([^()]*(?:\/|pronunci|AFI|escuchar|en \w+:)[^()]*\)/g, '').replace(/\s+/g, ' ').trim(); if (t.length < 640) return t; const c = t.slice(0, 640), i = c.lastIndexOf('. '); return i > 200 ? c.slice(0, i + 1) : c.slice(0, c.lastIndexOf(' ')) + '…'; };
async function articulo([l, titulo]) {
  const p = (await wiki(l, { prop: 'extracts|info|pageimages', inprop: 'url', exintro: 1, explaintext: 1, piprop: 'thumbnail', pithumbsize: 960, titles: titulo })).query?.pages?.[0]; if (!p || p.missing) return null;
  return { l, titulo: p.title, texto: l === 'es' ? recortar(p.extract) : '', url: p.fullurl };
}
async function deWikidata(q) {
  const e = (await json('https://www.wikidata.org/w/api.php', { action: 'wbgetentities', format: 'json', origin: '*', ids: q, props: 'sitelinks|descriptions', languages: 'es', sitefilter: 'eswiki|enwiki' })).entities?.[q], s = e?.sitelinks, r = s?.eswiki ? ['es', s.eswiki.title] : s?.enwiki ? ['en', s.enwiki.title] : null; if (r) r.d = may(e.descriptions?.es?.value); return r;
}
/* Fotos tomadas a menos de 10 km */
async function fotosCerca(a, o) {
  const r = await json('https://commons.wikimedia.org/w/api.php', { action: 'query', format: 'json', formatversion: 2, origin: '*', generator: 'geosearch', ggscoord: `${a.toFixed(5)}|${o.toFixed(5)}`, ggsradius: 10000, ggslimit: 60, ggsnamespace: 6, ...PIDE });
  return (r.query?.pages || []).sort((x, y) => x.index - y.index).map((p) => ({ n: p.title.replace(/^[^:]+:/, ''), i: p.imageinfo?.[0] })).filter(sirve).map(({ i }) => ficha(i)).filter(Boolean).sort((x, y) => y.q - x.q).slice(0, 10);
}
/* Artículos a menos de 10 km, con foto primero */
export async function articulosCerca(a, o, salvo) {
  const pedir = async (l) => ((await wiki(l, { generator: 'geosearch', ggscoord: `${a.toFixed(5)}|${o.toFixed(5)}`, ggsradius: 10000, ggslimit: 40, prop: 'coordinates|pageimages|description', colimit: 40, piprop: 'thumbnail', pithumbsize: 330, pilimit: 40 })).query?.pages || []).filter((p) => p.coordinates && !/^Anexo:|metro de|estación de|bombardeo|asesinato|atentado|accidente|incendio|protesta|manifestaci|masacre|matanza|estampida|terremoto|elecciones|campeonato|copa |torneo|festival|línea \d|diócesis|\b(1[5-9]|20)\d\d\b/i.test(p.title) && !/organizaci|empresa|compañía|asociaci|equipo|club|selecci|partido|evento|suceso|estampida|batalla|atentado|accidente|competici|torneo|revista|periódico|banco|línea|estación|persona|escritor|futbolista/i.test(p.description || ''))
    .map((p) => ({ n: p.title.replace(/\s*\([^)]*\)$/, ''), a: p.coordinates[0].lat, o: p.coordinates[0].lon, t: l === 'es' ? p.title : 'en:' + p.title, m: p.thumbnail?.source, d: l === 'es' ? may(p.description) : '', km: 2.4, dist: angulo(a, o, p.coordinates[0].lat, p.coordinates[0].lon) / KM }));
  let l = await pedir('es').catch(() => []); if (l.length < 4) l = [...l, ...(await pedir('en').catch(() => [])).filter((x) => !l.some((y) => Math.abs(x.a - y.a) + Math.abs(x.o - y.o) < .002))];
  return l.filter((x) => x.n !== salvo).sort((x, y) => !!y.m - !!x.m || x.dist - y.dist).slice(0, 12).sort((x, y) => x.dist - y.dist).map((x) => { x.m = mini(x, x.m); return x; });
}
// Sin foto, o si la del artículo es un mapa o un escudo, la miniatura es el sitio visto desde el satélite
const ESQUEMA = /\.svg|map|mapa|locat|karte|carte|flag|bandera|logo|coat|escudo|blason|wappen|plan/i;
const mini = (x, u) => u && !ESQUEMA.test(decodeURIComponent(u.split('/').pop())) ? u : desdeArriba({ c0: [x.a, x.o], km: Math.max(2, x.km || 6) });
/* Miniaturas de una lista de sitios, en una sola consulta por idioma */
export async function miniaturas(l) {
  await Promise.all(['es', 'en'].map(async (id) => {
    const v = l.filter((x) => x.m === undefined && tituloDe(x)?.[0] === id).slice(0, 50); if (!v.length) return;
    const q = (await wiki(id, { prop: 'pageimages', piprop: 'thumbnail', pithumbsize: 330, pilimit: 50, titles: v.map((x) => tituloDe(x)[1]).join('|') })).query || {}, de = Object.fromEntries([...(q.normalized || []), ...(q.redirects || [])].map((x) => [x.from, x.to])), por = Object.fromEntries((q.pages || []).map((p) => [p.title, p.thumbnail?.source]));
    for (const x of v) { let t = tituloDe(x)[1]; for (let i = 0; i < 3 && de[t]; i++) t = de[t]; x.m = mini(x, por[t]); }
  })).catch(() => {});
}

/* El sitio visto desde el satélite, con el punto en el centro */
export function satelite(a, o, km) {
  const z = Math.max(4, Math.min(16, Math.round(15.6 - Math.log2(km)))), n = 2 ** z, X = (o / 360 + .5) * n, Y = (1 - Math.asinh(Math.tan(Math.max(-84, Math.min(84, a)) * RAD)) / Math.PI) / 2 * n, x0 = Math.floor(X - 1), y0 = Math.floor(Y - 1), v = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const y = y0 + j; if (y < 0 || y >= n) continue; v.push(h('img', { src: `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${((x0 + i) % n + n) % n}`, alt: '', style: { left: `calc(50% + ${Math.round((x0 + i - X) * 256)}px)`, top: `calc(50% + ${Math.round((y - Y) * 256)}px)` } })); }
  return h('div', { class: 'satelite', role: 'img', 'aria-label': 'Vista desde el satélite' }, v);
}

export const tarjetas = (l, abrir) => h('ul', { class: 'cerca' }, l.map((x) => h('li', {}, h('button', { type: 'button', onclick: () => abrir(x) }, x.m ? h('img', { src: x.m, alt: '', loading: 'lazy' }) : h('span', { class: 'vacio', 'aria-hidden': 'true' }), h('span', {}, h('b', {}, x.n), (x.d || x.tipo) && h('small', {}, x.d || x.tipo), x.dist != null && h('small', {}, `A ${distancia(x.dist)}`))))));

const grados = (v, a, b) => `${Math.abs(v).toFixed(4).replace('.', ',')}° ${v >= 0 ? a : b}`;

/* La hoja. Se abre al instante con lo que ya se sabe y se completa a medida que llegan los datos */
export function hojaPunto(z, pais, porId, acc) {
  const enMar = !pais, dato = (t, id) => h('div', { id, hidden: true }, h('dt', {}, t), h('dd'));
  if (enMar && !z.n) { z.n = mar(z.a, z.o); z.t = z.n; z.libre = true; } if (enMar) z.tipo ??= 'Mar';
  const t = h('h2', { tabindex: -1, class: z.n ? '' : 'espera' }, z.n || 'Buscando qué hay aquí');
  $('#hoja').replaceChildren(asa(), equis(acc), h('div', { class: 'dentro ficha' },
    h('div', { class: 'barra' }, pais && h('button', { type: 'button', onclick: acc.volver }, h('img', { src: `banderas/${pais.id}.svg`, alt: '' }), `Volver a ${pais.n}`)), t, h('p', { class: 'donde' }, z.donde || [z.tipo && z.tipo !== 'Mar' && z.tipo, pais?.n].filter(Boolean).join(', ')),
    h('div', { id: 'fotos' }, !enMar && [satelite(z.a, z.o, Math.max(1.2, Math.min(z.km || 8, 60))), h('p', { class: 'credito' }, 'Vista desde el satélite. Imagen: Esri, Maxar')]),
    h('dl', { class: 'datos' }, dato('Hora local', 'd-hora'), dato(enMar ? 'Profundidad' : 'Altura', 'd-cota'), dato('Más cerca', 'd-cerca'), h('div', {}, h('dt', {}, 'Coordenadas'), h('dd', {}, grados(z.a, 'N', 'S'), h('br'), grados(z.o, 'E', 'O')))),
    h('div', { id: 'resumen' }), h('div', { id: 'cerca' }),
    !enMar && h('a', { class: 'accion clara', href: `https://www.google.com/maps/search/?api=1&query=${z.a.toFixed(5)},${z.o.toFixed(5)}`, target: '_blank', rel: 'noopener' }, 'Abrir en Google Maps', h('small', {}, 'Calles, negocios y cómo llegar')),
    h('p', { class: 'pie' }, 'Nombres: colaboradores de ', h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, 'OpenStreetMap'), '. Textos de Wikipedia, CC BY-SA 4.0. Fotos de Wikimedia Commons.')));
  $('#hoja').onscroll = null; mostrar(); t.focus({ preventScroll: true });
}

// Hora y altura de un sitio en los casilleros #d-hora y #d-cota
export function medir(a, o, enMar, sigue) {
  const pone = (id, ...c) => { const e = $(id); if (e && sigue()) { e.hidden = false; e.querySelector('dd').replaceChildren(...c.filter(Boolean)); } };
  zonaDe(a, o).then((k) => { const m = desfase(k); pone('#d-hora', reloj(k), h('small', {}, `${may(dia(k))}, ${esDia(a, o) ? 'de día' : 'de noche'}. ${utc(m)}, ${diferencia(m)}`)); }).catch(() => {});
  cota(a, o, enMar ? 7 : 11).then((v) => { if (enMar && v > -1) return; pone('#d-cota', `${miles(Math.abs(Math.round(v)))} m`, !enMar && h('small', {}, v < 0 ? 'bajo el nivel del mar' : 'sobre el nivel del mar')); }).catch(() => {});
}
export function completar(z, { pais, puntos, sigue, abrir, acc, dist }) {
  const enMar = !pais, pone = (id, ...c) => { const e = $(id); if (e && sigue()) { e.hidden = false; e.querySelector('dd').replaceChildren(...c.filter(Boolean)); } }, fallo = () => null;
  medir(z.a, z.o, enMar, sigue);

  const nombre = z.n ? Promise.resolve(z.wd) : nombrar(z.a, z.o, dist > 250 ? 8 : dist > 60 ? 10 : dist > 18 ? 12 : dist > 6 ? 14 : 17, sigue).then((r) => {
    const ad = r.address || {}, partes = [r.name, ad.road, ad.neighbourhood, ad.quarter, ad.suburb, ad.village, ad.town, ad.city, ad.municipality, ad.county, ad.state_district, ad.state, ad.region].filter((x) => x && LATINO.test(x)).map(enEs); if (!partes.length) return;
    z.n = may(partes[0]); z.donde = [...new Set([...partes.slice(1).filter((x) => x !== partes[0]).slice(-2), pais?.n || ad.country])].filter(Boolean).join(', '); return r.extratags?.wikidata || (r.extratags?.wikipedia?.startsWith('es:') ? r.extratags.wikipedia : null);
  }).catch(fallo).then(async (wd) => {
    if (!z.n) { await puntos.lista; const c = puntos.vecino(z); z.n = c ? `Cerca de ${c.x.n}` : 'Un punto en el mapa'; z.donde = pais?.n; }
    if (sigue()) { const t = $('#hoja h2'); t.textContent = z.n; t.className = ''; $('#hoja .donde').textContent = z.donde || ''; acc.nombrado(z); } return wd;
  });
  const texto = nombre.then(async (wd) => { const t = tituloDe(z) || (wd?.startsWith('es:') ? ['es', wd.slice(3)] : wd ? await deWikidata(wd) : null), r = t && await articulo(t); if (r) r.texto ||= t.d ? `${t.d}.` : ''; return r; }).catch(fallo);
  texto.then((r) => { if (r && sigue()) $('#resumen')?.replaceChildren(r.texto ? h('p', { class: 'texto' }, r.texto) : '', h('a', { class: 'mas', href: r.url, target: '_blank', rel: 'noopener' }, r.l === 'es' ? 'Leer más en Wikipedia' : 'Leer en Wikipedia, en inglés')); });

  // fotos: un sitio con nombre usa las de su artículo; un punto suelto, las tomadas cerca
  const suyo = !!tituloDe(z) && !z.libre;
  Promise.all([enMar ? [] : fotosCerca(z.a, z.o).catch(() => []), texto.then((r) => r ? masFotos({ n: z.n, f: [], [r.l === 'es' ? 'wt' : 'en']: r.titulo }).catch(() => []) : [])]).then(([a, b]) => { const ya = new Set(); z.f = (suyo ? [...b, ...a] : [...a, ...b]).filter((f) => !ya.has(f.o) && ya.add(f.o)).slice(0, 10); if (z.f.length && sigue()) pintarFotos(z, acc); });

  puntos.lista.then(() => { const c = puntos.vecino(z); if (c) pone('#d-cerca', c.x.n, h('small', {}, `a ${distancia(c.km)}`)); });
  return cercanos(z, { puntos, sigue, abrir });
}
// «Cerca de aquí»: artículos a pocos kilómetros y, si hay pocos, los sitios conocidos más próximos
export async function cercanos(z, { puntos, sigue, abrir }) {
  const [l] = await Promise.all([articulosCerca(z.a, z.o, z.n), puntos.lista]), otros = puntos.cerca(z.a, z.o, 10, z).filter(({ x }) => !l.some((y) => y.n === x.n)).slice(0, Math.max(3, 9 - l.length)).map(({ x, km }) => { x.dist = km; return x; });
  z.cerca = l; if (!sigue()) return l; const todo = [...l, ...otros]; await Promise.all([miniaturas(otros.filter((x) => !x.f)), ...otros.filter((x) => x.f && !x.m).map(puntos.foto)]).catch(() => {}); if (!sigue() || !todo.length) return l;
  $('#cerca')?.replaceChildren(h('h3', {}, 'Cerca de aquí'), tarjetas(todo.sort((a, b) => a.dist - b.dist), abrir)); return l;
}
