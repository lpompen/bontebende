// Tegelgeheugen: grote tegels lichten na elkaar op, daarna stampt iedereen die reeks na. De reeks groeit langzaam.
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';
import { Bouwer, vormen, stukken, strooi, zetThema, maakGrond, maakHorizon, maakPubliek, maakEffecten, spelerRing, bloem, stand, klok, toeval } from '../bouw.js';

export const meta = { id: 'volgordetegels', titel: 'Tegelgeheugen', uitleg: 'Kijk welke tegels oplichten en stamp ze daarna in dezelfde volgorde. Elke goede tegel is een punt!', duurSec: 60 };

// Vier tegels, elk met een eigen kleur en vorm: hart, ster, klaver, maan. Ze sluiten aan: je staat altijd op een tegel.
export const TEGELS = [-2.3, 1.7].flatMap((z) => [-3.05, 3.05].map((x) => ({ x, z })));
export const LENGTES = [1, 2, 2, 3, 3, 4, 4, 5];      // reeks per ronde; daarna blijft het 5
const HB = 3.05, HD = 2, SNEL = 6, AAN = 1.3, LICHT = 1, AANLOOP = 1.2, { sin, cos, abs, min, max, floor, hypot, PI } = Math;

const klem = (v, a, b) => min(b, max(a, v));
export const tegelOnder = (x, z) => TEGELS.findIndex((p) => abs(x - p.x) <= HB && abs(z - p.z) <= HD);

function nieuweReeks(n) {
  const r = [];
  while (r.length < n) {
    const k = floor(Math.random() * TEGELS.length);
    if (k !== r.at(-1)) r.push(k);
  }
  return r;
}

function nieuweRonde(staat, ronde) {
  Object.assign(staat, { ronde, fase: 'kijk', faseT: 0, afT: 0, reeks: nieuweReeks(LENGTES[min(ronde, LENGTES.length - 1)]), toon: -1, tekst: 'Kijk goed!' });
  for (const s of staat.spelers) { s.stap = 0; s.fout = false; }
}

export function start(spelers) {
  const staat = {
    t: 0,
    spelers: spelers.map((s, i) => ({ ...s, x: -2.4 + i * 1.6, z: -0.3, score: 0, totaal: 0, stap: 0, fout: false, vast: false, stampT: -9 })),
  };
  nieuweRonde(staat, 0);
  return staat;
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  staat.faseT += dt;
  for (const s of staat.spelers) {
    const { x, y, actie } = invoer[s.id], n = max(1, hypot(x, y));
    s.x = klem(s.x + (x / n) * SNEL * dt, -6, 6);
    s.z = klem(s.z - (y / n) * SNEL * dt, -4.2, 3.6);
    const druk = actie && !s.vast;
    s.vast = actie;
    if (!druk || staat.fase !== 'doe' || s.fout || s.stap >= staat.reeks.length) continue;
    s.stampT = staat.t;
    if (tegelOnder(s.x, s.z) === staat.reeks[s.stap]) {
      s.stap++;
      s.score = ++s.totaal;
    } else s.fout = true;             // alleen deze ronde klaar; de volgende doet iedereen weer mee
  }

  const n = staat.reeks.length;
  if (staat.fase === 'kijk') {
    const u = staat.faseT - AANLOOP, i = floor(u / AAN);
    staat.toon = u >= 0 && i < n && u - i * AAN < LICHT ? staat.reeks[i] : -1;
    if (u >= n * AAN) Object.assign(staat, { fase: 'doe', faseT: 0, toon: -1, tekst: 'Jouw beurt!' });
  } else {
    if (staat.faseT > 1.2) staat.tekst = '';
    if (!staat.afT && staat.spelers.every((s) => s.fout || s.stap >= n)) staat.afT = staat.t;
    if ((staat.afT && staat.t - staat.afT > 1) || staat.faseT >= 4 + 3 * n) nieuweRonde(staat, staat.ronde + 1);
  }
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec;

// De meeste goede stampen wint.
export function rangorde(staat) {
  const groep = new Map();
  for (const s of [...staat.spelers].sort((a, b) => b.score - a.score)) groep.set(s.score, [...(groep.get(s.score) ?? []), s.id]);
  return [...groep.values()];
}

export function bot(staat, spelerId) {
  const i = staat.spelers.findIndex((s) => s.id === spelerId), s = staat.spelers[i];
  const doe = staat.fase === 'doe' && !s.fout && s.stap < staat.reeks.length;
  const doel = doe ? TEGELS[staat.reeks[s.stap] % TEGELS.length] : { x: -2.4 + i * 1.6, z: -0.3 };
  const dx = doel.x + (i % 2 ? 0.7 : -0.7) * (doe ? 1 : 0) - s.x, dz = doel.z + (i < 2 ? -0.5 : 0.5) * (doe ? 1 : 0) - s.z;
  const d = hypot(dx, dz), kracht = d < 0.05 ? 0 : min(1, d / 0.6);
  return {
    x: d ? (dx / d) * kracht : 0,
    y: d ? (-dz / d) * kracht : 0,
    actie: doe && !s.vast && d < 0.5,
  };
}

// ---- beeld: een mozaïekhof op een zwoele avond, met lampions, een bogengang en een tuin eromheen ----
const KLEUREN = ['#e02c3c', '#f5b014', '#25a552', '#2b72e6'], GOUD = { kleur: '#f0b850', kleur2: '#a06c1c', metaal: 0.6, ruw: 0.35 };
const THEMA = {
  zenit: '#0e1548', midden: '#3a3a94', kim: '#c67fae', zon: [-6, 13, 7], zonKleur: '#ffdcae', zonKracht: 2.5, gloed: [-0.35, 0.3, -1], gloedKleur: '#fff3cf', maan: true,
  hemel: '#98a4f2', bodem: '#8a4f38', vulKracht: 0.75, rand: '#8fb0ff', randKracht: 1.5, mist: [30, 130], mistKleur: '#6a5a9c', wolk: 0.35, sterren: 1, schaduw: 13,
};
const LAMP = ['#ff8a4a', '#ffd257', '#ff6f9c', '#6fe0d0', '#b694ff'], GANG = -10.2, BAAN = 3.8, BRON = [0, -7.7], BORD = (i) => (i - 1.5) * 2.75;

// Teken in het xy-vlak, kijkt naar +z, ongeveer 2 breed.
function teken(THREE, b, k, o) {
  const s = new THREE.Shape(), dik = (vorm) => new THREE.ExtrudeGeometry(vorm, { depth: 0.16, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1, curveSegments: 7 });
  if (k === 0) { s.moveTo(0, -0.9); s.bezierCurveTo(-0.5, -0.45, -1.05, -0.05, -1, 0.4); s.bezierCurveTo(-0.95, 0.95, -0.2, 1, 0, 0.45); s.bezierCurveTo(0.2, 1, 0.95, 0.95, 1, 0.4); s.bezierCurveTo(1.05, -0.05, 0.5, -0.45, 0, -0.9); }
  else if (k === 1) for (let i = 0; i < 10; i++) { const a = PI / 2 + i * PI / 5, r = i % 2 ? 0.5 : 1.05; s[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r); }
  else if (k === 3) { s.absarc(0, 0, 1, 0.95, 2 * PI - 0.95, false); s.absarc(0.62, 0, 0.815, -1.62, 1.62, true); }
  if (k !== 2) return b.voeg(dik(s), { pos: [k === 3 ? 0.2 : 0, 0, 0], ...o });
  for (let i = 0; i < 3; i++) { const a = PI / 2 + i * 2 * PI / 3; b.voeg(new THREE.CylinderGeometry(0.47, 0.51, 0.26, 18), { pos: [cos(a) * 0.47, sin(a) * 0.47 + 0.12, 0.08], rot: [PI / 2, 0, 0], ...o }); }
  return b.voeg(new THREE.BoxGeometry(0.2, 0.75, 0.24), { pos: [0.1, -0.68, 0.08], rot: [0, 0, 0.25], ...o });
}

// Steentjes van de sierranden en de roos in het midden: [x, z, draai, kleur].
function steentjes() {
  const uit = [], rand = ['#1f8f93', '#fff0d2', '#d9502f', '#fff0d2', '#1f8f93', '#f0b53c'], r = toeval(4), zet = (x, z, a, k) => uit.push([x, -0.006, z, 0.92 + r() * 0.12, a + (r() - 0.5) * 0.12, k]);
  for (let rij = 0; rij < 3; rij++) {
    const X = 6.75 + rij * 0.3, Z = 4.4 + rij * 0.3, nx = floor(X * 2 / 0.3), nz = floor(Z * 2 / 0.3);
    for (let i = 0; i <= nx; i++) for (const k of [-1, 1]) zet(-X + i * X * 2 / nx, -0.3 + k * Z, 0, rij === 1 ? rand[floor(i / 2) % 6] : '#17595f');
    for (let i = 1; i < nz; i++) for (const k of [-1, 1]) zet(k * X, -0.3 - Z + i * Z * 2 / nz, 0, rij === 1 ? rand[floor(i / 2) % 6] : '#17595f');
  }
  return uit;
}

function bouwHof(THREE, b, l) {
  const v = vormen(THREE), s = stukken(THREE), doos = (w, h, d) => new THREE.BoxGeometry(w, h, d), r = toeval(12);
  // vloer met warme lichtplekken onder de lampions, trede eromheen
  const warm = [[-7.6, -5.2], [7.6, -5.2], [-8.2, 3.8], [8.2, 3.8], [0, -5.6]];
  b.voeg(v.rooster(16, 26, (u, w) => [-8.9 + w * 17.8, -0.03, 5 - u * 10.9]), { laag: 'tegels', maat: 1.1, kleur: '#b87a58', kleur2: '#d9a878', ruw: 0.7, tint: (k, p, n, q, k2) => { let f = 0.72; for (const [x, z] of warm) f += 0.75 * Math.exp(-((p.x - x) ** 2 + (p.z - z) ** 2) / 7); k.multiplyScalar(f); k2.multiplyScalar(f); } });
  for (const k of [-1, 1]) b.voeg(doos(0.45, 0.34, 11.4), { pos: [k * 9.1, -0.13, -0.45], laag: 'steen', maat: 1.1, kleur: '#e6cfae', kleur2: '#9c7f63' });
  b.voeg(doos(18.6, 0.34, 0.45), { pos: [0, -0.13, 5.2], laag: 'steen', maat: 1.1, kleur: '#e6cfae', kleur2: '#9c7f63' });
  // gouden lijsten tussen de tegels
  for (const x of [-6.15, 0, 6.15]) b.voeg(doos(0.16, 0.07, 8.24), { pos: [x, 0, -0.3], ...GOUD });
  for (const z of [-4.35, -0.3, 3.75]) b.voeg(doos(12.46, 0.07, 0.16), { pos: [0, 0.002, z], ...GOUD });
  for (const x of [-6.15, 0, 6.15]) for (const z of [-4.35, -0.3, 3.75]) b.voeg(v.draai([[0.34, 0], [0.34, 0.05], [0.24, 0.09], [0, 0.11]], 14), { pos: [x, 0, z], ...GOUD });

  // bogengang: zuilen, gestreepte bogen, verlichte deuren, tegelfries en pannendak
  for (let i = -3; i <= 3; i++) {
    const x = i * BAAN, gat = new THREE.Shape(), rond = new THREE.Path();
    gat.moveTo(-BAAN / 2, 1.9); gat.lineTo(-1.58, 1.9); gat.absarc(0, 1.9, 1.58, PI, 0, true); gat.lineTo(BAAN / 2, 1.9); gat.lineTo(BAAN / 2, 4.3); gat.lineTo(-BAAN / 2, 4.3); gat.lineTo(-BAAN / 2, 1.9);
    b.voeg(new THREE.ExtrudeGeometry(gat, { depth: 0.5, bevelEnabled: false, curveSegments: 12 }), { pos: [x, 0, GANG - 0.25], laag: 'ruis', maat: 1.8, kleur: '#e8a06c', kleur2: '#b86a48', ruw: 0.9 });
    b.voeg(v.slang([[-1.6, 1.85, 0], [-1.13, 3.03, 0], [0, 3.5, 0], [1.13, 3.03, 0], [1.6, 1.85, 0]], 0.17, { nu: 14, nv: 6 }), { pos: [x, 0, GANG + 0.28], laag: 'strepen', uv: [1, 5], kleur: '#fff0d2', kleur2: '#c8432f', ruw: 0.6 });
    const deur = new THREE.Shape(); deur.moveTo(-0.95, 0); deur.lineTo(0.95, 0); deur.lineTo(0.95, 1.6); deur.absarc(0, 1.6, 0.95, 0, PI, false); deur.lineTo(-0.95, 0);
    b.voeg(new THREE.ShapeGeometry(deur, 8), { pos: [x, 0, GANG - 1.5], laag: 'tegels', maat: 0.42, kleur: LAMP[(i + 5) % 5], kleur2: '#ffb640', gloei: 0.4 });
    b.voeg(v.slang([[-1, 0, 0], [-1, 1.5, 0], [-0.7, 2.3, 0], [0, 2.6, 0], [0.7, 2.3, 0], [1, 1.5, 0], [1, 0, 0]], 0.09, { nu: 14, nv: 5 }), { pos: [x, 0, GANG - 1.45], ...GOUD });
    for (const k of [-0.46, 0, 0.46]) b.voeg(doos(0.05, 2.3, 0.05), { pos: [x + k, 1.15, GANG - 1.44], kleur: '#5a2a22' });
    b.voeg(v.bol(0.2, 10, 7), { pos: [x, 2.35, GANG], schaal: [1, 1.25, 1], laag: 'strepen', uv: [6, 1, true], kleur: LAMP[(i + 7) % 5], kleur2: '#ffd27a', gloei: 0.5 }); b.voeg(v.staaf(0.015, 0.015, 0.9, 4), { pos: [x, 3, GANG], kleur: '#3a2a3a' });
  }
  for (let i = 0; i < 8; i++) b.voeg(v.draai([[0.36, 0], [0.36, 0.16], [0.25, 0.24], [0.2, 0.34], [0.17, 1.5], [0.22, 1.58], [0.34, 1.76], [0.36, 1.92], [0, 1.92]], 12), { pos: [(i - 3.5) * BAAN, 0, GANG], laag: 'ruis', kleur: '#fff0d6', kleur2: '#d5b48e', ruw: 0.5 });
  b.voeg(doos(27.2, 5, 0.3), { pos: [0, 2.3, GANG - 1.75], laag: 'ruis', maat: 1.8, kleur: '#a3503c', kleur2: '#74332e', ruw: 0.9 }); b.voeg(doos(27.2, 0.12, 2.6), { pos: [0, 0, GANG - 0.5], laag: 'tegels', maat: 0.8, kleur: '#c98a5c', kleur2: '#7c3f33' });
  b.voeg(doos(27, 0.42, 0.6), { pos: [0, 4.5, GANG], laag: 'tegels', maat: 0.42, kleur: '#1f8f93', kleur2: '#fff0d2', ruw: 0.4 });
  b.voeg(v.rooster(3, 30, (u, w) => [-13.9 + w * 27.8, 4.68 + u * 1.35 + 0.06 * abs(sin(w * 30 * PI)), GANG + 0.55 - u * 2.8]), { laag: 'veren', maat: 0.9, kleur: '#d9683f', kleur2: '#8f3626', ruw: 0.85 });

  // torentjes met een koepel op het dak
  for (const [x, q] of [[0, 1.35], [-10.4, 0.85], [10.4, 0.85]]) {
    b.voeg(v.staaf(0.95 * q, 0.95 * q, 1.5 * q, 12), { pos: [x, 5.2 + 0.75 * q, GANG - 0.9], laag: 'ruis', maat: 1.8, kleur: '#e8a06c', kleur2: '#b86a48' });
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.55; b.voeg(doos(0.3 * q, 0.75 * q, 0.1), { pos: [x + sin(a) * 0.95 * q, 5.2 + 0.85 * q, GANG - 0.9 + cos(a) * 0.95 * q], rot: [0, a, 0], kleur: '#ffc457', gloei: 0.8 }); }
    b.voeg(v.draai([[1.1, 0], [1.14, 0.14], [1, 0.22], [1.08, 0.6], [0.8, 1.1], [0.3, 1.45], [0.06, 1.7], [0, 2.2]].map(([a, c]) => [a * q, c * q]), 18), { pos: [x, 5.2 + 1.5 * q, GANG - 0.9], laag: 'veren', maat: 0.8, kleur: '#1f9a9c', kleur2: '#0f5f70', ruw: 0.4 }); b.voeg(v.bol(0.16 * q, 8, 6), { pos: [x, 5.2 + 3.5 * q, GANG - 0.9], ...GOUD });
  }
  // plein tussen hof en gang, met een ring van steen om de fontein en een pad naar de kleden
  b.voeg(v.rooster(4, 20, (u, w) => [-9 + w * 18, -0.06, -5.5 - u * 3.6]), { laag: 'steen', maat: 1.5, kleur: '#c49a78', kleur2: '#6f5048', ruw: 0.85, tint: (k, p, n, q, k2) => { const f = 0.65 + 0.6 * Math.exp(-(p.x * p.x) / 20); k.multiplyScalar(f); k2.multiplyScalar(f); } });
  for (let i = 0; i < 12; i++) for (const k of [-1, 1]) { const x = k * (9.7 + (i % 4) * 1.15), z = -3.4 + floor(i / 4) * 3.7 + sin(i * 5) * 0.25; b.voeg(v.staaf(0.42, 0.4, 0.1, 9), { pos: [x, -0.05, z], rot: [0, i, 0], laag: 'rots', maat: 1, kleur: '#a89aa4', kleur2: '#6a5f78' }); }
  // fontein met twee schalen
  b.voeg(v.draai([[1.75, 0], [1.75, 0.32], [1.86, 0.42], [1.7, 0.5], [1.58, 0.42], [1.55, 0.2], [0, 0.2]], 26), { pos: [BRON[0], 0, BRON[1]], laag: 'steen', maat: 0.8, kleur: '#f0dcbc', kleur2: '#a98b6a' });
  b.voeg(v.draai([[0.3, 0.2], [0.16, 0.5], [0.18, 0.95], [0.55, 1.05], [0.8, 1.22], [0.74, 1.24], [0.4, 1.12], [0.12, 1.14], [0.1, 1.45], [0.16, 1.52], [0, 1.58]], 18), { pos: [BRON[0], 0, BRON[1]], laag: 'ruis', kleur: '#fff0d6', kleur2: '#d5b48e' });
  // muurtje met de stand van iedereen erop
  b.voeg(doos(11.5, 0.36, 0.5), { pos: [0, 0.15, -5.5], laag: 'steen', maat: 0.8, kleur: '#e6cfae', kleur2: '#9c7f63' }); b.voeg(doos(11.7, 0.08, 0.62), { pos: [0, 0.36, -5.5], laag: 'ruis', kleur: '#fff0d6', kleur2: '#d5b48e' });

  // palen met lampionsnoeren: achterlangs en langs de zijkanten
  const paal = [[-7.9, 2.7, -5.9], [7.9, 2.7, -5.9], [-9.6, 2.5, 1], [9.6, 2.5, 1]];
  for (const [x, h, z] of paal) { b.voeg(v.staaf(0.09, 0.06, h + 0.1, 8), { pos: [x, h / 2, z], laag: 'hout', kleur: '#8a4f35', kleur2: '#5a2f20' }); b.voeg(v.bol(0.11, 8, 6), { pos: [x, h + 0.1, z], ...GOUD }); }
  for (const [van, naar, n] of [[paal[0], paal[1], 9], [paal[0], paal[2], 5], [paal[1], paal[3], 5]]) {
    const pt = (t) => [van[0] + (naar[0] - van[0]) * t, van[1] + (naar[1] - van[1]) * t - 2.2 * t * (1 - t), van[2] + (naar[2] - van[2]) * t];
    b.voeg(v.slang([0, 0.25, 0.5, 0.75, 1].map(pt), 0.02, { nu: 14, nv: 4 }), { kleur: '#4a3040' });
    for (let i = 0; i < n; i++) { const [x, y, z] = pt((i + 0.5) / n); b.voeg(v.bol(0.19, 10, 6), { pos: [x, y - 0.24, z], schaal: [1, 0.85 + (i % 2) * 0.35, 1], laag: 'strepen', uv: [6, 1, true], kleur: ['#ff6a2a', '#ffb21f', '#ff3f7c', '#20c4b4', '#8a5cff'][i % 5], kleur2: '#ffcf70', gloei: 0.5, wind: 0.05 }); b.voeg(v.staaf(0.07, 0.07, 0.05, 7), { pos: [x, y - 0.03, z], ...GOUD, wind: 0.05 }); }
  }
  // cipressen, sinaasappelboompjes in potten, hagen
  for (const [x, z, q] of [[-12.4, -8.2, 1.15], [-10.9, -7.2, 0.85], [12.2, -8.3, 1.1], [10.6, -7.1, 0.9], [-15, -5, 1.2], [15, -4.6, 1.25], [-14.6, 1.6, 1], [14.4, 2.6, 1]]) b.voeg(v.draai([[0.05, 0], [0.42, 0.35], [0.56, 1], [0.44, 1.9], [0.22, 2.9], [0.02, 3.6]].map(([a, c]) => [a * q, c * q]), 11), { pos: [x, 0, z], laag: 'mos', maat: 0.55, kleur: '#256048', kleur2: '#4f9460', ruw: 0.95, wind: (p) => 0.012 * p.y });
  for (const [x, z, q] of [[-5.4, -7.5, 1], [5.4, -7.5, 1], [-3.1, -8.4, 0.8], [3.1, -8.4, 0.8], [-9.9, -4.2, 0.95], [9.9, -4.2, 0.95]]) {
    b.voeg(v.draai([[0.24, 0], [0.4, 0.34], [0.38, 0.42], [0.45, 0.46], [0.42, 0.54], [0, 0.5]].map(([a, c]) => [a * q, c * q]), 12), { pos: [x, 0, z], laag: 'strepen', uv: [1, 2], kleur: '#2c7fb0', kleur2: '#fff0d2', ruw: 0.45 });
    b.voeg(v.staaf(0.06 * q, 0.05 * q, 0.6 * q, 6), { pos: [x, 0.75 * q, z], laag: 'schors', kleur: '#8a5a3a' });
    for (let i = 0; i < 3; i++) b.voeg(v.kei(0.42 * q, i + x, 0, 10, 7), { pos: [x + (i - 1) * 0.24 * q, (1.2 + (i % 2) * 0.24) * q, z + (i % 2) * 0.1], laag: 'mos', maat: 0.45, kleur: '#2f8048', kleur2: '#7fbf58', ruw: 0.9, wind: 0.015 });
    for (let i = 0; i < 8; i++) { const a = i * 2.4; b.voeg(v.bol(0.085 * q, 6, 4), { pos: [x + cos(a) * 0.46 * q, (1 + (i % 4) * 0.17) * q, z + 0.12 + abs(sin(a)) * 0.34 * q], kleur: '#ff9a2a', gloei: 0.25, wind: 0.015 }); }
  }
  for (const [x, z, w, d] of [[-11.6, -5.6, 3, 0.7], [11.6, -5.6, 3, 0.7], [-5.6, 6.15, 6.6, 0.7], [5.6, 6.15, 6.6, 0.7]]) b.voeg(v.blok(w, 0.62, d, 0.16, 1), { pos: [x, 0.28, z], laag: 'mos', maat: 0.5, kleur: '#2a7048', kleur2: '#62a85a', ruw: 0.95 });
  // kleden met kussens, lage tafels met een theelicht
  for (const k of [-1, 1]) {
    b.voeg(v.rooster(1, 8, (u, w) => [k * 11.4 - 1.5 + w * 3, 0.01 + 0.02 * sin(w * 9), 2.6 - u * 5.2]), { laag: 'strepen', maat: 0.9, kleur: k > 0 ? '#b8325c' : '#3b4fb5', kleur2: '#f5b94a', ruw: 0.95 });
    for (let i = 0; i < 6; i++) b.voeg(v.blok(0.72, 0.2, 0.72, 0.1, 1), { pos: [k * (10.6 + (i % 2) * 1.3), 0.1, -2 + floor(i / 2) * 1.7], rot: [0, r() * 2, 0], laag: 'stof', kleur: LAMP[i % 5], kleur2: '#fff0d2', ruw: 0.95 });
    b.voeg(v.draai([[0.1, 0], [0.12, 0.28], [0.5, 0.32], [0.5, 0.38], [0, 0.38]], 14), { pos: [k * 11.3, 0, 2.1], laag: 'hout', kleur: '#9a5a36', kleur2: '#5a2f20' }); b.voeg(v.bol(0.13, 8, 6), { pos: [k * 11.3, 0.5, 2.1], kleur: '#ffd98a', gloei: 1.5 });
  }
  for (const [x, z] of [[-9.1, -5.7], [9.1, -5.7], [-7.7, 4.4], [7.7, 4.4], [-2.9, 5.5], [2.9, 5.5]]) { b.voeg(v.draai([[0.2, 0], [0.13, 0.1], [0.3, 0.3], [0.33, 0.36], [0, 0.3]], 10), { pos: [x, 0.02, z], ...GOUD }); b.voeg(v.kegel(0.13, 0.34, 7), { pos: [x, 0.5, z], kleur: '#ffb03a', gloei: 1.5, wind: 0.04 }); }
  // tuinpad met rozenperken vooraan (op een tablet in beeld)
  b.voeg(v.rooster(3, 4, (u, w) => [-1.7 + w * 3.4, -0.09, 11 - u * 5.6]), { laag: 'steen', maat: 1.3, kleur: '#c49a78', kleur2: '#6f5048', ruw: 0.85 });
  for (const k of [-1, 1]) for (let i = 0; i < 3; i++) s.struik(b, [k * (2.9 + i * 2.5), -0.05, 7.5 + (i % 2) * 0.5], 0.95, 20 + i + k, { bloem: ['#ff8fb8', '#ffd257', '#fefaf2'][i] });
  s.struik(b, [-13.2, 0, -2.4], 1, 3, { bloem: '#ff8fb8' }); s.struik(b, [13.2, 0, -1.6], 1.1, 5, { bloem: '#ffd257' }); s.struik(b, [-12.6, 0, 4.4], 0.9, 7, { bloem: '#b694ff' });
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(9), poppen = new Map(), hulp = new THREE.Object3D(), kl = new THREE.Color(), WIT = new THREE.Color('#ffffff');
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE); bouwHof(THREE, b, l);
  groep.add(b.mesh(), maakGrond(THREE, { kleur: '#3c7a4c', kleur2: '#6bab5c', y: -0.12, vlak: 15, zaad: 2 }), maakHorizon(THREE, 'bomen', { kleur: '#2c4f66', kleur2: '#47738a', straal: 70, hoogte: 11 }));
  const steen = new Bouwer(THREE).voeg(new THREE.PlaneGeometry(0.265, 0.265).rotateX(-PI / 2), { laag: 'ruis', kleur: '#ffffff', kleur2: '#c9c9c9', ruw: 0.35 }).geo();
  groep.add(strooi(THREE, steen, steentjes(), { schaduw: false }));
  // water in de fontein, bloemen in de borders, publiek, wenslampions
  const nat = new Bouwer(THREE).voeg(new THREE.CircleGeometry(1.6, 24).rotateX(-PI / 2), { pos: [BRON[0], 0.36, BRON[1]], laag: 'ruis', uv: [2, 2], relief: 1.5, kleur: '#1f8fb0', kleur2: '#9df0f0', ruw: 0.1, gloei: 0.15 }).voeg(new THREE.CircleGeometry(0.76, 18).rotateX(-PI / 2), { pos: [BRON[0], 1.2, BRON[1]], laag: 'ruis', uv: [1, 1], relief: 1.5, kleur: '#1f8fb0', kleur2: '#9df0f0', ruw: 0.1, gloei: 0.15 });
  groep.add(nat.mesh({ schaduw: false, stroom: 0.12 }));
  const bloemen = Array.from({ length: 84 }, (_, i) => { const k = i % 2 ? 1 : -1, voor = i % 3 === 0, zij = i % 3 === 1; return [voor ? k * (0.6 + r() * 8) : zij ? k * (9.6 + r() * 0.35) : k * (10 + r() * 3.4), -0.05, voor ? 5.55 + r() * 0.2 : zij ? -4.6 + r() * 8.8 : -5 + r() * 1.1, 1.3 + r() * 0.6, r() * 6, ['#ff8fb8', '#ffe08a', '#fefaf2', '#b694ff'][i % 4]]; });
  groep.add(strooi(THREE, bloem(THREE), bloemen, { dubbel: true, schaduw: false }));
  const gast = []; for (const k of [-1, 1]) for (let i = 0; i < 6; i++) gast.push([k * (10.6 + (i % 2) * 1.3), 0.18, -2 + floor(i / 2) * 1.7, 1 + r() * 0.3, -k * PI / 2 + (r() - 0.5) * 0.4]);
  for (const x of [-8.3, -7.2, -4.1, 4.2, 6.9, 7.9, 11.4, -11.4]) gast.push([x, 0.05, -8.7 + r() * 0.5, 1 + r() * 0.35, (r() - 0.5) * 0.5]);
  groep.add(maakPubliek(THREE, gast));
  const wens = strooi(THREE, new Bouwer(THREE).voeg(v.draai([[0.26, 0], [0.4, 0.35], [0.36, 0.8], [0.1, 1], [0, 1]], 10), { laag: 'stof', kleur: '#ffb45a', kleur2: '#ffe2a0', gloei: 1 }).geo(), Array.from({ length: 9 }, () => [0, -9, 0]), { schaduw: false });
  groep.add(wens);

  // de vier tegels: glanzend mozaïek met een crèmekleurig teken; wit krijgt per beeld de kleur en de helderheid
  const plaat = new Bouwer(THREE).voeg(v.blok(5.78, 0.3, 3.74, 0.1, 2), { pos: [0, -0.12, 0], laag: 'tegels', maat: 0.62, kleur: '#ffffff', kleur2: '#d6d6d6', ruw: 0.32, gloei: 0.1 });
  for (const k of [-1, 1]) { plaat.voeg(new THREE.BoxGeometry(5.3, 0.03, 0.09), { pos: [0, 0.035, k * 1.62], kleur: '#ffffff', kleur2: '#ffffff', gloei: 0.5, ruw: 0.3 }); plaat.voeg(new THREE.BoxGeometry(0.09, 0.03, 3.33), { pos: [k * 2.6, 0.035, 0], kleur: '#ffffff', gloei: 0.5, ruw: 0.3 }); }
  const platen = strooi(THREE, plaat.geo(), TEGELS.map(({ x, z }, k) => [x, 0, z, 1, 0, KLEUREN[k]]));
  const plat = TEGELS.map((_, k) => { const g = teken(THREE, new Bouwer(THREE), k, { kleur: '#ffffff', ruw: 0.35, gloei: 0.16 }).geo().rotateX(-PI / 2).scale(1.22, 0.3, 1.22); return strooi(THREE, g, [[TEGELS[k].x, 0.03, TEGELS[k].z, 1, 0, '#fff3da']], { schaduw: false }); });
  const zweef = TEGELS.map((_, k) => { const m = teken(THREE, teken(THREE, new Bouwer(THREE), k, { schaal: [1.16, 1.16, 0.7], pos: [0, 0, -0.1], kleur: '#fffaf0', gloei: 0.5, ruw: 0.4 }), k, { kleur: KLEUREN[k], gloei: 0.75, ruw: 0.25 }).mesh(); m.visible = false; return m; });
  const straal = new THREE.CylinderGeometry(1.12, 1, 1, 30, 1, true).translate(0, 0.5, 0), sk = new Float32Array(straal.attributes.position.count * 3); for (let i = 0; i < sk.length / 3; i++) sk.fill(straal.attributes.position.getY(i) > 0.5 ? 0 : 0.2, i * 3, i * 3 + 3); straal.setAttribute('color', new THREE.BufferAttribute(sk, 3));
  const bundel = new THREE.Mesh(straal, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); bundel.visible = false; bundel.renderOrder = 4;
  groep.add(platen, ...plat, ...zweef, bundel);

  // bordje per speler op het muurtje: kleur van de speler, een lampje per stap
  const bord = strooi(THREE, new Bouwer(THREE).voeg(v.blok(2.5, 0.72, 0.12, 0.06, 1), { laag: 'ruis', kleur: '#ffffff', kleur2: '#dddddd', ruw: 0.4, gloei: 0.1 }).voeg(new THREE.BoxGeometry(2.3, 0.52, 0.1), { pos: [0, 0, 0.03], laag: 'ruis', kleur: '#2a1f4a', kleur2: '#1c1436' }).geo().rotateX(-0.6), [0, 1, 2, 3].map((i) => [BORD(i), 0.62, -5.28, 1, 0, '#cccccc']));
  const MAX = 5, lampje = strooi(THREE, new Bouwer(THREE).voeg(v.bol(0.17, 10, 6), { schaal: [1, 1, 0.55], kleur: '#ffffff', gloei: 0.55, ruw: 0.3 }).geo().rotateX(-0.6), Array.from({ length: 4 * MAX }, () => [0, -9, 0, 1, 0, '#ffffff']), { schaduw: false });
  const parelGeo = new Bouwer(THREE).voeg(v.bol(0.12, 8, 5), { kleur: '#ffffff', gloei: 0.45, ruw: 0.3 }).geo(), fx = maakEffecten(THREE);
  groep.add(bord, lampje, fx.mesh);

  const zetPlek = (m, i, x, y, z, ry = 0) => { hulp.position.set(x, y, z); hulp.rotation.set(0, ry, 0); hulp.updateMatrix(); m.setMatrixAt(i, hulp.matrix); m.instanceMatrix.needsUpdate = true; };
  const verf = (m, i, kleur) => { m.setColorAt(i, kleur); m.instanceColor.needsUpdate = true; };
  function nieuwePop(q, i) {
    const houder = new THREE.Group(), figuur = maakFiguur(q.figuur, THREE), { kleur } = figuurInfo(q.figuur), ring = spelerRing(THREE, kleur);
    const parels = strooi(THREE, parelGeo, Array.from({ length: MAX }, () => [0, 0, 0, 1, 0, '#ffffff']), { schaduw: false });
    houder.add(figuur); houder.position.set(q.x, 0, q.z); groep.add(houder, ring, parels); verf(bord, i, kl.set(kleur));
    return { houder, figuur, ring, parels, kleur, stampT: q.stampT, sprong: -9, stap: q.stap, sleutel: '' };
  }
  const hoog = [0, 0, 0, 0], flits = [0, 0, 0, 0];
  let toon = -1, glim = 0, drup = 0, gejuicht = false;

  return {
    zet(staat) {
      const t = klok.tijd.value, voorbij = staat.t > 0 && klaar(staat), kijk = staat.fase === 'kijk', n = staat.reeks.length;
      TEGELS.forEach(({ x, z }, k) => {
        const aan = staat.toon === k; hoog[k] += ((aan ? 0.24 : 0) - hoog[k]) * 0.3; flits[k] *= 0.9;
        kl.set(KLEUREN[k]); if (aan) kl.lerp(WIT, 0.1).multiplyScalar(1.45); else kl.multiplyScalar((kijk && !voorbij ? 0.4 : 1) + flits[k] * 1.1);
        verf(platen, k, kl); zetPlek(platen, k, x, hoog[k], z);
        verf(plat[k], 0, kl.set('#fff3da').multiplyScalar(aan ? 1.5 : kijk && !voorbij ? 0.55 : 1.2)); zetPlek(plat[k], 0, x, 0.03 + hoog[k], z);
        const m = zweef[k]; m.visible = aan; if (aan) { m.position.set(x, 1.55 + sin(t * 4) * 0.1, z - 0.2); m.rotation.set(-0.55, sin(t * 2.5) * 0.25, 0); m.scale.setScalar(1.05 + sin(t * 8) * 0.04); }
      });
      if (staat.toon !== toon) {
        toon = staat.toon; bundel.visible = toon >= 0;
        if (bundel.visible) { const { x, z } = TEGELS[toon]; bundel.position.set(x, 0.1, z); bundel.scale.set(2.7, 2.4, 1.7); bundel.material.color.set(KLEUREN[toon]).lerp(WIT, 0.25); fx.spuit('vonk', x, 0.4, z, { n: 22, kleur: [KLEUREN[toon], '#fff3cf'], snel: 1.6, omhoog: 3, val: 1.5, duur: 1.1, maat: 0.34, spreid: 2.2 }); }
      }
      const beste = max(...staat.spelers.map((q) => q.score));
      staat.spelers.forEach((q, i) => {
        if (!poppen.has(q.id)) poppen.set(q.id, nieuwePop(q, i));
        const p = poppen.get(q.id), h = p.houder, dx = q.x - h.position.x, dz = q.z - h.position.z, op = hoog[max(0, tegelOnder(q.x, q.z))], af = q.stap >= n && !q.fout;
        if (q.stampT > p.stampT) {
          const k = max(0, tegelOnder(q.x, q.z)); p.sprong = t;
          if (q.fout) { fx.stof(q.x, 0, q.z, '#6a5a8c'); fx.spuit('ring', q.x, 0.1, q.z, { n: 1, kleur: '#4a3a6a', snel: 0, omhoog: 0, val: 0, duur: 0.6, maat: 2, spreid: 0 }); }
          else { flits[k] = 1; fx.sterren(q.x, 0.9, q.z, KLEUREN[k]); fx.spuit('ring', q.x, 0.1, q.z, { n: 1, kleur: '#fff3cf', snel: 0, omhoog: 0, val: 0, duur: 0.6, maat: 2.6, spreid: 0 }); if (af) fx.confetti(q.x, 1.2, q.z); }
        }
        p.stampT = q.stampT;
        const hup = (t - p.sprong) / 0.34;
        h.position.set(h.position.x + dx * 0.5, op + (hup < 1 ? sin(hup * PI) * 0.6 : 0), h.position.z + dz * 0.5);
        if (hypot(dx, dz) > 0.03) h.rotation.y = Math.atan2(dx, dz); else if (kijk || af) h.rotation.y *= 0.9;
        p.ring.position.set(h.position.x, op + 0.03, h.position.z);
        stand(p.figuur, voorbij ? (q.score === beste ? 'juich' : 'baal') : q.fout ? 'baal' : af ? 'juich' : '');
        // parels voor de voeten en lampjes op het bord: zo ver ben je
        for (let j = 0; j < MAX; j++) { const a = (j - (n - 1) / 2) * 0.42; zetPlek(p.parels, j, h.position.x + sin(a) * 1.02, op + 0.1, h.position.z + cos(a) * 1.02); }
        p.parels.count = n;
        const sleutel = `${staat.ronde}.${q.stap}.${q.fout}`;
        if (sleutel !== p.sleutel) {
          p.sleutel = sleutel;
          for (let j = 0; j < MAX; j++) {
            kl.set(j < q.stap ? '#ffc21a' : q.fout ? '#4a3a5a' : '#cfc4ff').multiplyScalar(j < q.stap ? 1.6 : q.fout ? 0.7 : 0.5);
            verf(p.parels, j, kl); verf(lampje, i * MAX + j, kl); zetPlek(lampje, i * MAX + j, BORD(i) + (j - (n - 1) / 2) * 0.43, j < n ? 0.67 : -9, -5.18);
          }
        }
      });
      if (voorbij && !gejuicht) { gejuicht = true; for (const q of staat.spelers) if (q.score === beste) fx.confetti(q.x, 1.4, q.z); }

      // omgeving: fontein, vuurvliegjes en wenslampions op de gedeelde klok
      if (t > drup) { drup = t + 0.07; fx.spuit('druppel', BRON[0], 1.55, BRON[1], { n: 2, kleur: ['#dffcff', '#8fe6f2'], snel: 1.1, omhoog: 3.1, val: 8, duur: 0.95, maat: 0.13, spreid: 0.05 }); }
      if (t > glim) { glim = t + 0.16; const k = Math.random() < 0.5 ? -1 : 1, ach = Math.random() < 0.4; fx.spuit('vonk', ach ? Math.random() * 20 - 10 : k * (9 + Math.random() * 4), 0.4 + Math.random(), ach ? -6.6 - Math.random() * 2 : -5 + Math.random() * 10, { n: 1, kleur: '#e8ff7a', snel: 0.5, omhoog: 0.5, val: 0, duur: 2.6, maat: 0.24 }); }
      for (let i = 0; i < 9; i++) { const f = (t * 0.022 + i * 0.37) % 1; zetPlek(wens, i, -24 + ((i * 11) % 48) + sin(t * 0.3 + i) * 1.2, 3 + f * 17, -19 - (i % 3) * 6, t * 0.2 + i); }
    },
    weg() { thema.weg(); ruimOp(groep); poppen.clear(); },
  };
}
