// Programas GLSL: atmósfera por dispersión simple, superficie, estrellas y fronteras.

const ATMOSFERA = /* glsl */`
precision highp float;
uniform vec3 uCam, uSol;
uniform float uEspesor, uExpo;
const vec3 BR0 = vec3(36.97, 86.38, 210.9);           // Rayleigh, por radio terrestre
const vec3 OZ0 = vec3(7.8, 22.5, 1.0);                // ozono repartido como el aire
const float BM0 = 25.5;
const float SOL = 21.0;

float chapman(float X, float h, float c) {
  float s = sqrt(X + h);
  if (c >= 0.0) return s / (s * c + 1.0) * exp(-h);
  float x0 = sqrt(max(0.0, 1.0 - c * c)) * (X + h);
  return 2.0 * sqrt(x0) * exp(min(X - x0, 40.0)) - s / (1.0 - s * c) * exp(-h);
}
vec3 haciaSol(float h, float c) {
  float HR = 8.0 / 6371.0 * uEspesor, HM = 1.2 / 6371.0 * uEspesor;
  float r = HR * chapman(1.0 / HR, h / HR, c), m = HM * chapman(1.0 / HM, h / HM, c);
  return (BR0 + OZ0) / uEspesor * r + BM0 * 1.1 / uEspesor * m;
}
vec2 esfera(vec3 o, vec3 d, float R) {
  float b = dot(o, d), q = b * b - dot(o, o) + R * R;
  if (q < 0.0) return vec2(1e9, -1e9);
  q = sqrt(q); return vec2(-b - q, -b + q);
}
vec3 dispersion(vec3 o, vec3 d, float t0, float t1, float sesgo, out vec3 T) {
  float HR = 8.0 / 6371.0 * uEspesor, HM = 1.2 / 6371.0 * uEspesor;
  vec3 br = BR0 / uEspesor, er = (BR0 + OZ0) / uEspesor; float bm = BM0 / uEspesor;
  vec2 od = vec2(0.0); vec3 sr = vec3(0.0), sm = vec3(0.0);
  float ant = 0.0;
  for (int i = 1; i <= PASOS; i++) {
    float s = float(i) / float(PASOS);
    // sesgo > 0: muestras juntas al final (suelo visto desde el espacio); < 0: juntas al inicio
    float u = sesgo > 0.0 ? 1.0 - pow(max(1.0 - s, 1e-6), sesgo) : pow(s, -sesgo);
    float dt = (u - ant) * (t1 - t0);
    vec3 p = o + d * (t0 + (u + ant) * 0.5 * (t1 - t0)); ant = u;
    float r = length(p), h = max(r - 1.0, 0.0), c = dot(p, uSol) / r;
    vec2 q = vec2(exp(-h / HR), exp(-h / HM)) * dt;
    od += q * 0.5;
    vec3 a = exp(-min(haciaSol(h, c) + er * od.x + bm * 1.1 * od.y, 60.0));
    od += q * 0.5;
    sr += a * q.x; sm += a * q.y;
  }
  T = exp(-(er * od.x + bm * 1.1 * od.y));
  float mu = dot(d, uSol), g = 0.78;
  float pr = 0.0597 * (1.0 + mu * mu), pm = 0.1194 * (1.0 - g * g) / (2.0 + g * g) * (1.0 + mu * mu) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
  return SOL * (sr * br * pr * 1.25 + sm * bm * pm);
}
vec3 pelicula(vec3 x) {
  x = max(x, 0.0);
  x = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  return mix(x * 12.92, 1.055 * pow(x, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, x));
}
`;

export const superficieV = /* glsl */`
attribute vec2 ll;
uniform vec3 uCentro;
varying vec2 vUv, vLL; varying vec3 vP, vN;
void main() {
  vUv = uv; vLL = ll; vN = normal; vP = position + uCentro;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const superficieF = /* glsl */`
#define PASOS 6
${ATMOSFERA}
uniform sampler2D uDia, uNoche, uDatos, uNubes, uA, uB, uMasc, uSobre;
uniform vec4 uTA, uTB, uCaja, uCajaS;   // escala y origen de cada imagen; caja de las máscaras
uniform float uMezcla, uDetalle, uTiene, uNube, uGiroNubes, uCerca, uMar, uFoco, uSobreF, uRelieve;
varying vec2 vUv, vLL; varying vec3 vP, vN;

vec2 enCaja(vec4 c) { return vec2(fract(vLL.x - c.x) * c.z, (c.y - vLL.y) * c.w); }
vec2 uvNube(vec3 p, vec2 base) {
  vec3 a = normalize(p), b = normalize(vP);
  float dl = atan(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z);
  return vec2(base.x + dl / 6.2831853 + uGiroNubes, base.y + (asin(clamp(a.y, -1.0, 1.0)) - asin(clamp(b.y, -1.0, 1.0))) / 3.14159265);
}
void main() {
  vec2 uv = vLL, gx = dFdx(uv), gy = dFdy(uv);
  vec3 up = normalize(vP), E = normalize(vec3(up.z, 0.0, -up.x)), N = cross(up, E);
  vec3 datos = texture2D(uDatos, uv).rgb;
  float agua = datos.b;
  vec3 base = texture2D(uDia, uv).rgb;
  // el fondo marino de la NASA es muy saturado: se oscurece hacia azul profundo
  base = mix(base, mix(vec3(0.004, 0.016, 0.047), base * vec3(0.55, 0.8, 0.85), 0.55), agua);
  vec3 suelo = base;
  if (uDetalle > 0.0 && uTiene > 0.5) {
    vec3 t = texture2D(uA, vUv * uTA.xy + uTA.zw).rgb;
    if (uMezcla < 1.0) t = mix(texture2D(uB, vUv * uTB.xy + uTB.zw).rgb, t, uMezcla);
    t = mix(t, base * 1.15, agua * uMar);
    t = mix(t, pow(t, vec3(0.74)) * 0.86, uCerca); // de cerca se aclaran las sombras que ya trae la foto
    suelo = mix(base, t, uDetalle);
  }
  // normal: relieve global de lejos, terreno real de cerca
  vec2 pn = (datos.rg * 2.0 - 1.0) * (1.0 - agua);
  vec3 nLejos = normalize(up + (E * pn.x + N * pn.y) * 0.75);
  vec3 n = normalize(mix(nLejos, normalize(vN), uRelieve));
  float c = dot(up, uSol), nl = max(dot(n, uSol), 0.0);
  vec3 tSol = exp(-min(haciaSol(0.0, c), 60.0));
  vec3 rayo = vP - uCam; float dist = length(rayo); vec3 d = rayo / dist;

  // nubes sobre la misma superficie, desplazadas por la perspectiva
  float nube = 0.0, sombra = 0.0; vec3 luzNube = vec3(0.0);
  if (uNube > 0.01) {
    float hc = 0.0016;
    vec2 q = esfera(uCam, d, 1.0 + hc);
    vec2 un = uvNube(uCam + d * q.x, uv);
    nube = textureGrad(uNubes, un, gx, gy).r;
    vec2 paso = vec2(dot(uSol, E), dot(uSol, N)) / max(c, 0.25);
    float dens = textureGrad(uNubes, un + paso * vec2(0.00035, 0.0007), gx, gy).r;
    sombra = textureGrad(uNubes, vec2(uv.x + uGiroNubes, uv.y) + paso * vec2(hc / 6.2831853, hc / 3.14159265), gx, gy).r;
    nube = smoothstep(0.08, 0.95, nube) * uNube;
    sombra = smoothstep(0.1, 0.9, sombra) * uNube;
    vec3 ts = exp(-min(haciaSol(0.0018, c), 60.0));
    luzNube = SOL * 0.30 * (ts * max(c + 0.04, 0.0) * clamp(1.0 + (nube - dens) * 1.6, 0.45, 1.5) + vec3(0.10, 0.13, 0.19) * smoothstep(-0.12, 0.35, c));
  }
  vec3 cielo = vec3(0.13, 0.19, 0.30) * smoothstep(-0.14, 0.4, c);
  vec3 lit = SOL * 0.318 * (tSol * nl * (1.0 - 0.62 * sombra) + cielo);
  // muy cerca, la foto ya trae sus propias sombras: se aplana la luz
  float plano = max(dot(up, uSol), 0.0);
  lit = mix(lit, SOL * 0.318 * mix(vec3(0.82), tSol * (0.55 + 0.45 * nl / max(plano, 0.2)), 0.6) * smoothstep(-0.05, 0.3, c), uCerca);
  vec3 col = suelo * lit;

  // brillo del Sol en el mar
  vec3 h = normalize(uSol - d);
  float esp = pow(max(dot(up, h), 0.0), 170.0) * 0.17 + pow(max(dot(up, h), 0.0), 26.0) * 0.03;
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(up, -d), 0.0), 5.0);
  col += agua * tSol * SOL * (esp * 0.10 + fres * 0.012) * (1.0 - sombra) * step(0.0, c) * (1.0 - uCerca) * (1.0 - uFoco);

  // luces de las ciudades
  float noche = 1.0 - smoothstep(-0.16, 0.03, c);
  vec3 luces = texture2D(uNoche, uv).rgb; luces = max(luces - vec3(0.012, 0.012, 0.030), 0.0);
  // de cerca la mancha de luz de una ciudad taparía todo: se apaga y queda la foto a la luz de la luna
  float lejos = 1.0 - uCerca;
  col += (luces * vec3(1.35, 1.0, 0.62) * 15.0 * lejos * lejos + mix(base * vec3(0.03, 0.05, 0.10), suelo * vec3(0.55, 0.72, 1.05), uDetalle * uDetalle)) * noche;

  col = mix(col, luzNube, nube * 0.96);

  // aire entre la cámara y el suelo
  float RA = 1.0 + 0.0135 * uEspesor;
  vec2 q = esfera(uCam, d, RA);
  float t0 = max(q.x, 0.0); vec3 T;
  vec3 aire = dispersion(uCam, d, t0, dist, dot(uCam, uCam) > RA * RA ? 2.2 : 1.0, T);
  col = col * mix(vec3(1.0), T, mix(0.8, 0.9, uCerca)) + aire * mix(0.62, 0.55, uCerca);

  // país elegido y país bajo el cursor
  float dentro = 0.0, linea = 0.0;
  if (uFoco > 0.0) {
    vec2 m = enCaja(uCaja);
    vec3 k = m.x < 1.0 && m.y > 0.0 && m.y < 1.0 ? texture2D(uMasc, m).rgb : vec3(0.0);
    dentro = k.r; linea = k.g;
    float g = dot(col, vec3(0.3, 0.6, 0.1));
    col = mix(col * (1.0 + uFoco * dentro * (0.2 + 0.75 * (1.0 - uDetalle))), mix(vec3(g), col, 0.55) * mix(0.62, 0.42, uDetalle), uFoco * (1.0 - dentro) * (1.0 - 0.6 * noche));
  }
  col = pelicula(col * uExpo);
  col = mix(col, vec3(0.93, 0.97, 1.0), linea * uFoco * 0.9);
  if (uSobreF > 0.0) {
    vec2 m = enCaja(uCajaS);
    vec3 k = m.x < 1.0 && m.y > 0.0 && m.y < 1.0 ? texture2D(uSobre, m).rgb : vec3(0.0);
    col = mix(col, vec3(1.0), (k.r * 0.13 + k.g * 0.75) * uSobreF);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export const cieloV = /* glsl */`
varying vec3 vP;
void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export const cieloF = /* glsl */`
#define PASOS 14
${ATMOSFERA}
varying vec3 vP;
void main() {
  vec3 d = normalize(vP - uCam);
  float RA = 1.0 + 0.0135 * uEspesor;
  vec2 q = esfera(uCam, d, RA);
  if (q.y < 0.0) discard;
  vec2 g = esfera(uCam, d, 0.9985);
  float t0 = max(q.x, 0.0), t1 = g.x > 0.0 && g.x < 1e8 ? g.x : q.y;
  vec3 T;
  bool dentro = dot(uCam, uCam) < RA * RA;
  vec3 c = dispersion(uCam, d, t0, t1, dentro ? -1.8 : 1.0, T);
  float mu = dot(d, uSol);
  if (g.x > 1e8 || g.y < 0.0) c += T * (smoothstep(0.99996, 0.99998, mu) * 60.0 + pow(max(mu, 0.0), 1800.0) * 1.4);
  float opaco = 1.0 - dot(T, vec3(0.3, 0.5, 0.2));
  gl_FragColor = vec4(pelicula(c * uExpo * 1.7), clamp(max(opaco, dentro ? smoothstep(0.02, 0.35, dot(c, vec3(0.33))) : 0.0), 0.0, 1.0));
}`;

export const estrellasV = /* glsl */`
attribute float mag, bv;
uniform float uPx, uBrillo;
varying vec3 vC; varying float vA;
void main() {
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
  float f = pow(2.512, -mag * 0.62);
  gl_PointSize = clamp(uPx * (2.3 + f * 3.4), 2.0, 9.0 * uPx);
  vA = clamp(f * 3.4 + 0.4, 0.0, 1.0) * uBrillo;
  vC = mix(mix(vec3(0.66, 0.77, 1.0), vec3(1.0, 0.98, 0.95), smoothstep(-0.2, 0.5, bv)), vec3(1.0, 0.76, 0.52), smoothstep(0.6, 1.7, bv));
}`;
export const estrellasF = /* glsl */`
precision highp float;
varying vec3 vC; varying float vA;
void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC, vA * exp(-r * r * 2.4)); }`;

export const viaV = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
export const viaF = /* glsl */`
precision highp float;
uniform sampler2D uT; uniform float uBrillo; varying vec2 vUv;
void main() { vec3 c = texture2D(uT, vUv).rgb; gl_FragColor = vec4(c * uBrillo * 1.7, 1.0); }`;

export const fronteraV = /* glsl */`
uniform vec3 uCam; varying float vV;
void main() {
  vec3 n = normalize(position); vV = smoothstep(0.0, 0.12, dot(n, normalize(uCam - position)));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
export const fronteraF = /* glsl */`
precision highp float;
uniform float uAlfa; varying float vV;
void main() { if (vV <= 0.0) discard; gl_FragColor = vec4(0.92, 0.96, 1.0, uAlfa * vV); }`;
