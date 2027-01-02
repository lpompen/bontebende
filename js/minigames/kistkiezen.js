// Schatkisten: evenveel kisten als spelers, dus altijd minder gave kisten (3 edelstenen) dan spelers; versleten is 1,
// kapot is 0 en dat zie je aan de buitenkant. Vier: 3-3-1-0, drie: 3-1-0, twee: 3-1.
// Ze liggen onder een doek tot het startsein; wie het eerst bij een kist is en op de knop drukt, heeft hem.
import { Bouwer, glad, klem, klok, maakEffecten, maakPubliek, maakWater, mix, ruis, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'kistkiezen', titel: 'Schatkisten', uitleg: 'Kijk goed: een gave kist zit vol, een kapotte is leeg. Wie er het eerst is, heeft hem.', duurSec: 45 };

// De kisten staan in een boog, alle even ver (STRAAL) van het startpunt.
export const START = [0, 3], STRAAL = 5.2;
const boog = (...graden) => graden.map((g) => { const a = g * Math.PI / 180; return [START[0] + STRAAL * Math.sin(a), START[1] - STRAAL * Math.cos(a)]; });
const OPSTELLING = { 2: boog(-40, 40), 3: boog(-52, 0, 52), 4: boog(-75, -27, 27, 75) };
export const kistPlekken = (n) => OPSTELLING[n];
export const KISTEN = OPSTELLING[4];
const INHOUD = { 2: [3, 0], 3: [3, 1, 0], 4: [3, 3, 1, 0] };
// Startplekken rond dat punt; ze schuiven elke beurt door.
const PLEKKEN = { 2: [[-0.6, 0], [0.6, 0]], 3: [[-0.6, 0.35], [0, -0.7], [0.6, 0.35]], 4: [[-0.6, -0.4], [0.6, -0.4], [0.6, 0.4], [-0.6, 0.4]] };
// waar je staat (en waar het kruis ligt) als de kist van jou is
const sta = (n) => kistPlekken(n).map(([x, z]) => [x + (START[0] - x) * 1.5 / STRAAL, z + (START[1] - z) * 1.5 / STRAAL]);
const BEREIK = 2.1, DICHTBIJ = 1.1, SNELHEID = 6.5;
// beurten: met twee een oneven aantal (dan staat er altijd een voor), met drie 9 (ieder drie keer op elke startplek)
const KIEZEN = 2.8, OPEN = 1.8, RONDEN = { 2: 7, 3: 9, 4: 8 }, LAATSTE = 0.6;

function schud(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const vrij = (staat, k) => !staat.spelers.some((s) => s.kist === k);

function nieuweRonde(staat) {
  staat.ronde += 1;
  staat.fase = 'dicht';
  staat.rest = 0.6 + Math.random() * 0.4; // wisselend, zodat je niet op de gok kunt vertrekken
  const oud = staat.inhoud.join();
  const n = staat.spelers.length;
  // de inhoud is ook de buitenkant; met twee kisten zijn er maar twee opstellingen, die mogen zich herhalen
  do staat.inhoud = schud([...INHOUD[n]]); while (n > 2 && staat.inhoud.join() === oud);
  staat.voorkeur = schud([...Array(n).keys()]); // alleen voor computerspelers: welke van twee gelijke kisten
  staat.tekst = 'Let op...';
  staat.spelers.forEach((s, i) => { const [dx, dz] = PLEKKEN[n][(i + staat.ronde) % n];s.kist = null; s.x = START[0] + dx; s.z = START[1] + dz; s.kijk = Math.PI; });
}

export function start(spelers) {
  const staat = { t: 0, ronde: 0, fase: 'dicht', rest: 0, inhoud: [], voorkeur: [], tekst: '', spelers: spelers.map((s) => ({ ...s, score: 0 })) };
  nieuweRonde(staat);
  return staat;
}

const afstand = (s, [x, z]) => Math.hypot(s.x - x, s.z - z);
function neem(s, k, n) {
  const [x, z] = sta(n)[k], [kx, kz] = kistPlekken(n)[k];
  Object.assign(s, { kist: k, x, z, kijk: Math.atan2(kx - x, kz - z) });
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  staat.rest -= dt;
  const aantal = staat.spelers.length, kisten = kistPlekken(aantal), nummers = [...kisten.keys()];
  if (staat.fase === 'dicht') {
    if (staat.rest <= 0) Object.assign(staat, { fase: 'kies', rest: KIEZEN, tekst: 'Nu!' });
    return staat;
  }
  if (staat.fase === 'open') {
    if (staat.rest <= 0 && staat.ronde < RONDEN[aantal]) nieuweRonde(staat);
    return staat;
  }
  // geschud: drukken twee spelers in dezelfde tik, dan heeft geen van de plekken voorrang
  for (const s of schud([...staat.spelers])) {
    if (s.kist !== null) continue;
    const { x, y, actie } = invoer[s.id], n = Math.max(1, Math.hypot(x, y));
    s.x = Math.max(-7.4, Math.min(7.4, s.x + x / n * SNELHEID * dt));
    s.z = Math.max(-3.6, Math.min(4.4, s.z - y / n * SNELHEID * dt));
    if (x || y) s.kijk = Math.atan2(x, -y);
    for (const [kx, kz] of kisten) {                // niet door een kist heen lopen
      const d = afstand(s, [kx, kz]);
      if (d < DICHTBIJ && d > 0) { s.x = kx + (s.x - kx) * DICHTBIJ / d; s.z = kz + (s.z - kz) * DICHTBIJ / d; }
    }
    const k = nummers.find((i) => afstand(s, kisten[i]) <= BEREIK);
    if (actie && k !== undefined && vrij(staat, k)) neem(s, k, aantal);
  }
  // is er nog maar een kist over, dan heeft de laatste niets meer te kiezen: nog heel even en de kisten gaan open
  if (staat.spelers.filter((s) => s.kist !== null).length === aantal - 1) staat.rest = Math.min(staat.rest, LAATSTE);
  if (staat.rest <= 0 || staat.spelers.every((s) => s.kist !== null)) {
    // te laat: de dichtstbijzijnde kist die over is, in willekeurige volgorde
    for (const s of schud(staat.spelers.filter((p) => p.kist === null))) neem(s, nummers.filter((i) => vrij(staat, i)).sort((a, b) => afstand(s, kisten[a]) - afstand(s, kisten[b]))[0], aantal);
    for (const s of staat.spelers) s.score += staat.inhoud[s.kist];
    staat.fase = 'open';
    staat.rest = OPEN;
    staat.tekst = `+3 voor ${staat.spelers.filter((s) => staat.inhoud[s.kist] === 3).map((s) => s.naam).join(' en ')}!`;
  }
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec || (staat.ronde >= RONDEN[staat.spelers.length] && staat.fase === 'open' && staat.rest <= 0);

export function rangorde(staat) {
  const scores = [...new Set(staat.spelers.map((s) => s.score))].sort((a, b) => b - a);
  return scores.map((n) => staat.spelers.filter((s) => s.score === n).map((s) => s.id));
}

export function bot(staat, spelerId) {
  const i = staat.spelers.findIndex((s) => s.id === spelerId), s = staat.spelers[i];
  if (staat.fase !== 'kies' || s.kist !== null) return { x: 0, y: 0, actie: false };
  // de beste vrije kist; tussen twee gelijke beslist de voorkeur, niet de startplek
  const kisten = kistPlekken(staat.spelers.length);
  const k = kisten.map((_, n) => (staat.voorkeur[i] + n) % kisten.length).filter((n) => vrij(staat, n)).sort((a, b) => staat.inhoud[b] - staat.inhoud[a])[0];
  const dx = kisten[k][0] - s.x, dz = kisten[k][1] - s.z, d = Math.hypot(dx, dz), n = Math.max(0.4, d);
  return { x: dx / n, y: -dz / n, actie: d < BEREIK - 0.2 };
}

// ---------------------------------------------------------------- beeld: een verborgen schatgrot met een lichtstraal van boven
const { sin, cos, PI, abs, hypot, atan2, sign, max, min, floor, sqrt, exp } = Math;
const THEMA = {
  zenit: '#10163a', midden: '#1e2856', kim: '#36427c', zon: [-5, 14, 6], zonKleur: '#ffe7bd', zonKracht: 3.3, gloed: [0.2, 0.9, -0.6], gloedKleur: '#ffe2a0',
  hemel: '#cdd6ff', bodem: '#5b4a7c', vulKracht: 0.75, rand: '#8fb4ff', randKracht: 1.5, mist: [26, 70], mistKleur: '#222b5c', wolk: 0, sterren: 0, schaduw: 14,
};
const STEEN = ['#ff5d8f', '#3ec1ff', '#6be675'], VOET = 0.24, MAAT = 1.12, SOORTEN = [3, 1, 0], EILAND = [0.4, -8.5], BOOT = [5.7, -7.5], VAL = [-9.5, -7.4];
const GOUD = { kleur: '#ffcb45', kleur2: '#c98a1e', metaal: 0.55, ruw: 0.28, gloei: 0.12 };
const kant = (a, r = 1) => { const c = cos(a), s = sin(a); return [9.3 * r * sign(c) * abs(c) ** 0.6, 0.85 + 5.05 * r * sign(s) * abs(s) ** 0.6]; };   // rand van de stenen vloer
// Kristalgroepen: [x, z, kleur, maat]. De rots eromheen vangt hun gloed.
const KRISTAL = [[-11.3, -4, '#45e0d8', 1.25], [11.2, -5, '#ff7fd0', 1.3], [-12.4, 2.4, '#a98bff', 1.1], [12.3, 1.6, '#45e0d8', 1.15], [-4.6, -12.9, '#ff7fd0', 1.4], [5.2, -13.2, '#a98bff', 1.5], [-10.9, 7.2, '#ff7fd0', 0.9], [10.9, 7.3, '#a98bff', 0.9]];
const meer = (x, z) => glad(1.18, 0.8, hypot(x / 9.3, (z + 8.5) / 3.2));       // 1 = in het meertje
const hoogte = (x, z) => -0.25 + glad(10.5, 20, hypot(x, z)) * glad(9, 3, z) * 6 * (0.35 + ruis(x * 0.22 + 9, z * 0.22)) + 0.22 * (ruis(x * 0.6, z * 0.6 + 5) - 0.5) - meer(x, z) * 1.5;

// b = dicht, l = dubbelzijdig, w = rots die geen schaduw werpt (grond en koepel).
function bouwGrot(THREE, b, l, w, r) {
  const v = vormen(THREE), s = stukken(THREE), op = (x, z, y = 0) => [x, hoogte(x, z) + y, z], paars = new THREE.Color('#8f86c8'), licht = new THREE.Color('#ffffff'), gloed = KRISTAL.map((q) => new THREE.Color(q[2]));
  const kleurGloed = (c, p, n, _, c2) => {
    KRISTAL.forEach(([x, z, , m], i) => { const t = 0.62 * exp(-((p.x - x) ** 2 + (p.z - z) ** 2 + p.y ** 2 * 0.5) / (5 * m)); c.lerp(gloed[i], t); c2.lerp(gloed[i], t); });
    const t = meer(p.x, p.z) * 0.5; c.lerp(gloed[0], t); c2.lerp(gloed[0], t);
  };
  const rots = { laag: 'rots', maat: 2.4, kleur: '#7f85c0', kleur2: '#50568f', ruw: 0.85, tint: kleurGloed };
  // rotsgrond, en de koepel van de grot (kijkt naar binnen, boven open)
  w.voeg(v.rooster(28, 72, (u, q) => { const a = q * 2 * PI, d = 4 + 20 * u, x = cos(a) * d, z = sin(a) * d; return [x, hoogte(x, z), z]; }), { ...rots, maat: 5, kleur: '#62689c', kleur2: '#454a78' });
  const koepel = (a, u) => { const f = u * PI / 2, R = 5 + 18 * sin(f) ** 0.8 + 3.4 * (ruis(cos(a) * 3 + 7, sin(a) * 3 + u * 5) - 0.5); return [cos(a) * R, 19 * cos(f) - 1, sin(a) * R]; };
  w.voeg(v.rooster(16, 80, (u, q) => koepel(q === 1 ? 0 : -q * 2 * PI, u)), { ...rots, maat: 9, relief: 1.4, kleur: '#4c528c', kleur2: '#2f3468', tint: (c, p, n, _, c2) => { kleurGloed(c, p, n, _, c2); c.lerp(paars, glad(8, 18, p.y) * 0.35); } });
  for (let i = 0; i < 24; i++) {                  // stalactieten
    const [x, y, z] = koepel(-PI / 2 + (i - 11.5) * 0.17, 0.3 + 0.42 * r()), L = 2 + r() * 3.6, d = 0.45 + r() * 0.5;
    w.voeg(v.draai([[0, -L], [d * 0.14, -L * 0.85], [d * 0.36, -L * 0.5], [d * 0.62, -L * 0.2], [d * 1.3, 0.8]], 9), { pos: [x * 0.97, y, z * 0.97], laag: 'rots', maat: 2.5, kleur: '#7177b4', kleur2: '#474c86', ruw: 0.8 });
  }
  for (const [x, z, L, d] of [[-13.4, -8.6, 3.4, 1], [-12.2, -10.6, 2.2, 0.75], [-8.4, -13.2, 3, 0.9], [8.9, -13, 2.6, 0.9], [12.8, -9.4, 3.6, 1.05], [14, -7.4, 2, 0.7], [-14.4, 0.2, 2.8, 0.9], [14.3, -1.6, 2.6, 0.85], [-13.6, 6, 1.9, 0.75], [13.5, 5.4, 2.2, 0.8], [1.4, -13.8, 2, 0.8]])
    b.voeg(v.draai([[d * 2, -1.6], [d * 0.72, L * 0.2], [d * 0.42, L * 0.55], [d * 0.2, L * 0.86], [0, L]], 11), { pos: op(x, z), ...rots });
  // kristallen met platte kanten
  const punt = v.draai([[0.34, 0], [0.42, 0.75], [0, 1.15]], 6).toNonIndexed(); punt.computeVertexNormals();
  for (const [x, z, kleur, m] of KRISTAL) for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + x, d = i ? (0.45 + 0.13 * i) * m : 0, h = (i ? 0.75 + r() * 0.8 : 2.1) * m, dik = 0.62 * m * (i ? 0.72 : 1), uit = i ? 0.45 : 0.05;
    b.voeg(punt, { pos: op(x + cos(a) * d, z + sin(a) * d, -0.15), schaal: [dik, h, dik], richt: [cos(a) * uit, 1, sin(a) * uit], kleur, ruw: 0.12, gloei: 0.26, tint: (c, p, n, q) => c.lerp(licht, glad(0.5, 1.15, q.y) * 0.45).multiplyScalar(0.72 + 0.28 * n.y + 0.2 * abs(n.x)) });
  }

  // speelvloer: lichte zandsteen met inlegwerk als een schatkaart
  b.voeg(v.rooster(7, 80, (u, q) => { const [x, z] = kant(q * 2 * PI, u); return [x, 0, z]; }), { laag: 'steen', maat: 3.4, relief: 0.6, kleur: '#ecd4a4', kleur2: '#cfae78', ruw: 0.85, tint: (c, p) => c.multiplyScalar(0.92 + 0.14 * ruis(p.x * 0.5, p.z * 0.5)) });
  b.voeg(v.rooster(1, 80, (u, q) => { const [x, z] = kant(q * 2 * PI, 1 + 0.012 * u); return [x, -0.45 * (1 - u), z]; }, true), { laag: 'steen', maat: 1.6, kleur: '#b9966a', kleur2: '#8a6a4c' });
  const baan = (r0, r1, o) => b.voeg(v.rooster(1, 80, (u, q) => { const [x, z] = kant(q * 2 * PI, mix(r0, r1, u)); return [x, 0.012, z]; }), { ruw: 0.6, ...o });
  baan(0.87, 0.925, { laag: 'tegels', maat: 0.95, relief: 0.6, kleur: '#2f8fa4', kleur2: '#f0c35a' }); baan(0.855, 0.865, { kleur: '#a8743c' }); baan(0.93, 0.94, { kleur: '#a8743c' });
  const ROOS = START[1];                          // windroos op het startpunt, met een stippellijn naar elke kist
  for (let i = 0; i < 16; i++) {
    const a = floor(i / 2) * PI / 4, L = i % 4 < 2 ? 1.25 : 0.8, g = i % 2 ? 1 : -1, p = [cos(a) * L, sin(a) * L], q = [cos(a + g * PI / 8) * 0.34, sin(a + g * PI / 8) * 0.34], [A, B] = g > 0 ? [p, q] : [q, p];
    b.voeg(v.rooster(1, 1, (u, t) => [(t ? B : A)[0] * u, 0.014, (t ? B : A)[1] * u]), { pos: [0, 0, ROOS], kleur: g > 0 ? '#2f7f94' : '#f0c35a', ruw: 0.5 });
  }
  b.voeg(new THREE.RingGeometry(1.36, 1.44, 48).rotateX(-PI / 2), { pos: [0, 0.013, ROOS], kleur: '#a8743c' });
  const stip = new THREE.CircleGeometry(0.1, 10).rotateX(-PI / 2);

  // goud: hopen munten met bekers en een kroon
  const hoop = (p, R, H) => b.voeg(v.rooster(5, 22, (u, q) => { const a = q * 2 * PI, d = R * u * (0.9 + 0.2 * ruis(cos(a) * 2 + p[0], sin(a) * 2)); return [cos(a) * d, H * (1 - u * u) + 0.07 * ruis(u * 9, q * 30), sin(a) * d]; }), { pos: p, laag: 'veren', maat: 0.6, relief: 1.6, ...GOUD });
  const beker = (p, m, rot) => b.voeg(v.draai([[0.24, 0], [0.2, 0.05], [0.05, 0.1], [0.05, 0.3], [0.22, 0.42], [0.28, 0.72], [0.24, 0.72], [0.18, 0.45], [0, 0.42]].map((q) => [q[0] * m, q[1] * m]), 14), { pos: p, rot, ...GOUD });
  b.voeg(v.kei(2.5, 3, 0.4, 20, 12), { pos: [EILAND[0], -1.15, EILAND[1]], schaal: [1.35, 0.55, 0.95], laag: 'rots', maat: 2.4, kleur: '#9a92c4', kleur2: '#635f98' });
  hoop([EILAND[0], -0.35, EILAND[1]], 2.1, 1.25); hoop(op(-10.2, -1.4, -0.05), 1.2, 0.65); hoop(op(10.5, -2.2, -0.05), 1.3, 0.75);
  beker([EILAND[0] - 1.35, 0.15, EILAND[1] + 0.9], 1.1, [0.3, 0, 0.5]); beker([EILAND[0] + 1.4, 0.15, EILAND[1] + 0.7], 1.2); beker(op(10.1, -1.2), 1.1); beker(op(-9.9, -0.3, 0.2), 1, [0, 0, 1.4]);
  const kroon = [EILAND[0], 0.92, EILAND[1] + 0.1];
  l.voeg(v.rooster(3, 30, (u, q) => { const a = q * 2 * PI, R = 0.55 + u * 0.1; return [cos(a) * R, u * (0.42 + 0.34 * abs(((q * 5) % 1) * 2 - 1)), sin(a) * R]; }, true), { pos: kroon, ...GOUD });
  for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI; b.voeg(v.bol(0.09, 8, 6), { pos: [kroon[0] + cos(a) * 0.66, 1.72, kroon[2] + sin(a) * 0.66], kleur: STEEN[i % 3], gloei: 0.5, ruw: 0.1 }); }

  // spullen van eerdere schatzoekers: tonnen, kratten, touw, kaarten, een ladder en lantaarns
  for (const [x, z, m] of [[-9.9, -5.4, 1.7], [-10.9, 4.5, 1.7], [-12, 4, 1.5], [10.7, 4.3, 1.8], [12.4, -3.4, 1.6]]) s.ton(b, op(x, z), m);
  for (const [x, z, m, ry] of [[11.9, 3.7, 1.2, 0.3], [10.8, 5.9, 0.9, -0.4], [-11.6, 5.9, 1, 0.5], [9.9, -4.1, 1.1, 0.2]]) {
    b.voeg(v.blok(m, m, m, 0.03, 1), { pos: op(x, z, m / 2), rot: [0, ry, 0], laag: 'hout', maat: m, kleur: '#a8753f', kleur2: '#6b4322' });
    for (const y of [0.04, 0.96]) b.voeg(v.blok(m * 1.07, m * 0.12, m * 1.07, 0.02, 1), { pos: op(x, z, y * m), rot: [0, ry, 0], laag: 'hout', maat: 1, kleur: '#c89455', kleur2: '#85572c' });
  }
  const touw = { laag: 'vezel', maat: 0.25, kleur: '#d9b67c', kleur2: '#9a7340', ruw: 0.95 };
  for (const [x, z, y] of [[-9.9, 3.1, 0.1], [10.2, 0.6, 0.1], [11.9, 3.7, 1.35]]) for (let i = 0; i < 4; i++) b.voeg(v.ring(0.52 - (i % 2) * 0.05, 0.095, 18, 6), { pos: op(x, z, y + i * 0.15), rot: [PI / 2, 0, i], ...touw });
  for (const [x, z, ry] of [[-10.3, 1.1, 0.5], [10.4, 2.5, -0.35]]) {
    const y = hoogte(x, z) + 0.14, plek = (a, c) => [x + cos(ry) * a + sin(ry) * c, y + 0.05, z - sin(ry) * a + cos(ry) * c];
    l.voeg(v.rooster(4, 12, (u, q) => [(q - 0.5) * 2.1, max(0, abs(q - 0.5) * 2 - 0.72) ** 1.2, (0.5 - u) * 1.4]), { pos: [x, y, z], rot: [0, ry, 0], laag: 'vezel', maat: 1.3, kleur: '#f1dcaa', kleur2: '#cfae74', ruw: 0.95 });
    for (let i = 0; i < 6; i++) b.voeg(stip, { pos: plek(-0.65 + i * 0.2, 0.3 * sin(i * 0.9)), schaal: 0.5, kleur: '#7a4a2c' });
    for (const q of [-1, 1]) b.voeg(new THREE.BoxGeometry(0.34, 0.02, 0.07), { pos: plek(0.58, -0.15), rot: [0, ry + q * PI / 4, 0], kleur: '#c43d2f' });
  }
  const lx = -13, lz = -5.6, bocht = (y) => lx - 0.5 * sin(min(1, y / 8) * PI);
  for (const q of [-0.42, 0.42]) b.voeg(v.slang([0, 2, 4, 6, 9].map((y) => [bocht(y), y, lz + q]), 0.06, { nu: 10, nv: 5 }), touw);
  for (let y = 0.5; y < 8.5; y += 0.65) b.voeg(v.staaf(0.06, 0.06, 1.05, 6), { pos: [bocht(y), y, lz], rot: [PI / 2, 0, 0], laag: 'hout', uv: [0.3, 1], kleur: '#a8753f' });
  for (const [x, z] of [[-9.4, -3.9], [9.2, -5], [-10.6, 6], [10.3, 6.6], [-3.9, -11.7], [4, -11.9]]) s.lantaarn(b, op(x, z), 2.1, '#ffd27a');

  // schop en houweel vooraan
  const steel = (p, ry, L) => b.voeg(v.staaf(0.06, 0.06, L, 8), { pos: p, rot: [PI / 2, 0, ry], laag: 'hout', uv: [0.3, 2], kleur: '#b98448' }), ijzer = { kleur: '#98a2b8', metaal: 0.7, ruw: 0.35 };
  steel([-2.6, 0, 7.5], 1.2, 2.1); b.voeg(v.blok(0.72, 0.08, 0.55, 0.04, 1), { pos: [-3.85, 0.02, 7.98], rot: [0, 0.37, 0], ...ijzer }).voeg(v.ring(0.15, 0.045, 12, 5), { pos: [-1.5, 0.02, 7.08], rot: [PI / 2, 0, 0], kleur: '#b98448' });
  steel([3.4, 0, 7.5], -1, 1.9); b.voeg(v.slang([[-0.75, 0, 0.28], [0, 0.04, -0.06], [0.75, 0, 0.28]], [0.02, 0.12, 0.02], { nu: 8, nv: 6 }), { pos: [4.25, 0.04, 8.02], rot: [0, 1, 0], ...ijzer });

  // rots waar de waterval vanaf komt, en keien langs het meer
  b.voeg(v.kei(2, 5, 0.6, 16, 11), { pos: [VAL[0] - 3.1, 0.9, VAL[1] - 0.2], schaal: [1, 1.1, 1.15], ...rots });
  for (const [x, y, z, m] of [[VAL[0] - 0.7, -0.2, VAL[1] - 1.25, 0.8], [VAL[0] - 0.6, -0.2, VAL[1] + 1.2, 0.75], [3.1, -0.75, -6.2, 0.6], [-4.2, -0.8, -6.7, 0.7], [-5.6, -0.8, -10.3, 0.9], [7.6, -0.7, -9.8, 0.8]]) b.voeg(v.kei(m, x * 3, 0.5, 11, 8), { pos: [x, y, z], ...rots, maat: 1.6 });
}

// De voetstukken met een stippellijn vanaf de windroos: per aantal kisten, dus pas bij de eerste zet.
function bouwPlaatsen(THREE, kisten) {
  const v = vormen(THREE), b = new Bouwer(THREE), stip = new THREE.CircleGeometry(0.1, 10).rotateX(-PI / 2);
  for (const [kx, kz] of kisten) for (let i = 3; i < 8; i++) { const t = i / 10; b.voeg(stip, { pos: [kx * t, 0.013, mix(START[1], kz, t)], kleur: '#b4562f' }); }
  for (const [x, z] of kisten) b.voeg(v.blok(2.75, VOET + 0.1, 1.95, 0.07, 1), { pos: [x, (VOET - 0.1) / 2, z - 0.05], laag: 'steen', maat: 1.4, kleur: '#dcbf8c', kleur2: '#a98657' }).voeg(v.blok(2.84, 0.07, 2.04, 0.03, 1), { pos: [x, 0.07, z - 0.05], kleur: '#2f7f94', ruw: 0.5 });
  return b.mesh();
}

// Kist en deksel apart; het deksel draait om zijn achterrand. soort = wat erin zit:
// 3 gaaf met goud, 1 dof en bekrast met een scheve plank, 0 kapot met een deuk, een barst, spinrag en mos.
function bouwKist(THREE, soort) {
  const v = vormen(THREE), b = new Bouwer(THREE), d = new Bouwer(THREE), gaaf = soort === 3, kapot = soort === 0;
  const hout = { laag: 'hout', maat: 1.05, relief: 1.2, kleur: gaaf ? '#c0702f' : kapot ? '#5a4e44' : '#8d7663', kleur2: gaaf ? '#743d18' : kapot ? '#312822' : '#564636', ruw: gaaf ? 0.55 : 0.9 };
  const beslag = gaaf ? GOUD : { kleur: kapot ? '#66755f' : '#9a958d', kleur2: kapot ? '#6b4a33' : '#5f5a55', metaal: 0.35, ruw: 0.8 };
  const rood = { laag: 'stof', maat: 0.5, kleur: '#c22f5e', kleur2: '#8d1d45', ruw: 0.9, gloei: 0.18 }, zwart = { kleur: '#0d0806', ruw: 1 };
  const lijn = (x0, y0, x1, y1, z, dik, o) => b.voeg(new THREE.BoxGeometry(hypot(x1 - x0, y1 - y0) + dik * 0.5, dik, 0.03), { pos: [(x0 + x1) / 2, (y0 + y1) / 2, z], rot: [0, 0, atan2(y1 - y0, x1 - x0)], ...o });
  for (const q of [-1, 1]) b.voeg(v.blok(2, 0.78, 0.13, 0.03, 1), { pos: [0, 0.43, q * 0.585], ...hout }).voeg(v.blok(0.13, 0.78, 1.26, 0.03, 1), { pos: [q * 0.935, 0.43, 0], ...hout });
  b.voeg(v.blok(1.9, 0.1, 1.2, 0.02, 1), { pos: [0, 0.1, 0], ...hout }).voeg(v.rooster(4, 8, (u, w) => [(w - 0.5) * 1.76, 0.36 - 0.14 * sin(w * PI) * sin(u * PI), (0.5 - u) * 1.06]), rood);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    if (kapot && x > 0 && z > 0) continue;          // een hoek is eraf
    b.voeg(v.blok(0.2, 0.86, 0.2, 0.04, 1), { pos: [x * 0.94, 0.43, z * 0.59], ...beslag });
    if (gaaf) b.voeg(v.bol(0.13, 9, 6), { pos: [x * 0.9, 0.05, z * 0.56], ...beslag });
  }
  for (const y of [0.06, 0.8]) for (const z of [-1, 1]) b.voeg(v.blok(1.9, 0.08, 0.05, 0.02, 1), { pos: [0, y, z * 0.66], ...beslag });
  if (gaaf) {
    for (const x of [-0.56, 0.56]) { b.voeg(v.blok(0.17, 0.84, 0.05, 0.02, 1), { pos: [x, 0.43, 0.665], ...beslag }); for (const y of [0.15, 0.43, 0.71]) b.voeg(v.bol(0.04, 7, 5), { pos: [x, y, 0.695], ...beslag }); }
    for (const x of [-1, 1]) b.voeg(v.ring(0.17, 0.035, 16, 6), { pos: [x * 1.05, 0.4, 0], rot: [0.2, PI / 2, 0], ...beslag });
  } else if (!kapot) {
    b.voeg(v.blok(0.17, 0.84, 0.05, 0.02, 1), { pos: [-0.56, 0.43, 0.665], ...beslag });
    b.voeg(v.blok(1.4, 0.24, 0.08, 0.02, 1), { pos: [0.45, 0.38, 0.71], rot: [0, 0, -0.36], ...hout, kleur: '#bda488' });   // losse, scheve plank
    for (const [x, y, L] of [[-0.9, 0.6, 0.4], [-0.38, 0.22, 0.48], [-0.3, 0.46, 0.34], [0.5, 0.7, 0.3]]) lijn(x, y, x + L, y + L * 0.45, 0.76, 0.035, { kleur: '#efe4d4' });   // krassen
  } else {
    // splinterig gat en een barst tot onderaan
    b.voeg(v.kei(0.3, 4, 0.7, 8, 6), { pos: [-0.46, 0.38, 0.65], schaal: [1.3, 0.95, 0.18], ...zwart });
    [[0.05, 0.86], [0.3, 0.62], [0.1, 0.45], [0.44, 0.26], [0.3, 0.03]].reduce((p, q) => (lijn(...p, ...q, 0.69, 0.11, zwart), q));
    lijn(-0.8, 0.5, -0.54, 0.64, 0.7, 0.07, { kleur: '#b08a60' }); lijn(-0.22, 0.32, 0.02, 0.14, 0.7, 0.07, { kleur: '#b08a60' });   // splinters
    const rag = { kleur: '#e9eef5', gloei: 0.35 }, mx = 0.99, my = 0.84, draad = [PI, PI * 1.17, PI * 1.34, PI * 1.5].map((a) => [mx + cos(a) * 0.74, my + sin(a) * 0.74]);
    draad.forEach(([x, y], i) => { lijn(mx, my, x, y, 0.74, 0.022, rag); if (i) for (const t of [0.55, 0.9]) lijn(mix(mx, draad[i - 1][0], t), mix(my, draad[i - 1][1], t), mix(mx, x, t), mix(my, y, t), 0.74, 0.018, rag); });
    for (const [x, y, z, m] of [[-0.92, 0.1, 0.66, 0.22], [-0.64, 0.06, 0.72, 0.15], [0.86, 0.06, 0.68, 0.17], [-0.9, 0.82, 0.62, 0.15]]) b.voeg(v.kei(m, x * 9, 0.5, 7, 5), { pos: [x, y, z], schaal: [1.3, 0.7, 0.8], laag: 'mos', maat: 0.4, kleur: '#68a83f', kleur2: '#2f5a24', ruw: 1 });
  }
  b.voeg(v.blok(0.42, 0.4, 0.07, 0.06, 2), { pos: [0, 0.6, 0.68], rot: [0, 0, kapot ? 0.6 : 0], ...beslag }).voeg(v.staaf(0.06, 0.06, 0.03, 10), { pos: [0, 0.62, 0.72], rot: [PI / 2, 0, 0], kleur: '#3a2415' }).voeg(new THREE.BoxGeometry(0.05, 0.13, 0.03), { pos: [0, 0.55, 0.72], kleur: '#3a2415' });
  // deksel: gebogen schaal van x0 naar x1 (h hoog, q halve diepte); x0 > x1 keert hem naar binnen.
  // Bij de kapotte kist zit er een diepe deuk in.
  const deuk = (x) => (kapot ? 1 - 0.85 * exp(-(((x - 0.22) / 0.34) ** 2)) : 1), nu = kapot ? 10 : 1;
  const schaal = (x0, x1, h, q, o, n = 1) => d.voeg(v.rooster(n, 14, (u, w) => { const x = mix(x0, x1, u); return [x, sin(w * PI) * h * deuk(x), 0.65 - cos(w * PI) * q]; }), o);
  const wang = (x, h, q, binnen, naarRechts, o) => d.voeg(v.rooster(1, 14, (u, w) => { const a = (naarRechts ? 1 - w : w) * PI, m = mix(binnen, 1, u); return [x, sin(a) * h * m * deuk(x), 0.65 - cos(a) * q * m]; }), o);
  schaal(-1, 1, 0.52, 0.65, hout, nu); schaal(0.96, -0.96, 0.45, 0.58, rood, nu);
  for (const e of [-1, 1]) { wang(e * 0.99, 0.52, 0.65, 0, e > 0, hout); wang(e * 0.95, 0.52, 0.65, 0, e < 0, rood); }
  for (const [x0, x1] of gaaf ? [[-1.04, -0.84], [0.84, 1.04], [-0.645, -0.475], [0.475, 0.645]] : [[-1.04, -0.84], [0.84, 1.04]]) {
    schaal(x0, x1, 0.565, 0.7, beslag); wang(x0, 0.565, 0.7, 0.9, false, beslag); wang(x1, 0.565, 0.7, 0.9, true, beslag);
    if (gaaf) for (const a of [0.9, 1.57, 2.2]) d.voeg(v.bol(0.04, 7, 5), { pos: [(x0 + x1) / 2, sin(a) * 0.575, 0.65 - cos(a) * 0.71], ...beslag });
  }
  if (kapot) {                                      // brede zigzagbarst over het deksel
    const zig = [[0.38, 0.08], [0.06, 0.62], [0.38, 1.15], [0.08, 1.75], [0.3, 2.4]].map(([x, a]) => new THREE.Vector3(x, sin(a) * 0.54 * deuk(x) + 0.02, 0.65 - cos(a) * 0.67));
    for (let i = 1; i < zig.length; i++) {
      const p = zig[i - 1], q = zig[i], draai = new THREE.Matrix4().lookAt(p, q, new THREE.Vector3(0, 1, 0));
      d.voeg(new THREE.BoxGeometry(0.13, 0.05, p.distanceTo(q) + 0.04).applyMatrix4(draai), { pos: [(p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2], ...zwart });
    }
  }
  d.voeg(v.blok(2.04, 0.1, 0.07, 0.03, 1), { pos: [0, 0.03, 1.31], ...beslag }).voeg(v.blok(0.24, 0.3, 0.07, 0.04, 1), { pos: [0, -0.06, 1.36], ...beslag });
  return [b.geo(), d.geo()];
}

// Doek over een kist tot het startsein.
function bouwDoek(THREE) {
  const v = vormen(THREE), rondom = (q, r, y) => { const c = cos(q * 2 * PI), s = sin(q * 2 * PI); return [1.4 * r * sign(c) * abs(c) ** 0.6, y, r * sign(s) * abs(s) ** 0.6]; };
  const plooi = (q, u) => u ** 0.35 * (1 + 0.07 * sin(q * 24 * PI) * u);
  return new Bouwer(THREE).voeg(v.rooster(5, 24, (u, q) => rondom(q, plooi(q, u), 1.9 * (1 - u ** 4))), { laag: 'stof', maat: 0.9, relief: 1.4, kleur: '#7a45c4', kleur2: '#4a2486', ruw: 0.9 })
    .voeg(v.rooster(1, 24, (u, q) => rondom(q, plooi(q, 1) * 1.03, 0.3 * (1 - u))), { kleur: '#f0c35a', metaal: 0.4, ruw: 0.35, gloei: 0.15 }).geo();   // gouden zoom
}

function bouwBoot(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE), breed = (p) => max(0, 1 - abs(p) ** 2.6) ** 0.6;
  b.voeg(v.rooster(16, 10, (u, q) => { const p = u * 2 - 1; return [p * 1.75, 0.24 + 0.3 * p * p - 0.62 * sin(q * PI) * (1 - 0.35 * p * p), cos(q * PI) * 0.72 * breed(p)]; }), { laag: 'hout', maat: 0.9, kleur: '#b9743a', kleur2: '#6d3f1d', ruw: 0.7 });
  for (const q of [-1, 1]) b.voeg(v.slang(Array.from({ length: 9 }, (_, i) => { const p = i / 4 - 1; return [p * 1.76, 0.26 + 0.3 * p * p, q * 0.73 * breed(p)]; }), 0.055, { nu: 14, nv: 5 }), { kleur: '#e9c48a', laag: 'vezel', maat: 0.3 });
  b.voeg(v.blok(0.3, 0.06, 1.2, 0.02, 1), { pos: [0.75, 0.2, 0], laag: 'hout', maat: 0.6, kleur: '#d39a5a' }).voeg(v.kap(0.62, 1.3, 16, 6), { pos: [-0.35, -0.2, 0], rot: [-PI / 2, 0, 0], laag: 'veren', maat: 0.4, relief: 1.5, ...GOUD });
  stukken(THREE).lantaarn(b, [1.25, 0.1, 0], 1.3, '#ffd27a');
  return b.mesh({ dubbel: true });
}

// Zachte bundel licht: het felst waar je er recht doorheen kijkt.
function bouwStraal(THREE) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.9, 19, 32, 1, true).translate(0, 9.5, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTijd: klok.tijd },
    vertexShader: 'varying vec3 vN, vP; varying vec2 vU; void main() { vU = uv; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec3 vN, vP; varying vec2 vU; uniform float uTijd; void main() { float k = abs(dot(normalize(vN), normalize(vP))), s = .8 + .2 * sin(vU.x * 44. + uTijd * .35) * sin(vU.x * 19. - uTijd * .22); gl_FragColor = vec4(vec3(1., .88, .6) * k * k * s * .5 * smoothstep(0., .12, vU.y), 1.); }',
  }));
  m.position.set(EILAND[0], -0.5, EILAND[1]); m.rotation.z = -0.1;
  return m;
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(33), poppen = new Map(), o = new THREE.Object3D(), o2 = new THREE.Object3D(), M = new THREE.Matrix4(), kleur = new THREE.Color();
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE), w = new Bouwer(THREE), fx = maakEffecten(THREE, 520);
  bouwGrot(THREE, b, l, w, r);
  groep.add(b.mesh(), l.mesh({ dubbel: true }), w.mesh({ schaduw: false }), fx.mesh);
  groep.add(maakWater(THREE, { diep: '#0f7f9c', ondiep: '#6af2e2', schuim: '#e8fffb', y: -0.85, straal: 15, oevers: [[EILAND[0], EILAND[1], 2.5], [3.1, -6.2, 0.5], [-4.2, -6.7, 0.6], [-5.6, -10.3, 0.8], [7.6, -9.8, 0.7], [VAL[0] + 0.3, VAL[1], 0.9]] }));
  groep.add(new Bouwer(THREE).voeg(v.rooster(12, 6, (u, q) => [VAL[0] - 1.5 + 1.5 * u ** 0.55, 2.55 - 3.5 * u ** 1.9, VAL[1] + (q - 0.5) * (1.3 + u * 0.5) + 0.06 * sin(q * 19)]), { laag: 'barst', uv: [0.8, 1.1], relief: 0.4, kleur: '#5fd3e4', kleur2: '#f4ffff', ruw: 0.15, gloei: 0.2 }).mesh({ dubbel: true, stroom: 0.9, schaduw: false }));

  // randstenen, losse keien, munten en lichtgevende paddenstoeltjes
  const kei = (n, a, c) => new Bouwer(THREE).voeg(v.kei(0.42, n, 0.5, a, c), { laag: 'rots', maat: 1.1, kleur: '#ffffff', kleur2: '#b9b2c4', ruw: 0.9 }).geo();
  const rand = Array.from({ length: 46 }, (_, i) => { const [x, z] = kant(i / 46 * 2 * PI + 0.03 * sin(i * 5), 1.035); return [x, -0.12, z, 0.8 + 0.5 * r(), r() * 6, ['#c8a878', '#b3946c', '#d6bb8c'][i % 3]]; });
  const los = Array.from({ length: 60 }, (_, i) => { const a = r() * 2 * PI, d = 11 + r() * 5, x = cos(a) * d, z = sin(a) * d * 0.95; return [x, hoogte(x, z), z, 0.4 + r() * 0.9, r() * 6, ['#7f85c0', '#6a6fa8', '#9a92c4'][i % 3]]; }).concat([[-6.9, -0.2, 7.5, 1.1, 1, '#9a92c4'], [-5.9, -0.2, 8.1, 0.7, 3, '#7f85c0'], [0.6, -0.2, 7.7, 0.8, 2, '#7f85c0'], [6.6, -0.2, 7.6, 1.2, 5, '#9a92c4'], [7.7, -0.2, 8.2, 0.7, 4, '#6a6fa8']]);
  const munt = new Bouwer(THREE).voeg(v.staaf(0.2, 0.2, 0.055, 12), GOUD).voeg(new THREE.RingGeometry(0.11, 0.145, 10).rotateX(-PI / 2), { pos: [0, 0.03, 0], ...GOUD, kleur: '#c98a1e' }).geo(), munten = [];
  const leg = (x, y, z, scheef) => { o.position.set(x, y, z); o.rotation.set((r() - 0.5) * scheef, r() * 6, (r() - 0.5) * scheef); o.scale.setScalar(0.85 + r() * 0.4); o.updateMatrix(); munten.push(o.matrix.clone()); };
  for (const [x, y, z, R, H, n] of [[EILAND[0], -0.33, EILAND[1], 2.2, 1.25, 52], [-10.2, hoogte(-10.2, -1.4), -1.4, 1.4, 0.62, 24], [10.5, hoogte(10.5, -2.2), -2.2, 1.5, 0.72, 26]]) for (let i = 0; i < n; i++) { const a = r() * 6.3, u = sqrt(r()); leg(x + cos(a) * R * u, y + H * (1 - u * u) + 0.06, z + sin(a) * R * u, 1.1); }
  for (let i = 0; i < 26; i++) { const [x, z] = kant(r() * 2 * PI, 0.965 + r() * 0.02); leg(x, 0.03, z, 0.1); }
  const padd = new Bouwer(THREE).voeg(v.staaf(0.06, 0.045, 0.3, 7), { pos: [0, 0.15, 0], kleur: '#f3ead8' }).voeg(v.draai([[0, 0.24], [0.2, 0.26], [0.23, 0.31], [0.14, 0.42], [0, 0.46]], 12), { kleur: '#ffffff', ruw: 0.4, gloei: 0.55 }).geo();
  const padden = [[-9.9, 5.3], [9.8, 5.2], [-12.9, -2.4], [12.9, -1], [-8.2, -5], [8.3, -5.3], [-11.9, 0.3], [11.5, -0.6], [-7.9, 7.1], [8.2, 7.2]].flatMap(([x, z], j) => Array.from({ length: 4 }, (_, i) => { const px = x + cos(i * 2.2 + x) * 0.18 * (i + 1), pz = z + sin(i * 2.2 + x) * 0.16 * (i + 1); return [px, hoogte(px, pz) - 0.02, pz, 0.8 + r() * 1.1, i, ['#7af0e0', '#c9a2ff', '#ffa6dc'][(i + j) % 3]]; }));
  groep.add(strooi(THREE, kei(2, 9, 7), rand), strooi(THREE, kei(5, 8, 6), los.filter(([x, , z]) => meer(x, z) < 0.1)), strooi(THREE, munt, munten, { schaduw: false }), strooi(THREE, padd, padden));
  groep.add(maakPubliek(THREE, [[-12.7, -1], [-13.5, 0.9], [-12.9, 5.1], [-14.2, 3.2], [13.2, -2.8], [13.6, 0.4], [13.9, 2.5], [12.6, 5.3], [-10.3, -10.6], [-6.4, -12.6], [-2.4, -12.8], [-1.2, -13.2], [2.8, -12.7], [7.2, -12.6], [10.6, -9.4], [11.6, -7.6]].map(([x, z]) => [x, hoogte(x, z) - 0.02, z, 1.15, atan2(-x, 2 - z)])));

  // bootje vol goud, springende visjes, glimwormen en de lichtstraal
  const boot = bouwBoot(THREE), VIS = [[-3, -6.9, 1, 5.3], [2.4, -10.6, -1, 7.1]], inLucht = [false, false];   // [x, z, richting, elke zoveel seconden]
  const vissen = strooi(THREE, new Bouwer(THREE).voeg(v.romp([[-0.3, 0.02, 0.03], [-0.1, 0.07, 0.13], [0.12, 0.08, 0.15], [0.3, 0.02, 0.03]], { nu: 8, nv: 9 }), { laag: 'veren', maat: 0.2, kleur: '#ff9a4d', kleur2: '#ffd9a0', ruw: 0.25, gloei: 0.15 }).voeg(v.kegel(0.15, 0.22, 4), { pos: [0, -0.36, 0], schaal: [0.3, 1, 1], kleur: '#ffb56e' }).geo(), VIS.map(() => [0, -5, 0]));
  const WORM = Array.from({ length: 30 }, () => { const a = r() * 2 * PI, d = 9.5 + r() * 4; return [cos(a) * d, 0.7 + r() * 2.6, sin(a) * d * 0.9 - 1.5, r() * 6]; });
  const wormen = strooi(THREE, new Bouwer(THREE).voeg(v.bol(0.065, 6, 4), { kleur: '#ffffff', gloei: 0.9 }).geo(), WORM.map((_, i) => [0, -5, 0, 1, 0, i % 3 ? '#b6e83a' : '#ffc93a']), { schaduw: false });
  groep.add(boot, vissen, wormen, bouwStraal(THREE));

  // per soort een eigen kist met deksel (twee gave, een versleten, een kapotte), doeken, edelstenen en kruisen
  const nul = (n) => Array.from({ length: n }, () => [0, -5, 0]), kisten = {}, deksels = {};
  for (const soort of SOORTEN) { const [kg, dg] = bouwKist(THREE, soort), n = soort === 3 ? 2 : 1; kisten[soort] = strooi(THREE, kg, nul(n)); deksels[soort] = strooi(THREE, dg, nul(n)); groep.add(kisten[soort], deksels[soort]); }
  const doeken = strooi(THREE, bouwDoek(THREE), nul(4), { schaduw: false });
  const facet = v.draai([[0, -0.46], [0.42, 0.06], [0.29, 0.26], [0, 0.26]], 8).toNonIndexed(); facet.computeVertexNormals();
  const stenen = strooi(THREE, new Bouwer(THREE).voeg(facet, { kleur: '#ffffff', ruw: 0.08, gloei: 0.2, tint: (c, p, n, _, c2) => c2.setScalar(0.5 + 0.55 * max(0, n.y) + 0.45 * abs(n.x)) }).geo(), Array.from({ length: 12 }, (_, i) => [0, -5, 0, 1, 0, STEEN[i % 3]]));
  const kb = new Bouwer(THREE).voeg(new THREE.RingGeometry(0.62, 0.74, 32).rotateX(-PI / 2), { pos: [0, 0.018, 0], kleur: '#ffffff', gloei: 0.2 });
  for (const q of [-1, 1]) kb.voeg(v.blok(0.8, 0.05, 0.18, 0.024, 1), { pos: [0, 0.022, 0], rot: [0, q * PI / 4, 0], kleur: '#ffffff', gloei: 0.15, ruw: 0.5 });
  const kruis = strooi(THREE, kb.geo(), Array.from({ length: 4 }, () => [0, -5, 0, 1, 0, '#e8603c']), { schaduw: false });
  groep.add(doeken, stenen, kruis);

  const zetPlek = (m, i, x, y, z, s = 1, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(0, ry, rz); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true; };
  const klep = [0, 0, 0, 0], vaart = [0, 0, 0, 0], hup = [-9, -9, -9, -9], bezetWas = [false, false, false, false];
  let plaatsen = false, openWas = false, dichtWas = false, gejuicht = false, druppel = 0, glans = 0, spat = 0, schitter = 0, onthul = -9, rondeWas = 0;

  return {
    zet(staat) {
      const open = staat.fase === 'open', dicht = staat.fase === 'dicht', k = klok.tijd.value, sinds = OPEN - staat.rest, voorbij = staat.t > 0 && klaar(staat), winnaars = voorbij ? rangorde(staat)[0] : [];
      const plek = kistPlekken(staat.spelers.length), STA = sta(staat.spelers.length);
      if (!plaatsen) { plaatsen = true; groep.add(bouwPlaatsen(THREE, plek)); }
      if (dichtWas && !dicht) { onthul = k; for (const [x, z] of plek) fx.sterren(x, 1.6, z + 0.5, '#fff2c0'); }
      dichtWas = dicht;
      if (staat.ronde !== rondeWas) { rondeWas = staat.ronde; klep.fill(0); vaart.fill(0); }
      const flits = staat.fase === 'kies' && k > schitter;
      if (flits) schitter = k + 0.16;
      const teller = { 3: 0, 1: 0, 0: 0 };
      plek.forEach(([x, z], i) => {
        const wie = staat.spelers.find((s) => s.kist === i), n = staat.inhoud[i], j = teller[n]++;
        if (wie && !bezetWas[i]) { hup[i] = k; fx.sterren(x, 1.3, z + 0.5); }
        bezetWas[i] = !!wie;
        // deksel met een veertje; een gekozen kist hupst en rammelt tot hij opengaat
        vaart[i] = (vaart[i] + ((open ? -1.95 : 0) - klep[i]) * 0.11) * 0.74; klep[i] = min(0, klep[i] + vaart[i]);
        const ram = wie && !open ? abs(sin(k * 9 + i)) * 0.06 : 0, plet = max(0, 1 - (k - hup[i]) * 3) * 0.16;
        // een gave kist veert vrolijk, de versleten staat stil, de kapotte hangt scheef
        const veer = n === 3 && !wie && !dicht ? abs(sin(k * 5 + i * 2)) * 0.16 : 0, zak = n === 0 ? 0.15 : 0, groot = dicht ? 0.001 : MAAT;
        o.position.set(x, VOET + ram + veer + zak * 0.7, z); o.rotation.set(0, ram ? sin(k * 18 + i) * 0.02 : 0, -zak); o.scale.set(groot * (1 + plet * 0.6), groot * (1 - plet), groot * (1 + plet * 0.6)); o.updateMatrix(); kisten[n].setMatrixAt(j, o.matrix);
        o2.position.set(0, 0.82, -0.65); o2.rotation.set(klep[i] - ram * 0.9 - (n === 0 ? 0.08 : 0), 0, n === 1 ? 0.07 : 0); o2.updateMatrix(); deksels[n].setMatrixAt(j, M.multiplyMatrices(o.matrix, o2.matrix));
        // het doek vliegt op het startsein omhoog
        const weg = klem((k - onthul) / 0.25);
        if (dicht) zetPlek(doeken, i, x, VOET, z);
        else if (weg < 1) zetPlek(doeken, i, x, VOET + weg * 3, z, 1 - weg * 0.95, weg * 2);
        else zetPlek(doeken, i, 0, -5, 0, 0.001);
        if (flits && n === 3 && !wie) fx.spuit('ster', x + (Math.random() - 0.5) * 2.1, 0.4 + Math.random() * 1.3, z + 0.85, { n: 1, kleur: '#ffffff', snel: 0, omhoog: 0.25, val: 0, duur: 0.45, maat: 0.55, spreid: 0 });
        if (flits && n === 0 && Math.random() < 0.15) fx.spuit('wolk', x + (Math.random() - 0.5) * 1.6, 0.35, z + 0.8, { n: 1, kleur: '#8d857b', snel: 0.2, omhoog: 0.3, val: 0, duur: 0.9, maat: 0.45 });
        kruis.setColorAt(i, kleur.set(wie ? figuurInfo(wie.figuur).kleur : '#e8603c')); zetPlek(kruis, i, STA[i][0], dicht ? -5 : 0, STA[i][1], wie ? 1.15 : 1);
        for (let q = 0; q < 3; q++) {               // stenen springen er een voor een uit en blijven draaien
          const u = klem((sinds - 0.22 - q * 0.14) / 0.5), e = 1 - (1 - u) ** 3;
          if (!open || q >= n || u === 0) zetPlek(stenen, i * 3 + q, 0, -5, 0, 0.001);
          else zetPlek(stenen, i * 3 + q, x + (q - (n - 1) / 2) * 0.95 * e, 0.8 + 2.15 * e + sin(u * PI) * 0.9 + 0.07 * sin(k * 4 + q * 1.4), z + 0.75 * e, 0.45 + 0.62 * e, k * 2.4 + q, 0.14 * sin(k * 2 + q));
        }
        if (open && !openWas) {
          if (n) { fx.vonken(x, 1.2, z); fx.spuit('ster', x, 1.1, z, { n: 5 + n * 5, kleur: ['#ffe27a', '#fff6cf', STEEN[i % 3]], snel: 1.8, omhoog: 4.2, val: 6, duur: 1.1, maat: 0.34, spreid: 0.5 }); }
          else fx.spuit('wolk', x, 1.1, z, { n: 12, kleur: ['#cdbfae', '#a99c92'], snel: 1, omhoog: 1.6, val: 0.4, duur: 1.3, maat: 0.8, spreid: 0.6 });
          if (n === 3) fx.confetti(x, 1.8, z + 0.4);
        }
      });
      for (const soort of SOORTEN) kisten[soort].instanceMatrix.needsUpdate = deksels[soort].instanceMatrix.needsUpdate = true;
      kruis.instanceColor.needsUpdate = true; openWas = open;
      for (const s of staat.spelers) {
        if (!poppen.has(s.id)) { const houder = new THREE.Group(), figuur = maakFiguur(s.figuur, THREE); houder.add(figuur, spelerRing(THREE, figuurInfo(s.figuur).kleur)); houder.position.set(s.x, 0, s.z); groep.add(houder); poppen.set(s.id, { houder, figuur }); }
        const { houder, figuur } = poppen.get(s.id), n = open && sinds > 0.45 ? staat.inhoud[s.kist] : -1, d = s.kijk - houder.rotation.y;
        houder.position.x += (s.x - houder.position.x) * 0.35; houder.position.z += (s.z - houder.position.z) * 0.35; houder.rotation.y += atan2(sin(d), cos(d)) * 0.25;
        stand(figuur, voorbij ? (winnaars.includes(s.id) ? 'juich' : '') : n >= 2 ? 'juich' : n === 0 ? 'baal' : '');
      }
      if (voorbij && !gejuicht) { gejuicht = true; for (const s of staat.spelers) if (winnaars.includes(s.id)) fx.confetti(s.x, 1.9, s.z); }

      // omgeving op de gedeelde klok
      boot.position.set(BOOT[0] + sin(k * 0.3) * 0.25, -0.72 + sin(k * 1.3) * 0.06, BOOT[1] + sin(k * 0.23) * 0.15); boot.rotation.set(sin(k * 1.1) * 0.06, 0.35 + sin(k * 0.27) * 0.14, sin(k * 0.9) * 0.04);
      WORM.forEach(([x, y, z, f], i) => zetPlek(wormen, i, x + sin(k * 0.5 + f) * 0.9, y + sin(k * 0.9 + f * 2) * 0.35, z + cos(k * 0.4 + f) * 0.8, 0.6 + 0.5 * sin(k * 2.2 + f * 3)));
      VIS.forEach(([x, z, kop, elke], i) => {
        const u = ((k + i * 2.6) % elke) / 0.95, hoog = u < 1;
        if (hoog !== inLucht[i]) { inLucht[i] = hoog; fx.plons(x + (hoog ? -0.9 : 0.9) * kop, -0.8, z); }
        zetPlek(vissen, i, x + kop * (u * 1.8 - 0.9), hoog ? -0.95 + sin(u * PI) * 1.35 : -5, z, 1.35, 0, -kop * (0.35 + u * 2.4));
      });
      if (k > spat) { spat = k + 0.12; fx.spuit('druppel', VAL[0] + 0.1, -0.7, VAL[1] + (Math.random() - 0.5) * 1.5, { n: 2, kleur: ['#e8fffb', '#a5f2f0'], snel: 0.9, omhoog: 1.9, val: 7, duur: 0.6, maat: 0.16 }); }
      if (k > druppel) {                            // druppel uit het plafond, en stof in de lichtstraal
        druppel = k + 0.9; fx.spuit('ring', (Math.random() - 0.5) * 11, -0.78, -6.6 - Math.random() * 3.6, { n: 1, kleur: '#d6fffa', snel: 0, omhoog: 0, val: 0, duur: 1.3, maat: 0.9, spreid: 0 });
        fx.spuit('ster', EILAND[0] + (Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 3, EILAND[1], { n: 1, kleur: '#fff2c0', snel: 0.1, omhoog: 0.1, val: 0, duur: 1.6, maat: 0.22 });
      }
      if (k > glans) { glans = k + 0.55; const [x, z] = Math.random() < 0.5 ? [-10.2, -1.4] : [10.5, -2.2]; fx.spuit('ster', x + (Math.random() - 0.5) * 1.6, 0.6, z + (Math.random() - 0.5) * 1.4, { n: 1, kleur: '#fff6cf', snel: 0, omhoog: 0.2, val: 0, duur: 0.8, maat: 0.4 }); }
    },
    weg() { thema.weg(); ruimOp(groep); poppen.clear(); },
  };
}
