export const $ = (s, r = document) => r.querySelector(s);
// Crea elementos: h('button', { class: 'x', onclick }, 'texto', otroNodo)
export function h(tag, props = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') Object.entries(v).forEach(([a, b]) => e.style.setProperty(a, b)); else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat().filter((x) => x != null && x !== false)); return e;
}
export const llano = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const babosa = (s) => llano(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const num = new Intl.NumberFormat('es', { maximumFractionDigits: 1 });
export function gente(n) {
  if (n >= 1e6) { const m = n / 1e6; return `${num.format(m >= 10 ? Math.round(m) : m)} ${m >= 1.95 || m < 1 ? 'millones' : m < 1.05 ? 'millón' : 'millones'}`; }
  return new Intl.NumberFormat('es', { useGrouping: true }).format(n >= 1e4 ? Math.round(n / 1e3) * 1e3 : n);
}
export const miles = (n) => new Intl.NumberFormat('es', { useGrouping: 'always', maximumFractionDigits: n < 10 ? 2 : 0 }).format(n);
// Tamaños que Wikimedia sirve sin regenerar la imagen
export const foto = (f, ancho) => { const p = [330, 500, 960, 1280, 1920, 3840].find((x) => x >= ancho) || 1920; return p >= f.w ? f.o : f.u.replace('{}', p); };
