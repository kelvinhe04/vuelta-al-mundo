// Lista de panorámicas esféricas de Wikimedia Commons con su lugar, autor y licencia -> .cache/esferas.json
import { writeFileSync } from 'node:fs';
import { api } from './red.mjs';
const limpio = (s) => (s || '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&quot;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const out = []; let sigue = {}, n = 0;
while (sigue && n++ < 130) {
  const d = await api('commons.wikimedia.org', { action: 'query', generator: 'search', gsrsearch: 'deepcat:"360° panoramas with equirectangular projection" filetype:bitmap', gsrnamespace: 6, gsrlimit: 50, prop: 'imageinfo|coordinates', colimit: 'max', iiprop: 'url|size|mime|extmetadata', iiextmetadatafilter: 'Artist|LicenseShortName|Assessments', ...sigue });
  for (const p of d.query?.pages || []) {
    const i = p.imageinfo?.[0], c = p.coordinates?.[0]; if (!i || !c || i.mime !== 'image/jpeg' || i.width < 3800 || Math.abs(i.width / i.height - 2) > .02) continue;
    const u = i.url.split('?')[0], nom = u.split('/').pop(), e = i.extmetadata || {};
    out.push({ n: p.title.slice(5), c: [c.lat, c.lon], u: u.replace('/commons/', '/commons/thumb/') + '/{}px-' + nom, o: u, w: i.width, a: (limpio(e.Artist?.value) || 'Autor sin identificar').slice(0, 70), l: limpio(e.LicenseShortName?.value).replace('Public domain', 'Dominio público'), p: i.descriptionurl, q: /quality|featured|valued/.test(e.Assessments?.value || '') ? 1 : 0 });
  }
  if (n % 10 === 0) { console.log(n, out.length); writeFileSync('.cache/esferas.json', JSON.stringify(out)); }
  sigue = d.continue;
}
writeFileSync('.cache/esferas.json', JSON.stringify(out)); console.log('fin', n, out.length);
