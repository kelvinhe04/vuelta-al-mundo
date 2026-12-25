// Los miles de sitios que se pueden tocar en el globo: se cargan aparte, se dibujan según el espacio y se buscan por nombre.
import { KM, RAD, aVector, angulo } from './geo.js';
import { $, h, llano } from './util.js';

export const tituloDe = (x) => x.t === 0 ? ['es', x.n] : typeof x.t === 'string' ? x.t.startsWith('en:') ? ['en', x.t.slice(3)] : ['es', x.t] : null;
const FAMILIA = (g) => g < 2 ? 'Ciudades' : g < 12 ? 'Naturaleza' : 'Sitios';

// «Capital de Francia», pero «Sede de gobierno, Bolivia»
export const oficio = (x, pais) => x.tipo === 'Capital' && pais ? `Capital de ${pais}` : [x.tipo !== 'Mar' && x.tipo, pais].filter(Boolean).join(', ');

export class Puntos {
  constructor(control, losas) { this.c = control; this.losas = losas; this.l = []; this.capitales = []; this.vistos = []; this.nodos = new Map(); this.proximo = 0; this.lista = new Promise((r) => { this.alListo = r; }); }
  // Las capitales llegan con el índice, así se ven antes que los demás sitios
  ponerCapitales(indice) { this.capitales = indice.flatMap((p) => (p.caps || []).map(([n, tipo, a, o, t]) => ({ n, tipo, a, o, t, c: p.id, cap: true, i: 0, km: 16, fam: 'Ciudades', v: aVector(a, o) }))); this.l = [...this.capitales]; }
  async cargar() {
    if (this.pedido) return this.lista; this.pedido = true;
    try {
      const { g, p } = await (await fetch('datos/puntos.json')).json(); this.grupos = g;
      this.l = p.map(([n, a, o, k, t, c], i) => ({ n, a, o, i, c, ...(k < 0 ? { f: t, c: t[0] } : { t, tipo: g[k][0], km: g[k][1], fam: FAMILIA(k) }), v: aVector(a, o) }));
      // una capital que también está en la lista queda una sola vez
      const doble = new Set(); for (const k of this.capitales) { const n = llano(k.n), x = this.l.find((x) => !x.f && Math.abs(x.a - k.a) < .3 && Math.abs(x.o - k.o) < .5 && llano(x.n) === n); if (x) { doble.add(x); k.km = x.km; } }
      this.l = [...this.capitales, ...this.l.filter((x) => !doble.has(x))]; this.alListo(this.l);
    } catch { this.pedido = false; }
    return this.lista;
  }
  get listo() { return this.l.length > 0; }
  buscar(q, nota) { const r = []; for (const x of this.l) { if (x.f) continue; const v = nota(x.ll ??= llano(x.n)); if (v < 9) { r.push([x, v]); if (r.length > 60) break; } } return r; }
  dePais(id) { return this.l.filter((x) => x.c === id && !x.f && !x.cap); }
  // Los más conocidos entre los cercanos: primero agranda el radio hasta juntar suficientes
  cerca(a, o, n, salvo) {
    const v = aVector(a, o); for (const km of [25, 80, 250, 800, 2500, 20000]) { const lim = Math.cos(Math.min(3.1, km * KM)), r = this.l.filter((x) => x.tipo !== 'Mar' && x.v.dot(v) > lim && x !== salvo && x.n !== salvo?.n); if (r.length >= n || km > 9999) return r.slice(0, n).map((x) => ({ x, km: angulo(a, o, x.a, x.o) / KM })).sort((p, q) => p.km - q.km); } return [];
  }
  // La población o isla más próxima
  vecino(z) { const v = aVector(z.a, z.o); let m = null, d = -2; for (const x of this.l) { if (x.f || x === z || x.n === z.n || !(x.fam === 'Ciudades' || x.tipo === 'Isla')) continue; const k = x.v.dot(v); if (k > d) { d = k; m = x; } } return m && { x: m, km: angulo(z.a, z.o, m.a, m.o) / KM }; }
  porSitio(a, o) { return this.l.find((x) => Math.abs(x.a - a) < 6e-4 && Math.abs(x.o - o) < 6e-4); }

  // cajas: zonas ya ocupadas [centro x, centro y, medio ancho, medio alto]
  dibujar(t, { pais, punto, extra = [], suyas = [], cajas, borde, abrir, tope }) {
    const c = this.c, d = c.dist, W = innerWidth, H = innerHeight;
    if (t > this.proximo) {
      this.proximo = t + 220; const ocup = [...cajas], quedan = new Set(), centro = aVector(c.lat, c.lon), radio = Math.min(1.25, d * Math.tan(c.cam.fov * RAD / 2) * Math.max(1, W / H) * (1.25 + Math.min(c.incl, c.tope()) / 26)), lim = Math.cos(radio), lejos = d > 3600 * KM;
      let probados = 0; this.vistos = [];
      const probar = (x, fijo) => {
        const s = this.lugar(x); if (!s.vis || s.x < 10 || s.x > borde - 10 || s.y < 10 || s.y > H - 10) return;
        const w = x.n.length * 6.7 + 20, izq = s.x + w > borde - 6, cx = izq ? s.x - w / 2 : s.x + w / 2, pega = (u, y, m, n) => ocup.some((q) => Math.abs(q[0] - u) < q[2] + m && Math.abs(q[1] - y) < q[3] + n);
        if (pega(s.x, s.y, fijo ? 4 : 13, fijo ? 4 : 13)) return; const mudo = pega(cx, s.y, w / 2 + 2, 10); if (mudo && !fijo && this.vistos.length > tope * .6) return;
        ocup.push(mudo ? [s.x, s.y, 8, 8] : [cx, s.y, w / 2 + 2, 10]); quedan.add(x); this.vistos.push(x); x.mudo = mudo; x.izq = izq; x.w = w;
      };
      if (punto && punto.i == null) { const s = this.lugar(punto); ocup.push([s.x, s.y, 14, 14]); }
      // la capital del país abierto va primero y siempre con su nombre
      for (const x of suyas) { const s = this.lugar(x); if (!s.vis || s.x < 10 || s.x > borde - 10 || s.y < 10 || s.y > H - 10) continue; const q = this.caja(x, s, borde); ocup.push([(q[0] + q[1]) / 2, s.y, (q[1] - q[0]) / 2, 11]); quedan.add(x); this.vistos.push(x); x.mudo = false; }
      for (const x of extra) if (!quedan.has(x)) probar(x, true);
      for (const x of this.l) {
        if (this.vistos.length >= tope || probados > 700) break; if (x === punto || quedan.has(x) || (x.f && x.c === pais?.id) || (lejos && x.c !== pais?.id && (pais || !x.cap)) || x.v.dot(centro) < lim) continue;
        probados++; probar(x);
      }
      for (const [x, e] of this.nodos) if (!quedan.has(x)) { e.remove(); this.nodos.delete(x); }
      for (const x of this.vistos) { let e = this.nodos.get(x); if (!e) { e = h('button', { type: 'button', class: x.cap ? 'punto capital' : 'punto', title: x.cap ? x.tipo : null, tabindex: -1, onclick: () => abrir(x) }, h('i'), h('b', {}, x.n)); this.nodos.set(x, e); $('#puntos').append(e); } e.classList.toggle('mudo', x.mudo); e.classList.toggle('izq', x.izq); }
    }
    for (const x of this.vistos) { const s = this.lugar(x), e = this.nodos.get(x); x.sx = s.x; x.sy = s.y; e.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`; e.style.visibility = s.vis ? '' : 'hidden'; }
  }
  // Lo que ocupa a lo ancho un punto con su nombre; de paso decide de qué lado va
  caja(x, s, borde) { x.w = x.n.length * 7.4 + 26; x.izq = s.x + x.w > borde - 6; return x.izq ? [s.x - x.w, s.x + 10] : [s.x - 10, s.x + x.w]; }
  lugar(x) { return this.c.pantalla(x.a, x.o, this.c.dist < 200 * KM ? this.losas.altura(x.a, x.o) : 0); }
  vaciar() { this.vistos = []; this.nodos.forEach((e) => e.remove()); this.nodos.clear(); this.proximo = 0; }
  // Sitio bajo el dedo: el punto o su nombre
  en(x, y, r = 18) {
    let m = null, d0 = r; for (const p of this.vistos) { const d = Math.hypot(p.sx - x, p.sy - y); if (d < d0) { d0 = d; m = p; } }
    return m || this.vistos.find((p) => !p.mudo && Math.abs(p.sy - y) < 11 && (p.izq ? x > p.sx - p.w && x < p.sx : x > p.sx && x < p.sx + p.w)) || null;
  }
  resaltar(x) { if (this.sobre === x) return; this.nodos.get(this.sobre)?.classList.remove('aqui'); this.sobre = x; this.nodos.get(x)?.classList.add('aqui'); }
}
