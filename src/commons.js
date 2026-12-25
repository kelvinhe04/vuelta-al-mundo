// Datos de una foto de Wikimedia Commons: direcciones, autor y licencia. Lo usan la página y los programas de tools/.
const limpio = (s) => (s || '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&quot;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const LIBRE = /^(cc|public domain|pd|dominio|gfdl|attribution|fal|no restrictions|copyrighted free|ogl|odbl|kogl|godl|mit)/i;
export const PIDE = { prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiextmetadatafilter: 'Artist|LicenseShortName|Assessments|UsageTerms', iiextmetadatalanguage: 'es' };
export function ficha(i) {
  if (!i) return null; const e = i.extmetadata || {}, lic = limpio(e.LicenseShortName?.value) || limpio(e.UsageTerms?.value), o = i.url.split('?')[0], nom = o.split('/').pop();
  if (!LIBRE.test(lic)) return null;
  const ext = /\.svg$/i.test(nom) ? '.png' : /\.tiff?$/i.test(nom) ? '.jpg' : '';
  return { u: o.replace('/commons/', '/commons/thumb/') + (/\.tiff?$/i.test(nom) ? '/lossy-page1-' : '/') + '{}px-' + nom + ext, o, w: i.width, h: i.height, a: (limpio(e.Artist?.value).replace(/\S+@\S+/g, '').trim() || 'Autor sin identificar').replace(/^(User:|Usuario:)/, '').slice(0, 70), l: lic.replace(/^public domain$/i, 'Dominio público'), p: i.descriptionurl, q: /quality|featured|valued/.test(e.Assessments?.value || '') };
}
const MALA = /map|mapa|karte|logo|flag|bandera|escudo|coat|icon|locat|plan[_ .]|plano|diagram|sello|seal|signature|firma|\bcoa\b|satell|landsat|chart|graph|blason|wappen|portrait|retrato|stamp|coin|billet|poster|cover|symbol|emblem|drawing|engraving|grabado|litho|painting|oleo|sketch|18\d\d|19[0-5]\d|aufriss|grundriss|dibujo/i;
// Foto grande, apaisada y que por su nombre no es un mapa, un retrato ni un escudo
export const sirve = ({ n, i }) => i?.mime === 'image/jpeg' && !MALA.test(n) && i.width >= 1000 && i.height / i.width < 1.45 && i.width / i.height < 3.2;
const llano = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), COMUN = /^(parque|nacional|national|park|isla|island|playa|beach|castillo|castle|templo|temple|museo|museum|palacio|palace|catedral|cathedral|ciudad|city|iglesia|church|mezquita|mosque|lago|lake|fuerte|fort)$/;
async function deArticulo(idioma, titulo) {
  const r = await fetch(`https://${idioma}.wikipedia.org/w/api.php?` + new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, origin: '*', generator: 'images', gimlimit: 50, redirects: 1, titles: titulo, ...PIDE }));
  return ((await r.json()).query?.pages || []).map((p) => ({ n: p.title.replace(/^[^:]+:/, ''), i: p.imageinfo?.[0] }));
}
// Al abrir un lugar busca las demás fotos de su artículo; se queda con las grandes y apaisadas, primero las que lo nombran
export async function masFotos(x) {
  const l = [...x.wt ? await deArticulo('es', x.wt) : [], ...x.en ? await deArticulo('en', x.en) : []], pal = llano(`${x.n} ${x.wt || ''} ${x.en || ''}`).split(/[^a-z0-9]+/).filter((p) => p.length > 3 && !COMUN.test(p)), ya = new Set((x.f || []).map((f) => f.o));
  const nota = ({ n, f }) => pal.filter((p) => llano(n).includes(p)).length * 2 + (/panoram|aerial|view|vista|general/i.test(n) ? 1 : 0) + (f.q ? 1 : 0);
  return l.filter(sirve).map(({ n, i }) => ({ n, f: ficha(i) })).filter(({ f }) => f && !ya.has(f.o) && ya.add(f.o)).sort((a, b) => nota(b) - nota(a)).map(({ f }) => f);
}
