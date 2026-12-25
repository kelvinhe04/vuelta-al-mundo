// Visor a pantalla completa: fotos reales, panorámicas de 360° y calle de Google.
import { BackSide, LinearFilter, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, SphereGeometry, SRGBColorSpace, Texture, WebGLRenderer } from 'three';
import { $, foto, h } from './util.js';

const caja = $('#visor');
let cerrarModo = null, alCerrar = null;
caja.addEventListener('close', () => { cerrarModo?.(); cerrarModo = null; caja.replaceChildren(); alCerrar?.(); });

function abrir(fin, ...hijos) {
  cerrarModo?.(); cerrarModo = null; alCerrar = fin;
  caja.replaceChildren(h('button', { type: 'button', class: 'vcerrar', onclick: () => caja.close() }, 'Cerrar'), ...hijos);
  if (!caja.open) caja.showModal();
}
export const credito = (f) => [`${f.a}. `, h('a', { href: f.p, target: '_blank', rel: 'noopener' }, f.l), ', Wikimedia Commons'];

export function verFotos(lugar, i, fin) {
  let n = lugar.f.length; const im = h('img', { class: 'foto', alt: '' }), pie = h('div');
  const pone = (k) => {
    n = lugar.f.length; i = (k + n) % n; // pueden llegar más fotos con el visor abierto
    const f = lugar.f[i]; im.src = foto(f, innerWidth * devicePixelRatio > 1400 ? 1920 : 1280); im.alt = `${lugar.n}, foto ${i + 1}`;
    pie.replaceChildren(h('b', {}, lugar.n), h('small', {}, `Foto ${i + 1} de ${n}. `, ...credito(f)));
    new Image().src = foto(lugar.f[(i + 1) % n], 1280);
  };
  const teclas = (e) => { if (e.key === 'ArrowRight') pone(i + 1); if (e.key === 'ArrowLeft') pone(i - 1); };
  abrir(fin, im, h('div', { class: 'vpie' }, pie, n > 1 && h('button', { type: 'button', onclick: () => pone(i - 1) }, 'Anterior'), n > 1 && h('button', { type: 'button', onclick: () => pone(i + 1) }, 'Siguiente')));
  im.addEventListener('click', () => pone(i + 1)); addEventListener('keydown', teclas); cerrarModo = () => removeEventListener('keydown', teclas);
  pone(i);
}

export function verCalle(lugar, fin) {
  const [a, o, r = 0, i = 0] = lugar.c;
  abrir(fin, h('iframe', { class: 'calle', title: `Vista de calle de ${lugar.n}`, allow: 'accelerometer; gyroscope', referrerpolicy: 'no-referrer-when-downgrade', src: `https://maps.google.com/maps?layer=c&cbll=${a},${o}&cbp=12,${r},,0,${i}&hl=es&output=svembed` }),
    h('div', { class: 'vpie', style: { 'min-height': '76px', height: '76px' } }, h('div', {}, h('b', {}, lugar.n), h('small', {}, 'Arrastra para mirar y toca las flechas para caminar'))));
}

export async function verEsfera(lugar, fin) {
  const p = lugar.e, aviso = h('p', { class: 'aviso' }, 'Cargando la panorámica'), lienzo = h('canvas', { tabindex: 0, 'aria-label': `Panorámica de 360° de ${lugar.n}. Usa las flechas para mirar alrededor.` });
  abrir(fin, lienzo, aviso, h('div', { class: 'vpie' }, h('div', {}, h('b', {}, p.n || lugar.n), h('small', {}, ...credito(p)))));
  const r = new WebGLRenderer({ canvas: lienzo, antialias: true }), cam = new PerspectiveCamera(78, 1, .1, 20), esc = new Scene(), m = new MeshBasicMaterial({ side: BackSide, color: 0 }), g = new SphereGeometry(5, 96, 64); g.scale(-1, 1, 1); m.side = 0;
  esc.add(new Mesh(g, m)); let yaw = 0, pit = 0, vx = -.35, vy = 0, fov = 78, viva = true, toque = null, dist = 0; const dedos = new Map();
  const medir = () => { const w = lienzo.clientWidth, a = lienzo.clientHeight; if (!w) return; r.setPixelRatio(Math.min(2, devicePixelRatio)); r.setSize(w, a, false); cam.aspect = w / a; };
  const ro = new ResizeObserver(medir); ro.observe(lienzo); medir();
  lienzo.addEventListener('pointerdown', (e) => { lienzo.setPointerCapture(e.pointerId); dedos.set(e.pointerId, [e.clientX, e.clientY]); vx = vy = 0; dist = 0; });
  lienzo.addEventListener('pointermove', (e) => {
    const d = dedos.get(e.pointerId); if (!d) return; const k = fov / lienzo.clientHeight, dx = e.clientX - d[0], dy = e.clientY - d[1]; d[0] = e.clientX; d[1] = e.clientY;
    if (dedos.size === 2) { const v = [...dedos.values()], q = Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]); if (dist) fov = Math.max(28, Math.min(95, fov * dist / q)); dist = q; return; }
    yaw += dx * k; pit += dy * k; vx = dx * k; vy = dy * k;
  });
  for (const t of ['pointerup', 'pointercancel']) lienzo.addEventListener(t, (e) => { dedos.delete(e.pointerId); dist = 0; });
  lienzo.addEventListener('wheel', (e) => { e.preventDefault(); fov = Math.max(28, Math.min(95, fov * Math.exp(e.deltaY * .0009))); }, { passive: false });
  lienzo.addEventListener('keydown', (e) => { const k = { ArrowLeft: [2, 0], ArrowRight: [-2, 0], ArrowUp: [0, 2], ArrowDown: [0, -2] }[e.key]; if (k) { e.preventDefault(); [vx, vy] = k; } });
  const paso = () => {
    if (!viva) return; requestAnimationFrame(paso);
    if (!dedos.size) { yaw += vx * .12; pit += vy * .12; vx *= .96; vy *= .94; }
    pit = Math.max(-85, Math.min(85, pit)); cam.fov = cam.aspect < 1 ? Math.min(100, fov * 1.15) : fov; cam.rotation.set(-pit * Math.PI / 180, yaw * Math.PI / 180, 0, 'YXZ'); cam.updateProjectionMatrix(); r.render(esc, cam);
  };
  paso(); lienzo.focus({ preventScroll: true });
  cerrarModo = () => { viva = false; ro.disconnect(); m.map?.dispose(); g.dispose(); m.dispose(); r.dispose(); };
  const pone = async (ancho) => {
    const b = await (await fetch(foto(p, ancho))).blob(), im = await createImageBitmap(b, { imageOrientation: 'flipY' }); if (!viva) return;
    const t = new Texture(im); t.flipY = false; t.colorSpace = SRGBColorSpace; t.minFilter = LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; m.map?.dispose(); m.map = t; m.color.set(0xffffff); m.needsUpdate = true; aviso.remove();
  };
  try { await pone(1920); if (viva && r.capabilities.maxTextureSize >= 4096) await pone(3840); }
  catch { if (viva && !m.map) aviso.textContent = 'La panorámica no cargó. Revisa tu conexión y vuelve a abrirla.'; }
}
