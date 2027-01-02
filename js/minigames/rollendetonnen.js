// Rollende tonnen: op een zeilschip komen losgeraakte tonnen en kistenstapels in golven over het dek.
// Over een ton kun je springen, om een stapel kisten moet je heen. Drie levens; elke golf heeft minstens een vrije baan.
import { Bouwer, klok, maakEffecten, maakWater, mix, spelerRing, stand, strooi, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'rollendetonnen', titel: 'Rollende tonnen', uitleg: 'Spring over de tonnen en loop om de kisten heen!', duurSec: 45 };

const BANEN = 7, LOOP = 5.5, SPRING = 0.9, HOOGTE = 1.6, VRIJ_HOOGTE = 0.5, RAAK_Z = 0.55, RAAK_X = 1.05;
const LEVENS = 3, SCHUDDEN = 1.5, START_Z = -4.5, EIND_Z = 6.4, X_MAX = 7, Z_MIN = -2, Z_MAX = 4.4, NADEUN = 1.2;
const { abs, sin, cos, PI, max, min, round, floor, hypot, atan2 } = Math;
const baanX = (b) => (b - (BANEN - 1) / 2) * 2;
const in_ = (staat) => staat.spelers.filter((s) => !s.uit);
const tussen = (a, b) => a + Math.random() * (b - a);
const schud = (rij) => { for (let i = rij.length - 1; i > 0; i--) { const j = floor(Math.random() * (i + 1)); [rij[i], rij[j]] = [rij[j], rij[i]]; } return rij; };

export function start(spelers) {
  const n = spelers.length;
  const thuis = schud(spelers.map((_, i) => (i - (n - 1) / 2) * 3.4));   // computers: ieder een eigen plekje, los van de startplek
  return {
    t: 0, golf: 0, volgende: 0.8, vrij: floor(Math.random() * BANEN), patronen: schud(['los', 'muur', 'trap', 'kisten', 'los']),
    tonnen: [], afT: 0, tekst: '', tekstT: 0,
    spelers: spelers.map((s, i) => ({
      ...s, x: (i - (n - 1) / 2) * (n > 3 ? 3 : 4), z: 2.5, y: 0, kijk: PI, spring: 0, schud: 0, levens: LEVENS, geraakt: 0, uit: false, uitT: 0, vorige: false,
      aard: { zaad: floor(Math.random() * 1e6), reactie: tussen(0.25, 0.75), mis: tussen(0.3, 0.65), springer: tussen(0.2, 0.8), thuisX: thuis[i], thuisZ: tussen(0.8, 3.8) },
    })),
  };
}

// Een golf: een rij over de banen met altijd een vrije baan, die hooguit drie banen van de vorige ligt.
function nieuweGolf(staat) {
  const p = min(1, staat.t / 40), nr = staat.golf++;
  let soort = staat.patronen[nr % staat.patronen.length];
  if (nr < 2 || (soort === 'muur' && p < 0.3)) soort = 'los';
  const lo = max(0, staat.vrij - 3), hi = min(BANEN - 1, staat.vrij + 3);
  staat.vrij = lo + floor(Math.random() * (hi - lo + 1));
  const vol = soort === 'muur' ? BANEN - 1 : min(BANEN - 1, max(2, round(mix(3, 5.4, p) + tussen(-0.6, 0.6) - (soort === 'kisten' ? 1 : 0))));
  const kans = soort === 'kisten' ? 0.75 : soort === 'muur' ? 0 : 0.15 + 0.3 * p;
  const banen = schud([...Array(BANEN).keys()].filter((b) => b !== staat.vrij)).slice(0, vol);
  const v = round(mix(3.2, 5, p) * 100) / 100, wacht = mix(1.5, 1.05, p), links = Math.random() < 0.5;
  for (const b of banen) {
    const later = soort === 'trap' ? (links ? b : BANEN - 1 - b) * 0.16 : 0;
    staat.tonnen.push({ golf: nr, baan: b, hoog: Math.random() < kans, z: START_Z, v, wacht: wacht + later, t0: staat.t });
  }
  staat.volgende = staat.t + mix(2.5, 1.5, p) + (soort === 'trap' ? 0.6 : 0);
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  if (staat.t >= staat.volgende) nieuweGolf(staat);
  for (const o of staat.tonnen) {
    if (o.wacht > 0) o.wacht = max(0, o.wacht - dt); else o.z += o.v * dt;
  }
  staat.tonnen = staat.tonnen.filter((o) => o.z < EIND_Z);
  if (staat.tekstT > 0 && (staat.tekstT -= dt) <= 0) { staat.tekstT = 0; staat.tekst = ''; }

  // Elke speler apart: ze lopen door elkaar heen, dus de volgorde maakt niets uit.
  const af = [];
  for (const s of staat.spelers) {
    const druk = invoer[s.id].actie && !s.vorige;
    s.vorige = invoer[s.id].actie;
    if (s.uit) continue;
    const { x, y } = invoer[s.id], n = max(1, hypot(x, y));
    s.schud = max(0, s.schud - dt);
    const om = s.schud > SCHUDDEN - 0.5;                 // net geraakt: even omgerold
    if (!om) {
      s.x = max(-X_MAX, min(X_MAX, s.x + x / n * LOOP * dt));
      s.z = max(Z_MIN, min(Z_MAX, s.z - y / n * LOOP * dt));
      if (x || y) s.kijk = atan2(x, -y);
      if (druk && s.spring === 0) s.spring = SPRING;
    }
    s.spring = max(0, s.spring - dt);
    s.y = s.spring > 0 ? HOOGTE * sin(PI * (1 - s.spring / SPRING)) : 0;
    if (s.schud === 0 && staat.tonnen.some((o) => o.wacht === 0 && (o.hoog || s.y < VRIJ_HOOGTE) && abs(s.z - o.z) < RAAK_Z && abs(s.x - baanX(o.baan)) < RAAK_X)) {
      s.geraakt++; s.levens--; s.raakT = staat.t; s.schud = SCHUDDEN; s.spring = 0; s.y = 0;
      if (s.levens === 0) { s.uit = true; s.uitT = staat.t; s.schud = 0; af.push(s.naam); }
    }
  }
  if (af.length) { staat.afT = staat.t; staat.tekst = `Plons! ${af.join(' en ')} ${af.length > 1 ? 'zijn' : 'is'} af`; staat.tekstT = 1.8; }
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec || (in_(staat).length <= 1 && staat.t - staat.afT >= NADEUN);

export function rangorde(staat) {
  const groepen = (rij, waarde) => [...new Set(rij.map(waarde))].sort((a, b) => b - a).map((w) => rij.filter((s) => waarde(s) === w).map((s) => s.id));
  // Evenveel levens: wie het langst geleden geraakt is staat voor (raakT, nooit geraakt = 0).
  return [...groepen(in_(staat), (s) => s.levens * 1000 - (s.raakT ?? 0)), ...groepen(staat.spelers.filter((s) => s.uit), (s) => s.uitT)];
}

// Vast toeval per computer en golf, zodat hij niet elke stap van gedachten verandert.
const lot = (zaad, golf, k) => toeval(zaad + golf * 101 + k * 7919)();

export function bot(staat, spelerId) {
  const s = staat.spelers.find((p) => p.id === spelerId);
  if (s.uit) return { x: 0, y: 0, actie: false };
  const a = s.aard;
  // de eerstvolgende golf die hij gezien heeft en die nog voor hem ligt
  const voor = staat.tonnen.filter((o) => o.z < s.z + RAAK_Z && staat.t - o.t0 >= a.reactie);
  const golf = voor.length ? min(...voor.map((o) => o.golf)) : null, rij = voor.filter((o) => o.golf === golf);
  let doelX = a.thuisX, doelZ = a.thuisZ, actie = false;
  if (golf !== null) {
    const raakt = (x) => rij.filter((o) => abs(x - baanX(o.baan)) < RAAK_X + 0.05);
    const mijn = raakt(s.x), fout = lot(a.zaad, golf, 1) < a.mis, soortFout = lot(a.zaad, golf, 2);
    const springLiever = lot(a.zaad, golf, 3) < a.springer;
    doelX = s.x;
    if (mijn.length && !(springLiever && mijn.every((o) => !o.hoog))) {
      const vrij = [...Array(BANEN).keys()].filter((b) => !rij.some((o) => o.baan === b));
      const doelen = vrij.length ? vrij : [staat.vrij];
      let baan = doelen.reduce((beste, b) => (abs(baanX(b) - s.x) < abs(baanX(beste) - s.x) ? b : beste));
      if (fout && soortFout < 0.5) baan = rij[floor(lot(a.zaad, golf, 4) * rij.length)].baan;   // verkeerde baan
      doelX = baanX(baan) + (lot(a.zaad, golf, 5) - 0.5) * 0.8;
    } else if (!mijn.length) doelX = s.x;
    doelZ = s.z + (a.thuisZ - s.z) * 0.3;
    const moment = fout && soortFout >= 0.5 ? 0.04 : 0.2 + lot(a.zaad, golf, 6) * 0.14;          // te laat springen
    actie = !s.vorige && mijn.some((o) => !o.hoog && o.wacht + max(0, s.z - RAAK_Z - o.z) / o.v < moment);
  }
  const dx = (doelX - s.x) * 2.5, dz = (doelZ - s.z) * 1.5, n = max(1, hypot(dx, dz));
  return { x: dx / n, y: -dz / n, actie };
}

// ---------------------------------------------------------------- beeld: het dek van een zeilschip, overdag op zee
const THEMA = {
  zenit: '#2e74c9', midden: '#79b7ea', kim: '#dff2ff', zon: [-8, 13, 6], zonKleur: '#fff0cf', zonKracht: 2.8, gloed: [0.4, 0.35, -1], gloedKleur: '#ffe4a8',
  hemel: '#dcefff', bodem: '#4f6f86', vulKracht: 0.9, rand: '#bfe2ff', randKracht: 0.9, mist: [40, 110], mistKleur: '#b9ddf3', wolk: 0.5, sterren: 0, schaduw: 14,
};
const GEVAAR = '#ff3b1f';
// Wie af is zit in een van de twee sloepen naast het dek.
const SLOEP = [[-9.2, -2.9], [9.2, -2.9], [-9.2, -0.9], [9.2, -0.9]];
const ZEEZIJ = 10.3;

function bouwSchip(THREE, b, l, r) {
  const v = vormen(THREE);
  const balk = (x, y, z, w, h, d, o) => b.voeg(v.blok(w, h, d, min(0.08, min(w, h, d) * 0.3), 1), { pos: [x, y, z], ...o });
  const donker = { laag: 'hout', maat: 1.4, kleur: '#8a5a34', kleur2: '#5c3820', ruw: 0.75 };
  const licht = { laag: 'hout', maat: 1.6, kleur: '#c9975c', kleur2: '#a9743f', ruw: 0.7 };
  const touw = { laag: 'vezel', maat: 0.35, kleur: '#d9bd85', kleur2: '#a8874f', ruw: 0.95 };
  // het dek: rustig en licht, de planken lopen mee met de tonnen
  b.voeg(v.rooster(2, 2, (u, w) => [(u - 0.5) * 20.4, 0, -6.6 + w * 12.4]), { uv: [12.4 / 1.5, 20.4 / 1.5], laag: 'hout', kleur: '#d7ad74', kleur2: '#bd8d55', ruw: 0.8 });
  for (let i = 0; i <= BANEN; i++) balk(-7 + i * 2 - 0, 0.006, 0.4, 0.07, 0.012, 9.4, { kleur: '#8c6137', ruw: 0.8 });   // naden tussen de banen
  // romp onder het dek
  for (const [z, ry] of [[5.85, 0], [-6.65, PI]]) {
    for (let j = 0; j < 4; j++) balk(0, -0.35 - j * 0.6, z - (ry ? -1 : 1) * j * 0.12, 20.6 - j * 0.5, 0.56, 0.3, j === 1 ? { ...donker, kleur: '#c9442f', kleur2: '#8f2c20' } : donker);
    for (let i = -4; i <= 4; i++) b.voeg(v.ring(0.24, 0.07, 14, 6), { pos: [i * 2.1, -1.55, z + (ry ? -0.1 : -0.06)], kleur: '#e8b948', metaal: 0.7, ruw: 0.3 });
  }
  for (const k of [-1, 1]) {
    for (let j = 0; j < 4; j++) balk(k * (ZEEZIJ - j * 0.15), -0.35 - j * 0.6, -0.4, 0.3, 0.56, 12.6, donker);
    // verschansing: palen met een reling
    for (let i = 0; i <= 13; i++) b.voeg(v.staaf(0.1, 0.12, 0.62, 8), { pos: [k * 10.1, 0.31, -6.4 + i * 0.92], ...donker });
    balk(k * 10.1, 0.68, -0.4, 0.34, 0.14, 12.5, licht);
    // kanonnen
    for (const z of [2, 4.3]) {
      balk(k * 9.25, 0.24, z, 0.9, 0.3, 0.75, donker);
      b.voeg(v.staaf(0.2, 0.3, 1.5, 14), { pos: [k * 9.5, 0.62, z], rot: [0, 0, -k * PI / 2], laag: 'metaal', kleur: '#3c4452', metaal: 0.75, ruw: 0.35 });
      for (const q of [-0.35, 0.35]) b.voeg(v.ring(0.17, 0.08, 12, 6), { pos: [k * 9.25, 0.18, z + q * 1.25], ...donker });
      for (const [dx, dz] of [[0, 0], [0.32, 0.05], [0.16, 0.28]]) b.voeg(v.bol(0.16, 9, 7), { pos: [k * 8.55 + k * dx * 0.4, 0.16, z + 0.75 + dz], kleur: '#2d333f', metaal: 0.6, ruw: 0.35 });
    }
    // touwrollen en emmers
    for (const [x, z] of [[8.55, 0.7], [8.7, -4.9]]) for (let j = 0; j < 3; j++) b.voeg(v.ring(0.45 - j * 0.06, 0.08, 24, 6), { pos: [k * x, 0.08 + j * 0.13, z], rot: [PI / 2, 0, 0], ...touw });
    b.voeg(v.staaf(0.27, 0.22, 0.44, 14), { pos: [k * 8.5, 0.22, -5.8], ...licht }).voeg(v.ring(0.27, 0.03, 16, 5), { pos: [k * 8.5, 0.4, -5.8], rot: [PI / 2, 0, 0], kleur: '#55606e', metaal: 0.8, ruw: 0.3 });
    // masten met touwladders en een vlag
    for (const z of [-6.1, 5.2]) {
      const hoog = z < 0 ? 7 : 1.1;
      b.voeg(v.staaf(0.24, 0.32, hoog, 12), { pos: [k * 9.4, hoog / 2, z], ...donker });
      b.voeg(v.ring(0.33, 0.07, 16, 6), { pos: [k * 9.4, 0.5, z], rot: [PI / 2, 0, 0], ...touw });
    }
    for (let i = 0; i < 4; i++) b.voeg(v.slang([[k * 10.2, 0.7, -5.4 + i * 0.5], [k * 9.4, 5.5, -6.1]], 0.035, { nu: 6, nv: 4 }), touw);
    for (let j = 1; j < 6; j++) { const u = j / 6; b.voeg(v.slang([0, 1.5].map((q) => [mix(k * 10.2, k * 9.4, u), mix(0.7, 5.5, u), mix(-5.4 + q, -6.1, u)]), 0.028, { nu: 2, nv: 4 }), touw); }
    l.voeg(v.rooster(10, 5, (u, w) => [k * (9.4 + u * 1.6), 6.4 - w * 0.9 * (1 - u * 0.5), -6.1 + sin(u * 7) * 0.18 * u]), { kleur: '#e2433a', kleur2: '#ffd65c', laag: 'strepen', maat: 0.9, wind: (p) => abs(p.x - 9.4 * k) * 0.35, ruw: 0.8 });
    // slingerende touwen langs de reling
    for (let i = 0; i < 5; i++) { const z = -5.6 + i * 2.3; b.voeg(v.slang([[k * 10.1, 0.74, z], [k * 10.35, 0.35, z + 1.1], [k * 10.1, 0.74, z + 2.2]], 0.045, { nu: 8, nv: 4 }), touw); }
    // sloep
    const sx = k * 9.2;
    l.voeg(v.rooster(8, 20, (u, w) => { const q = w * 2 * PI, h = 0.35 + u * 0.65; return [sx + cos(q) * 0.75 * h, -0.05 + u * 0.55, -1.9 + sin(q) * 1.9 * h * (1 - 0.15 * abs(sin(q)))]; }, true), { laag: 'strepen', uv: [1, 3], kleur: '#f4f1e6', kleur2: '#d9523f', ruw: 0.6 });
    b.voeg(v.ring(0.75, 0.09, 30, 6), { pos: [sx, 0.52, -1.9], rot: [PI / 2, 0, 0], schaal: [1, 2.18, 1], ...licht });
    for (const dz of [-1, 1]) balk(sx, 0.34, -1.9 + dz, 1.3, 0.1, 0.35, licht);
    b.voeg(v.staaf(0.52, 0.52, 0.04, 20), { pos: [sx, 0.06, -1.9], schaal: [1, 1, 2.4], ...donker });
  }
  // achtersteven: hier liggen de tonnen opgesteld
  balk(0, 0.14, -5.95, 15.4, 0.28, 1.1, donker);
  for (let i = 0; i <= 11; i++) b.voeg(v.staaf(0.09, 0.11, 0.9, 8), { pos: [-8 + i * (16 / 11), 0.6, -6.45], ...licht });
  balk(0, 1.08, -6.45, 16.5, 0.14, 0.28, donker);
  for (let i = 0; i <= BANEN; i++) balk(-7 + i * 2, 0.4, -5.9, 0.16, 0.34, 0.9, licht);
  // stuurrad en lantaarns
  b.voeg(v.ring(0.55, 0.07, 24, 8), { pos: [0, 1.75, -7.1], ...donker });
  for (let i = 0; i < 8; i++) { const q = i / 8 * 2 * PI; b.voeg(v.staaf(0.035, 0.035, 1.5, 6), { pos: [0, 1.75, -7.1], rot: [0, 0, q / 2], ...licht }); }
  b.voeg(v.staaf(0.12, 0.2, 1.6, 10), { pos: [0, 0.9, -7.15], ...donker });
  for (const x of [-7.9, -3.9, 3.9, 7.9]) {
    b.voeg(v.staaf(0.05, 0.05, 0.7, 6), { pos: [x, 1.4, -6.45], kleur: '#39404c', metaal: 0.7, ruw: 0.3 }).voeg(v.bol(0.17, 12, 9), { pos: [x, 1.85, -6.45], kleur: '#ffd884', gloei: 0.9 }).voeg(v.kegel(0.22, 0.2, 10), { pos: [x, 2.08, -6.45], kleur: '#39404c', metaal: 0.7, ruw: 0.3 });
  }
  // opgerold zeil aan een ra achter het schip
  b.voeg(v.staaf(0.15, 0.15, 15, 10), { pos: [0, 0.6, -8.3], rot: [0, 0, PI / 2], ...donker });
  for (let i = 0; i < 12; i++) b.voeg(v.bol(0.5, 12, 8), { pos: [-6.6 + i * 1.2, 0.25 + r() * 0.08, -8.25], schaal: [1.4, 0.65, 0.75], laag: 'stof', maat: 0.6, kleur: '#fbf4e2', kleur2: '#ded2b4', ruw: 0.9 });
  for (let i = 0; i <= 12; i++) b.voeg(v.ring(0.33, 0.04, 14, 5), { pos: [-7.2 + i * 1.2, 0.35, -8.27], rot: [0, PI / 2, 0], ...touw });
  // boegspriet vooraan en een anker
  for (const k of [-1, 1]) {
    b.voeg(v.ring(0.42, 0.1, 18, 7), { pos: [k * 8.6, -0.7, 6.05], kleur: '#4a5361', metaal: 0.8, ruw: 0.3 });
    b.voeg(v.staaf(0.09, 0.09, 1.3, 8), { pos: [k * 8.6, -1.5, 6.05], kleur: '#4a5361', metaal: 0.8, ruw: 0.3 });
    b.voeg(v.slang([[k * 8.1, -1.8, 6.05], [k * 8.6, -2.2, 6.1], [k * 9.1, -1.8, 6.05]], 0.1, { nu: 6, nv: 5 }), { kleur: '#4a5361', metaal: 0.8, ruw: 0.3 });
  }
  // rotsjes met een vuurtoren in de verte
  for (let i = 0; i < 9; i++) b.voeg(v.kei(0.8 + r() * 1.6, 5 + i, 0.4, 10, 7), { pos: [-26 + r() * 5, -2.4, -22 + r() * 8], laag: 'rots', kleur: '#7a7f8c', kleur2: '#5a606d' });
  b.voeg(v.staaf(0.55, 0.85, 4.5, 14), { pos: [-23.5, 0.4, -19], laag: 'strepen', uv: [1, 3], kleur: '#fbf6ee', kleur2: '#d9523f' }).voeg(v.bol(0.6, 12, 9), { pos: [-23.5, 3, -19], kleur: '#ffe08a', gloei: 1 });
}

function bouwTon(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.draai([[0, -0.9], [0.37, -0.9], [0.44, -0.55], [0.47, 0], [0.44, 0.55], [0.37, 0.9], [0, 0.9]], 22), { rot: [0, 0, PI / 2], laag: 'hout', uv: [3, 1.2, true], kleur: '#b87a3e', kleur2: '#8a5528', ruw: 0.65 });
  for (const [x, s] of [[-0.68, 0.43], [-0.25, 0.475], [0.25, 0.475], [0.68, 0.43]]) b.voeg(v.ring(s, 0.045, 26, 6), { pos: [x, 0, 0], rot: [0, PI / 2, 0], kleur: '#4a5361', metaal: 0.8, ruw: 0.3 });
  for (const k of [-1, 1]) for (let i = 0; i < 2; i++) b.voeg(new THREE.BoxGeometry(0.03, 0.55, 0.09), { pos: [k * 0.91, 0, 0], rot: [i * PI / 2 + PI / 4, 0, 0], kleur: '#f6e2b8', ruw: 0.7 });
  return b.geo();
}
// Stapel van kisten: duidelijk hoger dan een speler kan springen, met een kruis erop.
function bouwStapel(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  const kist = (x, y, w, h, ry) => {
    b.voeg(v.blok(w, h, 0.85, 0.06, 1), { pos: [x, y, 0], rot: [0, ry, 0], laag: 'hout', maat: 0.9, kleur: '#8f6a45', kleur2: '#6b4a2e', ruw: 0.75 });
    const d = hypot(w, h) * 0.86, q = atan2(h, w);
    for (const k of [-1, 1]) b.voeg(new THREE.BoxGeometry(d, 0.11, 0.05), { pos: [x, y, 0.46], rot: [0, ry, k * q], kleur: '#f1d9a6', ruw: 0.7 });
    for (const k of [-1, 1]) b.voeg(new THREE.BoxGeometry(w + 0.03, 0.09, 0.9), { pos: [x, y + k * (h / 2 - 0.06), 0], rot: [0, ry, 0], kleur: '#454d5a', metaal: 0.7, ruw: 0.35 });
  };
  kist(-0.45, 0.47, 0.88, 0.94, 0.04); kist(0.45, 0.47, 0.88, 0.94, -0.05); kist(0.02, 1.38, 1.3, 0.86, 0.09); kist(-0.1, 2.06, 0.7, 0.48, -0.12);
  return b.geo();
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), schip = new THREE.Group(), v = vormen(THREE), r = toeval(8), poppen = new Map();
  const o = new THREE.Object3D(), kleur = new THREE.Color(), fx = maakEffecten(THREE, 520);
  scene.add(groep); groep.add(schip, maakWater(THREE, { diep: '#0d5c93', ondiep: '#35a9c9', y: -2.2 }), fx.mesh);
  const b = new Bouwer(THREE), l = new Bouwer(THREE);
  bouwSchip(THREE, b, l, r);
  schip.add(b.mesh(), l.mesh({ dubbel: true }));

  const MAX = 28, leeg = () => Array.from({ length: MAX }, () => [0, -9, 0, 0]);
  const tonnen = strooi(THREE, bouwTon(THREE), leeg()), stapels = strooi(THREE, bouwStapel(THREE), leeg());
  // markering op het dek: punten (ton: spring of wijk) en een kruis (kisten: wijk)
  const pijl = new Bouwer(THREE); for (const k of [-1, 1]) pijl.voeg(v.blok(0.8, 0.03, 0.17, 0.01, 1), { pos: [k * 0.28, 0, 0], rot: [0, k * 0.6, 0], kleur: GEVAAR, gloei: 0.8 });
  const kruis = new Bouwer(THREE); for (const k of [-1, 1]) kruis.voeg(v.blok(1.15, 0.03, 0.2, 0.01, 1), { rot: [0, k * PI / 4, 0], kleur: GEVAAR, gloei: 0.8 });
  const pijlen = strooi(THREE, pijl.geo(), Array.from({ length: MAX * 3 }, () => [0, -9, 0, 0]), { schaduw: false });
  const kruisen = strooi(THREE, kruis.geo(), Array.from({ length: MAX * 2 }, () => [0, -9, 0, 0]), { schaduw: false });
  // levens: hartjes bij de voeten; kwijt = een klein grijs bolletje
  const hb = new Bouwer(THREE);
  for (const k of [-1, 1]) hb.voeg(v.bol(0.13, 10, 8), { pos: [k * 0.1, 0.06, 0], kleur: '#ffffff', gloei: 0.35 });
  hb.voeg(v.kegel(0.215, 0.27, 12), { pos: [0, -0.12, 0], rot: [PI, 0, 0], kleur: '#ffffff', gloei: 0.35 });
  const harten = strooi(THREE, hb.geo(), Array.from({ length: 4 * LEVENS }, () => [0, -9, 0, 0, 0, '#ff3f6c']), { schaduw: false });
  // meeuwen
  const meeuw = new Bouwer(THREE).voeg(v.bol(0.18, 10, 8), { schaal: [0.8, 0.8, 1.8], kleur: '#ffffff', ruw: 0.6 }).voeg(v.kegel(0.06, 0.2, 6), { pos: [0, 0, 0.4], rot: [PI / 2, 0, 0], kleur: '#ffb02e' });
  for (const k of [-1, 1]) meeuw.voeg(v.blok(0.7, 0.04, 0.24, 0.01, 1), { pos: [k * 0.42, 0.12, 0], rot: [0, -k * 0.2, k * 0.3], kleur: '#f1f5fa' }).voeg(v.blok(0.28, 0.035, 0.16, 0.01, 1), { pos: [k * 0.86, 0.2, -0.08], rot: [0, -k * 0.5, k * 0.1], kleur: '#55606e' });
  const meeuwen = strooi(THREE, meeuw.geo(), Array.from({ length: 5 }, () => [0, -9, 0]), { schaduw: false });
  schip.add(tonnen, stapels, pijlen, kruisen, harten); groep.add(meeuwen);

  const zetPlek = (m, i, x, y, z, s = 1, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true; };
  function nieuwePop(s) {
    const houder = new THREE.Group(), figuur = maakFiguur(s.figuur, THREE), ring = spelerRing(THREE, figuurInfo(s.figuur).kleur);
    houder.add(figuur, ring); houder.position.set(s.x, 0, s.z); figuur.rotation.y = s.kijk; schip.add(houder);
    return { houder, figuur, ring, geraakt: s.geraakt, uit: false };
  }
  let vorigeGolf = 0, voorbijWas = false, spat = 0;
  const over = new Map();   // welke tonnen al los of overboord zijn, voor de effecten

  return {
    zet(staat) {
      const t = staat.t, k = klok.tijd.value, voorbij = t > 0 && klaar(staat);
      let hart = 0;
      staat.spelers.forEach((s, i) => {
        if (!poppen.has(s.id)) poppen.set(s.id, nieuwePop(s));
        const p = poppen.get(s.id), h = p.houder, lijf = p.figuur.children[0];
        if (s.geraakt > p.geraakt) { fx.sterren(s.x, 1.5, s.z); fx.stof(s.x, 0.1, s.z, '#f3dcae'); fx.vonken(s.x, 0.6, s.z); }
        p.geraakt = s.geraakt;
        if (s.uit) {                                 // met een boog in de sloep
          const u = min(1, (t - s.uitT) / 1), [x, z] = SLOEP[i];
          h.position.set(mix(s.x, x, u), mix(0, 0.15, u) + sin(u * PI) * 3, mix(s.z, z, u));
          p.figuur.rotation.y = u < 1 ? u * 4 * PI : atan2(-x, 3); lijf.visible = true; p.ring.visible = false;
          if (u === 1 && !p.uit) { p.uit = true; fx.plons(x, 0.2, z); }
          stand(p.figuur, u < 1 ? 'val' : t - s.uitT < 4 ? 'baal' : voorbij ? 'juich' : '');
          return;
        }
        h.position.x += (s.x - h.position.x) * 0.5; h.position.z += (s.z - h.position.z) * 0.5; h.position.y = 0;
        p.figuur.position.y = s.y; p.ring.visible = true;
        const d = s.kijk - p.figuur.rotation.y; p.figuur.rotation.y += atan2(sin(d), cos(d)) * 0.3;
        const om = s.schud > SCHUDDEN - 0.5;
        stand(p.figuur, om ? 'val' : voorbij ? 'juich' : '');
        lijf.visible = om || s.schud === 0 || floor(s.schud * 10) % 2 === 0;
        for (let j = 0; j < LEVENS; j++) {
          const vol = j < s.levens;
          zetPlek(harten, hart, h.position.x + (j - 1) * 0.44, 0.22, h.position.z + 0.78, vol ? 1 : 0.45, -PI / 4);
          harten.setColorAt(hart++, kleur.set(vol ? '#ff2f62' : '#4b5262'));
        }
      });
      while (hart < 4 * LEVENS) zetPlek(harten, hart++, 0, -9, 0, 0);
      harten.instanceColor.needsUpdate = true;

      let nT = 0, nS = 0, nP = 0, nK = 0;
      const nu = new Set();
      for (const q of staat.tonnen.slice(0, MAX)) {
        const x = baanX(q.baan), los = q.wacht === 0, wiebel = los ? 0 : sin(k * 19 + q.baan) * 0.5 + sin(k * 31) * 0.2, sleutel = `${q.golf}.${q.baan}`;
        nu.add(sleutel);
        if (los && over.get(sleutel) === false) fx.stof(x, 0.1, q.z, '#f3dcae');
        over.set(sleutel, los);
        if (q.hoog) zetPlek(stapels, nS++, x, los ? abs(sin(q.z * 5)) * 0.04 : abs(wiebel) * 0.08, q.z, 1, 0, 0, wiebel * 0.1 + (los ? sin(q.z * 3) * 0.04 : 0));
        else zetPlek(tonnen, nT++, x, 0.47, q.z + wiebel * 0.14, 1, los ? q.z / 0.47 : wiebel * 0.5);
        // markering: voor het losraken de hele baan, daarna een stukje vooruit
        const van = max(-3.4, q.z + 1.1), aantal = q.hoog ? 2 : 3;
        for (let j = 0; j < aantal; j++) {
          const z = los ? van + j * (q.hoog ? 1.6 : 0.9) : -3.4 + j * (q.hoog ? 2.4 : 1.4) + (q.hoog ? 0 : (k * 2) % 1.4);
          if (z > 4.9) continue;
          const s = los ? 1 - j * 0.15 : 0.85 + 0.15 * sin(k * 10 - j);
          if (q.hoog) zetPlek(kruisen, nK++, x, 0.03, z, s); else zetPlek(pijlen, nP++, x, 0.03, z, s);
        }
      }
      // wat vooraan van het dek rolt, plonst in zee
      for (const [sleutel] of over) if (!nu.has(sleutel)) { if (k > spat) { spat = k + 0.15; fx.plons(baanX(+sleutel.split('.')[1]), -1.6, 6.9); } over.delete(sleutel); }
      for (const [m, n] of [[tonnen, nT], [stapels, nS], [pijlen, nP], [kruisen, nK]]) { m.count = n; m.instanceMatrix.needsUpdate = true; }

      if (staat.golf > vorigeGolf) for (const q of staat.tonnen) if (q.golf === staat.golf - 1) fx.stof(baanX(q.baan), 0.4, START_Z - 0.6, '#f3dcae');
      vorigeGolf = staat.golf;
      if (voorbij && !voorbijWas) for (const s of staat.spelers) if (!s.uit) fx.confetti(s.x, 1.4, s.z);
      voorbijWas = voorbij;

      // het schip deint, meeuwen cirkelen, af en toe slaat er water tegen de romp
      schip.rotation.set(sin(k * 0.53) * 0.008, 0, sin(k * 0.71) * 0.014);
      for (let i = 0; i < 5; i++) {
        const q = k * (0.4 + i * 0.05) + i * 1.9, rx = 2.5 + (i % 3) * 0.7, rz = 1.2;
        zetPlek(meeuwen, i, (i % 2 ? 7 : -7) + cos(q) * rx, 0.6 + sin(q * 3) * 0.3 + i * 0.2, sin(q) * rz - 10.2, 0.9, 0, atan2(-sin(q) * rx, cos(q) * rz), sin(k * 6 + i) * 0.18);
      }
      if (sin(k * 2.3) > 0.985) fx.spuit('vonk', sin(k * 0.9) > 0 ? 10.8 : -10.8, -1.6, sin(k * 1.7) * 5, { n: 5, kleur: ['#ffffff', '#bfeaf5'], snel: 1.2, omhoog: 3.4, val: 7, duur: 0.7, maat: 0.35 });
    },
    weg() { thema.weg(); ruimOp(groep); poppen.clear(); over.clear(); },
  };
}
