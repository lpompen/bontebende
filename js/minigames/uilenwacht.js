// Uilenwacht: sluip naar de boom terwijl de uil slaapt. Oren omhoog en "oehoe" = loslaten. Wie beweegt terwijl hij
// kijkt, moet terug naar het begin. Wie het eerst over de streep is, wint.
import { Bouwer, bloem, glad, graspol, klok, maakEffecten, maakGrond, maakHorizon, maakPubliek, mix, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'uilenwacht', titel: 'Uilenwacht', uitleg: 'Sluip naar de uil, maar sta stil als hij kijkt!', duurSec: 45 };

// WAARSCHUW + DRAAI is altijd even lang; GENADE is het restje na het loslaten dat niet telt (ook voor trage wifi).
export const V = 0.45, START = 3.9, EIND = -2.4, WAARSCHUW = 0.8, DRAAI = 0.3, GENADE = 0.3, TERUG = 1.4;
// x van elke baan, per aantal spelers
const BANEN = { 2: [-2.1, 2.1], 3: [-3, 0, 3], 4: [-4.2, -1.4, 1.4, 4.2] };
const BREED = 0.8, DOOD = 0.25, NA = 1;
const tussen = (a, b) => a + Math.random() * (b - a);
const DUUR = { slaapt: () => tussen(2, 4.6), waarschuwt: () => WAARSCHUW, draait: () => DRAAI, kijkt: () => tussen(1.4, 3) };
const NA_FASE = { slaapt: 'waarschuwt', waarschuwt: 'draait', draait: 'kijkt', kijkt: 'slaapt' };

// Wat de computer deze beurt gaat doen: wanneer hij loslaat, weer vertrekt en of hij uit voorzichtigheid al eerder stopt.
function plan(s) {
  s.reactie = Math.random() < s.fout ? 1.7 : tussen(0.15, 0.8);
  s.herstart = tussen(0.15, 0.85);
  s.bang = Math.random() < s.voorzichtig ? tussen(1.4, 3) : 99;
}

export function start(spelers) {
  const staat = {
    t: 0, fase: 'slaapt', faseT: 0, faseDuur: DUUR.slaapt(), alarm: 0,
    spelers: spelers.map((s, i) => {
      const baan = BANEN[spelers.length][i];
      return { ...s, baan, x: baan, z: START, binnen: null, geraakt: 0, schrik: 0, vanX: baan, vanZ: START, fout: tussen(0.03, 0.13), voorzichtig: tussen(0.1, 0.4) };
    }),
  };
  staat.spelers.forEach(plan);
  return staat;
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  staat.faseT += dt;
  if (staat.faseT >= staat.faseDuur) {
    staat.fase = NA_FASE[staat.fase];
    staat.faseT = 0;
    staat.faseDuur = DUUR[staat.fase]();
    if (staat.fase === 'slaapt') staat.spelers.forEach(plan);
  }
  staat.alarm = staat.fase === 'slaapt' ? 0 : staat.alarm + dt;
  const kijkt = staat.fase === 'kijkt' && staat.faseT > GENADE;
  for (const s of staat.spelers) {
    if (s.binnen !== null) continue;
    if (s.schrik > 0) { s.schrik = Math.max(0, s.schrik - dt); continue; }
    const { x, y } = invoer[s.id], lang = Math.hypot(x, y);
    if (lang <= DOOD) continue;                  // wie niet telt als bewegend, komt ook niet vooruit
    const n = Math.max(1, lang);
    s.x = Math.max(s.baan - BREED, Math.min(s.baan + BREED, s.x + x / n * V * dt));
    s.z = Math.max(EIND - 0.4, Math.min(START, s.z - y / n * V * dt));
    if (kijkt) {
      s.geraakt++;
      s.vanX = s.x; s.vanZ = s.z;
      s.x = s.baan; s.z = START;
      s.schrik = TERUG;
    } else if (s.z <= EIND) s.binnen = staat.t;
  }
  return staat;
}

// Klaar als op één na iedereen binnen is, of als de tijd om is.
export function klaar(staat) {
  if (staat.t >= meta.duurSec) return true;
  const in_ = staat.spelers.filter((s) => s.binnen !== null);
  return in_.length >= staat.spelers.length - 1 && staat.t - Math.max(...in_.map((s) => s.binnen)) >= NA;
}

export function rangorde(staat) {
  // wie binnen is op volgorde van binnenkomst, daarna wie het verst is (op 10 cm)
  const maat = (s) => (s.binnen !== null ? 1e6 - s.binnen : Math.round((START - s.z) * 10));
  const maten = [...new Set(staat.spelers.map(maat))].sort((a, b) => b - a);
  return maten.map((m) => staat.spelers.filter((s) => maat(s) === m).map((s) => s.id));
}

export function bot(staat, spelerId) {
  const s = staat.spelers.find((p) => p.id === spelerId);
  const loop = s.binnen === null && (staat.fase === 'slaapt' ? staat.faseT >= s.herstart && staat.faseT < s.bang : staat.alarm < s.reactie);
  return { x: 0, y: loop ? 1 : 0, actie: false };
}

// ---------------------------------------------------------------- beeld: een maanverlicht bos met de uil op zijn stronk
const { sin, cos, PI, abs, atan2, min, max } = Math;
const UILZ = -4.25, KOPY = 1.72, GROOT = 1.3;
const THEMA = {
  zenit: '#0a1236', midden: '#1c2f66', kim: '#4a6596', zon: [-6, 12, 6], zonKleur: '#cfdcff', zonKracht: 2.6, gloed: [-0.4, 0.4, -1], gloedKleur: '#f2f6ff', maan: true,
  hemel: '#a8bdf0', bodem: '#2c3a30', vulKracht: 1.05, rand: '#8fb0ff', randKracht: 1.3, mist: [30, 90], mistKleur: '#2a3f6b', wolk: 0.35, sterren: 1, schaduw: 13,
};

// Letters van balkjes: [x0, y0, x1, y1] in een vak van 2 breed en 4 hoog.
const LETTER = {
  O: [[0, 0, 0, 4], [2, 0, 2, 4], [0, 0, 2, 0], [0, 4, 2, 4]], E: [[0, 0, 0, 4], [0, 0, 2, 0], [0, 2, 1.5, 2], [0, 4, 2, 4]],
  H: [[0, 0, 0, 4], [2, 0, 2, 4], [0, 2, 2, 2]], '!': [[1, 1.4, 1, 4], [1, 0, 1, 0.2]], Z: [[0, 4, 2, 4], [2, 4, 0, 0], [0, 0, 2, 0]],
};
function schrijf(THREE, b, tekst, maat, o) {
  [...tekst].forEach((c, i) => {
    const x = (i - (tekst.length - 1) / 2) * maat * 3.1 - maat;
    for (const [x0, y0, x1, y1] of LETTER[c]) {
      const dx = (x1 - x0) * maat, dy = (y1 - y0) * maat;
      b.voeg(new THREE.BoxGeometry(Math.hypot(dx, dy) + maat * 0.7, maat * 0.7, maat * 0.5), { pos: [x + (x0 + x1) / 2 * maat, (y0 + y1 - 4) / 2 * maat, 0], rot: [0, 0, atan2(dy, dx)], ...o });
    }
  });
  return b;
}

function bouwBos(THREE, b, r) {
  const v = vormen(THREE), s = stukken(THREE);
  // open plek van mos
  b.voeg(v.rooster(8, 64, (u, w) => { const a = w * 2 * PI; return [cos(a) * 9.3 * u, 0.004, sin(a) * 6.1 * u]; }), { laag: 'mos', maat: 1.3, relief: 0.5, kleur: '#3c6b4a', kleur2: '#5c8a55', ruw: 0.95 });
  // de eindstreep: een gevlochten touw van licht hout tussen twee lantaarns
  for (let i = 0; i < 44; i++) b.voeg(new THREE.BoxGeometry(0.29, 0.05, 0.22), { pos: [-6.15 + i * 0.286, 0.04, EIND], rot: [0, 0.5, 0], kleur: i % 2 ? '#fff4d0' : '#c9542f', gloei: i % 2 ? 0.5 : 0.1 });
  for (const x of [-6.5, 6.5]) s.lantaarn(b, [x, 0, EIND], 1.4, '#ffd27a');
  // stronk en tak van de uil, met de grote boom erachter
  b.voeg(v.draai([[1.25, 0], [0.85, 0.12], [0.72, 0.42], [0.74, 0.55], [0, 0.57]], 22), { pos: [0, 0, UILZ], laag: 'schors', maat: 0.8, kleur: '#7a5a42', kleur2: '#3f2b1d', ruw: 0.95 });
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.2; b.voeg(v.slang([[cos(a) * 0.6, 0.25, sin(a) * 0.5], [cos(a) * 1.2, 0.08, sin(a) * 0.85], [cos(a) * 1.7, -0.05, sin(a) * 1.1]], [0.16, 0.1, 0.03], { nu: 5, nv: 6 }), { pos: [0, 0, UILZ], laag: 'schors', kleur: '#6d4f3a', kleur2: '#3f2b1d' }); }
  b.voeg(v.slang([[0.4, -0.2, -6.4], [0.1, 1.4, -6.1], [-0.3, 2.8, -6.3]], [1, 0.65, 0.5], { nu: 10, nv: 14 }), { laag: 'schors', maat: 1.1, kleur: '#43352f', kleur2: '#211813', ruw: 1 });
  for (const k of [-1, 1]) b.voeg(v.slang([[0, 1.5, -6.1], [k * 1.6, 1.9, -5.7], [k * 3.1, 1.6, -5.4]], [0.3, 0.18, 0.06], { nu: 8, nv: 8 }), { laag: 'schors', kleur: '#5d4536', kleur2: '#2e2018', ruw: 1 });
  // bomen in groepjes, keien, struiken, boomstammen
  for (const [x, z, m] of [[-10.4, -2, 1.5], [-9.6, -6.4, 1.15], [-12.4, -5.4, 1.7], [-7.4, -8.6, 1.3], [-13, 2.6, 1.4], [10.2, -3.2, 1.35], [11.9, -6.8, 1.8], [8.2, -8.8, 1.1], [12.8, 1.4, 1.5], [-3.6, -10.4, 1.2], [4.4, -11, 1.4], [0.6, -12.6, 1.6], [-14.6, -10, 2], [15, -10.5, 2.1]])
    s.boom(b, [x, 0, z], m, Math.round(x * 3 + z), { kleur: '#1f4a46', kleur2: '#3d7562', stam: '#4d3a30' });
  for (const [x, z, m] of [[-8.6, -3.8, 1], [-9.4, 3.4, 1.3], [8.8, 4.2, 1.1], [9.6, -0.6, 0.9], [-5.8, -6, 0.8], [6.4, -5.8, 1.2]]) s.kei(b, [x, 0, z], m, Math.round(x + z * 5), { kleur: '#7d8aa0', kleur2: '#4a5570', mos: '#4f7f58' });
  for (const [x, z, m] of [[-7.9, -0.8, 1], [-8.3, 1.2, 0.8], [7.9, 1.8, 1.1], [8.1, -2.6, 0.9], [-3.3, -5.7, 0.9], [3.4, -5.5, 1], [-5, -7.4, 1.3], [2.2, -7.8, 1.1], [-8.9, 6.6, 1.2], [9.2, 6.8, 1]]) s.struik(b, [x, 0, z], m, Math.round(x * 2 - z), { kleur: '#28584a', kleur2: '#4d8a62', bloem: x > 0 ? '#b9a4ff' : '' });
  for (const [x, z, ry] of [[-10.2, 5.2, 0.5], [10.4, 2.8, -0.9]]) b.voeg(v.staaf(0.4, 0.36, 2.6, 14), { pos: [x, 0.36, z], rot: [PI / 2, ry, 0], laag: 'schors', kleur: '#6d4f3a', kleur2: '#3a281c' });
  // paddenstoelen die zelf licht geven
  for (const [x, z, k] of [[-6.9, 3.6, '#7ef0e0'], [-7.2, -1.9, '#ff9ecb'], [6.9, 3.1, '#ff9ecb'], [7.1, -1, '#7ef0e0'], [-2.4, -4.9, '#ffd27a'], [2.5, -4.6, '#7ef0e0'], [-6.4, -4.4, '#b9a4ff'], [6.1, -4.2, '#ffd27a'], [-9.8, 0.4, '#ffd27a'], [9.4, 2.9, '#b9a4ff'], [-4.9, -4.7, '#ff9ecb'], [4.8, -4.9, '#b9a4ff']])
    for (let i = 0; i < 3; i++) {
      const px = x + (i - 1) * 0.34 + r() * 0.12, pz = z + r() * 0.4, h = 0.22 + r() * 0.3;
      b.voeg(v.staaf(0.06, 0.045, h, 7), { pos: [px, h / 2, pz], kleur: '#e8e2d0' }).voeg(v.draai([[0, 0], [0.2, 0], [0.17, 0.09], [0.08, 0.15], [0, 0.17]], 12), { pos: [px, h, pz], schaal: 0.7 + h, kleur: k, gloei: 0.85 });
    }
}

// De zandpaden (het lichtste vlak), een startbalkje en keitjes ertussen; hangt af van het aantal spelers.
function bouwPaden(THREE, banen) {
  const v = vormen(THREE), b = new Bouwer(THREE), r = toeval(9), half = (banen[1] - banen[0]) / 2;
  for (const x of banen) {
    b.voeg(v.rooster(2, 30, (u, w) => [x + (0.5 - u) * 2.15 + 0.07 * sin(w * 21 + x), 0.018, START + 0.75 - w * (START + 0.75 - EIND + 0.55)]), { laag: 'zand', maat: 1.6, relief: 0.6, kleur: '#bd9058', kleur2: '#dcb478', ruw: 0.95 });
    b.voeg(v.blok(2, 0.07, 0.16, 0.03, 1), { pos: [x, 0.04, START + 0.6], laag: 'schors', kleur: '#8a6a48', kleur2: '#5a4028' });
  }
  for (const x of [...banen.map((q) => q - half), banen.at(-1) + half]) for (let z = EIND; z < START + 0.6; z += 0.62)
    b.voeg(v.kei(0.12 + r() * 0.08, z * 7 + x, 0.4, 7, 5), { pos: [x + (r() - 0.5) * 0.2, 0.04, z + (r() - 0.5) * 0.25], schaal: [1, 0.7, 1.2], laag: 'rots', kleur: '#7f8c9a', kleur2: '#4f5a6a' });
  return b.mesh();
}

// De uil: een lijf dat blijft zitten, een kop die 180 graden draait, en twee oorpluimen die plat liggen of omhoog staan.
// Slapend zie je zijn achterhoofd.
function bouwUil(THREE) {
  const v = vormen(THREE), uil = new THREE.Group(), veer = { laag: 'veren', maat: 0.42, relief: 0.8, ruw: 0.85 };
  const lijf = new Bouwer(THREE);
  const pels = { kleur: '#a8774c', kleur2: '#dcb583' };
  lijf.voeg(v.romp([[0.55, 0.28, 0.26], [0.7, 0.72, 0.56], [1.0, 0.82, 0.62], [1.3, 0.62, 0.5], [1.5, 0.3, 0.3]], { nu: 16, nv: 24 }), { ...veer, ...pels });
  lijf.voeg(v.kap(0.7, 0.9, 24, 8), { pos: [0, 0.98, -0.02], schaal: [0.82, 0.8, 0.94], ...veer, maat: 0.28, kleur: '#d9bd92', kleur2: '#f4e4c2' });
  for (const k of [-1, 1]) {
    lijf.voeg(v.romp([[0, 0.03, 0.03], [0.25, 0.16, 0.26], [0.6, 0.2, 0.34], [0.9, 0.1, 0.18]], { nu: 10, nv: 12 }), { pos: [k * 0.76, 0.56, 0], rot: [0, 0, k * 0.16], ...veer, maat: 0.36, kleur: '#6b4a34', kleur2: '#a8825a' });
    for (let i = -1; i <= 1; i++) lijf.voeg(v.slang([[0, 0.08, 0], [i * 0.05, 0.08, 0.2], [i * 0.08, -0.06, 0.27]], [0.07, 0.055, 0.02], { nu: 4, nv: 6 }), { pos: [k * 0.3, 0.57, 0.5], kleur: '#f0a53c' });
  }
  uil.add(lijf.mesh());

  const kop = new THREE.Group(), k = new Bouwer(THREE);
  kop.position.y = KOPY;
  k.voeg(v.bol(0.66, 28, 20), { schaal: [1.16, 0.94, 0.92], ...veer, maat: 0.34, ...pels });
  for (const z of [-1, 1]) k.voeg(v.slang([[-0.22, 0.52, z * 0.34], [0, 0.34, z * 0.56], [0.22, 0.52, z * 0.34]], 0.05, { nu: 8, nv: 6 }), { kleur: '#4c3424' });
  for (const s of [-1, 1]) {
    k.voeg(v.kap(0.4, 0.86, 24, 6), { pos: [s * 0.29, 0.02, 0.26], rot: [0, s * 0.16, 0], schaal: [1, 1.05, 0.95], laag: 'veren', maat: 0.2, kleur: '#f6e6c4', kleur2: '#dcc095' });
    k.voeg(v.ring(0.24, 0.035, 24, 8), { pos: [s * 0.3, 0.05, 0.65], kleur: '#5a3c28' });
    k.voeg(v.bol(0.22, 18, 12), { pos: [s * 0.3, 0.05, 0.6], schaal: [1, 1, 0.45], kleur: '#ffc21f', gloei: 0.5, ruw: 0.2 });
    k.voeg(v.bol(0.11, 14, 10), { pos: [s * 0.3, 0.05, 0.69], schaal: [1, 1, 0.4], kleur: '#120c14', ruw: 0.15 });
    k.voeg(v.bol(0.04, 8, 6), { pos: [s * 0.3 + 0.07, 0.12, 0.74], kleur: '#fefefe', gloei: 1.4 });
  }
  k.voeg(v.kegel(0.11, 0.3, 10), { pos: [0, -0.17, 0.68], rot: [PI * 0.9, 0, 0], schaal: [1, 1, 0.75], kleur: '#f0a53c', ruw: 0.35 });
  kop.add(k.mesh());

  // oplichtende ogen: alleen te zien als hij kijkt
  const gl = new Bouwer(THREE);
  for (const s of [-1, 1]) gl.voeg(v.ring(0.27, 0.05, 28, 8), { pos: [s * 0.3, 0.05, 0.69], kleur: '#fff3a0', gloei: 2 });
  const gloed = gl.mesh({ schaduw: false });
  kop.add(gloed);

  const oorGeo = new Bouwer(THREE).voeg(v.romp([[0, 0.2, 0.12], [0.24, 0.14, 0.08], [0.55, 0.06, 0.04], [0.74, 0.004, 0.004]], { nu: 8, nv: 10 }), { laag: 'veren', maat: 0.2, kleur: '#d08a45', kleur2: '#ffe2a0', gloei: 0.18, ruw: 0.8 }).geo();
  const oren = [-1, 1].map((s) => { const m = strooi(THREE, oorGeo, [[0, 0, 0]]); m.position.set(s * 0.46, 0.42, 0); kop.add(m); return m; });
  uil.add(kop);
  uil.position.set(0, 0, UILZ); uil.scale.setScalar(GROOT);
  return { uil, kop, oren, gloed };
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(47), poppen = new Map(), o = new THREE.Object3D(), fx = maakEffecten(THREE, 420);
  scene.add(groep);
  const b = new Bouwer(THREE);
  bouwBos(THREE, b, r);
  groep.add(b.mesh(), maakGrond(THREE, { laag: 'mos', kleur: '#22463c', kleur2: '#376050', vlak: 14, y: -0.03 }), maakHorizon(THREE, 'bomen', { kleur: '#1b3a44', kleur2: '#2d5a58', straal: 70, hoogte: 11 }), fx.mesh);

  const { uil, kop, oren, gloed } = bouwUil(THREE);
  groep.add(uil);

  // varens, gras en bloempjes rond de open plek
  const rondom = (n, f) => Array.from({ length: n }, () => { let x, z; do { x = (r() - 0.5) * 30; z = (r() - 0.55) * 22; } while ((abs(x) < 6.4 && z > -3.2 && z < 6) || (abs(x) < 2 && z < -2.6 && z > -5.4)); return f(x, z); });
  groep.add(strooi(THREE, graspol(THREE, { kleur: '#2c6a4e', kleur2: '#74b583', h: 0.5 }), rondom(260, (x, z) => [x, 0, z, 0.8 + r() * 0.8, r() * 6]), { dubbel: true, schaduw: false }));
  groep.add(strooi(THREE, bloem(THREE), rondom(70, (x, z) => [x, 0, z, 1.1, r() * 6, ['#d9ccff', '#ffd9ec', '#c8f4ff'][Math.floor(r() * 3)]]), { dubbel: true, schaduw: false }));
  groep.add(maakPubliek(THREE, [[-8, 0.2], [-7.6, -3.1], [7.7, 0], [8.4, 3.2], [-8.4, 4.3], [-2.1, -5.4], [2.9, -6.3], [7.3, -3.9]].map(([x, z]) => [x, 0, z, 0.8, atan2(-x, 3 - z)]), ['#b08a6a', '#8f9ab8', '#c9a46a', '#9a7b9e']));

  // vuurvliegjes en vleermuizen
  const vlieg = strooi(THREE, new Bouwer(THREE).voeg(v.bol(0.05, 6, 4), { kleur: '#eaff8a', gloei: 2 }).geo(), Array.from({ length: 40 }, () => [0, 0, 0]), { schaduw: false });
  const vliegPlek = rondom(40, (x, z) => [x * 0.75, 0.5 + r() * 1.3, z * 0.75, r() * 6]);
  const mb = new Bouwer(THREE).voeg(v.bol(0.12, 8, 6), { schaal: [0.8, 0.9, 1.2], kleur: '#3a2f55' });
  for (const s of [-1, 1]) mb.voeg(v.blok(0.44, 0.03, 0.2, 0.012, 1), { pos: [s * 0.3, 0.02, 0], kleur: '#4d3f70' }).voeg(v.kegel(0.04, 0.1, 5), { pos: [s * 0.06, 0.13, 0.06], kleur: '#3a2f55' });
  const muizen = strooi(THREE, mb.geo(), [0, 1, 2, 3].map(() => [0, 0, 0]), { schaduw: false });
  groep.add(vlieg, muizen);

  // tekstballon "OEHOE!" en de slaapletters, gekanteld naar de camera
  const ballon = new THREE.Group(), bb = new Bouwer(THREE);
  bb.voeg(v.blok(3.1, 1.15, 0.16, 0.5, 3), { pos: [0, 0, -0.14], kleur: '#fefefe', gloei: 0.55, ruw: 0.5 }).voeg(v.kegel(0.24, 0.75, 8), { pos: [-1.65, -0.42, -0.14], rot: [0, 0, PI * 0.68], kleur: '#fefefe', gloei: 0.55 });
  schrijf(THREE, bb, 'OEHOE!', 0.14, { kleur: '#221a4a' });
  ballon.add(bb.mesh({ schaduw: false, ontvang: false }));
  ballon.position.set(3.1, 2.35, UILZ + 0.4); ballon.rotation.x = -PI / 4;
  const zGeo = schrijf(THREE, new Bouwer(THREE), 'Z', 0.12, { kleur: '#dfe6ff', gloei: 0.9 }).geo();
  const zzz = strooi(THREE, zGeo, [0, 1, 2].map(() => [0, 0, 0]), { schaduw: false });
  groep.add(ballon, zzz);

  // licht over de paden als hij kijkt, en een bundel op wie gezien is
  const licht = (op) => new THREE.MeshBasicMaterial({ color: '#ffe98a', transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending });
  const waas = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-PI / 2), licht(0.07));
  waas.position.set(0, 0.07, 0.8); waas.scale.set(6.4, 1, 3.8);
  const kegelGeo = new THREE.CylinderGeometry(0.08, 0.85, 1, 20, 1, true).translate(0, -0.5, 0), kegelMat = licht(0.3);
  const bundels = [];
  groep.add(waas);

  function nieuwePop(s) {
    const houder = new THREE.Group(), figuur = maakFiguur(s.figuur, THREE), ring = spelerRing(THREE, figuurInfo(s.figuur).kleur, 0.6);
    const bundel = new THREE.Mesh(kegelGeo, kegelMat); bundel.visible = false;
    houder.add(figuur, ring); houder.position.set(s.x, 0, s.z); houder.rotation.y = PI; groep.add(houder, bundel); bundels.push(bundel);
    return { houder, figuur, bundel, geraakt: s.geraakt, binnen: s.binnen !== null, loop: 0 };
  }
  const oog = new THREE.Vector3(0, KOPY * GROOT, UILZ + 0.65 * GROOT), doel = new THREE.Vector3(), neer = new THREE.Vector3(0, -1, 0);
  const zet1 = (m, i, x, y, z, s = 1, ry = 0, sx = s) => { o.position.set(x, y, z); o.rotation.set(m === zzz ? -PI / 4 : 0, ry, 0); o.scale.set(sx, s, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true; };
  let faseWas = 'slaapt', draai = PI, op = 0, paden = false;

  return {
    zet(staat) {
      const k = klok.tijd.value, voorbij = staat.t > 0 && klaar(staat), f = staat.fase, alarm = f !== 'slaapt';
      const ziet = f === 'kijkt';
      if (!paden) { paden = true; groep.add(bouwPaden(THREE, staat.spelers.map((s) => s.baan))); }
      // kop: slapend achterhoofd, bij 'draait' komt het gezicht naar voren
      const wil = f === 'kijkt' ? 0 : f === 'draait' ? PI * (1 - glad(0, DRAAI, staat.faseT)) : PI;
      draai += (wil - draai) * 0.4;
      kop.rotation.y = draai;
      kop.position.y = KOPY + (alarm ? 0.05 : sin(k * 1.6) * 0.035);
      op += ((alarm ? 1 : 0) - op) * 0.35;
      oren.forEach((m, i) => { const s = i ? 1 : -1; m.rotation.z = -s * mix(1.75, 0.22, op) + (f === 'waarschuwt' ? sin(k * 30) * 0.08 : 0); m.scale.setScalar(mix(0.7, 1.15, op)); });
      gloed.visible = waas.visible = ziet;
      gloed.scale.setScalar(1 + sin(k * 9) * 0.015);
      ballon.visible = (f === 'waarschuwt' || f === 'draait') && !voorbij;
      ballon.scale.setScalar(glad(0, 0.18, staat.alarm) * (1 + sin(k * 14) * 0.04));
      if (f !== faseWas) {
        if (f === 'waarschuwt') for (const s of [-1, 1]) fx.sterren(s * 0.95, 3.1, UILZ, '#fff3c4');
        if (f === 'kijkt') for (const s of [-1, 1]) fx.vonken(s * 0.39, KOPY * GROOT, UILZ + 1.05, '#fff3a0');
        faseWas = f;
      }

      for (const s of staat.spelers) {
        if (!poppen.has(s.id)) poppen.set(s.id, nieuwePop(s));
        const p = poppen.get(s.id), h = p.houder, binnen = s.binnen !== null, u = s.schrik > 0 ? 1 - s.schrik / TERUG : 1;
        const u2 = glad(0.35, 0.95, u), x = s.schrik > 0 ? mix(s.vanX, s.x, u2) : s.x, z = s.schrik > 0 ? mix(s.vanZ, s.z, u2) : s.z;
        const dx = x - h.position.x, dz = z - h.position.z, weg = Math.hypot(dx, dz);
        h.position.x += dx * 0.4; h.position.z += dz * 0.4;
        // op de tenen: een klein waggeltje zolang hij echt vooruitkomt
        const sluip = s.schrik === 0 && !binnen && weg > 0.004;
        p.loop += sluip ? 0.22 : 0;
        h.rotation.z = sluip ? sin(p.loop) * 0.11 : h.rotation.z * 0.8;
        h.position.y = s.schrik > 0 ? sin(u2 * PI) * 1.1 : 0;
        const kijk = binnen || (s.schrik > 0 && u < 0.35) ? 0 : PI, d = kijk - h.rotation.y;
        h.rotation.y += atan2(sin(d), cos(d)) * 0.25;
        stand(p.figuur, binnen ? 'juich' : s.schrik > 0 ? (u < 0.6 ? 'val' : 'baal') : voorbij ? 'baal' : '');
        if (s.geraakt > p.geraakt) { fx.sterren(s.vanX, 1.6, s.vanZ, '#fff3a0'); fx.stof(s.vanX, 0, s.vanZ); fx.stof(s.x, 0, s.z); }
        if (binnen && !p.binnen) { fx.confetti(s.x, 1, s.z); fx.sterren(s.x, 2, s.z); }
        p.geraakt = s.geraakt; p.binnen = binnen;

        p.bundel.visible = s.schrik > 0 && u < 0.6;
        if (p.bundel.visible) {
          doel.set(s.vanX, 0.1, s.vanZ).sub(oog);
          const lang = doel.length();
          p.bundel.position.copy(oog); p.bundel.scale.set(1, lang, 1); p.bundel.quaternion.setFromUnitVectors(neer, doel.divideScalar(lang));
        }
      }

      for (let i = 0; i < 3; i++) {
        const q = (k * 0.45 + i / 3) % 1;
        zet1(zzz, i, 1.55 + q * 1.3 + sin(q * 7) * 0.12, 2 + q * 1.2, UILZ + 0.3, alarm ? 0 : min(1, q * 5) * (0.6 + q * 0.9) * (1 - glad(0.82, 1, q)));
      }
      vliegPlek.forEach(([x, y, z, q], i) => zet1(vlieg, i, x + sin(k * 0.5 + q) * 0.7, y + sin(k * 1.3 + q * 2) * 0.25, z + cos(k * 0.4 + q) * 0.6, max(0.15, sin(k * 2.2 + q * 5))));
      for (let i = 0; i < 4; i++) { const a = k * (0.18 + i * 0.03) + i * 1.7; zet1(muizen, i, cos(a) * (8.5 + i), 1.9 + sin(k * 2 + i) * 0.25, -3 + sin(a) * 5, 1, atan2(-sin(a), cos(a)), 1 - 0.45 * abs(sin(k * 11 + i))); }
    },
    weg() { thema.weg(); ruimOp(groep); if (!bundels.length) kegelGeo.dispose(); poppen.clear(); bundels.length = 0; },
  };
}
