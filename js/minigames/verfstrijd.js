// Verfstrijd: waar je loopt kleurt de dansvloer in jouw kleur en patroon, ook over die van een ander heen.
// Wie na 40 s de meeste tegels heeft wint. Alleen sturen. Twee, drie of vier spelers.
import { Bouwer, klok, maakEffecten, maakHorizon, maakPubliek, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'verfstrijd', titel: 'Verfstrijd', uitleg: 'Loop over de vloer en kleur zo veel mogelijk tegels!', duurSec: 40 };

const KOL = 14, RIJ = 9, SNEL = 5, X = 6.8, Z = 4.3, DUW = 0.8;
// Startplekken per aantal: tegenover elkaar, een gelijkzijdige driehoek, de vier hoeken.
const PLEKKEN = {
  2: [[-6.5, 0], [6.5, 0]],
  3: [[-4.8, 0], [2.4, -4.16], [2.4, 4.16]],
  4: [[-6.5, -4], [6.5, -4], [-6.5, 4], [6.5, 4]],
};
// Zuilen van luidsprekers (kolom, rij in een kwart van de vloer); gespiegeld, dus voor elke kant gelijk.
const OPSTELLING = [[], [[3, 2]], [[4, 4]], [[2, 2], [5, 1]], [[5, 3]]];
const tegel = (x, z) => Math.floor(z + RIJ / 2) * KOL + Math.floor(x + KOL / 2);
const midden = (i) => [i % KOL - (KOL - 1) / 2, Math.floor(i / KOL) - (RIJ - 1) / 2];
const klem = (v, m) => Math.max(-m, Math.min(m, v));

// Per as, zodat je langs een zuil glijdt.
function loop(staat, s, dx, dz) {
  const x = klem(s.x + dx, X), z = klem(s.z + dz, Z);
  if (!staat.blok.includes(tegel(x, s.z))) s.x = x;
  if (!staat.blok.includes(tegel(s.x, z))) s.z = z;
}

export function start(spelers) {
  const blok = new Set();
  for (const [c, r] of OPSTELLING[Math.floor(Math.random() * OPSTELLING.length)])
    for (const k of [c, KOL - 1 - c]) for (const q of [r, RIJ - 1 - r]) blok.add(q * KOL + k);
  // wie waar begint is elk potje anders; de driehoek wijst soms met de punt naar rechts
  const plek = [...PLEKKEN[spelers.length]], punt = spelers.length === 3 && Math.random() < 0.5 ? -1 : 1;
  for (let i = plek.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [plek[i], plek[j]] = [plek[j], plek[i]]; }
  return {
    t: 0, tekst: '', vloer: '0'.repeat(KOL * RIJ), blok: [...blok],
    spelers: spelers.map((s, i) => {
      const x = plek[i][0] * punt, z = plek[i][1];
      return { ...s, x, z, kijk: Math.atan2(-x, -z), score: 0, slim: Math.random(), zaad: Math.floor(Math.random() * 1e6) };   // aard van de computer, per potje getrokken
    }),
  };
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  const sp = staat.spelers;
  for (const s of sp) {
    const { x, y } = invoer[s.id], n = Math.max(1, Math.hypot(x, y));
    loop(staat, s, x / n * SNEL * dt, -y / n * SNEL * dt);
    if (x || y) s.kijk = Math.atan2(x, -y);
  }
  // zacht opzij duwen: eerst alles verzamelen, dan pas verplaatsen
  const duw = sp.map((s) => {
    let dx = 0, dz = 0;
    for (const a of sp) {
      const d = Math.hypot(s.x - a.x, s.z - a.z);
      if (a !== s && d > 0 && d < DUW) { const k = (DUW - d) * 0.15 / d; dx += (s.x - a.x) * k; dz += (s.z - a.z) * k; }
    }
    return [dx, dz];
  });
  sp.forEach((s, i) => loop(staat, s, ...duw[i]));
  // Staan er twee op dezelfde tegel, dan blijft die zoals hij was: niemand wint op volgorde.
  const op = sp.map((s) => tegel(s.x, s.z)), vloer = [...staat.vloer];
  op.forEach((i, p) => { if (op.indexOf(i) === p && op.lastIndexOf(i) === p) vloer[i] = String(p + 1); });
  staat.vloer = vloer.join('');
  sp.forEach((s, p) => { s.score = vloer.filter((v) => v === String(p + 1)).length; });
  const rest = meta.duurSec - staat.t;
  staat.tekst = rest <= 5 && rest > 1e-6 ? String(Math.ceil(rest - 1e-6)) : '';
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec - 1e-6;

export function rangorde(staat) {
  return [...new Set(staat.spelers.map((s) => s.score))].sort((a, b) => b - a)
    .map((n) => staat.spelers.filter((s) => s.score === n).map((s) => s.id));
}

// Kiest de meest lonende tegel die niet van hem is: dichtbij, in zijn looprichting, met meer te halen eromheen.
// Slimme computers kijken meer naar buren en pakken liever van de koploper.
export function bot(staat, spelerId) {
  const p = staat.spelers.findIndex((s) => s.id === spelerId), s = staat.spelers[p], mijn = String(p + 1), vloer = staat.vloer;
  // alle koplopers tellen: bij gelijke stand niet steeds dezelfde plek aanvallen
  const top = Math.max(...staat.spelers.filter((a) => a !== s).map((a) => a.score)), kop = (v) => v !== '0' && staat.spelers[v - 1].score === top;
  const vrij = (i) => i >= 0 && i < vloer.length && !staat.blok.includes(i) && vloer[i] !== mijn;
  const hx = Math.sin(s.kijk), hz = Math.cos(s.kijk), beurt = Math.floor(staat.t / 1.5);
  let beste = -Infinity, dx = 0, dz = 0;
  for (let i = 0; i < vloer.length; i++) {
    if (!vrij(i)) continue;
    const [x, z] = midden(i), ex = x - s.x, ez = z - s.z, d = Math.hypot(ex, ez);
    if (d < 0.3) continue;
    const buren = vrij(i - KOL) + vrij(i + KOL) + (i % KOL > 0 && vrij(i - 1)) + (i % KOL < KOL - 1 && vrij(i + 1));
    let w = (1 + 0.35 * s.slim * buren + (kop(vloer[i]) ? 0.8 * s.slim : 0)) / (d + 1.2) + 0.14 * (ex * hx + ez * hz) / d;
    if (staat.spelers.some((a) => a !== s && Math.hypot(x - a.x, z - a.z) < d * 0.7)) w *= 0.6;
    w += (Math.sin(i * 12.9898 + s.zaad + beurt * 78.233) * 43758.5453 % 1) * 0.15 * (1.2 - s.slim);
    if (w > beste) { beste = w; dx = ex / d; dz = ez / d; }
  }
  // om een zuil heen
  for (const a of [0, 1.1, -1.1, 2, -2]) {
    const x = dx * Math.cos(a) - dz * Math.sin(a), z = dx * Math.sin(a) + dz * Math.cos(a);
    if (!staat.blok.includes(tegel(klem(s.x + x * 0.7, X), klem(s.z + z * 0.7, Z)))) { dx = x; dz = z; break; }
  }
  return { x: klem(dx, 1), y: klem(-dz, 1), actie: false };
}

// ---------------------------------------------------------------- beeld: een dansvloer op een dakterras bij nacht
const { sin, cos, PI, abs, floor, min } = Math;
const THEMA = {
  zenit: '#0b1038', midden: '#2b2a6b', kim: '#8a4f8f', zon: [-6, 14, 7], zonKleur: '#d6dcff', zonKracht: 2.3, gloed: [0.45, 0.4, -1], gloedKleur: '#fff2d0', maan: true,
  hemel: '#b9c4ff', bodem: '#5a3a66', vulKracht: 1.1, rand: '#ff9ad5', randKracht: 1, mist: [34, 130], mistKleur: '#4a3670', wolk: 0.35, sterren: 1, schaduw: 13,
};
const NEON = ['#ff4fa0', '#3fe0ff', '#ffd23f', '#8cff7a', '#b98cff'];
const ZUILZ = -5.75, STRAAT = -13;

// Vier patronen, plat op een tegel van 1 x 1: strepen, stippen, ruiten, golven.
function patronen(THREE) {
  const v = vormen(THREE), maak = (bouw) => { const b = new Bouwer(THREE); bouw((geo, o) => b.voeg(geo, { kleur: '#ffffff', ruw: 0.5, gloei: 0.25, ...o })); return b.geo(); };
  const vlak = (b, d) => new THREE.PlaneGeometry(b, d).rotateX(-PI / 2);
  return [
    maak((voeg) => { for (const k of [-1, 0, 1]) voeg(vlak(k ? 0.62 : 1.02, 0.11), { pos: [k * 0.2, 0, k * 0.2], rot: [0, PI / 4, 0] }); }),
    maak((voeg) => { for (const [x, z] of [[-0.22, -0.22], [0.22, -0.22], [0, 0], [-0.22, 0.22], [0.22, 0.22]]) voeg(new THREE.CircleGeometry(0.095, 10).rotateX(-PI / 2), { pos: [x, 0, z] }); }),
    maak((voeg) => { voeg(new THREE.RingGeometry(0.24, 0.36, 4).rotateX(-PI / 2)); voeg(new THREE.CircleGeometry(0.11, 4).rotateX(-PI / 2)); }),
    maak((voeg) => { for (const k of [-0.2, 0.2]) voeg(v.rooster(12, 1, (u, w) => [u * 0.8 - 0.4, 0, k + sin(u * PI * 3) * 0.1 + (w - 0.5) * 0.11])); }),
  ];
}

function bouwDak(THREE, b, l, r) {
  const v = vormen(THREE), s = stukken(THREE);
  // het dak: houten vlonders, daaronder de gevel tot de straat
  b.voeg(v.blok(27, 0.5, 19.4, 0.1, 1), { pos: [0, -0.34, -2], laag: 'hout', maat: 3.2, kleur: '#7a5068', kleur2: '#4c3048', ruw: 0.85 });
  b.voeg(v.blok(26.4, 12.6, 18.8, 0.1, 1), { pos: [0, -6.8, -2], laag: 'stippen', maat: 2.2, relief: 0, kleur: '#3d3563', kleur2: '#ffd98a', gloei: -0.9 });
  // rand van de dansvloer (de vloer zelf zijn losse tegels)
  b.voeg(v.blok(14.5, 0.16, 9.5, 0.05, 1), { pos: [0, -0.16, 0], laag: 'metaal', maat: 2, kleur: '#2a2547', ruw: 0.4, metaal: 0.5 });
  for (const k of [-1, 1]) {
    b.voeg(v.blok(14.7, 0.14, 0.14, 0.05, 1), { pos: [0, 0.02, k * 4.72], kleur: '#c7cbe8', metaal: 0.8, ruw: 0.25 });
    b.voeg(v.blok(0.14, 0.14, 9.6, 0.05, 1), { pos: [k * 7.22, 0.02, 0], kleur: '#c7cbe8', metaal: 0.8, ruw: 0.25 });
  }
  // borstwering en hek
  for (const [x, z, w, d] of [[0, -11.5, 27, 0.5], [0, 7.5, 27, 0.5], [-13.3, -2, 0.5, 19], [13.3, -2, 0.5, 19]])
    b.voeg(v.blok(w, 0.5, d, 0.08, 1), { pos: [x, 0.05, z], laag: 'steen', maat: 1.4, kleur: '#a88fb8', kleur2: '#5f4b74', ruw: 0.9 });
  for (let x = -13; x <= 13; x += 1.3) b.voeg(v.staaf(0.035, 0.035, 0.7, 5), { pos: [x, 0.6, -11.5], kleur: '#c7cbe8', metaal: 0.7, ruw: 0.3 });
  b.voeg(v.blok(26.6, 0.08, 0.12, 0.03, 1), { pos: [0, 0.98, -11.5], kleur: '#c7cbe8', metaal: 0.7, ruw: 0.3 });
  // luidsprekertorens
  for (const [x, z, ry] of [[-8.6, -4.4, 0.4], [8.6, -4.4, -0.4], [-9, 3.6, 1.2], [9, 3.6, -1.2]]) {
    for (let i = 0; i < 2; i++) {
      const y = 0.45 + i * 0.86, m = 1 - i * 0.16;
      b.voeg(v.blok(1.15 * m, 0.84, 0.85 * m, 0.08, 1), { pos: [x, y, z], rot: [0, ry, 0], laag: 'stof', maat: 0.4, kleur: '#2d2942', kleur2: '#1b1830', ruw: 0.8 });
      const vx = x + sin(ry) * 0.44 * m, vz = z + cos(ry) * 0.44 * m;
      b.voeg(v.ring(0.24 * m, 0.045, 18, 6), { pos: [vx, y, vz], rot: [0, ry, 0], kleur: NEON[(i + (x > 0)) % 5], gloei: 0.8 });
      b.voeg(v.bol(0.13 * m, 10, 8), { pos: [vx, y, vz], rot: [0, ry, 0], schaal: [1, 1, 0.4], kleur: '#11101c', ruw: 0.35 });
    }
  }
  // dj-tafel met twee draaitafels
  b.voeg(v.blok(3.4, 0.85, 1.1, 0.1, 1), { pos: [0, 0.42, -8.6], laag: 'metaal', maat: 1.2, kleur: '#4b3f86', ruw: 0.35, metaal: 0.5 });
  for (const k of [-1, 1]) {
    b.voeg(v.staaf(0.46, 0.46, 0.08, 20), { pos: [k * 0.9, 0.89, -8.6], kleur: '#15131f', ruw: 0.3 });
    b.voeg(v.staaf(0.14, 0.14, 0.1, 12), { pos: [k * 0.9, 0.9, -8.6], kleur: NEON[k > 0 ? 1 : 0], gloei: 0.8 });
  }
  // watertank op poten, luchtkasten, pijpen
  for (const [x, z] of [[-11.5, -9.7], [-10.1, -9.7], [-11.5, -8.5], [-10.1, -8.5]]) b.voeg(v.staaf(0.07, 0.07, 1.1, 6), { pos: [x, 0.5, z], kleur: '#3b3550', metaal: 0.6 });
  b.voeg(v.staaf(1.05, 1.05, 1.4, 18), { pos: [-10.8, 1.7, -9.1], laag: 'hout', uv: [8, 1, true], kleur: '#a9715a', kleur2: '#6d4038', ruw: 0.85 });
  b.voeg(v.kegel(1.2, 0.6, 18), { pos: [-10.8, 2.7, -9.1], laag: 'metaal', kleur: '#8a86a8', metaal: 0.5, ruw: 0.4 });
  for (const [x, z] of [[10.4, -9.4], [12, -7.3], [-11.9, 5.4]]) {
    b.voeg(v.blok(1.4, 0.8, 1.2, 0.08, 1), { pos: [x, 0.4, z], laag: 'metaal', maat: 0.8, kleur: '#9a9cb8', ruw: 0.5, metaal: 0.4 });
    b.voeg(v.ring(0.42, 0.05, 20, 6), { pos: [x, 0.83, z], rot: [PI / 2, 0, 0], kleur: '#55536e', metaal: 0.6 });
  }
  b.voeg(v.slang([[8.6, 0, -10.6], [8.7, 1.3, -10.6], [9.4, 1.5, -10.6], [9.5, 0.9, -10.6]], 0.16, { nu: 12, nv: 8 }), { kleur: '#b9bbd4', metaal: 0.7, ruw: 0.3 });
  // plantenbakken
  [[-6.6, -7.4], [-5, -9.9], [5.4, -9.7], [6.9, -7.3], [-11.8, -1.6], [11.8, 0.4], [11.4, 5.6], [-9.4, 6.4], [9.2, 6.5]].forEach(([x, z], i) => {
    b.voeg(v.blok(1.2, 0.45, 0.8, 0.07, 1), { pos: [x, 0.2, z], laag: 'hout', maat: 1, kleur: '#b07a58', kleur2: '#6b4434' });
    s.struik(b, [x, 0.3, z], 0.85, i + 3, { kleur: '#2f7a58', kleur2: '#66bd84', bloem: NEON[i % 5] });
  });
  // masten met wimpels
  const mast = [[-12.4, -10.8], [-7.4, -6.4], [0, -11.2], [7.4, -6.4], [12.4, -10.8]];
  for (const [x, z] of mast) b.voeg(v.staaf(0.07, 0.05, 2.5, 8), { pos: [x, 1.25, z], kleur: '#c7cbe8', metaal: 0.7, ruw: 0.3 });
  for (let i = 0; i < 4; i++) s.slinger(b, l, [mast[i][0], 2.45, mast[i][1]], [mast[i + 1][0], 2.45, mast[i + 1][1]], { kleuren: NEON, n: 11, door: 0.5, maat: 0.36 });
  // lagere daken rondom
  for (let i = 0; i < 46; i++) {
    const a = i / 46 * 2 * PI, k = 21 + r() * 14, h = 3 + r() * 8, w = 3 + r() * 3.5;
    b.voeg(v.blok(w, h, w, 0.1, 1), { pos: [cos(a) * k * 1.15, STRAAT + h / 2, sin(a) * k - 3], rot: [0, r() * 0.5, 0], laag: 'stippen', maat: 2, relief: 0, kleur: ['#2f2d5c', '#453468', '#2a3f66'][i % 3], kleur2: ['#ffd98a', '#8fe6ff'][i % 2], gloei: -1 });
  }
  b.voeg(new THREE.CircleGeometry(90, 40).rotateX(-PI / 2), { pos: [0, STRAAT, 0], laag: 'tegels', maat: 7, kleur: '#242048', kleur2: '#332c5e', ruw: 0.9 });
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(33), o = new THREE.Object3D(), kleur = new THREE.Color(), poppen = new Map();
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE), fx = maakEffecten(THREE, 600);
  bouwDak(THREE, b, l, r);
  groep.add(b.mesh(), l.mesh({ dubbel: true }), fx.mesh, maakHorizon(THREE, 'stad', { kleur: '#3a3470', kleur2: '#ffd98a', straal: 72, hoogte: 17, y: STRAAT + 4, zaad: 4 }));

  const n = KOL * RIJ;
  const weggezet = (aantal, schaal = 1) => Array.from({ length: aantal }, () => [0, -9, 0, schaal, 0, '#ffffff']);
  const vloer = strooi(THREE, new Bouwer(THREE).voeg(v.blok(0.94, 0.08, 0.94, 0.03, 1), { pos: [0, -0.04, 0], laag: 'ruis', maat: 1.3, relief: 0.15, kleur: '#ffffff', kleur2: '#e4e4f4', ruw: 0.3 }).geo(), weggezet(n), { schaduw: false });
  const zuilen = strooi(THREE, new Bouwer(THREE).voeg(v.blok(0.86, 1.1, 0.86, 0.1, 1), { pos: [0, 0.55, 0], laag: 'stof', maat: 0.35, kleur: '#3a3458', kleur2: '#242038', ruw: 0.7 }).voeg(v.ring(0.27, 0.05, 18, 6), { pos: [0, 0.7, 0.44], kleur: '#3fe0ff', gloei: 0.9 }).voeg(v.bol(0.2, 12, 8), { pos: [0, 1.16, 0], kleur: '#ff4fa0', gloei: 0.6, ruw: 0.2 }).geo(), weggezet(8));
  groep.add(vloer, zuilen);

  // dingen die altijd bewegen: discobol, equalizer, ventilatoren, ballonnen, lampjes, publiek
  const bol = new Bouwer(THREE).voeg(new THREE.IcosahedronGeometry(0.62, 2), { laag: 'tegels', maat: 0.24, kleur: '#dfe6ff', kleur2: '#8b93c9', metaal: 0.9, ruw: 0.15, gloei: 0.15 }).mesh();
  bol.position.set(-6, 1.75, -8.6);
  groep.add(bol, strooi(THREE, new Bouwer(THREE).voeg(v.staaf(0.05, 0.05, 1.1, 6), { kleur: '#c7cbe8', metaal: 0.7 }).geo(), [[-6, 0.55, -8.6]]));
  const eq = strooi(THREE, new Bouwer(THREE).voeg(v.blok(0.17, 1, 0.08, 0.02, 1), { pos: [0, 0.5, 0], kleur: '#ffffff', gloei: 0.9 }).geo(), Array.from({ length: 13 }, (_, i) => [-1.44 + i * 0.24, 0.1, -8, 1, 0, NEON[i % 5]]), { schaduw: false });
  const wb = new Bouwer(THREE); for (let i = 0; i < 3; i++) wb.voeg(v.blok(0.74, 0.03, 0.13, 0.015, 1), { rot: [0, i * PI / 3, 0], kleur: '#d7d9ee', metaal: 0.5, ruw: 0.35 });
  const FAN = [[10.4, -9.4], [12, -7.3], [-11.9, 5.4]], fans = strooi(THREE, wb.geo(), FAN.map(([x, z]) => [x, 0.84, z]), { schaduw: false });
  const TROS = [[6, 1.3, -8.8], [6.6, 1.9, -9.2], [7.1, 1.2, -8.6], [-12.3, 1.2, 1.8], [-12.6, 1.8, 2.5], [12.4, 1.4, -3], [12.8, 0.9, -2.2]];
  const ballonnen = strooi(THREE, new Bouwer(THREE).voeg(v.bol(0.36, 12, 10), { schaal: [1, 1.2, 1], kleur: '#ffffff', ruw: 0.12, gloei: 0.15 }).voeg(v.slang([[0, -0.4, 0], [0.08, -0.9, 0], [-0.05, -1.4, 0]], 0.012, { nu: 6, nv: 3 }), { kleur: '#fdf6ff' }).geo(), TROS.map(([x, y, z], i) => [x, y, z, 1, 0, NEON[i % 5]]));
  const LAMP = []; for (const [z, y] of [[-11.5, 1.5], [7.5, 0.4]]) for (let i = 0; i <= 26; i++) LAMP.push([-13 + i, y, z]);
  const lampen = strooi(THREE, new Bouwer(THREE).voeg(v.bol(0.1, 7, 5), { kleur: '#ffffff', gloei: 1.4 }).geo(), LAMP.map((p, i) => [...p, 1, 0, NEON[i % 5]]), { schaduw: false });
  groep.add(eq, fans, ballonnen, lampen, maakPubliek(THREE, [[-3.4, -7.4], [-2.4, -7], [2.5, -7.1], [3.5, -7.5], [-8.9, -7.2], [-8, -7.9], [9, -6.6], [8.2, -7.9], [-10.6, -3], [-11, 0.6], [-10.4, 1.4], [10.5, -2], [11, 2.4], [10.3, 3], [-1, -9.9], [1.1, -10], [-5.5, 6.3], [4.8, 6.4]].map(([x, z]) => [x, 0, z, 1.1 + r() * 0.3, Math.atan2(-x, -z)]), NEON));

  const zetPlek = (m, i, x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true; };
  const verf = (m, i, c) => { m.setColorAt(i, c); m.instanceColor.needsUpdate = true; };
  let meedoen = null, oudeVloer = null, geknald = false;
  const sinds = new Float32Array(n).fill(-9);

  // Bij de eerste zet is pas bekend wie er meedoet: patronen, tussenstand en poppen.
  function bouwSpelers(staat) {
    const aantal = staat.spelers.length, kleuren = staat.spelers.map((s) => new THREE.Color(figuurInfo(s.figuur).kleur));
    // patroon wit op donkere verf, donker op lichte verf
    const licht = kleuren.map((c) => c.clone().lerp(new THREE.Color(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b > 0.35 ? '#221a3a' : '#ffffff'), 0.72));
    const zuilX = staat.spelers.map((_, i) => (i - (aantal - 1) / 2) * 2.6);
    // per speler een patroon: plek 0..n-1 op de vloer, plek n voor op zijn zuil
    const merk = patronen(THREE).slice(0, aantal).map((geo, p) => {
      const m = strooi(THREE, geo, weggezet(n + 1, 0), { schaduw: false });
      verf(m, n, new THREE.Color('#ffffff')); zetPlek(m, n, zuilX[p], 0.27, ZUILZ + 0.52, 0.5, 0.5, 0.5, 0.75);
      return m;
    });
    const rek = new Bouwer(THREE);
    for (const x of zuilX) {
      rek.voeg(v.blok(1.3, 0.3, 0.9, 0.08, 1), { pos: [x, 0.1, ZUILZ], laag: 'metaal', maat: 0.8, kleur: '#4b4670', metaal: 0.6, ruw: 0.35 });
      for (const k of [-1, 1]) rek.voeg(v.staaf(0.04, 0.04, 1.7, 6), { pos: [x + k * 0.5, 1.05, ZUILZ], kleur: '#c7cbe8', metaal: 0.8, ruw: 0.2 });
      rek.voeg(v.blok(1.14, 0.08, 0.14, 0.03, 1), { pos: [x, 1.92, ZUILZ], kleur: '#c7cbe8', metaal: 0.8, ruw: 0.2 });
    }
    const staaf = strooi(THREE, new Bouwer(THREE).voeg(v.blok(0.8, 1, 0.5, 0.06, 1), { pos: [0, 0.5, 0], laag: 'strepen', maat: 0.5, kleur: '#ffffff', kleur2: '#d4d4d4', ruw: 0.25, gloei: 0.3 }).geo(), zuilX.map((x, i) => [x, 0.25, ZUILZ, 1, 0, `#${kleuren[i].getHexString()}`]));
    const kb = new Bouwer(THREE).voeg(v.staaf(0.26, 0.3, 0.14, 12), { kleur: '#ffd23f', metaal: 0.7, ruw: 0.25, gloei: 0.4 });
    for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI; kb.voeg(v.kegel(0.08, 0.28, 6), { pos: [cos(a) * 0.22, 0.2, sin(a) * 0.22], kleur: '#ffd23f', metaal: 0.7, ruw: 0.25, gloei: 0.4 }); }
    const kronen = strooi(THREE, kb.geo(), zuilX.map((x) => [x, -9, ZUILZ]), { schaduw: false });
    for (const s of staat.spelers) {
      const houder = new THREE.Group(), figuur = maakFiguur(s.figuur, THREE);
      houder.add(figuur, spelerRing(THREE, figuurInfo(s.figuur).kleur, 0.52)); houder.position.set(s.x, 0.02, s.z); houder.rotation.y = s.kijk; groep.add(houder);
      poppen.set(s.id, { houder, figuur });
    }
    groep.add(...merk, rek.mesh(), staaf, kronen);
    return { kleuren, licht, zuilX, merk, staaf, kronen };
  }

  return {
    zet(staat) {
      meedoen ??= bouwSpelers(staat);
      const { kleuren, licht, zuilX, merk, staaf, kronen } = meedoen;
      const k = klok.tijd.value, voorbij = staat.t > 0 && klaar(staat), top = Math.max(...staat.spelers.map((a) => a.score)), minst = Math.min(...staat.spelers.map((a) => a.score));
      staat.spelers.forEach((s, i) => {
        const { houder, figuur } = poppen.get(s.id), d = (voorbij ? 0 : s.kijk) - houder.rotation.y;
        houder.position.x += (s.x - houder.position.x) * 0.4; houder.position.z += (s.z - houder.position.z) * 0.4;
        houder.rotation.y += Math.atan2(sin(d), cos(d)) * 0.3;
        stand(figuur, voorbij ? (s.score === top ? 'juich' : s.score === minst ? 'baal' : '') : '');
        // volle zuil = twee keer een eerlijk deel van de vloer
        const hoog = 0.08 + min(1, s.score * staat.spelers.length / (2 * n)) * 1.5;
        zetPlek(staaf, i, zuilX[i], 0.25, ZUILZ, 1, hoog, 1);
        const voor = s.score > 0 && s.score === top ? 1 : 0;
        zetPlek(kronen, i, zuilX[i], voor ? 0.5 + hoog + abs(sin(k * 3)) * 0.1 : -9, ZUILZ, voor, voor, voor, 0, k);
      });
      for (let i = 0; i < n; i++) {
        const p = +staat.vloer[i] - 1, [x, z] = midden(i), weg = staat.blok.includes(i);
        if (oudeVloer && oudeVloer[i] !== staat.vloer[i] && p >= 0) {
          sinds[i] = k;
          fx.spuit('druppel', x, 0.1, z, { n: 5, kleur: [`#${kleuren[p].getHexString()}`, '#ffffff'], snel: 1.5, omhoog: 2.2, val: 9, duur: 0.5, maat: 0.14 });
        }
        const pop = Math.max(0, 1 - (k - sinds[i]) * 4), hoog = sin(pop * PI) * 0.09;
        zetPlek(vloer, i, x, weg ? -9 : hoog, z);
        verf(vloer, i, p >= 0 ? kleuren[p] : kleur.set((i % KOL + floor(i / KOL)) % 2 ? '#6d6a9c' : '#57547f'));
        merk.forEach((m, q) => { const aan = q === p && !weg ? 1 + pop * 0.25 : 0; zetPlek(m, i, x, hoog + 0.012, z, aan); if (aan) verf(m, i, licht[q]); });
      }
      oudeVloer = staat.vloer;
      for (let i = 0; i < 8; i++) {
        const t = staat.blok[i], [x, z] = t === undefined ? [0, 0] : midden(t);
        zetPlek(zuilen, i, x, t === undefined ? -9 : -0.05, z, 1, 1 + abs(sin(k * 6)) * 0.04, 1);
      }
      if (voorbij && !geknald) {
        geknald = true;
        staat.spelers.forEach((s, i) => { if (s.score === top) { fx.confetti(s.x, 1.4, s.z); fx.sterren(zuilX[i], 2, ZUILZ); } });
      }
      // omgeving op de gedeelde klok
      bol.rotation.y = k * 0.6;
      for (let i = 0; i < 13; i++) zetPlek(eq, i, -1.44 + i * 0.24, 0.12, -8.02, 1, 0.12 + 0.6 * abs(sin(k * 4.3 + i * 1.9) * sin(k * 1.7 + i)), 1);
      FAN.forEach(([x, z], i) => zetPlek(fans, i, x, 0.84, z, 1, 1, 1, 0, k * 7 + i));
      TROS.forEach(([x, y, z], i) => zetPlek(ballonnen, i, x + sin(k * 0.7 + i) * 0.14, y + sin(k * 1.1 + i * 1.7) * 0.14, z));
      LAMP.forEach((p, i) => zetPlek(lampen, i, ...p, 0.75 + 0.35 * sin(k * 5 - i * 1.3)));
    },
    weg() { thema.weg(); ruimOp(groep); poppen.clear(); },
  };
}
