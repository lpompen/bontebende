// Kroonjacht: wie de kroon draagt krijgt elke seconde een punt en loopt iets langzamer; tik de drager aan en hij is van jou.
// De knop is een korte sprint. Wie na 45 s de meeste punten heeft wint. Twee, drie of vier spelers.
import { Bouwer, klok, maakEffecten, maakGrond, maakHorizon, maakPubliek, mix, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'kroonjacht', titel: 'Kroonjacht', uitleg: 'Draag de kroon zo lang mogelijk. Tik de drager aan en hij is van jou!', duurSec: 45 };

// VEILIG: zo lang is de nieuwe drager niet aan te tikken. TERUG: zo lang kan wie hem kwijtraakte hem niet terugpakken.
const LOOP = 5, DRAGER = LOOP * 0.85, SPRINT = 1.7, SPRINTDUUR = 0.4, KOEL = 3, RAAK = 1.15, PAK = 0.8, VEILIG = 1, TERUG = 2, VLUCHT = 0.6, LIJF = 0.45;
const MAXX = 7.4, MAXZ = 4.4;

// Opstellingen [x, z, straal] voor twee en vier spelers, gespiegeld in x en z: elke startplek ziet hetzelfde.
const OPSTELLINGEN = [
  [[-3.3, -1.7, 0.6], [3.3, -1.7, 0.6], [-3.3, 1.7, 0.6], [3.3, 1.7, 0.6]],
  [[-3.5, 0, 0.9], [3.5, 0, 0.9], [0, -2.7, 0.6], [0, 2.7, 0.6]],
  [[-2.4, 0, 0.65], [2.4, 0, 0.65], [-5.3, -1.6, 0.55], [5.3, -1.6, 0.55], [-5.3, 1.6, 0.55], [5.3, 1.6, 0.55]],
];
const HOEK = [[-5.6, -3.2], [5.6, -3.2], [-5.6, 3.2], [5.6, 3.2]];
// Met twee: twee gespiegelde hoeken.
const PAREN = [[0, 3], [1, 2], [0, 1], [2, 3]];
// Met drie: een gelijkzijdige driehoek rond de kroon, met drie obstakels ertussenin [ring, straal].
const DRIE = [[2.4, 0.6], [2.7, 0.75], [3, 0.55]];
const ringPunt = (straal, graden) => [Math.cos(graden * Math.PI / 180) * straal, Math.sin(graden * Math.PI / 180) * straal];

const klem = (v, m) => Math.max(-m, Math.min(m, v));
const afstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const schud = (rij) => rij.map((p) => [Math.random(), p]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);

// Binnen het veld en buiten de obstakels.
function duwUit(p, obstakels) {
  p.x = klem(p.x, MAXX); p.z = klem(p.z, MAXZ);
  for (const [x, z, r] of obstakels) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), min = r + LIJF;
    if (d < min) { p.x = x + (d ? dx / d : 1) * min; p.z = z + (d ? dz / d : 0) * min; }
  }
}

function opstelling(aantal, soort) {
  if (aantal === 3) {
    const kant = Math.random() < 0.5 ? 1 : -1, [ring, r] = DRIE[soort];
    return {
      plekken: [-90, 30, 150].map((g) => ringPunt(4.2, g)).map(([x, z]) => [x, z * kant]),
      obstakels: [-30, 90, 210].map((g) => ringPunt(ring, g)).map(([x, z]) => [x, z * kant, r]),
    };
  }
  const plekken = aantal === 2 ? PAREN[Math.floor(Math.random() * PAREN.length)].map((i) => HOEK[i]) : HOEK;
  return { plekken, obstakels: OPSTELLINGEN[soort].map((o) => [...o]) };
}

export function start(spelers) {
  const soort = Math.floor(Math.random() * OPSTELLINGEN.length), { plekken, obstakels } = opstelling(spelers.length, soort), door = schud(plekken);
  return {
    t: 0, drager: null, veilig: 0, wisselT: 0, tekst: '', tekstT: 0, soort, obstakels,
    kroon: { x: 0, z: 0, vx: 0, vz: 0, vlucht: 0 },
    spelers: spelers.map((s, i) => {
      const [x, z] = door[i];
      return {
        ...s, x, z, kijk: Math.atan2(-x, -z), score: 0, tijd: 0, geraakt: 0, blok: 0, koel: 0, sprint: 0, vorige: false,
        handig: Math.random(), reactie: 0.15 + Math.random() * 0.6,   // alleen voor de computer
      };
    }),
  };
}

// De kroon komt van de drager (of van de grond) en stuitert een willekeurige kant op.
function stuiter(staat, van) {
  const a = Math.random() * 2 * Math.PI, doel = { x: van.x + Math.cos(a) * 2.4, z: van.z + Math.sin(a) * 2.4 };
  if (Math.abs(doel.x) > MAXX) doel.x = 2 * van.x - doel.x;
  if (Math.abs(doel.z) > MAXZ) doel.z = 2 * van.z - doel.z;
  if (doel.z > 3) doel.x = klem(doel.x, 5.5);   // niet onder het stuurvlak of de knop blijven liggen
  duwUit(doel, staat.obstakels);
  Object.assign(staat.kroon, { vx: van.x, vz: van.z, x: doel.x, z: doel.z, vlucht: VLUCHT });
  staat.drager = null;
  staat.veilig = 0;
  staat.wisselT = staat.t;
  zeg(staat, 'De kroon stuitert weg!');
}
const zeg = (staat, tekst) => { staat.tekst = tekst; staat.tekstT = 1.4; };
function kwijt(s) { s.geraakt++; s.blok = TERUG; }
function krijg(staat, s) {
  staat.drager = s.id;
  staat.veilig = VEILIG;
  staat.wisselT = staat.t;
  zeg(staat, `${s.naam} heeft de kroon!`);
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  staat.veilig = Math.max(0, staat.veilig - dt);
  staat.tekstT = Math.max(0, staat.tekstT - dt);
  if (!staat.tekstT) staat.tekst = '';
  const k = staat.kroon;
  k.vlucht = Math.max(0, k.vlucht - dt);

  // eerst iedereen bewegen, dan pas kijken wie wat raakt: de volgorde geeft niemand voordeel
  for (const s of staat.spelers) {
    const { x, y, actie } = invoer[s.id], n = Math.max(1, Math.hypot(x, y));
    s.blok = Math.max(0, s.blok - dt);
    s.koel = Math.max(0, s.koel - dt);
    s.sprint = Math.max(0, s.sprint - dt);
    if (x || y) s.kijk = Math.atan2(x, -y);
    if (actie && !s.vorige && !s.koel) { s.sprint = SPRINTDUUR; s.koel = KOEL; }
    s.vorige = actie;
    let dx = x / n, dz = -y / n, v = s.id === staat.drager ? DRAGER : LOOP;
    if (s.sprint) {
      v *= SPRINT;
      const l = Math.hypot(dx, dz);
      if (l < 0.2) { dx = Math.sin(s.kijk); dz = Math.cos(s.kijk); } else { dx /= l; dz /= l; }
    }
    s.x += dx * v * dt;
    s.z += dz * v * dt;
    duwUit(s, staat.obstakels);
  }

  const drager = staat.spelers.find((s) => s.id === staat.drager);
  if (drager) {
    k.x = drager.x; k.z = drager.z;
    drager.tijd += dt;
    drager.score = Math.floor(drager.tijd + 1e-6);
    const tikkers = staat.veilig ? [] : staat.spelers.filter((s) => s !== drager && !s.blok && afstand(s, drager) <= RAAK);
    if (tikkers.length) {
      kwijt(drager);
      if (tikkers.length === 1) krijg(staat, tikkers[0]);
      else stuiter(staat, drager);
    }
  } else if (!k.vlucht) {
    const bij = staat.spelers.filter((s) => !s.blok && afstand(s, k) <= PAK);
    if (bij.length === 1) krijg(staat, bij[0]);
    else if (bij.length) stuiter(staat, k);
  }
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec - 1e-6;

export function rangorde(staat) {
  const scores = [...new Set(staat.spelers.map((s) => s.score))].sort((a, b) => b - a);
  return scores.map((n) => staat.spelers.filter((s) => s.score === n).map((s) => s.id));
}

// ---------------------------------------------------------------- computer
// Richting om een obstakel heen: staat er iets vlak voor je, dan er langs.
function omweg(s, dx, dz, obstakels) {
  for (const [x, z, r] of obstakels) {
    const ox = x - s.x, oz = z - s.z, voor = ox * dx + oz * dz, zij = dx * oz - dz * ox;
    if (voor > 0 && voor < r + 1.4 && Math.abs(zij) < r + LIJF) {
      const kant = zij > 0 ? 1 : -1;
      return [dx * 0.3 + dz * kant, dz * 0.3 - dx * kant];
    }
  }
  return [dx, dz];
}

// De drager kiest de veiligste van zestien kanten: ver van de jagers, niet tegen een muur of obstakel.
function vlucht(staat, s, jagers) {
  let beste = [0, 0], top = -Infinity;
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * 2 * Math.PI, dx = Math.cos(a), dz = Math.sin(a);
    let waarde = 0;
    for (const ver of [1, 2.4]) {
      const p = { x: s.x + dx * ver, z: s.z + dz * ver }, q = { x: p.x, z: p.z };
      duwUit(q, staat.obstakels);
      const dichtst = Math.min(...jagers.map((j) => afstand(p, j) + (j.blok ? 3 : 0)));
      waarde += Math.min(dichtst, 6) - afstand(p, q) * 4 - Math.max(0, Math.abs(p.x) - 5.5) * 0.5 - Math.max(0, Math.abs(p.z) - 3) * 0.6;
    }
    waarde += (dx * Math.sin(s.kijk) + dz * Math.cos(s.kijk)) * (0.3 + s.handig * 0.5);
    if (waarde > top) { top = waarde; beste = [dx, dz]; }
  }
  return beste;
}

export function bot(staat, spelerId) {
  const s = staat.spelers.find((p) => p.id === spelerId), h = staat.spelers.find((p) => p.id === staat.drager), stil = { x: 0, y: 0, actie: false };
  if (staat.t < s.reactie) return stil;
  let dx, dz, sprint = false;
  if (s === h) {
    const jagers = staat.spelers.filter((p) => p !== s);
    [dx, dz] = vlucht(staat, s, jagers);
    sprint = staat.veilig < 0.2 && jagers.some((j) => !j.blok && afstand(s, j) < 1.4 + s.handig * 0.8);
  } else if (!h) {
    const d = afstand(s, staat.kroon);
    dx = staat.kroon.x - s.x; dz = staat.kroon.z - s.z;
    sprint = !s.blok && d > 1.5 && d < 2 + s.handig * 2;
  } else {
    if (staat.t - staat.wisselT < s.reactie * 0.6) return stil;
    // dichtste jager gaat erop af, de tweede snijdt af, de derde houdt de zijkant: geen kluitje
    const rij = staat.spelers.filter((p) => p !== h).sort((a, b) => (a.blok > 0) - (b.blok > 0) || afstand(a, h) - afstand(b, h));
    const nr = rij.indexOf(s), d = afstand(s, h), vx = Math.sin(h.kijk), vz = Math.cos(h.kijk);
    let x = h.x + vx * s.handig * Math.min(d, 2) * 0.6, z = h.z + vz * s.handig * Math.min(d, 2) * 0.6;
    if (nr > 0 && (d > 1.4 || s.blok)) {
      const zij = (rij[0].x - h.x) * vz - (rij[0].z - h.z) * vx > 0 ? -1 : 1;   // de kant waar de eerste niet is
      x = h.x + (nr === 1 ? vx * 3 : vz * zij * 3);
      z = h.z + (nr === 1 ? vz * 3 : -vx * zij * 3);
    }
    const p = { x, z };
    duwUit(p, staat.obstakels);
    dx = p.x - s.x; dz = p.z - s.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    for (const q of rij) {
      const a = afstand(s, q);
      if (q !== s && a < 2.6 && d > 1.4) { dx += (s.x - q.x) / (a || 1) * (2.6 - a) * 0.8; dz += (s.z - q.z) / (a || 1) * (2.6 - a) * 0.8; }
    }
    sprint = !s.blok && staat.veilig < 0.15 && d > RAAK && d < 1.6 + s.handig * 1.4;
  }
  const l = Math.hypot(dx, dz) || 1;
  [dx, dz] = omweg(s, dx / l, dz / l, staat.obstakels);
  const n = Math.max(1, Math.hypot(dx, dz));
  return { x: dx / n, y: -dz / n, actie: sprint && !s.koel && !s.vorige };
}

// ---------------------------------------------------------------- beeld: toernooi op de binnenplaats van een kasteel
const { sin, cos, PI, atan2, max, floor, round } = Math;
const THEMA = {
  zenit: '#3a78c9', midden: '#8fc0ea', kim: '#ffe3b8', zon: [-8, 12, 7], zonKleur: '#ffe2ad', zonKracht: 2.9, gloed: [-0.6, 0.3, -1], gloedKleur: '#ffd28a',
  hemel: '#e8f0ff', bodem: '#8a7458', vulKracht: 0.75, rand: '#bcd8ff', randKracht: 1.1, mist: [34, 120], mistKleur: '#e8d3b4', wolk: 0.6, sterren: 0, schaduw: 13,
};
const STEEN = { laag: 'steen', maat: 1.4, kleur: '#b9ac97', kleur2: '#8d8274', ruw: 0.95 };
const VAANS = ['#d8475a', '#2f7fc1', '#f0b23a', '#4d9a5c'];

function bouwPlein(THREE, b, r) {
  const v = vormen(THREE);
  // plaveisel met een loper in ringen rond de plek van de kroon
  b.voeg(new THREE.BoxGeometry(16.4, 0.5, 10.4), { pos: [0, -0.25, 0], laag: 'tegels', maat: 2.2, relief: 0.5, kleur: '#e4d6b8', kleur2: '#cbbb9a', ruw: 0.9, tint: (k, p, n) => { if (n.y < 0.5) k.multiplyScalar(0.6); } });
  for (const [r0, r1, kleur, y] of [[1.05, 1.3, '#b0475a', 0.012], [1.3, 1.45, '#e9b94a', 0.013], [2.7, 2.85, '#b9a888', 0.011]])
    b.voeg(new THREE.RingGeometry(r0, r1, 48).rotateX(-PI / 2), { pos: [0, y, 0], laag: 'stof', kleur, ruw: 0.9 });
  for (let i = 0; i < 8; i++) b.voeg(new THREE.CircleGeometry(0.34, 3).rotateX(-PI / 2), { pos: [cos(i * PI / 4) * 1.75, 0.012, sin(i * PI / 4) * 1.75], rot: [0, -i * PI / 4, 0], kleur: i % 2 ? '#c99f63' : '#b0475a', ruw: 0.9 });
  // rand van losse hardstenen met paaltjes op de hoeken
  for (let i = 0; i < 24; i++) for (const z of [-5.4, 5.4]) b.voeg(v.blok(0.66, 0.24 + r() * 0.06, 0.42, 0.08, 1), { pos: [-7.93 + i * 0.69, 0.02, z], ...STEEN });
  for (let i = 0; i < 15; i++) for (const x of [-8.4, 8.4]) b.voeg(v.blok(0.42, 0.24 + r() * 0.06, 0.66, 0.08, 1), { pos: [x, 0.02, -4.86 + i * 0.694], ...STEEN });
  for (const x of [-8.4, 8.4]) for (const z of [-5.4, 5.4]) {
    b.voeg(v.blok(0.6, 0.7, 0.6, 0.1, 1), { pos: [x, 0.3, z], ...STEEN }); b.voeg(v.bol(0.22, 12, 9), { pos: [x, 0.84, z], kleur: '#e9b94a', metaal: 0.7, ruw: 0.3 });
  }
  b.voeg(new THREE.BoxGeometry(18.4, 0.5, 12.2), { pos: [0, -0.55, 0], ...STEEN, maat: 2.4 });
}

function bouwKasteel(THREE, b, l, r) {
  const v = vormen(THREE), s = stukken(THREE);
  // achtermuur met kantelen en poort, laag genoeg om op een telefoon te zien
  for (const x of [-9, -3, 3, 9]) b.voeg(v.blok(6, 1.5, 0.9, 0.06, 1), { pos: [x, 0.35, -8.6], ...STEEN, maat: 2 });
  for (let x = -11.6; x <= 11.7; x += 1.16) b.voeg(v.blok(0.6, 0.45, 0.95, 0.05, 1), { pos: [x, 1.3, -8.6], ...STEEN });
  b.voeg(new THREE.CircleGeometry(0.9, 20, 0, PI), { pos: [0, -0.1, -8.13], laag: 'hout', maat: 0.8, kleur: '#7a5233', kleur2: '#4b2f1c', ruw: 0.9 });
  b.voeg(v.ring(0.95, 0.12, 20, 6), { pos: [0, -0.1, -8.12], ...STEEN });
  for (const [x, z, m] of [[-13, -9, 1], [13, -9, 1], [-6, -17, 1.35], [6, -17, 1.35], [-15.5, 2, 0.8]]) {   // torens
    b.voeg(v.staaf(1.45 * m, 1.3 * m, 3.4 * m, 18), { pos: [x, 1.7 * m - 0.4, z], ...STEEN, maat: 2 });
    b.voeg(v.staaf(1.6 * m, 1.6 * m, 0.35, 18), { pos: [x, 3.4 * m - 0.4, z], ...STEEN });
    b.voeg(v.kegel(1.75 * m, 2.2 * m, 18), { pos: [x, 4.5 * m - 0.25, z], laag: 'tegels', maat: 0.9, kleur: '#b5505a', kleur2: '#8c3a48', ruw: 0.7 });
    s.vlag(b, l, [x, 5.5 * m - 0.3, z], 1.3, VAANS[(x > 0) + (z < -10) * 2]);
    for (let i = -1; i <= 1; i++) b.voeg(new THREE.BoxGeometry(0.22, 0.5, 0.2), { pos: [x + i * 0.65 * m, 2.1 * m, z + 1.38 * m], kleur: '#3b2f3e' });
  }
  // banieren aan de muur en wimpels erboven
  for (let i = 0; i < 6; i++) {
    const x = [-9.6, -6.4, -3.2, 3.2, 6.4, 9.6][i];
    l.voeg(v.rooster(5, 4, (u, w) => [(w - 0.5) * 0.9, -u * 1.25 - (u === 1 ? 0.25 - Math.abs(w - 0.5) * 0.5 : 0), 0]), { pos: [x, 1.05, -8.08], laag: 'strepen', maat: 0.45, kleur: VAANS[i % 4], kleur2: '#fff1d6', ruw: 0.85, wind: (q) => -q.y * 0.05 });
    b.voeg(v.staaf(0.04, 0.04, 1.05, 6), { pos: [x, 1.07, -8.06], rot: [0, 0, PI / 2], kleur: '#e9b94a', metaal: 0.7, ruw: 0.3 });
  }
  for (const [a, c] of [[-13, -6.5], [-6.5, 0], [0, 6.5], [6.5, 13]]) s.slinger(b, l, [a, 2.5, -9.2], [c, 2.5, -9.2], { n: 11, door: 0.55, maat: 0.4, kleuren: VAANS });
  // toernooitenten opzij
  for (const [x, z, k, m] of [[-11.4, -4.6, '#d8475a', 1.1], [11.5, -4.2, '#2f7fc1', 1.15], [-12.2, 2.4, '#4d9a5c', 0.95], [12.4, 2.8, '#f0b23a', 1]]) {
    b.voeg(v.draai([[1.25, 0], [1.2, 1.15], [1.3, 1.2]].map(([a, c]) => [a * m, c * m]), 20), { pos: [x, -0.15, z], laag: 'strepen', uv: [8, 1, true], kleur: k, kleur2: '#fff1d6', ruw: 0.85 });
    b.voeg(v.draai([[1.5, 1.1], [0.7, 1.75], [0.08, 2.4], [0, 2.4]].map(([a, c]) => [a * m, c * m]), 20), { pos: [x, -0.15, z], laag: 'strepen', uv: [8, 1, true], kleur: k, kleur2: '#fff1d6', ruw: 0.85 });
    b.voeg(new THREE.CircleGeometry(0.5 * m, 14, 0, PI), { pos: [x, -0.1, z + 1.27 * m], schaal: [1, 1.7, 1], kleur: '#4a2f36', ruw: 0.9 });
    s.vlag(b, l, [x, 2.2 * m - 0.15, z], 0.8, k);
  }
  // tribune links en rechts voor het publiek, hooibalen, tonnen, lansenrek, struiken
  for (const x of [-10.2, 10.2]) for (let i = 0; i < 2; i++) b.voeg(v.blok(0.8, 0.35 + i * 0.35, 4, 0.05, 1), { pos: [x + Math.sign(x) * i * 0.8, -0.15 + (0.35 + i * 0.35) / 2, -0.4], laag: 'hout', maat: 1, kleur: '#b98752', kleur2: '#7a5233', ruw: 0.85 });
  for (const [x, z, a] of [[-9.6, 4.6, 0.3], [-10.4, 5.3, -0.4], [9.7, 4.9, -0.2], [-4.4, -6.8, 0.1], [5, -6.9, -0.3], [4.2, -7.2, 0.5]]) {
    b.voeg(v.blok(1.15, 0.6, 0.7, 0.18, 2), { pos: [x, 0.14, z], rot: [0, a, 0], laag: 'vezel', maat: 0.7, kleur: '#e8c568', kleur2: '#b8913f', ruw: 1 });
    for (const k of [-0.3, 0.3]) b.voeg(new THREE.BoxGeometry(0.07, 0.63, 0.73), { pos: [x + cos(a) * k, 0.14, z - sin(a) * k], rot: [0, a, 0], kleur: '#8a5a34' });
  }
  for (const [x, z, m] of [[-2.4, -7.3, 1.1], [-1.9, -6.7, 0.9], [10.6, 5.6, 1.2], [9.8, 6.2, 0.9], [-9.4, -6.6, 1]]) s.ton(b, [x, -0.15, z], m);
  for (let i = 0; i < 7; i++) b.voeg(v.staaf(0.045, 0.035, 2.1, 6), { pos: [8.9 + i * 0.28, 0.75, -6.7], rot: [-0.25, 0, (i - 3) * 0.04], laag: 'strepen', uv: [1, 5], kleur: VAANS[i % 4], kleur2: '#fff1d6' });
  b.voeg(new THREE.BoxGeometry(2.1, 0.12, 0.12), { pos: [9.74, 0.65, -6.75], laag: 'hout', kleur: '#6e4a2c' });
  for (let i = 0; i < 16; i++) s.struik(b, [(i % 2 ? 1 : -1) * (9.4 + r() * 5), -0.2, -7.6 + r() * 15], 0.7 + r() * 0.6, i + 3, { bloem: i % 3 ? '' : '#ffd1e0' });
  for (const [x, z] of [[-8.9, -5.9], [8.9, -5.9], [-8.9, 5.9], [8.9, 5.9]]) s.lantaarn(b, [x, -0.2, z], 1.3);
  for (const [x, z] of [[-17, -12], [17, -11], [-19, -2], [19, 4], [0, -22], [-11, -20], [12, -21]]) s.boom(b, [x, -0.3, z], 1.5, round(x + z * 3) + 90);
}

// Drie soorten obstakels, zo breed als hun straal: pilaar met vuurschaal, tonnen met waterput, strobaal met schild.
function bouwObstakels(THREE, b, obstakels, soort) {
  const v = vormen(THREE), s = stukken(THREE);
  obstakels.forEach(([x, z, r], i) => {
    const m = r / 0.6;
    if (soort === 0) {
      b.voeg(v.staaf(r, r * 0.92, 0.25, 20), { pos: [x, 0.12, z], ...STEEN });
      b.voeg(v.staaf(r * 0.68, r * 0.62, 0.95, 16), { pos: [x, 0.7, z], ...STEEN, maat: 0.9 });
      b.voeg(v.draai([[0.2, 0], [0.55, 0.22], [0.58, 0.32], [0.45, 0.28], [0, 0.26]].map(([a, c]) => [a * m, c]), 18), { pos: [x, 1.15, z], kleur: '#4a4f5a', metaal: 0.7, ruw: 0.4 });
      for (let j = 0; j < 4; j++) b.voeg(v.kegel(0.11, 0.38 + (j % 2) * 0.16, 7), { pos: [x + cos(j * 1.7) * 0.16, 1.6, z + sin(j * 1.7) * 0.16], kleur: j % 2 ? '#ffd23f' : '#ff8a2a', gloei: 1.6, wind: 0.05 });
    } else if (soort === 1 && i < 2) {
      for (let j = 0; j < 3; j++) s.ton(b, [x + cos(j * 2.1) * r * 0.5, 0, z + sin(j * 2.1) * r * 0.5], r * 1.35);
      s.ton(b, [x, 0.7 * r * 1.35, z], r * 1.1);
    } else if (soort === 1) {
      b.voeg(v.draai([[r, 0], [r, 0.55], [r * 0.95, 0.65], [r * 0.7, 0.65], [r * 0.7, 0.3]], 20), { pos: [x, 0, z], ...STEEN, maat: 0.8 });
      b.voeg(new THREE.CircleGeometry(r * 0.72, 18).rotateX(-PI / 2), { pos: [x, 0.42, z], kleur: '#2f7fc1', ruw: 0.1 });
      for (const k of [-1, 1]) b.voeg(v.staaf(0.06, 0.06, 1.2, 8), { pos: [x + k * r * 0.85, 0.75, z], laag: 'hout', kleur: '#7a5233' });
      b.voeg(v.staaf(0.06, 0.06, r * 1.9, 8), { pos: [x, 1.35, z], rot: [0, 0, PI / 2], laag: 'hout', kleur: '#7a5233' });
    } else {
      b.voeg(v.staaf(r, r * 0.95, 0.6, 20), { pos: [x, 0.3, z], laag: 'vezel', maat: 0.7, kleur: '#e8c568', kleur2: '#b8913f', ruw: 1 });
      for (const y of [0.16, 0.44]) b.voeg(v.ring(r * 0.99, 0.03, 24, 5), { pos: [x, y, z], rot: [PI / 2, 0, 0], kleur: '#8a5a34' });
      b.voeg(v.staaf(0.07, 0.07, 0.8, 8), { pos: [x, 0.95, z], laag: 'hout', kleur: '#7a5233' });
      b.voeg(v.draai([[0, -0.07], [0.34, -0.03], [0.34, 0.03], [0, 0.07]], 20), { pos: [x, 1.25, z], rot: [PI / 2, 0, 0], kleur: VAANS[i % 4], ruw: 0.4 });
      b.voeg(v.bol(0.1, 9, 7), { pos: [x, 1.25, z + 0.07], kleur: '#e9b94a', metaal: 0.8, ruw: 0.25 });
    }
  });
}

function bouwKroon(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE), goud = { kleur: '#ffc93c', metaal: 0.75, ruw: 0.2, gloei: 0.35 };
  b.voeg(v.draai([[0.42, 0], [0.47, 0.05], [0.45, 0.27], [0.5, 0.33], [0.43, 0.33], [0.39, 0.05], [0.42, 0]], 28), goud);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * 2 * PI, x = cos(a) * 0.45, z = sin(a) * 0.45;
    b.voeg(v.kegel(0.13, 0.36, 4), { pos: [x, 0.48, z], rot: [0, -a, 0], ...goud });
    b.voeg(v.bol(0.07, 8, 6), { pos: [x, 0.7, z], kleur: '#fff6d8', gloei: 0.8 });
    b.voeg(new THREE.OctahedronGeometry(0.085, 0), { pos: [cos(a) * 0.49, 0.17, sin(a) * 0.49], kleur: i % 2 ? '#e8334f' : '#2fa8e0', ruw: 0.1, gloei: 0.6 });
  }
  b.voeg(v.bol(0.36, 16, 8), { pos: [0, 0.14, 0], schaal: [1, 0.7, 1], laag: 'stof', kleur: '#a8243f', ruw: 0.9 });
  return b.mesh();
}

const STIPPEN = 7;   // zoveel bolletjes vult de sprint weer op

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(57), poppen = new Map(), o = new THREE.Object3D(), kleur = new THREE.Color();
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE), fx = maakEffecten(THREE, 520);
  bouwPlein(THREE, b, r); bouwKasteel(THREE, b, l, r);
  groep.add(b.mesh(), l.mesh({ dubbel: true }), fx.mesh);
  groep.add(maakGrond(THREE, { y: -0.75, vlak: 16, kleur: '#6fa84a', kleur2: '#a4cc62', zaad: 4 }), maakHorizon(THREE, 'heuvels', { y: -0.8, hoogte: 11, zaad: 6 }));
  const publiek = [];
  for (const x of [-10.2, 10.2]) for (let i = 0; i < 14; i++) { const rij = i % 2, px = x + Math.sign(x) * rij * 0.8, pz = -2.2 + floor(i / 2) * 0.6; publiek.push([px, 0.2 + rij * 0.35, pz, 1.1, atan2(-px, -pz)]); }
  for (let i = 0; i < 12; i++) publiek.push([-10.5 + i * 1.9 + (i > 5 ? 0.2 : 0), 1.1, -9.25, 1.2, 0]);
  groep.add(maakPubliek(THREE, publiek));

  const kroon = bouwKroon(THREE);
  // lichtzuil boven de kroon: altijd te zien, ook achter een obstakel
  const zuil = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 3.2, 14, 1, true).translate(0, 1.6, 0), new THREE.MeshBasicMaterial({ color: '#ffd75a', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
  const goudring = new Bouwer(THREE).voeg(new THREE.RingGeometry(0.86, 1.02, 40).rotateX(-PI / 2), { pos: [0, 0.035, 0], kleur: '#ffc12e', gloei: 0.9 });
  for (let i = 0; i < 8; i++) goudring.voeg(v.kegel(0.13, 0.28, 4), { pos: [cos(i * PI / 4) * 1.12, 0.05, sin(i * PI / 4) * 1.12], richt: [cos(i * PI / 4), 0, sin(i * PI / 4)], kleur: '#ffc12e', gloei: 0.9 });
  const ring = goudring.mesh({ schaduw: false });
  // onaantastbaar: schildjes die om de drager draaien
  const sb = new Bouwer(THREE);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * 2 * PI, pos = [cos(a) * 0.95, 0.75, sin(a) * 0.95], rot = [0, PI / 2 - a, 0];
    sb.voeg(v.blok(0.42, 0.4, 0.08, 0.04, 1), { pos, rot, kleur: '#eef6ff', gloei: 0.7 }); sb.voeg(v.kegel(0.25, 0.25, 4), { pos: [pos[0], 0.43, pos[2]], rot: [PI, PI / 4 - a, 0], schaal: [1.2, 1, 0.25], kleur: '#eef6ff', gloei: 0.7 });
  }
  const schild = sb.mesh({ schaduw: false });
  // mag even niet terugpakken: een kruis boven het hoofd
  const kruisGeo = new Bouwer(THREE);
  for (const k of [-1, 1]) kruisGeo.voeg(v.blok(0.72, 0.16, 0.14, 0.05, 1), { rot: [0, 0, k * PI / 4], kleur: '#ff3048', gloei: 0.8 });
  const kruis = strooi(THREE, kruisGeo.geo(), HOEK.map(() => [0, -5, 0, 0]), { schaduw: false });
  // sprintmeter: een boog bolletjes voor elke speler, vol = klaar
  const stip = strooi(THREE, new Bouwer(THREE).voeg(v.bol(0.085, 7, 5), { kleur: '#ffffff', gloei: 0.5 }).geo(), Array.from({ length: HOEK.length * STIPPEN }, () => [0, -5, 0, 0, 0, '#ffffff']), { schaduw: false });
  groep.add(kroon, zuil, ring, schild, kruis, stip);

  const zetPlek = (m, i, x, y, z, s = 1) => { o.position.set(x, y, z); o.rotation.set(0, 0, 0); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true; };
  let obstakels = false, drager, vluchtig = 0, punten = null, gejuicht = false;

  return {
    zet(staat) {
      const t = staat.t, k = klok.tijd.value, voorbij = t > 0 && klaar(staat), top = max(...staat.spelers.map((s) => s.score));
      if (!obstakels) {
        obstakels = true;
        const ob = new Bouwer(THREE); bouwObstakels(THREE, ob, staat.obstakels, staat.soort); groep.add(ob.mesh());
      }
      kruis.count = staat.spelers.length; stip.count = staat.spelers.length * STIPPEN;
      staat.spelers.forEach((s, i) => {
        if (!poppen.has(s.id)) {
          const houder = new THREE.Group(), figuur = maakFiguur(s.figuur, THREE);
          houder.add(figuur, spelerRing(THREE, figuurInfo(s.figuur).kleur)); houder.position.set(s.x, 0, s.z); houder.rotation.y = s.kijk; groep.add(houder);
          poppen.set(s.id, { houder, figuur, geraakt: s.geraakt, baal: -9, sprint: false });
        }
        const p = poppen.get(s.id), h = p.houder;
        h.position.x += (s.x - h.position.x) * 0.45; h.position.z += (s.z - h.position.z) * 0.45;
        const d = s.kijk - h.rotation.y; h.rotation.y += atan2(sin(d), cos(d)) * 0.3;
        if (s.geraakt > p.geraakt) p.baal = k;
        p.geraakt = s.geraakt;
        stand(p.figuur, voorbij ? (s.score === top ? 'juich' : 'baal') : s.sprint ? 'duw' : k - p.baal < 1.2 ? 'baal' : '');
        const x = h.position.x, z = h.position.z;
        if (s.sprint && !p.sprint) fx.stof(x, 0, z, '#f3e6c8');
        if (s.sprint) fx.spuit('wolk', x, 0.3, z, { n: 1, kleur: '#fff3da', snel: 0.3, omhoog: 0.3, val: 0, duur: 0.4, maat: 0.55 });
        p.sprint = !!s.sprint;
        const kwijtNu = s.blok > 0 && !voorbij;
        zetPlek(kruis, i, x, kwijtNu ? 2.15 : -5, z, kwijtNu ? 0.75 + sin(k * 10) * 0.08 : 0);
        const vol = (1 - s.koel / KOEL) * STIPPEN;
        for (let j = 0; j < STIPPEN; j++) {
          const a = (j / (STIPPEN - 1) - 0.5) * 1.9, n = i * STIPPEN + j, aan = j < vol - 0.01;
          zetPlek(stip, n, x + sin(a) * 1.02, 0.08, z + cos(a) * 1.02, voorbij ? 0 : aan ? (s.koel ? 1 : 1.3) : 0.55);
          stip.setColorAt(n, kleur.set(aan ? (s.koel ? '#ffffff' : '#8dffea') : '#5a5148'));
        }
      });
      stip.instanceColor.needsUpdate = true;

      // de kroon: op het hoofd, in de lucht of op de grond
      const p = poppen.get(staat.drager), kr = staat.kroon, u = 1 - kr.vlucht / VLUCHT;
      let x, y, z;
      if (p) { x = p.houder.position.x; z = p.houder.position.z; y = 2.25 + sin(k * 3) * 0.06; }
      else if (kr.vlucht) { x = mix(kr.vx, kr.x, u); z = mix(kr.vz, kr.z, u); y = mix(2.25, 0.25, u) + sin(u * PI) * 1.8; }
      else { x = kr.x; z = kr.z; y = 0.35 + sin(k * 3) * 0.14; }
      kroon.position.set(x, y, z); kroon.rotation.set(sin(k * 2.2) * 0.1, k * 1.4, kr.vlucht ? u * 2 * PI : 0); kroon.scale.setScalar(p ? 0.95 : 1.25);
      zuil.position.set(x, y + 0.5, z); zuil.material.opacity = (p ? 0.16 : 0.3) + sin(k * 5) * 0.05; zuil.visible = !voorbij;
      ring.position.set(x, 0, z); ring.rotation.y = k * 0.8; ring.scale.setScalar(1 + sin(k * 5) * 0.05); ring.visible = !kr.vlucht && !voorbij;
      schild.visible = !!p && staat.veilig > 0 && !voorbij; schild.position.set(x, 0, z); schild.rotation.y = -k * 4;

      if (drager !== undefined && drager !== staat.drager) {
        if (staat.drager) { fx.sterren(x, 2.1, z); fx.confetti(x, 1.4, z); }
        else { fx.vonken(x, 1.8, z); fx.stof(x, 0, z, '#fff0c0'); }
      }
      drager = staat.drager;
      if (vluchtig && !kr.vlucht) { fx.stof(kr.x, 0, kr.z, '#ffe9a8'); fx.sterren(kr.x, 0.5, kr.z); }
      vluchtig = kr.vlucht;
      const som = staat.spelers.reduce((n, s) => n + s.score, 0);
      if (punten !== null && som > punten && p) fx.spuit('ster', x, y + 0.5, z, { n: 3, kleur: '#ffe066', snel: 1, omhoog: 2, val: 4, duur: 0.6, maat: 0.25 });
      punten = som;
      if (voorbij && !gejuicht) { gejuicht = true; for (const s of staat.spelers) if (s.score === top) { fx.confetti(s.x, 1.4, s.z); fx.confetti(s.x, 2.4, s.z); } }
    },
    weg() { thema.weg(); ruimOp(groep); poppen.clear(); },
  };
}
