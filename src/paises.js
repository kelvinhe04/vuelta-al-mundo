// Fronteras, país bajo el cursor y máscara del país elegido.
import { BufferAttribute, BufferGeometry, CanvasTexture, LinearFilter, LineSegments, ShaderMaterial, Vector4 } from 'three';
import { feature, mesh } from 'topojson-client';
import { KM, RAD, aVector, giro, suave } from './geo.js';
import { fronteraF, fronteraV } from './sombreado.js';

export class Paises {
  constructor(topo, uniformes) {
    this.u = uniformes; this.lista = [];
    for (const g of topo.objects.p.geometries) {
      const ps = feature(topo, g).geometry; const polis = (ps.type === 'Polygon' ? [ps.coordinates] : ps.coordinates).map((p) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of p[0]) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return { p, caja: [a, b, c, d] }; });
      this.lista.push({ id: g.id, polis });
    }
    const m = mesh(topo, topo.objects.p, (a, b) => a !== b), costa = mesh(topo, topo.objects.p, (a, b) => a === b), v = [];
    const trazar = (lineas, salto) => {
      for (const l of lineas) for (let i = 1; i < l.length; i++) {
        const [a, b] = [l[i - 1], l[i]]; if (Math.abs(a[0] - b[0]) > 180 || (Math.abs(a[0]) > 179.99 && Math.abs(b[0]) > 179.99) || (a[1] < -89 && b[1] < -89)) continue;
        const n = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / salto));
        for (let k = 0; k < n; k++) for (const t of [k / n, (k + 1) / n]) { const p = aVector(a[1] + (b[1] - a[1]) * t, a[0] + (b[0] - a[0]) * t, 1.0002); v.push(p.x, p.y, p.z); }
      }
    };
    trazar(m.coordinates, 2); this.nFronteras = v.length / 3; trazar(costa.coordinates, 2);
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3)); g.setDrawRange(0, this.nFronteras);
    this.malla = new LineSegments(g, new ShaderMaterial({ vertexShader: fronteraV, fragmentShader: fronteraF, transparent: true, depthTest: false, depthWrite: false, uniforms: { uCam: uniformes.uCam, uAlfa: { value: .3 } } }));
    this.malla.frustumCulled = false; this.malla.renderOrder = 3;
    this.masc = this.lienzo(2048); this.sobre = this.lienzo(1024);
    uniformes.uMasc.value = this.masc.t; uniformes.uSobre.value = this.sobre.t;
  }
  lienzo(n) {
    const c = document.createElement('canvas'); c.width = c.height = n; const t = new CanvasTexture(c); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = LinearFilter; return { c, x: c.getContext('2d'), t };
  }

  en(lat, lon) {
    for (const p of this.lista) for (const { p: anillos, caja } of p.polis) {
      if (lon < caja[0] || lon > caja[2] || lat < caja[1] || lat > caja[3]) continue;
      let c = false; for (const a of anillos) for (let i = 0, j = a.length - 1; i < a.length; j = i++) if ((a[i][1] > lat) !== (a[j][1] > lat) && lon < (a[j][0] - a[i][0]) * (lat - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) c = !c;
      if (c) return p.id;
    }
    return null;
  }

  // Dibuja el país en un lienzo que cubre solo su caja: rojo = interior, verde = borde
  pintar(destino, polis, uCaja, grosor) {
    // la Antártida rodea el polo: no se desenrolla, y sus cortes artificiales (180° y el polo) quedan fuera del lienzo
    const polar = polis.some((p) => p[0].some((v) => v[1] < -89.5));
    if (polar) polis = polis.map((p) => p.map((r) => r.map(([x, y]) => [Math.abs(x) > 179.9 ? Math.sign(x) * 200 : x, y < -89.5 ? -100 : y])));
    const mayor = polar ? 0 : polis.reduce((m, p) => { const w = p[0].reduce((s, a, i, l) => { const b = l[(i + 1) % l.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0); return Math.abs(w) > m[0] ? [Math.abs(w), p[0][0][0]] : m; }, [0, 0])[1];
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9; const L = polis.map((p) => p.map((r) => r.map(([x, y]) => { const u = polar ? x : mayor + giro(x - mayor); a = Math.min(a, u); c = Math.max(c, u); b = Math.min(b, y); d = Math.max(d, y); return [u, y]; })));
    const mx = Math.max(.02, (c - a) * .05), my = Math.max(.02, (d - b) * .05); a -= mx; c += mx; b = Math.max(-90, b - my); d = Math.min(90, d + my);
    if (polar) { a = -180; c = 180; b = -90; } else if (c - a > 358) { a = -180; c = 179.99; }
    const { c: lienzo, x: q, t } = destino, R = lienzo.width, asp = (c - a) * Math.cos((b + d) / 2 * RAD) / (d - b), W = asp > 1 ? R : Math.max(64, Math.round(R * asp)), H = asp > 1 ? Math.max(64, Math.round(R / asp)) : R;
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.fillStyle = '#000'; q.fillRect(0, 0, R, R);
    q.beginPath(); for (const p of L) for (const r of p) { r.forEach(([x, y], i) => { const X = (x - a) / (c - a) * R, Y = (d - y) / (d - b) * R; i ? q.lineTo(X, Y) : q.moveTo(X, Y); }); q.closePath(); }
    q.fillStyle = '#f00'; q.fill('evenodd'); if (polar) q.fillRect(0, (d + 77.2) / (d - b) * R, R, R); // y las plataformas de hielo
    q.globalCompositeOperation = 'lighter'; q.lineJoin = 'round'; q.strokeStyle = '#0f0';
    // el trazo se escala para verse parejo aunque la caja no sea cuadrada
    q.setTransform(R / W, 0, 0, R / H, 0, 0); q.lineWidth = grosor; q.stroke(); q.setTransform(1, 0, 0, 1, 0, 0);
    t.needsUpdate = true;
    uCaja.value.set((a + 180) / 360, (d + 90) / 180, 360 / (c - a), 180 / (d - b));
  }
  // Solo entran las partes cercanas al encuadre o a algún lugar de la ficha: una isla remota dejaría al resto sin detalle
  elegir(polis, [x0, y0, x1, y1], lugares) {
    const lo = (x0 + x1) / 2, w = (x1 - x0) * 1.2 + .3, h = (y1 - y0) * .7 + .3;
    const v = polis.filter((p) => p[0].some(([x, y]) => (Math.abs(giro(x - lo)) < w && y > y0 - h && y < y1 + h) || lugares.some(([a, o]) => Math.abs(a - y) < 1.5 && Math.abs(giro(o - x)) < 2.5)));
    const l = v.length ? v : polis, ys = l.flatMap((p) => p[0].map((q) => q[1])), xs = l.flatMap((p) => p[0].map((q) => giro(q[0] - lo))), lim = (a) => a.reduce((m, q) => [Math.min(m[0], q), Math.max(m[1], q)], [1e9, -1e9]), Y = lim(ys), X = lim(xs), c = Math.cos((y0 + y1) / 2 * RAD);
    this.pintar(this.masc, l, this.u.uCaja, 5 * Math.max(.3, Math.min(1, Math.max((x1 - x0) * c, y1 - y0) / Math.max((X[1] - X[0]) * c, Y[1] - Y[0]))));
  }
  sobrevolar(id) {
    if (id === this.idSobre) return false; this.idSobre = id;
    const p = id && this.lista.find((x) => x.id === id); if (p) {
      const area = ({ caja: q }) => (q[2] - q[0]) * (q[3] - q[1]), m = p.polis.reduce((a, b) => area(b) > area(a) ? b : a).caja, cx = (m[0] + m[2]) / 2, cy = (m[1] + m[3]) / 2, rx = (m[2] - m[0]) / 2 + 22, ry = (m[3] - m[1]) / 2 + 16;
      this.pintar(this.sobre, p.polis.filter(({ caja: q }) => Math.abs(giro((q[0] + q[2]) / 2 - cx)) < rx + (q[2] - q[0]) / 2 && Math.abs((q[1] + q[3]) / 2 - cy) < ry).map((x) => x.p), this.u.uCajaS, 3);
    } return true;
  }
  actualizar(dist, foco) { this.malla.material.uniforms.uAlfa.value = (.16 + .3 * suave(2.6, .5, dist)) * suave(30 * KM, 260 * KM, dist) * (1 - .55 * foco); this.malla.visible = this.malla.material.uniforms.uAlfa.value > .01; }
}
export const cajaVacia = () => new Vector4(0, 0, 1, 1);
