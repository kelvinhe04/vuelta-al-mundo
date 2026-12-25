// Genera las texturas del globo lejano a partir de los originales de la NASA, Natural Earth y AWS Terrain Tiles.
import sharp from 'sharp';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';

const O = 'originales/', S = 'public/texturas/';
mkdirSync(S, { recursive: true });
sharp.cache(false);
const grande = (b) => sharp(b, { limitInputPixels: false });

// Día y noche: dos mitades de 4096 x 4096
async function mitades(nombre, calidad) {
  const base = await sharp({ create: { width: 8192, height: 4096, channels: 3, background: '#000' } })
    .composite([{ input: `${O}${nombre}_o.jpg`, left: 0, top: 0 }, { input: `${O}${nombre}_e.jpg`, left: 4096, top: 0 }]).png({ compressionLevel: 1 }).toBuffer();
  await grande(base).webp({ quality: calidad }).toFile(`${S}${nombre}-8k.webp`);
  await grande(base).resize(4096, 2048).webp({ quality: calidad }).toFile(`${S}${nombre}-4k.webp`);
  await grande(base).resize(2048, 1024).webp({ quality: 74 }).toFile(`${S}${nombre}-2k.webp`);
}

// Máscara de agua: tierra firme menos lagos, dibujada desde Natural Earth
function trazos(archivo, W, H, filtro = () => true) {
  const g = JSON.parse(readFileSync(O + archivo));
  let d = '';
  for (const f of g.features) {
    if (!filtro(f)) continue;
    const ps = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const p of ps) for (const a of p) d += 'M' + a.map(([x, y]) => `${((x + 180) / 360 * W).toFixed(1)} ${((90 - y) / 180 * H).toFixed(1)}`).join('L') + 'Z';
  }
  return d;
}

// Relieve: mosaico Terrarium de nivel 5 pasado a proyección equirrectangular
async function relieve(W, H) {
  const z = 5, n = 1 << z, T = 256, M = n * T, alt = new Float32Array(M * M);
  const cache = `${O}relieve-z5.f32`;
  if (existsSync(cache)) alt.set(new Float32Array(new Uint8Array(readFileSync(cache)).buffer));
  else {
    const cola = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) cola.push([x, y]);
    await Promise.all(Array.from({ length: 32 }, async () => {
      for (let c; (c = cola.pop());) {
        const [x, y] = c;
        let r;
        for (let i = 0; i < 4 && !r?.ok; i++) r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`).catch(() => null);
        const { data, info } = await sharp(Buffer.from(await r.arrayBuffer())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
          const k = (j * T + i) * info.channels;
          alt[(y * T + j) * M + x * T + i] = data[k] * 256 + data[k + 1] + data[k + 2] / 256 - 32768;
        }
      }
    }));
    writeFileSync(cache, Buffer.from(alt.buffer));
  }
  const e = new Float32Array(W * H);
  for (let j = 0; j < H; j++) {
    const lat = Math.max(-85, Math.min(85, 90 - (j + .5) / H * 180)) * Math.PI / 180;
    const v = (1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2 * M - .5, y0 = Math.max(0, Math.min(M - 2, Math.floor(v))), fy = v - y0;
    for (let i = 0; i < W; i++) {
      const u = (i + .5) / W * M - .5, x0 = Math.floor(u), fx = u - x0, a = (x0 + M) % M, b = (x0 + 1) % M;
      e[j * W + i] = (alt[y0 * M + a] * (1 - fx) + alt[y0 * M + b] * fx) * (1 - fy) + (alt[(y0 + 1) * M + a] * (1 - fx) + alt[(y0 + 1) * M + b] * fx) * fy;
    }
  }
  return e;
}

async function mapaDatos() {
  const W = 4096, H = 2048;
  const svg = (d, c) => `<path d="${d}" fill="${c}" fill-rule="evenodd"/>`;
  const agua = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#fff"/>${svg(trazos('ne_10m_land.geojson', W, H), '#000')}${svg(trazos('ne_10m_lakes.geojson', W, H, (f) => f.properties.scalerank <= 6), '#fff')}</svg>`), { unlimited: true })
    .removeAlpha().extractChannel(0).raw().toBuffer();
  const e = await relieve(W, H), out = Buffer.alloc(W * H * 3);
  for (let j = 0; j < H; j++) {
    const lat = (90 - (j + .5) / H * 180) * Math.PI / 180, dy = Math.PI * 6371000 / H, dx = Math.max(.08, Math.cos(lat)) * 2 * Math.PI * 6371000 / W;
    for (let i = 0; i < W; i++) {
      const k = j * W + i, tierra = (1 - agua[k] / 255) * Math.min(1, Math.max(0, (83 - Math.abs(lat) * 180 / Math.PI) / 4)), h = (x, y) => Math.max(0, e[Math.min(H - 1, Math.max(0, y)) * W + (x + W) % W]);
      // pendiente exagerada para que las cordilleras se lean desde el espacio
      const nx = -(h(i + 1, j) - h(i - 1, j)) / (2 * dx) * 9 * tierra, ny = (h(i, j + 1) - h(i, j - 1)) / (2 * dy) * 9 * tierra, l = Math.hypot(nx, ny, 1);
      out[k * 3] = Math.round((nx / l * .5 + .5) * 255); out[k * 3 + 1] = Math.round((ny / l * .5 + .5) * 255); out[k * 3 + 2] = agua[k];
    }
  }
  const im = sharp(out, { raw: { width: W, height: H, channels: 3 } });
  await im.clone().jpeg({ quality: 88, chromaSubsampling: '4:4:4', mozjpeg: true }).toFile(`${S}datos-4k.jpg`);
  await im.clone().resize(2048, 1024).jpeg({ quality: 86, chromaSubsampling: '4:4:4', mozjpeg: true }).toFile(`${S}datos-2k.jpg`);
}

async function nubes() {
  const b = `${O}Solarsystemscope_texture_8k_earth_clouds.jpg`;
  await grande(b).greyscale().webp({ quality: 72 }).toFile(`${S}nubes-8k.webp`);
  await grande(b).greyscale().resize(4096, 2048).webp({ quality: 72 }).toFile(`${S}nubes-4k.webp`);
  await grande(b).greyscale().resize(2048, 1024).webp({ quality: 70 }).toFile(`${S}nubes-2k.webp`);
await via();
}

// La Vía Láctea original es casi negra y trae estrellas sueltas: la mediana las quita, y una curva suave aclara lo demás
async function via() {
  const W = 2048, H = 1024, { data } = await grande(`${O}Solarsystemscope_texture_8k_stars_milky_way.jpg`).resize(8192, 4096).removeAlpha().raw().toBuffer({ resolveWithObject: true }), v = new Float32Array(W * H * 3), q = new Uint8Array(16);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { for (let k = 0; k < 16; k++) q[k] = data[((y * 4 + (k >> 2)) * 8192 + x * 4 + (k & 3)) * 3 + c]; q.sort(); v[(y * W + x) * 3 + c] = (q[5] + q[6] + q[7] + q[8] + q[9]) / 5; }
  const pasa = (a, dx, dy) => { const b = new Float32Array(a.length), w = [.4, .24, .06]; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let i = -2; i <= 2; i++) s += w[Math.abs(i)] * a[(Math.min(H - 1, Math.max(0, y + i * dy)) * W + (x + i * dx + W) % W) * 3 + c]; b[(y * W + x) * 3 + c] = s; } return b; };
  const s = pasa(pasa(pasa(pasa(v, 1, 0), 0, 1), 1, 0), 0, 1), o = Buffer.alloc(s.length);
  for (let i = 0; i < s.length; i++) o[i] = Math.min(255, Math.max(0, 105 * (1 - Math.exp(-s[i] / 13)) + ((i * 2654435761 >>> 24) / 255 - .5)));
  await sharp(o, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 80 }).toFile(`${S}via-lactea.webp`);
}

function estrellas() {
  // x, y, z (ecuatorial), magnitud y color B-V de cada estrella visible a simple vista
  const g = JSON.parse(readFileSync(O + 'estrellas.json')), v = [];
  for (const f of g.features) {
    const [ra, de] = f.geometry.coordinates.map((a) => a * Math.PI / 180);
    v.push(Math.cos(de) * Math.cos(ra), Math.sin(de), -Math.cos(de) * Math.sin(ra), f.properties.mag, parseFloat(f.properties.bv) || .6);
  }
  writeFileSync(`${S}estrellas.bin`, Buffer.from(new Float32Array(v).buffer));
}

// node tools/texturas.mjs [mitades|datos|nubes|via|estrellas] para rehacer solo una parte
const cual = process.argv[2], toca = (n) => !cual || cual === n;
await Promise.all([toca('mitades') && mitades('dia', 82), toca('mitades') && mitades('noche', 78), toca('datos') && mapaDatos(), toca('nubes') && nubes(), cual === 'via' && via(), toca('estrellas') && estrellas()]);
