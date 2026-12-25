// Baja las fotos de los lugares que se sugieren en la portada -> public/img/inicio/*.webp. Las demás se piden a Wikimedia al abrir cada ficha.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { bajar } from './red.mjs';

mkdirSync('public/img/inicio', { recursive: true });
for (const [k, f] of Object.entries(JSON.parse(readFileSync('.cache/miniaturas.json')))) {
  const s = 'public/img/' + k; if (existsSync(s)) continue;
  const b = await bajar(f.w > 330 ? f.u.replace('{}', 330) : f.o); if (!b) { console.log('falta', k, f.o); continue; }
  writeFileSync(s, await sharp(b).resize(240, 174, { fit: 'cover', position: 'attention' }).webp({ quality: 74 }).toBuffer()); console.log(k);
}
