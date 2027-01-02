// Kleurenren: zes vlakken, elk met een eigen kleur en vorm. Ren naar de geroepen kleur. Wie als laatste aankomt krijgt
// een strafpunt: elke beurt precies een speler, de minste strafpunten wint. Een beurt eindigt zodra op een na iedereen
// er staat (met twee spelers dus bij de eerste); de tijdslimiet is alleen een vangnet. De vlakken schuiven elke beurt.
import { Bouwer, glad, kistMateriaal, klok, maakEffecten, maakGrond, maakHorizon, maakPubliek, mix, ruis, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'kleurvlak', titel: 'Kleurenren', uitleg: 'Ren naar de kleur die geroepen wordt. Wie als laatste aankomt krijgt een strafpunt.', duurSec: 45 };

const KLEUREN = [ // naam, kleur, vorm (ook zonder kleur te herkennen)
  ['Rood', '#e5484d', 'rond'], ['Blauw', '#3b82f6', 'driehoek'], ['Geel', '#ffd21f', 'ster'],
  ['Groen', '#35b558', 'vierkant'], ['Paars', '#9b5de5', 'hart'], ['Oranje', '#ff8a1f', 'ruit'],
];
const PLEKKEN = [[-5, -2.4], [0, -2.4], [5, -2.4], [-5, 2.4], [0, 2.4], [5, 2.4]];
// RONDEN beurten, en bij een gedeelde eerste plaats door tot er een alleen voor staat.
// LAATSTE_START: na deze tijd begint er geen nieuwe beurt meer.
const HALF = [2.3, 2.15], SNELHEID = 6, BEURT = 7, PAUZE = 1.8, RONDEN = 11, LAATSTE_START = 42;

const opVlak = (s, plek) => Math.abs(s.x - PLEKKEN[plek][0]) <= HALF[0] && Math.abs(s.z - PLEKKEN[plek][1]) <= HALF[1];
const doelPlek = (staat) => staat.vlakken.indexOf(staat.doel);
// hoe ver je nog moet rennen tot de rand van het vlak
const afstand = (s, plek) => Math.hypot(Math.max(0, Math.abs(s.x - PLEKKEN[plek][0]) - HALF[0]), Math.max(0, Math.abs(s.z - PLEKKEN[plek][1]) - HALF[1]));
const kies = (a) => a[Math.floor(Math.random() * a.length)];
// u = deel van de rondgang, beginnend links
const opKring = (u, r) => [-Math.cos(u * 2 * Math.PI) * r, Math.sin(u * 2 * Math.PI) * r];

function schud(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Nooit dezelfde plek als net. Wie net laatste was staat ergens anders dan de rest: neem een plek die voor hem
// ongeveer even ver is als gemiddeld voor de anderen (willekeurig uit de drie eerlijkste, zodat het niet te raden is).
function nieuwePlek(staat, vorige) {
  const vrij = [0, 1, 2, 3, 4, 5].filter((p) => p !== vorige), achter = staat.spelers.find((s) => s.id === staat.laatste);
  if (!achter) return kies(vrij);
  const scheef = (p) => Math.abs(staat.spelers.reduce((n, s) => n + (s === achter ? 0 : (afstand(achter, p) - afstand(s, p)) / (staat.spelers.length - 1)), 0));
  return kies(vrij.sort((a, b) => scheef(a) - scheef(b)).slice(0, 3));
}

// vlakken[plek] = kleurnummer
function nieuweRonde(staat) {
  const plek = nieuwePlek(staat, staat.ronde ? doelPlek(staat) : -1);
  staat.doel = kies([0, 1, 2, 3, 4, 5].filter((k) => !staat.ronde || k !== staat.doel));
  staat.vlakken = schud([0, 1, 2, 3, 4, 5]);
  const was = staat.vlakken.indexOf(staat.doel);
  [staat.vlakken[was], staat.vlakken[plek]] = [staat.vlakken[plek], staat.vlakken[was]];
  staat.ronde += 1;
  staat.fase = 'ren';
  staat.rest = BEURT;
  staat.laatste = '';
  staat.tekst = `${KLEUREN[staat.doel][0]}!`;
  for (const s of staat.spelers) s.aankomst = null;
}

// De laatste: wie niet op het vlak staat en er het verst vanaf is; staat iedereen erop, dan wie het laatst kwam.
function beoordeel(staat, plek) {
  const maat = (s) => [s.aankomst ?? Infinity, afstand(s, plek), Math.hypot(s.x - PLEKKEN[plek][0], s.z - PLEKKEN[plek][1])];
  const erger = (a, b) => { const p = maat(a), q = maat(b), i = p.findIndex((v, k) => v !== q[k]); return i < 0 ? 0 : q[i] - p[i]; };
  const rij = [...staat.spelers].sort(erger), achter = kies(rij.filter((s) => erger(s, rij[0]) === 0));
  achter.straf += 1;
  staat.laatste = achter.id;
  staat.tekst = `${achter.naam} is laatste!`;
  staat.fase = 'uitslag';
  staat.rest = PAUZE;
}

export function start(spelers) {
  const staat = {
    t: 0, ronde: 0, fase: 'ren', rest: 0, doel: 0, vlakken: [], tekst: '', laatste: '',
    // vier op een rij; twee of drie op een kring, dan staat niemand dichter bij het midden
    spelers: spelers.map((s, i) => {
      const [x, z] = spelers.length === 4 ? [-2.4 + i * 1.6, 0] : opKring(i / spelers.length, 1.4);
      return { ...s, x, z, kijk: 0, straf: 0, aankomst: null };
    }),
  };
  nieuweRonde(staat);
  return staat;
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  staat.rest -= dt;
  for (const s of staat.spelers) {
    const { x, y } = invoer[s.id], n = Math.max(1, Math.hypot(x, y));
    s.x = Math.max(-7.4, Math.min(7.4, s.x + x / n * SNELHEID * dt));
    s.z = Math.max(-4.5, Math.min(4.5, s.z - y / n * SNELHEID * dt));
    if (x || y) s.kijk = Math.atan2(x, -y);
  }
  // zacht uit elkaar duwen; eerst alles optellen en dan pas verplaatsen, anders maakt de volgorde van spelers uit
  const opzij = staat.spelers.map(() => [0, 0]);
  for (let i = 0; i < staat.spelers.length; i++) for (let j = i + 1; j < staat.spelers.length; j++) {
    const a = staat.spelers[i], b = staat.spelers[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d >= 1.2 || d === 0) continue;
    const duw = (1.2 - d) / 2 / d;
    opzij[i][0] -= dx * duw; opzij[i][1] -= dz * duw; opzij[j][0] += dx * duw; opzij[j][1] += dz * duw;
  }
  staat.spelers.forEach((s, i) => { s.x += opzij[i][0]; s.z += opzij[i][1]; });
  if (staat.fase === 'ren') {
    const plek = doelPlek(staat);
    for (const s of staat.spelers) s.aankomst = opVlak(s, plek) ? (s.aankomst ?? staat.t) : null;
    // ook aan het eind van de speeltijd: een begonnen beurt levert altijd een strafpunt op
    if (staat.spelers.filter((s) => s.aankomst !== null).length >= staat.spelers.length - 1 || staat.rest <= 0 || staat.t >= meta.duurSec) beoordeel(staat, plek);
  } else if (staat.rest <= 0 && !klaar(staat)) nieuweRonde(staat);
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec || (staat.fase === 'uitslag' && staat.rest <= 0
  && (staat.t >= LAATSTE_START || (staat.ronde >= RONDEN && rangorde(staat)[0].length === 1)));

export function rangorde(staat) {
  const standen = [...new Set(staat.spelers.map((s) => s.straf))].sort((a, b) => a - b);
  return standen.map((n) => staat.spelers.filter((s) => s.straf === n).map((s) => s.id));
}

export function bot(staat, spelerId) {
  const i = staat.spelers.findIndex((s) => s.id === spelerId), s = staat.spelers[i];
  // elk een eigen hoekje van het vlak, elke beurt een ander (niet aan de plek gebonden); in de pauze naar het midden
  const [px, pz] = staat.fase === 'ren' ? PLEKKEN[doelPlek(staat)] : [0, 0], hoek = (i + staat.ronde) % 4;
  const n = staat.spelers.length;
  const [ex, ez] = n === 4 ? [hoek % 2 ? 0.8 : -0.8, hoek < 2 ? -0.7 : 0.7] : opKring(i / n + staat.ronde * 0.382, 1);
  const dx = px + ex - s.x, dz = pz + ez - s.z;
  const d = Math.max(0.4, Math.hypot(dx, dz));
  return { x: dx / d, y: -dz / d, actie: false };
}

// ---------------------------------------------------------------- beeld: een groot schilderdoek op een plein vol verf
const { sin, cos, PI, abs, hypot, floor } = Math;
const GROND = -0.34;
const THEMA = {
  zenit: '#5fb0e6', midden: '#c4e8f4', kim: '#ffe6d2', zon: [7, 12, 6], zonKleur: '#fff1d8', zonKracht: 2.8, gloed: [-0.5, 0.3, -1], gloedKleur: '#ffe3ea',
  hemel: '#e6f2ff', bodem: '#b9a58e', vulKracht: 0.62, rand: '#ffe2f0', randKracht: 1.1, mist: [26, 95], mistKleur: '#e9e2ea', wolk: 0.5, schaduw: 13,
};
// De aankleding gebruikt met opzet geen van de zes speelkleuren.
const VERF = ['#ff74b1', '#14b8b4', '#7fdcae', '#ffb48c', '#fbf1dc', '#4a5a82'];
const HOUT = { laag: 'hout', maat: 1.1, kleur: '#d2a266', kleur2: '#9a6c3c', ruw: 0.8 }, BLIK = { laag: 'metaal', maat: 1, relief: 0.3, kleur: '#e3e9ee', kleur2: '#b4bfc9', metaal: 0.55, ruw: 0.35 };
const NAT = { laag: 'ruis', maat: 1.6, relief: 0.35, ruw: 0.14 };
// Het kleurbord staat twee keer: op een telefoon links en rechts naast het doek, op een iPad schuin achter het doek.
const BORD_BREED = [10.1, 2, -1.6], BORD_SMAL = [6.8, 2, -7.3];

// Iets dieper dan de speelkleur zelf: de zon en de glans maken natte verf bleker.
const volle = (THREE, kleur) => { const k = new THREE.Color(kleur); return k.setRGB(k.r ** 1.25 * 0.9, k.g ** 1.25 * 0.9, k.b ** 1.25 * 0.9); };
// Plat vlak van een speelvorm, bovenkant naar +z.
function vorm(THREE, soort, r, dik) {
  const s = new THREE.Shape();
  if (soort === 'rond') s.absarc(0, 0, r * 0.92, 0, PI * 2);
  else if (soort === 'hart') {
    s.moveTo(0, -r);
    s.bezierCurveTo(-r * 1.9, r * 0.2, -r * 0.7, r * 1.4, 0, r * 0.45);
    s.bezierCurveTo(r * 0.7, r * 1.4, r * 1.9, r * 0.2, 0, -r);
  } else {
    const n = { driehoek: 3, ster: 10, vierkant: 4, ruit: 4 }[soort], begin = soort === 'vierkant' ? PI / 4 : PI / 2;
    for (let i = 0; i < n; i++) {
      const a = begin + i / n * PI * 2, q = soort === 'ster' && i % 2 ? r * 0.47 : r * 1.08;
      s[i ? 'lineTo' : 'moveTo'](cos(a) * q * (soort === 'ruit' ? 0.72 : 1), sin(a) * q - (soort === 'driehoek' ? r * 0.2 : 0));
    }
  }
  return new THREE.ExtrudeGeometry(s, { depth: dik, curveSegments: 20, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.05, bevelSegments: 2 });
}
// Een dikke laag natte verf met een opstaande rand en een vrije, golvende omtrek.
function bouwTegel(THREE, soort) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.rooster(7, 56, (u, w) => {
    const a = w * 2 * PI, c = cos(a), s = sin(a), k = (abs(c) ** 6 + abs(s) ** 6) ** (-1 / 6), golf = 1 + 0.018 * sin(a * 11 + soort.length) + 0.014 * sin(a * 7 + 2);
    return [c * k * u * 2.14 * golf, 0.022 + 0.075 * glad(0.78, 0.92, u) * (1 - glad(0.92, 1, u)) - 0.03 * glad(0.95, 1, u), s * k * u * 1.98 * golf];
  }), { ...NAT, maat: 2.4, kleur: '#ffffff', kleur2: '#e4e4e4', ruw: 0.3 });
  b.voeg(vorm(THREE, soort, 1.28, 0.02).rotateX(-PI / 2), { pos: [0, 0.02, 0], laag: 'ruis', maat: 1, relief: 0.2, kleur: '#fefefe', ruw: 0.35, gloei: 0.12 });
  return b.geo();
}
// Kleurbord op een schildersezel: vlak van 3,6 bij 3,6 met de gevraagde kleur en een grote witte vorm.
function bouwBord(THREE, kleur, soort) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.blok(3.6, 3.6, 0.16, 0.05, 1), { laag: 'ruis', maat: 1.8, relief: 0.3, kleur: volle(THREE, kleur), ruw: 0.5, gloei: 0.25 });
  b.voeg(vorm(THREE, soort, 1.36, 0.06), { pos: [0, soort === 'hart' ? -0.1 : 0, 0.08], kleur: '#ffffff', ruw: 0.4, gloei: 0.45 });
  for (const k of [-1, 1]) { b.voeg(v.blok(3.96, 0.2, 0.3, 0.05, 1), { pos: [0, k * 1.88, 0], ...HOUT }); b.voeg(v.blok(0.2, 3.6, 0.3, 0.05, 1), { pos: [k * 1.88, 0, 0], ...HOUT }); b.voeg(v.staaf(0.11, 0.09, 5.1, 7), { pos: [k * 1.1, -0.1, -0.42], rot: [0.16, 0, k * 0.09], ...HOUT, kleur: '#a9763f' }); }
  b.voeg(v.blok(2.6, 0.14, 0.5, 0.04, 1), { pos: [0, -2.02, 0.14], ...HOUT, kleur: '#a9763f' });
  for (const [x, l] of [[-1.3, 0.5], [-0.55, 0.28], [0.35, 0.62], [1.2, 0.34]]) { b.voeg(v.slang([[x, -1.72, 0.14], [x, -1.9, 0.2], [x + 0.02, -1.95 - l, 0.18]], [0.1, 0.08, 0.1], { nu: 5, nv: 6 }), { kleur, ...NAT, gloei: 0.3 }); b.voeg(v.bol(0.12, 8, 6), { pos: [x + 0.02, -1.95 - l, 0.18], kleur, ...NAT, gloei: 0.3 }); }
  return b.geo();
}
// Grillige verfspat op de grond met losse druppels.
function spat(THREE, b, x, z, m, kleur, zaad, y = GROND) {
  const v = vormen(THREE);
  b.voeg(v.rooster(3, 30, (u, w) => { const a = w * 2 * PI, k = m * u * (0.62 + 0.5 * ruis(cos(a) * 1.7 + zaad, sin(a) * 1.7 + zaad) + 0.3 * abs(sin(a * 3.5 + zaad)) ** 7); return [cos(a) * k, 0.055 * (1 - u ** 4), sin(a) * k]; }), { pos: [x, y + 0.004, z], ...NAT, kleur });
  for (let i = 0; i < 4; i++) { const a = zaad * 2.1 + i * 1.7, q = m * (1.05 + (i % 3) * 0.2); b.voeg(v.bol(0.07 + 0.05 * ((i + zaad) % 3), 7, 4).scale(1, 0.4, 1), { pos: [x + cos(a) * q, y + 0.01, z + sin(a) * q], ...NAT, kleur }); }
}
// Zet onderdelen in een eigen assenstelsel, zodat een hele pot of kwast gekanteld kan liggen.
function inStand(THREE, b, pos, rot, m = 1) {
  const M = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), new THREE.Vector3(m, m, m));
  return (geo, o, p = [0, 0, 0]) => b.voeg(geo.translate(...p).applyMatrix4(M), o);
}
function verfpot(THREE, b, pos, rot, m, kleur, vol = true) {
  const v = vormen(THREE), zet = inStand(THREE, b, pos, rot, m);
  zet(v.draai([[0, 0], [0.98, 0], [1.05, 0.05], [1, 0.12], [1, 1.72], [1.08, 1.78], [1.08, 1.9], [0.98, 1.92], [0.95, 1.8], [0.95, 0.3]], 28), BLIK);
  zet(v.draai([[1.005, 0.32], [1.02, 0.34], [1.02, 1.4], [1.005, 1.42]], 28), { laag: 'stof', maat: 0.8, relief: 0.2, kleur: '#fbf4e6', ruw: 0.7 });
  zet(v.draai([[1.022, 0.52], [1.034, 0.54], [1.034, 1.2], [1.022, 1.22]], 28), { kleur, ruw: 0.5 });
  zet(v.ring(1.07, 0.035, 22, 5).rotateX(PI / 2 + 0.55), { ...BLIK, kleur: '#8d98a5' }, [0, 1.5, 0]);
  zet(v.draai([[0.96, 1.5], [0.5, 1.53], [0, 1.52]], 24), { ...NAT, kleur });
  if (vol) for (let i = 0; i < 6; i++) { const a = i * 1.05 + pos[0], l = 0.3 + (i * 7 % 5) * 0.17, [c, s] = [cos(a), sin(a)]; zet(v.slang([[c * 0.95, 1.86, s * 0.95], [c * 1.1, 1.93, s * 1.1], [c * 1.11, 1.7, s * 1.11], [c * 1.07, 1.75 - l, s * 1.07]], [0.13, 0.13, 0.09, 0.11], { nu: 6, nv: 6 }), { ...NAT, kleur }); }
}
// Kwast langs +y: lakte steel, metalen bus en haren met verf aan de punt.
function kwast(THREE, b, pos, rot, m, steel, kleur) {
  const v = vormen(THREE), zet = inStand(THREE, b, pos, rot, m), nat = new THREE.Color(kleur);
  zet(v.draai([[0, 0], [0.07, 0.02], [0.09, 0.3], [0.17, 1.5], [0.2, 2.1], [0.15, 2.6]], 12), { laag: 'hout', maat: 0.8, relief: 0.4, kleur: steel, ruw: 0.3 });
  zet(v.draai([[0.16, 2.55], [0.2, 2.6], [0.19, 2.72], [0.21, 2.8], [0.25, 3.15], [0.24, 3.2]], 14), BLIK);
  zet(v.draai([[0.23, 3.15], [0.31, 3.5], [0.28, 3.9], [0.14, 4.25], [0, 4.42]], 14), { laag: 'vezel', maat: 0.5, relief: 1.2, kleur: '#c98f55', ruw: 0.6, tint: (k, p, n, l) => { if (!l || l.y > -1e9) k.lerp(nat, 0.9); } });
}
function tube(THREE, b, x, z, draai, kleur) {
  const v = vormen(THREE), zet = inStand(THREE, b, [x, GROND + 0.42, z], [0, draai, 0]);
  zet(v.rooster(8, 20, (u, w) => { const a = w * 2 * PI, e = mix(0.44, 0.07, glad(0.1, 1, u)); return [u * 2.3, sin(a) * e - (1 - e / 0.44) * 0.28, cos(a) * mix(0.46, 0.62, u)]; }, true), { laag: 'ruis', maat: 0.7, relief: 1, kleur: '#f6f2ea', kleur2: '#cfd3d8', metaal: 0.25, ruw: 0.35, tint: (k, p, n, l) => { if (hypot(p.x - x, p.z - z) > 0.55 && hypot(p.x - x, p.z - z) < 1.5) k.set(kleur); } });
  zet(v.blok(0.16, 0.1, 1.36, 0.03, 1), BLIK, [2.32, -0.29, 0]); zet(v.staaf(0.2, 0.24, 0.3, 12).rotateZ(PI / 2), { kleur: '#5c6b8a', ruw: 0.5 }, [-0.14, 0, 0]);
  zet(v.slang([[-0.25, -0.05, 0], [-0.7, -0.24, 0.1], [-1.1, -0.26, 0.5], [-1.5, -0.26, 0.1], [-1.9, -0.27, 0.35]], [0.17, 0.2, 0.19, 0.19, 0.08], { nu: 16, nv: 8 }), { ...NAT, kleur });
}
// Schilderijtje op een ezel: heuvels met een zon, in de kleuren van het plein.
function ezel(THREE, b, x, z, draai, i) {
  const v = vormen(THREE), zet = inStand(THREE, b, [x, GROND, z], [-0.16, draai, 0]);
  for (const k of [-1, 1]) zet(v.staaf(0.06, 0.05, 2.9, 6).rotateZ(k * 0.16), HOUT, [k * 0.5, 1.4, -0.1]);
  zet(v.staaf(0.05, 0.05, 2.8, 6).rotateX(0.42), HOUT, [0, 1.3, -0.65]); zet(v.blok(1.9, 1.5, 0.1, 0.03, 1), { laag: 'stof', maat: 0.6, kleur: ['#fdeee0', '#dff3f5'][i % 2], ruw: 0.8 }, [0, 1.75, 0]); zet(v.blok(1.7, 0.1, 0.24, 0.03, 1), HOUT, [0, 0.94, 0.08]);
  for (let j = 0; j < 3; j++) zet(v.rooster(1, 14, (u, w) => [(w - 0.5) * 1.84, -0.7 + u * (0.72 - j * 0.24 + 0.12 * sin(w * 7 + j * 2 + i)), 0.056 + j * 0.006]), { kleur: VERF[(i + j * 2 + 1) % 6], ruw: 0.5 }, [0, 1.75, 0]);
  zet(new THREE.CircleGeometry(0.2, 16), { kleur: VERF[(i + 3) % 6], ruw: 0.5 }, [0.45, 2.2, 0.056]);
}
function bouwPlein(THREE, b, l) {
  const v = vormen(THREE), s = stukken(THREE), zacht = ['#f3cfb4', '#efc6d8', '#bfdfdd'].map((k) => new THREE.Color(k));
  // het doek: linnen met lichte vegen, opgespannen in een houten raam met koperen kopspijkers
  b.voeg(v.rooster(26, 38, (u, w) => [(w - 0.5) * 15.5, 0, (0.5 - u) * 9.7]), { laag: 'stof', maat: 0.9, relief: 0.8, kleur: '#f8ead0', kleur2: '#e6d3b2', ruw: 0.9, tint: (k, p) => { const q = ruis(p.x * 0.35 + 3, p.z * 0.9); if (q > 0.55) k.lerp(zacht[floor((p.x + 9) / 6) % 3], glad(0.55, 0.75, q) * 0.9); } });
  for (const k of [-1, 1]) {
    b.voeg(v.blok(16.5, 0.5, 0.5, 0.1, 2), { pos: [0, -0.17, k * 5.05], ...HOUT }); b.voeg(v.blok(0.5, 0.5, 9.7, 0.1, 2), { pos: [k * 7.98, -0.17, 0], ...HOUT });
    for (let i = 0; i < 17; i++) b.voeg(v.bol(0.07, 7, 4), { pos: [-7.6 + i * 0.95, 0.085, k * 5.05], kleur: '#ffcf66', metaal: 0.6, ruw: 0.3 });
    for (let i = 0; i < 9; i++) b.voeg(v.bol(0.07, 7, 4), { pos: [k * 7.98, 0.085, -3.8 + i * 0.95], kleur: '#ffcf66', metaal: 0.6, ruw: 0.3 });
  }
  // spatten over het hele plein; ook de plekken waar het bord op het andere toestel staat
  [[-10.4, -4.9, 1.1], [-6.3, -6.5, 0.9], [-7.4, -8.2, 1.1], [-1.2, -6.5, 0.7], [3.3, -6.3, 0.8], [9.4, -5, 0.8], [12.4, -3.4, 1], [10.2, -1.2, 1.1], [11.2, 1.6, 0.8], [9.4, 4, 0.9], [6.4, 6.4, 0.9], [1.6, 6.3, 0.7], [-2.6, 6.6, 1], [-6.5, 6.2, 0.7], [-9.8, 2.3, 0.9], [-10.3, -1, 1], [-12.9, 0.8, 0.8], [-12.2, -3.4, 0.7], [0.4, 8.3, 0.8], [12.6, 5.6, 0.9], [-9, 7.4, 0.9], [13.4, -8.5, 1.1], [-13.6, -6.2, 1]].forEach(([x, z, m], i) => spat(THREE, b, x, z, m, VERF[i * 5 % 6 === 4 ? 0 : i * 5 % 6], i + 1));
  spat(THREE, b, -7.5, -4.7, 0.34, VERF[1], 31, 0.01); spat(THREE, b, 7.45, 0.2, 0.3, VERF[0], 32, 0.01); spat(THREE, b, 2.55, 4.6, 0.28, VERF[3], 33, 0.01);
  // verfpotten, een omgevallen pot, en potten vol kwasten
  verfpot(THREE, b, [-1.5, GROND, -8.3], [0, 0, 0], 1.15, VERF[0]); verfpot(THREE, b, [-4, GROND, -7.7], [0, 1, 0], 0.85, VERF[2]); verfpot(THREE, b, [12.4, GROND, -5.6], [0, 2, 0], 1.1, VERF[3]); verfpot(THREE, b, [-12.7, GROND, -5], [0, 0.6, 0], 1.15, VERF[1]); verfpot(THREE, b, [11.9, GROND, 2.9], [0, 0.3, 0], 0.75, VERF[0]); verfpot(THREE, b, [-12, GROND, 4.4], [0, 0.3, 0], 0.8, VERF[3]);
  verfpot(THREE, b, [3.9, GROND + 1.06, -8.2], [0, 0.25, PI / 2 - 0.06], 1, VERF[1], false);
  b.voeg(v.rooster(4, 40, (u, w) => { const a = w * 2 * PI, k = u * (0.8 + 0.45 * ruis(cos(a) * 1.5 + 8, sin(a) * 1.5)); return [cos(a) * k * 1.6, 0.09 * (1 - u ** 5), sin(a) * k * 1.05]; }), { pos: [1.1, GROND, -7.3], ...NAT, kleur: VERF[1] });
  const pot = (x, z, kleur, n) => { b.voeg(v.draai([[0, 0], [0.62, 0], [0.7, 0.1], [0.78, 1.3], [0.84, 1.36], [0.76, 1.42], [0.7, 1.3], [0.62, 0.3]], 22), { pos: [x, GROND, z], laag: 'strepen', uv: [6, 1], kleur, kleur2: '#fbf4e6', ruw: 0.45 }); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI + x; kwast(THREE, b, [x + cos(a) * 0.3, GROND + 0.15, z + sin(a) * 0.3], [sin(a) * 0.22, 0, -cos(a) * 0.22], 0.68 + (i % 2) * 0.12, VERF[(i + 2) % 6], VERF[(i * 2 + 1) % 4]); } };
  pot(-9.9, -6.4, VERF[0], 4); pot(9.8, -6.8, VERF[1], 4); pot(8.9, 6.7, VERF[3], 3);
  for (const [x, z, a, i] of [[-5.2, 7.5, 1.45, 0], [9.6, 8.5, -1.9, 2], [-11.4, 6.9, 1, 1]]) kwast(THREE, b, [x, GROND + 0.24, z], [PI / 2, a, 0], 1, VERF[(i + 5) % 6], VERF[i]);
  tube(THREE, b, 11.1, -3.1, 0.5, VERF[0]); tube(THREE, b, -11.2, 1.3, 2.7, VERF[1]); tube(THREE, b, 0.7, 7.7, 0.2, VERF[2]);
  // palet, plat op de grond
  const gat = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 2 * PI, k = 1.5 - 0.45 * Math.exp(-((a - 4.2) ** 2) * 6); gat[i ? 'lineTo' : 'moveTo'](cos(a) * k * 1.15, sin(a) * k * 0.85); } gat.holes.push(new THREE.Path().absarc(-0.25, -0.35, 0.2, 0, 2 * PI));
  b.voeg(new THREE.ExtrudeGeometry(gat, { depth: 0.1, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.03, bevelSegments: 1 }).rotateX(-PI / 2), { pos: [6.9, GROND + 0.04, -7.3], ...HOUT });
  for (let i = 0; i < 6; i++) { const a = 0.2 + i * 0.52; b.voeg(v.kei(0.26, i + 1, 0, 10, 7).scale(1, 0.5, 1), { pos: [6.9 + cos(a) * 1.2, GROND + 0.2, -7.3 - sin(a) * 0.86], ...NAT, kleur: VERF[i] }); }
  ezel(THREE, b, 13.2, -0.4, -0.7, 0); ezel(THREE, b, -13.4, -1.2, 0.7, 1); ezel(THREE, b, -6.3, -10.2, 0.15, 2); ezel(THREE, b, 7.2, -10.2, -0.15, 3);
  // pastelkleurige ateliers achter het plein
  ['#f09fb4', '#8fd0c6', '#f6c98a', '#b9aee0', '#f2ac86', '#9ccba4', '#ee9fb8'].forEach((kleur, i) => {
    const x = -15.6 + i * 5.2, z = -15.4 - abs(i - 3) * -0.5, h = 3.6 + (i * 5 % 3) * 0.7, y = GROND;
    b.voeg(v.blok(4.6, h, 3, 0.06, 1), { pos: [x, y + h / 2, z], laag: 'steen', maat: 2.2, relief: 0.4, kleur, kleur2: '#ffffff', ruw: 0.9 });
    for (const k of [-1, 1]) b.voeg(new THREE.BoxGeometry(5, 0.16, 2.1), { pos: [x, y + h + 0.5, z + k * 0.85], rot: [k * 0.6, 0, 0], laag: 'veren', maat: 0.9, kleur: ['#5f8f97', '#c97f6a', '#7c7fa6'][i % 3], kleur2: '#3f4f63' });
    b.voeg(v.blok(1, 1.9, 0.12, 0.04, 1), { pos: [x - 1.3, y + 0.95, z + 1.52], ...HOUT, kleur: VERF[i % 6] }); b.voeg(v.blok(2, 1.5, 0.1, 0.04, 1), { pos: [x + 0.8, y + 1.9, z + 1.52], kleur: '#fffaf0' });
    for (const k of [-0.47, 0.47]) b.voeg(v.blok(0.86, 1.3, 0.1, 0.03, 1), { pos: [x + 0.8 + k, y + 1.9, z + 1.55], kleur: '#9fd0dd', ruw: 0.12, metaal: 0.2 });
  });
  const masten = [[-7.9, -9.5], [-2.7, -10], [2.7, -10], [7.9, -9.5]];
  masten.forEach(([x, z], i) => kwast(THREE, b, [x, GROND, z], [0, 0, 0], 0.84, VERF[(i + 1) % 4], VERF[(i + 2) % 4]));
  for (let i = 0; i < 3; i++) s.slinger(b, l, [masten[i][0], GROND + 2.7, masten[i][1]], [masten[i + 1][0], GROND + 2.7, masten[i + 1][1]], { kleuren: VERF.slice(0, 5), n: 10, door: 0.5, maat: 0.4 });
  s.lantaarn(b, [-8.9, GROND, 5.2], 1.7, '#ffe3a0'); s.lantaarn(b, [9.3, GROND, -4.2], 2, '#ffe3a0');
}
function bouwPotlood(THREE) {            // wit krijgt de kleur van het potlood
  const b = new Bouwer(THREE); b.voeg(new THREE.CylinderGeometry(0.2, 0.2, 2, 6, 1, true), { pos: [0, 1, 0], kleur: '#ffffff', kleur2: '#c4c4c4', laag: 'ruis', maat: 0.9, relief: 0.2, ruw: 0.3 });
  b.voeg(new THREE.CylinderGeometry(0.07, 0.2, 0.42, 6, 1, true), { pos: [0, 2.2, 0], ...HOUT, kleur: '#f0cf9c' }); b.voeg(new THREE.ConeGeometry(0.075, 0.17, 6), { pos: [0, 2.49, 0], kleur: '#ffffff', ruw: 0.5 });
  return b.geo();
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(21), poppen = new Map();
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE), straal = new Bouwer(THREE); bouwPlein(THREE, b, l);
  // de verf die uit de omgevallen pot blijft lopen
  straal.voeg(v.rooster(10, 6, (u, w) => [mix(2.3, 1.1, u), GROND + mix(0.72, 0.07, u * u), mix(-7.8, -7.35, u) + (w - 0.5) * mix(1.1, 0.8, u)]), { laag: 'ruis', uv: [1, 2], relief: 0.8, kleur: VERF[1], kleur2: '#8fe6e0', ruw: 0.12 });
  const grond = maakGrond(THREE, { laag: 'tegels', kleur: '#dca57c', kleur2: '#b9795a', vlak: 17, heuvel: 2.4, y: GROND, zaad: 6 });
  groep.add(grond, maakHorizon(THREE, 'heuvels', { kleur: '#6fb58c', kleur2: '#e79fb4', straal: 66, hoogte: 11, y: GROND, zaad: 5 }), b.mesh(), l.mesh({ dubbel: true }), straal.mesh({ dubbel: true, stroom: -0.5 }));
  groep.add(strooi(THREE, bouwPotlood(THREE), Array.from({ length: 44 }, (_, i) => [-17.2 + i * 0.8, GROND, -11.6 - 0.15 * (i % 2), 0.8 + r() * 0.35, r() * 3, VERF[i * 7 % 6]])));
  groep.add(maakPubliek(THREE, [[-3, -6.4], [-2.2, -6.6], [-0.5, -6.1], [2.6, -6.5], [5, -6.4], [4.2, -6.2], [-11.4, -3.6], [-8.9, -5.4], [11.2, -4.6], [-10.2, 3.3], [-10.9, 2.8], [-9.5, 3.9], [10.3, 3], [9.7, 2.2], [10.8, 0.9], [-4, 6.6], [3.4, 6.4], [7.6, 6.2]].map(([x, z]) => [x, GROND, z, 1.05 + r() * 0.25, Math.atan2(-x, -z)]), VERF.slice(0, 5)));

  const wit = new THREE.Color('#ffffff'), vaal = new THREE.Color('#a7adb5'), fx = maakEffecten(THREE);
  const tegels = KLEUREN.map(([, kleur, soort]) => { const m = strooi(THREE, bouwTegel(THREE, soort), [[0, 0, 0, 1, 0, kleur]]), vol = volle(THREE, kleur), t = { m, kleur: vol, nu: vol.clone() }; groep.add(m); return t; });
  const bordGeo = KLEUREN.map(([, kleur, soort]) => bouwBord(THREE, kleur, soort)), borden = [-1, 1].map((k) => { const m = new THREE.Mesh(bordGeo[0], kistMateriaal(THREE)); m.castShadow = m.receiveShadow = true; m.userData.kant = k; groep.add(m); return m; });
  // rood kruis met witte rand, schuin boven wie laatste was (de pijl "jij" zit er recht boven)
  const kb = new Bouwer(THREE);
  for (const k of [-1, 1]) {
    kb.voeg(v.blok(1.2, 0.36, 0.08, 0.04, 1), { rot: [0, 0, k * PI / 4], pos: [0, 0, -0.06], kleur: '#ffffff', gloei: 0.7 });
    kb.voeg(v.blok(1.04, 0.2, 0.1, 0.03, 1), { rot: [0, 0, k * PI / 4], kleur: '#e5202a', gloei: 0.8 });
  }
  const kruis = kb.mesh({ schaduw: false, ontvang: false }); kruis.visible = false;
  groep.add(fx.mesh, kruis);
  // De plaats van het bord hangt af van de beeldverhouding; de grond is altijd in beeld.
  let breed = null;
  grond.onBeforeRender = (_, __, camera) => {
    const nu = camera.aspect > 1.55; if (nu === breed || !camera.aspect) return; breed = nu;
    for (const m of borden) { const [x, y, z] = nu ? BORD_BREED : BORD_SMAL; m.position.set(x * m.userData.kant, y, z); m.rotation.set(-0.55, 0, 0); }
  };
  grond.onBeforeRender(null, null, { aspect: globalThis.innerWidth / globalThis.innerHeight || 1.8 });

  let eerste = true, ronde = 0, sprong = -9, fase = 'ren', drup = 0, gejuicht = false;
  return {
    zet(staat) {
      const t = klok.tijd.value, uitslag = staat.fase === 'uitslag', voorbij = staat.t > 0 && klaar(staat), top = Math.min(...staat.spelers.map((s) => s.straf)), doelKleur = KLEUREN[staat.doel][1];
      if (staat.ronde !== ronde) { ronde = staat.ronde; sprong = t; for (const m of borden) m.geometry = bordGeo[staat.doel]; }
      const veer = Math.exp(-(t - sprong) * 4) * sin((t - sprong) * 16) * 0.16; for (const m of borden) m.scale.setScalar(1 + veer + sin(t * 4) * 0.015);
      staat.vlakken.forEach((k, plek) => {
        const q = tegels[k], [x, z] = PLEKKEN[plek], f = eerste ? 1 : 0.22, goed = uitslag && k === staat.doel, p = q.m.position;
        p.x += (x - p.x) * f; p.z += (z - p.z) * f; p.y = k * 0.003 + (goed ? abs(sin(staat.t * 9)) * 0.1 : 0);   // k: schuivende vlakken flikkeren niet door elkaar
        q.nu.lerp(uitslag && !goed ? vaal : q.kleur, 0.25); q.m.setColorAt(0, q.nu); q.m.instanceColor.needsUpdate = true;
      });
      if (uitslag && fase === 'ren') {
        const [x, z] = PLEKKEN[doelPlek(staat)];
        for (const [dx, dz] of [[-1.9, -1.7], [1.9, -1.7], [-1.9, 1.7], [1.9, 1.7]]) fx.spuit('druppel', x + dx, 0.1, z + dz, { n: 11, kleur: [doelKleur, '#ffffff'], snel: 2, omhoog: 4.6, val: 10, duur: 0.9, maat: 0.3 });
        for (const s of staat.spelers) if (s.id !== staat.laatste) fx.spuit('ster', s.x, 1.5, s.z, { n: 8, kleur: ['#ffe066', '#fff3b0'], snel: 2.4, omhoog: 3.2, val: 6, duur: 0.7, maat: 0.38 }); else fx.sterren(s.x, 1.5, s.z);
      }
      fase = staat.fase;
      kruis.visible = false;
      for (const s of staat.spelers) {
        let p = poppen.get(s.id);
        if (!p) {
          p = { h: new THREE.Group(), figuur: maakFiguur(s.figuur, THREE), stap: 0 };
          p.h.add(p.figuur, spelerRing(THREE, figuurInfo(s.figuur).kleur)); p.h.position.set(s.x, 0.07, s.z); groep.add(p.h); poppen.set(s.id, p);
        }
        const dx = s.x - p.h.position.x, dz = s.z - p.h.position.z; p.h.position.x += dx * 0.45; p.h.position.z += dz * 0.45;
        const mis = uitslag && s.id === staat.laatste, goed = uitslag && !mis && s.aankomst !== null;
        p.h.position.y = 0.07 + (goed ? tegels[staat.doel].m.position.y : 0);
        // het kruis aan de kant waar de anderen niet staan
        if (mis) { kruis.visible = true; kruis.position.set(p.h.position.x + (s.x < PLEKKEN[doelPlek(staat)][0] ? -0.85 : 0.85), 1.9, p.h.position.z); kruis.rotation.x = -0.75; kruis.scale.setScalar(1 + veer * 2 + abs(sin(t * 6)) * 0.12); }
        const d = s.kijk + (mis ? sin(t * 9) * 0.7 : 0) - p.h.rotation.y; p.h.rotation.y += Math.atan2(sin(d), cos(d)) * 0.35;
        // wie door natte verf rent, spettert in de kleur van dat vlak
        if (hypot(dx, dz) > 0.08 && t > p.stap) { const plek = PLEKKEN.findIndex((_, i) => opVlak(s, i)); if (plek >= 0) { p.stap = t + 0.14; fx.spuit('druppel', s.x, 0.1, s.z, { n: 3, kleur: KLEUREN[staat.vlakken[plek]][1], snel: 1.3, omhoog: 1.8, val: 8, duur: 0.45, maat: 0.2, spreid: 0.25 }); } }
        stand(p.figuur, voorbij ? (s.straf === top ? 'juich' : 'baal') : mis ? 'baal' : goed ? 'juich' : '');
      }
      if (voorbij && !gejuicht) { gejuicht = true; for (const s of staat.spelers) if (s.straf === top) fx.confetti(s.x, 1.4, s.z); }
      if (t > drup) { drup = t + 0.28; fx.spuit('druppel', 1.3, GROND + 0.15, -7.4, { n: 2, kleur: [VERF[1], '#c9f4f0'], snel: 0.8, omhoog: 1.5, val: 8, duur: 0.5, maat: 0.17, spreid: 0.3 }); }
      eerste = false;
    },
    weg() { thema.weg(); for (const g of bordGeo) g.dispose(); ruimOp(groep); poppen.clear(); },
  };
}
