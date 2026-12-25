import './estilo.css';
import { Globo, KM, LEJOS } from './globo.js';
import { giro, RAD } from './geo.js';
import { masFotos } from './commons.js';
import { hojaLugar, hojaPais, ocultar, pintarFotos } from './hoja.js';
import { buscarEnMapa, cercanos, completar, hojaPunto, medir } from './punto.js';
import { Puntos, oficio } from './puntos.js';
import { MEDIDAS, hojaRanking } from './ranking.js';
import { $, babosa, foto, h, llano } from './util.js';
import { verCalle, verEsfera, verFotos } from './visor.js';

const g = new Globo($('#globo')), c = g.control, movil = matchMedia('(max-width: 760px)');
let indice = [], porId = {}, pais = null, lugar = -1, porZoom = false, turno = 0, omitido = null, pines = [], punto = null, enRanking = false, cerca = [];
const puntos = new Puntos(c, g.losas), nada = () => { punto = null; enRanking = false; cerca = []; };
if (import.meta.env.DEV || location.search.includes('prueba')) window.__globo = g;

const datos = {};
const pedir = (id) => datos[id] ??= fetch(`datos/paises/${id}.json`).then((r) => { if (!r.ok) throw 0; return r.json(); }).catch((e) => { delete datos[id]; throw e; });

// Los lugares con ficha usan su propia foto en las listas
puntos.foto = async (x) => { const f = (await pedir(x.f[0])).l[x.f[1]]?.f?.[0]; if (f) x.m = foto(f, 330); };

// Deja el centro del globo en la parte libre de la pantalla
function encajar() {
  const a = !$('#hoja').hidden;
  c.corrMeta = !a ? [0, 0] : movil.matches ? [0, .27] : [$('#hoja').clientWidth / innerWidth / 2, 0];
  g.despertar();
}
const libre = () => movil.matches && !$('#hoja').hidden ? [innerWidth, innerHeight * .46] : [innerWidth - ($('#hoja').hidden || movil.matches ? 0 : $('#hoja').clientWidth), innerHeight];

function encuadre(p) {
  const [x0, y0, x1, y1] = p.b, la = (y0 + y1) / 2, lo = (x0 + x1) / 2, w = (x1 - x0) * Math.cos(la * RAD) * RAD, a = (y1 - y0) * RAD, [W, H] = libre(), min = Math.max(3.5, Math.min(28, Math.sqrt(p.area || 1e3) * 1.6)) * KM;
  const tam = Math.max(a / Math.min(1, H / innerHeight), w * innerHeight / W, min);
  return { lat: Math.max(-78, Math.min(78, la)), lon: lo, dist: Math.max(5 * KM, Math.min(1.9, tam * 1.12 / (2 * Math.tan(18 * RAD)) * (1 + tam * .12))) };
}

async function abrirPais(id, { volar = true, guardar = true } = {}) {
  const yo = ++turno, m = porId[id]; if (!m) return;
  if (pais?.id !== id) porZoom = !volar;
  let p; const cont = fetch(`datos/contornos/${id}.json`).then((r) => r.json()).catch(() => null);
  g.paises.sobrevolar(null); g.sobreMeta = 0; g.reposo = false;
  try { p = await pedir(id); } catch { avisar('No se pudo cargar la ficha. Revisa tu conexión y toca el país otra vez.'); return; }
  if (yo !== turno) return;
  nada(); ponerChincheta(); pais = p; lugar = -1; omitido = null; hojaPais(p, acciones); encajar(); ponerPines(); titulo(p.n);
  if (guardar) ruta(id);
  cont.then((x) => { if (x && yo === turno) { g.paises.elegir(x, p.b, p.l.map((q) => q.c0)); g.focoMeta = 1; g.u.uFoco.value = Math.min(g.u.uFoco.value, .2); g.despertar(); } });
  if (volar) await c.volar({ ...encuadre(p), rumbo: 0, incl: 0 });
}

async function abrirLugar(i, { guardar = true } = {}) {
  const x = pais.l[i], yo = ++turno; nada(); ponerChincheta(); lugar = i; g.reposo = false; porZoom = false;
  hojaLugar(pais, i, acciones); encajar(); marcar(i); titulo(`${x.n}, ${pais.n}`);
  if (guardar) ruta(pais.id, x.n);
  if ((x.wt || x.en) && !x.todas) { x.todas = true; masFotos(x).then((l) => { x.f = [...(x.f || []), ...l].slice(0, 10); if (pais?.l[lugar] === x) pintarFotos(x, acciones); }).catch(() => { x.todas = false; }); }
  medir(...x.c0, false, () => pais?.l[lugar] === x);
  cercanos({ a: x.c0[0], o: x.c0[1], n: x.n, i: -1 }, { puntos, sigue: () => pais?.l[lugar] === x, abrir: abrirPunto }).then((l) => { if (pais?.l[lugar] === x) { cerca = l.filter((y) => y.dist > .15); g.despertar(); } }).catch(() => {});
  const incl = x.km > 22 ? 48 : x.km > 9 ? 62 : 58;
  await c.volar({ lat: x.c0[0], lon: x.c0[1], dist: x.km * KM, incl, rumbo: x.r ?? 0, orbita: 1.6 });
  if (yo !== turno) return;
}

/* Cualquier punto del mundo: un sitio de la lista o el lugar exacto que se tocó */
async function abrirPunto(z, { guardar = true } = {}) {
  if (z.f && z.f.length === 2 && typeof z.f[0] === 'string') { await prepararPais(z.f[0]); return abrirLugar(z.f[1]); }
  const id = z.tipo === 'Mar' ? null : g.paises.en(z.a, z.o) || z.c;
  if (id && porId[id]) { if (pais?.id !== id) { try { await prepararPais(id); } catch { avisar('No se pudo cargar este lugar. Revisa tu conexión y tócalo otra vez.'); return; } } }
  else if (pais) { pais = null; ponerPines(); g.focoMeta = 0; }
  const yo = ++turno, d = c.dist / KM, km = z.km ?? (pais ? d < 12 ? d : Math.max(7, Math.min(420, d * .38)) : d < 900 ? d : Math.max(900, d * .6));
  nada(); lugar = -1; punto = z; g.reposo = false; porZoom = false; z.km ??= km;
  hojaPunto(z, pais, porId, acciones); encajar(); marcar(-1); titulo(z.n); ponerChincheta(); if (guardar) rutaA(`#/@${z.a.toFixed(4)},${z.o.toFixed(4)}`);
  completar(z, { pais, puntos, dist: km, sigue: () => punto === z, abrir: abrirPunto, acc: acciones }).then((l) => { if (punto === z) { cerca = l.filter((x) => x.dist > .15); g.despertar(); } }).catch(() => {});
  await c.volar({ lat: z.a, lon: z.o, dist: km * KM, incl: km < 70 ? Math.max(48, Math.min(c.incl, 62)) : 0, rumbo: km < 70 ? c.rumbo : 0, orbita: z.i != null && km < 30 ? 1.2 : 0 });
  if (yo !== turno) return;
}
const chincheta = $('#chincheta');
function ponerChincheta() { chincheta.hidden = !punto; }

function abrirRanking(k = 'superficie', { guardar = true } = {}) {
  turno++; nada(); lugar = -1; enRanking = true; g.reposo = false; hojaRanking(indice, k, pais, acciones); encajar(); marcar(-1); ponerChincheta(); titulo('Ranking de países'); if (guardar) rutaA(`#/ranking/${k}`);
}

function cerrar({ guardar = true } = {}) {
  turno++; omitido = pais?.id; nada(); ponerChincheta(); pais = null; lugar = -1; ocultar(); encajar(); ponerPines(); g.focoMeta = 0; titulo();
  if (guardar) ruta();
  if (c.dist < 900 * KM || c.incl > 5) c.volar({ lat: c.lat, lon: c.lon, dist: Math.max(c.dist, 2600 * KM), incl: 0, rumbo: 0 });
}

const visor = (f) => { g.pausa = true; f(() => { g.pausa = false; g.despertar(); }); };
const acciones = {
  lugar: abrirLugar, cerrar: () => cerrar(), marcar: (i) => marcar(i),
  volver: () => { abrirPais(pais.id); }, pais: (id) => abrirPais(id), punto: (z) => abrirPunto(z), ranking: (k) => abrirRanking(k), indice: () => indice, puntos,
  nombrado: (z) => titulo(z.n),
  fotos: (i) => visor((fin) => verFotos(punto || pais.l[lugar], i, fin)),
  calle: () => visor((fin) => verCalle({ n: pais.l[lugar].n, c: pais.l[lugar].s }, fin)),
  esfera: () => visor((fin) => verEsfera(pais.l[lugar], fin)),
};

/* Dirección de la página */
const titulo = (t) => { document.title = t ? `${t}, Vuelta al mundo` : 'Vuelta al mundo'; };
const rutaA = (d) => { if (d !== location.hash) history.pushState(null, '', d); };
const ruta = (id, l) => rutaA(id ? `#/${id.toLowerCase()}${l ? '/' + babosa(l) : ''}` : location.pathname + location.search);
async function leerRuta() {
  const [, id, l] = location.hash.split('/'), k = id?.toUpperCase();
  const m = /^#\/@(-?[\d.]+),(-?[\d.]+)$/.exec(decodeURIComponent(location.hash));
  if (m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180) { puntos.cargar(); await puntos.lista; abrirPunto(puntos.porSitio(+m[1], +m[2]) || { a: +m[1], o: +m[2], km: 24 }, { guardar: false }); return true; }
  if (id === 'ranking') { abrirRanking(MEDIDAS[l] ? l : 'superficie', { guardar: false }); return true; }
  if (!porId[k]) { if (!$('#hoja').hidden) cerrar({ guardar: false }); return false; }
  if (l) { const p = await pedir(k).catch(() => null), i = p ? p.l.findIndex((x) => babosa(x.n) === l) : -1; if (i >= 0) { await prepararPais(k); abrirLugar(i, { guardar: false }); return true; } }
  abrirPais(k, { guardar: false }); return true;
}
async function prepararPais(id) {
  const yo = ++turno; const p = await pedir(id); if (yo !== turno) return; pais = p; omitido = null; porZoom = false; ponerPines();
  fetch(`datos/contornos/${id}.json`).then((r) => r.json()).then((x) => { if (pais === p) { g.paises.elegir(x, p.b, p.l.map((q) => q.c0)); g.focoMeta = 1; g.despertar(); } }).catch(() => {});
}
addEventListener('popstate', leerRuta); addEventListener('hashchange', leerRuta);

/* Nombres de países sobre el globo */
const rotulos = $('#rotulos');
let proximo = 0, cajasPines = [], tapado = [];
// zonas de la pantalla ocupadas por la cabecera: [centro x, centro y, medio ancho, medio alto]
const medirTapado = () => { tapado = [...document.querySelectorAll('#marca, #busca, #ayuda, #ranking, #mandos, .equis, #sugerencias .sello')].filter((e) => e.checkVisibility?.({ visibilityProperty: true }) ?? true).map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => [(r.left + r.right) / 2, (r.top + r.bottom) / 2, r.width / 2 + 2, r.height / 2 + 2]); };
setInterval(medirTapado, 900);
function dibujarRotulos(t) {
  const d = c.dist, ver = d > 330 * KM && !(pais && lugar >= 0), W = innerWidth, H = innerHeight, cajas = [...cajasPines, ...tapado];
  rotulos.hidden = !ver; if (!ver) return;
  const recalcular = t > proximo; if (recalcular) proximo = t + 180; const borde = W - ($('#hoja').hidden || movil.matches ? 0 : $('#hoja').clientWidth + 12);
  for (const p of indice) {
    if (!recalcular && !p.e?.classList.contains('ver')) continue;
    const s = c.pantalla(p.r[1], p.r[0]); let ok = s.vis && s.x > 40 && s.x < W - 40 && s.y > 20 && s.y < H - 20 && p.id !== pais?.id;
    if (recalcular) {
      if (ok) { const w = p.n.length * (p.k <= 2 ? 8.6 : 7.4) / 2 + 13, a = p.k <= 2 ? 16 : 14, nivel = d > 2.2 ? 2 : d > 1.35 ? 3 : d > .75 ? 4 : d > .4 ? 6 : 12; ok = p.k <= nivel && s.x + w < borde && s.x - w > 4 && !cajas.some((q) => Math.abs(q[0] - s.x) < q[2] + w && Math.abs(q[1] - s.y) < q[3] + a); if (ok) cajas.push([s.x, s.y, w, a]); }
      if (ok && !p.e) rotulos.append(p.e = h('span', { class: p.k <= 2 ? 'grande' : '' }, p.n));
      p.e?.classList.toggle('ver', ok); p.caja = ok ? [s.x, s.y, p.n.length * (p.k <= 2 ? 8.6 : 7.4) / 2 + 8, 13] : null;
    }
    if (p.caja) { p.caja[0] = s.x; p.caja[1] = s.y; }
    if (p.e && (ok || p.e.classList.contains('ver'))) p.e.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`;
  }
}

const rotuloEn = (x, y) => rotulos.hidden ? null : indice.find((p) => p.caja && Math.abs(p.caja[0] - x) < p.caja[2] && Math.abs(p.caja[1] - y) < p.caja[3]);

/* Pines de los lugares */
// Capital del país abierto: su nombre tiene prioridad mientras no se esté viendo un lugar
const suyas = () => pais && lugar < 0 && !punto ? puntos.capitales.filter((x) => x.c === pais.id) : [];
function ponerPines() {
  pines = !pais ? [] : pais.l.map((x, i) => ({ x, i, e: h('button', { type: 'button', class: 'pin', 'aria-label': x.n, onclick: () => abrirLugar(i) }, h('i'), h('b', {}, x.n)) }));
  $('#pines').replaceChildren(...pines.map((p) => p.e)); g.despertar();
}
function marcar(i) { pines.forEach((p) => p.e.classList.toggle('aqui', p.i === i)); g.despertar(2); }
function dibujarPines() {
  if (!pines.length) { cajasPines = []; return; } const cajas = [], lejos = c.dist > Math.max(1.7, encuadre(pais).dist * 1.15), orden = [...pines].sort((a, b) => (b.i === lugar) - (a.i === lugar)), borde = innerWidth - ($('#hoja').hidden || movil.matches ? 0 : $('#hoja').clientWidth);
  const estrellas = []; for (const x of suyas()) { const s = puntos.lugar(x); if (s.vis) { cajas.push([...puntos.caja(x, s, borde), s.y]); estrellas.push(s); } } const propias = cajas.length;
  for (const p of orden) {
    const s = c.pantalla(p.x.c0[0], p.x.c0[1], c.dist < 200 * KM ? g.losas.altura(p.x.c0[0], p.x.c0[1]) : 0), fuera = !s.vis || lejos || (!p.e.classList.contains('aqui') && estrellas.some((q) => Math.hypot(q.x - s.x, q.y - s.y) < 14)) || tapado.some((q) => Math.abs(q[0] - s.x) < q[2] + 8 && Math.abs(q[1] - s.y) < q[3] + 8) || s.x < -30 || s.x > innerWidth + 30 || s.y < -30 || s.y > innerHeight + 30;
    p.e.classList.toggle('fuera', fuera); if (fuera) continue;
    const w = p.x.n.length * 7.3 + 30, izq = s.x + w > borde - 8, x0 = izq ? s.x - w : s.x - 8, x1 = izq ? s.x + 8 : s.x + w, choca = cajas.some((q) => x0 < q[1] && x1 > q[0] && Math.abs(q[2] - s.y) < 20) || tapado.some((q) => x0 < q[0] + q[2] && x1 > q[0] - q[2] && Math.abs(q[1] - s.y) < q[3] + 8);
    p.e.classList.toggle('izq', izq); p.e.classList.toggle('mudo', choca); cajas.push(choca ? [s.x - 8, s.x + 8, s.y] : [x0, x1, s.y]);
    p.e.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
  }
  cajasPines = cajas.slice(propias).map(([a, b, y]) => [(a + b) / 2, y, (b - a) / 2, 9]);
}

/* Los demás sitios tocables y la chincheta del punto elegido */
function dibujarPuntos(t) {
  if (punto) { const s = c.pantalla(punto.a, punto.o, c.dist < 200 * KM ? g.losas.altura(punto.a, punto.o) : 0); chincheta.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`; chincheta.style.visibility = s.vis ? '' : 'hidden'; }
  if (c.dist > 1.25 && !pais) { if (puntos.vistos.length) puntos.vaciar(); return; }
  puntos.dibujar(t, { pais, punto, extra: cerca, suyas: suyas(), abrir: abrirPunto, borde: innerWidth - ($('#hoja').hidden || movil.matches ? 0 : $('#hoja').clientWidth), tope: movil.matches ? 16 : c.dist > 900 * KM ? 26 : 38, cajas: [...cajasPines, ...tapado, ...indice.filter((p) => p.caja && !rotulos.hidden).map((p) => p.caja)] });
}

/* Al acercarse a un país, su hoja se abre sola */
let candidato = null, desde = 0;
function vigilar(t) {
  if (c.vuelo || g.reposo || lugar >= 0 || punto || enRanking) { candidato = null; return; }
  if (pais && porZoom && c.dist > 1.35) return cerrar({ guardar: true });
  if (c.dist > 2100 * KM || c.dist < 2 * KM) { if (c.dist > 1.2) omitido = null; candidato = null; return; }
  if (pais && !porZoom) return;
  const id = g.paises.en(c.lat, giro(c.lon));
  if (!id || id === pais?.id || id === omitido || !porId[id]) { candidato = null; return; }
  if (candidato !== id) { candidato = id; desde = t; g.despertar(60); return; }
  if (t - desde > 420) { candidato = null; abrirPais(id, { volar: false }); } else g.despertar(4);
}

let avisoT; const AYUDA = $('#ayuda').textContent;
function avisar(t) { const a = $('#ayuda'); a.textContent = t; clearTimeout(avisoT); avisoT = setTimeout(() => { a.textContent = AYUDA; }, 6000); }

// Un toque: primero los sitios y nombres que se ven; de lejos abre el país, y en un país ya abierto, de cerca o en el mar, el punto exacto
c.alTocar = (x, y) => {
  const d = puntos.en(x, y, matchMedia('(pointer: coarse)').matches ? 26 : 18); if (d) return abrirPunto(d);
  const r = rotuloEn(x, y); if (r) return abrirPais(r.id);
  const p = g.sitio(x, y); if (!p) return; const id = g.paises.en(p.lat, p.lon);
  if (id && porId[id] && id !== pais?.id && c.dist > 900 * KM) return abrirPais(id);
  abrirPunto({ a: p.lat, o: p.lon });
};
// La rueda también acerca cuando el cursor está sobre un pin
$('#pines').addEventListener('wheel', (e) => { e.preventDefault(); $('#globo').dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false });
let ultimoPaso = 0;
c.alPasar = (x, y) => {
  if (matchMedia('(pointer: coarse)').matches) return; const t = performance.now(); if (x != null && t - ultimoPaso < 40) return; ultimoPaso = t;
  const s = x == null || c.vuelo ? null : puntos.en(x, y); puntos.resaltar(s); $('#globo').classList.toggle('sitio', !!s);
  const p = s || x == null || c.vuelo || c.dist < 120 * KM ? null : g.sitio(x, y), id = p && g.paises?.en(p.lat, p.lon), ok = id && porId[id] && id !== pais?.id ? id : null;
  $('#globo').classList.toggle('pais', !!ok);
  if (ok) { if (g.paises.sobrevolar(ok)) { g.u.uSobreF.value = 0; g.despertar(); } g.sobreMeta = 1; } else g.sobreMeta = 0;
  if (g.u.uSobreF.value !== g.sobreMeta) g.despertar(20);
};

/* Buscador */
const busca = $('#busca'), res = $('#resultados'); let lista = [], sel = 0;
function buscar() {
  const q = llano(busca.value.trim()); sel = 0;
  if (!q) { res.hidden = true; busca.setAttribute('aria-expanded', false); return; }
  const nota = (s) => { const n = llano(s), i = n.indexOf(q); return i < 0 ? 9 : i === 0 ? 0 : /[\s'’-]/.test(n[i - 1]) ? 1 : 3; };
  lista = indice.flatMap((p) => [{ p, n: p.n, v: nota(p.n) }, ...p.l.map((n, i) => ({ p, n, i, sub: p.n, v: nota(n) + .3 }))]).concat(puntos.buscar(q, nota).map(([x, v]) => ({ p: porId[x.c], n: x.n, pt: x, sub: oficio(x, porId[x.c]?.n), v: v + (x.cap ? .2 : .5) + x.i * 2e-5 }))).filter((x) => x.v < 9).sort((a, b) => a.v - b.v || (a.p?.k || 3) - (b.p?.k || 3)).slice(0, 8);
  if (q.length > 2) lista.push({ n: `Buscar «${busca.value.trim()}» en todo el mapa`, mapa: busca.value.trim() });
  res.replaceChildren(...(lista.length ? lista.map((x, i) => h('li', { role: 'option', id: `r${i}`, 'aria-selected': i === 0, onpointerdown: (e) => { e.preventDefault(); ir(i); } }, x.p ? h('img', { src: `banderas/${x.p.id}.svg`, alt: '' }) : h('i', {}), h('span', {}, x.n, x.sub && h('small', {}, x.sub)))) : [h('li', { class: 'nada' }, 'Escribe al menos tres letras.')]));
  res.hidden = false; busca.setAttribute('aria-expanded', true); busca.setAttribute('aria-activedescendant', 'r0');
}
async function ir(i) {
  const x = lista[i]; if (!x) return; busca.value = ''; res.hidden = true; busca.blur();
  if (x.mapa) { const z = await buscarEnMapa(x.mapa).catch(() => null); return z ? abrirPunto(z) : avisar(`No encontré «${x.mapa}» en el mapa. Prueba con el nombre de la ciudad.`); }
  if (x.pt) return abrirPunto(x.pt); if (x.i == null) return abrirPais(x.p.id); await prepararPais(x.p.id); abrirLugar(x.i);
}
busca.addEventListener('input', buscar); busca.addEventListener('focus', () => { puntos.cargar().then(() => { if (document.activeElement === busca) buscar(); }); buscar(); }); busca.addEventListener('blur', () => { res.hidden = true; busca.setAttribute('aria-expanded', false); });
busca.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.stopPropagation(); busca.value = ''; busca.blur(); } if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !lista.length) return;
  e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + lista.length) % lista.length; [...res.children].forEach((l, i) => l.setAttribute('aria-selected', i === sel)); res.children[sel]?.scrollIntoView({ block: 'nearest' }); busca.setAttribute('aria-activedescendant', `r${sel}`);
});
$('#buscador').addEventListener('submit', (e) => { e.preventDefault(); ir(sel); });

/* Mandos */
const lejos = () => { if (pais) cerrar(); c.volar({ lat: 16, lon: c.lon, dist: portadaDist() }); };
const portadaDist = () => innerWidth < innerHeight ? 3.6 : LEJOS;
$('#marca').onclick = lejos;
$('#mas').onclick = () => { c.vuelo = null; g.reposo = false; c.zoom -= .6; c.zx = null; g.despertar(); };
$('#menos').onclick = () => { c.vuelo = null; g.reposo = false; c.orbita = 0; c.zoom += .6; c.zx = null; g.despertar(); };
// Dos interruptores. Si está activado pero a esta altura no se nota, el texto lo aclara
const llaves = [['#nubes', 'nubes', () => g.u.uNube.value > .2], ['#sol', 'solVivo', () => c.dist > 1700 * KM]].map(([id, k, seVe]) => { const b = $(id), s = b.querySelector('small'); b.onclick = () => { g[k] = !g[k]; b.setAttribute('aria-checked', g[k]); g.despertar(90); }; return () => { const t = !g[k] ? 'Apagado' : seVe() ? 'Activado' : 'Solo de lejos'; if (s.textContent !== t) s.textContent = t; }; });
$('#ranking').onclick = () => abrirRanking();
$('#azar').onclick = async () => { const p = indice.filter((x) => x.l.length > 3 && x.id !== pais?.id), x = p[Math.floor(Math.random() * p.length)]; await prepararPais(x.id); abrirLugar(Math.floor(Math.random() * Math.min(4, x.l.length))); };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#visor').open && document.activeElement !== busca && !$('#hoja').hidden) pais && (lugar >= 0 || punto || enRanking) ? acciones.volver() : cerrar(); });
addEventListener('resize', encajar);

function sugerir(l) {
  const v = [...l].sort(() => Math.random() - .5).slice(0, 4);
  $('#sugerencias').replaceChildren(...v.map((s) => h('button', { type: 'button', class: 'sello', onclick: async () => { await prepararPais(s.id); abrirLugar(s.i); } }, h('span', { class: 'estampilla', style: { margin: 0 } }, h('img', { src: `img/${s.m}`, alt: '', width: 102, height: 74 })), h('span', {}, s.n, h('small', {}, porId[s.id].n)))));
}
let fuenteAnt = '';
function fuente() {
  const a = c.altitud > 5500 * KM ? 'Imágenes: NASA. Nubes: Solar System Scope' : 'Imágenes: Esri, Maxar, Earthstar Geographics y la comunidad de usuarios de GIS. Relieve: AWS Terrain Tiles';
  if (a !== fuenteAnt) $('#fuente').textContent = fuenteAnt = a;
}

async function empezar() {
  const barra = $('#carga i');
  try {
    const [ix] = await Promise.all([fetch('datos/indice.json').then((r) => r.json()), g.cargar((v) => barra.style.setProperty('--v', v))]);
    indice = ix.paises.sort((a, b) => a.k - b.k); porId = Object.fromEntries(indice.map((p) => [p.id, p])); puntos.ponerCapitales(indice); sugerir(ix.empezar);
  } catch (e) { console.error(e); $('#carga p').textContent = 'El globo no cargó. Revisa tu conexión y recarga la página.'; return; }
  medirTapado(); g.iniciar((t) => { dibujarPines(); dibujarRotulos(t); dibujarPuntos(t); llaves.forEach((f) => f()); vigilar(t); fuente(); });
  document.body.classList.remove('cargando'); setTimeout(() => puntos.cargar().then(() => g.despertar()), 1500);
  if (!await leerRuta()) { g.reposo = false; await c.volar({ lat: 16, lon: -58, dist: portadaDist(), dur: 2600 }); if (!pais) g.reposo = !matchMedia('(prefers-reduced-motion: reduce)').matches; }
}
if (!document.createElement('canvas').getContext('webgl2')) $('#carga p').textContent = 'Este navegador no puede mostrar el globo en 3D. Prueba con una versión reciente de Chrome, Edge, Firefox o Safari.';
else empezar();
