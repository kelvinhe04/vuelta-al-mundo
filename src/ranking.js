// Ranking de países por tamaño, población y otras medidas.
import { asa, equis, mostrar } from './hoja.js';
import { $, gente, h, miles } from './util.js';

export const dinero = (n) => n >= 1e12 ? `${miles1(n / 1e12)} ${n < 1.05e12 ? 'billón' : 'billones'}` : n >= 1e9 ? `${miles1(n / 1e9)} mil millones` : `${miles(n / 1e6)} millones`;
const miles1 = (n) => new Intl.NumberFormat('es', { useGrouping: 'always', maximumFractionDigits: n < 100 ? 1 : 0 }).format(n);
const den = (p) => p.m[0] && p.m[1] ? p.m[1] / p.m[0] : 0;
// id: [nombre corto, título del ranking, valor de un país, cómo se escribe, nota]
export const MEDIDAS = {
  superficie: ['Superficie', 'De más grande a más pequeño', (p) => p.m[0], (v) => `${miles(v)} km²`, 'Superficie total, con lagos y ríos.'],
  poblacion: ['Población', 'De más a menos habitantes', (p) => p.m[1], gente, 'Población de 2025 según el Banco Mundial.'],
  densidad: ['Densidad', 'De más a menos gente por km²', den, (v) => `${miles1(v)} hab./km²`, 'Habitantes por cada kilómetro cuadrado.'],
  economia: ['Economía', 'De mayor a menor economía, en dólares', (p) => p.m[2], dinero, 'Producto interno bruto según el Banco Mundial. Un billón es un millón de millones.'],
  vida: ['Esperanza de vida', 'De mayor a menor esperanza de vida', (p) => p.m[3], (v) => `${miles1(v)} años`, 'Años que viviría en promedio alguien nacido en 2024, según el Banco Mundial.'],
};
let orden = {};
const ordenar = (indice, k) => orden[k] ??= indice.filter((p) => !p.ter && MEDIDAS[k][2](p) > 0).sort((a, b) => MEDIDAS[k][2](b) - MEDIDAS[k][2](a));
export function puesto(indice, id, k) { const l = ordenar(indice, k), i = l.findIndex((p) => p.id === id); return i < 0 ? null : { n: i + 1, de: l.length }; }
// El país de tamaño más parecido, para hacerse una idea
export function parecido(indice, id) { const p = indice.find((x) => x.id === id), a = p?.m[0]; if (!a) return null; return indice.filter((x) => x.id !== id && x.m[0] && !x.ter).map((x) => [x, Math.abs(Math.log(x.m[0] / a))]).sort((x, y) => x[1] - y[1]).find((x) => x[1] < .13); }

export function hojaRanking(indice, k, actual, acc) {
  const [, titulo, valor, texto, nota] = MEDIDAS[k], l = ordenar(indice, k), max = valor(l[0]), ter = indice.filter((p) => p.ter && valor(p) > 0).sort((a, b) => valor(b) - valor(a));
  const fila = (p, n) => h('li', { class: p.id === actual?.id ? 'este' : '' }, h('button', { type: 'button', onclick: () => acc.pais(p.id) }, h('span', { class: 'pos' }, n || ''), h('img', { src: `banderas/${p.id}.svg`, alt: '', loading: 'lazy', width: 32, height: 24 }), h('span', { class: 'quien' }, h('b', {}, p.n), h('i', { style: { width: `${Math.max(.6, valor(p) / max * 100)}%` } })), h('span', { class: 'cuanto' }, texto(valor(p)))));
  const lista = h('ol', { class: 'filas' }, l.map((p, i) => fila(p, i + 1)));
  let alReves = false; const voltear = h('button', { type: 'button', class: 'voltear', 'aria-pressed': 'false', onclick: () => { alReves = !alReves; lista.replaceChildren(...[...lista.children].reverse()); voltear.setAttribute('aria-pressed', alReves); voltear.textContent = alReves ? 'Empezar por el primero' : 'Empezar por el último'; } }, 'Empezar por el último');
  const t = h('h2', { tabindex: -1 }, 'Ranking de países');
  $('#hoja').replaceChildren(asa(), equis(acc), h('div', { class: 'dentro ficha ranking' },
    actual ? h('div', { class: 'barra' }, h('button', { type: 'button', onclick: acc.volver }, `Volver a ${actual.n}`)) : null, t,
    h('nav', { class: 'medidas', 'aria-label': 'Medida del ranking' }, Object.entries(MEDIDAS).map(([id, m]) => h('button', { type: 'button', 'aria-current': id === k ? 'true' : null, onclick: () => acc.ranking(id) }, m[0]))),
    h('div', { class: 'orden' }, h('span', {}, titulo), voltear), lista,
    ter.length > 0 && h('div', { class: 'parte' }, h('h3', {}, 'Territorios'), h('p', { class: 'chico' }, 'Dependen de otro país o tienen poco reconocimiento, por eso van sin número.'), h('ol', { class: 'filas' }, ter.map((p) => fila(p)))),
    h('p', { class: 'pie' }, `${nota} El ranking cuenta ${l.length} países: los miembros y observadores de la ONU, más Kosovo y Taiwán, cuando hay dato.`)));
  $('#hoja').onscroll = null; mostrar(); t.focus({ preventScroll: true });
  const e = lista.querySelector('.este'); if (e) requestAnimationFrame(() => { $('#hoja').scrollTop = e.offsetTop - $('#hoja').clientHeight * .4; });
}
