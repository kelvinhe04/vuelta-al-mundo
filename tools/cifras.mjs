// Población, economía y esperanza de vida con el mismo año para todos (Banco Mundial, CC BY 4.0) -> datos/cifras.json
// La superficie sigue saliendo de Wikidata: la del Banco Mundial suma aguas territoriales en algunos países.
import { readFileSync, writeFileSync } from 'node:fs';
import { AGENTE } from './red.mjs';
const { paises } = JSON.parse(readFileSync('public/datos/indice.json')), ids = new Set(paises.map((p) => p.id)), out = {};
await Promise.all(Object.entries({ pob: 'SP.POP.TOTL', pib: 'NY.GDP.MKTP.CD', vida: 'SP.DYN.LE00.IN' }).map(async ([k, ind]) => {
  const r = await fetch(`https://api.worldbank.org/v2/country/all/indicator/${ind}?format=json&mrnev=1&per_page=400`, { headers: { 'User-Agent': AGENTE } }), [, filas] = await r.json();
  for (const x of filas) if (ids.has(x.country.id) && +x.date >= 2018) (out[x.country.id] ??= {})[k] = [k === 'vida' ? +x.value.toFixed(1) : Math.round(x.value), +x.date];
}));
writeFileSync('datos/cifras.json', `{\n${Object.keys(out).sort().map((c) => `  "${c}": ${JSON.stringify(out[c])}`).join(',\n')}\n}\n`);
console.log(Object.keys(out).length, 'países con cifras');
