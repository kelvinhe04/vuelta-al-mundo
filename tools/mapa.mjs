// Fronteras: un mapa ligero para todo el globo y un contorno detallado por país (Natural Earth, dominio público).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { topology } from 'topojson-server';
import { presimplify, simplify } from 'topojson-simplify';
import { feature, mergeArcs, quantize } from 'topojson-client';
import { leerFichas } from './fichas.mjs';

const lee = (f) => JSON.parse(readFileSync('originales/' + f)).features;
const P = leerFichas();
const codigo = (p) => p.ADM0_A3 === 'CYN' ? 'CYN' : p.ADM0_A3 === 'SOL' ? 'SO' : p.ADM0_A3 === 'KAS' ? 'IN' : ['CNM', 'ESB', 'WSB'].includes(p.ADM0_A3) ? 'CY' : p.ADM0_A3 === 'USG' ? 'CU' : p.ADM0_A3 === 'KAB' ? 'KZ' : p.ISO_A2_EH;
const polis = (g) => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
const dentro = (a, x, y) => { let c = false; for (let i = 0, j = a.length - 1; i < a.length; j = i++) if ((a[i][1] > y) !== (a[j][1] > y) && x < (a[j][0] - a[i][0]) * (y - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) c = !c; return c; };

function reunir(feats) {
  const m = {}, props = {};
  for (const f of feats) { const c = codigo(f.properties); if (!P[c]) continue; (m[c] ??= []).push(...polis(f.geometry)); if (!props[c] || f.properties.ADM0_A3 === f.properties.SOV_A3 || ['CYN'].includes(c)) props[c] ??= f.properties; }
  // Natural Earth dibuja Crimea según el control de hecho; la ONU la reconoce como parte de Ucrania
  const i = m.RU.findIndex((p) => dentro(p[0], 34.3, 45.2)); if (i >= 0) m.UA.push(...m.RU.splice(i, 1));
  // Lo mismo con el Sahara Occidental: la ONU lo lista como territorio aparte, con frontera en el paralelo 27° 40'
  const L = 27.6666, corta = (r, sur) => { const o = [], q = (p) => sur ? p[1] <= L : p[1] >= L; for (let k = 0; k < r.length - 1; k++) { const a = r[k], b = r[k + 1]; if (q(a)) o.push(a); if (q(a) !== q(b)) o.push([a[0] + (b[0] - a[0]) * (L - a[1]) / (b[1] - a[1]), L]); } if (o.length) o.push(o[0]); return o; };
  const k = m.MA.findIndex((p) => dentro(p[0], -13, 26)); // tierra adentro, al sur de El Aaiún
  if (k >= 0) {
    const r = m.MA[k][0].map(([x, y]) => [x, Math.abs(y - L) < .004 ? L : y]), franja = m.EH.map((p) => p.map((a) => a.map(([x, y]) => [x, Math.abs(y - L) < .004 ? L : y])));
    m.MA[k] = [corta(r, false)];
    const t = topology({ s: { type: 'GeometryCollection', geometries: [[corta(r, true)], ...franja].map((c) => ({ type: 'Polygon', coordinates: c })) } });
    m.EH = feature(t, mergeArcs(t, t.objects.s.geometries)).geometry.coordinates;
  }
  return { m, props };
}
const A = reunir(lee('ne_50m_admin_0_countries.geojson')), B = reunir(lee('ne_10m_admin_0_countries.geojson'));
for (const c of Object.keys(P)) if (!A.m[c]) { if (!B.m[c]) { console.log('sin geometría:', c); continue; } A.m[c] = B.m[c]; A.props[c] = B.props[c]; }

mkdirSync('public/datos/contornos', { recursive: true });
const topo = topology({ p: { type: 'FeatureCollection', features: Object.entries(A.m).map(([id, c]) => ({ type: 'Feature', id, properties: {}, geometry: { type: 'MultiPolygon', coordinates: c } })) } });
writeFileSync('public/datos/mapa.json', JSON.stringify(quantize(simplify(presimplify(topo), 2e-5), 5e4)));

// Contorno por país con más detalle; los pequeños casi sin simplificar
const area = (a) => { let s = 0; for (let i = 0, j = a.length - 1; i < a.length; j = i++) s += (a[j][0] - a[i][0]) * (a[j][1] + a[i][1]) / 2; return Math.abs(s); };
const caja = {};
// encuadres que ninguna regla general acierta
const CAJA = { US: [-124.8, 24.5, -66.9, 49.4], FR: [-5.2, 41.3, 9.6, 51.1], NL: [3.3, 50.7, 7.3, 53.6], ES: [-9.4, 35.9, 4.4, 43.8], PT: [-9.6, 36.9, -6.1, 42.2], NO: [4.5, 57.9, 31.1, 71.2], CL: [-75.7, -55.9, -66.4, -17.5], EC: [-81.1, -5.1, -75.2, 1.5], RU: [27, 41, 180, 78], NZ: [166.4, -47.3, 178.6, -34.3], KI: [172.6, -2.8, 177, 3.5], FM: [138, 5.2, 163.1, 10], SH: [-5.8, -16.1, -5.6, -15.9], TF: [68.5, -49.8, 70.7, -48.4], PF: [-151.9, -17.95, -149.1, -16.4], ID: [95, -11, 141, 6], MY: [99.6, .8, 119.3, 7.4], JP: [128.5, 30.8, 145.8, 45.6], AU: [113, -43.7, 153.7, -10.6] };
for (const [c, g] of Object.entries(B.m)) {
  const t = topology({ p: { type: 'MultiPolygon', coordinates: g } }), total = g.reduce((s, p) => s + area(p[0]), 0);
  const f = feature(simplify(presimplify(t), Math.min(1.6e-4, total * 1e-6)), 'p');
  const ps = polis(f.geometry ?? f.features[0].geometry).map((p) => p.map((a) => a.map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)])).filter((a) => a.length > 3)).filter((p) => p.length);
  writeFileSync(`public/datos/contornos/${c}.json`, JSON.stringify(ps));
  // encuadre: el trozo principal más los cercanos de buen tamaño
  const o = g.map((p) => ({ s: area(p[0]) * Math.cos(p[0][0][1] * Math.PI / 180), x: p[0].map((a) => a[0]), y: p[0].map((a) => a[1]) })).sort((a, b) => b.s - a.s), k = o[0];
  const de = (q) => [Math.min(...q.x), Math.min(...q.y), Math.max(...q.x), Math.max(...q.y)], unir = (b, e) => [Math.min(b[0], e[0]), Math.min(b[1], e[1]), Math.max(b[2], e[2]), Math.max(b[3], e[3])], lado = (b) => Math.hypot(b[2] - b[0], b[3] - b[1]);
  let b = de(k); const todo = o.map(de).reduce(unir), w = Math.max(2, (b[2] - b[0]) * .35), h = Math.max(2, (b[3] - b[1]) * .35);
  if (CAJA[c]) b = CAJA[c];
  else if (lado(todo) < 22 && lado(b) > lado(todo) * .16) b = todo; // archipiélagos compactos: caben enteros
  else for (const q of o.slice(1)) { const e = de(q); if (q.s > k.s * .11 && e[2] - b[0] < 60 && b[2] - e[0] < 60 || (q.s > k.s * .012 && e[0] > b[0] - w && e[2] < b[2] + w && e[1] > b[1] - h && e[3] < b[3] + h)) b = unir(b, e); }
  caja[c] = b.map((v) => +v.toFixed(2));
}
const base = Object.fromEntries(Object.keys(P).filter((c) => A.props[c]).map((c) => { const p = A.props[c]; return [c, { q: p.WIKIDATAID, r: [p.LABEL_X, p.LABEL_Y].map((v) => +v.toFixed(2)), n: p.LABELRANK, b: caja[c], es: p.NAME_ES, cont: p.CONTINENT, sub: p.SUBREGION }]; }));
writeFileSync('.cache/base.json', JSON.stringify(base));
console.log(Object.keys(base).length, 'países;', Object.entries(base).filter(([, v]) => !v.b).map(([k]) => k));
