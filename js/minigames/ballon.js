// Ballonpompen: elke druk op de knop is een pompslag. Pompen geeft druk die vanzelf weer zakt; te veel druk = knal.
// Een knal kost wat lucht en twee tellen; daarna pomp je met een kleinere ballon gewoon verder.
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';
import { Bouwer, vormen, stukken, strooi, zetThema, maakGrond, maakHorizon, maakPubliek, maakEffecten, spelerRing, stand, glad, klok, toeval } from '../bouw.js';

export const meta = { id: 'ballon', titel: 'Ballonpompen', uitleg: 'Pomp de grootste ballon! Meter rood? Stop even, anders knalt hij.', duurSec: 30 };

// Druk 0..1. Drie slagen per seconde hou je eindeloos vol; vier of meer niet. Wie even stopt (RUST) laat de druk veel
// sneller zakken (ZAKT_RUST): pompen, even wachten, weer pompen levert het meest op. Boven ROOD telt een slag iets minder
// zwaar, zodat er ook bij zes per seconde nog anderhalve seconde is om te stoppen.
export const PER_SLAG = 0.105, IN_ROOD = 0.0975, ZAKT = 0.33, ZAKT_RUST = 0.9, RUST = 0.4, ROOD = 0.6, STRAF = 15, WACHT = 2;

export const start = (spelers) => ({
  t: 0,
  tekst: 'Pompen maar!',
  spelers: spelers.map((s) => ({ ...s, score: 0, druk: 0, uit: false, vast: false, slagT: -9, knalT: -9 })),
});

export function stap(staat, invoer, dt) {
  staat.t += dt;
  staat.tekst = staat.t < 2 ? 'Pompen maar!' : staat.t < 4.5 ? 'Rood? Even wachten!' : '';
  for (const s of staat.spelers) {
    const actie = invoer[s.id].actie, druk = actie && !s.vast;
    s.vast = actie;
    if (s.uit) {                       // even wachten op een nieuwe ballon
      if (staat.t - s.knalT >= WACHT) s.uit = false;
      continue;
    }
    s.druk = Math.max(0, s.druk - (staat.t - s.slagT > RUST ? ZAKT_RUST : ZAKT) * dt);
    if (!druk) continue;
    s.slagT = staat.t;
    s.druk += s.druk >= ROOD ? IN_ROOD : PER_SLAG;
    if (s.druk >= 1) { s.uit = true; s.knalT = staat.t; s.druk = 0; s.score = Math.max(0, s.score - STRAF); }
    else s.score++;
  }
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec;

// De grootste ballon wint.
export function rangorde(staat) {
  const groep = new Map();
  for (const s of [...staat.spelers].sort((a, b) => b.score - a.score)) groep.set(s.score, [...(groep.get(s.score) ?? []), s.id]);
  return [...groep.values()];
}

// Tikt in een vast tempo (op de klok, dus ook met vertraging veilig), houdt vanaf `grens` in tot de druk onder `laag` is.
// `eigen` is van één computerspeler: daarin onthoudt hij dat hij wacht. gretig = niet inhouden (tot de knal).
export function bot(staat, spelerId, eigen = {}) {
  const { tempo = 5, fase = 0, grens = 0.8, laag = 0.3, gretig = false } = eigen;
  const s = staat.spelers.find((p) => p.id === spelerId);
  if (s.uit || s.druk <= laag) eigen.wacht = false;
  else if (s.druk >= grens) eigen.wacht = true;
  return { x: 0, y: 0, actie: !s.uit && (gretig || !eigen.wacht) && (staat.t * tempo + fase) % 1 < 0.5 };
}

// ---- beeld: een kermisplein bij zonsondergang, met kramen, lichtjes, een draaimolen en een reuzenrad ----
const { sin, cos, abs, min, max, floor, PI } = Math;
// Evenveel podia als spelers, om het midden; met minder spelers staan ze wat ruimer.
const TUSSEN = { 2: 5.6, 3: 4.4, 4: 3.4 }, PLEK = (i, n) => (i - (n - 1) / 2) * TUSSEN[n], VZ = 0.3, BZ = -1.75, MZ = 2.05, VAKJES = 12, MOLEN = [7.2, -8.4], RAD = [-9.5, -19];
const GOUD = { kleur: '#ffc24a', kleur2: '#b8741c', metaal: 0.6, ruw: 0.32 }, FEEST = ['#ff4f5e', '#ffc21f', '#1fa6a0', '#8450d8', '#ff7d2a', '#3f86e6'];
const THEMA = {
  zenit: '#3a3f9e', midden: '#f0806e', kim: '#ffd88c', zon: [-9, 10, 6], zonKleur: '#ffc890', zonKracht: 3, gloed: [-0.55, 0.13, -1], gloedKleur: '#fff0b4',
  hemel: '#ffcdb8', bodem: '#7a4560', vulKracht: 0.5, rand: '#ff9ccf', randKracht: 1.5, mist: [36, 150], mistKleur: '#f3a884', wolk: 0.85, schaduw: 13,
};
const doosVan = (THREE) => (w, h, d) => new THREE.BoxGeometry(w, h, d);

// Kraam van bovenaf gezien: gestreept zonnescherm met schulprand, toonbank en waar erop.
function bouwKraam(THREE, b, l, [x, z], draai, k1, soort) {
  const v = vormen(THREE), doos = doosVan(THREE), c = cos(draai), s = sin(draai), op = (q, y, w) => [x + q * c + w * s, y, z - q * s + w * c], rot = [0, draai, 0];
  b.voeg(doos(2.9, 0.75, 0.7), { pos: op(0, 0.37, 0.35), rot, laag: 'hout', maat: 1, kleur: '#c9854a', kleur2: '#7a4422' }); b.voeg(doos(3.1, 0.09, 0.9), { pos: op(0, 0.78, 0.35), rot, laag: 'hout', maat: 1.3, kleur: '#f0c58a', kleur2: '#b07a42', ruw: 0.5 });
  b.voeg(doos(3, 1.9, 0.12), { pos: op(0, 0.95, -0.85), rot, laag: 'hout', maat: 1.2, kleur: '#9c5a3a', kleur2: '#5a2f20' });
  for (const k of [-1, 1]) b.voeg(v.staaf(0.05, 0.05, 1.75, 6), { pos: op(k * 1.45, 0.87, 0.72), kleur: '#fff0d6', ruw: 0.4 });
  l.voeg(v.rooster(4, 20, (u, w) => op((w - 0.5) * 3.2, 2.15 - u * 0.5 - u * u * 0.1, -0.95 + u * 1.95)), { laag: 'strepen', uv: [1, 5, true], kleur: k1, kleur2: '#fff3dc', ruw: 0.8 });
  l.voeg(v.rooster(1, 30, (u, w) => op((w - 0.5) * 3.2, 1.55 - u * (0.16 + 0.1 * abs(sin(w * PI * 10))), 1.01)), { laag: 'strepen', uv: [1, 5, true], kleur: k1, kleur2: '#fff3dc', ruw: 0.8, wind: 0.015 });
  for (let i = 0; i < 7; i++) b.voeg(v.bol(0.075, 6, 4), { pos: op(-1.5 + i * 0.5, 1.66, 1.06), kleur: '#ffe9a0', gloei: 1.1 });
  for (let i = 0; i < 8; i++) {
    const p = op(-1.2 + i * 0.34, 0.95, 0.35 + (i % 2) * 0.18), kl = FEEST[i % 6];
    if (soort === 0) { b.voeg(v.kegel(0.11, 0.26, 7), { pos: p, rot: [PI, 0, 0], laag: 'tegels', maat: 0.12, kleur: '#e8a85a', kleur2: '#b87430' }); b.voeg(v.bol(0.13, 8, 6), { pos: [p[0], p[1] + 0.18, p[2]], kleur: ['#ffb3cf', '#fff3dc', '#9be3c4'][i % 3], ruw: 0.6 }); }
    else if (soort === 1) { b.voeg(v.bol(0.17, 8, 6), { pos: [p[0], p[1] + 0.02, p[2]], laag: 'strepen', uv: [4, 1, true], kleur: kl, kleur2: '#fff3dc', ruw: 0.3 }); }
    else { b.voeg(v.staaf(0.12, 0.15, 0.26, 8), { pos: p, laag: 'strepen', uv: [5, 1, true], kleur: '#ff4f5e', kleur2: '#fff3dc' }); b.voeg(v.kei(0.17, i, 0, 7, 5), { pos: [p[0], p[1] + 0.17, p[2]], laag: 'mos', maat: 0.3, kleur: '#ffe9a8', kleur2: '#fff8dd' }); }
  }
}

function bouwPlein(THREE, b, l) {
  const v = vormen(THREE), s = stukken(THREE), doos = doosVan(THREE), r = toeval(6);
  // klinkers rondom, houten podium met een rand vol lampjes
  b.voeg(v.rooster(14, 24, (u, w) => [-17 + w * 34, -0.1, 11 - u * 23.5]), { laag: 'steen', maat: 1.5, kleur: '#8f6f8c', kleur2: '#4a3a5c', ruw: 0.9, tint: (k, p, n, q, k2) => { const f = 0.72 + 0.5 * Math.exp(-((p.x - 1) ** 2 + (p.z + 5) ** 2) / 60); k.multiplyScalar(f); k2.multiplyScalar(f); } });
  b.voeg(doos(15.4, 0.3, 6.6), { pos: [0, -0.15, -0.55], laag: 'hout', maat: 1.9, kleur: '#e2ab6c', kleur2: '#a86f3c', ruw: 0.7 });
  for (const z of [-3.9, 2.8]) b.voeg(doos(15.8, 0.24, 0.24), { pos: [0, -0.02, z], laag: 'strepen', maat: 0.8, kleur: '#d93a4a', kleur2: '#fff0d2', ruw: 0.5 });
  for (const x of [-7.8, 7.8]) b.voeg(doos(0.24, 0.24, 6.9), { pos: [x, -0.02, -0.55], laag: 'hout', maat: 0.8, kleur: '#d93a4a', kleur2: '#a82836', ruw: 0.5 });
  for (let i = 0; i < 27; i++) for (const z of [-3.9, 2.8]) b.voeg(v.bol(0.085, 6, 4), { pos: [-7.8 + i * 0.6, 0.13, z], kleur: i % 2 ? '#ffd24a' : '#ff9a1f', gloei: 0.5 });
  for (let i = 1; i < 11; i++) for (const x of [-7.8, 7.8]) b.voeg(v.bol(0.085, 6, 4), { pos: [x, 0.13, -3.9 + i * 0.61], kleur: i % 2 ? '#ffd24a' : '#ff9a1f', gloei: 0.5 });
  // kramen achter en opzij
  bouwKraam(THREE, b, l, [-7.4, -7.1], 0.12, '#e8404f', 0); bouwKraam(THREE, b, l, [-3.2, -7.5], 0.04, '#1f9a96', 1); bouwKraam(THREE, b, l, [1.4, -7.6], -0.05, '#f0a01c', 2);
  bouwKraam(THREE, b, l, [-11.8, -3.4], 0.75, '#7a48cf', 1); bouwKraam(THREE, b, l, [12.4, -3], -0.8, '#ee5d9a', 0);
  // popcornkar met grote wielen
  for (const k of [-1, 1]) { b.voeg(v.ring(0.42, 0.05, 18, 5), { pos: [10.6 + k * 0.55, 0.36, 2], rot: [0, PI / 2, 0], ...GOUD }); for (let i = 0; i < 4; i++) b.voeg(doos(0.03, 0.8, 0.05), { pos: [10.6 + k * 0.55, 0.36, 2], rot: [i * PI / 4, 0, 0], ...GOUD }); }
  b.voeg(v.blok(1, 0.7, 1.5, 0.08, 1), { pos: [10.6, 0.72, 2], laag: 'hout', kleur: '#d93a4a', kleur2: '#8f2230', ruw: 0.5 }); b.voeg(doos(0.9, 0.7, 1.3), { pos: [10.6, 1.4, 2], laag: 'mos', maat: 0.28, kleur: '#ffe7a0', kleur2: '#fff8e0', gloei: 0.25 });
  l.voeg(v.rooster(2, 12, (u, w) => [10.6 + (u - 0.5) * 1.5, 2.25 - abs(u - 0.5) * 0.7, 1.1 + w * 1.8]), { laag: 'strepen', uv: [1, 3, true], kleur: '#d93a4a', kleur2: '#fff3dc' }); for (const k of [-1, 1]) for (const q of [-1, 1]) b.voeg(v.staaf(0.03, 0.03, 1, 5), { pos: [10.6 + k * 0.45, 1.45, 2 + q * 0.65], ...GOUD });
  // tenten, palen met lichtsnoeren, vlaggen
  for (const [x, z, q, k] of [[-14.6, -9.4, 1.3, 0], [13.6, -11.2, 1.25, 3], [-15.5, 2.4, 1, 5]]) {
    l.voeg(v.draai([[1.9, 0], [1.9, 1.5], [2.15, 1.55], [1, 2.35], [0.06, 3.4]].map(([a, c]) => [a * q, c * q]), 20), { pos: [x, -0.1, z], laag: 'strepen', uv: [8, 1, true], kleur: FEEST[k], kleur2: '#fff3dc', ruw: 0.85 }); b.voeg(v.bol(0.16, 8, 6), { pos: [x, 3.4 * q, z], ...GOUD });
  }
  const paal = [[-8.6, 2.9, -4.6], [0, 3.1, -5.3], [8.6, 2.9, -4.6], [-9.4, 2.6, 2.4], [9.2, 2.6, 3.4]];
  for (const [x, h, z] of paal) { b.voeg(v.staaf(0.09, 0.06, h, 7), { pos: [x, h / 2, z], laag: 'strepen', maat: 0.5, kleur: '#d93a4a', kleur2: '#fff0d2' }); b.voeg(v.bol(0.12, 8, 6), { pos: [x, h + 0.05, z], ...GOUD }); }
  for (const [a, c, n] of [[0, 1, 11], [1, 2, 11], [0, 3, 9], [2, 4, 9]]) {
    const van = paal[a], naar = paal[c], pt = (t) => [van[0] + (naar[0] - van[0]) * t, van[1] + (naar[1] - van[1]) * t - 2.6 * t * (1 - t), van[2] + (naar[2] - van[2]) * t];
    b.voeg(v.slang([0, 0.25, 0.5, 0.75, 1].map(pt), 0.018, { nu: 12, nv: 4 }), { kleur: '#5a3040' });
    for (let i = 0; i < n; i++) { const [x, y, z] = pt((i + 0.5) / n); b.voeg(v.bol(0.1, 7, 5), { pos: [x, y - 0.1, z], schaal: [1, 1.25, 1], kleur: ['#ffc21f', '#ff5a3a', '#ff5fa8', '#22c8b0'][i % 4], gloei: 0.6, wind: 0.03 }); }
  }
  s.slinger(b, l, [-7.6, 2.3, -6], [-1.5, 2.4, -6.3], { n: 12, door: 0.35, kleuren: FEEST }); s.vlag(b, l, [-5.4, 0, -5.9], 2.1, '#ffc21f'); s.vlag(b, l, [4.1, 0, -6], 2.1, '#1fa6a0');
  // vooraan: kisten, trommel, snoepstokken en rondgewaaide snippers
  for (const [x, z, q, a] of [[-3.4, 4.5, 0.7, 0.3], [-2.7, 4.9, 0.5, -0.4], [3.9, 4.7, 0.65, 0.5]]) b.voeg(doos(q, q, q), { pos: [x, q / 2 - 0.1, z], rot: [0, a, 0], laag: 'hout', maat: 0.7, kleur: '#c9854a', kleur2: '#7a4422' });
  b.voeg(v.staaf(0.45, 0.45, 0.45, 16), { pos: [3, 0.13, 5], laag: 'strepen', uv: [6, 1, true], kleur: '#3f6fe0', kleur2: '#fff0d2' }); b.voeg(v.staaf(0.43, 0.43, 0.48, 16), { pos: [3, 0.13, 5], laag: 'ruis', kleur: '#fff3dc' }); for (const k of [-1, 1]) b.voeg(v.staaf(0.02, 0.02, 0.6, 5), { pos: [3 + k * 0.12, 0.4, 5], rot: [PI / 2, 0, k * 0.5], kleur: '#9c5a3a' });
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) { const x = k * (5.4 + i * 1.5); b.voeg(v.draai([[0.2, 0], [0.18, 0.06], [0.05, 0.1], [0.045, 0.72], [0.1, 0.78], [0, 0.86]], 9), { pos: [x, -0.1, 3.7 + i * 0.12], ...GOUD }); if (i < 3) b.voeg(v.slang([[x, 0.56, 3.7 + i * 0.12], [x + k * 0.75, 0.32, 3.76 + i * 0.12], [x + k * 1.5, 0.56, 3.82 + i * 0.12]], 0.045, { nu: 6, nv: 5 }), { laag: 'strepen', uv: [1, 6], kleur: '#d93a4a', kleur2: '#fff0d2' }); }   // afzetkoord
  for (const [x, z, k] of [[-5.2, 5.1, 1], [5.6, 5.3, 4], [0.3, 4.6, 0]]) { b.voeg(v.staaf(0.5, 0.44, 0.34, 14), { pos: [x, 0.07, z], laag: 'strepen', uv: [7, 1, true], kleur: FEEST[k], kleur2: '#fff3dc' }); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.15 * Math.sqrt(i); b.voeg(v.bol(0.14, 7, 5), { pos: [x + cos(a) * q, 0.3, z + sin(a) * q], kleur: FEEST[(i + k) % 6], ruw: 0.35 }); } }   // tobbes met gekleurde ballen
  for (let i = 0; i < 130; i++) { const k = FEEST[i % 6], voor = i % 2, x = (r() - 0.5) * (voor ? 17 : 24), z = voor ? 3.1 + r() * 5 : -4.3 - r() * 1.6; b.voeg(new THREE.PlaneGeometry(0.16, 0.1).rotateX(-PI / 2), { pos: [x, -0.085, z], rot: [0, r() * 6, 0], kleur: k }); }
}

// Draaimolen: vloer, kroon en zes zweefvisjes op stangen.
function bouwMolen(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.draai([[2.2, 0], [2.25, 0.14], [2.1, 0.22], [0, 0.22]], 26), { laag: 'hout', maat: 0.9, kleur: '#e2ab6c', kleur2: '#a86f3c' }); b.voeg(v.staaf(0.42, 0.42, 2, 12), { pos: [0, 1.1, 0], laag: 'strepen', uv: [6, 1, true], kleur: '#ffc21f', kleur2: '#fff3dc' });
  b.voeg(v.draai([[2.35, 1.78], [2.42, 2], [2.3, 2.08], [1.1, 2.4], [0.1, 2.85], [0, 2.85]], 24), { laag: 'strepen', uv: [6, 1, true], kleur: '#e8404f', kleur2: '#fff3dc', ruw: 0.6 }); b.voeg(v.bol(0.16, 8, 6), { pos: [0, 2.9, 0], ...GOUD });
  for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI; b.voeg(v.bol(0.085, 6, 4), { pos: [cos(a) * 2.4, 1.86, sin(a) * 2.4], kleur: i % 2 ? '#ffe9a0' : '#ff9a6a', gloei: 1.1 }); }
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * 2 * PI, y = 0.95 + (i % 2) * 0.22, p = (d, h, q = 0) => [cos(a) * 1.55 - sin(a) * d + cos(a) * q, y + h, sin(a) * 1.55 + cos(a) * d + sin(a) * q], kl = FEEST[i];
    b.voeg(v.staaf(0.03, 0.03, 1.75, 5), { pos: [cos(a) * 1.55, 1.05, sin(a) * 1.55], ...GOUD });
    b.voeg(v.bol(0.3, 10, 7), { pos: p(0, 0), rot: [0, -a, 0], schaal: [0.6, 0.75, 1.35], laag: 'veren', maat: 0.3, kleur: kl, kleur2: '#fff3dc', ruw: 0.4 }); b.voeg(v.kegel(0.24, 0.36, 5), { pos: p(-0.5, 0.03), richt: [-sin(a), 0, cos(a)], kleur: '#fff3dc' });
    for (const q of [-0.13, 0.13]) b.voeg(v.bol(0.06, 5, 4), { pos: p(0.28, 0.08, q), kleur: '#1a1722' });
  }
  return b.mesh();
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(14), poppen = new Map(), hulp = new THREE.Object3D(), kl = new THREE.Color(), ROODK = new THREE.Color('#ff1616'), WIT = new THREE.Color('#ffffff');
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE); bouwPlein(THREE, b, l);
  groep.add(b.mesh(), l.mesh({ dubbel: true }), maakGrond(THREE, { kleur: '#8a9a4a', kleur2: '#c9b45a', y: -0.25, vlak: 17, zaad: 5 }), maakHorizon(THREE, 'heuvels', { kleur: '#8a5a86', kleur2: '#c97f86', straal: 80, hoogte: 11, zaad: 3 }));
  const molen = bouwMolen(THREE); molen.position.set(MOLEN[0], -0.1, MOLEN[1]); groep.add(molen);
  // reuzenrad in de verte (openingsbeeld)
  const rb = new Bouwer(THREE); for (const z of [-0.5, 0.5]) { rb.voeg(v.ring(4.2, 0.11, 40, 5), { pos: [0, 0, z], kleur: '#fff3dc', ruw: 0.5 }); for (let i = 0; i < 6; i++) rb.voeg(new THREE.BoxGeometry(0.1, 8.4, 0.08), { pos: [0, 0, z], rot: [0, 0, i * PI / 6], kleur: '#e8404f', ruw: 0.5 }); }
  for (let i = 0; i < 30; i++) { const a = i / 30 * 2 * PI; rb.voeg(v.bol(0.15, 6, 4), { pos: [cos(a) * 4.2, sin(a) * 4.2, 0.62], kleur: ['#ffe08a', '#ff8fb8', '#9df0e0'][i % 3], gloei: 1.1 }); }
  rb.voeg(v.staaf(0.5, 0.5, 1.4, 12), { rot: [PI / 2, 0, 0], ...GOUD });
  const rad = rb.mesh({ schaduw: false }); rad.position.set(RAD[0], 5.2, RAD[1]); groep.add(rad);
  const voet = new Bouwer(THREE); for (const k of [-1, 1]) for (const z of [-0.8, 0.8]) voet.voeg(v.slang([[RAD[0] + k * 2.3, -0.3, RAD[1] + z], [RAD[0], 5.2, RAD[1] + z]], 0.14, { nu: 1, nv: 5 }), { kleur: '#7a48cf', ruw: 0.5 }); groep.add(voet.mesh({ schaduw: false }));
  const bak = strooi(THREE, new Bouwer(THREE).voeg(v.draai([[0.3, -0.75], [0.6, -0.6], [0.66, -0.25], [0, -0.25]], 12), { kleur: '#ffffff', kleur2: '#dddddd' }).voeg(v.kegel(0.72, 0.4, 12), { pos: [0, 0.2, 0], kleur: '#ffffff' }).voeg(v.staaf(0.04, 0.04, 0.6, 4), { pos: [0, -0.1, 0], kleur: '#fefaf2' }).geo(), Array.from({ length: 10 }, (_, i) => [0, 0, 0, 1, 0, FEEST[i % 6]]), { schaduw: false }); groep.add(bak);
  // publiek langs het podium, ballonverkoper met een tros
  const gast = []; for (let i = 0; i < 9; i++) gast.push([-7 + i * 1.28 + r() * 0.3, -0.08, -5 - r() * 0.35, 1 + r() * 0.35, (r() - 0.5) * 0.5]);
  for (const k of [-1, 1]) for (let i = 0; i < 5; i++) gast.push([k * (8.9 + (i % 2) * 0.9), -0.08, -2.6 + i * 0.85, 1 + r() * 0.3, -k * 1.3]);
  for (const x of [-1.5, -0.8, 1.6]) gast.push([x, -0.08, 4.7 + r() * 0.4, 1.05 + r() * 0.3, PI + (r() - 0.5) * 0.5]);
  gast.push([9, -0.08, -5.4, 1.5, -0.3]); groep.add(maakPubliek(THREE, gast, FEEST));
  const balG = new Bouwer(THREE).voeg(v.draai([[0.02, -0.42], [0.07, -0.36], [0.2, -0.2], [0.33, 0.06], [0.3, 0.27], [0.16, 0.4], [0, 0.43]], 12), { laag: 'strepen', uv: [3, 1, true], kleur: '#ffffff', kleur2: '#cfcfcf', ruw: 0.18 }).voeg(v.staaf(0.008, 0.008, 1, 3), { pos: [0, -0.9, 0], kleur: '#fefaf2' }).geo();
  const tros = Array.from({ length: 9 }, (_, i) => [9 + cos(i * 2.4) * 0.26 * Math.sqrt(i), 2.05 + (i % 3) * 0.2, -5.4 + sin(i * 2.4) * 0.26 * Math.sqrt(i)]), los = 7, trosM = strooi(THREE, balG, Array.from({ length: 9 + los }, (_, i) => [0, -9, 0, 1, 0, FEEST[i % 6]])); groep.add(trosM);

  // drukmeters: bord voor elk podium, twaalf vakjes van groen naar rood
  const vak = strooi(THREE, new Bouwer(THREE).voeg(v.blok(0.2, 0.36, 0.09, 0.03, 1), { kleur: '#ffffff', gloei: 0.45, ruw: 0.35 }).geo().rotateX(-0.7), Array.from({ length: 4 * VAKJES }, (_, i) => [PLEK(floor(i / VAKJES), 4) + (i % VAKJES - 5.5) * 0.225, 0.5, MZ, 1, 0, '#333333']), { schaduw: false });
  const fx = maakEffecten(THREE); groep.add(vak, fx.mesh);
  const zetPlek = (m, i, x, y, z, rx = 0, ry = 0, rz = 0) => { hulp.position.set(x, y, z); hulp.rotation.set(rx, ry, rz); hulp.scale.setScalar(1); hulp.updateMatrix(); m.setMatrixAt(i, hulp.matrix); m.instanceMatrix.needsUpdate = true; };

  const pijpGeo = new Bouwer(THREE).voeg(v.bol(0.14, 8, 6), { kleur: '#ffd257', gloei: 0.5 }).geo();
  function nieuwePop(q, i, n) {
    const x = PLEK(i, n);
    for (let j = 0; j < VAKJES; j++) zetPlek(vak, i * VAKJES + j, x + (j - 5.5) * 0.225, 0.5, MZ);   // meter voor dit podium
    vak.count = n * VAKJES;
    const { kleur } = figuurInfo(q.figuur), s = new Bouwer(THREE), houder = new THREE.Group(), figuur = maakFiguur(q.figuur, THREE), ring = spelerRing(THREE, kleur), donker = `#${new THREE.Color(kleur).multiplyScalar(0.55).getHexString()}`;
    // podium in spelerskleur, gouden rand, lampjes
    s.voeg(v.draai([[1.56, 0], [1.56, 0.12], [1.48, 0.2], [1.44, 0.24], [0, 0.24]], 30), { pos: [x, 0, VZ], laag: 'strepen', uv: [9, 1, true], kleur, kleur2: donker, ruw: 0.45 }); s.voeg(v.draai([[1.38, 0.24], [1.36, 0.27], [0, 0.27]], 26), { pos: [x, 0, VZ], laag: 'hout', maat: 1.1, kleur: '#ffe0ae', kleur2: '#c08a50', ruw: 0.6 }); s.voeg(v.ring(1.45, 0.06, 30, 5), { pos: [x, 0.24, VZ], rot: [PI / 2, 0, 0], ...GOUD });
    // pomp: voet, cilinder met glanzende banden, kraag
    const px = x + 0.62, pz = VZ + 0.35;
    s.voeg(v.draai([[0.4, 0.27], [0.36, 0.37], [0.24, 0.4], [0.21, 1.12], [0.25, 1.16], [0.25, 1.22], [0.07, 1.25], [0, 1.25]], 16), { pos: [px, 0, pz], laag: 'metaal', maat: 0.9, kleur, kleur2: donker, metaal: 0.35, ruw: 0.3 }); for (const y of [0.52, 1.02]) s.voeg(v.ring(0.235, 0.035, 16, 5), { pos: [px, y, pz], rot: [PI / 2, 0, 0], ...GOUD });
    // slang naar de vulpijp waar de ballon op zit
    const bocht = [[px + 0.2, 0.45, pz], [px + 0.55, 0.3, pz - 0.35], [px + 0.45, 0.16, pz - 1.2], [x + 0.35, 0.16, BZ + 0.55], [x, 0.3, BZ]];
    s.voeg(v.slang(bocht, 0.075, { nu: 16, nv: 7 }), { laag: 'strepen', uv: [1, 16], kleur: '#3a3350', kleur2: '#6a5f88', ruw: 0.6 }); s.voeg(v.draai([[0.42, 0], [0.36, 0.14], [0.17, 0.2], [0.13, 0.5], [0.17, 0.54], [0, 0.54]], 16), { pos: [x, 0, BZ], ...GOUD });
    // bord van de drukmeter
    s.voeg(v.blok(2.96, 0.62, 0.14, 0.07, 2), { pos: [x, 0.43, MZ - 0.05], rot: [-0.7, 0, 0], ...GOUD }); s.voeg(new THREE.BoxGeometry(2.78, 0.46, 0.14), { pos: [x, 0.45, MZ - 0.035], rot: [-0.7, 0, 0], kleur: '#2a1c38', ruw: 0.6 }); for (const k of [-1, 1]) s.voeg(v.staaf(0.06, 0.06, 0.4, 6), { pos: [x + k * 1.1, 0.2, MZ - 0.1], ...GOUD });
    const greep = new Bouwer(THREE).voeg(v.staaf(0.045, 0.045, 0.75, 7), { pos: [0, -0.3, 0], kleur: '#dfe6f2', metaal: 0.7, ruw: 0.25 }).voeg(v.slang([[-0.36, 0.05, 0], [-0.15, 0.1, 0], [0.15, 0.1, 0], [0.36, 0.05, 0]], 0.075, { nu: 6, nv: 7 }), { kleur, ruw: 0.35 }).mesh(); greep.position.set(px, 1.75, pz);
    const ballon = strooi(THREE, new Bouwer(THREE).voeg(v.draai([[0.1, -1.24], [0.15, -1.2], [0.07, -1.12], [0.2, -1.02], [0.55, -0.74], [0.9, -0.25], [1, 0.16], [0.93, 0.56], [0.68, 0.9], [0.34, 1.07], [0, 1.11]], 26), { laag: 'strepen', uv: [5, 1, true], relief: 0, kleur: '#ffffff', kleur2: '#c4c4c4', ruw: 0.14 }).voeg(v.bol(0.17, 8, 6), { pos: [-0.5, 0.62, 0.55], rot: [-0.6, -0.5, 0.5], schaal: [0.7, 1.5, 0.3], kleur: '#fefefe', gloei: 0.5, ruw: 0.1 }).geo(), [[x, 0, BZ, 1, 0, kleur]]);
    // uitroepteken dat boven de ballon springt zolang de druk te hoog is
    const pasop = new Bouwer(THREE).voeg(v.draai([[0.1, 0.28], [0.13, 0.34], [0.2, 0.95], [0.12, 1.06], [0, 1.08]], 10), { kleur: '#ff0a06', gloei: 0.35 }).voeg(v.bol(0.15, 9, 7), { pos: [0, 0.1, 0], kleur: '#ff0a06', gloei: 0.35 }).mesh(); pasop.visible = false;
    const prop = strooi(THREE, pijpGeo, [[0, -9, 0]], { schaduw: false }), pad = new THREE.CatmullRomCurve3(bocht.map((p) => new THREE.Vector3(...p)));
    figuur.position.set(x - 0.5, 0.27, VZ + 0.3); figuur.rotation.y = 0.75; ring.position.set(x - 0.5, 0.27, VZ + 0.3);
    houder.add(s.mesh(), figuur, ring, greep, ballon, pasop, prop); groep.add(houder);
    return { x, figuur, greep, ballon, pasop, prop, pad, kleur, r: 0.42, uit: q.uit, slagT: q.slagT, slag: -9, rook: 0 };
  }
  let gejuicht = false, bel = 0;

  return {
    zet(staat) {
      const t = klok.tijd.value, voorbij = staat.t > 0 && klaar(staat), beste = max(...staat.spelers.map((q) => q.score));
      staat.spelers.forEach((q, i) => {
        if (!poppen.has(q.id)) poppen.set(q.id, nieuwePop(q, i, staat.spelers.length));
        const p = poppen.get(q.id), rood = !q.uit && !voorbij && q.druk >= ROOD, erg = q.uit ? 0 : glad(0.35, 1, q.druk), groot = 0.42 + min(q.score, 210) * 0.0044;
        if (q.slagT > p.slagT) { p.slagT = q.slagT; p.slag = t; }
        if (q.uit && !p.uit) {          // knal
          const y = 0.55 + p.r * 1.2; p.r = 0.06;
          fx.spuit('snipper', p.x, y, BZ, { n: 34, kleur: [p.kleur, '#fff3dc', p.kleur], snel: 5, omhoog: 4.5, val: 7, duur: 1.5, maat: 0.34, spreid: 0.5 }); fx.spuit('wolk', p.x, y, BZ, { n: 9, kleur: '#fff3e0', snel: 2.6, omhoog: 1.6, val: 0, duur: 0.6, maat: 1, spreid: 0.4 });
          fx.spuit('ring', p.x, y, BZ, { n: 1, kleur: '#ffffff', snel: 0, omhoog: 0, val: 0, duur: 0.45, maat: 4, spreid: 0 }); fx.vonken(p.x, y, BZ);
        }
        if (!q.uit && p.uit) fx.sterren(p.x, 0.9, BZ, p.kleur);
        p.uit = q.uit;
        // de ballon: groeit per slag, kleurt rood en trilt bij gevaar; na een knal blaast de nieuwe zich langzaam op
        const na = q.uit ? (staat.t - q.knalT) / WACHT : 1, doel = q.uit ? 0.06 + (groot - 0.06) * glad(0.45, 1, na) : groot, sinds = t - p.slag, pof = sinds < 0.22 ? sin(sinds / 0.22 * PI) * 0.07 : 0;
        p.r += (doel - p.r) * 0.25;
        const tril = rood ? 0.055 : erg * 0.015, b2 = p.r * (1 + pof + (rood ? 0.03 * sin(t * 26) : 0));
        hulp.position.set(p.x + sin(t * 61 + i) * tril, 0.52 + b2 * 1.2, BZ + sin(t * 53 + i) * tril); hulp.rotation.set(0, 0.35, sin(t * 1.3 + i) * 0.05); hulp.scale.set(b2, b2 * (1 - pof * 0.6), b2); hulp.updateMatrix();
        p.ballon.setMatrixAt(0, hulp.matrix); p.ballon.instanceMatrix.needsUpdate = true; p.ballon.setColorAt(0, kl.set(p.kleur).lerp(ROODK, rood ? 0.6 + 0.3 * sin(t * 18) : erg * 0.35)); p.ballon.instanceColor.needsUpdate = true;
        p.pasop.visible = rood; if (rood) { p.pasop.position.set(p.x + 1.05 + p.r * 0.35, 1.5 + abs(sin(t * 7)) * 0.3, BZ + 0.8); p.pasop.rotation.set(-0.5, 0, sin(t * 14) * 0.15); if (t > p.rook) { p.rook = t + 0.12; fx.spuit('wolk', p.x, 0.5, BZ + 0.1, { n: 1, kleur: '#ffffff', snel: 1.6, omhoog: 0.8, val: 0, duur: 0.5, maat: 0.35 }); } }
        // pomp, luchtprop door de slang, figuur
        p.greep.position.y = 1.75 - (sinds < 0.16 ? sin(sinds / 0.16 * PI) * 0.42 : 0);
        if (sinds < 0.3) { p.pad.getPointAt(min(1, sinds / 0.3), hulp.position); zetPlek(p.prop, 0, hulp.position.x, hulp.position.y, hulp.position.z); } else zetPlek(p.prop, 0, 0, -9, 0);
        stand(p.figuur, voorbij ? (q.score === beste ? 'juich' : 'baal') : q.uit ? (na < 0.35 ? 'val' : 'baal') : sinds < 0.3 ? 'duw' : '');
        // meter: groen, oranje, rood; tijdens het wachten vult hij blauw met de nieuwe ballon
        for (let j = 0; j < VAKJES; j++) {
          const f = (j + 0.5) / VAKJES, aan = f < (q.uit ? na : q.druk), zone = q.uit ? '#58c8ff' : f > ROOD ? '#ff0a06' : f > 0.35 ? '#ff9a08' : '#2cc844';
          vak.setColorAt(i * VAKJES + j, kl.set(zone).multiplyScalar(aan ? (f > ROOD && !q.uit ? 0.85 + 0.25 * sin(t * 18) : 1) : 0.1));
        }
      });
      vak.instanceColor.needsUpdate = true;
      if (voorbij && !gejuicht) { gejuicht = true; staat.spelers.forEach((q, i) => { if (q.score === beste) fx.confetti(poppen.get(q.id).x - 0.5, 1.5, VZ + 0.3); }); }

      // omgeving op de gedeelde klok: molen, rad, tros en losse ballonnen, popcorn
      molen.rotation.y = t * 0.55; rad.rotation.z = -t * 0.16;
      for (let i = 0; i < 10; i++) { const a = -t * 0.16 + i / 10 * 2 * PI; zetPlek(bak, i, RAD[0] + cos(a) * 4.2, 5.2 + sin(a) * 4.2, RAD[1], 0, 0, sin(t * 1.4 + i) * 0.1); }
      tros.forEach(([x, y, z], i) => zetPlek(trosM, i, x + sin(t * 1.1 + i) * 0.06, y + sin(t * 1.6 + i) * 0.03, z, 0, i, sin(t * 1.1 + i) * 0.1));
      for (let i = 0; i < los; i++) { const f = (t * 0.045 + i * 0.29) % 1; zetPlek(trosM, 9 + i, -16 + ((i * 11) % 31) + sin(t * 0.6 + i) * 0.7, 0.5 + f * 15, -11 - (i % 3) * 3, 0, i, sin(t + i) * 0.1); }
      if (t > bel) { bel = t + 0.14; fx.spuit('snipper', 10.6, 1.8, 2, { n: 1, kleur: '#fff3c4', snel: 0.7, omhoog: 2.4, val: 8, duur: 0.7, maat: 0.17 }); }
    },
    weg() { thema.weg(); ruimOp(groep); poppen.clear(); },
  };
}
