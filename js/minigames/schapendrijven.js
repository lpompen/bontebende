// Schapen drijven: ieder heeft een eigen hok. Een schaap loopt recht van je af; drijf het door de opening naar binnen.
// Binnen is binnen. Een goudkleurig schaap met een bel telt drie en wordt vooraf aangekondigd.
import { Bouwer, bloem, glad, graspol, klok, maakEffecten, maakGrond, maakHorizon, mix, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'schapendrijven', titel: 'Schapen drijven', uitleg: 'Loop achter de schapen en drijf ze in jouw hok!', duurSec: 45 };

const { sin, cos, abs, min, max, hypot, atan2, sign, random, PI } = Math;
const LOOP = 5, SCHRIK = 2.1, VLUCHT = 1.8, VLUCHT_BIJ = 1.6, SPRONG = 1.1, AANKONDIGING = 3;
const MOND = 5, DIEP = 7.1, DIK = 0.35;               // hok: |x| van de opening tot de achtermuur; straal van een schaap
const klem = (v, g) => max(-g, min(g, v));
const tussen = (a, b) => a + random() * (b - a);
const afstand = (a, b) => hypot(a.x - b.x, a.z - b.z);
const los = (staat) => staat.schapen.filter((q) => !q.in);
const rond = (v) => Math.round(v * 1000) / 1000;       // houdt het netwerkbericht klein

// Twee spelers: links en rechts. Drie of vier: de hoeken, die liggen allemaal even ver van het midden.
function hokken(n) {
  const alle = n === 2
    ? [{ sx: -1, cz: 0, half: 1.6 }, { sx: 1, cz: 0, half: 1.6 }]
    : [-1, 1].flatMap((sz) => [-1, 1].map((sx) => ({ sx, cz: sz * 2.7, half: 1.45 })));
  for (let i = alle.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [alle[i], alle[j]] = [alle[j], alle[i]]; }
  return alle.slice(0, n);
}

function nieuwSchaap(staat, x, z, goud = false) {
  const q = { x, z, vx: 0, vz: 0, kijk: tussen(-PI, PI), bang: false, rust: 0, dx: x, dz: z, goud, sprong: 0, van: null, naar: null, in: null, nr: 0 };
  staat.schapen.push(q);
  return q;
}
// Over het achterste muurtje het veld in.
function springIn(staat, naar, goud) {
  const q = nieuwSchaap(staat, naar.x * 0.5, -5.2, goud);
  q.sprong = SPRONG; q.van = [q.x, q.z]; q.naar = [naar.x, naar.z]; q.kijk = atan2(naar.x - q.x, naar.z - q.z);
}
const landPlek = () => ({ x: tussen(-2, 2), z: tussen(-1.6, 1.4) });

export function start(spelers) {
  const n = spelers.length, hok = hokken(n);
  const staat = {
    t: 0, tekst: '', volgende: 2, komt: null, goud: [tussen(11, 15), tussen(27, 31)], schapen: [],
    spelers: spelers.map((s, i) => ({
      ...s, score: 0, vorm: i, hok: hok[i], x: hok[i].sx * 3.9, z: hok[i].cz, kijk: -hok[i].sx * PI / 2,
      vaart: tussen(0.74, 0.98), gril: tussen(1, 30),
    })),
  };
  for (let i = 0; i < 2 * n + 1; i++) nieuwSchaap(staat, tussen(-2.6, 2.6), tussen(-2.2, 2.2));
  return staat;
}

function loopSchaap(staat, q, dt) {
  let x = 0, z = 0, dichtst = SCHRIK;
  for (const s of staat.spelers) {
    const d = afstand(q, s);
    if (d >= SCHRIK || d === 0) continue;
    const w = (1 - d / SCHRIK) / d;
    x += (q.x - s.x) * w; z += (q.z - s.z) * w; dichtst = min(dichtst, d);
  }
  let vx = 0, vz = 0;
  q.bang = dichtst < SCHRIK;
  if (q.bang) {
    const l = hypot(x, z), v = VLUCHT + VLUCHT_BIJ * (1 - dichtst / SCHRIK);
    if (l > 0.02) { vx = x / l * v; vz = z / l * v; }
    q.rust = 4; q.dx = q.x; q.dz = q.z;
  } else if (q.rust > 0) q.rust -= dt;                   // even grazen waar je hem liet staan
  else {
    if (hypot(q.dx - q.x, q.dz - q.z) < 0.2) { if (random() < dt * 0.6) { q.dx = tussen(-3, 3); q.dz = tussen(-2.2, 2.2); } }
    else { const l = hypot(q.dx - q.x, q.dz - q.z); vx = (q.dx - q.x) / l * 0.6; vz = (q.dz - q.z) / l * 0.6; }
  }
  const k = min(1, dt * 9);                              // vloeiend: nooit een plotselinge sprong
  q.vx += (vx - q.vx) * k; q.vz += (vz - q.vz) * k;
  q.x += q.vx * dt; q.z += q.vz * dt;
  if (hypot(q.vx, q.vz) > 0.15) q.kijk = atan2(q.vx, q.vz);
}

// Muurtjes van de hokken, en binnen is binnen. oudZ = waar het schaap vandaan kwam.
function bijHok(staat, q, oudZ) {
  for (const s of staat.spelers) {
    const { sx, cz, half } = s.hok, diep = sx * q.x;
    if (diep <= MOND - DIK || abs(q.z - cz) >= half + DIK) continue;
    if (abs(oudZ - cz) < half - 0.1) {                   // recht voor de opening
      if (diep < MOND + 0.1) continue;
      q.nr = staat.schapen.filter((p) => p.in === s.id).length;
      q.in = s.id;
      for (const k of ['vx', 'vz', 'bang', 'rust', 'dx', 'dz', 'sprong', 'van', 'naar']) delete q[k];   // binnen hoeft dat niet meer over het wifi
      s.score += q.goud ? 3 : 1;
      return;
    }
    if (diep - (MOND - DIK) < half + DIK - abs(q.z - cz)) q.x = sx * (MOND - DIK);
    else q.z = cz + sign(oudZ - cz) * (half + DIK);
  }
}

// Een binnen schaap loopt rustig naar zijn graasplek in het hok.
function graas(staat, q, dt) {
  const s = staat.spelers.find((p) => p.id === q.in), { nr } = q;
  const doel = { x: s.hok.sx * (DIEP - 0.4 - (nr % 3) * 0.65), z: s.hok.cz + ((Math.floor(nr / 3) % 4) - 1.5) * 0.65 };
  const d = afstand(doel, q);
  if (d > 0.05) { const v = min(d, 2.5 * dt) / d; q.kijk = atan2(doel.x - q.x, doel.z - q.z); q.x += (doel.x - q.x) * v; q.z += (doel.z - q.z) * v; }
}

// Eerst alle duwtjes verzamelen, dan verrekenen: de volgorde doet er niet toe.
function uiteen(lijst, ruimte) {
  const duw = lijst.map(() => [0, 0]);
  for (let i = 0; i < lijst.length; i++) for (let j = i + 1; j < lijst.length; j++) {
    const a = lijst[i], b = lijst[j], d = afstand(a, b);
    if (d >= ruimte || d === 0) continue;
    const k = (ruimte - d) / d * 0.25, x = (a.x - b.x) * k, z = (a.z - b.z) * k;
    duw[i][0] += x; duw[i][1] += z; duw[j][0] -= x; duw[j][1] -= z;
  }
  lijst.forEach((a, i) => { a.x += duw[i][0]; a.z += duw[i][1]; });
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  for (const s of staat.spelers) {
    const { x, y } = invoer[s.id], n = max(1, hypot(x, y));
    s.x += x / n * LOOP * dt; s.z -= y / n * LOOP * dt;
    if (x || y) s.kijk = atan2(x, -y);
  }
  uiteen(staat.spelers, 1);
  for (const s of staat.spelers) { s.x = klem(s.x, 7.6); s.z = klem(s.z, 4.5); }

  const oud = staat.schapen.map((q) => q.z);
  for (const q of staat.schapen) {
    if (q.in) graas(staat, q, dt);
    else if (q.sprong > 0) {
      q.sprong = max(0, q.sprong - dt);
      const u = 1 - q.sprong / SPRONG; q.x = mix(q.van[0], q.naar[0], u); q.z = mix(q.van[1], q.naar[1], u);
      if (!q.sprong) { q.dx = q.x; q.dz = q.z; q.rust = 1; }
    } else loopSchaap(staat, q, dt);
  }
  const vrij = los(staat).filter((q) => !q.sprong);
  uiteen(vrij, 0.8);
  staat.schapen.forEach((q, i) => {
    if (q.in || q.sprong) return;
    // de schapen blijven een stap van de rand: je kunt er altijd nog achter komen
    q.x = klem(q.x, 6.6); q.z = klem(q.z, 3.8);
    bijHok(staat, q, oud[i]);
  });

  const n = staat.spelers.length;
  if (staat.t >= staat.volgende && staat.t < meta.duurSec - 4 && los(staat).length < 2 * n + 1) {
    springIn(staat, landPlek(), false);
    staat.volgende = staat.t + tussen(4.5, 5.5) / n;
  }
  if (staat.komt) {
    staat.komt.rest -= dt;
    if (staat.komt.rest <= 0) { springIn(staat, staat.komt, true); staat.komt = null; }
  } else if (staat.goud.length && staat.t >= staat.goud[0] - AANKONDIGING) {
    staat.goud.shift(); staat.komt = { ...landPlek(), rest: AANKONDIGING };
  }
  staat.tekst = staat.komt ? 'Gouden schaap op komst!' : '';
  for (const q of staat.schapen) for (const k of ['x', 'z', 'vx', 'vz', 'kijk', 'rust', 'dx', 'dz', 'sprong']) if (k in q) q[k] = rond(q[k]);
  for (const s of staat.spelers) { s.x = rond(s.x); s.z = rond(s.z); s.kijk = rond(s.kijk); }
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec;

export function rangorde(staat) {
  const scores = [...new Set(staat.spelers.map((s) => s.score))].sort((a, b) => b - a);
  return scores.map((p) => staat.spelers.filter((s) => s.score === p).map((s) => s.id));
}

export function bot(staat, spelerId) {
  const s = staat.spelers.find((p) => p.id === spelerId), { sx, cz, half } = s.hok;
  const naarMond = (q) => ({ x: sx * (abs(q.z - cz) < half - 0.4 || sx * q.x < MOND - 1.7 ? MOND + 0.8 : MOND - 1.9), z: cz });
  let q = null, best = Infinity;
  for (const [i, p] of staat.schapen.entries()) {
    if (p.in || p.sprong) continue;
    const d = afstand(s, p);
    let c = d + afstand(p, naarMond(p)) * 0.8 - (p.goud ? 5 : 0) + sin(i * s.gril) * 1.2;
    if (staat.spelers.some((o) => o !== s && afstand(o, p) < d - 0.5)) c += 2.5;   // daar is een ander al bezig
    if (c < best) { best = c; q = p; }
  }
  let dx, dz;
  if (staat.komt && (!q || best > 6)) { dx = staat.komt.x - s.x; dz = staat.komt.z - 1.5 - s.z; }
  else if (!q) { dx = sx * 2 - s.x; dz = -s.z; }
  else {
    const m = naarMond(q), l = hypot(m.x - q.x, m.z - q.z) || 1, ux = (m.x - q.x) / l, uz = (m.z - q.z) / l;
    const d = afstand(s, q) || 1, ax = (s.x - q.x) / d, az = (s.z - q.z) / d, achter = -(ax * ux + az * uz);
    if (achter > 0.8) {                                  // erachter: duwen, met een beetje bijsturen
      dx = q.x - ux * 0.9 - s.x + ux * 0.8; dz = q.z - uz * 0.9 - s.z + uz * 0.8;
    } else {                                             // eromheen, buiten zijn schrikafstand
      const hoek = atan2(az, ax), doel = atan2(-uz, -ux), draai = atan2(sin(doel - hoek), cos(doel - hoek));
      const h = hoek + klem(draai, 0.9), r = d > SCHRIK + 0.5 ? 1.5 : SCHRIK;
      dx = q.x + cos(h) * r - s.x; dz = q.z + sin(h) * r - s.z;
    }
  }
  const l = hypot(dx, dz), v = l > 0.25 ? s.vaart / l : 0;
  return { x: dx * v, y: -dz * v, actie: false };
}

// ---------------------------------------------------------------- beeld: een weide in de heuvels, laat in de ochtend
const THEMA = {
  zenit: '#3d86d8', midden: '#93ccf0', kim: '#e9f5e4', zon: [-8, 13, 6], zonKleur: '#fff0cc', zonKracht: 2.9, gloed: [-0.5, 0.4, -1], gloedKleur: '#fff4c8',
  hemel: '#e2f1ff', bodem: '#7d8a52', vulKracht: 0.85, rand: '#ffe9b8', randKracht: 0.9, mist: [36, 150], mistKleur: '#cfe6d8', wolk: 0.7, schaduw: 13,
};
const MAX = 70;                                           // meer schapen dan dit komt in geen ronde voor
const zichtbaar = (q) => q.in ? 0.72 : 1;

function bouwWeide(THREE, b, l, r) {
  const v = vormen(THREE), s = stukken(THREE);
  b.voeg(v.rooster(20, 30, (u, w) => [(w - 0.5) * 16.4, 0.01 + 0.015 * sin(u * 13) * sin(w * 19), (u - 0.5) * 10.4]), { laag: 'gras', maat: 2.2, relief: 0.6, kleur: '#82bd4e', kleur2: '#a6d466', ruw: 0.95 });
  // modderige landingsplek in het midden
  b.voeg(new THREE.CircleGeometry(1.7, 28).rotateX(-PI / 2), { pos: [0, 0.028, 0], schaal: [1.5, 1, 1], laag: 'zand', kleur: '#b9a765', kleur2: '#93b455', ruw: 1 });
  // boerderij rechtsachter en molenheuvel linksachter
  b.voeg(v.blok(3, 1.3, 2, 0.08, 1), { pos: [9.4, 0.65, -8], rot: [0, -0.3, 0], laag: 'steen', maat: 1.4, kleur: '#f1e3c4', kleur2: '#c9b48d', ruw: 0.9 });
  b.voeg(v.staaf(1.5, 0.05, 3.3, 4), { pos: [9.4, 1.75, -8], rot: [0, -0.3, PI / 2], schaal: [0.62, 1, 1], laag: 'hout', maat: 1, kleur: '#b5523a', kleur2: '#7d3528', ruw: 0.8 });
  for (const k of [-0.9, 0, 0.9]) b.voeg(v.blok(0.45, k ? 0.45 : 0.8, 0.1, 0.03, 1), { pos: [9.4 + k * 0.96 + 0.3, k ? 0.75 : 0.42, -8 + k * 0.28 + 0.98], rot: [0, -0.3, 0], kleur: k ? '#7fc4e8' : '#6b4526', gloei: k ? 0.2 : 0 });
  b.voeg(v.draai([[0.95, 0], [0.8, 0.9], [0.62, 2], [0, 2.05]], 12), { pos: [-10, 0, -8], laag: 'steen', maat: 1.2, kleur: '#e9e2d2', kleur2: '#b7ac97', ruw: 0.9 });
  b.voeg(v.kegel(0.85, 0.75, 12), { pos: [-10, 2.35, -8], laag: 'hout', maat: 0.8, kleur: '#a8503a', kleur2: '#6f3022' });
  b.voeg(v.blok(0.5, 0.8, 0.12, 0.05, 1), { pos: [-10, 0.4, -7.08], kleur: '#6b4526' });
  // bomen, struiken, keien, tonnen en hooi in ongelijke groepjes
  for (const [x, z, m, k] of [[-13, -5, 1.2, 1], [-12.2, -6.6, 0.9, 2], [-5, -9.5, 0.8, 3], [12.5, -4.5, 1.1, 4], [13.6, -2.4, 0.8, 5], [-12.8, 3.5, 1, 6], [12.6, 4.6, 0.9, 8]]) s.boom(b, [x, 0, z], m, k);
  for (const [x, z, k] of [[-9.6, -2, '#fff1a8'], [-3, -6.6, '#ff9dc0'], [3.4, -6.4, '#fff1a8'], [9.8, 2.8, '#ff9dc0'], [-9.4, 5, '']]) s.struik(b, [x, 0, z], 0.8, abs(x * 7) | 0, { bloem: k });
  for (const [x, z, m] of [[-9.1, -4.6, 0.8], [8.9, -5.4, 1], [9.2, -4.7, 0.5], [-9.9, 2.9, 0.6], [1.8, -7.6, 0.6]]) s.kei(b, [x, 0, z], m, abs(x * 3) | 0, { mos: '#6fa646' });
  s.ton(b, [7.6, 0, -6.4], 1); s.ton(b, [8.2, 0, -6.1], 0.8);
  for (const [x, z, a] of [[-7, -6.4, 0.4], [-6.1, -6.8, -0.2], [9.4, 0.9, 1.4]]) b.voeg(v.staaf(0.45, 0.45, 0.75, 14), { pos: [x, 0.45, z], rot: [PI / 2, 0, a], laag: 'vezel', maat: 0.8, kleur: '#e6bd52', kleur2: '#b98e34', ruw: 1 });
  for (const [x, k] of [[-8.6, '#ff6d6d'], [6.6, '#ffd23f']]) s.vlag(b, l, [x, 0, -6], 1.6, k);
  s.slinger(b, l, [7.9, 1.5, -6.9], [10.6, 1.4, -6.2], { n: 7, door: 0.25, maat: 0.28 });
}

// Stapelmuurtje van (x0,z0) naar (x1,z1): voegt stenen toe aan de lijst voor strooi.
function muur(stenen, r, x0, z0, x1, z1, hoog = 1) {
  const n = Math.ceil(hypot(x1 - x0, z1 - z0) / 0.46);
  for (let i = 0; i <= n; i++) {
    const x = mix(x0, x1, i / n), z = mix(z0, z1, i / n);
    stenen.push([x + (r() - 0.5) * 0.06, 0.1 * hoog, z + (r() - 0.5) * 0.06, (0.85 + r() * 0.3) * hoog, r() * 6, ['#b8b3a6', '#a59f93', '#c7c0ae'][i % 3]]);
    if (i < n) stenen.push([mix(x0, x1, (i + 0.5) / n), 0.29 * hoog, mix(z0, z1, (i + 0.5) / n), (0.6 + r() * 0.2) * hoog, r() * 6, ['#d2ccba', '#b1ab9c'][i % 2]]);
  }
}

// De vorm die bij een speler hoort, zodat je hok niet alleen aan de kleur te herkennen is.
function teken(THREE, nr) {
  const v = vormen(THREE);
  return [() => v.bol(0.3, 14, 10), () => new THREE.BoxGeometry(0.48, 0.48, 0.48), () => v.kegel(0.36, 0.55, 3), () => new THREE.OctahedronGeometry(0.38)][nr % 4]();
}
const VLOERVORM = [(T) => new T.CircleGeometry(0.6, 24), (T) => new T.PlaneGeometry(1.05, 1.05), (T) => new T.CircleGeometry(0.75, 3, PI / 2), (T) => new T.CircleGeometry(0.75, 4, 0)];

function bouwSchaap(THREE) {
  const v = vormen(THREE), lijf = new Bouwer(THREE), kop = new Bouwer(THREE), oren = new Bouwer(THREE);
  const wol = { laag: 'mos', maat: 0.28, relief: 0.6, kleur: '#ffffff', kleur2: '#e4ddd2', ruw: 1 };
  lijf.voeg(v.kei(0.34, 2, 0, 8, 6), { ...wol, pos: [0, 0.46, -0.03], schaal: [1, 0.92, 1.2] });
  for (const [x, y, z, m] of [[-0.18, 0.6, -0.2, 0.18], [0.17, 0.62, 0.02, 0.19], [0, 0.55, -0.4, 0.15]]) lijf.voeg(v.kei(m, 5, 0, 6, 4), { ...wol, pos: [x, y, z] });
  for (const x of [-0.17, 0.17]) for (const z of [-0.24, 0.22]) lijf.voeg(v.staaf(0.05, 0.06, 0.32, 5), { pos: [x, 0.16, z], kleur: '#4a3b3d' });
  kop.voeg(v.bol(0.17, 9, 7), { pos: [0, 0.05, 0.12], schaal: [0.92, 1, 1.15], kleur: '#5b4a4c', ruw: 0.8 });
  kop.voeg(v.kei(0.11, 9, 0, 6, 4), { ...wol, pos: [0, 0.2, 0.08] });
  for (const k of [-1, 1]) {
    kop.voeg(v.bol(0.045, 6, 4), { pos: [k * 0.08, 0.09, 0.27], kleur: '#fefefe', ruw: 0.3 });
    kop.voeg(v.bol(0.025, 5, 3), { pos: [k * 0.08, 0.09, 0.31], kleur: '#1a1418' });
    oren.voeg(v.bol(0.09, 6, 4), { pos: [k * 0.2, 0, 0], rot: [0, 0, -k * 0.35], schaal: [1.5, 0.45, 0.8], kleur: '#7a6264' });
  }
  return { lijf: lijf.geo(), kop: kop.geo(), oren: oren.geo() };
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(47), poppen = new Map();
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE), fx = maakEffecten(THREE, 520);
  bouwWeide(THREE, b, l, r);
  groep.add(maakGrond(THREE, { kleur: '#6fae43', kleur2: '#97ca55', vlak: 12, heuvel: 3.5, y: -0.02 }), maakHorizon(THREE, 'heuvels', { hoogte: 15, zaad: 3 }), b.mesh(), l.mesh({ dubbel: true }), fx.mesh);

  const vlinder = new THREE.Object3D(), o = new THREE.Object3D(), kopO = new THREE.Object3D(), oorO = new THREE.Object3D(), belO = new THREE.Object3D();
  o.add(kopO, belO); kopO.add(oorO); kopO.position.set(0, 0.55, 0.36); oorO.position.set(0, 0.14, 0.08); belO.position.set(0, 0.34, 0.45);
  const schaap = bouwSchaap(THREE), weg0 = Array.from({ length: MAX }, () => [0, -9, 0, 0, 0, '#fffaf0']);
  const lijven = strooi(THREE, schaap.lijf, weg0), koppen = strooi(THREE, schaap.kop, weg0.map((p) => p.slice(0, 5))), oren = strooi(THREE, schaap.oren, weg0.map((p) => p.slice(0, 5)), { schaduw: false });
  const belGeo = new Bouwer(THREE).voeg(v.draai([[0.14, 0], [0.11, 0.04], [0.08, 0.14], [0, 0.18]], 10), { kleur: '#ffb21f', metaal: 0.7, ruw: 0.25, gloei: 0.4 }).voeg(v.ring(0.17, 0.025, 14, 6), { pos: [0, 0.2, -0.05], rot: [PI / 2, 0, 0], kleur: '#d9342b' }).geo();
  const bellen = strooi(THREE, belGeo, weg0.slice(0, 3).map((p) => p.slice(0, 5)), { schaduw: false });
  groep.add(lijven, koppen, oren, bellen);

  // molenwieken
  const wb = new Bouwer(THREE);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2; wb.voeg(v.blok(0.1, 1.6, 0.06, 0.02, 1), { pos: [-sin(a) * 0.8, cos(a) * 0.8, 0], rot: [0, 0, a], kleur: '#8a5f37' }).voeg(v.blok(0.4, 1.15, 0.03, 0.01, 1), { pos: [-sin(a) * 0.95 + cos(a) * 0.2, cos(a) * 0.95 + sin(a) * 0.2, 0], rot: [0, 0, a], laag: 'stof', kleur: '#fff6e4', kleur2: '#d9cbb0' }); }
  const wieken = wb.mesh(); wieken.position.set(-10, 1.95, -7.05); groep.add(wieken);

  // bloemen, gras en vlinders
  const bloemen = [], pollen = [];
  for (let i = 0; i < 48; i++) {
    const a = r() * 2 * PI, k = 8.6 + r() * 6;
    bloemen.push([cos(a) * k * 1.05, 0, sin(a) * k * 0.72, 0.9 + r() * 0.8, r() * 6, ['#ff8fb8', '#ffffff', '#ffd23f', '#b9a4ff'][i % 4]]);
    pollen.push([cos(a + 1) * (8.4 + r() * 6), 0, sin(a + 1) * (6 + r() * 4), 0.7 + r() * 0.8, r() * 6]);
  }
  for (let i = 0; i < 12; i++) bloemen.push([(r() - 0.5) * 15, -0.16, (r() - 0.5) * 9, 0.7, r() * 6, i % 2 ? '#ffffff' : '#ffe26a']);
  const vleugel = new Bouwer(THREE); for (const k of [-1, 1]) vleugel.voeg(new THREE.CircleGeometry(0.13, 6).rotateX(-PI / 2), { pos: [k * 0.12, 0, 0], kleur: '#ffffff', gloei: 0.25 });
  const vlinders = strooi(THREE, vleugel.geo(), Array.from({ length: 9 }, (_, i) => [0, 1, 0, 1, 0, ['#ffb02e', '#ff7fb0', '#9fd8ff'][i % 3]]), { dubbel: true, schaduw: false });
  groep.add(strooi(THREE, bloem(THREE), bloemen, { dubbel: true, schaduw: false }), strooi(THREE, graspol(THREE), pollen, { dubbel: true, schaduw: false }), vlinders);

  // gouden landingsring tijdens de aankondiging
  const ringB = new Bouwer(THREE); for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; ringB.voeg(v.blok(0.4, 0.05, 0.15, 0.02, 1), { pos: [cos(a) * 0.9, 0.08, sin(a) * 0.9], rot: [0, PI / 2 - a, 0], kleur: '#ffc21f', gloei: 1 }); }
  ringB.voeg(v.kegel(0.25, 0.5, 4), { pos: [0, 1.5, 0], rot: [PI, 0, 0], kleur: '#ffc21f', gloei: 0.9 });
  const ring = ringB.mesh({ schaduw: false }); ring.visible = false; groep.add(ring);

  let hekken = null, muren = [];
  // Muren, vlaggen en tekens hangen af van wie waar zit: pas bij de eerste zet.
  function bouwHokken(staat) {
    const h = new Bouwer(THREE), hl = new Bouwer(THREE), stenen = [], s = stukken(THREE), q = toeval(9);
    muur(stenen, q, -8.1, -4.75, 8.1, -4.75, 0.8); muur(stenen, q, -8.1, 5, -6.4, 5, 0.6); muur(stenen, q, 6.4, 5, 8.1, 5, 0.6); muur(stenen, q, -8.1, -4.4, -8.1, 4.6, 0.8); muur(stenen, q, 8.1, -4.4, 8.1, 4.6, 0.8);
    hekken = staat.spelers.map((p) => {
      const { sx, cz, half } = p.hok, kleur = figuurInfo(p.figuur).kleur, z0 = cz - half, z1 = cz + half, licht = new THREE.Color(kleur).lerp(new THREE.Color('#fff6da'), 0.45).getStyle();
      for (const z of [z0, z1]) { muur(stenen, q, sx * MOND, z, sx * DIEP, z); muren.push([sx * MOND, z, sx * DIEP, z]); }
      muur(stenen, q, sx * DIEP, z0, sx * DIEP, z1); muren.push([sx * DIEP, z0, sx * DIEP, z1]);
      h.voeg(new THREE.PlaneGeometry(DIEP - MOND, half * 2).rotateX(-PI / 2), { pos: [sx * (MOND + DIEP) / 2, 0.035, cz], laag: 'vezel', maat: 0.9, kleur: licht, kleur2: kleur, ruw: 1 });
      h.voeg(VLOERVORM[p.vorm % 4](THREE).rotateX(-PI / 2), { pos: [sx * (MOND + DIEP) / 2, 0.05, cz], kleur, ruw: 0.8 });
      for (const z of [z0, z1]) h.voeg(v.staaf(0.13, 0.11, 0.8, 8), { pos: [sx * MOND, 0.4, z], laag: 'hout', uv: [0.4, 1], kleur }).voeg(teken(THREE, p.vorm), { pos: [sx * MOND, 1.02, z], schaal: 0.62, kleur, gloei: 0.2 });
      s.vlag(h, hl, [sx * DIEP, 0, cz < 0 ? z1 - 0.2 : z0 + 0.2], 1.5, kleur);
      h.voeg(teken(THREE, p.vorm), { pos: [sx * DIEP, 1.75, cz < 0 ? z1 - 0.2 : z0 + 0.2], kleur, gloei: 0.3 });
      // twee hekjes aan de palen: ze zwaaien dicht achter een schaap
      const deuren = [z0, z1].map((z, i) => {
        const d = new Bouwer(THREE), lang = half - 0.08, richting = i ? -1 : 1;
        for (const y of [0.25, 0.52]) d.voeg(v.blok(0.07, 0.09, lang, 0.02, 1), { pos: [0, y, richting * lang / 2], laag: 'hout', maat: 0.8, kleur: '#e8c48a' });
        for (let k = 1; k <= 3; k++) d.voeg(v.blok(0.08, 0.55, 0.09, 0.02, 1), { pos: [0, 0.34, richting * lang * k / 3.2], laag: 'hout', maat: 0.8, kleur });
        const m = d.mesh(); m.position.set(sx * MOND, 0, z); m.userData.open = sx * richting * 1.75; m.rotation.y = m.userData.open; groep.add(m);
        return m;
      });
      return { id: p.id, deuren, dicht: -9 };
    });
    const steen = new Bouwer(THREE).voeg(v.kei(0.26, 3, 0.7, 5, 4), { laag: 'rots', maat: 0.9, kleur: '#ffffff', kleur2: '#d6d2c8', ruw: 0.95 }).geo();
    groep.add(h.mesh(), hl.mesh({ dubbel: true }), strooi(THREE, steen, stenen));
  }

  const opMuur = (x, z) => muren.some(([x0, z0, x1, z1]) => hypot(x - max(min(x0, x1), min(max(x0, x1), x)), z - max(z0, min(z1, z))) < 0.35);
  const wit = new THREE.Color('#fffaf0'), goud = new THREE.Color('#ffc52e');
  const oudSchaap = [];
  let komtWas = false, stofT = 0, gejuicht = false;

  return {
    zet(staat) {
      if (!hekken) bouwHokken(staat);
      const t = staat.t, k = klok.tijd.value, voorbij = t > 0 && klaar(staat), top = max(...staat.spelers.map((s) => s.score));
      const stof = k > stofT; if (stof) stofT = k + 0.14;
      let nBel = 0;
      const n = min(MAX, staat.schapen.length);
      for (let i = 0; i < n; i++) {
        const q = staat.schapen[i], p = oudSchaap[i] ??= { x: q.x, z: q.z, ry: q.kijk, in: q.in, sprong: q.sprong };
        p.x += (q.x - p.x) * 0.45; p.z += (q.z - p.z) * 0.45;
        const d = q.kijk - p.ry; p.ry += atan2(sin(d), cos(d)) * 0.25;
        const loopt = !q.in && hypot(q.vx, q.vz) > 0.3, hup = q.sprong ? sin((1 - q.sprong / SPRONG) * PI) * 1.8 : loopt ? abs(sin(k * 11 + i * 2)) * (q.bang ? 0.14 : 0.06) : 0;
        const maat = zichtbaar(q) * (q.goud ? 1.15 : 1);
        o.position.set(p.x, hup, p.z); o.rotation.set(loopt ? sin(k * 11 + i * 2) * 0.07 : 0, p.ry, 0); o.scale.setScalar(maat);
        // bang: steeds even omkijken met de oren plat; rustig in het hok of stil: grazen met de kop omlaag
        const omkijk = q.bang ? glad(0.2, 0.7, sin(k * 4 + i * 1.7)) * 2.3 : 0, graast = !q.bang && !loopt && !q.sprong && sin(k * 0.9 + i * 2.3) > -0.2;
        kopO.rotation.set(graast ? 0.85 + sin(k * 6 + i) * 0.08 : 0, omkijk, 0); kopO.position.y = graast ? 0.4 : 0.55;
        oorO.rotation.x = q.bang ? -1.1 : 0; oorO.scale.set(q.bang ? 0.85 : 1, q.bang ? 0.6 : 1, 1);
        o.updateMatrixWorld(true);
        lijven.setMatrixAt(i, o.matrixWorld); koppen.setMatrixAt(i, kopO.matrixWorld); oren.setMatrixAt(i, oorO.matrixWorld);
        lijven.setColorAt(i, q.goud ? goud : wit);
        if (q.goud && nBel < 3) { bellen.setMatrixAt(nBel++, belO.matrixWorld); if (stof && !q.in) fx.spuit('ster', p.x, 0.9, p.z, { n: 1, kleur: '#ffe066', snel: 0.6, omhoog: 1.2, val: 1, duur: 0.6, maat: 0.3, spreid: 0.4 }); }
        if (stof && q.bang && loopt) fx.spuit('wolk', p.x - q.vx * 0.12, 0.12, p.z - q.vz * 0.12, { n: 1, kleur: '#e9dcae', snel: 0.4, omhoog: 0.5, val: 0, duur: 0.5, maat: 0.45 });
        if (p.sprong > 0 && !q.sprong) fx.stof(q.x, 0, q.z, '#e9dcae');
        if (q.in && !p.in) {
          const hek = hekken.find((h) => h.id === q.in); hek.dicht = k;
          fx.sterren(p.x, 1.1, p.z); if (q.goud) { fx.confetti(p.x, 1, p.z); fx.vonken(p.x, 1, p.z); }
        }
        p.in = q.in; p.sprong = q.sprong;
      }
      lijven.count = koppen.count = oren.count = n; bellen.count = nBel;
      for (const m of [lijven, koppen, oren, bellen]) m.instanceMatrix.needsUpdate = true;
      if (lijven.instanceColor) lijven.instanceColor.needsUpdate = true;

      for (const s of staat.spelers) {
        if (!poppen.has(s.id)) {
          const houder = new THREE.Group(), figuur = maakFiguur(s.figuur, THREE);
          houder.add(figuur, spelerRing(THREE, figuurInfo(s.figuur).kleur)); houder.position.set(s.x, 0, s.z); groep.add(houder);
          poppen.set(s.id, { houder, figuur });
        }
        const { houder, figuur } = poppen.get(s.id);
        houder.position.x += (s.x - houder.position.x) * 0.4; houder.position.z += (s.z - houder.position.z) * 0.4;
        houder.position.y += ((opMuur(s.x, s.z) ? 0.45 : 0) - houder.position.y) * 0.3;   // over het muurtje klimmen
        const d = s.kijk - houder.rotation.y; houder.rotation.y += atan2(sin(d), cos(d)) * 0.3;
        const blij = hekken.find((h) => h.id === s.id);
        stand(figuur, voorbij ? (s.score === top ? 'juich' : 'baal') : k - blij.dicht < 0.8 ? 'juich' : '');
      }
      for (const h of hekken) {
        const dicht = glad(1.1, 0.75, k - h.dicht) * glad(0, 0.15, k - h.dicht);
        for (const m of h.deuren) m.rotation.y = m.userData.open * (1 - dicht);
      }

      const komt = staat.komt;
      ring.visible = !!komt;
      if (komt) {
        ring.position.set(komt.x, 0, komt.z); ring.rotation.y = k * 2; ring.scale.setScalar(1 + sin(k * 8) * 0.12);
        // het gouden schaap staat al te trappelen achter het muurtje
        if (stof) fx.spuit('ster', komt.x * 0.5, 0.8, -5.1, { n: 3, kleur: '#ffd23f', snel: 1, omhoog: 1.5, val: 2, duur: 0.7, maat: 0.45 });
        o.position.set(komt.x * 0.5, 0.2 + abs(sin(k * 6)) * 0.3, -5.1); o.rotation.set(0, 0, 0); o.scale.setScalar(1.15); kopO.rotation.set(0, sin(k * 3), 0); kopO.position.y = 0.55; o.updateMatrixWorld(true);
        if (n < MAX) {
          lijven.setMatrixAt(n, o.matrixWorld); koppen.setMatrixAt(n, kopO.matrixWorld); oren.setMatrixAt(n, oorO.matrixWorld); lijven.setColorAt(n, goud);
          lijven.count = koppen.count = oren.count = n + 1; lijven.instanceColor.needsUpdate = true;
          if (nBel < 3) { bellen.setMatrixAt(nBel, belO.matrixWorld); bellen.count = nBel + 1; }
        }
      } else if (komtWas) fx.vonken(0, 1.2, -4.6);
      komtWas = !!komt;
      if (voorbij && !gejuicht) { gejuicht = true; for (const s of staat.spelers) if (s.score === top) fx.confetti(s.x, 1.4, s.z); }

      // omgeving op de gedeelde klok
      wieken.rotation.z = k * 0.7;
      for (let i = 0; i < 9; i++) {
        const a = k * (0.25 + (i % 3) * 0.07) + i * 2.1, x = cos(a) * (6 + (i % 4)) + sin(k * 1.3 + i) * 0.7, z = sin(a * 1.3) * 4.5 - 1;
        vlinder.position.set(x, 0.9 + sin(k * 3 + i * 2) * 0.3, z); vlinder.rotation.y = -a; vlinder.scale.x = 0.35 + 0.65 * abs(sin(k * 12 + i)); vlinder.updateMatrix();
        vlinders.setMatrixAt(i, vlinder.matrix);
      }
      vlinders.instanceMatrix.needsUpdate = true;
    },
    weg() { thema.weg(); ruimOp(groep); poppen.clear(); hekken = null; muren = []; },
  };
}
