// Hoja lateral: ficha del país y ficha de cada lugar.
import { $, babosa, foto, gente, h, miles } from './util.js';
import { credito } from './visor.js';

const hoja = $('#hoja');

function ajustarTitulo(t) {
  // el ancho de la letra se acomoda al nombre: Chad se estira, San Vicente se aprieta
  const n = Math.max(...t.textContent.split(/[ -]/).map((x) => x.length)), todo = t.textContent.length;
  t.style.setProperty('--ancho', `${Math.max(72, Math.min(150, 178 - n * 8.2 - Math.max(0, todo - 12) * 1.6))}%`);
  t.style.fontSize = todo > 24 ? '34px' : '';
  for (let a = 1; a < 6 && t.scrollWidth > t.clientWidth + 1; a++) t.style.setProperty('--ancho', `${Math.max(62, parseFloat(t.style.getPropertyValue('--ancho')) - 12)}%`);
}

function matasellos(p) {
  const g = (v, a, b) => `${Math.floor(Math.abs(v))}°${String(Math.floor(Math.abs(v) % 1 * 60)).padStart(2, '0')}′${v >= 0 ? a : b}`;
  const s = (p.cap?.n || p.n).split(/[,(]/)[0].trim(), c = p.cap?.c || [p.r[1], p.r[0]], id = 'arco';
  const d = document.createElement('div');
  d.innerHTML = `<svg class="matasellos" viewBox="0 0 100 100" aria-hidden="true"><defs><path id="${id}" d="M50 50m-37 0a37 37 0 1 1 74 0"/><path id="${id}b" d="M50 50m-43.500 0a43.500 43.500 0 0 0 87 0"/></defs><g fill="none" stroke="currentColor"><circle cx="50" cy="50" r="48" stroke-width="2"/><circle cx="50" cy="50" r="31" stroke-width="1.200"/></g><text class="cap" text-anchor="middle"><textPath href="#${id}" startOffset="50%"></textPath></text><text text-anchor="middle"><textPath href="#${id}b" startOffset="50%"></textPath></text><path d="M26 45h48M26 50h48M26 55h48" stroke="currentColor" stroke-width="1.500"/></svg>`;
  const t = d.querySelectorAll('textPath'); t[0].textContent = s.toUpperCase(); t[1].textContent = `${g(c[0], 'N', 'S')} ${g(c[1], 'E', 'O')}`;
  if (s.length > 12) t[0].parentNode.style.fontSize = `${Math.max(6.5, 150 / s.length)}px`;
  return d.firstChild;
}

const asa = () => {
  const b = h('button', { type: 'button', class: 'asa', 'aria-label': 'Agrandar o achicar la hoja' }); let y0 = null, alto = 0, mov = 0;
  b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); y0 = e.clientY; alto = hoja.clientHeight; mov = 0; hoja.style.transition = 'none'; });
  b.addEventListener('pointermove', (e) => { if (y0 == null) return; mov = Math.max(mov, Math.abs(e.clientY - y0)); hoja.style.setProperty('--alto', `${Math.max(120, Math.min(innerHeight - 60, alto + y0 - e.clientY))}px`); });
  b.addEventListener('pointerup', () => { y0 = null; hoja.style.transition = ''; const r = hoja.clientHeight / innerHeight; hoja.style.setProperty('--alto', mov < 6 ? (r > .7 ? '56dvh' : '100dvh') : r < .3 ? '26dvh' : r < .72 ? '56dvh' : '100dvh'); });
  return b;
};
// Una foto que no carga deja su espacio en color, sin el ícono roto
hoja.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);
// Sin foto libre, el sello muestra el lugar desde el satélite
const desdeArriba = ({ c0: [a, o], km }) => { const z = Math.max(9, Math.min(16, Math.round(17.4 - Math.log2(km)))), n = 2 ** z, r = a * Math.PI / 180; return `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${Math.floor((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n)}/${Math.floor((o + 180) / 360 * n)}`; };
const equis = (acc) => h('button', { type: 'button', class: 'equis', onclick: acc.cerrar }, 'Cerrar');
const retrato = (x) => x.m ? h('img', { src: x.m, alt: '', loading: 'lazy', width: 74, height: 88 }) : h('span', { class: 'vacio', 'aria-hidden': 'true' }, x.n.split(' ').map((p) => p[0]).slice(0, 2).join(''));

export function hojaPais(p, acc) {
  const dato = (t, v) => v && h('div', {}, h('dt', {}, t), h('dd', {}, v));
  const secciones = [];
  const parte = (id, nombre, titulo, ...c) => { const s = h('section', { class: 'parte', id: `s-${id}` }, h('h3', {}, titulo), ...c); secciones.push([id, nombre, s]); return s; };
  const personas = (l) => h('ul', { class: 'gente' }, l.map((x) => h('li', {}, retrato(x), h('div', {}, x.w ? h('a', { href: x.w, target: '_blank', rel: 'noopener' }, h('b', {}, x.n)) : h('b', {}, x.n), h('span', { style: { display: 'block' } }, x.d[0].toUpperCase() + x.d.slice(1)), x.v && h('small', {}, x.v)))));
  const cuerpo = [];
  if (p.l.length) cuerpo.push(parte('lugares', 'Lugares', 'Lugares que ver', h('ul', { class: 'lugares' }, p.l.map((x, i) => h('li', {}, h('button', { type: 'button', class: 'lugar', onclick: () => acc.lugar(i), onpointerenter: () => acc.marcar(i), onpointerleave: () => acc.marcar(-1) },
    h('span', { class: 'marco' }, h('img', { src: x.f[0] ? foto(x.f[0], i === 0 ? 960 : 500) : desdeArriba(x), alt: '', loading: i > 3 ? 'lazy' : null }), (x.e || x.s) && h('span', { class: 'marca' }, x.e ? '360°' : 'Calle')), h('span', { class: 'n' }, x.n)))))));
  cuerpo.push(parte('historia', 'Historia', 'Historia', h('p', {}, p.h), h('ol', { class: 'tiempo' }, p.t.map(([a, t]) => h('li', {}, h('b', {}, a), h('span', {}, t))))));
  if (p.p.length) cuerpo.push(parte('productos', 'Productos', 'Qué produce', h('ul', { class: 'productos' }, p.p.map((x) => h('li', {}, x.m ? h('img', { src: x.m, alt: '', loading: 'lazy' }) : h('span', { class: 'vacio' }), x.n)))));
  if (p.a.length) cuerpo.push(parte('artistas', 'Artistas', 'Artistas y figuras de la cultura', personas(p.a)));
  if (p.i.length) cuerpo.push(parte('inventores', 'Inventores', 'Inventores y ciencia', personas(p.i)));
  const nav = h('nav', { class: 'indice', 'aria-label': 'Secciones' }, secciones.map(([id, nombre]) => h('button', { type: 'button', 'data-s': id, onclick: () => $(`#s-${id}`).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, nombre)));
  const t = h('h2', { tabindex: -1 }, p.n);
  hoja.replaceChildren(asa(), equis(acc), h('div', { class: 'dentro' },
    h('div', { class: 'cabeza' }, t, p.cap ? h('p', {}, `Capital: ${p.cap.n}`) : p.cont !== p.n && h('p', {}, p.cont), h('div', { class: 'bandera' }, h('span', { class: 'estampilla' }, h('img', { src: `banderas/${p.id}.svg`, alt: `Bandera de ${p.n}` })), matasellos(p))),
    h('dl', { class: 'datos' }, dato('Población', p.pob && [gente(p.pob[0]), h('small', {}, ` (${p.pob[1]})`)]), dato('Superficie', p.area && `${miles(p.area)} km²`), dato('Idiomas', p.len?.join(', ')), dato('Moneda', p.mon?.join(', '))),
    nav, ...cuerpo, h('p', { class: 'pie' }, 'Fotos e información de Wikipedia, Wikidata y Wikimedia Commons. Las fotos conservan la licencia de sus autores, que se ve al abrirlas. ', h('a', { href: 'creditos.html', target: '_blank' }, 'Créditos'))));
  mostrar(p); ajustarTitulo(t); t.focus({ preventScroll: true });
  const marca = () => { let a = secciones[0][0]; for (const [id, , s] of secciones) if (s.offsetTop - hoja.scrollTop < hoja.clientHeight * .45) a = id; nav.querySelectorAll('[data-s]').forEach((b) => b.setAttribute('aria-current', b.dataset.s === a)); };
  hoja.onscroll = marca; marca();
}

export function hojaLugar(p, i, acc) {
  const x = p.l[i], sig = (i + 1) % p.l.length, s = p.l[sig];
  const t = h('h2', { tabindex: -1 }, x.n);
  hoja.replaceChildren(asa(), equis(acc), h('div', { class: 'dentro ficha' },
    h('div', { class: 'barra' }, h('button', { type: 'button', onclick: acc.volver }, `Volver a ${p.n}`)),
    t,
    h('div', { id: 'fotos' }),
    (x.e || x.s) && h('div', { class: 'acciones' },
      x.e && h('button', { type: 'button', class: 'accion', onclick: acc.esfera }, 'Mirar en 360°', h('small', {}, 'Una panorámica real para mirar alrededor')),
      x.s && h('button', { type: 'button', class: `accion${x.e ? ' clara' : ''}`, onclick: acc.calle }, 'Caminar por aquí', h('small', {}, 'Vista de calle de Google'))),
    h('p', { class: 'texto', style: { 'margin-top': x.e || x.s ? 0 : '18px' } }, x.d || ''), x.w && h('a', { class: 'mas', href: x.w, target: '_blank', rel: 'noopener' }, 'Leer más en Wikipedia'),
    p.l.length > 1 && h('button', { type: 'button', class: 'siguiente', onclick: () => acc.lugar(sig) }, h('img', { src: s.f[0] ? foto(s.f[0], 330) : desdeArriba(s), alt: '' }), h('span', {}, h('small', {}, 'Siguiente en ' + p.n), h('b', {}, s.n))),
    h('p', { class: 'pie' }, 'Texto adaptado de Wikipedia, con licencia CC BY-SA 4.0.')));
  hoja.onscroll = null; pintarFotos(x, acc); mostrar(p); t.focus({ preventScroll: true });
}
// La foto principal y la tira; se vuelve a llamar cuando llegan las demás fotos del lugar
export function pintarFotos(x, acc) {
  const f = x.f || [], c = $('#fotos'); if (!c) return; const ya = c.querySelector('.principal'), n = f.length;
  const tira = n > 1 && h('div', { class: 'tira' }, f.slice(1, 5).map((q, k) => h('button', { type: 'button', 'aria-label': k === 3 && n > 5 ? `Ver las ${n} fotos` : `Ampliar foto ${k + 2}`, onclick: () => acc.fotos(k + 1) }, h('img', { src: foto(q, 330), alt: '', loading: 'lazy' }), k === 3 && n > 5 && h('span', {}, `${n} fotos`))));
  if (!n) return;
  c.replaceChildren(ya || h('button', { type: 'button', class: 'principal', 'aria-label': `Ampliar foto de ${x.n}`, onclick: () => acc.fotos(0) }, h('img', { src: foto(f[0], 960), alt: x.n })), ...(tira ? [tira] : []), h('p', { class: 'credito' }, 'Foto: ', ...credito(f[0])));
}

function mostrar(p) {
  const c = p.col || ['#b8303a', '#ffffff', '#24529b'];
  ['--b1', '--b2', '--b3'].forEach((k, i) => document.documentElement.style.setProperty(k, c[i]));
  hoja.hidden = false; hoja.scrollTop = 0; document.body.classList.add('abierta');
}
export const ocultar = () => { hoja.hidden = true; hoja.replaceChildren(); document.body.classList.remove('abierta'); };
export { babosa };
