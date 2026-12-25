// Escena: superficie, cielo, estrellas, luz del Sol y bucle de dibujo.
import { AddEquation, BackSide, BufferAttribute, BufferGeometry, ClampToEdgeWrapping, CustomBlending, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, NoColorSpace, OneFactor, OneMinusSrcAlphaFactor, Points, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, AdditiveBlending, Texture, Vector3, WebGLRenderer } from 'three';
import { Camara, LEJOS } from './camara.js';
import { KM, RAD, aLatLon, aVector, giro, mezcla, sideral, solReal, suave } from './geo.js';
import { Losas } from './losas.js';
import { Paises, cajaVacia } from './paises.js';
import { cieloF, cieloV, estrellasF, estrellasV, viaF, viaV } from './sombreado.js';

const T = 'texturas/';
// De una dirección a otra por el arco más corto; si son opuestas, pasa por el norte
function arco(a, b, f) {
  const g = a.angleTo(b); if (g < 1e-5) return b.clone();
  if (g > 3.1) { const m = new Vector3(0, 1, 0).addScaledVector(a, -a.y); return (m.lengthSq() > .01 ? m : new Vector3(1, 0, 0)).normalize().multiplyScalar(Math.sin(f * g)).addScaledVector(a, Math.cos(f * g)).normalize(); }
  return a.clone().multiplyScalar(Math.sin((1 - f) * g)).addScaledVector(b, Math.sin(f * g)).divideScalar(Math.sin(g)).normalize();
}

export class Globo {
  constructor(lienzo) {
    this.lienzo = lienzo;
    this.r = new WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'high-performance' });
    this.r.setClearColor(0, 1); this.r.info.autoReset = true;
    this.escena = new Scene(); this.escena.matrixWorldAutoUpdate = true;
    const gris = (a, b, c) => { const t = new DataTexture(new Uint8Array([a, b, c, 255]), 1, 1); t.needsUpdate = true; return t; };
    this.u = {
      uCam: { value: new Vector3(0, 0, 3) }, uSol: { value: new Vector3(1, 0, 0) }, uEspesor: { value: 1 }, uExpo: { value: .22 },
      uDia: { value: gris(6, 14, 34) }, uNoche: { value: gris(0, 0, 0) }, uDatos: { value: gris(128, 128, 255) }, uNubes: { value: gris(0, 0, 0) },
      uDetalle: { value: 0 }, uNube: { value: 1 }, uGiroNubes: { value: 0 }, uCerca: { value: 0 }, uMar: { value: 0 },
      uMasc: { value: null }, uSobre: { value: null }, uCaja: { value: cajaVacia() }, uCajaS: { value: cajaVacia() }, uFoco: { value: 0 }, uSobreF: { value: 0 },
    };
    this.losas = new Losas(this.u); this.losas.aniso = Math.min(8, this.r.capabilities.getMaxAnisotropy());
    this.escena.add(this.losas.grupo);
    this.control = new Camara(lienzo, (a, o) => this.losas.altura(a, o));
    this.cielo(); this.solVivo = false; this.nubes = true; this.focoMeta = 0; this.sobreMeta = 0; this.reposo = true;
    this.dpr = Math.min(devicePixelRatio, 1.75); this.tiempos = []; this.bien = 0; this.vivo = 60; this.ahora = 0;
    this.losas.alCargar = () => { this.vivo = Math.max(this.vivo, 30); };
    this.control.alMover = () => { this.reposo = false; this.despertar(); };
    // cambiar el tamaño borra el lienzo: se vuelve a dibujar en el acto para que ese cuadro no salga en negro
    new ResizeObserver(() => { this.medir(); if (this.paises) this.r.render(this.escena, this.control.cam); }).observe(lienzo); this.medir();
  }
  despertar(n = 40) { this.vivo = Math.max(this.vivo, n); }

  cielo() {
    const capa = new Mesh(new SphereGeometry(1.03, 96, 64), new ShaderMaterial({ vertexShader: cieloV, fragmentShader: cieloF, side: BackSide, transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: this.u }));
    capa.frustumCulled = false; capa.renderOrder = 2; this.escena.add(capa); this.capa = capa;
    this.firmamento = new Group(); this.escena.add(this.firmamento);
    this.uE = { uPx: { value: 1 }, uBrillo: { value: 1 } };
  }

  async textura(ruta, color, repetir = true) {
    const b = await (await fetch(T + ruta)).blob(), im = await createImageBitmap(b, { imageOrientation: 'flipY' }), t = new Texture(im);
    t.flipY = false; t.colorSpace = color ? SRGBColorSpace : NoColorSpace; t.wrapS = repetir ? RepeatWrapping : ClampToEdgeWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = this.losas.aniso; t.needsUpdate = true;
    this.r.initTexture(t); return t;
  }

  async cargar(avance) {
    let n = 0; const ya = (p) => p.then((x) => { avance(++n / 6); return x; });
    const [dia, noche, datos, nubes, topo, est] = await Promise.all([
      ya(this.textura('dia-4k.webp', 1)), ya(this.textura('noche-2k.webp', 1)), ya(this.textura('datos-2k.jpg', 0)), ya(this.textura('nubes-4k.webp', 0)),
      ya(fetch('datos/mapa.json').then((r) => r.json())), ya(fetch(T + 'estrellas.bin').then((r) => r.arrayBuffer()))]);
    Object.entries({ uDia: dia, uNoche: noche, uDatos: datos, uNubes: nubes }).forEach(([k, t]) => { this.u[k].value = t; });
    this.paises = new Paises(topo, this.u); this.escena.add(this.paises.malla);
    this.estrellas(new Float32Array(est));
    this.despertar();
    setTimeout(() => this.mejorar(), 900);
  }
  // Texturas grandes, después de que el globo ya se ve
  async mejorar() {
    const max = this.r.capabilities.maxTextureSize, movil = matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory || 8) < 4;
    const pone = async (k, ruta, c) => { try { const t = await this.textura(ruta, c), v = this.u[k].value; this.u[k].value = t; v.image?.close?.(); v.dispose(); this.despertar(); } catch { /* se queda la anterior */ } };
    pone('uDatos', 'datos-4k.jpg', 0); await pone('uNoche', movil ? 'noche-4k.webp' : 'noche-8k.webp', 1);
    if (!movil && max >= 8192) { await pone('uDia', 'dia-8k.webp', 1); await pone('uNubes', 'nubes-8k.webp', 0); }
    try {
      const via = await this.textura('via-lactea.webp', 1);
      const m = new Mesh(new SphereGeometry(10, 48, 32), new ShaderMaterial({ vertexShader: viaV, fragmentShader: viaF, side: BackSide, depthWrite: false, depthTest: false, uniforms: { uT: { value: via }, uBrillo: this.uE.uBrillo } }));
      // de coordenadas galácticas a ecuatoriales (vista desde dentro, por eso la base va reflejada)
      const c = aVector(-28.94, 266.4), g = aVector(27.13, 192.86); m.matrixAutoUpdate = false; m.matrix.makeBasis(c, g, g.clone().cross(c)); m.renderOrder = -3; m.frustumCulled = false; this.firmamento.add(m); this.despertar();
    } catch { /* las estrellas bastan */ }
  }
  estrellas(d) {
    const n = d.length / 5, p = new Float32Array(n * 3), m = new Float32Array(n), b = new Float32Array(n);
    for (let i = 0; i < n; i++) { p.set(d.subarray(i * 5, i * 5 + 3), i * 3); m[i] = d[i * 5 + 3]; b[i] = d[i * 5 + 4]; }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p.map((v) => v * 10), 3)); g.setAttribute('mag', new BufferAttribute(m, 1)); g.setAttribute('bv', new BufferAttribute(b, 1));
    const q = new Points(g, new ShaderMaterial({ vertexShader: estrellasV, fragmentShader: estrellasF, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: this.uE })); q.frustumCulled = false; q.renderOrder = -2; this.firmamento.add(q);
  }

  medir() {
    const w = this.lienzo.clientWidth, h = this.lienzo.clientHeight; if (!w || !h) return;
    this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false); this.uE.uPx.value = this.dpr; this.despertar();
  }

  luz(dt) {
    // el Sol acompaña a la vista: de lejos deja ver el borde nocturno, de cerca ilumina en diagonal
    const d = this.control.dist, k = suave(1500 * KM, 14000 * KM, d);
    let meta = aVector(Math.max(-60, Math.min(60, this.control.lat * .55 + 16)), this.control.lon - mezcla(30, this.focoMeta ? 24 : 52, k));
    // el día y la noche reales se ven desde lejos; al bajar amanece, para que el lugar siempre se distinga
    if (this.solVivo) { const real = solReal(new Date()), f = suave(1100 * KM, 2600 * KM, d); meta = f >= 1 ? real : f <= 0 ? meta : arco(meta, real, f); }
    const s = this.u.uSol.value, a = s.angleTo(meta); if (a < 1e-4) { s.copy(meta); return false; }
    s.copy(arco(s, meta, a > .4 ? Math.min(1, dt * .005) : Math.min(1, dt * .02))); return true;
  }

  iniciar(cadaCuadro) {
    let ant = performance.now();
    const paso = (t) => {
      requestAnimationFrame(paso);
      const dt = Math.min(100, t - ant); ant = t; if (document.hidden || !this.lienzo.clientWidth || this.pausa) return;
      const c = this.control; let vivo = c.cuadro(dt, t);
      if (this.nuevoDpr) { this.dpr = this.nuevoDpr; this.nuevoDpr = 0; this.medir(); vivo = true; } // antes de dibujar, nunca después
      if (this.reposo && !c.vuelo) { c.lon = giro(c.lon + dt * .0022); vivo = true; }
      if (this.luz(dt)) vivo = true;
      const u = this.u, d = c.dist, lejos = d > 1200 * KM;
      for (const [k, m] of [['uFoco', this.focoMeta * suave(25 * KM, 180 * KM, d)], ['uSobreF', this.sobreMeta]]) { const q = m - u[k].value; if (Math.abs(q) > .004) { u[k].value += q * Math.min(1, dt * .009); vivo = true; } else u[k].value = m; }
      if (this.nubes && lejos) { u.uGiroNubes.value = (u.uGiroNubes.value + dt * 1.6e-7) % 1; if ((this.lento = !this.lento)) vivo = true; }
      if (this.vivo > 0) { this.vivo--; vivo = true; }
      if (!vivo) return;
      c.poner(); u.uCam.value.copy(c.cam.position);
      const alt = c.altitud;
      u.uDetalle.value = suave(9500 * KM, 3800 * KM, alt); u.uCerca.value = suave(700 * KM, 60 * KM, alt); u.uMar.value = .8 * suave(350 * KM, 2200 * KM, alt);
      u.uNube.value = this.nubes ? suave(1300 * KM, 6500 * KM, alt) * .96 * (1 - .9 * u.uFoco.value) : 0; u.uEspesor.value = mezcla(1, 1.9, suave(200 * KM, 9000 * KM, alt));
      this.paises?.actualizar(alt, u.uFoco.value);
      this.firmamento.position.copy(c.cam.position); this.firmamento.rotation.y = -sideral() * RAD; this.firmamento.scale.setScalar(c.cam.far * .05);
      this.uE.uBrillo.value = alt > 100 * KM ? 1 : suave(0, 100 * KM, alt) * .4 + .6 * suave(.12, -.12, aVector(c.lat, c.lon).dot(u.uSol.value));
      this.losas.suelo = c.suelo; this.losas.centro = [-c.corr[0] * 2, c.corr[1] * 2];
      if (this.losas.actualizar(c.cam, this.lienzo.clientHeight * Math.min(1.5, this.dpr), u.uDetalle.value, t)) this.despertar(3);
      this.r.render(this.escena, c.cam);
      cadaCuadro?.(t, dt); this.ritmo(dt);
    };
    requestAnimationFrame(paso);
  }
  // Baja la resolución si el equipo no llega y la recupera si sobra. Cada vez que subir resulta demasiado,
  // la próxima subida espera el doble: así la calidad se asienta en vez de ir y venir
  ritmo(dt) {
    const q = this.tiempos; q.push(dt); this.suma = (this.suma || 0) + dt; if (q.length < 45 && !(q.length > 11 && this.suma > 2200)) return; // un equipo muy lento no espera los 45 cuadros
    const m = [...q].sort((a, b) => a - b)[q.length >> 1]; q.length = 0; this.suma = 0; const max = Math.min(devicePixelRatio, 1.75); let n = this.dpr;
    if (m > 27) { n = Math.max(.75, n * .85); this.bien = 0; if (this.subio) this.pide = Math.min(256, (this.pide || 4) * 2); this.subio = false; }
    else if (m < 12.5 && n < max) { if (++this.bien >= (this.pide || 4)) { n = Math.min(max, n * 1.08); this.bien = 0; this.subio = true; } } else this.bien = 0;
    if (Math.abs(n - this.dpr) > .02 && !this.fijo) { this.nuevoDpr = n; this.despertar(2); }
  }
  sitio(x, y) { return this.control.punto(x, y); }
}
export { KM, LEJOS, aLatLon };
