// Superficie de la Tierra por niveles: cada losa es un trozo Web Mercator con foto satelital y relieve real.
// Mientras llega su foto usa la de su antecesora más cercana, así nunca hay huecos.
import { BufferAttribute, BufferGeometry, Frustum, Group, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, ShaderMaterial, Sphere, SRGBColorSpace, Texture, Vector3, Vector4 } from 'three';
import { KM, RAD } from './geo.js';
import { superficieF, superficieV } from './sombreado.js';

const N = 32, M = N + 1, Z0 = 2, ZMAX = 18, ZREL = 6;
const FOTO = ['services', 'server'].map((s) => `https://${s}.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/`); // dos servidores: el navegador limita las descargas por cada uno
const RELIEVE = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/';
const latDe = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / RAD;
export const EXAGERA = 1.15;

// Índices compartidos: rejilla más faldón para tapar grietas entre niveles
const orden = (() => {
  const v = [], b = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * M + i; v.push(a, a + M, a + 1, a + 1, a + M, a + M + 1); }
  for (let i = 0; i < M; i++) b.push(i); for (let j = 1; j < M; j++) b.push(j * M + N);
  for (let i = N - 1; i >= 0; i--) b.push(N * M + i); for (let j = N - 1; j > 0; j--) b.push(j * M);
  for (let k = 0; k < b.length; k++) { const s = (k + 1) % b.length, f = M * M; v.push(b[k], b[s], f + k, b[s], f + s, f + k); }
  return { indice: new BufferAttribute(new Uint16Array(v), 1), borde: b };
})();
const NV = M * M + orden.borde.length;

export class Losas {
  constructor(uniformes) {
    this.u = uniformes; this.grupo = new Group(); this.todas = new Map(); this.raices = [];
    this.relieve = new Map(); this.mapas = new Map(); this.cola = []; this.enCurso = 0; this.max = 20; this.centro = [0, 0]; this.cuadro = 0; this.umbral = 330; this.freno = 1;
    this.frustum = new Frustum(); this.mat = new Matrix4(); this.esfera = new Sphere(); this.v = new Vector3();
    this.activas = []; this.pendientes = 0;
    for (let y = 0; y < 1 << Z0; y++) for (let x = 0; x < 1 << Z0; x++) this.raices.push(this.losa(Z0, x, y, null));
    this.polos();
  }

  losa(z, x, y, padre) {
    const n = 1 << z, lon0 = x / n * 360 - 180, lon1 = (x + 1) / n * 360 - 180, lat1 = latDe(y / n), lat0 = latDe((y + 1) / n);
    const l = { z, x, y, padre, hijos: null, lon0, lon1, lat0, lat1, tex: null, estado: 0, malla: null, dem: null, usada: 0, a: null, desde: 0, listo: 0 };
    const la = (lat0 + lat1) / 2 * RAD, lo = (lon0 + lon1) / 2 * RAD;
    l.c = [Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)];
    l.dir = new Vector3(...l.c);
    let r = 0;
    for (const a of [lat0, lat1]) for (const o of [lon0, lon1]) r = Math.max(r, this.v.set(Math.cos(a * RAD) * Math.cos(o * RAD), Math.sin(a * RAD), -Math.cos(a * RAD) * Math.sin(o * RAD)).distanceTo(l.dir));
    l.r = r; l.radio = r + (z >= ZREL ? 9 * KM * EXAGERA : 0); l.alto = padre?.alto ?? 0; l.sabe = false; l.ang = 2 * Math.asin(Math.min(1, r / 2));
    l.ancho = 2 * Math.PI * Math.cos(la) / n; // tamaño de la losa en radios terrestres
    this.todas.set(`${z}/${x}/${y}`, l);
    return l;
  }

  material(centro) {
    return new ShaderMaterial({ vertexShader: superficieV, fragmentShader: superficieF, uniforms: {
      ...this.u, uCentro: { value: centro }, uA: { value: null }, uB: { value: null }, uTA: { value: new Vector4(1, 1, 0, 0) }, uTB: { value: new Vector4(1, 1, 0, 0) },
      uMezcla: { value: 1 }, uTiene: { value: 0 }, uRelieve: { value: 0 } } });
  }

  crearMalla(l) {
    const g = new BufferGeometry();
    g.setIndex(orden.indice);
    g.setAttribute('position', new BufferAttribute(new Float32Array(NV * 3), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(NV * 3), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(NV * 2), 2));
    g.setAttribute('ll', new BufferAttribute(new Float32Array(NV * 2), 2));
    l.malla = new Mesh(g, this.material(l.dir));
    l.malla.position.copy(l.dir); l.malla.frustumCulled = false; l.malla.matrixAutoUpdate = false; l.malla.updateMatrix(); l.malla.matrixWorld.copy(l.malla.matrix); l.malla.matrixWorldAutoUpdate = false;
    this.grupo.add(l.malla);
    this.forma(l);
  }

  // Alturas: una losa de relieve sirve para 8 x 8 losas de foto
  demDe(l) {
    if (l.z < ZREL) return null;
    let z = Math.min(15, l.z - 3), x = l.x >> (l.z - z), y = l.y >> (l.z - z);
    for (; z >= 3; z--, x >>= 1, y >>= 1) { const d = this.relieve.get(`${z}/${x}/${y}`); if (d?.h) { d.usada = this.cuadro; return d; } }
    return null;
  }
  pedirDem(l) {
    if (l.z < ZREL) return;
    const z = Math.min(15, l.z - 3), x = l.x >> (l.z - z), y = l.y >> (l.z - z), k = `${z}/${x}/${y}`;
    if (!this.relieve.has(k)) { const d = { z, x, y, h: null, usada: this.cuadro, estado: 0 }; this.relieve.set(k, d); }
    const d = this.relieve.get(k); d.usada = this.cuadro;
    if (d.estado === 0) this.cola.push({ p: z * .2 - 9, d });
  }

  forma(l) {
    const g = l.malla.geometry, P = g.attributes.position.array, Q = g.attributes.normal.array, U = g.attributes.uv.array, L = g.attributes.ll.array;
    const d = l.dem = this.demDe(l), n = 1 << l.z, alt = (() => {
      if (!d) return () => 0;
      const e = 1 << (l.z - d.z), ox = l.x / e - d.x, oy = l.y / e - d.y, H = d.h;
      return (i, j) => {
        const fx = Math.min(254.999, Math.max(0, (ox + i / N / e) * 256 - .5)), fy = Math.min(254.999, Math.max(0, (oy + j / N / e) * 256 - .5)), a = fx | 0, b = fy | 0, s = fx - a, t = fy - b, k = b * 256 + a;
        return Math.max(0, (H[k] * (1 - s) + H[k + 1] * s) * (1 - t) + (H[k + 256] * (1 - s) + H[k + 257] * s) * t) * EXAGERA * KM / 1000;
      };
    })();
    // altura del centro: con ella se mide la distancia a la cámara y se ajusta la esfera de recorte
    if (d) { l.alto = alt(N / 2, N / 2); l.sabe = true; }
    const [cx, cy, cz] = l.c, paso = l.ancho / N;
    for (let j = 0, k = 0; j < M; j++) {
      const lat = latDe((l.y + j / N) / n) * RAD, sl = Math.sin(lat), cl = Math.cos(lat);
      for (let i = 0; i < M; i++, k++) {
        const lon = (l.lon0 + (l.lon1 - l.lon0) * i / N) * RAD, so = Math.sin(lon), co = Math.cos(lon), r = 1 + alt(i, j);
        const x = cl * co, y = sl, z = -cl * so;
        P[k * 3] = x * r - cx; P[k * 3 + 1] = y * r - cy; P[k * 3 + 2] = z * r - cz;
        const de = d ? (alt(i + 1, j) - alt(i - 1, j)) / (2 * paso) : 0, dn = d ? (alt(i, j - 1) - alt(i, j + 1)) / (2 * paso) : 0;
        // este = (-so, 0, -co), norte = (-sl co, cl, sl so)
        const nx = x + de * so + dn * sl * co, ny = y - dn * cl, nz = z + de * co - dn * sl * so, m = Math.hypot(nx, ny, nz);
        Q[k * 3] = nx / m; Q[k * 3 + 1] = ny / m; Q[k * 3 + 2] = nz / m;
        U[k * 2] = i / N; U[k * 2 + 1] = j / N; L[k * 2] = (l.lon0 + (l.lon1 - l.lon0) * i / N) / 360 + .5; L[k * 2 + 1] = lat / Math.PI + .5;
      }
    }
    const baja = 1 - Math.min(.02, l.ancho * .2);
    orden.borde.forEach((b, i) => {
      const k = M * M + i;
      P[k * 3] = (P[b * 3] + cx) * baja - cx; P[k * 3 + 1] = (P[b * 3 + 1] + cy) * baja - cy; P[k * 3 + 2] = (P[b * 3 + 2] + cz) * baja - cz;
      for (let e = 0; e < 3; e++) Q[k * 3 + e] = Q[b * 3 + e];
      for (let e = 0; e < 2; e++) { U[k * 2 + e] = U[b * 2 + e]; L[k * 2 + e] = L[b * 2 + e]; }
    });
    for (const a of ['position', 'normal', 'uv', 'll']) g.attributes[a].needsUpdate = true;
  }

  // Casquetes polares: Web Mercator termina en 85°
  polos() {
    for (const s of [1, -1]) {
      const F = 5, C = 96, p = [], n = [], u = [], l = [], ix = [], centro = new Vector3(0, s, 0);
      for (let j = 0; j <= F; j++) for (let i = 0; i <= C; i++) {
        const lat = s * (85 + 5 * j / F) * RAD, lon = (i / C * 360 - 180) * RAD, x = Math.cos(lat) * Math.cos(lon), y = Math.sin(lat), z = -Math.cos(lat) * Math.sin(lon);
        p.push(x, y - s, z); n.push(x, y, z); u.push(0, 0); l.push(i / C, lat / Math.PI + .5);
        if (j < F && i < C) { const a = j * (C + 1) + i, b = a + C + 1; s > 0 ? ix.push(a, a + 1, b, a + 1, b + 1, b) : ix.push(a, b, a + 1, a + 1, b, b + 1); }
      }
      const g = new BufferGeometry(); g.setIndex(ix);
      for (const [k, v, t] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['ll', l, 2]]) g.setAttribute(k, new BufferAttribute(new Float32Array(v), t));
      const m = new Mesh(g, this.material(centro)); m.position.copy(centro); m.frustumCulled = false; this.grupo.add(m);
    }
  }

  actualizar(cam, alto, detalle, ahora) {
    this.cuadro++;
    this.cola.length = 0; this.activas.length = 0;
    this.mat.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.mat);
    const D = cam.position.length(), pc = this.v.copy(cam.position).divideScalar(D).clone(), foco = alto / (2 * Math.tan(cam.fov * RAD / 2));
    const horiz = Math.acos(Math.min(1, 1 / D)) + .055;
    const suelo = D < 1.15 ? this.suelo ?? 0 : 0, alto2 = (l) => l.sabe || l.z < ZREL ? l.alto : suelo;
    const dentro = (l) => {
      if (l.ang + horiz <= Math.acos(Math.min(1, Math.max(-1, pc.dot(l.dir))))) return false;
      this.esfera.center.copy(l.dir).multiplyScalar(1 + alto2(l)); this.esfera.radius = l.z < 11 ? l.radio + .002 : l.r * 1.6 + (l.sabe ? .4 : 3) * KM;
      return this.frustum.intersectsSphere(this.esfera);
    };
    let vivas = 0; const umbral = this.umbral * this.freno;
    const visitar = (l) => {
      if (!dentro(l)) return;
      l.usada = this.cuadro;
      const d = Math.max(l.r * .35, this.v.copy(l.dir).multiplyScalar(1 + alto2(l)).distanceTo(cam.position) - l.r * .72), px = l.ancho / d * foco;
      const parte = px > umbral && l.z < ZMAX && l.estado !== 3 && (l.z < 4 || detalle > 0);
      if (detalle > 0 && l.z >= 3) {
        // solo se pide lo que se va a ver, y un nivel de paso si aún no hay nada parecido cargado
        let cubre = l; while (cubre && !cubre.tex) cubre = cubre.padre;
        const falta = l.z - (cubre?.z ?? 0), lejos = this.frustum.planes[4] ? this.v.copy(l.dir).multiplyScalar(1 + alto2(l)).project(cam) : this.v, centro = Math.min(1.5, Math.hypot(lejos.x - this.centro[0], lejos.y - this.centro[1]));
        if (l.estado === 0 && (!parte || falta >= 4)) this.cola.push({ p: (parte ? l.z * .5 - 8 : centro * 3 - falta), l });
        if (!parte || l.z % 3 === 0) this.pedirDem(l);
      }
      if (parte) {
        if (!l.hijos) l.hijos = [0, 1, 2, 3].map((i) => this.losa(l.z + 1, l.x * 2 + (i & 1), l.y * 2 + (i >> 1), l));
        l.hijos.forEach(visitar);
      } else this.activas.push(l);
    };
    this.raices.forEach(visitar);
    // tope de seguridad: si hay demasiadas losas a la vista, se piden más gruesas
    this.freno = Math.max(1, Math.min(3, this.freno * (this.activas.length > 300 ? 1.12 : this.activas.length < 200 ? .985 : 1)));
    for (const h of this.grupo.children) if (h !== undefined && h.userData.losa) h.visible = false;
    let formas = 0;
    for (const l of this.activas) {
      if (!l.malla) { this.crearMalla(l); l.malla.userData.losa = l; formas++; }
      else if (formas < 6 && l.z >= ZREL) { const d = this.demDe(l); if (d !== l.dem) { this.forma(l); formas++; } }
      l.malla.visible = true;
      const u = l.malla.material.uniforms;
      let a = l; while (a && !a.tex) a = a.padre;
      if (a && a !== l.a) {
        if (l.a?.tex) { u.uB.value = u.uA.value; u.uTB.value.copy(u.uTA.value); l.desde = ahora; u.uMezcla.value = 0; } else u.uMezcla.value = 1;
        const e = 1 / (1 << (l.z - a.z)); u.uTA.value.set(e, e, l.x * e - a.x, l.y * e - a.y); u.uA.value = a.tex; u.uTiene.value = 1; l.a = a;
      }
      if (u.uMezcla.value < 1) { u.uMezcla.value = Math.min(1, (ahora - l.desde) / 280); vivas++; }
      if (a) a.usada = this.cuadro;
      u.uRelieve.value = l.z >= ZREL && l.dem ? Math.min(1, (l.z - 5) / 3) : 0;
    }
    this.cola.sort((a, b) => a.p - b.p);
    this.pendientes = this.cola.length + this.enCurso;
    while (this.enCurso < this.max && this.cola.length) { const c = this.cola.shift(); c.l ? this.bajarFoto(c.l) : this.bajarRelieve(c.d); }
    if (this.cuadro % 40 === 0) this.limpiar();
    return vivas > 0 || formas > 0 || this.enCurso > 0;
  }

  // Esri publica qué losas existen, en bloques de 8 x 8: así no se piden las que faltan
  async hay(l) {
    if (l.z < 14) return true;
    const x = l.x & ~7, y = l.y & ~7, k = `${l.z}/${y}/${x}`;
    if (!this.mapas.has(k)) { if (this.mapas.size > 500) this.mapas.delete(this.mapas.keys().next().value); this.mapas.set(k, fetch(`${FOTO[(x >> 3) & 1].replace('/tile/', '/tilemap/')}${k}/8/8?f=json`).then((r) => r.json()).then((d) => d.valid && d.data).catch(() => null)); }
    const d = await this.mapas.get(k); return !d || !!(d.length === 1 ? d[0] : d[(l.y - y) * 8 + l.x - x]);
  }

  async bajarFoto(l) {
    l.estado = 1; this.enCurso++;
    try {
      if (!await this.hay(l)) { l.estado = 3; return; }
      const r = await fetch(`${FOTO[(l.x + l.y) & 1]}${l.z}/${l.y}/${l.x}?blankTile=false`);
      if (r.status === 404) { l.estado = 3; return; }
      if (!r.ok) throw 0;
      const im = await createImageBitmap(await r.blob());
      if (l.muerta) return im.close();
      const t = new Texture(im); t.colorSpace = SRGBColorSpace; t.flipY = false; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = this.aniso || 4; t.needsUpdate = true;
      l.tex = t; l.estado = 2;
    } catch { l.fallos = (l.fallos || 0) + 1; if (l.fallos > 2) l.estado = 3; else setTimeout(() => { l.estado = 0; this.alCargar?.(); }, 3000 * l.fallos); }
    finally { this.enCurso--; this.alCargar?.(); }
  }

  async bajarRelieve(d) {
    d.estado = 1; this.enCurso++;
    try {
      const r = await fetch(`${RELIEVE}${d.z}/${d.x}/${d.y}.png`);
      if (!r.ok) throw 0;
      const im = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const c = this.lienzo ??= new OffscreenCanvas(256, 256), x = this.lapiz ??= c.getContext('2d', { willReadFrequently: true });
      x.drawImage(im, 0, 0); im.close();
      const p = x.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536);
      for (let i = 0, k = 0; i < 65536; i++, k += 4) h[i] = p[k] * 256 + p[k + 1] + p[k + 2] / 256 - 32768;
      d.h = h; d.estado = 2;
    } catch { setTimeout(() => { d.estado = 0; this.alCargar?.(); }, 4000); }
    finally { this.enCurso--; this.alCargar?.(); }
  }

  altura(lat, lon) {
    const s = Math.asinh(Math.tan(Math.max(-85, Math.min(85, lat)) * RAD)), X = lon / 360 + .5, Y = (1 - s / Math.PI) / 2;
    for (let z = 15; z >= 3; z--) {
      const n = 1 << z, x = Math.floor(X * n) & (n - 1), y = Math.min(n - 1, Math.floor(Y * n)), d = this.relieve.get(`${z}/${x}/${y}`);
      if (d?.h) { d.usada = this.cuadro; const i = Math.min(255, Math.floor((X * n % 1 + 1) % 1 * 256)), j = Math.min(255, Math.floor((Y * n - y) * 256)); return Math.max(0, d.h[j * 256 + i]) * EXAGERA * KM / 1000; }
    }
    return 0;
  }

  limpiar() {
    const soltar = (l) => {
      l.muerta = true; this.todas.delete(`${l.z}/${l.x}/${l.y}`); l.hijos?.forEach(soltar);
      if (l.tex) { l.tex.image.close?.(); l.tex.dispose(); }
      if (l.malla) { this.grupo.remove(l.malla); l.malla.geometry.dispose(); l.malla.material.dispose(); }
    };
    if (this.todas.size > 900) {
      const edad = this.cuadro - 240, mira = (l) => { if (!l.hijos) return; if (l.hijos.every((h) => h.usada < edad && !this.enUso(h, edad))) { l.hijos.forEach(soltar); l.hijos = null; } else l.hijos.forEach(mira); };
      this.raices.forEach(mira);
    }
    if (this.relieve.size > 160) for (const [k, d] of [...this.relieve].sort((a, b) => a[1].usada - b[1].usada).slice(0, 50)) if (d.estado === 2 && d.usada < this.cuadro - 200) this.relieve.delete(k);
  }
  enUso(l, edad) { return l.usada >= edad || !!l.hijos?.some((h) => this.enUso(h, edad)); }
}
