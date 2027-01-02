// Tikkende Bom: wie de bom heeft loopt naar een ander (aanraken, of de knop als je dichtbij bent).
// Gaat hij af, dan is de houder af (confetti). De lont is steeds even willekeurig, wie hem ook vasthoudt.
// Met twee spelers is een knal niet genoeg: ieder heeft twee levens (hartjes), dus best van drie lonten.
import { Bouwer, glad, klok, maakEffecten, maakPubliek, mix, ruis, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'bomdoorgeven', titel: 'Tikkende Bom', uitleg: 'Heb jij de bom? Geef hem snel aan een ander!', duurSec: 45 };

// TERUG: zo lang kan de bom niet terug naar wie hem net weggaf (anders wordt het overgooien tussen twee).
const LOOP = 5, MET_BOM = 6.2, RAAK = 1.35, GREEP = 2.3, VAST = 0.8, PAUZE = 1.5, TERUG = 2.5;
const in_ = (staat) => staat.spelers.filter((s) => !s.uit);
const afstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Aan wie de houder de bom kwijt kan, dichtstbijzijnde eerst.
const doelen = (staat, h) => in_(staat).filter((s) => s !== h && !(staat.terug > 0 && s.id === staat.gever)).sort((a, b) => afstand(h, a) - afstand(h, b));

function geefBom(staat) {
  const over = in_(staat);
  staat.houder = over[Math.floor(Math.random() * over.length)].id;
  staat.lont = 7 + Math.random() * 4;
  staat.leeft = 0;
  staat.vast = VAST;
  staat.gever = null;
  staat.terug = 0;
  staat.knal = null;
  staat.tekst = '';
}

// Startplekken per aantal: naast elkaar, in een gelijkzijdige driehoek, op de vier hoeken.
const PLEKKEN = { 2: [[-4, 0], [4, 0]], 3: [[0, -4], [3.46, 2], [-3.46, 2]], 4: [[-4, -2.5], [4, -2.5], [-4, 2.5], [4, 2.5]] };

export function start(spelers) {
  const levens = spelers.length === 2 ? 2 : 1;
  const staat = {
    t: 0, houder: null, lont: 0, leeft: 0, vast: 0, gever: null, terug: 0, wacht: 0, knal: null, tekst: '',
    spelers: spelers.map((s, i) => { const [x, z] = PLEKKEN[spelers.length][i]; return { ...s, x, z, kijk: 0, levens, uit: false, uitT: 0, vorige: false }; }),
  };
  geefBom(staat);
  if (levens > 1) staat.tekst = 'Twee keer boem is af';
  return staat;
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  const over = in_(staat);
  for (const s of over) {
    const { x, y } = invoer[s.id], n = Math.max(1, Math.hypot(x, y)), v = s.id === staat.houder ? MET_BOM : LOOP;
    s.x = Math.max(-7.4, Math.min(7.4, s.x + x / n * v * dt));
    s.z = Math.max(-4.4, Math.min(4.4, s.z - y / n * v * dt));
    if (x || y) s.kijk = Math.atan2(x, -y);
  }
  if (staat.knal) staat.knal.leeft += dt;

  if (!staat.houder) {
    staat.wacht -= dt;
    if (staat.wacht <= 0 && over.length > 1) geefBom(staat);
  } else {
    const h = over.find((s) => s.id === staat.houder);
    staat.vast = Math.max(0, staat.vast - dt);
    staat.terug = Math.max(0, staat.terug - dt);
    staat.leeft += dt;
    staat.lont -= dt;
    if (staat.leeft > 2.5) staat.tekst = '';
    if (staat.vast === 0) {
      const druk = invoer[h.id].actie && !h.vorige;
      const doel = doelen(staat, h)[0];
      if (doel && afstand(h, doel) <= (druk ? GREEP : RAAK)) { staat.gever = h.id; staat.terug = TERUG; staat.houder = doel.id; staat.vast = VAST; }
    }
    if (staat.lont <= 0) {
      const af = staat.spelers.find((s) => s.id === staat.houder);
      af.levens -= 1;
      if (af.levens <= 0) { af.uit = true; af.uitT = staat.t; }
      staat.knal = { x: af.x, z: af.z, leeft: 0 };
      staat.tekst = af.uit ? `Boem! ${af.naam} is af` : `Boem! ${af.naam}: nog een hartje`;
      staat.houder = null;
      staat.wacht = PAUZE;
    }
  }
  for (const s of staat.spelers) s.vorige = invoer[s.id].actie;
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec || (in_(staat).length <= 1 && staat.wacht <= 0);

export function rangorde(staat) {
  const blijft = in_(staat).map((s) => s.id);
  const af = staat.spelers.filter((s) => s.uit).sort((a, b) => b.uitT - a.uitT).map((s) => s.id);
  return blijft.length ? [blijft, ...af] : af;
}

export function bot(staat, spelerId) {
  const s = staat.spelers.find((p) => p.id === spelerId), h = staat.spelers.find((p) => p.id === staat.houder);
  if (s.uit) return { x: 0, y: 0, actie: false };
  let dx = -s.x * 0.15, dz = -s.z * 0.25, actie = false;
  if (h === s) {
    const doel = doelen(staat, s)[0];
    // met twee kan hij de bom even niet kwijt: blijf de ander dan toch achterna zitten
    const jacht = doel ?? (staat.spelers.length === 2 ? in_(staat).find((p) => p !== s) : undefined);
    if (jacht) {
      dx = jacht.x - s.x; dz = jacht.z - s.z;
      actie = !!doel && staat.vast === 0 && afstand(s, doel) < GREEP && !s.vorige;
    }
  } else if (h) {
    // weg van de bom; bij een muur er langs in plaats van in de hoek
    const d = Math.max(0.5, afstand(s, h));
    dx = (s.x - h.x) / d - Math.sign(s.x) * Math.max(0, Math.abs(s.x) - 4.5) * 0.6;
    dz = (s.z - h.z) / d - Math.sign(s.z) * Math.max(0, Math.abs(s.z) - 2.5) * 0.8;
  }
  const n = Math.max(1, Math.hypot(dx, dz));
  return { x: dx / n, y: -dz / n, actie };
}

// ---------------------------------------------------------------- beeld: boven op een reuzentaart in een avondlijke feestzaal
const { sin, cos, PI, abs, hypot, atan2, sqrt, sign, floor, round, max } = Math;
const TAFEL = -2.7, LANG = 8.95, DIEP = 5.75;      // bovenkant van de taart: superellips van 17,9 bij 11,5 m, y = 0
const THEMA = {
  zenit: '#2c1f57', midden: '#5b3a8c', kim: '#c77fb0', zon: [-6, 13, 7], zonKleur: '#ffe6bd', zonKracht: 3.1, gloed: [0.3, 0.5, -1], gloedKleur: '#ffc98a',
  hemel: '#ffe3f4', bodem: '#6a4a86', vulKracht: 0.6, rand: '#a9c4ff', randKracht: 1.3, mist: [30, 95], mistKleur: '#8a5a9c', wolk: 0, sterren: 0, schaduw: 14,
};
const ZOET = ['#ff8fb6', '#ffd65c', '#5fc9d8', '#8fdc96', '#b799f2'];
// Wie af is, vliegt naar zijn eigen cakeje achter de taart. Per aantal spelers, op volgorde van de lijst.
const CAKEJES = { 2: [[-2, -8.9], [2, -8.9]], 3: [[-4, -8.6], [0, -9], [4, -8.6]], 4: [[-6, -8.3], [-2, -8.9], [2, -8.9], [6, -8.3]] }, CAKETOP = -0.72;
const LONT = 11, KRALEN = 30;                      // een volle lont duurt 11 s; zoveel kralen is hij lang
const kant = (a, r = 1) => { const c = cos(a), s = sin(a); return [LANG * r * sign(c) * abs(c) ** 0.62, DIEP * r * sign(s) * abs(s) ** 0.62]; };
// n punten op gelijke afstand langs de rand.
function langsRand(n, r) {
  const p = Array.from({ length: 721 }, (_, i) => kant(i / 720 * 2 * PI, r)), l = [0];
  for (let i = 1; i < 721; i++) l.push(l[i - 1] + hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  let j = 0; return Array.from({ length: n }, (_, i) => { while (l[j + 1] < (i + 0.5) / n * l[720]) j++; return p[j]; });
}
// Plek op de lont ten opzichte van het midden van de bom: 0 = bij de dop, 1 = het begin van een volle lont.
const lontPlek = (u) => { const a = u * 5.1; return [u * 1.45 + 0.1 * sin(a), 0.66 + 0.5 * sin(u * 2.6) + 0.1 * sin(a * 1.4), 0.1 * sin(a * 0.9)]; };

function bouwTaart(THREE, b, r) {
  const v = vormen(THREE);
  const baan = (r0, r1, o) => b.voeg(v.rooster(1, 96, (u, w) => { const [x, z] = kant(w * 2 * PI, mix(r0, r1, u)); return [x, 0.012, z]; }), { ruw: 0.4, ...o });   // u naar buiten = vlak kijkt omhoog
  // bovenkant: gladde room met banen van glazuur
  b.voeg(v.rooster(7, 96, (u, w) => { const [x, z] = kant(w * 2 * PI, 0.97 * u); return [x, 0, z]; }), { laag: 'ruis', maat: 2.4, relief: 0.35, kleur: '#ffeccb', kleur2: '#f9dcb2', ruw: 0.55 });
  baan(0.8, 0.865, { laag: 'stippen', maat: 0.62, relief: 0.3, kleur: '#ffabc8', kleur2: '#fff3e6' }); baan(0.775, 0.787, { kleur: '#8ecfdc' }); baan(0.878, 0.89, { kleur: '#8ecfdc' });
  for (let i = 0; i < 10; i++) {                  // bloem in het midden
    const a = i / 10 * 2 * PI; b.voeg(v.rooster(8, 2, (u, w) => { const k = max(0, sin(u * PI)) ** 0.8 * 0.34 * (w * 2 - 1), d = 0.75 + u * 1.5; return [cos(a) * d - sin(a) * k, 0.012, sin(a) * d + cos(a) * k]; }), { laag: 'ruis', maat: 0.9, relief: 0.3, kleur: i % 2 ? '#ff9dbf' : '#84cfdd', kleur2: i % 2 ? '#ffc6da' : '#b4e4ec', ruw: 0.35 });
    b.voeg(v.bol(0.11, 8, 5), { pos: [cos(a + PI / 10) * 2.05, 0.01, sin(a + PI / 10) * 2.05], schaal: [1, 0.45, 1], kleur: '#fff8ee', ruw: 0.3 });
  }
  for (const [x, z, m] of [[-4.6, -2.4, 1], [4.6, -2.4, -1], [-4.6, 2.4, 1], [4.6, 2.4, -1]]) {   // gespoten krullen
    for (const k of [-1, 1]) b.voeg(v.slang(Array.from({ length: 13 }, (_, i) => { const a = i * 0.72, q = 0.95 - i * 0.07; return [k * (1.05 - cos(a) * q), 0.01, sign(z) * sin(a) * q * 0.8]; }), 0.065, { nu: 26, nv: 5, plat: 0.6 }), { pos: [x, 0, z], rot: [0, m * sign(z) * 0.5, 0], kleur: k * m > 0 ? '#ff9dbf' : '#84cfdd', ruw: 0.3 });
    b.voeg(v.bol(0.16, 9, 6), { pos: [x, 0.01, z], schaal: [1, 0.5, 1], kleur: '#f0b64a', ruw: 0.3 });
  }
  b.voeg(new THREE.RingGeometry(0.5, 0.6, 40).rotateX(-PI / 2), { pos: [0, 0.013, 0], kleur: '#f0b64a', ruw: 0.4 });
  // zijkant: cake, room en jam in lagen, daarover glazuur met druipers
  const cake = { laag: 'mos', maat: 0.8, relief: 0.6, kleur: '#d99a50', kleur2: '#edba74', ruw: 0.95 };
  for (const [y0, y1, uit, o] of [[-2.5, -1.72, 0, cake], [-1.72, -1.5, 0.012, { laag: 'ruis', kleur: '#fff4df', kleur2: '#f3dfc0', ruw: 0.5 }], [-1.5, -1.36, 0.005, { laag: 'ruis', kleur: '#c93f86', kleur2: '#e76aa6', ruw: 0.25 }], [-1.36, -0.3, 0, cake]])
    b.voeg(v.rooster(2, 96, (u, w) => { const [x, z] = kant(w * 2 * PI, 0.975 + (uit + 0.005) * sin(u * PI)); return [x, mix(y0, y1, u), z]; }, true), o);
  const druip = (w) => { const q = w * 46, i = floor(q); return 0.34 + (0.16 + 0.62 * ruis(i * 7.3, 3)) * sin((q - i) * PI) ** 1.5; };
  b.voeg(v.rooster(6, 230, (u, w) => { const i = round(u * 6), d = druip(w), [x, z] = kant(w * 2 * PI, [0.955, 0.985, 1.006, 1.013, 1.016, 1.018, 0.985][i]); return [x, [0.03, 0.05, 0, -d * 0.35, -d * 0.7, -d * 0.95, -d][i], z]; }, true), { laag: 'ruis', maat: 1.5, relief: 0.15, kleur: '#ff94b8', kleur2: '#ffb3cd', ruw: 0.2 });
  // schaal met gouden rand
  b.voeg(v.rooster(4, 72, (u, w) => { const i = round(u * 4), [x, z] = kant(w * 2 * PI, [0.9, 1.1, 1.15, 1.26, 1.3][i]); return [x, TAFEL + [0.13, 0.13, 0.16, 0.37, 0.34][i], z]; }), { laag: 'ruis', kleur: '#fff9ee', kleur2: '#e9e2f4', ruw: 0.25 });
  b.voeg(v.rooster(3, 72, (u, w) => { const [x, z] = kant(w * 2 * PI, 1.27 + u * 0.045); return [x, TAFEL + 0.33 + 0.07 * sin(u * PI), z]; }), { kleur: '#f2bc4c', metaal: 0.75, ruw: 0.25 });
  // hagelslag in de buitenste strook, waar je niet loopt
  for (let i = 0; i < 130; i++) { const [x, z] = kant(r() * 2 * PI, 0.9 + r() * 0.04); b.voeg(new THREE.BoxGeometry(0.17, 0.05, 0.055), { pos: [x, 0.03, z], rot: [0, r() * 3, 0], kleur: ZOET[i % 5], ruw: 0.4 }); }
}

// cakeje: geplooid papier en een toef
function cakeje(THREE, b, x, z, m, papier, room, bes) {
  const v = vormen(THREE);
  b.voeg(v.rooster(1, 44, (u, w) => { const a = w * 2 * PI, k = (0.78 + u * 0.3) * (1 + 0.045 * (round(w * 44) % 2 ? 1 : -1)) * m; return [cos(a) * k, u * 1.05 * m, sin(a) * k]; }, true), { pos: [x, TAFEL, z], laag: 'strepen', uv: [22, 1, true], kleur: papier, kleur2: '#fff4ea', ruw: 0.7 });
  b.voeg(v.draai([[1.08, 1], [1.16, 1.18], [1.04, 1.36], [0.94, 1.38], [0.98, 1.52], [0.84, 1.72], [0.7, 1.74], [0.5, 1.9], [0, 1.95]].map(([a, c]) => [a * m, c * m]), 24), { pos: [x, TAFEL, z], laag: 'ruis', maat: 1.2, relief: 0.3, kleur: room, kleur2: '#fff6e8', ruw: 0.4 });
  for (let i = 0; i < 12; i++) { const a = i * 2.4, k = (0.82 + (i % 3) * 0.1) * m; b.voeg(new THREE.BoxGeometry(0.2, 0.07, 0.07), { pos: [x + cos(a) * k, TAFEL + (1.79 - (i % 3) * 0.17) * m, z + sin(a) * k], rot: [0, i, 0.3], kleur: ZOET[(i + 2) % 5] }); }
  if (bes) b.voeg(v.bol(0.32 * m, 12, 9), { pos: [x, TAFEL + 2.15 * m, z], kleur: bes, ruw: 0.15 }).voeg(v.slang([[0, 0.25, 0], [0.1, 0.55, 0], [0.34, 0.72, 0]], 0.035, { nu: 4, nv: 4 }), { pos: [x, TAFEL + 2.15 * m, z], kleur: '#5b8f3d' });
}

function bouwZaal(THREE, b, l, r) {
  const v = vormen(THREE), s = stukken(THREE);
  // tafelkleed, vloer en wanden
  b.voeg(v.rooster(7, 48, (u, w) => { const a = w * 2 * PI, k = 25 * u; return [cos(a) * k, TAFEL, sin(a) * k]; }), { laag: 'tegels', maat: 2.6, relief: 0.15, kleur: '#5d63bd', kleur2: '#7178cf', ruw: 0.9 });
  b.voeg(v.rooster(1, 120, (u, w) => { const a = w * 2 * PI, k = 25 + (1 - u) * 1.1 * (0.6 + 0.4 * sin(a * 30)); return [cos(a) * k, TAFEL - (1 - u) * 5.5, sin(a) * k]; }, true), { laag: 'strepen', maat: 2, kleur: '#7178cf', kleur2: '#f6e9ff', ruw: 0.9 });
  b.voeg(v.rooster(1, 48, (u, w) => { const a = w * 2 * PI, k = 24 + u * 0.9; return [cos(a) * k, TAFEL + 0.03, sin(a) * k]; }), { laag: 'stippen', maat: 0.8, kleur: '#fff4fb', kleur2: '#d8c8f0', ruw: 0.9 });
  b.voeg(new THREE.CircleGeometry(60, 40).rotateX(-PI / 2), { pos: [0, -13, 0], laag: 'hout', maat: 9, kleur: '#a56a4c', kleur2: '#6d3f30', ruw: 0.7 });
  const wand = (r0, y0, y1, o) => b.voeg(v.rooster(1, 64, (u, w) => { const a = -w * 2 * PI; return [cos(a) * r0, mix(y1, y0, u), sin(a) * r0]; }), o);
  wand(50, -2, 30, { laag: 'strepen', uv: [56, 1, true], relief: 0, kleur: '#8b5bb5', kleur2: '#a673c9', ruw: 0.95 }); wand(49.6, -13, -2, { laag: 'hout', uv: [40, 2, true], kleur: '#f0d8e6', kleur2: '#c9a3c4', ruw: 0.8 }); wand(49.3, -2.4, -1.2, { kleur: '#ffe9c4', laag: 'ruis', kleur2: '#e4bf8e', ruw: 0.5 });
  const nacht = new THREE.Color('#7a5bb8');
  for (let i = -3; i <= 3; i++) {                 // hoge ramen met een sterrennacht en gordijnen
    const a = -PI / 2 + i * 0.3, rot = [0, -a - PI / 2, 0], plus = (q, y, d) => [cos(a) * (48.8 - d) - sin(a) * q, y, sin(a) * (48.8 - d) + cos(a) * q], lijst = { rot, kleur: '#ffe9c4', ruw: 0.6 };
    b.voeg(v.blok(7, 15, 0.5, 0.4, 1), { pos: plus(0, 8.5, 0), ...lijst }); b.voeg(v.blok(6, 14, 0.5, 0.3, 1), { pos: plus(0, 8.5, 0.2), rot, kleur: '#27377e', gloei: 0.5, ruw: 0.4, tint: (c, p) => c.lerp(nacht, glad(13, 2, p.y)) });
    for (let j = 0; j < 9; j++) b.voeg(new THREE.CircleGeometry(0.09 + r() * 0.13, 5), { pos: plus((r() - 0.5) * 5.2, 4 + r() * 11, 0.5), rot, kleur: '#fff0b8', gloei: 1 });
    b.voeg(new THREE.BoxGeometry(0.35, 14, 0.3), { pos: plus(0, 8.5, 0.5), ...lijst }); b.voeg(new THREE.BoxGeometry(6, 0.35, 0.3), { pos: plus(0, 9.5, 0.5), ...lijst });
    for (const k of [-1, 1]) l.voeg(v.rooster(5, 12, (u, w) => { const q = (w - 0.5) * (2.5 - 1.2 * sin(u * PI * 0.9)); return [q + k * 0.6 * sin(u * PI * 0.9), -u * 15.5, 0.35 * sin(w * 22)]; }), { pos: plus(k * 3.4, 16.5, 0.9), rot, laag: 'stof', maat: 1.5, kleur: '#e2609b', kleur2: '#b9437f', ruw: 0.9 });
  }
  // zuurstokpalen met slingers achter de taart
  const paal = [[-14.5, -7.5], [-9.3, -12.3], [-3.2, -13.8], [3.2, -13.8], [9.3, -12.3], [14.5, -7.5]];
  for (const [x, z] of paal) {
    b.voeg(v.staaf(0.26, 0.26, 5.4, 14), { pos: [x, TAFEL + 2.7, z], laag: 'strepen', uv: [1.5, 3], kleur: '#fff4ea', kleur2: '#ff7fae', ruw: 0.25 });
    b.voeg(v.bol(0.42, 14, 10), { pos: [x, TAFEL + 5.5, z], kleur: '#ffcf55', metaal: 0.6, ruw: 0.25 }); b.voeg(v.draai([[0.9, 0], [0.85, 0.2], [0.35, 0.34]], 18), { pos: [x, TAFEL, z], kleur: '#fff4ea', ruw: 0.4 });
  }
  for (let i = 0; i < 5; i++) s.slinger(b, l, [paal[i][0], 2.5, paal[i][1]], [paal[i + 1][0], 2.5, paal[i + 1][1]], { n: 9, door: 1.1, maat: 0.7, kleuren: ZOET });
  // cadeaus: [x, z, breed, hoog, diep, draai, papier, patroon, laag, lint]
  for (const [x, z, w, h, d, ry, k, k2, laag, lint] of [[-12.6, -3.2, 3, 2.4, 3, 0.3, '#3fa7b5', '#d9f6f2', 'stippen', '#ffd65c'], [-11.2, -9.2, 3.2, 2.7, 2.8, 0.5, '#ffc94d', '#fff3c9', 'strepen', '#e2609b'], [-14.6, 0.8, 2.4, 1.8, 2.4, -0.2, '#b07be0', '#efe0ff', 'strepen', '#fff4ea'], [12.4, -4.2, 3.2, 2.5, 3, -0.35, '#e2609b', '#ffd9e8', 'stippen', '#fff4ea'], [11.6, -9.9, 2.6, 2.9, 2.6, -0.1, '#62b97a', '#dcf7dc', 'strepen', '#ffd65c'], [14.3, -0.4, 2.6, 2, 2.4, 0.3, '#5a86dc', '#dbe8ff', 'stippen', '#ffb04d'], [-6.4, -12.6, 2.4, 1.8, 2.2, 0.2, '#62b97a', '#dcf7dc', 'stippen', '#fff4ea'], [6.5, -12.7, 2.6, 2, 2.2, -0.3, '#b07be0', '#efe0ff', 'stippen', '#ffd65c'], [-12.8, 7.2, 2.6, 1.7, 2.4, 0.5, '#e2609b', '#ffd9e8', 'strepen', '#ffd65c']]) {
    const rot = [0, ry, 0], op = (y) => ({ pos: [x, TAFEL + y, z], rot }), papier = { laag, maat: 1.1, relief: 0.2, kleur: k, kleur2: k2, ruw: 0.55 }, glans = { kleur: lint, ruw: 0.3, laag: 'vezel', maat: 0.8, relief: 0.4, kleur2: lint };
    b.voeg(v.blok(w, h, d, 0.09, 1), { ...op(h / 2), ...papier }).voeg(v.blok(w + 0.16, 0.5, d + 0.16, 0.08, 1), { ...op(h - 0.2), ...papier });
    b.voeg(new THREE.BoxGeometry(0.44, h + 0.14, d + 0.22), { ...op(h / 2 + 0.03), ...glans }).voeg(new THREE.BoxGeometry(w + 0.22, h + 0.12, 0.44), { ...op(h / 2 + 0.03), ...glans });
    for (const m of [-1, 1]) for (const n of [-1, 1]) b.voeg(v.slang([[0, 0, 0], [m * 0.42, 0.42, n * 0.18], [m * 0.95, 0.36, n * 0.42], [m * 0.6, 0.06, n * 0.28], [0, 0.03, 0]], [0.1, 0.17, 0.2, 0.15, 0.08], { nu: 7, nv: 5, plat: 0.45 }), { ...op(h + 0.1), ...glans });
    b.voeg(v.bol(0.2, 9, 6), { ...op(h + 0.18), ...glans });
  }
  // sier-cakejes; die voor de afvallers komen er bij de eerste zet bij, een per speler
  cakeje(THREE, b, -16.5, -5.5, 1.3, '#ff8fb6', '#fff0c9', '#a8326f'); cakeje(THREE, b, 13, 7, 1.15, '#5fc9d8', '#ffc4d8', '#a8326f'); cakeje(THREE, b, 0, -11.8, 0.95, '#8fdc96', '#ffc4d8', '#a8326f');
  // glazen limonade met rietje, feesthoedjes, lolly's en serpentines
  const wit = new THREE.Color('#f4fbff');
  for (const [x, z, k] of [[-8.9, -11, '#ffd66a'], [9.2, -7.4, '#ff9ec4'], [15.6, 3.6, '#9fe0c0']]) {
    b.voeg(v.draai([[0.55, 0], [0.62, 0.08], [0.78, 2.3], [0.84, 2.36], [0.72, 2.3], [0.7, 2.05], [0, 2.05]], 20), { pos: [x, TAFEL, z], kleur: k, ruw: 0.1, tint: (c, p) => { if (p.y > TAFEL + 2.08) c.copy(wit); } });
    b.voeg(v.slang([[0, 0.3, 0], [0.25, 2.5, 0], [0.36, 3, 0], [0.85, 3.25, 0]], 0.09, { nu: 7, nv: 7 }), { pos: [x, TAFEL, z], laag: 'strepen', maat: 0.5, kleur: '#fff4ea', kleur2: '#e2609b', ruw: 0.3 }); b.voeg(v.staaf(0.42, 0.42, 0.12, 16), { pos: [x - 0.7, TAFEL + 2.4, z + 0.15], rot: [PI / 2, 0, 0.3], kleur: '#ffe680', ruw: 0.3 });
  }
  for (const [x, z, k] of [[-9.9, -5.9, '#5fc9d8'], [9.9, -12.6, '#ffd65c'], [10.9, 3.9, '#b799f2']]) b.voeg(v.kegel(0.75, 1.9, 20), { pos: [x, TAFEL + 0.95, z], rot: [0, 0, 0.05], laag: 'strepen', uv: [1, 3], kleur: k, kleur2: '#fff4ea', ruw: 0.5 }).voeg(v.kei(0.27, 3, 0, 8, 6), { pos: [x - 0.05, TAFEL + 1.95, z], laag: 'mos', maat: 0.3, kleur: '#ffd65c', kleur2: '#fff3c4' });
  for (const [x, z, k, h] of [[-4.2, -11.4, '#b799f2', 2.2], [4.5, -11.2, '#5fc9d8', 2.4], [-11.9, 3.9, '#8fdc96', 2], [16.4, -4.6, '#ffd65c', 2.6]]) {
    const o = { pos: [x, TAFEL + h + 0.6, z], rot: [PI / 2 - 0.5, 0, 0], ruw: 0.15 };
    b.voeg(v.staaf(0.06, 0.06, h, 6), { pos: [x, TAFEL + h / 2, z], kleur: '#fff9f0' }).voeg(v.staaf(0.8, 0.8, 0.26, 24), { ...o, kleur: k }).voeg(v.slang(Array.from({ length: 15 }, (_, i) => { const a = i * 0.95, q = 0.05 + i * 0.048; return [cos(a) * q, 0.15, sin(a) * q]; }), 0.06, { nu: 24, nv: 4 }), { ...o, kleur: '#fff9f0' });
  }
  [[-9.9, 7.4], [9.6, 7.3], [-15.6, 4.2], [12.6, 1.9], [-10.6, 1.4], [15.5, -7.4], [2.5, -11]].forEach(([x, z], i) => l.voeg(v.rooster(28, 1, (u, w) => { const q = u * 17; return [u * 2.6 - 1.3 + sin(q) * 0.3, 0.33 + cos(q) * 0.3, (w - 0.5) * 0.22 + sin(u * 4) * 0.3]; }), { pos: [x, TAFEL, z], rot: [0, r() * 6, 0], kleur: ZOET[i % 5], ruw: 0.5 }));
}

function bouwBom(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.bol(0.5, 28, 20), { laag: 'ruis', maat: 0.8, relief: 0.15, kleur: '#ffffff', kleur2: '#d9d9ec', ruw: 0.16 });   // wit: kleurt van donkerblauw naar gloeiend
  for (const [y, k] of [[0.19, '#ff6fae'], [0, '#ffd23f'], [-0.19, '#3ec9d3']]) b.voeg(v.ring(sqrt(0.25 - y * y) - 0.005, 0.042, 32, 7), { pos: [0, y, 0], rot: [PI / 2, 0, 0], schaal: [1, 1, 1.35], kleur: k, ruw: 0.3, gloei: 0.15 });
  for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI; b.voeg(new THREE.CircleGeometry(0.058, 5), { pos: [cos(a) * 0.548, 0, sin(a) * 0.548], rot: [0, PI / 2 - a, 0], kleur: '#fefefe', gloei: 0.4 }); }
  b.voeg(v.draai([[0.24, 0.42], [0.25, 0.5], [0.2, 0.53], [0.19, 0.64], [0.13, 0.67], [0, 0.66]], 18), { kleur: '#ffc83d', metaal: 0.7, ruw: 0.25 });
  return b.geo();
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(21), poppen = new Map(), o = new THREE.Object3D(), kleur = new THREE.Color(), heet = new THREE.Color('#ff3b1f');
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE), fx = maakEffecten(THREE, 560);
  bouwTaart(THREE, b, r); bouwZaal(THREE, b, l, r);
  groep.add(b.mesh(), l.mesh({ dubbel: true }), fx.mesh);

  // rand van de taart: toeven slagroom, bessen en brandende kaarsjes (niet vooraan, daar staan ze in de weg)
  const toef = new Bouwer(THREE).voeg(v.rooster(6, 18, (u, w) => { const a = w * 2 * PI, k = (0.36 * (1 - u) ** 0.7 + 0.01) * (1 + 0.17 * cos(a * 6 + u * 5)); return [cos(a) * k + u * u * 0.05, u * 0.52, sin(a) * k]; }, true), { laag: 'ruis', maat: 0.8, relief: 0.2, kleur: '#ffffff', kleur2: '#f6ecec', ruw: 0.4 }).geo();
  const rand = langsRand(52, 0.968), bes = new Bouwer(THREE).voeg(v.kei(0.2, 4, 0, 9, 7), { laag: 'stippen', maat: 0.13, relief: 1.6, kleur: '#ffffff', kleur2: '#ffe4f2', ruw: 0.25 }).geo();
  groep.add(strooi(THREE, toef, rand.map(([x, z], i) => [x, 0.02, z, 0.95, i, i % 2 ? '#fff6ea' : '#ffd3e2'])), strooi(THREE, bes, rand.filter((_, i) => i % 4 === 0).map(([x, z], i) => [x, 0.56, z, 0.95, i, i % 2 ? '#8c2f78' : '#4f63c4'])));
  const licht = new THREE.Color('#fff2b0'), kaars = new Bouwer(THREE).voeg(v.staaf(0.11, 0.11, 0.95, 10), { pos: [0, 0.47, 0], laag: 'strepen', uv: [1, 2.5], kleur: '#ffffff', ruw: 0.35, tint: (c, p, n, _, c2) => c2.setRGB(1.6, 1.5, 1.5) }).voeg(v.staaf(0.014, 0.014, 0.14, 4), { pos: [0, 1, 0], kleur: '#3a2a30' }).geo();
  const vlam = new Bouwer(THREE).voeg(v.romp([[0, 0.01, 0.01], [0.06, 0.075, 0.075], [0.16, 0.062, 0.062], [0.34, 0.004, 0.004]], { nu: 6, nv: 8 }), { kleur: '#ffb52e', gloei: 1.7, tint: (c, p) => c.lerp(licht, glad(0.2, 0.03, p.y)) }).geo();
  const kaarsen = langsRand(30, 0.93).filter(([x, z]) => z < 1.5 && abs(x) > 1.1).filter((_, i) => i % 2 === 0), vlammen = strooi(THREE, vlam, kaarsen.map(([x, z]) => [x, 1.02, z]), { schaduw: false });
  groep.add(strooi(THREE, kaars, kaarsen.map(([x, z], i) => [x, 0, z, 1, 0, ['#ef6fa5', '#3fb3c4', '#f0b23a', '#8d6fdc'][i % 4]])), vlammen);

  // ballonnen, snoepjes, lampjes en publiek op de cadeaus
  const ballon = new Bouwer(THREE).voeg(v.romp([[-0.72, 0.03, 0.03], [-0.6, 0.2, 0.2], [-0.15, 0.56, 0.56], [0.3, 0.58, 0.58], [0.62, 0.3, 0.3], [0.7, 0.01, 0.01]], { nu: 9, nv: 14 }), { kleur: '#ffffff', ruw: 0.12 }).voeg(v.kegel(0.09, 0.14, 6), { pos: [0, -0.76, 0], kleur: '#ffffff' }).voeg(v.slang([[0, -0.8, 0], [0.12, -1.6, 0.05], [-0.08, -2.4, 0]], 0.018, { nu: 6, nv: 3 }), { kleur: '#fdf6ff' }).geo();
  const tros = [[-9.6, 1, -7.6], [-10.4, 1.7, -8.2], [-9.9, 0.5, -8.6], [9.5, 1.1, -9.2], [10.3, 1.8, -8.6], [-13.6, 1.3, -1.8], [-14.4, 0.7, -2.6], [13.6, 1.2, -2.2], [14.5, 0.7, -3], [-7.6, 0.2, -11.4], [7.8, 0.3, -11.6], [-12.6, 0.1, 3.4], [12.9, 0, 5], [0.9, 0.5, -12.6]], ballonnen = strooi(THREE, ballon, tros.map(([x, y, z], i) => [x, y, z, 1, 0, ZOET[i % 5]]));
  const snoep = new Bouwer(THREE).voeg(v.bol(0.26, 12, 8), { laag: 'strepen', maat: 0.26, kleur: '#ffffff', kleur2: '#fff0f6', ruw: 0.15 }); for (const k of [-1, 1]) snoep.voeg(v.kegel(0.2, 0.26, 8), { pos: [k * 0.36, 0, 0], rot: [0, 0, k * PI / 2], kleur: '#ffffff', ruw: 0.3 });
  const snoepPlek = [[-10.2, 4.9], [-9.6, 5.7], [-11.1, 5.6], [10.2, 5.9], [11, 6.5], [9.9, 2.6], [10.6, 1.5], [-10.3, -0.9], [-10.9, -2], [10.3, -1.6], [-7.8, 7.5], [-6.9, 7.9], [3.2, 7.7], [7.2, 7.6], [-3.9, -7.5], [4, -7.5], [0.2, -7.9], [-8.4, -6.9], [8.4, -6.3]];
  groep.add(ballonnen, strooi(THREE, snoep.geo(), snoepPlek.map(([x, z], i) => [x, TAFEL + 0.25, z, 1 + r() * 0.5, r() * 6, ZOET[(i * 2) % 5]])));
  const lampen = []; for (let k = 0; k < 5; k++) for (let i = 0; i <= 16; i++) { const t = i / 16; lampen.push([mix(-34, 34, t), 15 + k * 0.8 - 20 * t * (1 - t) * (0.5 + k * 0.12), -38 + k * 6, 1, 0, i % 2 ? '#ffd884' : '#ffb0cf']); }
  groep.add(strooi(THREE, new Bouwer(THREE).voeg(v.bol(0.3, 7, 5), { kleur: '#ffffff', gloei: 1.3 }).geo(), lampen, { schaduw: false }));
  groep.add(maakPubliek(THREE, [[-13.4, -2.5, 2.45], [-11.8, -2.3, 2.45], [-12, -8.3, 2.75], [-10.5, -8.5, 2.75], [-14.6, 1.4, 1.85], [13.2, -3.5, 2.55], [11.6, -3.4, 2.55], [11.6, -9.1, 2.95], [14.3, 0.2, 2.05], [-6.4, -11.9, 1.85], [6.5, -12, 2.05], [-9.9, 3, 0.02], [-10.8, 2.5, 0.02], [10.4, 0.2, 0.02], [11.1, 0.9, 0.02], [1.8, -12.3, 0.02], [-1.8, -12.3, 0.02]].map(([x, z, h]) => [x, TAFEL + h, z, 1.15, atan2(-x, 2 - z)])));

  // de bom met zijn lont van kralen, en de gevaarring onder wie hem heeft
  const bom = new THREE.Group(), romp = strooi(THREE, bouwBom(THREE), [[0, 0, 0, 1, 0, '#232a66']]), lont = strooi(THREE, new Bouwer(THREE).voeg(v.bol(0.062, 7, 5), { laag: 'stof', maat: 0.08, kleur: '#fff0c8', kleur2: '#c98f4e', ruw: 0.9 }).geo(), Array.from({ length: KRALEN }, (_, i) => lontPlek(i / (KRALEN - 1))));
  const vb = new Bouwer(THREE); for (let i = 0; i < 6; i++) vb.voeg(new THREE.OctahedronGeometry(0.3, 0), { rot: [i * 1.05, i * 0.6, i * 0.9], schaal: [1, 0.2, 0.2], kleur: i % 2 ? '#ffe45c' : '#ff9a2f', gloei: 1.8 });
  const vonk = vb.mesh({ schaduw: false });
  bom.add(romp, lont, vonk);
  const gb = new Bouwer(THREE); for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI; gb.voeg(v.blok(0.42, 0.05, 0.13, 0.025, 1), { pos: [cos(a) * GREEP, 0.05, sin(a) * GREEP], rot: [0, PI / 2 - a, 0], kleur: '#ff4a1f', gloei: 0.7 }); }
  const gevaar = gb.mesh({ schaduw: false }), gloed = new Bouwer(THREE).voeg(new THREE.RingGeometry(0.86, 1.08, 40).rotateX(-PI / 2), { pos: [0, 0.03, 0], kleur: '#ff4a1f', gloei: 0.9 }).mesh({ schaduw: false });
  // klodders glazuur waar een bom afging
  const klodder = strooi(THREE, new Bouwer(THREE).voeg(v.rooster(3, 40, (u, w) => { const a = w * 2 * PI, k = u * (0.95 + 0.4 * sin(a * 7) * ruis(w * 20, 4) + 0.25 * sin(a * 3)); return [cos(a) * k, 0.018 + 0.05 * (1 - u ** 4), sin(a) * k]; }), { laag: 'ruis', relief: 0.2, kleur: '#ffffff', kleur2: '#fff3fa', ruw: 0.2 }).geo(), ['#b9e6ee', '#d9c8fa', '#ffe3a0'].map((k) => [0, -5, 0, 0, 0, k]), { schaduw: false });
  groep.add(bom, gevaar, gloed, klodder);

  const zetPlek = (m, i, x, y, z, s = 1, ry = 0, sy = s) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(s, sy, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true; };
  function nieuwePop(s, n) {
    const houder = new THREE.Group(), figuur = maakFiguur(s.figuur, THREE), ring = spelerRing(THREE, figuurInfo(s.figuur).kleur);
    houder.add(figuur, ring); houder.position.set(s.x, 0, s.z); groep.add(houder);
    // met twee spelers: twee hartjes voor je voeten, een grijs hartje is een knal
    const harten = n > 2 ? [] : [-0.36, 0.36].map((x) => { const m = new THREE.Mesh(hartGeo, new THREE.MeshBasicMaterial()); m.position.set(x, 0.25, 0.95); m.rotation.x = -0.75; houder.add(m); return m; });
    return { houder, figuur, ring, harten, van: null, geland: false };
  }
  const hart = new THREE.Shape();
  hart.moveTo(0, -0.24); hart.bezierCurveTo(-0.46, 0.04, -0.18, 0.36, 0, 0.1); hart.bezierCurveTo(0.18, 0.36, 0.46, 0.04, 0, -0.24);
  const hartGeo = new THREE.ShapeGeometry(hart, 10);
  let cakejes = false;
  function zetCakejes(n) {
    const cb = new Bouwer(THREE);
    CAKEJES[n].forEach(([x, z], i) => cakeje(THREE, cb, x, z, 1, ['#5fc9d8', '#b799f2', '#ffd65c', '#ff8fb6'][i], ['#ffc4d8', '#fff0c9', '#cfeee0', '#dcd0fb'][i]));
    groep.add(cb.mesh());
    cakejes = true;
  }
  const plek = new THREE.Vector3();
  let houderWas = null, knalWas = false, knallen = 0, sproei = 0, snipper = 0, gejuicht = false;

  return {
    zet(staat) {
      const t = staat.t, k = klok.tijd.value, voorbij = t > 0 && klaar(staat);
      if (!cakejes) zetCakejes(staat.spelers.length);
      staat.spelers.forEach((s, i) => {
        if (!poppen.has(s.id)) poppen.set(s.id, nieuwePop(s, staat.spelers.length));
        const p = poppen.get(s.id), h = p.houder;
        p.harten.forEach((m, j) => { m.visible = !s.uit; m.material.color.set(j < s.levens ? '#ff3355' : '#6a6478'); });
        if (s.uit) {                                // met een boog van de taart naar het eigen cakeje
          p.van ??= h.position.clone(); const u = Math.min(1, (t - s.uitT) / 1.1), [x, z] = CAKEJES[staat.spelers.length][i];
          h.position.set(mix(p.van.x, x, u), mix(0, CAKETOP, u) + sin(u * PI) * 3.2, mix(p.van.z, z, u)); h.rotation.y = u < 1 ? u * 4 * PI : 0;
          if (u === 1 && !p.geland) { p.geland = true; fx.stof(x, CAKETOP, z, '#fff0f6'); }
          stand(p.figuur, u < 1 ? 'val' : voorbij ? 'juich' : t - s.uitT < 4 ? 'baal' : ''); p.ring.visible = false; return;
        }
        h.position.x += (s.x - h.position.x) * 0.4; h.position.z += (s.z - h.position.z) * 0.4;
        const d = s.kijk - h.rotation.y; h.rotation.y += atan2(sin(d), cos(d)) * 0.3;
        stand(p.figuur, voorbij ? 'juich' : '');
        // wie de bom net weggaf is even veilig: zijn ring is groter en klopt
        p.ring.scale.setScalar(staat.terug > 0 && s.id === staat.gever ? 1.35 + sin(k * 12) * 0.1 : 1);
      });

      const h = poppen.get(staat.houder), heeft = !!h && !voorbij;
      bom.visible = gevaar.visible = gloed.visible = heeft;
      if (heeft) {
        const { x, z } = h.houder.position, tik = Math.max(0, sin(staat.leeft * (5 + staat.leeft * 0.9))), rest = Math.max(0, Math.min(1, staat.lont / LONT)), bijna = glad(2.5, 0, staat.lont);
        if (!houderWas) plek.set(x, 6, z); else if (houderWas !== staat.houder) { fx.sterren(x, 2, z); fx.stof(x, 0, z, '#fff0f6'); }
        plek.x += (x - plek.x) * 0.3; plek.z += (z - plek.z) * 0.3; plek.y += (2.45 + Math.min(1.2, hypot(x - plek.x, z - plek.z) * 0.6) - plek.y) * 0.35;
        bom.position.copy(plek); bom.rotation.set(sin(k * 3) * 0.06, sin(k * 0.8) * 0.25, sin(k * 4.3) * 0.07); bom.scale.setScalar(1.2 + tik * 0.16 + bijna * 0.16);
        romp.setColorAt(0, kleur.set('#232a66').lerp(heet, tik * (0.25 + bijna * 0.6))); romp.instanceColor.needsUpdate = true;
        lont.count = Math.max(1, Math.ceil(rest * KRALEN)); vonk.position.set(...lontPlek(rest)); vonk.rotation.set(k * 9, k * 13, 0); vonk.scale.setScalar(1 + sin(k * 34) * 0.3);
        if (k > sproei) { sproei = k + 0.05; vonk.updateWorldMatrix(true, false); const q = o.position.setFromMatrixPosition(vonk.matrixWorld); fx.spuit('vonk', q.x, q.y, q.z, { n: 2, kleur: ['#ffd23f', '#ff8a2a'], snel: 1.3, omhoog: 1.8, val: 6, duur: 0.45, maat: 0.3, spreid: 0.05 }); }
        gevaar.position.set(x, 0, z); gevaar.rotation.y = k * 0.9; gevaar.visible = staat.vast === 0 && !(staat.spelers.length === 2 && staat.terug > 0); gloed.position.set(x, 0, z); gloed.scale.setScalar(1 + tik * 0.22);
      }
      houderWas = heeft ? staat.houder : null;

      if (staat.knal && !knalWas) {
        const { x, z } = staat.knal; for (let i = 0; i < 3; i++) fx.confetti(x, 1.2 + i * 0.8, z);
        fx.spuit('wolk', x, 1.6, z, { n: 16, kleur: ['#ffe9f2', '#fff3c9', '#d9f1f5'], snel: 4.2, omhoog: 3, val: 1, duur: 0.9, maat: 1.3 }); fx.vonken(x, 2, z); fx.sterren(x, 1.8, z);
        for (const m of [2.6, 4.4]) fx.spuit('ring', x, 0.3, z, { n: 1, kleur: '#fff3c9', snel: 0, omhoog: 0, val: 0, duur: 0.8, maat: m, spreid: 0 });
        zetPlek(klodder, knallen % 3, x, knallen * 0.004, z, 1.1, knallen * 2.1); knallen++;
      }
      knalWas = !!staat.knal;
      if (voorbij && !gejuicht) { gejuicht = true; for (const s of staat.spelers) if (!s.uit) fx.confetti(s.x, 1.4, s.z); }

      // omgeving op de gedeelde klok
      tros.forEach(([x, y, z], i) => zetPlek(ballonnen, i, x + sin(k * 0.7 + i) * 0.16, y + sin(k * 1.1 + i * 1.7) * 0.16, z, 1 + (i % 3) * 0.12, sin(k * 0.4 + i) * 0.5));
      kaarsen.forEach(([x, z], i) => zetPlek(vlammen, i, x + sin(k * 7 + i * 3) * 0.012, 1.03, z, 1 + 0.12 * sin(k * 11 + i * 2), 0, 1 + 0.22 * sin(k * 13 + i * 5)));
      if (k > snipper) { snipper = k + 0.3; fx.spuit('snipper', (Math.random() - 0.5) * 26, 3.5, -7 - Math.random() * 5, { n: 1, kleur: ZOET, snel: 0.4, omhoog: 0, val: 2.2, duur: 4, maat: 0.28 }); }
    },
    weg() { thema.weg(); hartGeo.dispose(); ruimOp(groep); poppen.clear(); },
  };
}
