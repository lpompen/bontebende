// Wiebelvloer: een vlot slijt zolang je erop staat en stort dan in. Blijf als laatste droog.
import { Bouwer, glad, klok, maakEffecten, maakHorizon, maakPubliek, maakWater, ruis, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'wegvallendetegels', titel: 'Wiebelvloer', uitleg: 'Een vlot slijt zolang je erop staat. Blijf lopen en val niet in het water.', duurSec: 45 };

// Vlotten per aantal spelers [breed, diep]: minder spelers = kleinere vloer, zodat een ronde even lang blijft duren.
export const VELDEN = { 2: [5, 5], 3: [7, 5], 4: [8, 5] };
export const MAAT = 1.8;
export const GENADE = 1, VERZWAKT = 0.25, BIJNA = 0.55;
// Zoveel seconden staan houdt een vlot het; gaandeweg de ronde steeds korter, zodat de ronde vanzelf eindigt.
export const houvast = (t) => Math.max(2.4, 4.5 - (t - GENADE) * 0.08);
const SNEL = 4.5;
const veld = (n) => { const [kol, rij] = VELDEN[n]; return { kol, rij, X: (kol * MAAT) / 2, Z: (rij * MAAT) / 2 }; };

const klem = (v, a, b) => Math.min(b, Math.max(a, v));
export const tegelOnder = (x, z, n = 4) => { const { kol, rij, X, Z } = veld(n); return klem(Math.floor((z + Z) / MAAT), 0, rij - 1) * kol + klem(Math.floor((x + X) / MAAT), 0, kol - 1); };
export const midden = (i, n = 4) => { const { kol, X, Z } = veld(n); return { x: -X + MAAT * ((i % kol) + 0.5), z: -Z + MAAT * (Math.floor(i / kol) + 0.5) }; };

// Startvlotten, gespiegeld: twee tegenover elkaar, drie in een driehoek, vier in de hoeken.
function startTegels(n) {
  const { kol, rij } = veld(n), op = (k, r) => r * kol + k, links = 1, rechts = kol - 2;
  if (n === 2) return [op(links, Math.floor(rij / 2)), op(rechts, Math.floor(rij / 2))];
  if (n === 3) return [op(links, 1), op(rechts, 1), op(Math.floor(kol / 2), rij - 2)];
  return [op(links, 1), op(rechts, 1), op(links, rij - 2), op(rechts, rij - 2)];
}

// tegels[i] = slijtage: 0 = nieuw, vanaf VERZWAKT gebarsten, vanaf BIJNA rood, 1 = ingestort (komt niet terug).
export const start = (spelers) => {
  const n = spelers.length, { kol, rij } = veld(n), plek = startTegels(n);
  return {
    t: 0,
    tekst: 'Blijf in beweging!',
    tegels: new Array(kol * rij).fill(0),
    spelers: spelers.map((s, i) => ({ ...s, ...midden(plek[i], n), score: 0, uit: false, uitT: 0 })),
  };
};

export function stap(staat, invoer, dt) {
  const t = (staat.t += dt), g = staat.tegels, staan = [], n = staat.spelers.length, { X, Z } = veld(n);
  if (t > 2.5) staat.tekst = '';
  for (const s of staat.spelers) {
    if (s.uit) continue;
    const { x, y } = invoer[s.id], lang = Math.max(1, Math.hypot(x, y));
    s.x = klem(s.x + (x / lang) * SNEL * dt, -X + 0.01, X - 0.01);
    s.z = klem(s.z - (y / lang) * SNEL * dt, -Z + 0.01, Z - 0.01);
    s.score = Math.floor(t);
    staan.push([s, tegelOnder(s.x, s.z, n)]);
  }
  // Eerst iedereen laten slijten, dan pas kijken wie valt: de volgorde van de spelers doet er niet toe.
  if (t >= GENADE) for (const [, i] of staan) g[i] = Math.min(1, g[i] + dt / houvast(t));
  for (const [s, i] of staan) if (g[i] >= 1) { s.uit = true; s.uitT = t; }
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec || staat.spelers.filter((s) => !s.uit).length <= 1;

// Langst op de vloer gebleven wint; tegelijk gevallen of samen overgebleven is gelijkspel.
export function rangorde(staat) {
  const tijd = (s) => (s.uit ? s.uitT : Number.MAX_SAFE_INTEGER);
  const groep = new Map();
  for (const s of [...staat.spelers].sort((a, b) => tijd(b) - tijd(a))) groep.set(tijd(s), [...(groep.get(tijd(s)) ?? []), s.id]);
  return [...groep.values()];
}

const buren = (i, { kol, rij }) => [i % kol ? i - 1 : -1, i % kol < kol - 1 ? i + 1 : -1, i - kol, i + kol].filter((k) => k >= 0 && k < kol * rij);

// Blijft even op een heel vlot staan; daarna naar het beste vlot in de buurt, altijd van buur naar buur (nooit door een gat).
export function bot(staat, spelerId) {
  const s = staat.spelers.find((p) => p.id === spelerId), g = staat.tegels, stil = { x: 0, y: 0, actie: false };
  if (s.uit) return stil;
  const n = staat.spelers.length, maat = veld(n);
  const hier = tegelOnder(s.x, s.z, n), anderen = staat.spelers.filter((p) => p !== s && !p.uit).map((p) => tegelOnder(p.x, p.z, n));
  if (g[hier] < VERZWAKT && !anderen.includes(hier)) return stil;
  const pad = new Map([[hier, { stappen: 0, eerst: hier }]]);
  let doel = hier, beste = Infinity;
  for (const [i, p] of pad) { // een Map groeit mee tijdens het doorlopen: breedte eerst
    const m = midden(i, n), om = buren(i, maat);
    // slijtage telt het zwaarst; een vlot met veel hele buren houdt een uitweg open
    const w = g[i] * 6 + Math.hypot(m.x - s.x, m.z - s.z) * 0.5 - om.filter((k) => g[k] < BIJNA).length * 0.3 + (anderen.includes(i) ? 2 : 0);
    if (i !== hier && w < beste) { beste = w; doel = i; }
    for (const k of om) if (g[k] < 0.9 && !pad.has(k)) pad.set(k, { stappen: p.stappen + 1, eerst: p.stappen ? p.eerst : k });
  }
  const m = midden(pad.get(doel).eerst, n), dx = m.x - s.x, dz = m.z - s.z, d = Math.hypot(dx, dz);
  return d < 0.1 ? stil : { x: dx / d, y: -dz / d, actie: false };
}

// ---------------------------------------------------------------- beeld: vlotjes van planken in een mistig moeras
const WATER = -1.1, { sin, cos, PI, abs, hypot, atan2 } = Math;
const THEMA = {
  zenit: '#2c4a63', midden: '#6f9c9c', kim: '#f6cf92', zon: [-9, 9.5, 5], zonKleur: '#ffd28a', zonKracht: 3.2, gloed: [-0.45, 0.13, -1], gloedKleur: '#ffd88e',
  hemel: '#b9dcd8', bodem: '#3f5540', vulKracht: 0.5, rand: '#9fe8e0', randKracht: 1.5, mist: [17, 54], mistKleur: '#8fb3a6', wolk: 0.6, schaduw: 16,
};
// Modderbanken: [x, z, straal, hoogte boven het water]
const BANKEN = [[-7.6, -9.6, 3.1, 0.75], [7.4, -9.9, 3.1, 0.75], [0.3, -13.4, 3.6, 0.9], [-12.2, -3, 2.7, 0.8], [12.4, -3.2, 2.9, 0.8], [-12.6, 4.6, 2.5, 0.6], [12.2, 5.4, 2.2, 0.55], [-3, 9.6, 2.6, 0.5], [6.5, 10.2, 2.4, 0.5]];
// Wie gevallen is, zit op een reuzenblad achter de vloer verder te kijken. Een blad per speler.
const ZITBLAD = { 2: [[-1.8, -6.95], [1.8, -6.95]], 3: [[-3.6, -6.8], [0, -7], [3.6, -6.8]], 4: [[-5.4, -6.7], [-1.8, -6.95], [1.8, -6.95], [5.4, -6.7]] };

function bouwMoeras(THREE, b, l, r, { kol, rij, X, Z }) {
  const v = vormen(THREE), s = stukken(THREE), mos = new THREE.Color('#7fae45');
  BANKEN.forEach(([x, z, q, h], i) => {
    b.voeg(v.rooster(5, 22, (u, w) => { const a = w * 2 * PI, k = q * u * (1 + 0.34 * (ruis(cos(a) * 1.7 + i * 7, sin(a) * 1.7) - 0.5)); return [x + cos(a) * k, WATER - 0.4 + (h + 0.4) * (1 - u ** 3.5) + 0.1 * ruis(cos(a) * k * 1.4 + 9, sin(a) * k * 1.4), z + sin(a) * k]; }), {
      laag: 'mos', maat: 0.9, kleur: '#55803a', kleur2: '#93b94e', ruw: 0.95, tint: (k, p, n, _, k2) => { const t = glad(WATER + 0.4, WATER + 0.1, p.y); k.lerp(new THREE.Color('#4b3a28'), t); k2.lerp(new THREE.Color('#6d5638'), t); } });
    for (let j = 0; j < (i < 2 ? 2 : i < 7 ? 1 : 0); j++) { const a = j * 2.1 + i * 1.3, d = q * (0.9 + r() * 0.2); s.kei(b, [x + cos(a) * d, WATER - 0.12, z + sin(a) * d], 0.4 + r() * 0.5, i * 5 + j, { kleur: '#86897c', kleur2: '#55584f', mos: '#6f9c3e' }); }
  });
  // Moerasboom: vertakte wortels, kromme stam, mosbaarden aan de takken.
  function boom(x, z, m, zaad) {
    const k = toeval(zaad * 41), sx = (k() - 0.5) * 0.8, sz = -0.3 - k() * 0.4, schors = { laag: 'schors', maat: 1.1, kleur: '#8a6e52', kleur2: '#4a382a', ruw: 0.95, tint: (c, p, n, _, c2) => { const t = glad(0.1, 0.9, n.x * 0.7 - n.z * 0.3 + n.y * 0.5) * 0.8; c.lerp(mos, t); c2.lerp(mos, t * 0.6); } };
    b.voeg(v.slang([[0, -0.5, 0], [sx * 0.2, 1.1 * m, 0], [sx, 3.4 * m, sz * 0.5], [sx * 0.5, 6.4 * m, sz]], [0.62 * m, 0.42 * m, 0.38 * m, 0.24 * m], { nu: 11, nv: 10 }), { pos: [x, WATER + 0.3, z], ...schors });
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + k() * 0.5, d = (1.25 + k() * 0.5) * m, ca = cos(a), sa = sin(a); b.voeg(v.slang([[ca * 0.25 * m, 1.15 * m, sa * 0.25 * m], [ca * d * 0.55, 0.62 * m, sa * d * 0.55], [ca * d, -0.55, sa * d]], [0.2 * m, 0.15 * m, 0.07 * m], { nu: 4, nv: 6 }), { pos: [x, WATER + 0.35, z], ...schors }); }
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + k(), d = (i ? 1.5 : 0) * m, top = [x + sx * 0.6 + cos(a) * d, WATER + (6.3 + k() * 0.9) * m, z + sz + sin(a) * d];
      if (i) b.voeg(v.slang([[x + sx, WATER + 4.2 * m, z + sz * 0.6], [x + sx * 0.8 + cos(a) * d * 0.5, WATER + 5.5 * m, z + sz + sin(a) * d * 0.5], top], [0.17 * m, 0.11 * m, 0.05 * m], { nu: 4, nv: 5 }), schors);
      b.voeg(v.kei((1 + k() * 0.4) * m, zaad + i, 0, 10, 6), { pos: top, schaal: [1.25, 0.62, 1.15], laag: 'mos', maat: 0.9, kleur: '#4b7a38', kleur2: '#9bb850', ruw: 0.9, wind: 0.03, tint: (c, p, n) => c.multiplyScalar(0.65 + 0.35 * glad(-0.6, 0.6, n.y)) });
      for (let j = 0; j < 3; j++) l.voeg(v.blad((1.1 + k() * 1.3) * m, 0.26, { krul: 0.1, nu: 4, nv: 1 }), { pos: [top[0] + (k() - 0.5) * 1.5 * m, top[1] - 0.25, top[2] + (k() - 0.5) * 1.3 * m], richt: [0, -1, 0.04], laag: 'vezel', kleur: '#8fa666', kleur2: '#c4cf8f', ruw: 0.95, wind: (q) => q.y * 0.09 });
    }
  }
  // Ronde hut op een plankier met rieten dak en verlichte ramen.
  function hut(x, z, m, dak) {
    const y = WATER + 1.25, hout = (kleur) => ({ laag: 'hout', maat: 0.9, kleur, kleur2: '#6b4a2a', ruw: 0.85 });
    b.voeg(v.staaf(1.7 * m, 1.75 * m, 0.14, 22), { pos: [x, y - 0.07, z], ...hout('#c59a66') });
    b.voeg(v.ring(1.74 * m, 0.05, 22, 5), { pos: [x, y - 0.03, z], rot: [PI / 2, 0, 0], laag: 'stof', maat: 0.12, kleur: '#e5d5a8' });
    for (let i = 0; i < 9; i++) { const a = i / 9 * 2 * PI + 0.35, px = x + cos(a) * 1.6 * m, pz = z + sin(a) * 1.6 * m; b.voeg(v.staaf(0.07, 0.06, 1.7, 6), { pos: [px, y - 0.5, pz], laag: 'schors', maat: 0.8, kleur: '#8a6541', kleur2: '#4f3722' }); b.voeg(v.bol(0.085, 6, 4), { pos: [px, y + 0.37, pz], kleur: '#e7c27a', ruw: 0.5 }); }
    b.voeg(v.draai([[1.02 * m, 0], [1.1 * m, 0.45 * m], [1 * m, 1.05 * m]], 18), { pos: [x, y, z], laag: 'hout', uv: [6, 1, true], kleur: '#d8ab72', kleur2: '#8a5f38', ruw: 0.85 });
    for (const [a, b0] of [[-0.75, 0.2], [0.8, 0.2]]) { const q = [x + sin(a) * 1.07 * m, y + 0.58 * m, z + cos(a) * 1.07 * m]; b.voeg(v.bol(0.23 * m, 12, 8), { pos: q, rot: [0, a, 0], schaal: [1, 1, b0], kleur: '#ffd877', gloei: 1.5 }); b.voeg(v.ring(0.24 * m, 0.045, 14, 5), { pos: q, rot: [0, a, 0], kleur: '#7c5230', laag: 'hout' }); }
    b.voeg(v.blok(0.5 * m, 0.82 * m, 0.1, 0.05, 1), { pos: [x, y + 0.42 * m, z + 1.05 * m], laag: 'hout', uv: [1, 1, true], kleur: '#5f8f80', kleur2: '#35594f' });
    b.voeg(v.bol(0.04, 6, 4), { pos: [x + 0.15 * m, y + 0.42 * m, z + 1.13 * m], kleur: '#ffd15a', metaal: 0.7, ruw: 0.3 });
    for (const [r0, y0, h] of [[1.62, 0.78, 0.55], [1.15, 1.14, 0.55], [0.7, 1.5, 0.66]]) b.voeg(v.rooster(4, 30, (u, w) => { const a = w * 2 * PI, k = (r0 * (1 - u) + 0.1) * m * (1 + 0.035 * sin(a * 15 + r0 * 9)); return [cos(a) * k, (y0 + h * u ** 0.85 - (1 - u) * 0.07 * abs(sin(a * 7.5))) * m, sin(a) * k]; }, true), { pos: [x, y, z], laag: 'vezel', maat: 0.55, kleur: dak, kleur2: '#f0dc9a', ruw: 0.95, tint: (c, p, n, q) => c.multiplyScalar(0.72 + 0.28 * glad(y0 * m, (y0 + 0.35) * m, q.y)) });
    b.voeg(v.bol(0.1 * m, 8, 6), { pos: [x, y + 2.2 * m, z], kleur: '#ffd15a', metaal: 0.5, ruw: 0.3 });
  }
  hut(-7.6, -9.5, 1, '#c6a45a'); hut(7.4, -9.8, 1, '#b99a63'); hut(-12.3, -3.1, 0.82, '#c6a45a');
  boom(-10.6, -11.6, 1.05, 3); boom(10.6, -11.8, 1, 5); boom(1.2, -14.2, 1.1, 8); boom(13.9, -4.2, 0.95, 11); boom(-14.9, -4.4, 0.9, 14); boom(-4.6, -16, 0.85, 17);

  // hangbrug tussen de twee hutten
  const brug = (t) => [-5.9 + 11.6 * t, WATER + 1.2 - 0.9 * 4 * t * (1 - t) * 0.5, -9.5 - 0.3 * t];
  for (let i = 0; i < 30; i++) { const p = brug((i + 0.5) / 30); b.voeg(new THREE.BoxGeometry(0.31, 0.07, 1.05), { pos: p, rot: [(r() - 0.5) * 0.08, (r() - 0.5) * 0.08, Math.cos((i + 0.5) / 30 * PI) * -0.13], laag: 'vezel', maat: 0.7, kleur: ['#cda068', '#b98a55', '#d9b07a'][i % 3], kleur2: '#7c5632', ruw: 0.9 }); }
  for (const k of [-1, 1]) {
    for (const h of [0.05, 0.55]) b.voeg(v.slang([0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => { const p = brug(t); return [p[0], p[1] + h - (h > 0.1 ? 0.12 * 4 * t * (1 - t) : 0), p[2] + k * 0.55]; }), 0.035, { nu: 12, nv: 4 }), { laag: 'stof', maat: 0.1, kleur: '#eadbb0' });
    for (let i = 1; i < 10; i++) { const p = brug(i / 10); b.voeg(v.staaf(0.018, 0.018, 0.5, 4), { pos: [p[0], p[1] + 0.27, p[2] + k * 0.55], kleur: '#d8c896' }); }
  }
  // omgevallen boomstam met zwammen, en meerpalen met touw rond de vloer
  b.voeg(v.slang([[8.9, WATER + 0.16, 1.1], [10.6, WATER + 0.34, 1.7], [13.4, WATER + 0.5, 1.5]], [0.36, 0.42, 0.5], { nu: 8, nv: 12 }), { laag: 'schors', maat: 1, kleur: '#8a6e52', kleur2: '#4a382a', ruw: 0.95, tint: (c, p, n, _, c2) => { const t = glad(0.35, 0.8, n.y); c.lerp(mos, t); c2.lerp(mos, t * 0.7); } });
  b.voeg(v.staaf(0.36, 0.36, 0.02, 14), { pos: [8.885, WATER + 0.16, 1.1], rot: [0, 0, PI / 2], kleur: '#e3bd84', laag: 'ruis', kleur2: '#b98a55' });
  const rx = X + 0.42, rz = Z + 0.42, palen = [], nx = Math.round(kol * 0.75), nz = Math.round(rij * 0.8);
  for (let i = 0; i <= nx; i++) for (const k of [-1, 1]) palen.push([-rx + i * 2 * rx / nx, k * rz]);
  for (let i = 1; i < nz; i++) for (const k of [-1, 1]) palen.push([k * rx, -rz + i * 2 * rz / nz]);
  for (const [x, z] of palen) {
    b.voeg(v.staaf(0.15, 0.13, 1.5, 9), { pos: [x, WATER + 0.55, z], rot: [(r() - 0.5) * 0.08, r() * 3, (r() - 0.5) * 0.08], laag: 'schors', maat: 0.8, kleur: '#a27a4e', kleur2: '#5b3f26', ruw: 0.95, tint: (c, p) => { if (p.y < WATER + 0.3) c.lerp(mos, 0.6); } });
    b.voeg(v.staaf(0.135, 0.11, 0.06, 9), { pos: [x, WATER + 1.33, z], kleur: '#f0d09a', laag: 'ruis', kleur2: '#c99a62' });
    b.voeg(v.ring(0.15, 0.04, 9, 4), { pos: [x, WATER + 1.08, z], rot: [PI / 2, 0, 0], laag: 'stof', maat: 0.1, kleur: '#f1e3ba' });
  }
  const touw = (a, c) => b.voeg(v.slang([a, [(a[0] + c[0]) / 2, a[1] - 0.22, (a[2] + c[2]) / 2], c], 0.035, { nu: 5, nv: 4 }), { laag: 'stof', maat: 0.1, kleur: '#f1e3ba' });
  for (const k of [-1, 1]) { for (let i = 0; i < nx; i++) touw([-rx + i * 2 * rx / nx, WATER + 1.08, k * rz], [-rx + (i + 1) * 2 * rx / nx, WATER + 1.08, k * rz]); for (let i = 0; i < nz; i++) touw([k * rx, WATER + 1.08, -rz + i * 2 * rz / nz], [k * rx, WATER + 1.08, -rz + (i + 1) * 2 * rz / nz]); }
  // reuzenpaddenstoelen: daar staat publiek op
  for (const [x, z, h, q, kl] of [[11.3, -2.6, 0.95, 1.05, '#8f79c9'], [13.1, -1.6, 0.6, 0.9, '#5f9fb5'], [10.6, -5, 0.55, 0.8, '#b488c4'], [-10.9, 4.1, 0.55, 0.85, '#8f79c9'], [-12.8, 5.4, 0.9, 1, '#5f9fb5']]) {
    b.voeg(v.slang([[0, -0.3, 0], [0.05, h * 0.5, 0], [0, h, 0]], [0.3 * q, 0.2 * q, 0.24 * q], { nu: 5, nv: 9 }), { pos: [x, WATER + 0.45, z], laag: 'vezel', maat: 0.5, kleur: '#f3e8cf', kleur2: '#c9b894' });
    b.voeg(v.draai([[0.15, 0], [0.8, -0.07], [1, 0.03], [0.93, 0.2], [0.6, 0.36], [0, 0.42]].map(([a, c]) => [a * q, c * q]), 22), { pos: [x, WATER + 0.45 + h, z], laag: 'ruis', maat: 0.9, kleur: kl, kleur2: '#e0d2f0', ruw: 0.5 });
    for (let i = 0; i < 8; i++) { const a = i * 2.4, d = (0.35 + (i % 3) * 0.2) * q; b.voeg(v.bol((0.07 + (i % 2) * 0.04) * q, 7, 3), { pos: [x + cos(a) * d, WATER + 0.45 + h + (0.43 - 0.36 * (d / q) ** 2.4) * q, z + sin(a) * d], schaal: [1, 0.45, 1], kleur: '#fdf3dc', gloei: 0.15 }); }
  }
  for (const [x, z] of [[-9.4, -6.6], [9.3, -6.9], [-9.6, 2.4], [9.7, 3.4]]) s.lantaarn(b, [x, WATER - 0.1, z], 2, '#ffe08a');
  s.struik(b, [-9.9, WATER + 0.55, -8.6], 0.9, 3, { bloem: '#ffe27a' }); s.struik(b, [10, WATER + 0.5, -8.4], 0.9, 6, { bloem: '#e9b8ff' }); s.struik(b, [-13.4, WATER + 0.5, 3.6], 1, 9, { bloem: '#fff0c4' }); s.struik(b, [12.9, WATER + 0.4, 5], 1, 12, { bloem: '#ffe27a' });
}

// Vlotje van vier planken op twee balken, bijeengehouden met touw. Wit: de kleur komt per tegel.
function bouwTegel(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  const P = [[-0.19, -0.15], [-0.19, -0.035], [-0.15, 0], [0.15, 0], [0.19, -0.035], [0.19, -0.15]], hout = { laag: 'hout', maat: 1.6, relief: 1, kleur: '#ffffff', kleur2: '#b8946a', ruw: 0.8 };   // doorsnede van een plank met afgeronde randen
  [1.62, 1.55, 1.64, 1.57].forEach((lang, i) => {
    const pos = [[0, 0.02, -0.01, 0][i], 0, -0.6 + i * 0.4];
    b.voeg(v.rooster(1, 5, (u, w) => { const [z, y] = P[Math.round(w * 5)]; return [(0.5 - u) * lang, y, z]; }), { pos, ...hout }).voeg(new THREE.BoxGeometry(lang - 0.01, 0.13, 0.34), { pos: [pos[0], -0.08, pos[2]], ...hout });
  });
  for (const x of [-0.5, 0.5]) {
    b.voeg(new THREE.BoxGeometry(0.16, 0.14, 1.6), { pos: [x, -0.22, 0], laag: 'schors', maat: 0.7, kleur: '#7d5735', kleur2: '#4d331d' });
    for (const d of [-0.045, 0.045]) b.voeg(v.staaf(0.036, 0.036, 1.58, 4), { pos: [x + d, 0.005, 0], rot: [PI / 2, 0, 0], laag: 'stof', maat: 0.09, kleur: '#fbf0cc', kleur2: '#d9c48e' });
  }
  for (const [x, z, q, zd] of [[-0.74, -0.7, 0.16, 2], [0.76, 0.66, 0.14, 5], [0.7, -0.76, 0.1, 9]]) b.voeg(v.kei(q, zd, 0, 6, 3), { pos: [x, -0.05, z], schaal: [1.2, 0.5, 1], laag: 'mos', maat: 0.25, kleur: '#6d9c3c', kleur2: '#b3d160' });
  return b.geo();
}
// Gloeiende barst die over de tegel groeit vlak voor hij valt.
function bouwBarst(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE), r = toeval(6);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + r() * 0.4, lang = 0.55 + r() * 0.18, knik = [0, 1, 2, 3, 4].map((j) => (j ? (r() - 0.5) * 0.22 : 0));
    for (const [dik, y, q] of [[0.2, 0.046, { kleur: '#ffa21f', gloei: 1.2 }], [0.085, 0.052, { kleur: '#3a0d08' }]]) b.voeg(v.rooster(4, 1, (u, w) => { const k = (w - 0.5) * dik * (1 - u * 0.85) + knik[Math.round(u * 4)]; return [cos(a) * u * lang - sin(a) * k, y, sin(a) * u * lang + cos(a) * k]; }), q);
  }
  return b.geo();
}
function bouwRiet(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE), top = new THREE.Color('#c9cf74');
  for (let i = 0; i < 9; i++) { const a = i * 2.4, h = 0.9 + (i % 4) * 0.24; b.voeg(v.blad(h, 0.1, { krul: 0.28, nu: 4, nv: 1 }), { pos: [cos(a) * 0.2, 0, sin(a) * 0.2], rot: [0.12, a, 0], laag: 'vezel', kleur: '#5d8a3c', kleur2: '#8fb04e', wind: (q) => q.y * q.y * 0.07, tint: (c, p) => c.lerp(top, glad(0.5, 1.5, p.y) * 0.7) }); }
  for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.17, h = 1.25 + i * 0.16; b.voeg(v.staaf(0.018, 0.014, h, 4), { pos: [x, h / 2, 0.05 * i], kleur: '#7f9a4a', wind: (q) => (q.y + h / 2) ** 2 * 0.07 }); b.voeg(v.romp([[-0.16, 0.02, 0.02], [-0.13, 0.06, 0.06], [0.13, 0.055, 0.055], [0.17, 0.01, 0.01]], { nu: 4, nv: 7 }), { pos: [x, h - 0.04, 0.05 * i], laag: 'vezel', maat: 0.12, kleur: '#8a5730', kleur2: '#5c361b', wind: h * h * 0.07 }); }
  return b.geo();
}
function bouwLelie(THREE, groot = false) {
  const v = vormen(THREE), b = new Bouwer(THREE), rood = new THREE.Color('#8a5a4a');
  b.voeg(v.rooster(3, groot ? 30 : 18, (u, w) => { const a = 0.22 + w * (2 * PI - 0.44), k = u * 0.5; return [cos(a) * k, u > 0.9 ? 0.05 : 0.012 * sin(a * 9) * u, -sin(a) * k]; }), { laag: 'blad', uv: [5, 1, true], kleur: '#6fa843', kleur2: '#b5d873', ruw: 0.4, tint: (c, p) => { if (hypot(p.x, p.z) > 0.48) c.lerp(rood, 0.7); } });
  if (!groot) { for (let i = 0; i < 12; i++) b.voeg(v.blad(0.25, 0.13, { krul: 0.35, nu: 3, nv: 2 }), { pos: [-0.14, 0.02, 0.06], rot: [i < 8 ? 0.95 : 0.4, i * 0.8, 0, 'YXZ'], kleur: i % 2 ? '#ffe3f2' : '#f6a9d2', ruw: 0.6, gloei: 0.1 }); b.voeg(v.bol(0.045, 7, 5), { pos: [-0.14, 0.07, 0.06], kleur: '#ffb92e', gloei: 0.3 }); }
  return b.geo();
}
function bouwKikker(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE), huid = { laag: 'stippen', maat: 0.3, kleur: '#9acb4a', kleur2: '#5f9a34', ruw: 0.35 };
  b.voeg(v.bol(0.19, 10, 7), { pos: [0, 0.15, 0], schaal: [1, 0.75, 1.15], ...huid, tint: (c, p, n, _, c2) => { if (n.y < -0.1) { c.set('#f3edc0'); c2.set('#f3edc0'); } } });
  for (const k of [-1, 1]) {
    b.voeg(v.bol(0.065, 8, 6), { pos: [k * 0.1, 0.3, 0.1], kleur: '#fdf3b8', ruw: 0.2 }); b.voeg(v.bol(0.036, 6, 5), { pos: [k * 0.105, 0.315, 0.145], kleur: '#1c1a24', ruw: 0.15 });
    b.voeg(v.bol(0.1, 8, 6), { pos: [k * 0.18, 0.09, -0.08], schaal: [0.7, 0.8, 1.3], ...huid }); b.voeg(v.bol(0.055, 6, 4), { pos: [k * 0.17, 0.02, 0.15], schaal: [1, 0.4, 1.5], kleur: '#d7e57a' });
  }
  return b.geo();
}
function bouwLibel(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.slang([[0, 0, 0.16], [0, 0.02, 0.02], [0, 0, -0.45]], [0.05, 0.045, 0.014], { nu: 6, nv: 6 }), { laag: 'strepen', maat: 0.12, kleur: '#2fb5c9', kleur2: '#1d5f86', ruw: 0.25, metaal: 0.3 }); b.voeg(v.bol(0.07, 8, 6), { pos: [0, 0.01, 0.19], kleur: '#3ddfb0', ruw: 0.15 });
  for (const k of [-1, 1]) for (const d of [0.25, -0.2]) b.voeg(v.blad(0.5, 0.13, { krul: 0.05, nu: 3, nv: 1 }), { pos: [0, 0.04, 0.03], richt: [k, 0.12, d], kleur: '#e6fbff', gloei: 0.2, ruw: 0.15 });
  return b.geo();
}
// Platte mistslierten vlak boven het water, aan de randen van het beeld.
function maakSlierten(THREE, plekken) {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTijd: klok.tijd, uK: { value: new THREE.Color('#d6e8dc') } },
    vertexShader: 'varying vec2 vU; varying float vZ; uniform float uTijd; void main() { vU = uv * 2. - 1.; vec4 p = instanceMatrix * vec4(position, 1.); vZ = instanceMatrix[3].x; p.x += sin(uTijd * .15 + vZ) * 1.2; gl_Position = projectionMatrix * modelViewMatrix * p; }',
    fragmentShader: `varying vec2 vU; varying float vZ; uniform float uTijd; uniform vec3 uK;
void main() { float x = vU.x * 3. + vZ, g = .55 + .25 * sin(x * 1.7 + uTijd * .2 + vU.y * 2.) + .2 * sin(x * 3.1 - uTijd * .13 - vU.y * 3.); gl_FragColor = vec4(uK, smoothstep(1., .1, length(vU)) * g * .85);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }), plekken.length), o = new THREE.Object3D();
  plekken.forEach(([x, y, z, b, d], i) => { o.position.set(x, y, z); o.scale.set(b, 1, d); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.frustumCulled = false; m.renderOrder = 2; return m;
}

// De vloer wordt pas bij de eerste zet gebouwd: dan is bekend hoe groot hij moet zijn. Het thema staat er meteen.
export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA);
  let binnen = null;
  return {
    zet(staat) { (binnen ??= bouwBeeld(THREE, scene, staat.spelers.length)).zet(staat); },
    weg() { thema.weg(); binnen?.weg(); },
  };
}

function bouwBeeld(THREE, scene, aantal) {
  const maat = veld(aantal), { kol, rij } = maat, zitblad = ZITBLAD[aantal];
  const groep = new THREE.Group(), v = vormen(THREE), r = toeval(12), poppen = new Map(), o = new THREE.Object3D(), kleur = new THREE.Color(), rood = new THREE.Color('#ff4a33'), grauw = new THREE.Color('#7d6e66');
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE), fx = maakEffecten(THREE);
  bouwMoeras(THREE, b, l, r, maat);
  groep.add(maakWater(THREE, { diep: '#12352f', ondiep: '#467a55', schuim: '#9db583', y: WATER, oevers: [...BANKEN.map(([x, z, q]) => [x, z, q * 0.97]), ...zitblad.map(([x, z]) => [x, z, 0.85])] }),
    maakHorizon(THREE, 'bomen', { kleur: '#4e7a5a', kleur2: '#7fa070', straal: 52, hoogte: 7, y: WATER, zaad: 3 }), b.mesh(), l.mesh({ dubbel: true }), fx.mesh);

  // palen onder de tegels: die blijven staan, zodat je een gat als gat ziet
  const plek = Array.from({ length: kol * rij }, (_, i) => midden(i, aantal)), paal = new Bouwer(THREE);
  paal.voeg(v.staaf(0.17, 0.15, 1.5, 8), { pos: [0, -1.1, 0], laag: 'schors', maat: 0.8, kleur: '#6f5236', kleur2: '#3f2c1b', ruw: 1 }).voeg(v.ring(0.17, 0.05, 7, 3), { pos: [0, -0.55, 0], rot: [PI / 2, 0, 0], laag: 'stof', maat: 0.1, kleur: '#b8a778' });
  const VLOER = ['#f7cf8f', '#e0a660'], tint = (i) => VLOER[((i % kol) + Math.floor(i / kol)) % 2];
  const tegels = strooi(THREE, bouwTegel(THREE), plek.map((p, i) => [p.x, 0, p.z, 1, 0, tint(i)])), barsten = strooi(THREE, bouwBarst(THREE), plek.map(() => [0, -9, 0, 0]), { schaduw: false, dubbel: true });
  const palen = strooi(THREE, paal.geo(), plek.map((p) => [p.x, 0, p.z]), { schaduw: false });
  groep.add(palen, tegels, barsten);

  // groen, dieren en publiek
  const riet = [[-9.3, -4.6], [-10, -5.4], [-8.9, -5.7], [9.2, -4.9], [9.9, -5.7], [-4.3, -8.4], [-3.4, -12.2], [3.9, -12], [2.9, -8.6], [-9.2, 4.9], [-10.3, 2.4], [-9.5, 6], [9.5, 5.2], [10.4, 4], [14.4, 1], [-13.9, 1.2], [-5.4, 7.6], [4.4, 8.6], [-10.9, -7], [11, -7.6], [13.9, 3], [-14.4, 6.5]];
  const lelies = [[-8.7, -1, 1], [-9.4, -0.1, 0.8], [-8.6, 0.9, 0.65], [8.7, -1.5, 0.9], [9.3, -0.4, 0.7], [-6.5, 5.9, 1.1], [-5.3, 6.3, 0.8], [3.4, 6, 1.1], [4.6, 6.4, 0.75], [-1.2, 6.1, 0.7], [7.6, 5.9, 0.8], [-3.7, -8, 0.7], [3.7, -8.1, 0.8], [0.1, -8.5, 0.9], [9.5, 2.1, 0.8], [6.3, 7.4, 1]];
  const kikkerBlad = [0, 3, 5, 7, 13], kikkers = strooi(THREE, bouwKikker(THREE), kikkerBlad.map(() => [0, 0, 0])), libellen = strooi(THREE, bouwLibel(THREE), [0, 1, 2, 3, 4].map(() => [0, 0, 0]), { dubbel: true });
  const vlieg = strooi(THREE, new Bouwer(THREE).voeg(v.bol(0.075, 6, 4), { kleur: '#e2f23a', gloei: 1.5 }).geo(), Array.from({ length: 34 }, () => [0, 0, 0]), { schaduw: false });
  const drijver = (x, z, i) => WATER + 0.05 + sin(klok.tijd.value * 1.1 + i * 1.7) * 0.025;
  const bladeren = strooi(THREE, bouwLelie(THREE), lelies.map(([x, z, m], i) => [x, WATER + 0.05, z, m * 1.15, i * 1.9]), { dubbel: true, schaduw: false });
  const zit = strooi(THREE, bouwLelie(THREE, true), zitblad.map(([x, z], i) => [x, WATER + 0.1, z, 2.05, 2.2 + i * 0.5]), { dubbel: true });
  const kijk = (x, z) => atan2(-x, -z), brugY = (x) => { const t = (x + 5.9) / 11.6; return WATER + 1.24 - 1.8 * t * (1 - t); };
  groep.add(strooi(THREE, bouwRiet(THREE), riet.map(([x, z], i) => [x, WATER - 0.1, z, 0.85 + r() * 0.35, i * 1.3]), { dubbel: true }), bladeren, zit, kikkers, libellen, vlieg,
    maakPubliek(THREE, [...[-4.4, -2.9, -1.3, 0.3, 2.1, 3.9].map((x) => [x, brugY(x), -9.65 + r() * 0.2, 1 + r() * 0.2, kijk(x, -9.6) * 0.5]), [-6.4, WATER + 1.25, -8.5, 1.05, 0.5], [-8.8, WATER + 1.25, -8.5, 1, 0.6], [6.3, WATER + 1.25, -8.7, 1, -0.4], [8.6, WATER + 1.25, -8.8, 1.1, -0.6], [-11.2, WATER + 1.25, -2.3, 1, 1.2],
      [11, WATER + 1.82, -2.4, 1, -1.2], [11.7, WATER + 1.8, -2.7, 0.9, -1.2], [13, WATER + 1.4, -1.5, 1, -1.3], [10.6, WATER + 1.3, -4.9, 1, -0.9], [-10.9, WATER + 1.33, 4.1, 1, 1.7], [10, WATER + 0.7, 1.55, 0.95, -1.5], [11.2, WATER + 0.82, 1.6, 1.05, -1.5], [12.3, WATER + 0.9, 1.55, 0.95, -1.5]]),
    maakSlierten(THREE, [[-10.5, -0.7, -7.3, 9, 2.4], [10.5, -0.7, -7.6, 9, 2.4], [0, -0.6, -11.3, 15, 2.6], [-13.2, -0.7, 1.4, 6, 2.6], [13.3, -0.7, -0.2, 6, 2.4], [1, -0.8, 8, 12, 2], [-16, 0.2, -13, 14, 4], [16, 0.2, -13.5, 14, 4]]));

  const zetPlek = (m, i, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true; };
  const sinds = new Array(kol * rij).fill(null), nat = new Array(kol * rij).fill(false);   // moment van instorten, al geplonsd
  let gloei = 0, gejuicht = false;

  // Drie standen in één oogopslag: heel hout, vergrijsd met barsten, rood en wiebelend.
  function zetTegel(i, w, t) {
    const p = plek[i], dwars = (i % kol + Math.floor(i / kol)) % 2 ? PI / 2 : 0;
    if (w >= 1) {
      if (sinds[i] === null) { sinds[i] = t; fx.spuit('snipper', p.x, 0, p.z, { n: 7, kleur: ['#e9b877', '#a87443', '#6d9c3c'], snel: 1.8, omhoog: 3, val: 9, duur: 0.7, maat: 0.2, spreid: 0.6 }); }
      const na = t - sinds[i], y = na < 0.28 ? -14 * na * na : WATER - (na - 0.28) * 1.1;   // vallen, plons, langzaam zinken
      zetPlek(palen, i, p.x, -0.42 * glad(0, 0.3, na), p.z);   // de paal veert mee omlaag, zodat hij nooit door de tegel steekt
      zetPlek(tegels, i, p.x, y, p.z, na * 0.9, dwars, na * (i % 2 ? 0.7 : -0.7), na < 1 ? 1 : 0); zetPlek(barsten, i, 0, -9, 0, 0, 0, 0, 0);
      if (!nat[i] && na > 0.26) { nat[i] = true; fx.spuit('druppel', p.x, WATER + 0.1, p.z, { n: 14, kleur: ['#eef7cf', '#a8cf95'], snel: 2, omhoog: 4.4, val: 11, duur: 0.8, maat: 0.17, spreid: 0.6 }); fx.spuit('ring', p.x, WATER + 0.06, p.z, { n: 1, kleur: '#eef7cf', snel: 0, omhoog: 0, val: 0, duur: 1.2, maat: 2, spreid: 0 }); }
      return;
    }
    sinds[i] = null; nat[i] = false;
    const zwak = w >= VERZWAKT, d = w >= BIJNA ? (w - BIJNA) / (1 - BIJNA) : 0, op = w >= BIJNA;
    const a = op ? 0.035 + d * 0.07 : 0, rx = sin(t * 38 + i) * a, rz = sin(t * 31 + i * 2) * a, y = op ? -0.06 - d * 0.06 : zwak ? -0.03 : 0;
    zetPlek(palen, i, p.x, 0, p.z);
    zetPlek(tegels, i, p.x, y, p.z, rx, dwars, rz);
    tegels.setColorAt(i, op ? kleur.set(tint(i)).lerp(rood, 0.8 + d * 0.2) : zwak ? kleur.set(tint(i)).lerp(grauw, 0.55) : kleur.set(tint(i)));
    zetPlek(barsten, i, p.x, zwak ? y : -9, p.z, dwars ? rz : rx, 0, dwars ? -rx : rz, op ? 0.9 + d * 0.15 : zwak ? 0.65 : 0);
    barsten.setColorAt(i, kleur.set(op ? '#ffffff' : '#6a5444'));   // verzwakt: doffe barsten, nog niet gloeiend
  }
  function nieuwePop(s) {
    const houder = new THREE.Group(), figuur = maakFiguur(s.figuur, THREE), ring = spelerRing(THREE, figuurInfo(s.figuur).kleur);
    houder.add(figuur, ring); houder.position.set(s.x, 0, s.z); groep.add(houder);
    return { houder, figuur, ring, uit: s.uit, nat: s.uit };
  }

  return {
    zet(staat) {
      const t = staat.t, k = klok.tijd.value, voorbij = t > 0 && klaar(staat);
      staat.tegels.forEach((w, i) => zetTegel(i, w, t)); tegels.instanceColor.needsUpdate = barsten.instanceColor.needsUpdate = true;
      staat.spelers.forEach((s, i) => {
        if (!poppen.has(s.id)) poppen.set(s.id, nieuwePop(s));
        const p = poppen.get(s.id), h = p.houder, na = s.uit ? t - s.uitT : 0, zitten = s.uit && (na > 1.15 || voorbij && na > 0.6);
        if (!s.uit) {
          const dx = s.x - h.position.x, dz = s.z - h.position.z; h.position.set(h.position.x + dx * 0.5, 0, h.position.z + dz * 0.5);
          if (hypot(dx, dz) > 0.02) { const d = atan2(dx, dz) - h.rotation.y; h.rotation.y += atan2(sin(d), cos(d)) * 0.4; }
          stand(p.figuur, voorbij ? 'juich' : '');
        } else if (zitten) {
          const [x, z] = zitblad[i]; if (!p.zit) { p.zit = true; fx.spuit('druppel', x, WATER + 0.3, z, { n: 14, kleur: ['#eef7cf', '#a8cf95'], snel: 1.6, omhoog: 3.4, val: 9, duur: 0.8, maat: 0.16, spreid: 0.5 }); }
          h.position.set(x, WATER + 0.16 + sin(k * 1.1 + i) * 0.03, z); h.rotation.set(0, atan2(-x, -z) * 0.6, 0); stand(p.figuur, 'baal');
        } else {
          h.position.y = 1.2 * na - 11 * na * na; stand(p.figuur, 'val');
          if (!p.nat && h.position.y < WATER + 0.2) { p.nat = true; fx.plons(h.position.x, WATER, h.position.z, '#eef7cf'); }
        }
        p.ring.visible = !s.uit; p.figuur.visible = !s.uit || zitten || na < 0.55;
      });
      if (voorbij && !gejuicht) { gejuicht = true; for (const s of staat.spelers) if (!s.uit) fx.confetti(s.x, 1.4, s.z); }
      // omgeving op de gedeelde klok
      if (k > gloei) { gloei = k + 0.12; const a = Math.random() * 2 * PI, x = cos(a) * (9 + Math.random() * 4), z = sin(a) * 7.5 - 2; fx.spuit('vonk', x, -0.6 + Math.random(), z, { n: 1, kleur: ['#c9e81e', '#ffc21e'], snel: 0.3, omhoog: 0.5, val: 0, duur: 2.6, maat: 0.5 }); }
      for (let i = 0; i < 34; i++) { const a = i * 2.4 + sin(k * 0.17 + i) * 0.35, q = 8.8 + (i % 7) * 0.75; zetPlek(vlieg, i, cos(a) * q * 1.08, -0.2 + (i % 5) * 0.3 + sin(k * 0.9 + i * 2) * 0.35, sin(a) * q * 0.82 - 1.6, 0, 0, 0, 0.35 + 0.65 * abs(sin(k * 1.3 + i * 1.9))); }
      for (let i = 0; i < 5; i++) { const a = k * (0.35 + i * 0.05) + i * 2.3, x = [-9.5, 9.8, 0, -4, 6][i] + cos(a) * 2.2, z = [-1, -2, -8.3, 6.2, 6.4][i] + sin(a * 2) * 0.9; zetPlek(libellen, i, x, 0.35 + sin(k * 1.6 + i) * 0.25, z, 0, atan2(-sin(a) * 2.2, cos(a * 2) * 1.8), sin(k * 45 + i) * 0.16, 1.15); }
      kikkerBlad.forEach((n, i) => { const [x, z] = lelies[n], f = (k * 0.45 + i * 0.37) % 1, hup = f < 0.18 ? sin(f / 0.18 * PI) : 0; zetPlek(kikkers, i, x + 0.1, WATER + 0.08 + hup * 0.5, z, -hup * 0.25, atan2(-x, -z) + sin(k * 0.2 + i) * 0.5, 0, 1.15 + 0.03 * sin(k * 5 + i)); });
      lelies.forEach(([x, z, m], i) => zetPlek(bladeren, i, x, drijver(x, z, i), z, sin(k * 0.9 + i) * 0.03, i * 1.9, cos(k * 0.8 + i) * 0.03, m * 1.15));
    },
    weg() { ruimOp(groep); poppen.clear(); },
  };
}
