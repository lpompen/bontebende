// Muntenregen: vang munten die uit de lucht vallen; een grote rode edelsteen telt voor drie.
import { Bouwer, klem, klok, maakEffecten, maakGrond, maakHorizon, maakPubliek, mix, ruis, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = Object.freeze({ id: 'muntenvangen', titel: 'Muntenregen', uitleg: 'Vang de vallende munten. Een rode edelsteen is drie punten waard.', duurSec: 40 });

// VAL: meters per seconde; een munt is zo HOOG / VAL = 3,6 s onderweg. OM: seconden tussen twee munten.
// HOOG is net onder de balk bovenin, dus elke munt is van begin tot eind te zien.
// OM geldt voor vier spelers; met minder vallen er evenredig minder, zodat het per speler even druk is.
const SNEL = 5, VAL = 1.05, HOOG = 3.8, VANG = 0.8, OM = 0.5, MAX = 14;
const binnen = (v, m) => Math.max(-m, Math.min(m, v));

export const start = (spelers) => ({
  t: 0, tekst: 'Vang ze!', volgende: 0.3, teller: 0, munten: [],
  spelers: spelers.map((s, i) => ({ ...s, x: (i - (spelers.length - 1) / 2) * 3, z: 1, kijk: 0, duik: 0, wacht: 0, vast: false, score: 0 })),
});

export function stap(staat, invoer, dt) {
  staat.t += dt;
  staat.tekst = staat.t < 1.5 ? 'Vang ze!' : '';
  if (staat.t >= staat.volgende) {
    staat.volgende += OM * 4 / staat.spelers.length;
    staat.teller += 1;
    staat.munten.push({ n: staat.teller, x: Math.random() * 13 - 6.5, z: Math.random() * 6.3 - 2.9, y: HOOG, w: Math.random() < 0.12 ? 3 : 1 });
  }
  for (const p of staat.spelers) {
    const i = invoer[p.id], len = Math.max(1, Math.hypot(i.x, i.y)), ix = i.x / len, iz = -i.y / len;
    if (ix || iz) p.kijk = Math.atan2(ix, iz);
    p.wacht = Math.max(0, p.wacht - dt); p.duik = Math.max(0, p.duik - dt);
    if (i.actie && !p.vast && !p.wacht) { p.duik = 0.25; p.wacht = 1.5; }
    p.vast = i.actie;
    const v = SNEL * (p.duik ? 2 : 1);
    p.x = binnen(p.x + ix * v * dt, 7.2); p.z = binnen(p.z + iz * v * dt, 4.2);
  }
  // alle duwtjes eerst uitrekenen en dan pas verplaatsen: anders wint de laatste in de rij elke botsing
  const duw = staat.spelers.map(() => [0, 0]);
  for (let a = 0; a < duw.length; a++) for (let b = a + 1; b < duw.length; b++) {
    const p = staat.spelers[a], q = staat.spelers[b], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
    if (d >= 1) continue;
    const nx = d ? dx / d : 1, nz = d ? dz / d : 0, over = (1 - d) / 2;
    duw[a][0] -= nx * over; duw[a][1] -= nz * over; duw[b][0] += nx * over; duw[b][1] += nz * over;
  }
  staat.spelers.forEach((p, i) => { p.x = binnen(p.x + duw[i][0], 7.2); p.z = binnen(p.z + duw[i][1], 4.2); });
  staat.munten = staat.munten.filter((m) => {
    m.y -= VAL * dt;
    if (m.y < 1.6) {
      let beste = null, bd = VANG; // de dichtstbijzijnde vangt
      for (const p of staat.spelers) { const d = Math.hypot(p.x - m.x, p.z - m.z); if (d < bd) { bd = d; beste = p; } }
      if (beste) { beste.score += m.w; return false; }
    }
    return m.y > 0.2;
  });
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec;

export const rangorde = (staat) => [...new Set(staat.spelers.map((p) => p.score))].sort((a, b) => b - a)
  .map((w) => staat.spelers.filter((p) => p.score === w).map((p) => p.id));

// Wie het kroontje draagt: de enige met de meeste punten; bij gelijke stand (of nog niets gevangen) niemand.
export function koploper(staat) {
  const top = Math.max(...staat.spelers.map((p) => p.score)), eersten = staat.spelers.filter((p) => p.score === top);
  return top > 0 && eersten.length === 1 ? eersten[0].id : null;
}

export function bot(staat, spelerId) {
  const ik = staat.spelers.find((p) => p.id === spelerId);
  let doel = null, beste = Infinity;
  for (const m of staat.munten) {
    const d = Math.hypot(m.x - ik.x, m.z - ik.z);
    if ((d - VANG) / SNEL > (m.y - 0.2) / VAL) continue;
    const ander = staat.spelers.some((p) => p !== ik && Math.hypot(m.x - p.x, m.z - p.z) < d);
    // een munt die nog hoog hangt kan wachten: eerst wat bijna de grond raakt
    const kost = (d + Math.max(0, (m.y - 1.6) / VAL * SNEL - d) * 0.5 + (ander ? 3 : 0)) / m.w;
    if (kost < beste) { beste = kost; doel = m; }
  }
  const dx = (doel?.x ?? 0) - ik.x, dz = (doel?.z ?? 0) - ik.z, d = Math.hypot(dx, dz);
  if (d < 0.2) return { x: 0, y: 0, actie: false };
  return { x: dx / d, y: -dz / d, actie: !!doel && !ik.wacht && d > 2 };
}

// ---------------------------------------------------------------- beeld: een dorpsplein op een late herfstmiddag
const { sin, cos, PI, abs, hypot, floor } = Math;
const PLEIN = -0.16, BLADKLEUR = ['#e2702a', '#f0a52e', '#c8452b', '#f6c945', '#a8552c'];
const THEMA = {
  zenit: '#4f7fc0', midden: '#f0b98a', kim: '#ffdba6', zon: [-9, 11, 7], zonKleur: '#ffd09a', zonKracht: 3.5, gloed: [0.5, 0.14, -1], gloedKleur: '#ffb45e',
  hemel: '#cfdcff', bodem: '#9a6a45', vulKracht: 0.62, rand: '#ffc48a', randKracht: 1.4, mist: [26, 110], mistKleur: '#f3cfa4', wolk: 0.85, schaduw: 13,
};
// [x, z, draaiY, kleur] van kramen en huizen; [x, z, schaal, kleur, kleur2] van bomen
const KRAMEN = [[-5.5, -7.3, 0, '#e0503f'], [5.5, -7.3, 0, '#2f9c95'], [-11.3, -2.2, PI / 2, '#e59a2c'], [11.3, -2.2, -PI / 2, '#7a5cc0']];
const HUIZEN = [[-15, -12.5, 0.35, '#f1d9b0'], [-10.2, -13.6, 0.12, '#e9b98a'], [-5.4, -14, 0, '#d9e0d0'], [5.2, -14, 0, '#f3e0b6'], [10, -13.6, -0.12, '#dfa58c'], [14.9, -12.4, -0.35, '#cfdbe2'],
  [-17.6, -6.4, PI / 2, '#e6c79a'], [-17.8, -0.6, PI / 2, '#d9a98e'], [-17.6, 5.4, PI / 2, '#e9dcbf'], [17.6, -6.4, -PI / 2, '#ead3a4'], [17.8, -0.6, -PI / 2, '#c9d3c4'], [17.6, 5.4, -PI / 2, '#e3b28f']];
const BOMEN = [[-8.9, -6.6, 1.05, '#d9652a', '#f5b63c'], [8.9, -6.5, 1, '#c6472e', '#f08a3a'], [-2.7, -10.2, 0.95, '#e0982c', '#ffd75e'], [2.9, -10.4, 1, '#d4572c', '#f2a03c'], [-10.9, 3.4, 0.95, '#e7a02f', '#ffdc66'], [10.9, 3.6, 0.95, '#cf5a2b', '#f6b23e'], [-8.3, 9, 0.8, '#c94d2e', '#f29a3e'], [8.6, 9.2, 0.85, '#e29a2e', '#ffd860']];

function bouwHuis(THREE) {                // wit wordt de muurkleur; 4,2 breed, nok op 4,6
  const v = vormen(THREE), b = new Bouwer(THREE), doos = (x, y, z, w, h, d, o) => b.voeg(new THREE.BoxGeometry(w, h, d), { pos: [x, y, z], ...o });
  const balk = { laag: 'hout', maat: 1.4, kleur: '#6b452b', kleur2: '#3f2817', ruw: 0.9 }, raam = { kleur: '#ffdf94', gloei: 0.9, ruw: 0.3 };
  doos(0, 1.3, 0, 4.2, 2.9, 3, { laag: 'ruis', maat: 2, kleur: '#ffffff', kleur2: '#d8d8d8', ruw: 0.95 }); doos(0, 0.05, 0, 4.36, 0.6, 3.16, { laag: 'steen', maat: 1.1, kleur: '#a59a8c', kleur2: '#6a6058', ruw: 0.95 });
  for (const x of [-2.05, -0.75, 0.75, 2.05]) doos(x, 1.5, 1.53, 0.16, 2.5, 0.1, balk);
  for (const y of [1.55, 2.7]) doos(0, y, 1.54, 4.3, 0.16, 0.1, balk);
  for (const k of [-1, 1]) { b.voeg(new THREE.BoxGeometry(0.13, 1.6, 0.08), { pos: [k * 1.4, 0.95, 1.53], rot: [0, 0, k * 0.85], ...balk }); doos(k * 1.4, 2.12, 1.52, 0.72, 0.72, 0.1, raam); doos(k * 1.4, 2.12, 1.56, 0.06, 0.74, 0.08, balk); doos(k * 1.4, 1.7, 1.66, 0.9, 0.16, 0.26, { laag: 'hout', kleur: '#8f5b34' }); for (let i = 0; i < 4; i++) b.voeg(v.bol(0.11, 5, 4), { pos: [k * 1.4 + (i - 1.5) * 0.22, 1.83, 1.7], kleur: BLADKLEUR[i], ruw: 0.9 }); }
  doos(0, 0.85, 1.54, 0.9, 1.45, 0.1, { laag: 'hout', maat: 0.8, kleur: '#4f7f78', kleur2: '#2c4f4b' }); doos(0, 2.12, 1.52, 0.8, 0.6, 0.1, raam); doos(0, 0.1, 1.9, 1.3, 0.2, 0.6, { laag: 'steen', kleur: '#b5aa9b' });
  b.voeg(new THREE.CylinderGeometry(0.01, 2.2, 1.75, 4, 1).rotateY(PI / 4), { pos: [0, 3.5, 0], schaal: [1.28, 1, 0.9], laag: 'ruis', kleur: '#ffffff', kleur2: '#d8d8d8' });
  for (const k of [-1, 1]) b.voeg(new THREE.BoxGeometry(4.8, 0.14, 2.45), { pos: [0, 3.55, k * 0.86], rot: [k * 0.82, 0, 0], laag: 'veren', maat: 1.5, kleur: '#b5573a', kleur2: '#7d3525', ruw: 0.85, relief: 0.8 });
  doos(0, 4.42, 0, 4.9, 0.16, 0.24, { kleur: '#8b3f2c' }); doos(1.3, 4.4, -0.5, 0.55, 1.3, 0.55, { laag: 'steen', maat: 0.7, kleur: '#a8705a', kleur2: '#6b4438' }); doos(1.3, 5.08, -0.5, 0.68, 0.12, 0.68, { kleur: '#6b4438' });
  return b.geo();
}
function bouwToren(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(new THREE.BoxGeometry(3.2, 7.4, 3.2), { pos: [0, 3.7, 0], laag: 'steen', maat: 1.7, kleur: '#d8c3a2', kleur2: '#8f7c66', ruw: 0.95 });
  for (const y of [0.3, 5.2, 7.4]) b.voeg(v.blok(3.6, 0.3, 3.6, 0.06, 1), { pos: [0, y, 0], laag: 'ruis', kleur: '#f0dfc0', kleur2: '#cdb892' });
  b.voeg(v.staaf(1.05, 1.05, 0.14, 28), { pos: [0, 6.3, 1.62], rot: [PI / 2, 0, 0], kleur: '#fff4d8', gloei: 0.55 }); b.voeg(v.ring(1.08, 0.1, 28, 6), { pos: [0, 6.3, 1.68], kleur: '#c98f2e', metaal: 0.7, ruw: 0.35 });
  for (let i = 0; i < 12; i++) b.voeg(new THREE.BoxGeometry(0.07, 0.18, 0.04), { pos: [sin(i * PI / 6) * 0.84, 6.3 + cos(i * PI / 6) * 0.84, 1.71], rot: [0, 0, -i * PI / 6], kleur: '#4a3324' });
  b.voeg(new THREE.ConeGeometry(2.7, 3, 4).rotateY(PI / 4), { pos: [0, 9, 0], laag: 'veren', maat: 1.5, kleur: '#4f7f8c', kleur2: '#2e5260', ruw: 0.8 }); b.voeg(v.bol(0.2, 10, 8), { pos: [0, 10.6, 0], kleur: '#ffc93c', metaal: 0.8, ruw: 0.3 });
  b.voeg(new THREE.BoxGeometry(1.1, 1.9, 0.1), { pos: [0, 1, 1.63], laag: 'hout', kleur: '#6b452b' });
  return b.mesh();
}
function bouwKraam(THREE) {               // wit wordt de doekkleur; 3 breed, voorkant +z
  const v = vormen(THREE), b = new Bouwer(THREE), r = toeval(4), hout = { laag: 'hout', maat: 0.9, kleur: '#a87545', kleur2: '#67401f', ruw: 0.9 };
  for (const x of [-1.45, 1.45]) { b.voeg(v.staaf(0.06, 0.055, 1.75, 7), { pos: [x, 0.87, 0.75], ...hout }); b.voeg(v.staaf(0.06, 0.055, 2.15, 7), { pos: [x, 1.07, -0.65], ...hout }); }
  b.voeg(v.blok(3.1, 0.1, 1.15, 0.03, 1), { pos: [0, 0.72, 0.35], ...hout });
  const baan = 3.3 / 7;
  for (let i = 0; i < 7; i++) {           // doek van losse banen met een geschulpte rand
    const x = (i - 3) * baan, kleur = i % 2 ? '#fefefe' : '#ffffff', kleur2 = i % 2 ? '#e6dcc4' : '#cfcfcf', hang = (u) => 2.2 - u * 0.52 - sin(u * PI) * 0.07;
    b.voeg(v.rooster(5, 1, (u, w) => [x + (w - 0.5) * baan, hang(u), -0.8 + u * 1.95]), { laag: 'stof', maat: 0.5, kleur, kleur2, ruw: 0.9, wind: (q) => (q.z > 0.9 ? 0.012 : 0) });
    b.voeg(v.rooster(3, 5, (u, w) => [x + (w - 0.5) * baan, 1.68 - u * (0.14 + 0.13 * sin(w * PI)), 1.15 + u * 0.02]), { laag: 'stof', maat: 0.5, kleur, kleur2, ruw: 0.9, wind: 0.02 });
    b.voeg(v.rooster(1, 1, (u, w) => [x + (w - 0.5) * baan, 0.7 - u * 0.62, 0.94]), { laag: 'stof', maat: 0.5, kleur, kleur2, ruw: 0.9 });
  }
  [[-1.05, '#d8392f'], [-0.35, '#f0a02c'], [0.35, '#8fbf45'], [1.05, '#b7642e']].forEach(([x, kleur], j) => {   // bakken met fruit, noten en brood
    b.voeg(v.blok(0.62, 0.2, 0.62, 0.03, 1), { pos: [x, 0.87, 0.55], rot: [0.25, 0, 0], ...hout });
    for (let i = 0; i < 9; i++) b.voeg(v.bol(0.115, 6, 4), { pos: [x - 0.19 + (i % 3) * 0.19, 1.05 - floor(i / 3) * 0.05 + r() * 0.03, 0.36 + floor(i / 3) * 0.19], schaal: j === 3 ? [1.25, 0.8, 0.9] : 1, kleur, ruw: 0.4 });
  });
  return b.geo();
}
function bouwPompoen(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.rooster(5, 15, (u, w) => { const a = w * 2 * PI, h = u * PI, k = sin(h) * (0.33 + 0.06 * abs(cos(a * 2.5))); return [cos(a) * k, 0.25 - cos(h) * 0.24 - 0.05 * (abs(cos(h)) > 0.9 ? 1 : 0), sin(a) * k]; }, true), { laag: 'ruis', maat: 0.8, relief: 0.3, kleur: '#ffffff', kleur2: '#dcdcdc', ruw: 0.55 });
  b.voeg(v.slang([[0, 0.42, 0], [0.01, 0.52, 0], [0.07, 0.6, 0.02]], [0.05, 0.03], { nu: 3, nv: 5 }), { kleur: '#6f8a3a' });
  return b.geo();
}
function bouwFontein(THREE, b) {
  const v = vormen(THREE), steen = { laag: 'ruis', maat: 1.1, relief: 0.9, kleur: '#e3d6bd', kleur2: '#b7a68a', ruw: 0.85 };
  b.voeg(v.draai([[1.95, 0], [2, 0.12], [1.84, 0.2], [1.84, 0.5], [1.98, 0.56], [1.98, 0.68], [1.7, 0.68], [1.66, 0.3]], 36), steen);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; b.voeg(v.bol(0.13, 8, 6), { pos: [cos(a) * 1.87, 0.36, sin(a) * 1.87], kleur: '#3c8f9a', ruw: 0.3 }); }
  b.voeg(v.draai([[0.55, 0.2], [0.42, 0.5], [0.24, 0.7], [0.2, 1], [0.32, 1.12], [0.85, 1.3], [0.92, 1.38], [0.84, 1.4], [0.3, 1.28]], 28), steen);
  b.voeg(v.draai([[0.16, 1.2], [0.12, 1.5], [0.2, 1.58], [0.36, 1.68], [0.38, 1.74], [0.1, 1.72]], 20), steen);
  b.voeg(v.romp([[1.72, 0.05, 0.05], [1.82, 0.14, 0.14], [1.98, 0.17, 0.17], [2.1, 0.08, 0.08], [2.2, 0.01, 0.01]], { nu: 6, nv: 10 }), { laag: 'veren', maat: 0.16, kleur: '#d9a13c', kleur2: '#8c5d1d', metaal: 0.6, ruw: 0.35 });   // dennenappel
}
// Alles wat stilstaat op het plein. b = dicht, l = dubbelzijdig doek.
function bouwPlein(THREE, b, l, r) {
  const v = vormen(THREE), s = stukken(THREE);
  // speelvlak: lichte koele tegels, zodat goud eraf springt; een ingelegde band en een bladerkrans
  b.voeg(v.rooster(10, 16, (u, w) => [(w - 0.5) * 16, 0, (0.5 - u) * 10]), { laag: 'tegels', maat: 2.5, relief: 0.35, kleur: '#e6e9ec', kleur2: '#c3ced9', ruw: 0.85 });
  const band = (x, z, w, d, kleur, kleur2, y = 0.008) => b.voeg(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), { pos: [x, y, z], laag: 'steen', maat: 0.5, relief: 0.4, kleur, kleur2, ruw: 0.7 });
  for (const k of [-1, 1]) { band(0, k * 4.62, 15.5, 0.3, '#c9744a', '#93482b'); band(k * 7.62, 0, 0.3, 8.94, '#c9744a', '#93482b'); band(0, k * 4.36, 14.7, 0.07, '#6e88a0', '#4d657c'); band(k * 7.38, 0, 0.07, 8.72, '#6e88a0', '#4d657c'); }
  b.voeg(new THREE.RingGeometry(1.5, 1.62, 48).rotateX(-PI / 2), { pos: [0, 0.008, 0], laag: 'steen', maat: 0.5, relief: 0.4, kleur: '#6e88a0', kleur2: '#4d657c' }); b.voeg(new THREE.CircleGeometry(1.46, 40).rotateX(-PI / 2), { pos: [0, 0.007, 0], laag: 'steen', maat: 0.7, relief: 0.4, kleur: '#eadcc4', kleur2: '#c9b79a' });
  for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; b.voeg(new THREE.CircleGeometry(0.34, 10).rotateX(-PI / 2), { pos: [cos(a) * 1.95, 0.009, sin(a) * 1.95], rot: [0, -a + 0.5, 0], schaal: [1, 1, 0.42], laag: 'blad', maat: 0.7, relief: 0.2, kleur: i % 2 ? '#dc8f5c' : '#b7b56c', kleur2: '#9a6a44' }); }
  s.lantaarn(b, [-8.9, PLEIN, -4.9], 2, '#ffd27a'); s.lantaarn(b, [8.6, PLEIN, -4.9], 2, '#ffd27a'); s.lantaarn(b, [-9.1, PLEIN, 5.6], 1.8, '#ffd27a'); s.lantaarn(b, [8.8, PLEIN, 5.7], 1.8, '#ffd27a');
  const masten = [[-8.9, -5.4], [-3, -6.1], [3, -6.1], [8.9, -5.4]];
  for (const [x, z] of masten) { b.voeg(v.staaf(0.07, 0.05, 2, 8), { pos: [x, 0.9, z], laag: 'hout', kleur: '#8f5d36', kleur2: '#573418' }); b.voeg(v.bol(0.12, 10, 8), { pos: [x, 1.95, z], kleur: '#ffc93c', metaal: 0.7, ruw: 0.3 }); }
  for (let i = 0; i < 3; i++) s.slinger(b, l, [masten[i][0], 1.86, masten[i][1]], [masten[i + 1][0], 1.86, masten[i + 1][1]], { kleuren: ['#e0503f', '#f0a52e', '#2f9c95', '#7a5cc0'], n: 8, door: 0.45, maat: 0.38 });
  BOMEN.forEach(([x, z, m, kleur, kleur2], i) => {
    s.boom(b, [x, PLEIN, z], m, i + 1, { kleur, kleur2, stam: '#6f4a33' });
    b.voeg(v.ring(0.72, 0.1, 18, 5), { pos: [x, PLEIN + 0.06, z], rot: [PI / 2, 0, 0], laag: 'steen', maat: 0.6, kleur: '#b8ab9a', kleur2: '#70655b' });
  });
  // tonnen, strobalen, kar, banken, bloembakken
  s.ton(b, [-8, PLEIN, -7.5], 0.95); s.ton(b, [-7.55, PLEIN, -8.3], 0.85, '#8f5a30'); s.ton(b, [7.9, PLEIN, -7.8], 1); s.ton(b, [11.6, PLEIN, 1.4], 0.9); s.ton(b, [-9.5, PLEIN, 7.4], 0.9);
  for (const [x, y, z, a] of [[-11.6, 0, 1.2, 0.3], [-11.5, 0.5, 1.15, 0.5], [-12.3, 0, 0.5, 0.1], [9.9, 0, -4.1, -0.3], [3.4, 0, 8.2, 0.2], [4.5, 0, 8.6, -0.2]]) { b.voeg(v.blok(1, 0.5, 0.62, 0.08, 1), { pos: [x, PLEIN + 0.25 + y, z], rot: [0, a, 0], laag: 'vezel', maat: 0.5, kleur: '#e6bd55', kleur2: '#b1832b', ruw: 1 }); for (const k of [-0.26, 0.26]) b.voeg(new THREE.BoxGeometry(0.05, 0.52, 0.64), { pos: [x + cos(a) * k, PLEIN + 0.25 + y, z - sin(a) * k], rot: [0, a, 0], kleur: '#a4462f' }); }
  for (const [x, z, a] of [[-4, 6.5, 0.05], [5.6, 6.6, -0.06], [-9.7, 1.1, PI / 2]]) {
    for (let i = 0; i < 3; i++) b.voeg(v.blok(1.9, 0.07, 0.16, 0.02, 1), { pos: [x + sin(a) * (i - 1) * 0.2, 0.28, z + cos(a) * (i - 1) * 0.2], rot: [0, a, 0], laag: 'hout', maat: 0.9, kleur: '#b07a48', kleur2: '#6d4526' });
    for (const k of [-0.75, 0.75]) b.voeg(v.blok(0.12, 0.42, 0.5, 0.03, 1), { pos: [x + cos(a) * k, 0.04, z - sin(a) * k], rot: [0, a, 0], laag: 'rots', kleur: '#a2988a', kleur2: '#6a6058' });
  }
  for (const [x, z] of [[-8.5, -2], [8.5, -2], [-8.5, 3.3], [8.5, 3.2], [-1, 6.3], [1.9, 6.4]]) { b.voeg(v.draai([[0.26, 0], [0.4, 0.42], [0.44, 0.46], [0.38, 0.47], [0.3, 0.4]].map(([q, y]) => [q, y]), 12), { pos: [x, PLEIN, z], laag: 'ruis', kleur: '#c76a43', kleur2: '#8f4327' }); s.struik(b, [x, PLEIN + 0.28, z], 0.62, floor(x * 3 + z) + 40, { kleur: '#7d8f3a', kleur2: '#c4b347', bloem: x > 0 ? '#ff7a4d' : '#ffd23f' }); }
  // handkar met appels
  const [kx, kz] = [-11.4, 6.2];
  b.voeg(v.blok(1.7, 0.1, 1, 0.03, 1), { pos: [kx, 0.4, kz], laag: 'hout', kleur: '#a46a3b', kleur2: '#5f3a1c' }); for (const k of [-0.5, 0.5]) { b.voeg(v.blok(1.7, 0.3, 0.07, 0.02, 1), { pos: [kx, 0.58, kz + k], laag: 'hout', kleur: '#b87d48', kleur2: '#5f3a1c' }); b.voeg(v.ring(0.42, 0.06, 18, 5), { pos: [kx, 0.28, kz + k * 1.25], laag: 'hout', kleur: '#7a4c28' }); for (let i = 0; i < 4; i++) b.voeg(new THREE.BoxGeometry(0.05, 0.8, 0.05), { pos: [kx, 0.28, kz + k * 1.25], rot: [0, 0, i * PI / 4], kleur: '#8f5d36' }); }
  for (let i = 0; i < 16; i++) b.voeg(v.bol(0.16, 7, 5), { pos: [kx - 0.65 + (i % 6) * 0.26, 0.62 + (i > 11 ? 0.18 : 0), kz - 0.3 + floor(i / 6) * 0.28], kleur: i % 4 ? '#d2382c' : '#b9c23e', ruw: 0.35 });
  // bladerhopen
  for (const [x, z, m] of [[-7.6, 7.2, 1], [7.2, 7.4, 1.2], [-10.2, -5.2, 0.9], [10.3, -5.4, 0.9], [0.4, 8.2, 0.9], [9.8, 1.2, 0.8]]) b.voeg(v.rooster(5, 16, (u, w) => { const a = w * 2 * PI, k = u * m * (1 + 0.25 * ruis(cos(a) * 2 + x, sin(a) * 2)); return [cos(a) * k, 0.42 * m * (1 - u * u), sin(a) * k]; }), { pos: [x, PLEIN - 0.02, z], laag: 'mos', maat: 0.7, kleur: '#d86a2b', kleur2: '#f4bd42', ruw: 0.95 });
}
function bouwDuif(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE), g = { kleur: '#ffffff', kleur2: '#9a9a9a', laag: 'veren', maat: 0.2, relief: 0.4 };
  b.voeg(v.romp([[-0.26, 0.05, 0.02], [-0.14, 0.09, 0.07], [0.02, 0.13, 0.12], [0.14, 0.09, 0.1], [0.2, 0.02, 0.02]], { nu: 6, nv: 9 }), { pos: [0, 0.2, 0], rot: [PI / 2 - 0.25, 0, 0], ...g });
  b.voeg(v.bol(0.075, 8, 6), { pos: [0, 0.36, 0.17], kleur: '#5f7f8c' }); b.voeg(v.kegel(0.025, 0.09, 5), { pos: [0, 0.35, 0.27], rot: [PI / 2, 0, 0], kleur: '#f2a53a' });
  for (const k of [-1, 1]) { b.voeg(v.staaf(0.012, 0.012, 0.14, 4), { pos: [k * 0.05, 0.06, 0.02], kleur: '#e0664a' }); b.voeg(v.bol(0.014, 4, 3), { pos: [k * 0.06, 0.38, 0.21], kleur: '#1c1620' }); }
  return b.geo();
}
function bouwMunt(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE), goud = { metaal: 0.35, ruw: 0.32, gloei: 0.22 }, ster = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = PI / 2 + i * PI / 5, q = i % 2 ? 0.1 : 0.23; ster[i ? 'lineTo' : 'moveTo'](cos(a) * q, sin(a) * q); }
  b.voeg(v.draai([[0, -0.035], [0.31, -0.035], [0.34, -0.075], [0.41, -0.07], [0.44, 0], [0.41, 0.07], [0.34, 0.075], [0.31, 0.035], [0, 0.035]], 18), { rot: [PI / 2, 0, 0], kleur: '#ffbf1f', ...goud, tint: (k, _, n, l) => { if (hypot(l.x, l.z) < 0.32) k.set('#f08c10'); } });
  for (const k of [0, PI]) b.voeg(new THREE.ShapeGeometry(ster), { pos: [0, 0, k ? -0.05 : 0.05], rot: [0, k, 0], kleur: '#fff0a0', gloei: 0.5 });
  return b.geo();
}
function bouwEdelsteen(THREE) {
  const g = new THREE.LatheGeometry([[0, -0.5], [0.5, 0.1], [0.34, 0.34], [0, 0.36]].map(([x, y]) => new THREE.Vector2(x, y)), 8).toNonIndexed(); g.computeVertexNormals();
  return new Bouwer(THREE).voeg(g, { kleur: '#e0062c', kleur2: '#e0062c', relief: 0, ruw: 0.12, gloei: 0.18, tint: (k, _, n) => { k.offsetHSL(0, 0, n.y * 0.1 + n.x * 0.16); } }).geo();
}
function bouwKroon(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE), goud = { kleur: '#ffc928', metaal: 0.45, ruw: 0.28, gloei: 0.3 };
  b.voeg(v.draai([[0.3, 0], [0.345, 0.02], [0.345, 0.07], [0.315, 0.09], [0.33, 0.17], [0.29, 0.17], [0.29, 0]], 24), goud); b.voeg(v.bol(0.28, 14, 8), { pos: [0, 0.1, 0], schaal: [1, 0.75, 1], laag: 'stof', maat: 0.2, kleur: '#8a3fd0', kleur2: '#6a28aa', ruw: 0.9, gloei: 0.15 });
  for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI, x = cos(a), z = sin(a); b.voeg(v.kegel(0.115, 0.3, 5), { pos: [x * 0.315, 0.29, z * 0.315], rot: [z * 0.18, 0, -x * 0.18], ...goud }); b.voeg(v.bol(0.06, 8, 6), { pos: [x * 0.35, 0.47, z * 0.35], kleur: '#fff3c0', gloei: 0.6 }); b.voeg(v.bol(0.055, 7, 5), { pos: [cos(a + PI / 6) * 0.34, 0.1, sin(a + PI / 6) * 0.34], kleur: i % 2 ? '#ff4064' : '#35d0e0', gloei: 0.6, ruw: 0.2 }); }
  return b.mesh();
}
// Landingsplek van een munt: een zachte schaduw die dichter wordt en een ring die zich eromheen sluit. Kleur: rood, goud; z = hoe ver.
function bouwMikken(THREE) {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute vec3 aStand; varying vec2 vU; varying vec3 vS; void main() { vU = (uv * 2. - 1.) * 1.2; vS = aStand; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vU; varying vec3 vS; void main() {
  float d = length(vU), p = vS.y, r = mix(.92, .5, p), ring = smoothstep(.08, .045, abs(d - r)), vlek = smoothstep(.56, .3, d) * mix(.34, .75, p);
  vec3 k = mix(vec3(.10, .09, .2), mix(vec3(.72, .30, .02), vec3(.85, .02, .12), vS.x), ring); gl_FragColor = vec4(k, max(vlek, ring * .9) * vS.z);
  #include <colorspace_fragment>
}` }), MAX);
  m.geometry.setAttribute('aStand', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3)); m.frustumCulled = false; m.renderOrder = 2;
  return m;
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(21), poppen = new Map(), munten = new Map(), hulp = new THREE.Object3D();
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE); bouwPlein(THREE, b, l, r);
  const fb = new Bouwer(THREE); bouwFontein(THREE, fb); const fontein = fb.mesh();
  const w1 = new Bouwer(THREE), water = { laag: 'vezel', kleur: '#7fd6e6', kleur2: '#ffffff', ruw: 0.2, gloei: 0.12 };
  const scherm = (r0, y0, r1, y1) => w1.voeg(v.rooster(7, 22, (u, w) => { const a = w * 2 * PI, q = mix(r0, r1, Math.sqrt(u)) + 0.02 * sin(a * 9); return [cos(a) * q, mix(y0, y1, u * u), sin(a) * q]; }), { ...water, uv: [5, 0.5] });
  scherm(0.36, 1.74, 0.62, 1.36); scherm(0.9, 1.39, 1.25, 0.52);
  w1.voeg(v.rooster(3, 30, (u, w) => [cos(w * 2 * PI) * mix(0.3, 1.7, u), 0.5, sin(w * 2 * PI) * mix(0.3, 1.7, u)]), { ...water, kleur: '#2f9fbe', kleur2: '#9fe6ee', laag: 'ruis', uv: [6, 1], relief: 1 });
  const stroming = w1.mesh({ dubbel: true, stroom: 0.6, schaduw: false }); stroming.position.set(0, PLEIN, -7.9); fontein.position.copy(stroming.position);
  const toren = bouwToren(THREE); toren.position.set(0, PLEIN, -18);
  groep.add(maakGrond(THREE, { laag: 'steen', kleur: '#b39a80', kleur2: '#7d6654', vlak: 22, y: PLEIN, zaad: 3 }), maakHorizon(THREE, 'heuvels', { kleur: '#b9793f', kleur2: '#dba650', hoogte: 13, y: -1, zaad: 2 }), b.mesh(), l.mesh({ dubbel: true }), fontein, stroming, toren);
  groep.add(strooi(THREE, bouwHuis(THREE), HUIZEN.map(([x, z, a, k], i) => [x, PLEIN, z, 1 + (i * 37 % 10) / 50, a, k])), strooi(THREE, bouwKraam(THREE), KRAMEN.map(([x, z, a, k]) => [x, PLEIN, z, 1, a, k]), { dubbel: true }));
  // rand van het speelvlak: losse hardstenen, met een gat van een voeg ertussen
  const steen = new Bouwer(THREE).voeg(v.blok(1.6, 0.36, 0.44, 0.07, 1), { laag: 'ruis', maat: 0.9, relief: 0.8, kleur: '#ffffff', kleur2: '#cfc8bd', ruw: 0.9 }).geo(), randen = [], grijs = (i) => ['#a59c94', '#94897f', '#b0a69a'][(i + 1) % 3];
  for (let i = 0; i < 10; i++) for (const k of [-1, 1]) randen.push([(i - 4.5) * 1.66, -0.1, k * 5.22, 1, 0, grijs(i + k)]);
  for (let i = 0; i < 6; i++) for (const k of [-1, 1]) randen.push([k * 8.22, -0.1, (i - 2.5) * 1.66, 1, PI / 2, grijs(i + k + 1)]);
  groep.add(strooi(THREE, steen, randen));
  groep.add(strooi(THREE, bouwPompoen(THREE), [[-8.9, -3.4, 1.1], [-9.6, -3.7, 0.8], [8.9, -3.3, 1], [9.5, -3, 0.7], [-7.4, -5.9, 0.8], [7.3, -5.9, 0.9], [6.7, -6.1, 0.65], [-2.5, -6.7, 0.8], [2.4, -6.8, 0.9], [2.9, 7.2, 1.1], [3.7, 7.4, 0.8], [-6.1, 6.6, 0.9], [-5.9, 7.3, 0.6], [9.4, 6.9, 1], [-8.7, 1.1, 0.7], [-10.4, 7.4, 1]].map(([x, z, m], i) => [x, PLEIN - 0.01, z, m, i * 1.3, ['#f08a24', '#e86a1c', '#f5b63a', '#e9e0c4'][i % 4]])));
  groep.add(maakPubliek(THREE, [[-4, -5.9], [-3.3, -8.6], [-7.1, -6.2], [3.7, -6], [4.5, -5.9], [7.4, -7], [-9.6, -1], [-9.5, -0.1], [-10.2, 2.1], [9.6, -0.6], [9.5, 0.3], [10.3, 2.2], [-9.7, 4.6], [9.9, 4.9]].map(([x, z]) => [x, PLEIN, z, 1 + r() * 0.3, Math.atan2(-x, -z)]), ['#e8704a', '#f2c14a', '#4aa9a0', '#8f72d8', '#f08fae', '#a3c25a']));

  // dwarrelende en liggende blaadjes
  const bladGeo = new Bouwer(THREE).voeg(v.blad(0.3, 0.24, { krul: 0.35, nu: 4, nv: 2 }), { pos: [0, 0, -0.12], rot: [PI / 2, 0, 0], laag: 'blad', maat: 0.3, kleur: '#ffffff', kleur2: '#cfcfcf', ruw: 0.8 }).geo();
  const ligt = Array.from({ length: 90 }, (_, i) => { const a = r() * 2 * PI, q = 1 + r() * 0.75, x = cos(a) * 8.9 * q, z = sin(a) * 5.9 * q; return abs(x) < 8.5 && abs(z) < 5.5 ? [x, PLEIN + 0.03, z < 0 ? -5.7 : 5.7, 1, a * 9, BLADKLEUR[i % 5]] : [x, PLEIN + 0.03, z, 0.8 + r() * 0.5, a * 9, BLADKLEUR[i % 5]]; });
  const VAL_N = 34, valt = Array.from({ length: VAL_N }, (_, i) => { const x = r() * 30 - 15, z = r() * 20 - 12, naast = i > 4 && abs(x) < 9 && abs(z) < 6.5; return [naast ? x + (x < 0 ? -8 : 8) : x, r() * 6, z, 0.35 + r() * 0.3, r() * 9]; });   // boven het speelvlak maar een paar
  const dwarrel = strooi(THREE, bladGeo, valt.map((_, i) => [0, 5, 0, 1, 0, BLADKLEUR[i % 5]]), { dubbel: true, schaduw: false });
  const duiven = strooi(THREE, bouwDuif(THREE), Array.from({ length: 6 }, (_, i) => [0, 0, 0, 1, 0, ['#9fb0c0', '#d9dde0', '#b59c8c'][i % 3]]));
  const munt = strooi(THREE, bouwMunt(THREE), Array.from({ length: MAX }, () => [0, -9, 0]), { schaduw: false }), steenM = strooi(THREE, bouwEdelsteen(THREE), Array.from({ length: MAX }, () => [0, -9, 0]), { schaduw: false });
  const mik = bouwMikken(THREE), fx = maakEffecten(THREE), kroon = bouwKroon(THREE); kroon.visible = false;
  groep.add(strooi(THREE, bladGeo, ligt, { dubbel: true, schaduw: false }), dwarrel, duiven, munt, steenM, mik, fx.mesh, kroon);

  const zetPlek = (m, i, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { hulp.position.set(x, y, z); hulp.rotation.set(rx, ry, rz, 'YXZ'); hulp.scale.setScalar(s); hulp.updateMatrix(); m.setMatrixAt(i, hulp.matrix); m.instanceMatrix.needsUpdate = true; };
  let baas = null, baasT = -9, spat = 0, rook = 0, gejuicht = false;

  return {
    zet(staat) {
      const t = klok.tijd.value, voorbij = staat.t > 0 && klaar(staat), top = Math.max(...staat.spelers.map((s) => s.score));
      for (const s of staat.spelers) {
        let p = poppen.get(s.id);
        if (!p) {
          p = { h: new THREE.Group(), figuur: maakFiguur(s.figuur, THREE), score: s.score, duik: 0 };
          p.h.add(p.figuur, spelerRing(THREE, figuurInfo(s.figuur).kleur)); p.h.position.set(s.x, 0, s.z); groep.add(p.h); poppen.set(s.id, p);
        }
        p.h.position.x += (s.x - p.h.position.x) * 0.5; p.h.position.z += (s.z - p.h.position.z) * 0.5;
        const d = s.kijk - p.h.rotation.y; p.h.rotation.y += Math.atan2(sin(d), cos(d)) * 0.35;
        if (s.duik > p.duik) fx.stof(s.x, 0, s.z, '#e9dfd0');
        if (s.score > p.score) fx.spuit('ster', s.x, 1.5, s.z, { n: s.score - p.score > 1 ? 14 : 6, kleur: s.score - p.score > 1 ? ['#ff5476', '#ffe066'] : ['#ffe066', '#fff3b0'], snel: 2.6, omhoog: 3.4, val: 6, duur: 0.7, maat: 0.4 });
        stand(p.figuur, voorbij ? (s.score === top ? 'juich' : 'baal') : s.duik > 0 ? 'duw' : '');
        p.score = s.score; p.duik = s.duik;
      }
      // munten: tussen twee berichten in vloeiend verder; wat verdwijnt zonder vanger kletst op de tegels
      const nu = new Set(staat.munten.map((m) => m.n)), A = mik.geometry.attributes.aStand;
      for (const [n, m] of munten) if (!nu.has(n)) { munten.delete(n); if (m.y < 0.4) { fx.stof(m.x, 0, m.z, '#f4ead8'); fx.spuit('vonk', m.x, 0.2, m.z, { n: 5, kleur: m.w > 1 ? '#ff5476' : '#ffd23f', snel: 2, omhoog: 2.4, val: 9, duur: 0.45, maat: 0.2 }); } }
      for (let i = 0; i < MAX; i++) {
        const m = staat.munten[i];
        if (!m) { zetPlek(munt, i, 0, -9, 0); zetPlek(steenM, i, 0, -9, 0); zetPlek(mik, i, 0, -9, 0); A.setZ(i, 0); continue; }
        const oud = munten.get(m.n), y = oud ? oud.y + (m.y - oud.y) * 0.5 : m.y, rood = m.w > 1;
        munten.set(m.n, { x: m.x, y, z: m.z, w: m.w });
        const op = klem((HOOG - y) / 0.35 + 0.1);          // ploft boven het plein tevoorschijn
        if (!oud) fx.spuit('ster', m.x, y + 0.3, m.z, { n: 3, kleur: rood ? '#ff8aa0' : '#fff0b0', snel: 1.4, omhoog: 0.8, val: 2, duur: 0.45, maat: 0.26 });
        zetPlek(munt, i, m.x, rood ? -9 : y + 0.3, m.z, -0.45, t * 2.6 + m.n, 0, 1.12 * op); zetPlek(steenM, i, m.x, rood ? y + 0.4 : -9, m.z, 0.15, t * 1.9 + m.n, 0, 1.15 * op);
        zetPlek(mik, i, m.x, 0.03, m.z, 0, 0, 0, rood ? 1.2 : 1); A.setXYZ(i, rood ? 1 : 0, klem(1 - y / HOOG), klem((HOOG - y) * 4));
      }
      A.needsUpdate = true;
      // kroontje
      const wie = koploper(staat);
      if (wie !== baas) { baas = wie; baasT = t; if (wie) { const q = poppen.get(wie).h.position; fx.spuit('ster', q.x, 2.2, q.z, { n: 9, kleur: ['#ffe066', '#ffffff'], snel: 2.4, omhoog: 1.6, val: 2, duur: 0.7, maat: 0.34 }); } }
      kroon.visible = !!baas;
      if (baas) { const q = poppen.get(baas).h.position, k = klem((t - baasT) / 0.45); kroon.position.set(q.x, 2.02 + sin(t * 3) * 0.06 + (1 - k) * 0.9, q.z); kroon.rotation.set(0.22, t * 1.2, 0, 'XYZ'); kroon.scale.setScalar(1.25 * (k + sin(k * PI) * 0.5)); }
      if (voorbij && !gejuicht) { gejuicht = true; for (const s of staat.spelers) if (s.score === top) fx.confetti(s.x, 1.4, s.z); }
      // omgeving op de gedeelde klok
      if (t > spat) { spat = t + 0.16; const a = r() * 2 * PI; fx.spuit('druppel', cos(a) * 1.2, PLEIN + 0.55, -7.9 + sin(a) * 1.2, { n: 2, kleur: '#dff7fb', snel: 0.7, omhoog: 1.5, val: 8, duur: 0.45, maat: 0.13 }); fx.spuit('druppel', 0, 2.05, -7.9, { n: 2, kleur: '#dff7fb', snel: 0.8, omhoog: 2, val: 7, duur: 0.7, maat: 0.12, spreid: 0.05 }); }
      if (t > rook) { rook = t + 0.7; const [x, z] = HUIZEN[floor(r() * 6)]; fx.spuit('wolk', x + 1.3, 5, z - 0.5, { n: 1, kleur: '#e9dccb', snel: 0.25, omhoog: 0.9, val: -0.2, duur: 4, maat: 1.4, spreid: 0.1 }); }
      valt.forEach(([x, y0, z, val, f], i) => { const y = 6 - ((t * val + y0) % 6); zetPlek(dwarrel, i, x + sin(t * 0.9 + f) * 0.9, y - 0.1, z + cos(t * 0.7 + f) * 0.6, sin(t * 2 + f) * 0.9, t * 0.8 + f, cos(t * 1.7 + f) * 0.8, 1.1); });
      for (let i = 0; i < 6; i++) { const f = t * 0.22 + i * 1.9, loop = sin(f), pik = floor(t * 1.4 + i * 0.37) % 3 ? 0 : abs(sin(t * 9)) * 0.55, links = i % 2 ? -1 : 1; zetPlek(duiven, i, links * (4.6 + (i >> 1) * 1.3) + loop * 1.1, PLEIN, 5.85 + (i % 3) * 0.55 + cos(f) * 0.12, pik, (cos(f) > 0 ? 1 : -1) * 1.5, 0, 1.25); }
    },
    weg() { thema.weg(); ruimOp(groep); poppen.clear(); munten.clear(); },
  };
}
