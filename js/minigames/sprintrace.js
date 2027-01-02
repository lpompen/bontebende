// Hekjessprint: rennen, springen en glijden, een baan per speler met dezelfde hindernissen; het beeld schuift mee met de koploper.
import { Bouwer, glad, klok, maakEffecten, maakGrond, maakHorizon, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = Object.freeze({ id: 'sprintrace', titel: 'Hekjessprint', uitleg: 'Ren naar rechts! Houd de knop langer vast voor een verre sprong en duw omlaag om te glijden.', duurSec: 60 });

const LENGTE = 170, SNEL = 5.5, STRUIKEL = 0.9;
// Knop vasthouden = lichter stijgen, dus hoger en verder. In de lucht ga je iets langzamer: kort springen waar het kan, loont.
const SPRONG = 5.6, STIJG = 11, KORT = 24, DAAL = 22, LUCHT = 0.88, BUFFER = 0.15, GLIJ = 0.5;
// Hindernissen: [lengte in meters, hoogte die je moet halen]. Onder de poort door kan alleen glijdend.
export const HINDER = Object.freeze({ laag: [0, 0.38], hoog: [0, 0.9], dubbel: [1.9, 0.38], water: [2.7, 0], poort: [0, 9] });
const EERST = ['laag', 'laag', 'hoog', 'laag', 'poort', 'water', 'dubbel']; // elke soort eerst een keer, rustig opgebouwd

function maakBaan() {
  const baan = []; let zak = [];
  for (let p = 13; p < LENGTE - 9;) {
    if (!zak.length) zak = Object.keys(HINDER).map((s) => [Math.random(), s]).sort((a, b) => a[0] - b[0]).map(([, s]) => s);
    const s = EERST[baan.length] ?? zak.splice(zak[0] === baan.at(-1).s ? 1 : 0, 1)[0]; // nooit twee dezelfde achter elkaar
    baan.push({ p: Math.round(p * 10) / 10, s });
    p += HINDER[s][0] + (baan.length < 5 ? 10 : 7 + Math.random() * 2.5);
  }
  return baan;
}

export const start = (spelers) => ({
  t: 0, tekst: 'Rennen!', baan: maakBaan(),
  spelers: spelers.map((s) => ({ ...s, p: 0, y: 0, vy: 0, val: 0, glij: 0, wil: 0, nr: 0, vast: false, finish: 0 })),
});

export function stap(staat, invoer, dt) {
  staat.t += dt;
  staat.tekst = staat.t < 1.5 ? 'Rennen!' : '';
  for (const s of staat.spelers) {
    const i = invoer[s.id], struikelt = s.val > 0;
    s.val = Math.max(0, s.val - dt);
    s.wil = i.actie && !s.vast ? BUFFER : Math.max(0, s.wil - dt); // een druk vlak voor de landing telt ook
    s.vast = i.actie;
    if (s.wil && !s.y && !struikelt && !s.finish) { s.vy = SPRONG; s.wil = 0; }
    if (s.y > 0 || s.vy > 0) {
      s.vy -= (s.vy <= 0 ? DAAL : i.actie ? STIJG : KORT) * dt; s.y += s.vy * dt;
      if (s.y <= 0) { s.y = 0; s.vy = 0; }
    }
    // Glijden: omlaag duwen geeft een halve seconde volle vaart; blijven liggen is kruipen.
    const glijdt = !struikelt && !s.finish && !s.y && (i.y < -0.5 || (s.glij > 0 && s.glij < GLIJ));
    s.glij = glijdt ? s.glij + dt : 0;
    if (struikelt || s.finish) continue;
    const tempo = glijdt ? (s.glij < GLIJ ? 1 : 0.6) : i.x > 0.1 ? Math.min(1, Math.hypot(i.x, i.y)) : 0;
    const oud = s.p, o = staat.baan[s.nr];
    s.p += SNEL * tempo * (s.y ? LUCHT : 1) * dt;
    if (o && s.p >= o.p) {
      const [lang, hoog] = HINDER[o.s], einde = o.p + lang, rand = oud < o.p || s.p >= einde;
      const mis = o.s === 'poort' ? !glijdt : o.s === 'water' ? !s.y && s.p < einde : rand && s.y < hoog;
      if (mis) s.val = STRUIKEL;
      if (mis || s.p >= einde) s.nr++;
    }
    if (s.p >= LENGTE) { s.p = LENGTE; s.finish = staat.t; }
  }
  return staat;
}

// Is op één na iedereen binnen, dan staat ook de laatste plaats vast.
export const klaar = (staat) => staat.t >= meta.duurSec || staat.spelers.filter((s) => s.finish).length >= staat.spelers.length - 1;

export function rangorde(staat) {
  const sleutel = (s) => (s.finish ? 1e6 - s.finish : s.p);
  return [...new Set(staat.spelers.map(sleutel))].sort((a, b) => b - a)
    .map((w) => staat.spelers.filter((s) => sleutel(s) === w).map((s) => s.id));
}

const AFZET = { laag: 1.3, hoog: 2.2, dubbel: 1.5, water: 1.1, poort: 1.2 };
export function bot(staat, spelerId) {
  const ik = staat.spelers.find((s) => s.id === spelerId), o = staat.baan[ik.nr];
  if (ik.finish) return { x: 0, y: 0, actie: false };
  const dichtbij = !!o && !ik.val && o.p - ik.p < AFZET[o.s];
  if (o?.s === 'poort') return { x: dichtbij ? 0.6 : 1, y: dichtbij ? -0.8 : 0, actie: false };
  return { x: 1, y: 0, actie: dichtbij && (ik.y === 0 || (ik.vy > 0 && o.s !== 'laag')) }; // vasthouden bij een verre sprong
}

// ---------------------------------------------------------------- beeld: een vol atletiekstadion in de middagzon
// De banen liggen wat naar achteren: vooraan links en rechts zitten het stuurvlak en de knop.
const BREED = 1.9, MIDDEN = -1.05, LUS = 24, VAKKEN = 3, VOOR = -1.8, MAX = 24, BORD = 4.6;
// Plek in beeld van wie `achter` meter achter de koploper ligt: dichtbij op schaal, verder weg ingedikt, altijd zichtbaar.
const plekAchter = (achter) => VOOR - (achter < 2 ? achter : 2 + 1.6 * (1 - exp((2 - achter) / 5)));
const { sin, cos, PI, max, min, abs, exp, floor } = Math;
const THEMA = {
  zenit: '#1159bd', midden: '#5cb2ee', kim: '#dcf0fa', zon: [-8, 12, 6], zonKleur: '#ffeac0', zonKracht: 2.9, gloed: [-0.45, 0.4, -1], gloedKleur: '#fffbe6',
  hemel: '#c4e2ff', bodem: '#a86a48', vulKracht: 0.35, rand: '#cfe8ff', randKracht: 0.9, mist: [42, 170], mistKleur: '#cbe4f1', wolk: 0.75, schaduw: 13,
};
// Kleur zegt wat je moet doen: rood = tikken, oranje = vasthouden, paars = glijden. Dezelfde kleur staat op de grond ervoor.
const DOE = { laag: ['#f0483e', 1], hoog: ['#ff9d1c', 3], dubbel: ['#ff9d1c', 3], water: ['#ff9d1c', 3], poort: ['#8a4fe0', 2] };

// Eén vak van het stadion (24 m, naadloos): gras, band, reclameborden, tribune, dak, lichtmast, scorebord en zandbak.
function bouwVak(THREE, b, l, [achter, vooraan, banen]) {
  const v = vormen(THREE), s = stukken(THREE), doos = (w, h, d) => new THREE.BoxGeometry(w, h, d), halve = LUS / 2;
  const voorDiep = 8.15 - vooraan, achterDiep = achter + 6.75;   // het gras sluit aan op de buitenste banen
  for (let i = 0; i < 6; i++) {          // gemaaide banen in het gras
    const o = { laag: 'gras', maat: 1.5, kleur: i % 2 ? '#4f9f38' : '#6ab845', kleur2: i % 2 ? '#74bb49' : '#93d45c', ruw: 0.95 };
    b.voeg(doos(4, 0.1, voorDiep), { pos: [-10 + i * 4, -0.05, 8.2 - voorDiep / 2], ...o }); b.voeg(doos(4, 0.1, achterDiep), { pos: [-10 + i * 4, -0.05, -6.53 + achterDiep / 2], ...o });
  }
  for (let i = 0; i < LUS; i++) for (const z of [achter - 0.15, vooraan + 0.15]) b.voeg(doos(0.97, 0.16, 0.2), { pos: [i + 0.5 - halve, 0.02, z], laag: 'ruis', maat: 0.9, kleur: i % 2 ? '#fff3e0' : '#2579cf', kleur2: i % 2 ? '#dccfb8' : '#1b5a9f', ruw: 0.6 });
  // reclameborden met eigen tekens: ster, bol, bliksem, golf
  const vlak = ['#ffc21f', '#f4513f', '#16a39a', '#6a48d6', '#ff7f22', '#2673dd', '#ec4c8c'];
  for (let i = 0; i < 6; i++) {
    const x = -10 + i * 4, z = -6.02, rot = [-0.16, 0, 0], op = '#fffaf0';
    b.voeg(doos(3.86, 0.74, 0.12), { pos: [x, 0.42, z], rot, laag: i % 3 === 1 ? 'strepen' : 'ruis', maat: 1.4, relief: 0, kleur: vlak[i], kleur2: i % 3 === 1 ? '#ff7763' : vlak[i], ruw: 0.45 });
    b.voeg(doos(3.9, 0.06, 0.16), { pos: [x, 0.8, z - 0.06], rot, kleur: '#f4f6fb', metaal: 0.4, ruw: 0.35 });
    for (const k of [-1.15, 0, 1.15]) {
      const p = [x + k, 0.42, z + 0.07];
      if (i % 4 === 0) for (let j = 0; j < 5; j++) { const a = j * 2 * PI / 5; b.voeg(v.kegel(0.085, 0.24, 3), { pos: [p[0] + sin(a) * 0.12, p[1] + cos(a) * 0.12, p[2]], rot: [0, 0, -a], schaal: [1, 1, 0.25], kleur: op, ruw: 0.5 }); }
      else if (i % 4 === 1) b.voeg(v.ring(0.18, 0.055, 14, 4), { pos: p, rot, kleur: op, ruw: 0.5 });
      else if (i % 4 === 2) for (const q of [-1, 1]) b.voeg(doos(0.12, 0.3, 0.03), { pos: [p[0] + q * 0.05, p[1] + q * 0.1, p[2] + 0.02], rot: [-0.16, 0, -0.5], kleur: op, ruw: 0.5 });
      else b.voeg(v.slang([[-0.4, 0, 0], [-0.2, 0.12, 0], [0, 0, 0], [0.2, -0.12, 0], [0.4, 0, 0]], 0.05, { nu: 8, nv: 4 }), { pos: p, rot, kleur: op, ruw: 0.5 });
    }
  }
  // tribune: treden, gekleurde banken per vak, trappen en een reling
  for (let q = 0; q < 5; q++) {
    const top = 0.5 + q * 0.42, z = -7.5 - q * 0.85;
    b.voeg(doos(LUS, top, 0.87), { pos: [0, top / 2, z], laag: 'ruis', maat: 1.7, kleur: '#c9b79f', kleur2: '#9a8a78', ruw: 0.9 });
    b.voeg(doos(LUS, 0.05, 0.07), { pos: [0, top, z + 0.42], kleur: '#fff0d6', ruw: 0.7 });
    for (let i = 0; i < 3; i++) {
      const o = { laag: 'hout', maat: 1.3, kleur: ['#2579cf', '#ef5f33', '#12968b'][i], kleur2: ['#184f91', '#a93c19', '#0b665e'][i], ruw: 0.55 };
      b.voeg(doos(6.7, 0.1, 0.36), { pos: [-8 + i * 8, top + 0.19, z - 0.06], ...o }); b.voeg(doos(6.7, 0.22, 0.07), { pos: [-8 + i * 8, top + 0.36, z - 0.32], rot: [-0.15, 0, 0], ...o });
      b.voeg(doos(1, 0.2, 0.42), { pos: [-4 + i * 8 - (i > 1 ? 0.5 : 0), top + 0.1, z + 0.21], laag: 'ruis', kleur: '#f5c536', kleur2: '#c9971c', ruw: 0.8 });
    }
  }
  b.voeg(v.staaf(0.045, 0.045, LUS, 6), { pos: [0, 1.02, -6.95], rot: [0, 0, PI / 2], kleur: '#eef2f8', metaal: 0.5, ruw: 0.3 });
  b.voeg(doos(LUS, 0.62, 0.14), { pos: [0, 0.4, -6.95], laag: 'metaal', maat: 1.3, kleur: '#23427a', kleur2: '#14264a', ruw: 0.5, metaal: 0.2 });
  for (let i = 0; i < 12; i++) b.voeg(v.staaf(0.03, 0.03, 0.36, 4), { pos: [-11 + i * 2, 0.86, -6.95], kleur: '#eef2f8', metaal: 0.5, ruw: 0.3 });
  // achterwand met poorten, dak op spanten, vlaggen
  b.voeg(doos(LUS, 3.4, 0.5), { pos: [0, 1.7, -11.9], laag: 'steen', maat: 2.4, kleur: '#dcc7a6', kleur2: '#98835f', ruw: 0.9 });
  for (let i = 0; i < 6; i++) {
    const x = i * 4 - halve;
    b.voeg(doos(1.7, 0.7, 0.12), { pos: [x + 2, 2.72, -11.64], kleur: '#27446f', ruw: 0.25, metaal: 0.3 });
    b.voeg(v.slang([[x, 0.5, -12.3], [x, 4.3, -12.5], [x, 5.3, -10.4], [x, 5.5, -7.9]], [0.17, 0.15, 0.1, 0.06], { nu: 6, nv: 5 }), { kleur: '#f6f8fc', ruw: 0.4, metaal: 0.2 });
    l.voeg(v.rooster(4, 3, (u, w) => [x + w * 4, 5.0 + sin(u * PI * 0.62) * 0.95 - 0.35 * sin(w * PI), -12.6 + u * 4.7]), { laag: 'stof', maat: 0.7, kleur: i % 2 ? '#fff3dc' : '#ff9d2a', kleur2: i % 2 ? '#e3d3b4' : '#e07c12', ruw: 0.85 });
    if (i % 2) s.vlag(b, l, [x + 2, 5.5, -12.3], 1.7, vlak[i], '#fffaf0');
  }
  for (const [x, k] of [[-8.2, 0], [0, 3], [8, 2]]) s.vlag(b, l, [x, 0, -5.72], 1.9, vlak[k], '#fffaf0');
  // lichtmast
  b.voeg(v.staaf(0.26, 0.14, 11, 7), { pos: [-8, 5.5, -13.4], laag: 'metaal', maat: 1.5, kleur: '#c4ccd9', kleur2: '#7c8799', metaal: 0.6, ruw: 0.4 });
  b.voeg(doos(3, 1.5, 0.25), { pos: [-8, 11.4, -13.2], rot: [0.3, 0, 0], kleur: '#3a4558', metaal: 0.5, ruw: 0.5 });
  for (let i = 0; i < 8; i++) b.voeg(v.bol(0.24, 7, 4), { pos: [-9.05 + (i % 4) * 0.7, 11.75 - floor(i / 4) * 0.66, -13 + floor(i / 4) * -0.2], schaal: [1, 1, 0.4], kleur: '#fffbe0', gloei: 1.3 });
  // scorebord; de balken erop bewegen mee met de stand
  for (const x of [BORD - 0.3, BORD + 2.7]) b.voeg(v.staaf(0.1, 0.08, 1.5, 7), { pos: [x, 0.75, -6.5], kleur: '#c4ccd9', metaal: 0.6, ruw: 0.35 });
  b.voeg(v.blok(4, 1.72, 0.24, 0.1, 1), { pos: [BORD + 1.2, 1.95, -6.5], kleur: '#ffc02a', metaal: 0.45, ruw: 0.35 }); b.voeg(doos(3.76, 1.48, 0.1), { pos: [BORD + 1.2, 1.95, -6.41], laag: 'metaal', maat: 2, kleur: '#1c2547', kleur2: '#121935', ruw: 0.6 });
  for (let i = 0; i < banen; i++) b.voeg(doos(2.9, 0.05, 0.02), { pos: [BORD + 1.45, 2.4 - i * 0.34, -6.355], kleur: '#3a4878', ruw: 0.6 });
  for (let i = 0; i < 9; i++) b.voeg(v.bol(0.07, 5, 3), { pos: [BORD - 0.6 + i * 0.45, 2.86, -6.42], kleur: '#fff0b0', gloei: 1.3 });
  // middenterrein vooraan: zandbak met hark, kegels, bank met bidons, ballen, hekjesstapel, bloemenrand
  b.voeg(doos(6, 0.12, 1.3), { pos: [-7.6, 0.03, 4.28], laag: 'hout', maat: 1.4, kleur: '#fff3dc', kleur2: '#d9bf92', ruw: 0.8 });
  b.voeg(v.rooster(4, 14, (u, w) => [-10.45 + w * 5.7, 0.16 + 0.05 * sin(w * 21) * sin(u * 6), 4.84 - u * 1.12]), { laag: 'zand', maat: 1.1, kleur: '#f2cf82', kleur2: '#cf9f4d', ruw: 0.95 });
  b.voeg(v.staaf(0.035, 0.035, 1.7, 5), { pos: [-6, 0.24, 4.2], rot: [0.1, 0.6, PI / 2], laag: 'hout', kleur: '#8f5c2e' }); b.voeg(doos(0.07, 0.06, 0.5), { pos: [-5.32, 0.2, 3.72], rot: [0, 0.6, 0], kleur: '#2673dd', ruw: 0.4 });
  for (const [x, z, k] of [[-4, 3.6, 0], [-3.4, 4.5, 1], [11, 3.7, 0], [-11.3, 3.7, 1], [4.4, 5.4, 0]]) { b.voeg(v.kegel(0.17, 0.46, 9), { pos: [x, 0.25, z], laag: 'strepen', maat: 0.34, kleur: k ? '#ff6a18' : '#2579cf', kleur2: '#fff6e8', ruw: 0.5 }); b.voeg(doos(0.42, 0.06, 0.42), { pos: [x, 0.03, z], kleur: k ? '#d9530f' : '#1b5a9f' }); }
  for (const z of [0, 0.3]) b.voeg(doos(2.4, 0.07, 0.24), { pos: [-1, 0.44, 5.35 + z], laag: 'hout', maat: 1, kleur: '#b97a42', kleur2: '#70421f', ruw: 0.8 });
  for (const x of [-1.9, -0.1]) b.voeg(doos(0.1, 0.42, 0.5), { pos: [x, 0.21, 5.5], kleur: '#f6f8fc', metaal: 0.4, ruw: 0.4 });
  for (let i = 0; i < 4; i++) { b.voeg(v.staaf(0.07, 0.06, 0.24, 7), { pos: [-1.8 + i * 0.26, 0.6, 5.42], kleur: vlak[i * 2 % 7], ruw: 0.25 }); b.voeg(v.staaf(0.035, 0.03, 0.07, 5), { pos: [-1.8 + i * 0.26, 0.75, 5.42], kleur: '#fefefe' }); }
  b.voeg(v.slang([[-0.4, 0.49, 5.62], [-0.18, 0.5, 5.63], [-0.1, 0.3, 5.82], [-0.08, 0.12, 5.84]], 0.16, { nu: 6, nv: 6, plat: 0.18 }), { laag: 'strepen', maat: 0.3, kleur: '#ec4c8c', kleur2: '#fff6e8', ruw: 0.95 });
  for (let i = 0; i < 5; i++) b.voeg(v.bol(0.2, 9, 6), { pos: [5.6 + (i % 3) * 0.42 + (i > 2 ? 0.21 : 0), i > 2 ? 0.53 : 0.2, 5.6], laag: 'strepen', maat: 0.3, kleur: vlak[i], kleur2: '#fff6e8', ruw: 0.35 });
  for (let i = 0; i < 3; i++) b.voeg(doos(1.5, 0.07, 0.09), { pos: [9.2, 0.1 + i * 0.13, 5.5 + i * 0.05], rot: [0, 0.12 * (i - 1), 0], kleur: ['#f0483e', '#fff6e8', '#ff9d1c'][i], ruw: 0.5 });
  for (const [x, z, q, kl] of [[1.1, 5.6, 0.7, '#ff6f91'], [-11.9, 6.2, 0.65, '#ffd23f'], [7.9, 6.1, 0.6, '#ffd23f']]) s.struik(b, [x, 0, z], q, floor(x + 20), { bloem: kl });
  for (let i = 0; i < 4; i++) { const x = -9 + i * 6; b.voeg(doos(4.6, 0.5, 0.6), { pos: [x, 0.2, 7.1], laag: 'mos', maat: 0.5, kleur: '#2f7a3a', kleur2: '#79bb4a', ruw: 0.95 }); b.voeg(doos(0.9, 0.34, 0.5), { pos: [x + 3, 0.12, 7.1], laag: 'hout', kleur: ['#2673dd', '#f4513f', '#ffc21f', '#16a39a'][i], kleur2: '#fff3e0' }); }   // haag met bloembakken (tablet)
  for (let i = 0; i < 40; i++) b.voeg(v.kegel(0.07, 0.13, 4), { pos: [-11.8 + i * 0.6 + sin(i * 9) * 0.15, 0.12, vooraan + 0.42 + (i % 3) * 0.08], rot: [PI, 0, 0], kleur: ['#ff5d86', '#ffd23f', '#fefaf2', '#9a6bef'][i % 4], gloei: 0.12, wind: 0.02 });
}

// Simpele toeschouwer: veel stuks, dus weinig driehoeken. Wit wordt de kleur van de plek.
function bouwFan(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE), w = -0.16;
  b.voeg(v.romp([[0, 0.14, 0.13], [0.16, 0.25, 0.21], [0.4, 0.21, 0.18], [0.56, 0.02, 0.02]], { nu: 4, nv: 7 }), { laag: 'vezel', maat: 0.5, relief: 0.5, kleur: '#ffffff', kleur2: '#a5a5a5', wind: w });
  for (const k of [-1, 1]) {
    b.voeg(v.bol(0.066, 5, 3), { pos: [k * 0.085, 0.4, 0.16], kleur: '#fefefe', ruw: 0.3, wind: w }); b.voeg(v.bol(0.036, 4, 2), { pos: [k * 0.08, 0.405, 0.215], kleur: '#1a1722', wind: w });
    b.voeg(new THREE.ConeGeometry(0.06, 0.34, 3, 1, true), { pos: [k * 0.27, 0.42, 0.06], rot: [0, 0, -k * 0.45], kleur: '#ffffff', wind: w * 1.3 });
  }
  return b.voeg(new THREE.ConeGeometry(0.11, 0.2, 5, 1, true), { pos: [0, 0.6, 0], kleur: '#fff1c9', wind: w }).geo();
}

// Hindernissen; wit krijgt per plek de kleur uit DOE. Hekjes draaien om de voet als ze omvallen.
function bouwHekje(THREE, hoog) {
  const v = vormen(THREE), b = new Bouwer(THREE), doos = (w, h, d) => new THREE.BoxGeometry(w, h, d), y = hoog ? 0.92 : 0.45;
  for (const k of [-1, 1]) {
    b.voeg(v.staaf(0.05, 0.05, y, 7), { pos: [0, y / 2, k * 0.78], kleur: '#eef2f8', metaal: 0.6, ruw: 0.3 }); b.voeg(doos(0.62, 0.07, 0.13), { pos: [-0.14, 0.04, k * 0.78], kleur: '#3b4664', ruw: 0.5 });
    b.voeg(v.slang([[-0.36, 0.06, k * 0.78], [0, y * 0.72, k * 0.78]], 0.03, { nu: 1, nv: 4 }), { kleur: '#c4ccd9', metaal: 0.6, ruw: 0.3 }); b.voeg(v.bol(0.085, 7, 4), { pos: [0, y + 0.1, k * 0.84], kleur: '#ffd23f', ruw: 0.35 });
  }
  for (let i = 0; i < 5; i++) for (const q of hoog ? [0, -0.34] : [0]) b.voeg(doos(0.24, 0.17, 0.35), { pos: [0, y + q, (i - 2) * 0.35], laag: 'stof', maat: 0.16, relief: 0.3, kleur: i % 2 ? '#fefaf2' : '#ffffff', kleur2: i % 2 ? '#e8e0d2' : '#d0d0d0', ruw: 0.55, gloei: 0.08 });
  return b.geo();
}
function bouwBak(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE), L = HINDER.water[0];
  b.voeg(new THREE.BoxGeometry(L, 0.06, 1.8), { pos: [L / 2, 0.01, 0], kleur: '#1d6fae' });
  for (const k of [-1, 1]) b.voeg(v.slang([[0, 0.1, k * 0.92], [L / 2, 0.1, k * 0.94], [L, 0.1, k * 0.92]], 0.11, { nu: 3, nv: 7 }), { laag: 'strepen', uv: [1, 5], kleur: '#fefaf2', kleur2: '#2f86d8', ruw: 0.35 });
  b.voeg(v.slang([[L, 0.1, -0.95], [L, 0.1, 0.95]], 0.11, { nu: 2, nv: 7 }), { kleur: '#fefaf2', ruw: 0.35 });
  return b.voeg(v.slang([[0, 0.13, -0.98], [0, 0.13, 0.98]], 0.16, { nu: 2, nv: 8 }), { kleur: '#ffffff', ruw: 0.35, gloei: 0.08 }).geo();
}
function bouwPoort(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  for (const k of [-1, 1]) { b.voeg(v.staaf(0.09, 0.07, 1.75, 8), { pos: [0, 0.87, k * 0.95], laag: 'strepen', uv: [1, 3], kleur: '#fefaf2', kleur2: '#5a2ba6', ruw: 0.4 }); b.voeg(new THREE.BoxGeometry(0.7, 0.1, 0.24), { pos: [0, 0.05, k * 0.95], kleur: '#3b4664' }); b.voeg(v.bol(0.12, 9, 6), { pos: [0, 1.8, k * 0.95], kleur: '#ffd23f', ruw: 0.35 }); }
  b.voeg(v.slang([[0, 1.42, -0.92], [0, 1.42, 0.92]], 0.24, { nu: 3, nv: 10 }), { laag: 'stof', maat: 0.2, relief: 0.3, kleur: '#ffffff', kleur2: '#cfcfcf', ruw: 0.6, gloei: 0.1 });
  for (let i = 0; i < 6; i++) b.voeg(v.staaf(0.25, 0.25, 0.1, 12), { pos: [0, 1.42, (i - 2.5) * 0.3], rot: [PI / 2, 0, 0], kleur: i % 2 ? '#fefaf2' : '#ffd23f', ruw: 0.6 });
  for (let i = 0; i < 9; i++) b.voeg(new THREE.BoxGeometry(0.05, 0.26, 0.13), { pos: [0, 1.08, (i - 4) * 0.2], kleur: i % 2 ? '#ffffff' : '#fefaf2', ruw: 0.9, wind: (q) => (0.13 - q.y) * 0.25 });
  return b.geo();
}
// Camerawagentje dat op een rail met de koploper meerijdt.
function bouwWagen(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.blok(1.3, 0.24, 0.62, 0.07, 1), { pos: [0, 0.3, 0], laag: 'metaal', maat: 0.8, kleur: '#ff6a5a', kleur2: '#b93a30', ruw: 0.4 });
  for (const x of [-0.45, 0.45]) for (const z of [-0.3, 0.3]) b.voeg(v.staaf(0.14, 0.14, 0.1, 12), { pos: [x, 0.15, z], rot: [PI / 2, 0, 0], kleur: '#2b2f3c', ruw: 0.8 });
  b.voeg(v.staaf(0.06, 0.05, 0.62, 8), { pos: [0.3, 0.7, 0], kleur: '#c4ccd9', metaal: 0.6, ruw: 0.3 });
  b.voeg(v.blok(0.34, 0.3, 0.56, 0.06, 1), { pos: [0.3, 1.1, 0.05], kleur: '#39415a', ruw: 0.45 }); b.voeg(v.staaf(0.12, 0.16, 0.26, 12), { pos: [0.3, 1.1, 0.42], rot: [PI / 2, 0, 0], kleur: '#1c2133', ruw: 0.3 }); b.voeg(v.bol(0.11, 10, 6), { pos: [0.3, 1.1, 0.53], schaal: [1, 1, 0.3], kleur: '#8fd4ff', ruw: 0.05 }); b.voeg(v.bol(0.04, 6, 4), { pos: [0.18, 1.28, 0.25], kleur: '#ff3b30', gloei: 1.6 });
  b.voeg(v.romp([[0, 0.02, 0.02], [0.02, 0.19, 0.17], [0.2, 0.24, 0.21], [0.42, 0.2, 0.18], [0.56, 0.1, 0.1], [0.59, 0.01, 0.01]], { nu: 7, nv: 11 }), { pos: [-0.3, 0.42, 0], schaal: 1.25, laag: 'vezel', maat: 0.5, kleur: '#4ec9c0', kleur2: '#2c9188' });
  for (const k of [-1, 1]) { b.voeg(v.bol(0.07, 8, 5), { pos: [-0.3 + k * 0.1, 0.92, 0.22], kleur: '#fefefe', ruw: 0.3 }); b.voeg(v.bol(0.04, 6, 4), { pos: [-0.28 + k * 0.1, 0.93, 0.275], kleur: '#1a1722', ruw: 0.2 }); }
  b.voeg(v.slang([[-0.5, 1.02, 0], [-0.3, 1.2, 0], [-0.1, 1.02, 0]], 0.04, { nu: 5, nv: 5 }), { kleur: '#2b2f3c' });
  return b.mesh();
}

// Het stadion wordt pas bij de eerste zet gebouwd: dan is bekend hoeveel banen er nodig zijn. Het thema staat er meteen.
export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA);
  let binnen = null;
  return {
    zet(staat) { (binnen ??= bouwBeeld(THREE, scene, staat.spelers.length)).zet(staat); },
    weg() { thema.weg(); binnen?.weg(); },
  };
}

function bouwBeeld(THREE, scene, aantal) {
  // evenveel banen als spelers, samen in het midden van het beeld
  const BANEN = Array.from({ length: aantal }, (_, i) => MIDDEN + (i - (aantal - 1) / 2) * BREED);
  const ACHTER = MIDDEN - aantal * BREED / 2, VOORAAN = MIDDEN + aantal * BREED / 2;
  const groep = new THREE.Group(), v = vormen(THREE), s = stukken(THREE), hulp = new THREE.Object3D(), kl = new THREE.Color(), poppen = new Map();
  scene.add(groep);
  groep.add(maakGrond(THREE, { y: -0.14, kleur: '#58a640', kleur2: '#86c553', vlak: 16, heuvel: 1.5 }), maakHorizon(THREE, 'stad', { kleur: '#8ea3c8', kleur2: '#e9f3ff', straal: 95, hoogte: 17 }), maakHorizon(THREE, 'heuvels', { straal: 120, hoogte: 11, kleur: '#7fb59a', kleur2: '#a5cfae', zaad: 3 }));

  // baan: stroken die elk met hun eigen loper meeschuiven, met streepjes om de vier meter
  const strook = new Bouwer(THREE).voeg(new THREE.PlaneGeometry(88, BREED, 22, 1).rotateX(-PI / 2), { laag: 'ruis', maat: 2, relief: 0.35, kleur: '#ffffff', kleur2: '#eadfd8', ruw: 0.9 });
  for (let x = -44; x < 44; x += 4) for (const k of [-1, 1]) strook.voeg(new THREE.PlaneGeometry(0.1, 0.34).rotateX(-PI / 2), { pos: [x, 0.012, k * 0.74], kleur: '#fefaf2', ruw: 0.7 });
  const stroken = strooi(THREE, strook.geo(), BANEN.map((z, i) => [0, 0, z, 1, 0, i % 2 ? '#f08f63' : '#e67f55']), { schaduw: false });
  const lijnen = new Bouwer(THREE); for (const z of [...BANEN.map((z) => z - BREED / 2), VOORAAN]) lijnen.voeg(new THREE.PlaneGeometry(88, 0.1).rotateX(-PI / 2), { pos: [0, 0.014, z], kleur: '#fefaf2', ruw: 0.7 });
  lijnen.voeg(new THREE.BoxGeometry(88, 0.05, 0.08), { pos: [0, 0.03, -5.42], kleur: '#9aa5b8', metaal: 0.7, ruw: 0.35 });
  groep.add(stroken, lijnen.mesh({ schaduw: false }));

  // stadion in drie gelijke vakken die om de beurt achteraan aansluiten
  const vb = new Bouwer(THREE), vl = new Bouwer(THREE), fan = bouwFan(THREE), r = toeval(5), vakken = [], balkGeo = new Bouwer(THREE).voeg(new THREE.BoxGeometry(1, 0.22, 0.06), { pos: [0.5, 0, 0], kleur: '#ffffff', gloei: 0.5 }).voeg(v.bol(0.12, 8, 5), { pos: [-0.01, 0, 0.02], kleur: '#ffffff', gloei: 0.5 }).geo();
  bouwVak(THREE, vb, vl, [ACHTER, VOORAAN, aantal]); const vbG = vb.mesh(), vlG = vl.mesh({ dubbel: true }), kleuren = ['#ff7d5c', '#ffd23f', '#4ec9c0', '#9a7bea', '#ff8fb8', '#8fd15a', '#5aa9f0'];
  for (let k = 0; k < VAKKEN; k++) {
    const vak = new THREE.Group(), fans = [];
    for (let q = 0; q < 5; q++) for (let i = 0; i < 3; i++) for (let j = 0; j < 9; j++) if (r() < [0.75, 0.7, 0.6, 0.15, 0.15][q]) fans.push([-10.95 + i * 8 + j * 0.74 + (r() - 0.5) * 0.2, 0.72 + q * 0.42, -7.5 - q * 0.85, 0.95 + r() * 0.35, (r() - 0.5) * 0.4, kleuren[floor(r() * 7)]]);
    for (const x of [-2.6, 2.4, 3.1, 3.8, 10.2, 11.1]) fans.push([x + r() * 0.2, 0, 4.5 + r() * 0.4, 1.05 + r() * 0.3, PI + (r() - 0.5) * 0.6, kleuren[floor(r() * 7)]]);   // op het gras, rug naar ons toe
    vak.add(k ? vbG.clone() : vbG, k ? vlG.clone() : vlG, strooi(THREE, fan, fans));
    const balken = strooi(THREE, balkGeo, BANEN.map((_, i) => [BORD, 2.45 - i * 0.34, -6.33, 1, 0, '#cccccc']), { schaduw: false }); vak.add(balken); vak.userData.balken = balken;
    vakken.push(vak); groep.add(vak);
  }

  // hindernissen en tekens op de baan: vaste voorraad, per beeld op hun plek gezet
  const voorraad = (geo, n, o) => { const m = strooi(THREE, geo, Array.from({ length: n }, () => [0, -9, 0, 1, 0, '#ffffff']), o); m.count = 0; groep.add(m); return m; };
  const pijl = new Bouwer(THREE); for (const k of [-1, 1]) pijl.voeg(new THREE.PlaneGeometry(0.62, 0.17).rotateX(-PI / 2), { pos: [-0.16, 0.016, k * 0.2], rot: [0, k * 0.75, 0], kleur: '#ffffff', gloei: 0.25, ruw: 0.6 });
  const golfje = new Bouwer(THREE).voeg(v.rooster(2, 6, (u, w) => [0.1 + w * (HINDER.water[0] - 0.2), 0.1, 0.84 - u * 1.68]), { laag: 'ruis', uv: [1.6, 1], relief: 1.6, kleur: '#2aa9e0', kleur2: '#b9f2ff', ruw: 0.12 });
  const M = { laag: voorraad(bouwHekje(THREE, false), MAX), hoog: voorraad(bouwHekje(THREE, true), 12), water: voorraad(bouwBak(THREE), 12), poort: voorraad(bouwPoort(THREE), 12), nat: voorraad(golfje.geo(), 12, { schaduw: false, stroom: 0.35 }), pijl: voorraad(pijl.geo(), 72, { schaduw: false }) };
  for (const [naam, m] of Object.entries(M)) m.name = naam;
  const zetStuk = (m, x, y, z, kantel, kleur) => { if (m.count >= m.instanceMatrix.count) return; hulp.position.set(x, y, z); hulp.rotation.set(0, 0, kantel); hulp.scale.setScalar(1); hulp.updateMatrix(); m.setMatrixAt(m.count, hulp.matrix); m.setColorAt(m.count++, kl.set(kleur)); };

  // startstreep met startblokken, finishstreep per baan, en twee finishtorens met wimpels
  const blok = new Bouwer(THREE).voeg(new THREE.PlaneGeometry(0.2, BREED - 0.1).rotateX(-PI / 2), { pos: [0.85, 0.018, 0], kleur: '#fefaf2' }).voeg(v.blok(0.9, 0.06, 0.16, 0.02, 1), { pos: [-0.5, 0.04, 0], kleur: '#9aa5b8', metaal: 0.7, ruw: 0.35 });
  for (const k of [-1, 1]) blok.voeg(v.blok(0.1, 0.24, 0.24, 0.03, 1), { pos: [-0.5 - k * 0.18, 0.15, k * 0.2], rot: [0, 0, 0.6], kleur: '#ff6a5a', ruw: 0.5 });
  const ruit = new Bouwer(THREE); for (let i = 0; i < 3; i++) for (let j = 0; j < 7; j++) ruit.voeg(new THREE.PlaneGeometry(0.34, BREED / 7).rotateX(-PI / 2), { pos: [(i - 1) * 0.34, 0.02, (j - 3) * BREED / 7], kleur: (i + j) % 2 ? '#1d2036' : '#fefaf2', ruw: 0.6 });
  const startlijn = strooi(THREE, blok.geo(), BANEN.map((z) => [0, 0, z])), finishlijn = strooi(THREE, ruit.geo(), BANEN.map((z) => [0, 0, z]), { schaduw: false });
  const tb = new Bouwer(THREE), tl = new Bouwer(THREE), toren = new THREE.Group();
  for (const z of [ACHTER - 0.5, VOORAAN + 0.55]) {
    tb.voeg(v.blok(0.95, 0.24, 0.95, 0.06, 1), { pos: [0, 0.12, z], laag: 'steen', maat: 0.7, kleur: '#e9ddc8', kleur2: '#b09f84' });
    for (let i = 0; i < 6; i++) tb.voeg(v.blok(0.6, 0.38, 0.6, 0.05, 1), { pos: [0, 0.43 + i * 0.38, z], kleur: i % 2 ? '#1d2036' : '#fefaf2', ruw: 0.5 });
    tb.voeg(v.bol(0.34, 14, 10), { pos: [0, 2.8, z], kleur: '#ffc93c', metaal: 0.75, ruw: 0.25 });
  }
  s.slinger(tb, tl, [0, 2.6, ACHTER - 0.4], [0, 2.6, VOORAAN + 0.45], { n: 14, door: 0.1, maat: 0.3 }); toren.add(tb.mesh(), tl.mesh({ dubbel: true }));

  // camerawagen, strandballen boven het publiek en overvliegende duiven
  const wagen = bouwWagen(THREE), balG = new Bouwer(THREE).voeg(v.bol(0.36, 16, 12), { laag: 'strepen', uv: [6, 1, true], kleur: '#ffffff', kleur2: '#fefaf2', ruw: 0.25 }).geo(), strand = strooi(THREE, balG, [0, 1, 2].map((i) => [0, 0, 0, 1, 0, ['#ff5d6c', '#35b6c9', '#8b55d6'][i]]));
  const db = new Bouwer(THREE).voeg(v.romp([[-0.26, 0.05, 0.02], [-0.1, 0.05, 0.05], [0.08, 0.08, 0.07], [0.24, 0.045, 0.045], [0.28, 0.01, 0.01]], { nu: 6, nv: 7 }), { rot: [PI / 2, 0, 0], kleur: '#f6f8fc' }); for (const k of [-1, 1]) db.voeg(v.blad(0.5, 0.26, { krul: -0.2, nu: 4, nv: 2 }), { richt: [k, 0.15, 0], kleur: '#e7edf6', wind: (q) => 0.5 * q.y * q.y });
  const duiven = strooi(THREE, db.geo(), [0, 1, 2, 3, 4].map(() => [0, 9, 0]), { dubbel: true }), fx = maakEffecten(THREE);
  groep.add(startlijn, finishlijn, toren, wagen, strand, duiven, fx.mesh);

  const zetPlek = (m, i, x, y, z, rx, ry, rz) => { hulp.position.set(x, y, z); hulp.rotation.set(rx, ry, rz, 'YXZ'); hulp.scale.setScalar(1); hulp.updateMatrix(); m.setMatrixAt(i, hulp.matrix); m.instanceMatrix.needsUpdate = true; };
  function nieuwePop(q, i) {
    const houder = new THREE.Group(), figuur = maakFiguur(q.figuur, THREE), { kleur } = figuurInfo(q.figuur), ring = spelerRing(THREE, kleur); houder.name = q.id; houder.add(figuur); groep.add(houder, ring);
    for (const { userData: { balken } } of vakken) { balken.setColorAt(i, kl.set(kleur)); balken.instanceColor.needsUpdate = true; }
    return { houder, figuur, ring, p: q.p, y: 0, val: 0, glij: 0, leun: 0, om: new Map(), stofT: 0, binnen: q.finish > 0 };
  }
  let voor = null, flits = 0;

  return {
    zet(staat) {
      const t = klok.tijd.value, kop = max(...staat.spelers.map((q) => q.p)), voorbij = staat.t > 0 && klaar(staat);
      voor = voor === null || abs(kop - voor) > 6 ? kop : voor + (kop - voor) * 0.3;
      const schuif = VOOR - voor;
      for (const m of Object.values(M)) m.count = 0;
      staat.spelers.forEach((q, i) => {
        if (!poppen.has(q.id)) poppen.set(q.id, nieuwePop(q, i));
        const p = poppen.get(q.id), h = p.houder, z = BANEN[i], oudP = p.p;
        p.p = abs(q.p - p.p) > 6 ? q.p : p.p + (q.p - p.p) * 0.5;
        // Elke baan schuift met zijn eigen loper mee: ook wie ver achterligt ziet zijn hindernissen op de goede plek komen.
        const x = plekAchter(max(-0.6, voor - p.p)), baan = x - p.p, o = staat.baan[max(0, q.nr - 1)];
        const nat = !q.y && q.nr > 0 && o.s === 'water' && p.p > o.p && p.p < o.p + HINDER.water[0];
        h.position.set(x, h.position.y + ((nat ? -0.16 : q.y) - h.position.y) * 0.6, z); p.ring.position.set(x, nat ? 0.1 : 0, z);
        const leef = p.figuur.userData.leef; if (leef.was) leef.was.x -= p.p - oudP; // de wereld schuift, dus de benen moeten het horen
        h.rotation.y += ((q.finish ? 0 : PI / 2 - 0.25) - h.rotation.y) * 0.3;
        const val = q.val > 0 ? sin(min(1, q.val / STRUIKEL) * PI) : 0;
        p.leun += ((q.glij ? -1.12 : val * (nat ? 0.3 : 0.75)) - p.leun) * 0.35; p.figuur.rotation.x = p.leun; p.figuur.position.y = p.leun < 0 ? -p.leun * 0.26 : 0; p.figuur.position.z = p.leun < 0 ? -p.leun * 0.45 : 0;
        stand(p.figuur, q.finish ? 'juich' : voorbij ? 'baal' : q.val > 0 ? 'val' : '');
        if (q.val > p.val) {
          if (o.s === 'water') fx.plons(x, 0.1, z); else { fx.sterren(x + 0.3, 1.1, z); fx.stof(x + 0.4, 0, z, '#ffe2cc'); }
          p.om.set(`${q.nr - 1}.${o.s === 'dubbel' && q.p > o.p + 1 ? 1 : 0}`, t);
        }
        if (!q.y && p.y > 0.05) fx.stof(x, 0, z, '#ffe2cc');
        if (p.p - oudP > 0.03 && !q.y && t > p.stofT) { p.stofT = t + (q.glij ? 0.05 : 0.2); fx.spuit('wolk', x - 0.3, 0.08, z, { n: q.glij ? 3 : 1, kleur: '#ffdcc4', snel: 0.7, omhoog: 0.6, val: 0, duur: 0.5, maat: q.glij ? 0.45 : 0.3 }); }
        if (q.finish && !p.binnen) { p.binnen = true; fx.confetti(x, 1.2, z); fx.confetti(x + 0.4, 0.4, z); }
        p.val = q.val; p.y = q.y;

        staat.baan.forEach((g, nr) => {
          const gx = g.p + baan, [kleur, tekens] = DOE[g.s]; if (gx < -17 || gx > 19) return;
          const val2 = (k) => { const sinds = t - (p.om.get(`${nr}.${k}`) ?? t); return -1.42 * glad(0, 0.22, sinds) + 0.1 * sin(min(1, sinds * 2.2) * PI * 2) * exp(-sinds * 4); };
          if (g.s === 'laag' || g.s === 'hoog') zetStuk(M[g.s], gx, 0, z, val2(0), kleur);
          else if (g.s === 'dubbel') for (const k of [0, 1]) zetStuk(M.laag, gx + k * HINDER.dubbel[0], 0, z, val2(k), kleur);
          else if (g.s === 'water') { zetStuk(M.water, gx, 0, z, 0, kleur); zetStuk(M.nat, gx, 0.02, z, 0, '#ffffff'); }
          else zetStuk(M.poort, gx, 0, z, 0, kleur);
          for (let k = 0; k < tekens; k++) zetStuk(M.pijl, gx - 1.3 - k * 0.5, 0, z, 0, kleur);
        });
        zetPlek(stroken, i, ((baan % 4) + 4) % 4, 0, z, 0, 0, 0); zetPlek(startlijn, i, max(-30, baan), 0, z, 0, 0, 0); zetPlek(finishlijn, i, min(40, LENGTE + baan), 0, z, 0, 0, 0);
        for (const { userData: { balken } } of vakken) { hulp.position.set(BORD, 2.45 - i * 0.34, -6.33); hulp.rotation.set(0, 0, 0); hulp.scale.set(0.05 + 2.75 * p.p / LENGTE, 1, 1); hulp.updateMatrix(); balken.setMatrixAt(i, hulp.matrix); balken.instanceMatrix.needsUpdate = true; }
      });
      for (const m of Object.values(M)) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
      vakken.forEach((k, i) => { const heel = LUS * VAKKEN; k.position.x = (((i - 1) * LUS + schuif + heel / 2) % heel + heel) % heel - heel / 2; });
      toren.position.x = LENGTE + schuif; toren.visible = toren.position.x < 40;

      // omgeving: op de gedeelde klok, dus ook tijdens de uitlegkaart
      wagen.position.set(1.8 + sin(t * 0.5) * 0.7, abs(sin(t * 9)) * 0.015, -5.42); wagen.rotation.z = sin(t * 9) * 0.008;
      for (let i = 0; i < 3; i++) { const f = t * 0.42 + i * 0.37, n = floor(f), u = f - n, van = (k) => sin(k * 12.9 + i * 4) * 9; zetPlek(strand, i, van(n) + (van(n + 1) - van(n)) * u, 1.9 + i * 0.3 + sin(u * PI) * 1.6, -8.6 - i * 0.5, t * 2 + i, t, 0); }
      for (let i = 0; i < 5; i++) { const x = ((t * 2.6 + i * 1.1) % 60) - 30; zetPlek(duiven, i, x, 3.2 + sin(t * 0.9 + i) * 0.25 + (i % 2) * 0.5, -5.6 - abs(i - 2) * 0.7, 0, PI / 2, 0); }
      if (t > flits) { flits = t + 0.18 + Math.random() * 0.3; const q = floor(Math.random() * 5); fx.spuit('vonk', Math.random() * 24 - 12, 1.25 + q * 0.42, -7.3 - q * 0.85, { n: 1, kleur: '#ffffff', snel: 0, omhoog: 0, val: 0, duur: 0.22, maat: 1.1, spreid: 0 }); }
    },
    weg() { ruimOp(groep); poppen.clear(); },
  };
}
