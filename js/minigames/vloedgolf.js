// Vloedgolf: het water stijgt in een rotsbaai en je springt van rots naar rots omhoog. Wie nat wordt, is af.
// Vanaf FINALE spoelen de golven in een vooraf zichtbare volgorde om de beurt over de hoogste pieken.
// Alleen de opbouw van het rotsveld is toeval; het veld is per aantal spelers draaisymmetrisch.
import { Bouwer, klok, maakEffecten, maakHorizon, maakWater, mix, ruis, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'vloedgolf', titel: 'Vloedgolf', uitleg: 'Spring steeds hoger en blijf droog!', duurSec: 45 };

const { sin, cos, PI, abs, hypot, atan2, max, min, round } = Math;
export const TREDE = 0.55;                          // hoogte van één trede
export const ONDER = [0, 8, 15, 22, 44];            // op dit moment gaat een rots van zoveel treden onder
export const FINALE = 23, SPRONG = 0.45;
const NAT = 0.7, LAND = 0.1, LOOP = 2.5, NAGENIET = 1.2, EIND = 44.3;
const GOLVEN = [25.4, 27.7, 29.9, 32, 34, 35.9, 37.7, 39.4, 41, 42.5];
const A = 6.6, B = 4.2;                             // halve assen van de buitenste kring
const STRAAL = [0.76, 0.58, 0.72];                   // buiten, midden, piek

const rond = (v) => round(v * 100) / 100;
const in_ = (staat) => staat.spelers.filter((s) => !s.uit);
const hoekVerschil = (a, b) => abs(atan2(sin(a - b), cos(a - b)));

// Waterstand in meters.
export function water(t) {
  const p = [[0, 0.02], [5.5, 0.15], [ONDER[1], TREDE], [12.5, TREDE + 0.15], [ONDER[2], 2 * TREDE], [19.5, 2 * TREDE + 0.15], [ONDER[3], 3 * TREDE], [42.5, 3 * TREDE + 0.2], [ONDER[4], 4 * TREDE]];
  for (let i = 1; i < p.length; i++) if (t < p[i][0]) return mix(p[i - 1][1], p[i][1], (t - p[i - 1][0]) / (p[i][0] - p[i - 1][0]));
  return 4 * TREDE;
}

// Rotsveld voor n spelers: twee kringen van twaalf en drie of vier pieken. Buren liggen vast in graden,
// niet in meters, zodat elke sector precies dezelfde weg naar boven heeft.
function maakVeld(n) {
  const p = 12 / n, draai = Math.floor(Math.random() * 12), spiegel = Math.random() < 0.5, k = n === 3 ? 3 : 4;
  const buiten = Array.from({ length: p }, (_, i) => (i === 0 || Math.random() < 0.5 ? 1 : 2));
  const midden = Array.from({ length: p }, () => (Math.random() < 0.5 ? 2 : 3));
  // vanaf de startrots altijd een weg: eerst een rots van 2, daarnaast een van 3
  midden[spiegel ? p - 1 : 0] = 2;
  midden[spiegel ? p - 2 : 1] = 3;
  const rotsen = [], hoek = [];
  const leg = (a, ring, l, straal) => { hoek.push(a); rotsen.push({ x: rond(A * ring * cos(a)), z: rond(B * ring * sin(a)), l, r: straal, n: [] }); };
  for (let i = 0; i < 12; i++) leg((i + draai) * PI / 6, 1, buiten[i % p], STRAAL[0]);
  for (let i = 0; i < 12; i++) leg((i + draai + 0.5) * PI / 6, 0.65, midden[i % p], STRAAL[1]);
  for (let j = 0; j < k; j++) leg((draai + 0.5) * PI / 6 + j * 2 * PI / k, 0.28, 4, STRAAL[2]);
  const buur = (a, b) => { rotsen[a].n.push(b); rotsen[b].n.push(a); };
  for (let i = 0; i < 12; i++) {
    buur(i, (i + 1) % 12); buur(12 + i, 12 + (i + 1) % 12); buur(12 + i, i); buur(12 + i, (i + 1) % 12);
    for (let j = 0; j < k; j++) if (hoekVerschil(hoek[12 + i], hoek[24 + j]) <= PI / k + 0.28) buur(12 + i, 24 + j);
  }
  for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) buur(24 + a, 24 + b);
  const begin = Math.floor(Math.random() * k), richting = Math.random() < 0.5 ? 1 : k - 1;
  const golven = GOLVEN.map((t, i) => {
    const q = (begin + i * richting) % k;
    return { t, r: i < 3 ? [24 + q] : [24 + q, 24 + (q + (k === 4 ? 2 : richting)) % k] };
  });
  return { rotsen, golven, starts: Array.from({ length: n }, (_, i) => i * p) };
}

// Staat rots i onder water (voorgoed, of nu onder een golf)?
export function nat(staat, i, t = staat.t) {
  if (t >= ONDER[staat.rotsen[i].l]) return true;
  return staat.golven.some((g) => t >= g.t && t < g.t + NAT && g.r.includes(i));
}
// Waar kun je vanaf rots i heen: ernaast, droog en hooguit een trede hoger.
export const haalbaar = (staat, i) => staat.rotsen[i].n.filter((j) => staat.rotsen[j].l <= staat.rotsen[i].l + 1 && !nat(staat, j));

// De dichtstbijzijnde haalbare rots in de richting (dx, dz), of -1.
function mikpunt(staat, i, dx, dz) {
  const van = staat.rotsen[i], a = atan2(dz, dx);
  let beste = -1, laagst = Infinity;
  for (const j of haalbaar(staat, i)) {
    const q = staat.rotsen[j], h = hoekVerschil(atan2(q.z - van.z, q.x - van.x), a), s = h + 0.08 * hypot(q.x - van.x, q.z - van.z);
    if (h < 1.9 && s < laagst) { laagst = s; beste = j; }
  }
  return beste;
}

export function start(spelers) {
  const { rotsen, golven, starts } = maakVeld(spelers.length);
  return {
    t: 0, water: water(0), rotsen, golven, golf: 0, eind: null, tekst: '',
    spelers: spelers.map((s, i) => {
      const q = rotsen[starts[i]];
      return {
        ...s, uit: false, uitT: 0, rots: starts[i], doel: -1, x: q.x, z: q.z, y: q.l * TREDE, kijk: atan2(-q.x, -q.z), sprong: null, sta: 0, vorige: false,
        // karakter van de computer: trekt per potje, hangt niet van de plek af
        aard: { zaad: rond(Math.random() * 100), haast: rond(1 + Math.random() * 3), fout: rond(0.08 + Math.random() * 0.2), ver: Math.random() < 0.6 },
      };
    }),
  };
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  const t = staat.t;
  if (staat.eind === null) staat.water = water(t);
  for (const s of staat.spelers) {
    const { x, y, actie } = invoer[s.id], druk = actie && !s.vorige;
    s.vorige = actie;
    if (s.uit) continue;
    if (x || y) s.kijk = atan2(x, -y);
    if (s.sprong) {
      const p = s.sprong, q = staat.rotsen[p.naar];
      p.u = min(1, p.u + dt / SPRONG);
      s.x = mix(p.x, q.x, p.u); s.z = mix(p.z, q.z + 0.1, p.u);
      s.y = mix(p.y, q.l * TREDE, p.u) + sin(p.u * PI) * 0.9;
      if (p.u >= 1) { s.rots = p.naar; s.sprong = null; s.sta = 0; }
      continue;
    }
    const q = staat.rotsen[s.rots], n = max(1, hypot(x, y)), ruimte = q.r * 0.5;
    s.sta += dt;
    s.x += x / n * LOOP * dt; s.z -= y / n * LOOP * dt;
    const d = hypot(s.x - q.x, s.z - q.z);
    if (d > ruimte) { s.x = q.x + (s.x - q.x) / d * ruimte; s.z = q.z + (s.z - q.z) / d * ruimte; }
    s.doel = mikpunt(staat, s.rots, x || y ? x : sin(s.kijk), x || y ? -y : cos(s.kijk));
    if (druk && s.sta >= LAND && s.doel >= 0) {
      s.sprong = { x: s.x, z: s.z, y: s.y, naar: s.doel, u: 0 };
      s.kijk = atan2(staat.rotsen[s.doel].x - s.x, staat.rotsen[s.doel].z - s.z);
      s.doel = -1;
    }
  }
  while (staat.golf < staat.golven.length && t >= staat.golven[staat.golf].t) staat.golf++;
  if (staat.eind === null) {
    // eerst iedereen bewogen, dan pas wie nat is: gelijk tegelijk
    for (const s of in_(staat)) if (!s.sprong && nat(staat, s.rots)) { s.uit = true; s.uitT = t; s.doel = -1; }
    if (in_(staat).length <= 1) staat.eind = t;
  }
  staat.tekst = t >= FINALE - 0.5 && t < FINALE + 2 && staat.eind === null ? 'Daar komen de golven!' : '';
  return staat;
}

export const klaar = (staat) => staat.t >= EIND || (staat.eind !== null && staat.t >= staat.eind + NAGENIET);

export function rangorde(staat) {
  const droog = in_(staat).map((s) => s.id);
  const momenten = [...new Set(staat.spelers.filter((s) => s.uit).map((s) => s.uitT))].sort((a, b) => b - a);
  const af = momenten.map((m) => staat.spelers.filter((s) => s.uit && s.uitT === m).map((s) => s.id));
  return droog.length ? [droog, ...af] : af;
}

// Vast "toeval" per computer en per keuze, want bot() mag de staat niet wijzigen.
const gok = (a, b) => { const v = sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

// Eerste sprong van de kortste weg naar een piek, of -1.
function naarBoven(staat, van) {
  const eerste = new Map([[van, -1]]), rij = [van];
  for (const i of rij) {
    if (staat.rotsen[i].l === 4) return eerste.get(i);
    for (const j of haalbaar(staat, i)) if (!eerste.has(j)) { eerste.set(j, i === van ? j : eerste.get(i)); rij.push(j); }
  }
  return -1;
}

export function bot(staat, spelerId) {
  const niets = { x: 0, y: 0, actie: false }, s = staat.spelers.find((p) => p.id === spelerId);
  if (s.uit || s.sprong) return niets;
  const { zaad, haast, fout, ver } = s.aard, q = staat.rotsen[s.rots], opties = haalbaar(staat, s.rots);
  let doel = -1, rest, wacht;
  if (q.l < 4) {
    rest = ONDER[q.l] - staat.t;
    // soms te lang treuzelen
    wacht = gok(zaad, s.rots + 1) < fout * 0.22 ? -0.2 : 0.6 + gok(zaad, s.rots + 7) * haast;
    const hoger = opties.filter((j) => staat.rotsen[j].l > q.l);
    // soms een rots die niet verder leidt; wie niet vooruitkijkt pakt zomaar iets hogers of opzij
    if (gok(zaad, s.rots + 31) < fout) doel = opties[Math.floor(gok(zaad, s.rots + 3) * opties.length)] ?? -1;
    else if (ver || !hoger.length) doel = naarBoven(staat, s.rots);
    else doel = hoger[Math.floor(gok(zaad, s.rots + 5) * hoger.length)];
  } else {
    const g = staat.golven[staat.golf];
    if (!g || !g.r.includes(s.rots)) return niets;
    rest = g.t - staat.t;
    wacht = gok(zaad, staat.golf * 13 + 2) < fout ? -0.2 : 0.35 + gok(zaad, staat.golf * 17 + 4) * (0.4 + haast * 0.25);
    const veilig = opties.filter((j) => !g.r.includes(j));
    doel = veilig[Math.floor(gok(zaad, staat.golf + 9) * veilig.length)] ?? -1;
  }
  if (doel < 0 || rest > wacht + 0.3) return niets;
  const d = staat.rotsen[doel], dx = d.x - q.x, dz = d.z - q.z, n = max(1e-6, hypot(dx, dz));
  return { x: dx / n, y: -dz / n, actie: rest <= wacht && s.sta >= 0.25 && !s.vorige };
}

// ---------------------------------------------------------------- beeld: een rotsbaai met vuurtoren in de namiddag
const THEMA = {
  zenit: '#2b6cb8', midden: '#7fb8de', kim: '#f6dcb4', zon: [-8, 12, 7], zonKleur: '#ffe2b0', zonKracht: 3, gloed: [-0.6, 0.22, -1], gloedKleur: '#ffd08a',
  hemel: '#e4f2ff', bodem: '#4f6f72', vulKracht: 0.75, rand: '#ffd9a8', randKracht: 1.2, mist: [40, 140], mistKleur: '#cfd8d6', wolk: 0.55, schaduw: 13,
};
const TOP = ['', '#a98e6a', '#7fae55', '#e3ac4e', '#f7efd8'];   // bovenvlak per hoogte (naast strepen en schelpen)
const DRIJF = [[-7.9, 0.4], [7.9, 0.4], [-7.9, -1.6], [7.9, -1.6]];

// Een rots van l treden met straal 1: elke trede is een smallere laag met een witte rand (van boven telbare
// kringen), bovenop l schelpen.
function bouwRots(THREE, l, zaad) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  const bult = (w) => 1 + 0.26 * (ruis(cos(w * 2 * PI) * 2.3 + zaad, sin(w * 2 * PI) * 2.3) - 0.5);
  const schijf = (y0, y1, r0, r1, o) => b.voeg(v.rooster(1, 18, (u, w) => { const a = w * 2 * PI, k = mix(r0, r1, u) * bult(w); return [cos(a) * k, mix(y0, y1, u), sin(a) * k]; }, true), o);
  const steen = { laag: 'rots', maat: 1.3, kleur: '#8a7b70', kleur2: '#4e4442', ruw: 0.95 }, rand = { kleur: '#fff4dc', ruw: 0.7, gloei: 0.15 };
  schijf(-1.2, 0, 1.24, 1.15, steen);
  for (let i = 0; i < l; i++) {
    const r = 1.15 - i * 0.15, y1 = (i + 1) * TREDE;
    schijf(i * TREDE, y1 - 0.12, r + 0.02, r - 0.06, steen);
    schijf(y1 - 0.12, y1, r, r - 0.02, rand);
    if (i < l - 1) schijf(y1, y1 + 0.001, r - 0.02, r - 0.17, { laag: 'rots', maat: 1, kleur: '#b3a18c', kleur2: '#7a6a60', ruw: 0.95 });
  }
  const top = l * TREDE, straal = 1.15 - (l - 1) * 0.15 - 0.02;
  schijf(top, top + 0.02, straal, 0.001, { laag: 'zand', maat: 1.4, relief: 0.4, kleur: TOP[l], kleur2: '#8d8064', ruw: 0.9 });
  for (let j = 0; j < l; j++) b.voeg(v.bol(0.15, 8, 5), { pos: [(j - (l - 1) / 2) * 0.3, top + 0.02, straal * 0.7], schaal: [0.9, 0.5, 1], kleur: '#e8452c', ruw: 0.35, gloei: 0.15 });
  return b.geo();
}

function bouwDecor(THREE, b, l) {
  const v = vormen(THREE), s = stukken(THREE), r = toeval(53);
  // klif met vuurtoren achter de baai, laag genoeg voor een telefoon
  const klif = { kleur: '#8d7d6f', kleur2: '#55493f' };
  for (const [x, z, m] of [[-13, -9, 3.6], [-9.5, -10.5, 3], [-6, -11.5, 2.4], [8, -11, 2.8], [11.5, -9.5, 3.8], [14.5, -6, 3], [-14, -4, 2.6], [13.8, 2.5, 2], [-13.5, 3.5, 2.2], [2, -13, 2]]) s.kei(b, [x, 0.4, z], m, round(x * 3 + z), { ...klif, mos: r() < 0.7 ? '#6f9c4a' : '' });
  const wit = '#fbf4e6', rood = '#d8503f';
  for (let i = 0; i < 4; i++) b.voeg(v.staaf(1 - i * 0.12, 0.88 - i * 0.12, 0.62, 20), { pos: [-9.6, 2.5 + i * 0.62, -10], kleur: i % 2 ? rood : wit, ruw: 0.5 });
  b.voeg(v.staaf(0.72, 0.72, 0.12, 20), { pos: [-9.6, 4.75, -10], kleur: '#3a3f4a', metaal: 0.6, ruw: 0.4 });
  b.voeg(v.staaf(0.36, 0.36, 0.5, 12), { pos: [-9.6, 5.05, -10], kleur: '#ffe9a0', gloei: 1.4 });
  b.voeg(v.kegel(0.55, 0.5, 16), { pos: [-9.6, 5.55, -10], kleur: rood });
  // steiger met palen en tonnen, rechts achter
  for (let i = 0; i < 9; i++) b.voeg(v.blok(0.5, 0.14, 1.9, 0.04, 1), { pos: [4.4 + i * 0.55, 2.15, -7.6], laag: 'hout', maat: 1.2, kleur: i % 2 ? '#a9713d' : '#97633a', ruw: 0.85 });
  for (const x of [4.3, 6.6, 8.9]) for (const z of [-8.4, -6.8]) b.voeg(v.staaf(0.14, 0.12, 3.2, 8), { pos: [x, 1, z], laag: 'schors', kleur: '#6e4a2c' });
  s.ton(b, [5.1, 2.22, -8], 1, '#b07a42'); s.ton(b, [5.8, 2.22, -8.1], 0.8); s.lantaarn(b, [8.7, 2.2, -8.2], 1.2);
  s.vlag(b, l, [4.4, 2.2, -6.9], 1.6, '#3fb3c4');
  // struiken, grasplukken en palen met wimpels op de klif
  for (const [x, z, y] of [[-12, -7.4, 2.6], [-8, -9.3, 2.1], [11, -7.6, 2.9], [13.2, -5, 2.2], [-13.4, -2.8, 1.9], [9, -10, 2.4], [1.4, -12.4, 1.3]]) s.struik(b, [x, y, z], 1.3, round(x + 20), { bloem: r() < 0.5 ? '#ffd23f' : '#ff8fb8' });
  s.slinger(b, l, [-8.6, 3, -9.2], [-3, 2.6, -8], { n: 8, door: 0.5 });
  for (const x of [-3, 0.5]) b.voeg(v.staaf(0.1, 0.08, 3.6, 8), { pos: [x, 0.9, -8], laag: 'hout', kleur: '#7a5233' });
  s.slinger(b, l, [-3, 2.6, -8], [0.5, 2.7, -8], { n: 6, door: 0.35 });
  // wrakhout en boeien-palen voor in beeld
  for (const [x, z] of [[-10.5, 5.5], [10.2, 5], [9.4, 6.2], [-9, 6.6]]) b.voeg(v.staaf(0.2, 0.16, 3.4, 8), { pos: [x, 0.6, z], rot: [0, 0, (r() - 0.5) * 0.3], laag: 'schors', kleur: '#7d5b3c' }).voeg(v.ring(0.2, 0.06, 14, 6), { pos: [x, 2, z], rot: [PI / 2, 0, 0], kleur: '#f6e6c4', ruw: 0.8 });
}

function geoZeehond(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE), huid = { laag: 'ruis', maat: 0.5, kleur: '#8b8f9c', kleur2: '#6b6f7e', ruw: 0.45 };
  b.voeg(v.romp([[-0.75, 0.05, 0.05], [-0.4, 0.28, 0.24], [0, 0.4, 0.34], [0.4, 0.3, 0.28], [0.65, 0.04, 0.04]], { nu: 9, nv: 12 }), { rot: [PI / 2, 0, 0], ...huid });
  b.voeg(v.bol(0.27, 12, 9), { pos: [0, 0.34, 0.46], ...huid });
  b.voeg(v.bol(0.13, 8, 6), { pos: [0, 0.29, 0.68], kleur: '#c9ccd6' }).voeg(v.bol(0.045, 6, 4), { pos: [0, 0.34, 0.8], kleur: '#1c1a24' });
  for (const k of [-1, 1]) b.voeg(v.bol(0.045, 6, 4), { pos: [k * 0.13, 0.46, 0.68], kleur: '#15131c', ruw: 0.2 }).voeg(v.blad(0.4, 0.22, { krul: 0.2, dik: 0.02, nu: 3, nv: 2 }), { pos: [k * 0.3, 0, 0.1], rot: [PI / 2, 0, -k * 1.1], ...huid });
  return b.geo();
}

function geoKrab(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE), rood = { kleur: '#e5533d', ruw: 0.4 };
  b.voeg(v.bol(0.17, 10, 7), { pos: [0, 0.12, 0], schaal: [1.3, 0.6, 1], ...rood });
  for (const k of [-1, 1]) {
    b.voeg(v.bol(0.08, 7, 5), { pos: [k * 0.28, 0.2, 0.1], ...rood }).voeg(v.bol(0.035, 6, 4), { pos: [k * 0.07, 0.24, 0.12], kleur: '#1a1722' });
    for (let i = 0; i < 3; i++) b.voeg(v.slang([[k * 0.15, 0.1, i * 0.08 - 0.08], [k * 0.28, 0.14, i * 0.11 - 0.11], [k * 0.34, 0.01, i * 0.14 - 0.14]], 0.022, { nu: 3, nv: 4 }), rood);
  }
  return b.geo();
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), o = new THREE.Object3D(), poppen = new Map();
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE), fx = maakEffecten(THREE, 520);
  bouwDecor(THREE, b, l);
  const zee = maakWater(THREE, { diep: '#11587e', ondiep: '#35a9ad', y: 0, oevers: [[-13, -9, 3], [-9.5, -10.5, 2.6], [-6, -11.5, 2], [8, -11, 2.4], [11.5, -9.5, 3.2], [14.5, -6, 2.6], [-14, -4, 2.2], [13.8, 2.5, 1.6], [-13.5, 3.5, 1.8], [2, -13, 1.6]] });
  groep.add(zee, b.mesh(), l.mesh({ dubbel: true }), maakHorizon(THREE, 'eilanden', { straal: 70, hoogte: 9, y: -0.4 }), fx.mesh);

  const een = (geo, n, opties) => { const m = strooi(THREE, geo, Array.from({ length: n }, () => [0, -9, 0, 0]), opties); groep.add(m); return m; };
  const zet = (m, i, x, y, z, s = 1, ry = 0, sy = s, sz = s) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(s, sy, sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true; };

  // schuimrand om elke rots, waarschuwing (oranje zaagtandkring) en de golf met uitroepteken
  const schuim = new Bouwer(THREE);
  for (let i = 0; i < 22; i++) { const a = i / 22 * 2 * PI; schuim.voeg(v.bol(0.15 + (i % 3) * 0.04, 6, 4), { pos: [cos(a) * 1.22, 0, sin(a) * 1.22], schaal: [1, 0.35, 1], kleur: '#fbfffd', ruw: 0.9, gloei: 0.25, wind: 0.03 }); }
  const tanden = new Bouwer(THREE);
  for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI; tanden.voeg(v.kegel(0.17, 0.42, 4), { pos: [cos(a) * 1.3, 0.08, sin(a) * 1.3], rot: [PI / 2, -a - PI / 2, 0, 'YXZ'], kleur: '#ff5a1f', gloei: 0.9 }); }
  const golf = new Bouwer(THREE);
  golf.voeg(v.slang(Array.from({ length: 14 }, (_, i) => { const a = i * 0.48 - 0.4, q = 0.55 - i * 0.03; return [-cos(a) * q, sin(a) * q + 0.4, 0]; }), [0.2, 0.17, 0.1, 0.03], { nu: 22, nv: 7 }), { kleur: '#2fc4e0', ruw: 0.2, gloei: 0.35 });
  for (let i = 0; i < 7; i++) { const a = i * 0.4 + 0.6; golf.voeg(v.bol(0.09, 6, 4), { pos: [-cos(a) * 0.72, sin(a) * 0.72 + 0.4, 0], kleur: '#ffffff', gloei: 0.6 }); }
  golf.voeg(v.staaf(0.06, 0.12, 0.45, 8), { pos: [0.85, 0.75, 0], kleur: '#ff5a1f', gloei: 1 }).voeg(v.bol(0.11, 8, 5), { pos: [0.85, 0.32, 0], kleur: '#ff5a1f', gloei: 1 });
  const schuimen = een(schuim.geo(), 28, { schaduw: false }), waarschuw = een(tanden.geo(), 28, { schaduw: false }), golven = een(golf.geo(), 4, { schaduw: false });

  // peilschaal: strepen per trede, de oranje pijl wijst waar het water over vier tellen staat
  const paal = new Bouwer(THREE).voeg(v.blok(0.26, 2.7, 0.2, 0.05, 1), { pos: [0, 0.85, 0], kleur: '#fdf6e4', ruw: 0.6 });
  for (let i = 1; i <= 4; i++) { paal.voeg(v.blok(0.62, 0.09, 0.26, 0.02, 1), { pos: [0, i * TREDE, 0], kleur: '#22344f', ruw: 0.6 }); for (let j = 0; j < i; j++) paal.voeg(v.bol(0.07, 6, 4), { pos: [0.48 + j * 0.17, i * TREDE, 0.1], kleur: '#ff7a59', gloei: 0.4 }); }
  const peil = paal.mesh(); peil.position.set(-7, 0, -3.9); peil.scale.set(1.5, 1.15, 1.5);
  const pijl = new Bouwer(THREE).voeg(v.kegel(0.24, 0.5, 4), { rot: [0, 0, -PI / 2], kleur: '#ff5a1f', gloei: 0.8 }).mesh({ schaduw: false });
  groep.add(peil, pijl);

  const zeehonden = een(geoZeehond(THREE), 4), krab = geoKrab(THREE), krabben = een(krab, 10);
  const wier = new Bouwer(THREE); for (let i = 0; i < 5; i++) wier.voeg(v.blad(0.9, 0.2, { krul: 0.6, nu: 4, nv: 1 }), { pos: [cos(i * 1.3) * 0.2, 0, sin(i * 1.3) * 0.2], rot: [0.9, i * 1.3, 0, 'YXZ'], laag: 'vezel', kleur: '#3f7f46', kleur2: '#8ab34f', wind: (q) => q.y * 0.15 });
  const wierplek = [[-8.6, 3], [8.5, 2.2], [-8.9, -4.6], [8.8, -4.8], [-5.5, 5.8], [5.8, 5.6], [0.8, 6], [-2, -6], [3, -5.6], [-9.6, 1.2], [9.8, -0.4], [-1.5, 6.2]], wieren = een(wier.geo(), wierplek.length, { dubbel: true, schaduw: false });
  const meeuw = new Bouwer(THREE).voeg(v.bol(0.16, 8, 6), { schaal: [0.8, 0.8, 1.7], kleur: '#fdfdfd' }).voeg(v.kegel(0.06, 0.18, 5), { pos: [0, 0, 0.34], rot: [PI / 2, 0, 0], kleur: '#ffb02e' });
  for (const k of [-1, 1]) meeuw.voeg(v.blad(0.7, 0.24, { krul: 0.15, dik: 0.012, nu: 3, nv: 2 }), { pos: [0, 0.03, 0], rot: [PI / 2, 0, -k * PI / 2], kleur: '#eef1f6' });
  const meeuwen = een(meeuw.geo(), 5, { schaduw: false });
  const straalM = new Bouwer(THREE).voeg(v.kegel(0.42, 4.6, 10), { pos: [2.5, 0, 0], rot: [0, 0, PI / 2], kleur: '#fff0b0', gloei: 1.5 }).mesh({ schaduw: false, ontvang: false });
  straalM.material = new THREE.MeshBasicMaterial({ color: '#fff0b0', transparent: true, opacity: 0.16, depthWrite: false }); straalM.position.set(-9.6, 5.05, -10);
  groep.add(straalM);

  let rotsM = null, sleutel = '', plekVan = [], golfWas = null, waterWas = null, spat = 0;
  function bouwRotsen(staat) {
    for (const m of rotsM ?? []) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); }
    plekVan = [];
    rotsM = [1, 2, 3, 4].map((h) => {
      const mijn = staat.rotsen.map((q, i) => [q, i]).filter(([q]) => q.l === h);
      const m = strooi(THREE, bouwRots(THREE, h, h * 7), mijn.map(([q]) => [q.x, 0, q.z]));
      mijn.forEach(([q, i], j) => { plekVan[i] = [m, j]; zet(m, j, q.x, 0, q.z, q.r, 0, 1, q.r); });
      m.count = mijn.length; groep.add(m); return m;
    });
  }
  function nieuwePop(s) {
    const houder = new THREE.Group(), figuur = maakFiguur(s.figuur, THREE), ring = spelerRing(THREE, figuurInfo(s.figuur).kleur, 0.52);
    figuur.scale.setScalar(0.78);
    const band = new Bouwer(THREE).voeg(v.ring(0.52, 0.17, 20, 8), { pos: [0, 0.28, 0], rot: [PI / 2, 0, 0], laag: 'strepen', uv: [8, 1, true], kleur: figuurInfo(s.figuur).kleur, kleur2: '#fff6e8', ruw: 0.3 }).mesh();
    const mik = new Bouwer(THREE); for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI; mik.voeg(v.bol(0.085, 6, 4), { pos: [cos(a) * 0.45, 0, sin(a) * 0.45], kleur: figuurInfo(s.figuur).kleur, gloei: 0.7 }); }
    const doel = mik.mesh({ schaduw: false });
    houder.add(figuur, ring, band); houder.position.set(s.x, s.y, s.z); groep.add(houder, doel);
    return { houder, figuur, ring, band, doel, was: null };
  }

  return {
    zet(staat) {
      const t = staat.t, k = klok.tijd.value, w = staat.water, voorbij = t > 0 && klaar(staat);
      const s0 = JSON.stringify(staat.rotsen);
      if (s0 !== sleutel) { sleutel = s0; bouwRotsen(staat); golfWas = null; }
      zee.position.y = w;
      const g = staat.golven[staat.golf], finale = t >= FINALE - 2.5 && staat.eind === null;

      staat.rotsen.forEach((q, i) => {
        const top = q.l * TREDE, rest = ONDER[q.l] - t, komt = finale && g?.r.includes(i), golfNat = staat.golven.some((x) => t >= x.t && t < x.t + NAT && x.r.includes(i));
        const eraan = staat.eind === null && ((rest > 0 && rest < 3) || komt), [m, j] = plekVan[i];
        // wie bijna onder gaat wiebelt; onder een golf zakt de piek even weg
        const zak = rest <= 0 ? -0.5 : golfNat ? w - top - 0.3 : 0, wiebel = eraan ? sin(k * 22 + i) * 0.035 : 0;
        zet(m, j, q.x + wiebel, zak, q.z, q.r, 0, 1, q.r);
        const boven = rest > 0 && !golfNat;
        zet(schuimen, i, q.x, w + 0.02, q.z, boven ? q.r * (1.04 + 0.03 * sin(k * 3 + i)) : 0, k * 0.2 + i);
        const knip = eraan && sin(k * (komt ? 12 : rest < 1.5 ? 14 : 8)) > -0.4;
        zet(waarschuw, i, q.x, top + 0.04, q.z, knip ? q.r : 0, k * 1.5);
      });

      // grote golf boven de pieken die aan de beurt zijn, kleintje boven wat daarna komt
      const straks = finale ? staat.golven[staat.golf + 1] : null;
      const toon = [...(finale && g ? g.r.map((i) => [i, 1, g.t - t]) : []), ...(straks ? straks.r.filter((i) => !g.r.includes(i)).map((i) => [i, 0.45, 9]) : [])];
      for (let n = 0; n < 4; n++) {
        const [i, maat, rest] = toon[n] ?? [], q = staat.rotsen[i];
        if (!q) { zet(golven, n, 0, -9, 0, 0); continue; }
        zet(golven, n, q.x, q.l * TREDE + 1.35 + (maat === 1 ? sin(k * 9) * 0.08 + max(0, 0.8 - rest) * -0.5 : 0), q.z - 0.25, maat * 1.35, sin(k * 3) * 0.2);
      }
      if (golfWas !== null && staat.golf > golfWas) for (const i of staat.golven[staat.golf - 1].r) { const q = staat.rotsen[i]; fx.plons(q.x, w + 0.2, q.z); fx.plons(q.x + 0.5, w + 0.4, q.z + 0.2); }
      golfWas = staat.golf;

      if (waterWas !== null) for (let i = 1; i <= 4; i++) if (waterWas < ONDER[i] && t >= ONDER[i]) staat.rotsen.forEach((q) => { if (q.l === i) fx.spuit('ring', q.x, w + 0.08, q.z, { n: 1, kleur: '#ffffff', snel: 0, omhoog: 0, val: 0, duur: 1.4, maat: q.r * 3.4, spreid: 0 }); });
      waterWas = t;

      const op = new Map();
      staat.spelers.forEach((s) => { if (!s.uit && !s.sprong) op.set(s.rots, [...(op.get(s.rots) ?? []), s.id]); });
      staat.spelers.forEach((s, i) => {
        if (!poppen.has(s.id)) poppen.set(s.id, nieuwePop(s));
        const p = poppen.get(s.id), h = p.houder;
        p.band.visible = s.uit;
        if (p.was && !p.was.uit && s.uit) { fx.plons(h.position.x, w + 0.1, h.position.z); fx.sterren(h.position.x, w + 1.4, h.position.z); }
        if (p.was && !p.was.sprong && s.sprong) fx.stof(h.position.x, h.position.y, h.position.z, '#f3fdff');
        if (p.was?.sprong && !s.sprong && !s.uit) fx.stof(s.x, s.y, s.z, '#f3e6c8');
        p.was = { uit: s.uit, sprong: !!s.sprong };
        if (s.uit) {                                // in een zwemband naar de kant
          const [x, z] = DRIJF[i], u = min(1, (t - s.uitT) / 2.5);
          h.position.set(mix(s.x, x, u), w - 0.25 + sin(k * 2.4 + i) * 0.05, mix(s.z, z, u));
          h.rotation.y = u < 1 ? sin(k * 3) * 0.6 : atan2(-x, 5);
          stand(p.figuur, u < 0.4 ? 'val' : voorbij ? 'juich' : u < 1 ? 'baal' : '');
          p.ring.visible = p.doel.visible = false; return;
        }
        // samen op een rots: elk een eigen hoekje, zodat niemand verstopt zit
        const samen = s.sprong ? null : op.get(s.rots), n = samen?.length ?? 1, a = n > 1 ? samen.indexOf(s.id) / n * 2 * PI : 0;
        const x = s.x + (n > 1 ? cos(a) * 0.36 : 0), z = s.z + (n > 1 ? sin(a) * 0.28 : 0);
        h.position.set(mix(h.position.x, x, 0.5), s.y, mix(h.position.z, z, 0.5));
        const d = s.kijk - h.rotation.y; h.rotation.y += atan2(sin(d), cos(d)) * 0.3;
        p.ring.visible = !s.sprong; p.ring.position.y = 0.01;
        stand(p.figuur, voorbij || staat.eind !== null ? 'juich' : '');
        const q = staat.rotsen[s.doel];
        p.doel.visible = !!q && !s.computer && staat.eind === null;
        if (q) { p.doel.position.set(q.x, q.l * TREDE + 0.14 + i * 0.03, q.z - 0.05); p.doel.rotation.y = k * 2 + i * 0.4; p.doel.scale.setScalar(1 + 0.08 * sin(k * 6) + i * 0.08); }
      });

      // krabben op de rotsen; vlak voor het water komt huppen ze weg
      for (let n = 0; n < 10; n++) {
        const i = (n * 5 + 2) % staat.rotsen.length, q = staat.rotsen[i], rest = ONDER[q.l] - t, vlucht = max(0, 3 - rest);
        zet(krabben, n, q.x - q.r * 0.55 + sin(k * 1.4 + n) * 0.08 - vlucht * 0.5, q.l * TREDE + abs(sin(vlucht * 7)) * 0.5, q.z - q.r * 0.5 - vlucht * 0.2, rest > 1.6 ? 0.85 : 0, sin(k * 2 + n) * 0.4);
      }
      for (const [n, [x, z]] of [[-10.8, -1], [10.6, -3], [-9.8, 4], [10.8, 3.2]].entries()) zet(zeehonden, n, x + sin(k * 0.4 + n * 2) * 0.5, w - 0.08 + sin(k * 1.6 + n) * 0.08, z, 1.15, atan2(-x, 4) + sin(k * 0.7 + n) * 0.4);
      wierplek.forEach(([x, z], n) => zet(wieren, n, x, w - 0.08 + sin(k * 1.3 + n) * 0.04, z, 0.55 + (n % 3) * 0.12, n + sin(k * 0.5 + n) * 0.2));
      for (let n = 0; n < 5; n++) { const a = k * (0.22 + n * 0.02) + n * 1.3; zet(meeuwen, n, cos(a) * (9 + n), 3.4 + sin(a * 3) * 0.4 + n * 0.25, -9 + sin(a) * 2.5, 1, -a, 1 + sin(k * 7 + n) * 0.35, 1); }
      straalM.rotation.y = k * 0.8;
      pijl.position.set(-7.8, water(t + 4) * 1.15, -3.8); pijl.scale.setScalar(1.5 + 0.18 * sin(k * 7));
      if (k > spat) {
        spat = k + 0.18;
        const q = staat.rotsen[Math.floor(Math.random() * staat.rotsen.length)];
        if (q.l * TREDE > w) fx.spuit('druppel', q.x + q.r, w + 0.05, q.z, { n: 3, kleur: '#f4fffb', snel: 0.8, omhoog: 1.8, val: 7, duur: 0.5, maat: 0.14 });
      }
    },
    weg() { thema.weg(); ruimOp(groep); poppen.clear(); rotsM = null; },
  };
}
