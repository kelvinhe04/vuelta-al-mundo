// Cámara orbital sobre la esfera: arrastrar, acercar, inclinar y volar entre lugares.
import { Matrix4, PerspectiveCamera, Vector2, Vector3 } from 'three';
import { KM, RAD, aLatLon, aVector, angulo, este, giro, mezcla, norte, suave } from './geo.js';

export const LEJOS = 3.3, CERCA = .35 * KM;
const quieto = matchMedia('(prefers-reduced-motion: reduce)');

export class Camara {
  constructor(el, alturaDe) {
    this.el = el; this.alturaDe = alturaDe;
    this.cam = new PerspectiveCamera(36, 1, .01, 50);
    this.lat = 14; this.lon = -72; this.dist = 7; this.rumbo = 0; this.incl = 0;
    this.vel = new Vector2(); this.zoom = 0; this.vuelo = null; this.orbita = 0; this.suelo = 0;
    this.corr = [0, 0]; this.corrMeta = [0, 0]; this.bloqueo = false;
    this.t = { u: new Vector3(), e: new Vector3(), n: new Vector3(), p: new Vector3(), m: new Matrix4() };
    this.eventos();
  }

  tope(d = this.dist) { return mezcla(80, 0, suave(120 * KM, 2600 * KM, d)); }

  poner() {
    const { u, e, n, p } = this.t, c = this.cam;
    const h = this.dist < 900 * KM ? this.alturaDe(this.lat, this.lon) : 0;
    this.suelo = mezcla(this.suelo, h, this.vuelo ? .5 : .12);
    aVector(this.lat, this.lon, 1, u); este(this.lon, e); norte(this.lat, this.lon, n);
    let t = Math.min(this.incl, this.tope()) * RAD; const r = this.rumbo * RAD;
    for (let i = 0; i < 12; i++) {
      // hacia atrás según el rumbo, y hacia arriba según la inclinación
      p.copy(u).multiplyScalar(1 + this.suelo + Math.cos(t) * this.dist).addScaledVector(n, -Math.cos(r) * Math.sin(t) * this.dist).addScaledVector(e, -Math.sin(r) * Math.sin(t) * this.dist);
      if (this.dist > 300 * KM) break;
      const g = aLatLon(p); if (p.length() > 1 + this.alturaDe(g.lat, g.lon) + .12 * KM) break;
      t = Math.max(0, t - 5 * RAD);
    }
    c.position.copy(p);
    const up = n.clone().multiplyScalar(Math.cos(r)).addScaledVector(e, Math.sin(r)).multiplyScalar(Math.cos(t)).addScaledVector(u, Math.sin(t));
    c.up.copy(up); c.lookAt(u.multiplyScalar(1 + this.suelo));
    const alt = Math.max(1e-6, p.length() - 1), D = 1 + alt;
    c.near = Math.max(8e-6, Math.min(alt, this.dist) * .12); c.far = Math.sqrt(D * D - 1) + .12 + this.dist * .3;
    const W = this.el.clientWidth, H = this.el.clientHeight; c.aspect = W / H;
    c.fov = W < H ? 36 * Math.min(1.45, H / W * .62 + .38) : 36;
    c.setViewOffset(W, H, this.corr[0] * W, this.corr[1] * H, W, H);
    c.updateMatrixWorld(); c.updateProjectionMatrix();
  }
  get altitud() { return this.cam.position.length() - 1; }

  // Punto de la Tierra bajo un pixel, o null si apunta al cielo
  punto(x, y) {
    const c = this.cam, r = this.el.getBoundingClientRect(), v = new Vector3((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2, .5).unproject(c).sub(c.position).normalize();
    const R = 1 + this.suelo, b = c.position.dot(v), q = b * b - c.position.lengthSq() + R * R;
    if (q < 0) return null; const t = -b - Math.sqrt(q); if (t < 0) return null;
    return aLatLon(v.multiplyScalar(t).add(c.position));
  }
  // Posición en pantalla y si queda de este lado del horizonte
  pantalla(lat, lon, alto = 0) {
    const p = aVector(lat, lon, 1 + alto, this.t.p.clone()), c = this.cam.position, D = c.length();
    const vis = p.dot(c) / D > 1 / D - .002 - alto; p.project(this.cam);
    return { x: (p.x + 1) / 2 * this.el.clientWidth, y: (1 - p.y) / 2 * this.el.clientHeight, vis: vis && p.z < 1, z: p.z };
  }

  mover(dx, dy) {
    // el punto bajo el cursor acompaña al cursor
    const k = this.dist * 2 * Math.tan(this.cam.fov * RAD / 2) / this.el.clientHeight / RAD, r = this.rumbo * RAD;
    const lim = Math.min(k, .32), a = (dx * Math.cos(r) - dy * Math.sin(r)) * lim, b = (dx * Math.sin(r) + dy * Math.cos(r)) * lim;
    this.lon = giro(this.lon - a / Math.max(.18, Math.cos(this.lat * RAD))); this.lat = Math.max(-84, Math.min(84, this.lat + b));
  }
  acercar(f, x, y) {
    const antes = x == null ? null : this.punto(x, y);
    const d = Math.max(CERCA, Math.min(LEJOS * 1.35, this.dist * f)), real = d / this.dist; this.dist = d;
    if (antes && real < 1 && this.dist < 2.4) { this.lat = Math.max(-84, Math.min(84, mezcla(antes.lat, this.lat, real))); this.lon = giro(antes.lon + giro(this.lon - antes.lon) * real); }
  }

  eventos() {
    const el = this.el, dedos = new Map(); let previo = null, modo = '', recorrido = 0, t0 = 0;
    const centro = () => { const v = [...dedos.values()]; return { x: (v[0].x + v[1].x) / 2, y: (v[0].y + v[1].y) / 2, d: Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y), a: Math.atan2(v[1].y - v[0].y, v[1].x - v[0].x) }; };
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId); dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.bloqueo) return;
      this.parar(); recorrido = 0; t0 = performance.now(); modo = e.button === 2 || e.ctrlKey || e.shiftKey ? 'girar' : 'mover'; previo = dedos.size === 2 ? centro() : null; el.classList.add('agarrado');
    });
    el.addEventListener('pointermove', (e) => {
      const d = dedos.get(e.pointerId); if (!d) { this.alPasar?.(e.clientX, e.clientY); return; }
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; recorrido += Math.abs(dx) + Math.abs(dy);
      if (this.bloqueo) return;
      if (dedos.size === 2) {
        const c = centro();
        if (previo) { this.acercar(previo.d / Math.max(20, c.d), c.x, c.y); this.rumbo = giro(this.rumbo - giro((c.a - previo.a) / RAD)); const my = c.y - previo.y; if (this.dist < 1500 * KM) this.incl = Math.max(0, Math.min(this.tope(), this.incl - my * .25)); else this.mover(c.x - previo.x, my); }
        previo = c;
      } else if (modo === 'girar') { this.rumbo = giro(this.rumbo + dx * .3); this.incl = Math.max(0, Math.min(this.tope(), Math.min(this.incl, this.tope()) - dy * .3)); }
      else { this.mover(dx, dy); this.vel.set(mezcla(this.vel.x, dx, .5), mezcla(this.vel.y, dy, .5)); this.ultimo = performance.now(); }
      this.alMover?.();
    });
    const soltar = (e) => {
      if (!dedos.delete(e.pointerId)) return; previo = null; if (dedos.size) return; el.classList.remove('agarrado');
      if (performance.now() - (this.ultimo || 0) > 60) this.vel.set(0, 0);
      if (e.type === 'pointerup' && recorrido < 7 && performance.now() - t0 < 500 && e.button === 0) { this.vel.set(0, 0); this.alTocar?.(e.clientX, e.clientY); }
    };
    el.addEventListener('pointerup', soltar); el.addEventListener('pointercancel', soltar);
    el.addEventListener('pointerleave', () => this.alPasar?.(null));
    el.addEventListener('wheel', (e) => {
      e.preventDefault(); if (this.bloqueo) return; if (this.vuelo) this.parar(); this.orbita = 0;
      this.zoom += Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 24 : 1))) * .0026; this.zx = e.clientX; this.zy = e.clientY; this.alMover?.();
    }, { passive: false });
    el.addEventListener('keydown', (e) => {
      const p = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
      if (p) { e.preventDefault(); this.parar(); this.vel.set(p[0] * .3, p[1] * .3); }
      else if (e.key === '+' || e.key === '=') this.zoom -= .35; else if (e.key === '-') this.zoom += .35;
      else if (e.key === 'Enter') { const r = el.getBoundingClientRect(); this.alTocar?.(r.left + r.width * (.5 - this.corr[0]), r.top + r.height * (.5 - this.corr[1])); } else return;
      this.alMover?.();
    });
  }
  parar() { this.vuelo = null; this.vel.set(0, 0); this.zoom = 0; this.orbita = 0; }

  // Vuelo de van Wijk y Nuij: sube lo justo para que el viaje se entienda
  volar({ lat, lon, dist, incl = 0, rumbo = 0, orbita = 0, dur }) {
    return new Promise((listo) => {
      this.vuelo?.fin?.(false); this.vel.set(0, 0); this.zoom = 0; this.orbita = 0;
      const w0 = this.dist, w1 = Math.max(CERCA, dist), A = angulo(this.lat, this.lon, lat, lon), u1 = Math.max(1e-9, Math.min(A, 2.4)), rho = 1.25, r2 = rho * rho, d2 = u1 * u1;
      let S, w, u;
      if (u1 < w0 * .02) { S = Math.abs(Math.log(w1 / w0)) / rho || .01; const s = w1 < w0 ? -1 : 1; w = (x) => w0 * Math.exp(s * rho * x); u = (x) => x / S; }
      else {
        const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d2) / (2 * w0 * r2 * u1), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d2) / (2 * w1 * r2 * u1);
        const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1); S = (r1 - r0) / rho;
        w = (x) => w0 * Math.cosh(r0) / Math.cosh(rho * x + r0); u = (x) => w0 / (r2 * u1) * (Math.cosh(r0) * Math.tanh(rho * x + r0) - Math.sinh(r0));
      }
      const a = aVector(this.lat, this.lon), b = aVector(lat, lon), rum = this.rumbo, dr = giro(rumbo - rum), inc = Math.min(this.incl, this.tope()), sA = Math.sin(A);
      this.vuelo = {
        t0: 0, dur: quieto.matches ? 1 : dur ?? Math.max(1300, Math.min(5600, S * 620)), fin: listo,
        paso: (k) => {
          const e = k * k * k * (k * (6 * k - 15) + 10), x = e * S, f = Math.min(1, Math.max(0, u(x)));
          this.dist = k >= 1 ? w1 : w(x);
          if (A > 1e-6) { const v = this.t.p; sA > 1e-4 ? v.copy(a).multiplyScalar(Math.sin((1 - f) * A) / sA).addScaledVector(b, Math.sin(f * A) / sA) : v.copy(a).lerp(b, f); const g = aLatLon(v); this.lat = g.lat; this.lon = g.lon; }
          if (k >= 1) { this.lat = lat; this.lon = lon; }
          this.rumbo = giro(rum + dr * e); this.incl = mezcla(inc, incl, suave(.35, 1, k));
        },
      };
      this.orbitaTras = orbita;
    });
  }

  cuadro(dt, ahora) {
    let vivo = false;
    for (const i of [0, 1]) { const d = this.corrMeta[i] - this.corr[i]; if (Math.abs(d) > 4e-4) { this.corr[i] += d * Math.min(1, dt * .006); vivo = true; } else this.corr[i] = this.corrMeta[i]; }
    if (this.vuelo) {
      const v = this.vuelo; v.t0 ||= ahora; const k = Math.min(1, (ahora - v.t0) / v.dur); v.paso(k); vivo = true;
      if (k >= 1) { this.vuelo = null; this.orbita = quieto.matches ? 0 : this.orbitaTras; v.fin(true); }
    } else {
      if (this.vel.lengthSq() > .02 && !this.el.classList.contains('agarrado')) { this.mover(this.vel.x, this.vel.y); this.vel.multiplyScalar(Math.pow(.94, dt / 16.7)); vivo = true; }
      if (Math.abs(this.zoom) > .001) { const p = this.zoom * Math.min(1, dt * .011); this.zoom -= p; this.acercar(Math.exp(p), this.zx, this.zy); vivo = true; } else this.zoom = 0;
      if (this.orbita) { this.rumbo = giro(this.rumbo + this.orbita * dt * .001); vivo = true; }
    }
    return vivo;
  }
}
