// Hora de cada lugar. Los husos y el horario de verano los resuelve el navegador.
import { aVector, solReal } from './geo.js';
import { h } from './util.js';

const L = navigator.language?.startsWith('es') ? navigator.language : 'es', F = {};
const formato = (z, o, l = L) => F[z + JSON.stringify(o) + l] ??= new Intl.DateTimeFormat(l, { timeZone: z, ...o });
export const hora = (z, d = new Date()) => formato(z, { hour: 'numeric', minute: '2-digit' }).format(d);
export const dia = (z, d = new Date()) => formato(z, { weekday: 'long' }, 'es').format(d);
// Minutos de adelanto respecto de UTC
export function desfase(z, d = new Date()) {
  const m = /GMT(?:([+-])(\d+):?(\d+)?)?/.exec(formato(z, { timeZoneName: 'longOffset' }, 'en-US').format(d)); return m?.[1] ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +(m[3] || 0)) : 0;
}
export const utc = (m) => m ? `UTC${m < 0 ? '−' : '+'}${Math.floor(Math.abs(m) / 60)}${m % 60 ? ':' + String(Math.abs(m) % 60).padStart(2, '0') : ''}` : 'UTC';
export function diferencia(m) {
  const d = m + new Date().getTimezoneOffset(), a = Math.abs(d), t = Math.floor(a / 60), r = a % 60; if (!d) return 'la misma hora que donde estás';
  return `${[t && `${t} ${t === 1 ? 'hora' : 'horas'}`, r && `${r} min`].filter(Boolean).join(' y ')} ${d > 0 ? 'más' : 'menos'} que donde estás`;
}
export const esDia = (a, o) => aVector(a, o).dot(solReal(new Date())) > -.0145;
export const reloj = (z) => h('time', { 'data-z': z }, hora(z));
setInterval(() => document.querySelectorAll('[data-z]').forEach((e) => { const t = hora(e.dataset.z); if (e.textContent !== t) e.textContent = t; }), 4000);

// Huso de un punto cualquiera; la tabla se descarga la primera vez que hace falta
let tabla; export const zonaDe = async (a, o) => { const { default: f } = await (tabla ??= import('@photostructure/tz-lookup')); return f(a, o); };
