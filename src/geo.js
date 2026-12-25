// Conversión entre latitud/longitud y el espacio de la escena. El radio de la Tierra vale 1.
import { Vector3 } from 'three';

export const KM = 1 / 6371;
export const RAD = Math.PI / 180;

export function aVector(lat, lon, r = 1, v = new Vector3()) {
  const a = lat * RAD, o = lon * RAD, c = Math.cos(a);
  return v.set(c * Math.cos(o) * r, Math.sin(a) * r, -c * Math.sin(o) * r);
}
export function aLatLon(v) {
  const r = v.length();
  return { lat: Math.asin(v.y / r) / RAD, lon: Math.atan2(-v.z, v.x) / RAD };
}
export const este = (lon, v = new Vector3()) => v.set(-Math.sin(lon * RAD), 0, -Math.cos(lon * RAD));
export const norte = (lat, lon, v = new Vector3()) => v.set(-Math.sin(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD), Math.sin(lat * RAD) * Math.sin(lon * RAD));
export const giro = (d) => ((d + 540) % 360 + 360) % 360 - 180;
export const angulo = (a, b, c, d) => { const s = Math.sin((c - a) * RAD / 2), t = Math.sin(giro(d - b) * RAD / 2); return 2 * Math.asin(Math.min(1, Math.sqrt(s * s + Math.cos(a * RAD) * Math.cos(c * RAD) * t * t))); };
export const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mezcla = (a, b, t) => a + (b - a) * t;

// Dirección real del Sol para una fecha (precisión de una fracción de grado)
export function solReal(f = new Date(), v) {
  const d = f / 864e5 - 10957.5, g = (357.529 + .98560028 * d) * RAD, q = 280.459 + .98564736 * d;
  const l = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, e = (23.439 - 3.6e-7 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / RAD, de = Math.asin(Math.sin(e) * Math.sin(l)) / RAD;
  return aVector(de, giro(ra - sideral(f)), 1, v);
}
export const sideral = (f = new Date()) => (280.46061837 + 360.98564736629 * (f / 864e5 - 10957.5)) % 360;
