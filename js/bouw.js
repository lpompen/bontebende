// Beeldkist van Bonte Bende: structuren, vormen, omgeving, effecten en beweging. Alles in code, geen plaatjes.
// Geen import van three.js: elke functie krijgt THREE mee. Alleen beeld, nooit spelregels.
/**
 * BEELDGIDS: hier moet elk speelveld aan voldoen. Voorbeeld: js/minigames/duwplateau.js.
 *
 * [ ] 1. Thema. Eigen lucht, licht en mist: `const thema = zetThema(THREE, scene, {...})`, in weg(): `thema.weg()`.
 *        Kies per veld een ander moment en andere kleuren (ochtend, avond, nacht, binnen).
 * [ ] 2. Vloer. Nooit een egale kleur: een laag uit LAGEN met kleur én kleur2 (`Bouwer.voeg(..., { laag, maat })`),
 *        plus een randafwerking met eigen vorm (stenen, balken, buis) en iets dat eronder te zien is.
 * [ ] 3. Lagen tot de horizon: veld, rand, tussengebied (x tot ±14, z van -6 tot -14), `maakGrond` of `maakWater`,
 *        en `maakHorizon`. De spelcamera ziet de lucht niet; de uitlegkaart en het aftellen wel (openingsshot).
 * [ ] 4. Minstens vijf soorten decorstukken (`stukken`, `vormen`), in groepjes van ongelijke grootte; niet op een rij.
 *        Achter het veld laag blijven: op een telefoon is bij z = -10 nog 1,8 m hoogte in beeld.
 * [ ] 5. Minstens drie dingen die bewegen zonder dat er gespeeld wordt: `wind` (blad, vlaggen), `wind` < 0 (publiek
 *        hupt), `maakWater`, `stroom`, of een groep die je in zet() met klok.tijd.value beweegt (niet met staat.t).
 * [ ] 6. Effect bij elke gebeurtenis: `maakEffecten` met stof, plons, vonken, sterren, confetti. Vergelijk in zet() met de
 *        vorige staat; zet() komt soms twee keer met dezelfde staat.
 * [ ] 7. Figuren leven: lopen, springen, landen, ademen en knipperen gaat vanzelf (scherm.js roept leefAlles aan).
 *        Alleen stemming zet je zelf: `stand(figuur, 'duw' | 'juich' | 'baal' | 'val' | '')`.
 * [ ] 8. Leesbaar in één oogopslag op 844x390: het speelvlak is het lichtste, rustigste vlak; `spelerRing` onder elk
 *        figuur; gevaar krijgt een kleur die verder nergens voorkomt. Detail hoort in rand en decor.
 * [ ] 9. Zuinig: stilstaand decor in één Bouwer (1 tekenopdracht) en één voor dubbelzijdig blad; herhaling met `strooi`.
 *        Binnen BUDGET (js/config.js); geen grote doorzichtige vlakken over elkaar.
 * [ ] 10. Opruimen: weg() = `thema.weg(); ruimOp(groep);`. Gedeelde materialen en structuren blijven vanzelf bewaard.
 */
const { sin, cos, abs, min, max, floor, hypot, round, sqrt, PI } = Math;
export const klem = (v, a = 0, b = 1) => min(b, max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const glad = (a, b, v) => { const t = klem((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Gedeelde klok voor alle shaders; js/scherm.js zet hem elk beeld. tijd in seconden, hoogte = beeldpunten per meter op 1 m.
export const klok = { tijd: { value: 0 }, hoogte: { value: 800 } };

// ---------------------------------------------------------------- toeval en ruis
export function toeval(zaad) {
  let a = zaad >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(x, y) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Vloeiende ruis 0..1.
export function ruis(x, y) {
  const xi = floor(x), yi = floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return mix(mix(hash(xi, yi), hash(xi + 1, yi), u), mix(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
const ruis3 = (x, y, z) => (ruis(x + 7.1, y + z * 0.7) + ruis(y + 3.3, z + x * 0.7) + ruis(z + 9.7, x + y * 0.7)) / 3;
// Scherpe ruggen, voor bergen en rotsen.
const kam = (x, y, okt = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < okt; i++) { const r = 1 - abs(2 * ruis(x * f + i * 13, y * f + i * 7) - 1); s += a * r * r; a /= 2; f *= 2; } return s; };

// ---------------------------------------------------------------- structuren
// Alle structuren zitten als lagen in één textuur. Per beeldpunt: reliëf (x, y), masker (kleur -> kleur2) en helderheid.
// Zo kan één materiaal alles tekenen en passen honderden onderdelen in één tekenopdracht.
const N = 256, W = N - 1;
// naam: [meters per herhaling, sterkte van het reliëf]
export const LAGEN = Object.freeze({
  glad: [1, 0.15], ruis: [1.5, 0.5], gras: [1.8, 0.8], zand: [2.2, 0.7], steen: [2.2, 1], rots: [3.4, 1.1], hout: [1.5, 0.8], schors: [0.8, 1],
  stof: [0.28, 0.5], metaal: [0.9, 0.7], tegels: [2, 0.8], strepen: [0.5, 0.2], stippen: [0.5, 0.15], veren: [0.42, 0.9], mos: [0.55, 1.2], barst: [1.2, 0.9],
  vezel: [0.45, 0.8], blad: [1, 0.6],
});
const NAMEN = Object.keys(LAGEN);

function tekenLagen() {
  const veld = (fn) => { const f = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f[y * N + x] = fn(x / N, y / N, x, y); return f; };
  const golf = (x, y, p) => {          // gradiëntruis, naadloos met periode p
    const xi = floor(x), yi = floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const d = (i, j) => { const a = hash((xi + i) % p + p * 101, (yi + j) % p) * 2 * PI; return cos(a) * (fx - i) + sin(a) * (fy - j); };
    return mix(mix(d(0, 0), d(1, 0), u), mix(d(0, 1), d(1, 1), u), v);
  };
  // Drie grondvelden; de lagen lezen ze verschoven en vergroot, dat scheelt veel rekentijd.
  const F = veld((u, v) => { let q = 0.5, a = 0.75; for (const p of [4, 8, 16, 32]) { q += a * golf(u * p, v * p, p); a /= 2; } return klem(q); });
  const K = veld((u, v) => { let q = 0, a = 0.6; for (const p of [4, 8, 16]) { q += a * (1 - min(1, 3 * abs(golf(u * p, v * p, p)))); a *= 0.55; } return klem(q); });
  const C = veld((u, v) => { const x = u + golf(u * 9, v * 9, 9) * 0.03, d = (p) => abs(golf((x + 1) * p, (v + 1) * p, p)); return max(glad(0.055, 0.012, d(4)), glad(0.045, 0.01, d(8)) * 0.75 * glad(0.35, 0.6, golf(u * 3, v * 3, 3) + 0.5)); });   // dunne barsten
  const G = veld((u, v, x, y) => klem(0.5 + golf(u * 64, v * 64, 64) * 0.9 + (hash(x, y) - 0.5) * 0.35));
  const op = (f, x, y) => f[(floor(y) & W) * N + (floor(x) & W)];
  const cellen = (g, zaad) => (x, y) => {   // dichtstbijzijnde twee punten van een verschoven raster
    const s = N / g, cx = floor(x / s), cy = floor(y / s); let a = 9, b = 9, id = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const gx = (cx + i + g) % g, gy = (cy + j + g) % g, d = hypot(cx + i + 0.2 + 0.6 * hash(gx + zaad, gy) - x / s, cy + j + 0.2 + 0.6 * hash(gx, gy + zaad) - y / s);
      if (d < a) { b = a; a = d; id = hash(gx + 5, gy + zaad); } else if (d < b) b = d;
    }
    return [a, b, id];
  };
  const keien = cellen(5, 3);
  const rand = (v, s, d) => { const q = ((v % s) + s) % s; return min(q, s - q) < d ? 1 - min(q, s - q) / d : 0; };   // 1 op de rand van elk vak

  // Elke laag: (x, y) -> [hoogte, masker, helderheid]; helderheid 1 = de kleur zelf.
  const laag = {
    glad: (x, y) => [op(F, x, y) * 0.15, 0, 0.97 + op(G, x, y) * 0.06],
    ruis: (x, y) => [op(F, x, y) * 0.7 + op(G, x, y) * 0.3, op(F, x + 90, y + 40), 0.82 + op(F, x * 2, y * 2) * 0.22 + op(G, x, y) * 0.12],
    zand: (x, y) => { const g = sin((y / N) * 2 * PI * 7 + op(F, x, y) * 9), k = op(G, x, y); return [g * 0.3 + 0.35 + k * 0.3, glad(0.2, 1, g) * 0.5 + op(F, x, y) * 0.4, 0.86 + g * 0.06 + k * 0.2]; },
    steen: (x, y) => { const [a, b, id] = keien(x + op(F, x * 2, y * 2) * 9, y + op(F, x * 2 + 99, y * 2) * 9), r = glad(0.03, 0.2, b - a); return [r * (0.8 + id * 0.2) + op(G, x, y) * 0.07, 1 - r, (0.74 + id * 0.36) * (0.9 + op(F, x * 3, y * 3) * 0.2)]; },
    rots: (x, y) => {
      const w = y + op(F, x, y) * 46, b = op(F, x / 4, w * 2), s = op(K, x, y / 2), h = b * 0.65 + op(F, x * 3, y * 3) * 0.35 - glad(0.55, 0.95, s) * 0.6;
      return [h, glad(0.4, 0.65, b), 0.55 + b * 0.55 + op(G, x, y) * 0.12 - glad(0.6, 0.95, s) * 0.4];
    },
    hout: (x, y) => {                   // vier planken, nerf loopt in x
      const p = floor(y / 64), q = y % 64, n = op(F, x / 2 + p * 60, y * 4 + op(F, x, y) * 14), voeg = glad(3.5, 0, min(q, 64 - q)), kop = glad(2.5, 0, abs(((x + p * 96) % N) - 128));
      const nagel = min(hypot(((x + p * 96) % N) - 138, q - 32), hypot(((x + p * 96) % N) - 118, q - 32)), l = 0.8 + hash(p, 7) * 0.26 + (op(G, x / 3, y * 2) - 0.5) * 0.22;
      return [0.8 + n * 0.18 - max(voeg, kop) * 0.8 - glad(4, 2, nagel) * 0.3, glad(0.5, 0.75, n) * 0.75, l * (1 - 0.72 * max(voeg, kop)) * (1 - 0.6 * glad(4, 3, nagel))];
    },
    schors: (x, y) => { const q = ((y + op(F, x, y) * 14) % 32) / 32, v = op(G, x * 2, y / 6); return [q * 0.7 + v * 0.3, glad(0.55, 0.95, q), 0.62 + q * 0.42 + (v - 0.5) * 0.3]; },
    stof: (x, y) => { const a = (floor(x / 8) + floor(y / 8)) % 2, d = a ? sin((x % 8) / 8 * PI) : sin((y % 8) / 8 * PI); return [d, a, 0.78 + d * 0.28]; },
    metaal: (x, y) => {                 // twee bij twee panelen met naden, klinknagels en geborsteld oppervlak
      const r = max(rand(x, 128, 3), rand(y, 128, 3)), m = (v) => abs((((v % 128) + 128) % 128) - 64), k = glad(6, 4.2, min(hypot(m(x) - 50, m(y) - 50), hypot(m(x) - 50, m(y))));
      return [0.5 - r * 0.5 + k * 0.45 + op(G, x / 8, y) * 0.03, r, (0.93 + op(G, x / 8, y) * 0.1 + k * 0.08) * (1 - r * 0.55)];
    },
    tegels: (x, y) => { const r = max(rand(x, 128, 5), rand(y, 128, 5)); return [1 - glad(0, 1, r) + op(G, x, y) * 0.05, (floor(x / 128) + floor(y / 128)) % 2, (0.9 + op(F, x * 2, y * 2) * 0.18) * (1 - r * 0.45)]; },
    strepen: (x, y) => { const q = ((y % 128) + 128) % 128; return [0.5, glad(61, 67, q) * glad(128.5, 124, q) + glad(3, 0, q) * 0.5, 0.95 + op(G, x, y) * 0.1]; },
    stippen: (x, y) => { const r = floor(y / 64), d = hypot(((x + (r % 2) * 32) % 64) - 32, (y % 64) - 32), m = glad(19, 16, d); return [m * 0.5, m, 0.95 + op(G, x, y) * 0.1]; },
    veren: (x, y) => {                  // dakpansgewijs, punt naar -y
      let boven = 99;                   // afstand tot de veer die hierover ligt: daaronder is het donker
      for (const o of [1, 0, -1]) {
        const r = floor(y / 32) + o, cx = (((x + (r & 1) * 16) % 32) + 32) % 32 - 16, d = hypot(cx, y - r * 32);
        if (d >= 24) { boven = min(boven, d - 24); continue; }
        const t = d / 24; return [1 - t * t * 0.7 - glad(1.6, 0, abs(cx)) * 0.15, glad(0.72, 0.96, t), (0.72 + 0.3 * glad(0, 11, boven)) * (1 - 0.14 * glad(1.5, 0.4, abs(cx))) + (op(G, x * 2, y / 4) - 0.5) * 0.14];
      }
      return [0, 0, 0.6];
    },
    barst: (x, y) => { const k = op(C, x, y); return [op(F, x * 2, y * 2) * 0.3 + 0.7 - k * 0.7, k, 0.72 + op(F, x, y) * 0.4 + (op(G, x, y) - 0.5) * 0.25]; },
    vezel: (x, y) => { const v = op(G, x * 2 + op(F, x, y) * 20, y / 7), w = op(F, x * 3, y / 2); return [v, glad(0.5, 0.8, w), 0.72 + v * 0.38 + (w - 0.5) * 0.2]; },
    blad: (x, y) => {                   // hoofdnerf in het midden (x), zijnerven schuin
      const d = abs(x - 128), n = rand(y - d * 0.55, 32, 2.6), m = glad(6, 2, d); return [0.5 + max(n * 0.35, m * 0.6) + sin(((y - d * 0.55) / 32) * 2 * PI) * 0.08, max(m, n * 0.55), 0.84 + op(F, x * 2, y * 2) * 0.24 + n * 0.08];
    },
  };
  const data = new Uint8Array(N * N * 4 * NAMEN.length), H = new Float32Array(N * N), M = new Float32Array(N * N), L = new Float32Array(N * N);
  NAMEN.forEach((naam, nr) => {
    if (naam === 'gras') {              // losse sprieten over elkaar gestempeld
      const r = toeval(5); H.fill(0); L.fill(0.34); M.fill(0.5);
      for (let i = 0; i < 2300; i++) {
        const x = r() * N, y = r() * N, a = -PI / 2 + (r() - 0.5) * 1.5, l = 14 + r() * 20, kl = r(), top = 0.5 + r() * 0.5;
        for (let s = 0; s < l; s += 0.7) for (let b = 0; b < (s < l * 0.6 ? 2 : 1); b++) {
          const t = s / l, j = (floor(y + sin(a) * s) & W) * N + (floor(x + cos(a) * s + b) & W);
          if (t * top > H[j]) { H[j] = t * top; L[j] = 0.55 + t * 0.6; M[j] = kl; }
        }
      }
    } else if (naam === 'mos') {        // blaadjes met een nerf, over elkaar
      const r = toeval(11); H.fill(0); L.fill(0.4); M.fill(0.5);
      for (let i = 0; i < 760; i++) {
        const x = r() * N, y = r() * N, a = r() * 2 * PI, l = 12 + r() * 8, b = l * 0.5, kl = r(), top = 0.3 + r() * 0.6;
        for (let u = -l; u < l; u += 0.7) for (let w = -b; w < b; w += 0.7) {
          const rest = 1 - (u / l) ** 2 - abs(w) / b; if (rest < 0) continue;
          const h = top + 0.1 * min(1, rest * 2), j = (floor(y + sin(a) * u + cos(a) * w) & W) * N + (floor(x + cos(a) * u - sin(a) * w) & W);
          if (h > H[j]) { H[j] = h; L[j] = 0.45 + top * 0.55 + 0.1 * min(1, rest * 3) + (abs(w) < 1 ? 0.1 : 0); M[j] = kl * 0.6 + top * 0.4; }
        }
      }
    } else for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, [h, m, l] = laag[naam](x, y); H[i] = h; M[i] = m; L[i] = l; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, o = (nr * N * N + i) * 4;
      data[o] = klem(0.5 + (op(H, x - 1, y) - op(H, x + 1, y)) * 1.2) * 255; data[o + 1] = klem(0.5 + (op(H, x, y - 1) - op(H, x, y + 1)) * 1.2) * 255;
      data[o + 2] = klem(M[i]) * 255; data[o + 3] = klem(L[i] / 2) * 255;
    }
  });
  return data;
}
let KIST = null;
export function structuren(THREE) {
  if (KIST) return KIST;
  KIST = new THREE.DataArrayTexture(tekenLagen(), N, N, NAMEN.length);
  Object.assign(KIST, { format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return KIST;
}

// ---------------------------------------------------------------- materiaal
const MATS = new Map();
/**
 * Het ene materiaal voor alles wat uit een Bouwer komt. Varianten: dubbel (beide kanten, voor blad en vlaggen) en
 * stroom (structuur schuift, in herhalingen per seconde: waterval, loopband). Gedeeld: ruimOp laat het heel.
 */
export function kistMateriaal(THREE, { dubbel = false, stroom = 0 } = {}) {
  const sleutel = `${dubbel}|${stroom}`;
  if (MATS.has(sleutel)) return MATS.get(sleutel);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: dubbel ? THREE.DoubleSide : THREE.FrontSide, envMapIntensity: 0.85 });
  m.userData.gedeeld = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uKist: { value: structuren(THREE) }, uTijd: klok.tijd, uStroom: { value: stroom } });
    const zet = (soort, paren) => { for (const [a, b] of paren) { if (!s[soort].includes(a)) throw new Error(`shader: ${a}`); s[soort] = s[soort].replace(a, b); } };
    zet('vertexShader', [
      ['#include <common>', `#include <common>
uniform float uTijd, uStroom; attribute vec3 aK2, aMat; attribute vec4 aLaag;
varying vec3 vK2, vKMat, vKP, vKN; varying vec4 vLaag; varying mat3 vNM;`],
      ['#include <color_vertex>', `vColor = color; vK2 = aK2; vKMat = aMat; vLaag = aLaag;
#ifdef USE_INSTANCING_COLOR
  if (color.r + color.g + color.b > 2.995) { vColor = instanceColor; vK2 = aK2 * instanceColor; }
#endif`],
      ['#include <skinnormal_vertex>', `#include <skinnormal_vertex>
vKN = normal; vKP = aLaag.y < 0. ? vec3(uv.x, uv.y + uTijd * uStroom, 0.) : position * aLaag.y;
vNM = normalMatrix;
#ifdef USE_INSTANCING
  vNM = normalMatrix * mat3(instanceMatrix);
#endif
#ifdef USE_SKINNING
  vNM = normalMatrix * mat3(skinMatrix);
#endif`],
      ['#include <begin_vertex>', `vec3 transformed = position;
if (aLaag.w != 0.) {
  vec3 wf = position, plek = vec3(0.);
  #ifdef USE_INSTANCING
    plek = instanceMatrix[3].xyz; wf += plek;
  #endif
  if (aLaag.w > 0.) transformed += aLaag.w * vec3(sin(uTijd * 1.9 + wf.x * .9 + wf.y * .7), .35 * sin(uTijd * 2.7 + wf.z * 1.3 + wf.x), sin(uTijd * 2.3 + wf.z * 1.1 + wf.x * 1.7));
  else { float h = fract(sin(plek.x * 12.9 + plek.z * 78.2) * 43.7); transformed.y -= aLaag.w * abs(sin(uTijd * (3. + h * 2.) + h * 6.3)) * (.3 + .7 * step(.35, fract(h * 7. + uTijd * .11))); }
}`],
    ]);
    zet('fragmentShader', [
      ['#include <common>', `#include <common>
uniform sampler2DArray uKist; varying vec3 vK2, vKMat, vKP, vKN; varying vec4 vLaag; varying mat3 vNM;`],
      // Structuur van drie kanten tegelijk (of op uv): nooit uitgerekt en geen naden.
      ['#include <color_fragment>', `vec3 kw = abs(normalize(vKN)); kw = kw * kw * kw; kw = vLaag.y < 0. ? vec3(0., 0., 1.) : kw * kw; kw /= kw.x + kw.y + kw.z;
float la = floor(vLaag.x + .5);
vec4 s1 = texture(uKist, vec3(vKP.zy, la)), s2 = texture(uKist, vec3(vKP.xz, la)), s3 = texture(uKist, vec3(vKP.xy, la)), ks = s1 * kw.x + s2 * kw.y + s3 * kw.z;
diffuseColor.rgb = mix(vColor, vK2, ks.b) * (ks.a * 2.);`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vKMat.x * (1.35 - .35 * ks.a * 2.), .04, 1.);'],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = vKMat.y;'],
      ['#include <normal_fragment_maps>', `{
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 st0 = dFdx(vKP.xy), st1 = dFdy(vKP.xy);
  if (vLaag.y < 0.) {
    vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * st0.x + b * st1.x, B = a * st0.y + b * st1.y;
    float d = max(dot(T, T), dot(B, B));
    normal = normalize(normal + (T * (ks.r - .5) + B * (ks.g - .5)) * (d == 0. ? 0. : inversesqrt(d)) * vLaag.z * 2.);
  } else {
    vec3 d = vec3(0., s1.g - .5, s1.r - .5) * kw.x + vec3(s2.r - .5, 0., s2.g - .5) * kw.y + vec3(s3.r - .5, s3.g - .5, 0.) * kw.z;
    normal = normalize(normal + normalize(vNM * d + vec3(1e-5)) * length(d) * vLaag.z * 2. * faceDirection);
  }
}`],
      // gloei < 0: alleen het masker (kleur2) gloeit, bijvoorbeeld gloeiende barsten.
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (vKMat.z < 0. ? -vKMat.z * ks.b : vKMat.z);'],
    ]);
  };
  m.customProgramCacheKey = () => 'kist';
  MATS.set(sleutel, m);
  return m;
}

/**
 * Voegt losse vormen samen tot één mesh. voeg(geo, o) met o:
 *   pos, rot, schaal (getal of [x,y,z])   richt: [x,y,z] laat +y van de vorm die kant op wijzen (in plaats van rot)
 *   laag: naam uit LAGEN     kleur, kleur2 (kleur2 = masker van de laag: voegen, nerf, strepen, ...)
 *   maat: meters per herhaling   relief: 0..2   uv: [u, v] herhalingen langs de uv van de vorm in plaats van rondom
 *   uv: [u, v, true] draait de structuur een kwartslag (strepen in de lengte)
 *   ruw 0..1, metaal 0..1, gloei 0..2 (negatief: alleen kleur2 gloeit)
 *   wind: meters uitslag, of (lokaal punt) => meters. Negatief = hupsen.
 *   tint: (kleur, punt, normaal, lokaal, kleur2) => void, kleurt per punt
 * Wit ('#ffffff') krijgt in strooi() de kleur van de plek (kleur2 telt dan als tint daarvan); gebruik '#fefefe' voor wit dat wit blijft.
 */
export class Bouwer {
  constructor(THREE) { this.T = THREE; this.a = { position: [], normal: [], uv: [], color: [], aK2: [], aMat: [], aLaag: [] }; this.bot = null; this.idx = []; }
  voeg(geo, { pos = [0, 0, 0], rot = [0, 0, 0], richt = null, schaal = 1, kleur = '#cccccc', kleur2 = null, laag = 'glad', maat = 0, relief = null, uv = null, ruw = 0.75, metaal = 0, gloei = 0, wind = 0, tint = null, bot = 0 } = {}) {
    const T = this.T, a = this.a, s = Array.isArray(schaal) ? schaal : [schaal, schaal, schaal], p = new T.Vector3(), n = new T.Vector3(), l = new T.Vector3();
    const q = richt ? new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), p.set(...richt).normalize()) : new T.Quaternion().setFromEuler(new T.Euler(...rot));
    const m = new T.Matrix4().compose(new T.Vector3(...pos), q, new T.Vector3(...s)), nm = new T.Matrix3().getNormalMatrix(m);
    const P = geo.attributes.position, Q = geo.attributes.normal, U = geo.attributes.uv, basis = a.position.length / 3, k1 = new T.Color(kleur), k2 = kleur2 ? new T.Color(kleur2) : k1.clone().multiplyScalar(0.62), a1 = new T.Color(), a2 = new T.Color();
    const nr = NAMEN.indexOf(laag); if (nr < 0) throw new Error(`onbekende laag: ${laag}`);
    const sch = uv ? -1 : 1 / (maat || LAGEN[laag][0]), rel = relief ?? LAGEN[laag][1];
    for (let i = 0; i < P.count; i++) {
      l.fromBufferAttribute(P, i); p.copy(l).applyMatrix4(m); n.fromBufferAttribute(Q, i).applyMatrix3(nm).normalize();
      a1.copy(k1); a2.copy(k2); tint?.(a1, p, n, l, a2);
      a.position.push(p.x, p.y, p.z); a.normal.push(n.x, n.y, n.z); const ux = U ? U.getX(i) * (uv?.[0] ?? 1) : 0, uy = U ? U.getY(i) * (uv?.[1] ?? 1) : 0; a.uv.push(uv?.[2] ? uy : ux, uv?.[2] ? ux : uy);
      a.color.push(a1.r, a1.g, a1.b); a.aK2.push(a2.r, a2.g, a2.b); a.aMat.push(ruw, metaal, gloei); a.aLaag.push(nr, sch, rel, typeof wind === 'function' ? wind(l) : wind);
      if (this.bot) this.bot.push(bot);
    }
    const om = s[0] * s[1] * s[2] < 0, ix = geo.index, c = ix ? ix.count : P.count;
    for (let i = 0; i < c; i += 3) { const x = ix ? ix.getX(i) : i, y = ix ? ix.getX(i + 1) : i + 1, z = ix ? ix.getX(i + 2) : i + 2; this.idx.push(basis + x, basis + (om ? z : y), basis + (om ? y : z)); }
    return this;
  }
  geo() {
    const T = this.T, g = new T.BufferGeometry();
    for (const [k, v] of Object.entries(this.a)) g.setAttribute(k, new T.Float32BufferAttribute(v, k === 'uv' ? 2 : k === 'aLaag' ? 4 : 3));
    if (this.bot) {
      const b = new Uint16Array(this.bot.length * 4), w = new Float32Array(this.bot.length * 4); this.bot.forEach((v, i) => { b[i * 4] = v; w[i * 4] = 1; });
      g.setAttribute('skinIndex', new T.BufferAttribute(b, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(w, 4));
    }
    return g.setIndex(this.idx);
  }
  mesh({ schaduw = true, ontvang = true, ...soort } = {}) { const m = new this.T.Mesh(this.geo(), kistMateriaal(this.T, soort)); m.castShadow = schaduw; m.receiveShadow = ontvang; return m; }
}

// Veel gelijke dingen in één tekenopdracht. plekken: [x, y, z, schaal = 1, draaiY = 0, kleur?] of een Matrix4.
export function strooi(THREE, geo, plekken, { schaduw = true, ontvang = true, ...soort } = {}) {
  const m = new THREE.InstancedMesh(geo, kistMateriaal(THREE, soort), plekken.length), o = new THREE.Object3D(), k = new THREE.Color();
  plekken.forEach((p, i) => {
    if (p.isMatrix4) return m.setMatrixAt(i, p);
    o.position.set(p[0], p[1], p[2]); o.scale.setScalar(p[3] ?? 1); o.rotation.y = p[4] ?? 0; o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    if (p[5]) m.setColorAt(i, k.set(p[5]));
  });
  m.castShadow = schaduw; m.receiveShadow = ontvang; m.frustumCulled = false;
  return m;
}

// ---------------------------------------------------------------- vormen
const cm = (p, u) => {                 // vloeiend door de opgegeven waarden
  const t = klem(u) * (p.length - 1), i = min(p.length - 2, floor(t)), f = t - i, a = p[max(0, i - 1)], b = p[i], c = p[i + 1], d = p[min(p.length - 1, i + 2)];
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
};
let VORM = null;
/** Alle vormen. Voeten/onderkant volgens de maten die je opgeeft; lengterichting is +y. */
export function vormen(THREE) {
  if (VORM) return VORM;
  const V3 = (p) => new THREE.Vector3(...p);
  // Vloeiend oppervlak fn(u, v) -> [x, y, z]; dicht = rond gesloten in v.
  function rooster(nu, nv, fn, dicht = false) {
    const pos = [], uv = [], idx = [], b = nv + 1;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { pos.push(...fn(i / nu, dicht && j === nv ? 0 : j / nv)); uv.push(j / nv, i / nu); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * b + j; idx.push(a, a + 1, a + b, a + 1, a + b + 1, a + b); }
    const g = new THREE.BufferGeometry();
    if (dicht) {                        // buitenkant naar buiten
      let vol = 0;
      for (let t = 0; t < idx.length; t += 3) { const [a, c, d] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3]; vol += pos[a] * (pos[c + 1] * pos[d + 2] - pos[c + 2] * pos[d + 1]) - pos[a + 1] * (pos[c] * pos[d + 2] - pos[c + 2] * pos[d]) + pos[a + 2] * (pos[c] * pos[d + 1] - pos[c + 1] * pos[d]); }
      if (vol < 0) for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    if (dicht) { const Q = g.attributes.normal, n = new THREE.Vector3(); for (let i = 0; i <= nu; i++) { const a = i * b, c = a + nv; n.set(Q.getX(a) + Q.getX(c), Q.getY(a) + Q.getY(c), Q.getZ(a) + Q.getZ(c)).normalize(); Q.setXYZ(a, n.x, n.y, n.z); Q.setXYZ(c, n.x, n.y, n.z); } }
    return g;
  }
  return (VORM = {
    rooster,
    // Romp uit doorsneden [y, halve breedte, halve diepte, z-verschuiving]; macht 2 = rond, 4 = hoekig.
    romp(s, { nu = 20, nv = 24, macht = 2 } = {}) {
      const k = [0, 1, 2, 3].map((j) => s.map((r) => r[j] ?? 0)), e = 2 / macht, pw = (c) => Math.sign(c) * abs(c) ** e;
      return rooster(nu, nv, (u, v) => { const a = v * 2 * PI; return [pw(cos(a)) * max(0.002, cm(k[1], u)), cm(k[0], u), pw(sin(a)) * max(0.002, cm(k[2], u)) + cm(k[3], u)]; }, true);
    },
    // Taps toelopende buis langs punten. stralen: getal of lijst. plat < 1 drukt hem plat.
    slang(punten, stralen, { nu = 10, nv = 8, plat = 1 } = {}) {
      const c = new THREE.CatmullRomCurve3(punten.map(V3)), fr = c.computeFrenetFrames(nu), r = Array.isArray(stralen) ? stralen : [stralen, stralen];
      const pt = Array.from({ length: nu + 1 }, (_, i) => c.getPointAt(i / nu));
      return rooster(nu + 2, nv, (u, v) => {
        const i = round(u * (nu + 2)) - 1, j = klem(i, 0, nu), R = i < 0 || i > nu ? 0.0005 : max(0.0005, cm(r, j / nu)), a = v * 2 * PI, x = cos(a) * R, y = sin(a) * R * plat, A = fr.normals[j], B = fr.binormals[j];
        return [pt[j].x + A.x * x + B.x * y, pt[j].y + A.y * x + B.y * y, pt[j].z + A.z * x + B.z * y];
      }, true);
    },
    // Afgeronde doos.
    blok(b, h, d, r = 0.05, seg = 2) {
      r = min(r, b / 2, h / 2, d / 2);
      const n = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), P = g.attributes.position, Q = g.attributes.normal, v = new THREE.Vector3();
      const as = (w, maat) => { const k = round((w + 0.5) * n); return [(k <= seg ? -1 : 1) * (maat / 2 - r), k <= seg ? -1 + k / seg : (k - seg - 1) / seg]; };
      for (let i = 0; i < P.count; i++) {
        const [x, e] = as(P.getX(i), b), [y, f] = as(P.getY(i), h), [z, w] = as(P.getZ(i), d);
        v.set(e, f, w); if (v.lengthSq() < 1e-6) v.set(Q.getX(i), Q.getY(i), Q.getZ(i)); v.normalize();
        P.setXYZ(i, x + v.x * r, y + v.y * r, z + v.z * r); Q.setXYZ(i, v.x, v.y, v.z);
      }
      return g;
    },
    draai: (punten, seg = 32) => new THREE.LatheGeometry(punten.map(([r, y]) => new THREE.Vector2(r, y)), seg),   // [straal, y] van onder naar boven
    bol: (r, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b),
    // Deel van een bol dat naar +z kijkt: iris, pupil, ooglid. hoek in radialen vanaf het midden.
    kap: (r, hoek, a = 16, b = 5) => new THREE.SphereGeometry(r, a, b, 0, 2 * PI, 0, hoek).rotateX(PI / 2),
    staaf: (r0, r1, h, seg = 12) => new THREE.CylinderGeometry(r1, r0, h, seg),
    kegel: (r, h, seg = 8) => new THREE.ConeGeometry(r, h, seg),
    ring: (r, dik, a = 24, b = 8) => new THREE.TorusGeometry(r, dik, b, a),
    // Onregelmatige kei; hoek 0 = rond, 1 = brokkelig.
    kei(r, zaad = 1, hoek = 0.5, a = 14, b = 10) {
      const g = new THREE.SphereGeometry(1, a, b), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) {
        let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const f = 0.72 + 0.55 * ruis3(x * 1.4 + zaad * 3.7, y * 1.4 + zaad, z * 1.4 + 20) - hoek * 0.25 * kam(x * 1.3 + zaad, y * 1.3 + z, 2);
        if (hoek > 0) { const q = 3.2 - hoek * 0.9; x = mix(x, round(x * q) / q, hoek * 0.5); y = mix(y, round(y * q) / q, hoek * 0.5); z = mix(z, round(z * q) / q, hoek * 0.5); }
        P.setXYZ(i, x * r * f, y * r * f, z * r * f);
      }
      g.computeVertexNormals(); return g;
    },
    // Blad langs +y, hol naar +z. dik > 0 geeft een gesloten blad, 0 een vel (materiaal dubbel).
    blad(lengte, breed, { krul = 0.3, dik = 0, nu = 6, nv = 4, punt = 1 } = {}) {
      const vorm = (u) => sin(PI * u ** 0.75) ** 0.8 * (1 - punt * 0.25 * u) + 0.02, f = (u, w, o) => [w * breed * 0.5 * vorm(u), u * lengte * (1 - abs(krul) * 0.25 * u), krul * lengte * u * u * 0.6 - w * w * breed * 0.18 + o * (1 - w * w) * vorm(u)];
      if (!dik) return rooster(nu, nv, (u, v) => f(u, v * 2 - 1, 0));
      return rooster(nu, nv * 2, (u, v) => (v < 0.5 ? f(u, v * 4 - 1, dik) : f(u, 3 - v * 4, -dik)), true);
    },
  });
}

// ---------------------------------------------------------------- decorstukken
let STUK = null;
/**
 * Kant-en-klare decorstukken. b = Bouwer voor dichte vormen, l = Bouwer voor dubbelzijdig blad en vlaggen.
 * Elk stuk krijgt [x, y, z] van de voet, een schaal en een zaad voor de variatie.
 */
export function stukken(THREE) {
  if (STUK) return STUK;
  const v = vormen(THREE), plus = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z];
  return (STUK = {
    kei(b, p, s = 1, zaad = 1, { kleur = '#8d8f8c', kleur2 = '#5d6266', mos = '' } = {}) {
      const groen = new THREE.Color(mos || kleur);
      b.voeg(v.kei(s * 0.6, zaad, 0.8, 12, 8), { pos: plus(p, 0, s * 0.2, 0), rot: [0, zaad * 2.1, 0], schaal: [1.15, 0.85, 1], laag: 'rots', maat: 1.6, kleur, kleur2, ruw: 0.95, tint: mos ? (k, q, n, _, k2) => { const t = glad(0.45, 0.8, n.y); k.lerp(groen, t); k2.lerp(groen, t * 0.8); } : null });
    },
    // Loofboom: stam met wortels en een kroon uit bladkussens.
    boom(b, p, s = 1, zaad = 1, { kleur = '#4f9a3c', kleur2 = '#86c64a', stam = '#7a5233' } = {}) {
      const r = toeval(zaad * 97), h = (1.5 + r() * 0.5) * s;
      b.voeg(v.slang([[0, -0.1, 0], [0.05 * s, h * 0.5, 0.04 * s], [-0.03 * s, h * 1.15, 0]], [0.24 * s, 0.13 * s, 0.1 * s], { nu: 5, nv: 8 }), { pos: p, laag: 'schors', maat: 0.9, kleur: stam, kleur2: '#4b2f1c', ruw: 0.95 });
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4 + r(), d = i ? 0.55 * s : 0, kr = (i ? 0.5 + r() * 0.2 : 0.8) * s;
        b.voeg(v.kei(kr, zaad + i, 0, 12, 8), { pos: plus(p, cos(a) * d, h + 0.35 * s + (i ? (r() - 0.4) * 0.6 * s : 0.35 * s), sin(a) * d), laag: 'mos', maat: 0.95 * s, kleur, kleur2, ruw: 0.9, wind: 0.02, tint: (k, q, n) => k.multiplyScalar(0.7 + 0.3 * glad(-0.6, 0.6, n.y)) });
      }
    },
    palm(b, l, p, s = 1, zaad = 1, { blad = '#3f9b45', blad2 = '#a5d65a' } = {}) {
      const r = toeval(zaad * 31), h = (2 + r() * 0.5) * s, a0 = r() * 6.3, over = 0.55 * s, top = plus(p, cos(a0) * over, h, sin(a0) * over);
      b.voeg(v.slang([[0, -0.15, 0], [cos(a0) * over * 0.15, h * 0.4, sin(a0) * over * 0.15], [cos(a0) * over, h, sin(a0) * over]], [0.2 * s, 0.12 * s, 0.1 * s], { nu: 9, nv: 9 }), { pos: p, laag: 'schors', maat: 0.75, kleur: '#a97d4c', kleur2: '#6b4526', ruw: 0.95, wind: (q) => 0.03 * (q.y / h) ** 2 });
      for (let i = 0; i < 3; i++) b.voeg(v.bol(0.13 * s, 10, 8), { pos: plus(top, cos(i * 2.1) * 0.17 * s, -0.1 * s, sin(i * 2.1) * 0.17 * s), laag: 'vezel', kleur: '#7b4f2a', kleur2: '#4a2d16', wind: 0.03 });
      for (let i = 0; i < 9; i++) {     // blad = gebogen nerf met losse slippen
        const a = a0 + i * 0.7 + r() * 0.2, lang = (1.25 + r() * 0.35) * s, op = 0.45 + (i % 3) * 0.18, ca = cos(a), sa = sin(a);
        const boog = (t) => [top[0] + ca * lang * t, top[1] + (op * t - 1.15 * t * t) * lang, top[2] + sa * lang * t];
        for (let j = 1; j <= 9; j++) for (const k of [-1, 1]) {
          const t = j / 9.5, [x, y, z] = boog(t), len = 0.42 * s * sin(PI * (0.14 + t * 0.8)), w = 0.03 + 0.05 * t;
          l.voeg(v.blad(len, 0.12 * s, { krul: 0.2, nu: 2, nv: 2 }), { pos: [x, y, z], richt: [ca * 0.75 - sa * k, -0.45 - t * 0.5, sa * 0.75 + ca * k], laag: 'vezel', kleur: i % 2 ? blad : '#57ad4a', kleur2: blad2, ruw: 0.6, wind: w });
        }
      }
    },
    struik(b, p, s = 1, zaad = 1, { kleur = '#3f8a3a', kleur2 = '#7dbb45', bloem = '' } = {}) {
      const r = toeval(zaad * 13);
      for (let i = 0; i < 4; i++) b.voeg(v.kei((0.34 + r() * 0.16) * s, zaad + i, 0, 10, 7), { pos: plus(p, (r() - 0.5) * 0.8 * s, 0.22 * s, (r() - 0.5) * 0.6 * s), laag: 'mos', maat: 0.35, kleur, kleur2, ruw: 0.9, wind: 0.012, tint: (k, q, n) => k.multiplyScalar(0.65 + 0.35 * glad(-0.5, 0.7, n.y)) });
      if (bloem) for (let i = 0; i < 7; i++) b.voeg(v.bol(0.055 * s, 5, 4), { pos: plus(p, (r() - 0.5) * s, (0.42 + r() * 0.2) * s, (r() - 0.3) * 0.7 * s), kleur: bloem, gloei: 0.15 });
    },
    // Wimpelslinger tussen twee punten.
    slinger(b, l, van, naar, { kleuren = ['#ff5d6c', '#ffd23f', '#35b6c9', '#7bd88f'], n = 9, door = 0.6, maat = 0.34 } = {}) {
      const pt = (t) => [mix(van[0], naar[0], t), mix(van[1], naar[1], t) - door * 4 * t * (1 - t), mix(van[2], naar[2], t)];
      b.voeg(v.slang([0, 0.25, 0.5, 0.75, 1].map(pt), 0.022, { nu: 12, nv: 4 }), { laag: 'stof', kleur: '#f1e6cf' });
      const ry = -Math.atan2(naar[2] - van[2], naar[0] - van[0]);
      for (let i = 0; i < n; i++) l.voeg(wimpel(maat), { pos: pt((i + 0.5) / n), rot: [0, ry, 0], laag: 'strepen', maat: maat * 0.8, kleur: kleuren[i % kleuren.length], kleur2: '#fff3dc', ruw: 0.85, wind: (q) => -q.y * 0.22 });
    },
    // Vlaggenmast.
    vlag(b, l, p, h = 2, kleur = '#ff5d6c', kleur2 = '#fff3dc') {
      b.voeg(v.staaf(0.05, 0.035, h), { pos: plus(p, 0, h / 2, 0), laag: 'hout', uv: [0.2, 1], kleur: '#b98752' }); b.voeg(v.bol(0.075, 10, 8), { pos: plus(p, 0, h + 0.03, 0), kleur: '#ffc93c', metaal: 0.8, ruw: 0.3 });
      l.voeg(v.rooster(4, 8, (u, w) => [w * 0.85, -u * 0.5 * (1 - w * 0.25) - w * 0.06, 0]), { pos: plus(p, 0.04, h - 0.05, 0), laag: 'strepen', maat: 0.34, kleur, kleur2, ruw: 0.85, wind: (q) => q.x * 0.14 });
    },
    // Hangende lantaarn op een paal.
    lantaarn(b, p, h = 1.5, licht = '#ffd27a') {
      b.voeg(v.staaf(0.06, 0.045, h), { pos: plus(p, 0, h / 2, 0), laag: 'hout', uv: [0.2, 1], kleur: '#6e4a2c' });
      b.voeg(v.slang([[0, h - 0.06, 0], [0.16, h + 0.08, 0], [0.3, h, 0]], 0.025, { nu: 6, nv: 6 }), { pos: p, kleur: '#3a3f4a', metaal: 0.8, ruw: 0.4 });
      b.voeg(v.bol(0.11, 12, 8), { pos: plus(p, 0.3, h - 0.18, 0), schaal: [1, 1.15, 1], kleur: licht, gloei: 1.6 });
      for (const [y, r0] of [[-0.03, 0.1], [-0.32, 0.08]]) b.voeg(v.staaf(r0, r0 * 0.6, 0.05), { pos: plus(p, 0.3, h + y, 0), kleur: '#3a3f4a', metaal: 0.8, ruw: 0.4 });
    },
    ton(b, p, s = 1, kleur = '#a9713d') {
      b.voeg(v.draai([[0, 0], [0.27, 0], [0.34, 0.35], [0.27, 0.7], [0.24, 0.68], [0, 0.66]].map(([r, y]) => [r * s, y * s]), 16), { pos: p, laag: 'hout', uv: [1, 3], kleur, kleur2: '#6a4020', ruw: 0.8 });
      for (const [y, r] of [[0.12, 0.3], [0.35, 0.345], [0.58, 0.3]]) b.voeg(v.ring(r * s, 0.02 * s, 18, 6), { pos: plus(p, 0, y * s, 0), rot: [PI / 2, 0, 0], schaal: [1, 1, 1.8], kleur: '#565d68', metaal: 0.8, ruw: 0.45 });
    },
  });
  function wimpel(s) { return v.rooster(3, 2, (u, w) => [(w - 0.5) * s * (1 - u), -u * s * 1.25, 0]); }
}
// Pol gras voor strooi(..., { dubbel: true }).
export function graspol(THREE, { kleur = '#4f9b3a', kleur2 = '#a8d65a', h = 0.34 } = {}) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  for (let i = 0; i < 6; i++) { const a = i * 1.1, s = 0.7 + (i % 3) * 0.2; b.voeg(v.blad(h * s, 0.06, { krul: 0.5, nu: 3, nv: 1 }), { pos: [cos(a) * 0.05, 0, sin(a) * 0.05], rot: [0.2, -a + PI / 2, 0], kleur, tint: (k, p) => k.lerp(new THREE.Color(kleur2), klem(p.y / h)), wind: (q) => q.y * 0.18 }); }
  return b.geo();
}
// Bloem op een steel; het wit van de blaadjes krijgt de kleur van de plek (strooi).
export function bloem(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.staaf(0.012, 0.01, 0.24, 4), { pos: [0, 0.12, 0], kleur: '#4f9b3a', wind: (q) => (q.y + 0.12) * 0.15 });
  for (let i = 0; i < 6; i++) b.voeg(v.blad(0.11, 0.08, { krul: 0.35, nu: 2, nv: 2 }), { pos: [0, 0.24, 0], rot: [1.25, i * PI / 3, 0, 'YXZ'], kleur: '#ffffff', wind: 0.036 });
  b.voeg(v.bol(0.035, 7, 5), { pos: [0, 0.255, 0], kleur: '#ffcf3a', wind: 0.036 });
  return b.geo();
}
// Hupsende toeschouwers. plekken: [x, y, z, schaal, draaiY]; kijken naar +z.
export function maakPubliek(THREE, plekken, kleuren = ['#ff7d5c', '#ffd23f', '#4ec9c0', '#9a7bea', '#ff8fb8', '#8fd15a']) {
  const v = vormen(THREE), b = new Bouwer(THREE), w = -0.16;
  b.voeg(v.romp([[0, 0.02, 0.02], [0.02, 0.19, 0.17], [0.2, 0.24, 0.21], [0.42, 0.2, 0.18], [0.56, 0.1, 0.1], [0.59, 0.01, 0.01]], { nu: 7, nv: 11 }), { laag: 'vezel', maat: 0.5, relief: 0.5, kleur: '#ffffff', kleur2: '#b9b9b9', wind: w });
  for (const k of [-1, 1]) {
    b.voeg(v.bol(0.055, 7, 4), { pos: [k * 0.08, 0.4, 0.185], kleur: '#fefefe', ruw: 0.3, wind: w }); b.voeg(v.bol(0.032, 5, 4), { pos: [k * 0.078, 0.402, 0.225], kleur: '#1a1722', ruw: 0.2, wind: w });
    b.voeg(v.slang([[k * 0.2, 0.28, 0.05], [k * 0.3, 0.36, 0.08], [k * 0.32, 0.5, 0.06]], [0.05, 0.035, 0.045], { nu: 3, nv: 5 }), { kleur: '#ffffff', wind: w * 1.25 });
  }
  b.voeg(v.slang([[0, 0.56, 0], [0.03, 0.66, 0.01], [0.09, 0.72, 0.02]], [0.03, 0.015, 0.04], { nu: 3, nv: 5 }), { kleur: '#fff1c9', wind: w });
  return strooi(THREE, b.geo(), plekken.map((p, i) => [p[0], p[1], p[2], p[3] ?? 1, p[4] ?? 0, kleuren[(i * 7 + (i >> 2)) % kleuren.length]]));
}

// ---------------------------------------------------------------- omgeving
/**
 * Thema voor lucht, licht en mist. Alles mag weg; wat je weglaat komt uit STANDAARD hieronder.
 *   zenit, midden, kim       kleuren van de lucht van boven naar de horizon
 *   zon: [x, y, z]           waar het hoofdlicht vandaan komt (ook de schaduw)   zonKleur, zonKracht
 *   gloed: [x, y, z]         waar de zon of maan in de lucht staat (mag afwijken van zon)   gloedKleur   maan: true
 *   hemel, bodem, vulKracht  invullicht van boven en van onder
 *   rand, randKracht         randlicht van schuin achter
 *   mist: [begin, eind]      meters vanaf de camera   mistKleur (standaard kim)
 *   wolk 0..1, sterren 0..1, schaduw (halve breedte van het schaduwvlak in meters)
 * Geeft { weg() }: haalt de lucht weg en zet licht, mist en achtergrond terug zoals ze waren.
 */
const STANDAARD = Object.freeze({
  zenit: '#2f7fd6', midden: '#8ccbf2', kim: '#dff1f7', zon: [-7, 14, 8], zonKleur: '#fff0d6', zonKracht: 2.8, gloed: [-0.5, 0.35, -1], gloedKleur: '#fff6dd', maan: false,
  hemel: '#dcefff', bodem: '#7c8a6a', vulKracht: 0.9, rand: '#bfe0ff', randKracht: 1.1, mist: [34, 150], wolk: 0.7, sterren: 0, schaduw: 12,
});
export function zetThema(THREE, scene, thema = {}) {
  const t = { ...STANDAARD, ...thema }, oud = { background: scene.background, fog: scene.fog, environment: scene.environment }, k = (c) => ({ value: new THREE.Color(c) });
  const lucht = new THREE.Mesh(new THREE.SphereGeometry(280, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
    uniforms: { uKist: { value: structuren(THREE) }, uTijd: klok.tijd, uZ: k(t.zenit), uM: k(t.midden), uK: k(t.kim), uG: k(t.gloedKleur), uR: { value: new THREE.Vector3(...t.gloed).normalize() }, uS: { value: new THREE.Vector3(t.wolk, t.sterren, t.maan ? 1 : 0) } },
    vertexShader: 'varying vec3 vR; void main() { vR = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vR; uniform sampler2DArray uKist; uniform float uTijd; uniform vec3 uZ, uM, uK, uG, uR, uS;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vR); float y = d.y, g = max(0., dot(d, uR));
  vec3 c = mix(uK, uM, smoothstep(0., .22, y)); c = mix(c, uZ, smoothstep(.14, .8, y));
  c = mix(c, uG, (pow(g, 7.) * .34 + pow(g, 70.) * .4) * (1. - uS.z * .6));
  float az = atan(d.x, -d.z); vec2 sp = vec2(az * 42., y * 52.), ci = floor(sp); float hs = h2(ci);
  c += vec3(.9, .95, 1.) * step(.93, hs) * smoothstep(.2, 0., length(fract(sp) - .5)) * (.5 + .5 * sin(uTijd * (1. + hs * 3.) + hs * 90.)) * smoothstep(.03, .3, y) * uS.y * 1.6;
  float s = smoothstep(uS.z > .5 ? .9962 : .9978, uS.z > .5 ? .9968 : .9990, g);
  c = mix(c, uG * (uS.z > .5 ? .8 + .35 * texture(uKist, vec3(d.xy * 3., 1.)).b : 1.6), s);
  if (uS.x > 0. && y > 0.) {
    vec2 q = d.xz / (y + .14) * .16 + uTijd * .0012;
    float n = texture(uKist, vec3(q, 1.)).b * .62 + texture(uKist, vec3(q * 2.9 + .3, 1.)).b * .27 + texture(uKist, vec3(q * 7.1, 1.)).b * .11, n2 = texture(uKist, vec3(q + uR.xz * .03, 1.)).b;
    float dek = smoothstep(.5, .68, n) * smoothstep(.015, .12, y) * uS.x;
    c = mix(c, mix(mix(uM, uZ, .3) * .9, mix(vec3(1.), uG, .45) * (uS.y > .3 ? .35 : 1.05), clamp(.62 + (n - n2) * 1.8, 0., 1.)), dek * .9);
  }
  gl_FragColor = vec4(mix(uK, c, smoothstep(-.02, .03, y)), 1.);
  #include <colorspace_fragment>
}`,
  }));
  lucht.renderOrder = -10; lucht.frustumCulled = false; lucht.name = 'lucht'; scene.add(lucht);
  scene.fog = new THREE.Fog(t.mistKleur ?? t.kim, ...t.mist);
  scene.userData.zetLicht?.(t, lucht);   // js/scherm.js: lampen, weerspiegeling en schaduw
  return { weg() { lucht.removeFromParent(); lucht.geometry.dispose(); lucht.material.dispose(); Object.assign(scene, oud); scene.userData.zetLicht?.(null); } };
}

/** Grond tot de horizon: vlak binnen `vlak` meter van het midden, daarbuiten zachte heuvels. */
export function maakGrond(THREE, { laag = 'gras', kleur = '#5fa63f', kleur2 = '#8fca52', vlak = 11, straal = 130, heuvel = 2.2, y = 0, zaad = 1 } = {}) {
  const b = new Bouwer(THREE);
  b.voeg(vormen(THREE).rooster(26, 48, (u, w) => {
    const r = straal * u ** 2.2, a = w * 2 * PI, x = cos(a) * r, z = sin(a) * r;
    return [x, y + glad(vlak, vlak * 3.5, r) * heuvel * (ruis(x * 0.07 + zaad * 9, z * 0.07) * 1.6 - 0.35), z];
  }), { laag, kleur, kleur2, ruw: 0.95, tint: (k, p) => k.multiplyScalar(0.86 + 0.24 * ruis(p.x * 0.16 + 40, p.z * 0.16)) });
  return b.mesh({ schaduw: false });
}

/** Horizonring. soort: 'heuvels' | 'bergen' | 'bomen' | 'stad' | 'eilanden' (voor bij maakWater). Eén tekenopdracht. */
export function maakHorizon(THREE, soort, { kleur, kleur2, top = '', straal = 85, hoogte = 12, y = 0, zaad = 1 } = {}) {
  const v = vormen(THREE), b = new Bouwer(THREE), r = toeval(zaad * 71), steil = soort === 'bergen' || soort === 'eilanden', wit = new THREE.Color(top || '#fff');
  const c = kleur ?? { heuvels: '#6fae55', bergen: '#7d8796', bomen: '#4d8a45', stad: '#7c7fa8', eilanden: '#8b8f86' }[soort], c2 = kleur2 ?? { heuvels: '#9ccc66', bergen: '#566074', bomen: '#79b552', stad: '#ffd88a', eilanden: '#5c8a4a' }[soort];
  const hoog = (a, l) => {
    const x = cos(a) * 3.1 + zaad * 5 + l * 7, z = sin(a) * 3.1 + l * 3;
    if (soort === 'eilanden') return max(-0.5, (ruis(x * 1.5, z * 1.5) - 0.5) * 3.2) * (0.6 + 0.7 * kam(x * 2.2, z * 2.2, 4));
    return steil ? 0.25 + 0.95 * kam(x * 0.8, z * 0.8, 5) : 0.35 + 0.75 * ruis(x * 0.9, z * 0.9);
  };
  if (soort !== 'stad') for (const l of [0, 1]) {   // achterste rij hoger en verder weg
    const R = straal * (l ? 0.72 : 1), H = hoogte * (l ? 0.55 : 1);
    b.voeg(v.rooster(6, 96, (u, w) => { const a = w * 2 * PI, h = hoog(a, l), d = R + u * R * 0.16; return [cos(a) * d, y - 1 + (h * H + 1) * u ** (steil ? 1.1 : 0.7) * (1 + (steil ? 0.18 * (ruis(a * 30, u * 6) - 0.5) : 0)), sin(a) * d]; }), {
      laag: steil ? 'rots' : soort === 'bomen' ? 'mos' : 'gras', maat: steil ? 14 : 7, kleur: c, kleur2: c2, ruw: 1,
      tint: top ? (k, p, n, _, k2) => { const t = glad(0.72, 0.9, (p.y - y) / (hoogte * 0.9) + n.y * 0.15 + 0.3 * (ruis(p.x * 0.14, p.z * 0.14) - 0.5)); k.lerp(wit, t); k2.lerp(wit, t); } : null,
    });
  }
  if (soort === 'bomen') for (let i = 0; i < 90; i++) { const a = i / 90 * 2 * PI + r() * 0.05, R = straal * (0.66 + r() * 0.1), s = 1.6 + r() * 1.6; b.voeg(i % 3 ? v.kei(s, i, 0, 7, 5) : v.kegel(s * 0.7, s * 2.6, 7), { pos: [cos(a) * R, y + s * 0.9, sin(a) * R], laag: 'mos', maat: 1.6, kleur: c, kleur2: c2, ruw: 1 }); }
  if (soort === 'stad') for (let i = 0; i < 110; i++) {
    const a = i / 110 * 2 * PI + r() * 0.04, l = i % 3, R = straal * (1 - l * 0.13), w = 3 + r() * 4, h = hoogte * (0.35 + r() * 0.8) * (1 - l * 0.22);
    b.voeg(new THREE.BoxGeometry(w, h, w), { pos: [cos(a) * R, y + h / 2 - 1, sin(a) * R], rot: [0, -a, 0], laag: 'stippen', maat: 2.4, relief: 0, kleur: c, kleur2: c2, gloei: -1.1, ruw: 0.9 });
    if (i % 4 === 0) b.voeg(v.kegel(w * 0.5, h * 0.25, 4), { pos: [cos(a) * R, y + h * 1.12 - 1, sin(a) * R], rot: [0, -a + PI / 4, 0], kleur: c, ruw: 0.9 });
  }
  const m = b.mesh({ schaduw: false, ontvang: false }); m.frustumCulled = false; return m;
}

/**
 * Water met golven, ondiep licht water en schuim langs alles wat erin staat.
 * oevers: hooguit 16 cirkels [x, z, straal]. Verandert er een, zet dan water.userData.oevers[i].set(x, z, straal).
 */
export function maakWater(THREE, { diep = '#0f5f8f', ondiep = '#4fd0c4', schuim = '#f4fffb', y = -0.9, oevers = [], straal = 130 } = {}) {
  const g = new THREE.CircleGeometry(straal, 48).rotateX(-PI / 2), m = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0, envMapIntensity: 1.1 }), lijst = Array.from({ length: 16 }, (_, i) => new THREE.Vector3(...(oevers[i] ?? [0, 0, 0])));
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uKist: { value: structuren(THREE) }, uTijd: klok.tijd, uDiep: { value: new THREE.Color(diep) }, uOndiep: { value: new THREE.Color(ondiep) }, uSchuim: { value: new THREE.Color(schuim) }, uOever: { value: lijst } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform sampler2DArray uKist; uniform float uTijd; uniform vec3 uDiep, uOndiep, uSchuim, uOever[16];')
      .replace('#include <map_fragment>', `vec2 q = vWP.xz; float ver = length(vViewPosition);
vec4 g1 = texture(uKist, vec3(q * .085 + uTijd * vec2(.011, .017), 1.)), g2 = texture(uKist, vec3(q.yx * .17 - uTijd * vec2(.019, .012), 1.)), g3 = texture(uKist, vec3(q * .45 + uTijd * vec2(-.03, .024), 1.));
float kant = 99.; for (int i = 0; i < 16; i++) if (uOever[i].z > 0.) kant = min(kant, length(q - uOever[i].xy) - uOever[i].z);
float kw = kant + (g1.b - .5) * .8 + (g3.b - .5) * .35;
vec3 k = mix(uDiep, uOndiep, clamp(smoothstep(4.2, .1, kw) * .85 + (g1.b - .5) * .35 + (g2.b - .5) * .25, 0., 1.));
float web = pow(clamp(1. - abs(g2.b - g3.b) * 3.4, 0., 1.), 7.) * smoothstep(60., 12., ver);
k += uOndiep * web * (.1 + .42 * smoothstep(4., .5, kw));
float golf = .5 + .5 * sin(uTijd * 1.1 + kw * 3.2), sch = smoothstep(.32, .1, kw + .1 * sin(uTijd * 1.6 + q.x)) + .55 * smoothstep(.86, 1., golf) * smoothstep(1.7, .3, kw) * smoothstep(.35, .6, g3.b);
sch = clamp(sch, 0., 1.) * mix(1., smoothstep(.4, .6, g3.b), smoothstep(-.3, .1, kw)) * .9;   // naar buiten toe kantachtig
diffuseColor.rgb = mix(k, uSchuim * (.8 + .2 * g3.a * 2.), sch);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .9, sch);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vec3(0., 1., 0.) + (vec3(g1.r, .5, g1.g) + vec3(g2.g, .5, g2.r) + vec3(g3.r, .5, g3.g) - 1.5) * .8 * smoothstep(45., 8., ver)), 0.)).xyz);');
  };
  m.customProgramCacheKey = () => 'water';
  const w = new THREE.Mesh(g, m); w.position.y = y; w.receiveShadow = true; w.userData.oevers = lijst;
  return w;
}

// ---------------------------------------------------------------- effecten
const SOORT = { druppel: 0, wolk: 1, ster: 2, snipper: 3, ring: 4, vonk: 5 }, STROEF = [0.3, 3, 2, 2.4, 1, 0.8], FEEST = ['#ff5d6c', '#ffd23f', '#35b6c9', '#7bd88f', '#b98cff'];
/**
 * Vaste voorraad deeltjes, één tekenopdracht, beweegt helemaal op de videokaart. Voeg .mesh toe aan je groep.
 *   stof(x, y, z, kleur)   plons(x, y, z)   vonken(x, y, z, kleur)   sterren(x, y, z, kleur)   confetti(x, y, z)
 *   spuit(soort, x, y, z, { n, kleur, snel, omhoog, val, duur, maat, spreid })  voor iets eigens
 */
export function maakEffecten(THREE, aantal = 420) {
  const f = { position: 3, aV: 4, aT: 4, aKl: 3 }, g = new THREE.BufferGeometry(), a = {}, k = new THREE.Color(); let i = 0;
  for (const [naam, n] of Object.entries(f)) { a[naam] = new THREE.BufferAttribute(new Float32Array(aantal * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute(naam, a[naam]); }
  a.aT.array.fill(-99);
  const mesh = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTijd: klok.tijd, uHoogte: klok.hoogte, uStroef: { value: STROEF } },
    vertexShader: `attribute vec4 aV, aT; attribute vec3 aKl; varying vec4 vK; varying vec2 vS; uniform float uTijd, uHoogte, uStroef[6];
void main() {
  float s = uTijd - aT.x, l = s / aT.y; int so = int(aT.w + .5);
  if (l < 0. || l > 1.) { gl_Position = vec4(3., 3., 3., 1.); gl_PointSize = 0.; return; }
  float w = uStroef[so], f = (1. - exp(-w * s)) / w; vec3 p = position + aV.xyz * f; p.y += aV.w / w * (f - s);
  if (so == 3) p.x += sin(s * 6. + aT.x * 90.) * .12;
  float m = so == 1 ? .5 + l : so == 4 ? .25 + 1.5 * sqrt(l) : 1. - l * l * .8;
  vK = vec4(aKl, so == 1 ? .55 * (1. - l) : so == 4 ? .9 * (1. - l) : 1. - l * l * l); vS = vec2(aT.w, s * 7. + aT.x * 50.);
  vec4 q = viewMatrix * modelMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = aT.z * m * uHoogte / -q.z;
}`,
    fragmentShader: `varying vec4 vK; varying vec2 vS;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.; float d = length(q), a; int so = int(vS.x + .5); vec3 k = vK.rgb;
  if (so == 0) { a = 1. - smoothstep(.6, .8, d); k += .35 * smoothstep(.5, 0., length(q + vec2(.25, .3))); }
  else if (so == 1) a = exp(-d * d * 2.6) * (1. - smoothstep(.7, 1., d));
  else if (so == 2) { float h = atan(q.y, q.x) + vS.y * .25, r = .42 + .28 * cos(h * 5.); a = 1. - smoothstep(r, r + .08, d); k += .5 * smoothstep(.4, 0., d); }
  else if (so == 3) { float c = cos(vS.y), s = sin(vS.y); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y); a = step(abs(q.x) * (1.2 + .9 * abs(sin(vS.y * .8))), .6) * step(abs(q.y), .5); k *= .75 + .35 * abs(sin(vS.y)); }
  else if (so == 4) { q.y *= 1.45; d = length(q); a = smoothstep(.62, .8, d) * (1. - smoothstep(.86, 1., d)); }
  else { a = pow(max(0., 1. - d), 1.6) * 1.6; k += .6 * smoothstep(.35, 0., d); }
  a *= vK.a; if (a < .02) discard; gl_FragColor = vec4(k, min(a, 1.));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 5;
  function spuit(soort, x, y, z, { n = 10, kleur = '#ffffff', snel = 2, omhoog = 2, val = 6, duur = 0.8, maat = 0.2, spreid = 0.2 } = {}) {
    for (let j = 0; j < n; j++) {
      const h = Math.random() * 2 * PI, r = Math.random(), s = snel * (0.4 + 0.6 * Math.random());
      a.position.setXYZ(i, x + cos(h) * spreid * r, y, z + sin(h) * spreid * r); a.aV.setXYZW(i, cos(h) * s, omhoog * (0.45 + 0.55 * Math.random()), sin(h) * s, val);
      a.aT.setXYZW(i, klok.tijd.value, duur * (0.65 + 0.35 * Math.random()), maat * (0.65 + 0.7 * Math.random()), SOORT[soort]); k.set(Array.isArray(kleur) ? kleur[j % kleur.length] : kleur).toArray(a.aKl.array, i * 3);
      i = (i + 1) % aantal;
    }
    for (const q of Object.values(a)) q.needsUpdate = true;
  }
  return {
    mesh, spuit,
    stof: (x, y, z, kleur = '#e8d8b4') => spuit('wolk', x, y + 0.12, z, { n: 8, kleur, snel: 2.6, omhoog: 0.9, val: 0, duur: 0.7, maat: 0.5 }),
    plons(x, y, z, kleur = '#e9fbff') {
      spuit('druppel', x, y, z, { n: 26, kleur: [kleur, '#9fe3f2'], snel: 2.4, omhoog: 6.5, val: 12, duur: 1, maat: 0.2, spreid: 0.4 }); spuit('wolk', x, y + 0.2, z, { n: 7, kleur, snel: 1, omhoog: 3.4, val: 5, duur: 0.8, maat: 0.8, spreid: 0.3 });
      spuit('ring', x, y + 0.06, z, { n: 1, kleur, snel: 0, omhoog: 0, val: 0, duur: 1.1, maat: 2.4, spreid: 0 }); spuit('ring', x, y + 0.06, z, { n: 1, kleur, snel: 0, omhoog: 0, val: 0, duur: 1.9, maat: 3.4, spreid: 0 });
    },
    vonken: (x, y, z, kleur = ['#ffd23f', '#ff8a2a']) => spuit('vonk', x, y, z, { n: 16, kleur, snel: 4.2, omhoog: 3.6, val: 8, duur: 0.6, maat: 0.28 }),
    sterren: (x, y, z, kleur = '#ffe066') => { spuit('ster', x, y, z, { n: 7, kleur, snel: 3.4, omhoog: 2.8, val: 4, duur: 0.7, maat: 0.42 }); spuit('ring', x, y, z, { n: 1, kleur: '#ffffff', snel: 0, omhoog: 0, val: 0, duur: 0.3, maat: 1.5, spreid: 0 }); },
    confetti: (x, y, z) => spuit('snipper', x, y, z, { n: 46, kleur: FEEST, snel: 3.6, omhoog: 7.5, val: 5, duur: 2.6, maat: 0.22, spreid: 0.3 }),
  };
}

let VLEK = null;
// Zachte contactschaduw (maakFiguur zet hem al onder elk figuur). straal in meters.
export function maakVlek(THREE, straal = 0.62) {
  VLEK ??= Object.assign(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vU; void main() { vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vU; void main() { gl_FragColor = vec4(.05, .05, .12, .5 * smoothstep(1., .15, length(vU))); }',
  }), { userData: { gedeeld: true } });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(straal * 2, straal * 2).rotateX(-PI / 2), VLEK); m.position.y = 0.025; m.renderOrder = 1; m.name = 'vlek';
  return m;
}
// Gekleurde ring onder een speler: overal dezelfde, zodat je jezelf terugvindt.
export function spelerRing(THREE, kleur, straal = 0.68) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.draai([[straal + 0.1, 0], [straal + 0.08, 0.03], [straal + 0.02, 0.06], [straal - 0.05, 0.05], [straal - 0.07, 0]], 36), { kleur, gloei: 0.45, ruw: 0.4 });
  b.voeg(v.draai([[straal + 0.15, 0.004], [straal + 0.1, 0.03], [straal + 0.1, 0.004]], 36), { kleur: '#ffffff', gloei: 0.35 });
  return b.mesh({ schaduw: false });
}

// ---------------------------------------------------------------- beweging
// maakFiguur legt figuur.userData.leef klaar. Botten die er niet zijn worden overgeslagen, dus elk figuur gebruikt wat het heeft.
/** Stemming van een figuur: 'duw', 'juich', 'baal', 'val' of '' (gewoon). Lopen, springen en landen gaan vanzelf. */
export function stand(figuur, soort = '') { const s = figuur.userData.leef; if (s && s.stand !== soort) { s.stand = soort; s.standT = klok.tijd.value; } }

export function leef(figuur, t) {
  const s = figuur.userData.leef, B = s.botten, dt = klem(t - (s.t ?? t), 0, 0.1); s.t = t;
  figuur.getWorldPosition(s.p);
  if (!s.was) { s.was = s.p.clone(); s.grond = s.p.y; }
  const weg = hypot(s.p.x - s.was.x, s.p.z - s.was.z), vy = dt ? (s.p.y - s.was.y) / dt : 0, snel = dt && weg < 1 ? weg / dt : 0;
  s.was.copy(s.p);
  if (abs(vy) < 0.05) { if (s.los && s.p.y <= s.grond + 0.4) s.veerV -= 2.2; s.los = false; s.grond = s.p.y; } else if (s.p.y > s.grond + 0.05 || vy < -1) s.los = true;
  s.gang = mix(s.gang, klem(snel / 3), 1 - Math.exp(-dt * 10)); s.fase += min(weg, 1) * 3.4;
  s.veerV += (-180 * s.veer - 13 * s.veerV) * dt; s.veer = klem(s.veer + s.veerV * dt, -0.3, 0.3);
  const st = s.stand, x = t - s.standT, zacht = 1 - Math.exp(-dt * 14), sf = sin(s.fase), g = s.gang, juich = st === 'juich' ? 1 : 0, baal = st === 'baal' ? 1 : 0, val = st === 'val' || (s.los && vy < -3) ? 1 : 0, duw = st === 'duw' ? 1 : 0;
  const hup = juich ? abs(sin(x * 6.5)) : 0, adem = sin(t * 2.3 + s.zaad) * 0.018 * (1 - g), rek = s.veer + (s.los ? klem(abs(vy) * 0.018, 0, 0.14) : 0) + adem + (juich ? (hup - 0.4) * 0.1 : 0);
  s.lijf.scale.set(1 - rek * 0.5, 1 + rek, 1 - rek * 0.5);
  s.lijf.position.y = hup * 0.22 + abs(cos(s.fase)) * 0.05 * g;
  const zacht2 = (o, k, doel) => { if (o) o.rotation[k] = mix(o.rotation[k], doel, zacht); };
  zacht2(s.lijf, 'x', g * 0.16 + duw * 0.42 + baal * 0.12 - val * 0.3); s.lijf.rotation.z = sf * 0.07 * g;
  for (const [n, k] of [['L', -1], ['R', 1]]) {
    zacht2(B[`been${n}`], 'x', s.los || val ? 0.5 * k : sf * k * 0.85 * g);
    zacht2(B[`arm${n}`], 'x', duw ? -1.5 : val ? sin(t * 22) * k * 0.5 : baal ? 0.1 : -sf * k * 0.8 * g + sin(t * 1.7 + s.zaad) * 0.06);
    zacht2(B[`arm${n}`], 'z', k * (juich ? 2.1 + sin(x * 13) * 0.25 : val ? 2.1 + sin(t * 25 + k) * 0.4 : s.los ? 1.1 : baal ? -0.05 : 0.08 + g * 0.12));
  }
  zacht2(B.kop, 'x', baal * 0.42 - juich * 0.18 - g * 0.08 + sin(t * 1.1 + s.zaad) * 0.03); zacht2(B.kop, 'y', g > 0.1 || st ? (baal ? sin(x * 5) * 0.16 : 0) : sin(t * 0.7 + s.zaad * 2) * 0.22);
  const k = (t + s.zaad * 1.7) % 3.6, dicht = k < 0.16 ? sin(k / 0.16 * PI) : baal * 0.5;
  for (const n of ['lid', 'lid2']) if (B[n]) B[n].rotation.x = -2.5 * (1 - dicht);
  s.extra?.(B, { t, g, snel, fase: s.fase, dicht, st, x, dt });
  if (s.vlek) { const op = s.p.y - s.grond; s.vlek.position.y = 0.025 - op; s.vlek.visible = op > -0.1; s.vlek.scale.setScalar(klem(1 - op * 0.25, 0.4, 1)); }
}
// Laat alle figuren in de scene leven. js/scherm.js roept dit elk beeld aan; een minigame hoeft niets te doen.
export const leefAlles = (scene, t) => scene.traverse((o) => { if (o.userData.leef) leef(o, t); });
