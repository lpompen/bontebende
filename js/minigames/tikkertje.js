// Tikkertje: een speler is de tikker (rode ring). Wie hij aanraakt is de nieuwe tikker.
// Na de ronde wint wie het kortst tikker was. Wereld: een strand met zandkastelen.
import { Bouwer, klok, maakEffecten, maakHorizon, maakPubliek, maakWater, mix, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'tikkertje', titel: 'Tikkertje', uitleg: 'Rode ring? Tik een ander. Wie het kortst tikker is, wint!', duurSec: 45 };

// BEGIN: tikker staat bevroren aan het begin. VAST: nieuwe tikker staat even stil. TERUG: de vorige tikker is zo lang veilig.
const LOOP = 4.6, TIKKER = 5.06, RAAK = 1.15, BEGIN = 1, VAST = 0.6, TERUG = 2.5, DUIK_V = 10.5, DUIK_T = 0.22, DUIK_KOEL = 3;
const MX = 7.4, MZ = 4.4, DIK = 0.42;
// Zandkastelen [x, z, straal], gespiegeld in x en in z zodat geen kant beter is.
export const KASTELEN = Object.freeze([[0, 0, 0.95], [-3.7, -1.95, 0.7], [3.7, -1.95, 0.7], [-3.7, 1.95, 0.7], [3.7, 1.95, 0.7]]);
const STARTPLEK = { 2: [[-6, 0], [6, 0]], 3: [[-6, 2.6], [6, 2.6], [0, -3.4]], 4: [[-6, -3], [6, -3], [-6, 3], [6, 3]] };

const { abs, atan2, cos, hypot, max, min, PI, random, round, sin, sign, floor } = Math;
const klem = (v, g) => max(-g, min(g, v));
const afstand = (a, b) => hypot(a.x - b.x, a.z - b.z);
const speler = (staat, id) => staat.spelers.find((p) => p.id === id);

export function start(spelers) {
  // de startplekken worden geschud: geen speler heeft een vaste plek
  const plek = STARTPLEK[spelers.length].map((p) => [random(), p]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
  const staat = {
    t: 0, tikker: spelers[floor(random() * spelers.length)].id, vast: BEGIN, veilig: null, veiligT: 0, wissels: 0, tekst: '', tekstT: 0,
    spelers: spelers.map((s, i) => ({ ...s, x: plek[i][0], z: plek[i][1], kijk: atan2(-plek[i][0], -plek[i][1]), tikTijd: 0, duik: 0, duikX: 0, duikZ: 0, koel: 0, vorige: false, slim: random() })),
  };
  meld(staat);
  return staat;
}
function meld(staat) { staat.tekst = `${speler(staat, staat.tikker).naam} is de tikker!`; staat.tekstT = 1.5; }

// Niet door kastelen of van het strand af.
function binnen(s) {
  for (const [x, z, r] of KASTELEN) {
    const dx = s.x - x, dz = s.z - z, d = hypot(dx, dz), m = r + DIK;
    if (d < m) { s.x = x + (d ? dx / d : 1) * m; s.z = z + (d ? dz / d : 0) * m; }
  }
  s.x = klem(s.x, MX); s.z = klem(s.z, MZ);
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  staat.vast = max(0, staat.vast - dt);
  staat.veiligT = max(0, staat.veiligT - dt);
  if (!staat.veiligT) staat.veilig = null;
  staat.tekstT = max(0, staat.tekstT - dt);
  if (!staat.tekstT) staat.tekst = '';

  for (const s of staat.spelers) {
    const { x, y, actie } = invoer[s.id], druk = actie && !s.vorige;
    s.vorige = actie;
    s.koel = max(0, s.koel - dt);
    if (s.id === staat.tikker && staat.vast > 0) continue;
    const n = max(1, hypot(x, y));
    if (druk && !s.koel) {
      const h = hypot(x, y);
      s.duikX = h ? x / h : sin(s.kijk); s.duikZ = h ? -y / h : cos(s.kijk);
      s.duik = DUIK_T; s.koel = DUIK_KOEL;
    }
    if (s.duik > 0) { s.duik = max(0, s.duik - dt); s.x += s.duikX * DUIK_V * dt; s.z += s.duikZ * DUIK_V * dt; s.kijk = atan2(s.duikX, s.duikZ); }
    else {
      const v = s.id === staat.tikker ? TIKKER : LOOP;
      s.x += x / n * v * dt; s.z -= y / n * v * dt;
      if (x || y) s.kijk = atan2(x, -y);
    }
    binnen(s);
  }

  if (staat.t > BEGIN) speler(staat, staat.tikker).tikTijd += dt;
  if (!staat.vast) {
    // eerst iedereen bewogen, dan pas tikken: de volgorde van de spelers doet er niet toe
    const h = speler(staat, staat.tikker);
    const raak = staat.spelers.filter((s) => s !== h && s.id !== staat.veilig && afstand(h, s) <= RAAK).sort((a, b) => afstand(h, a) - afstand(h, b))[0];
    if (raak) {
      staat.veilig = h.id; staat.veiligT = TERUG; staat.tikker = raak.id; staat.vast = VAST; staat.wissels++;
      raak.duik = 0;
      meld(staat);
    }
  }
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec;

// Kortst tikker wint; gelijk op een tiende seconde deelt de plaats.
export function rangorde(staat) {
  const tiende = (s) => round(s.tikTijd * 10);
  return [...new Set(staat.spelers.map(tiende))].sort((a, b) => a - b).map((n) => staat.spelers.filter((s) => tiende(s) === n).map((s) => s.id));
}

// Richting langs een kasteel in plaats van ertegenaan.
function omzeil(s, dx, dz) {
  for (const [x, z, r] of KASTELEN) {
    const nx = s.x - x, nz = s.z - z, d = hypot(nx, nz) || 1;
    if (d > r + DIK + 0.7) continue;
    const in_ = -(dx * nx + dz * nz) / d;
    if (in_ <= 0) continue;
    const kant = sign(nx * dz - nz * dx) || 1;
    dx += nx / d * in_ - nz / d * kant * in_; dz += nz / d * in_ + nx / d * kant * in_;
  }
  return [dx, dz];
}

export function bot(staat, spelerId) {
  const s = speler(staat, spelerId), h = speler(staat, staat.tikker);
  let dx = 0, dz = 0, actie = false;
  if (s === h) {
    const doel = staat.spelers.filter((p) => p !== s && p.id !== staat.veilig).sort((a, b) => afstand(s, a) - afstand(s, b))[0];
    if (doel) {
      // een handige tikker mikt iets voor zijn doel uit
      const d = afstand(s, doel), voor = s.slim * min(1, d / 3);
      [dx, dz] = omzeil(s, doel.x + sin(doel.kijk) * voor - s.x, doel.z + cos(doel.kijk) * voor - s.z);
      actie = !staat.vast && d > RAAK && d < 2 + s.slim && !s.koel;
    } else { dx = -s.x; dz = -s.z; } // de enige ander is nog veilig: even naar het midden
  } else {
    const d = afstand(s, h);
    let beste = -Infinity;
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * 2 * PI, ux = sin(a), uz = cos(a), ver = 1.2 + s.slim;
      const q = { x: klem(s.x + ux * ver, MX), z: klem(s.z + uz * ver, MZ) };
      let w = afstand(q, h) + 0.6 * afstand(s, q) + 0.35 * cos(a - s.kijk);
      w -= (0.5 + s.slim) * max(0, 2.4 - (MX - abs(q.x))) * max(0, 2.4 - (MZ - abs(q.z)));    // niet de hoek in
      for (const p of staat.spelers) if (p !== s && p !== h) w += 0.25 * min(3, afstand(q, p));       // niet op een kluitje
      for (const [x, z, r] of KASTELEN) if (hypot(s.x + ux - x, s.z + uz - z) < r + DIK) w -= 1.5;
      if (d < 3.5 && ux * (h.x - s.x) + uz * (h.z - s.z) > 0.5 * d) w -= 2.5;                   // niet langs de tikker
      if (w > beste) { beste = w; dx = ux; dz = uz; }
    }
    [dx, dz] = omzeil(s, dx, dz);
    if (d > 6.5) { dx *= 0.5; dz *= 0.5; }
    actie = !staat.vast && staat.veilig !== s.id && d < 1.5 + s.slim * 0.7 && !s.koel;
  }
  const n = max(1, hypot(dx, dz));
  return { x: dx / n, y: -dz / n, actie: actie && !s.vorige };
}

// ---------------------------------------------------------------- beeld: een zonnig strand met zandkastelen, de zee erachter
const THEMA = {
  zenit: '#1f86d8', midden: '#7cc8ee', kim: '#ffe9c9', zon: [-9, 12, 6], zonKleur: '#fff0cf', zonKracht: 2.9, gloed: [-0.5, 0.25, -1], gloedKleur: '#fff2c0',
  hemel: '#d8f0ff', bodem: '#b98f62', vulKracht: 0.75, rand: '#bfe6ff', randKracht: 1.1, mist: [38, 140], mistKleur: '#cfe6ee', wolk: 0.55, schaduw: 13,
};
const FEL = ['#ff5d6c', '#ffd23f', '#35b6c9', '#7bd88f', '#b98cff'];

function bouwStrand(THREE, b, l, r) {
  const v = vormen(THREE), st = stukken(THREE);
  // zand: vlak tot z = -6, daarna schuin de zee in
  const diepte = (z) => (z < -6 ? max(-0.9, (z + 6) * 0.22) : 0);
  b.voeg(v.rooster(60, 40, (u, w) => { const x = mix(-42, 42, u), z = mix(-11, 40, w * w); return [x, diepte(z) - 0.012, z]; }), { laag: 'zand', maat: 4, kleur: '#e7bf80', kleur2: '#f1d29a', ruw: 0.95 });
  // het speelveld: gladgestreken, lichter zand met een rand van touw en paaltjes
  b.voeg(v.rooster(2, 2, (u, w) => [mix(-8.1, 8.1, u), 0, mix(-5.1, 5.1, w)]), { laag: 'zand', maat: 2.6, relief: 0.5, kleur: '#dfb06c', kleur2: '#e9c382', ruw: 0.95 });
  const hoek = [[-8.25, -5.25], [8.25, -5.25], [8.25, 5.25], [-8.25, 5.25]];
  for (let i = 0; i < 4; i++) {
    const a = hoek[i], c = hoek[(i + 1) % 4], n = i % 2 ? 4 : 6;
    for (let j = 0; j < n; j++) {
      const p = (t) => [mix(a[0], c[0], t), mix(a[1], c[1], t)], [x, z] = p(j / n), [x2, z2] = p((j + 1) / n);
      b.voeg(v.staaf(0.13, 0.11, 0.46, 9), { pos: [x, 0.22, z], laag: 'hout', uv: [0.4, 0.6], kleur: '#b07c45', kleur2: '#7a5029' }).voeg(v.bol(0.13, 9, 6), { pos: [x, 0.46, z], kleur: j % 2 ? '#ff5d6c' : '#f7f1e4', ruw: 0.5 });
      b.voeg(v.slang([[x, 0.36, z], [(x + x2) / 2, 0.17, (z + z2) / 2], [x2, 0.36, z2]], 0.04, { nu: 8, nv: 5 }), { laag: 'stof', kleur: '#e9d9b4' });
    }
  }
  // schelpen en zeesterren, langs de rand en in het natte zand
  for (let i = 0; i < 170; i++) {
    const x = (r() - 0.5) * 30, z = r() < 0.5 ? -5.6 - r() * 1.6 : 5.6 + r() * 5;
    b.voeg(v.bol(0.07 + r() * 0.08, 6, 4), { pos: [x, 0.02 + diepte(z), z], rot: [0, r() * 6, 0], schaal: [1.2, 0.4, 0.9], kleur: ['#fff4e6', '#ffc2b0', '#d9c3e8', '#c99a6a'][i % 4], ruw: 0.35 });
  }
  for (const [x, z, k] of [[-9.6, -4.4, '#ff7a3d'], [9.4, -5.8, '#e2527a'], [-10.4, 3.2, '#e2527a'], [9.9, 4.9, '#ff7a3d'], [-3.4, -6.1, '#ff9d3d'], [5.1, 6.2, '#ff9d3d']])
    for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI + x; b.voeg(v.kegel(0.13, 0.5, 7), { pos: [x + cos(a) * 0.22, 0.05, z + sin(a) * 0.22], richt: [cos(a), 0.04, sin(a)], schaal: [1, 1, 0.45], laag: 'stippen', maat: 0.1, kleur: k, ruw: 0.7 }); }
  // parasols met handdoek, emmer en schep
  for (const [x, z, k, h] of [[-11.2, -3.6, '#ff5d6c', 2.1], [11.3, -2.4, '#35b6c9', 2.3], [-10.6, 2.4, '#ffb02e', 1.9], [10.9, 3.2, '#b98cff', 1.9], [-6.8, -6.9, '#7bd88f', 1.4], [7.4, -7, '#ff8fb8', 1.4]]) {
    b.voeg(v.staaf(0.06, 0.05, h, 8), { pos: [x, h / 2, z], kleur: '#f4efe6', ruw: 0.4 }).voeg(v.bol(0.1, 9, 6), { pos: [x, h + 0.5, z], kleur: '#ffcf55', metaal: 0.6 });
    l.voeg(v.rooster(6, 48, (u, w) => { const a = w * 2 * PI, k2 = 1.7 * u; return [cos(a) * k2, -0.65 * u * u - (u === 1 ? 0.12 * abs(sin(a * 4)) : 0), sin(a) * k2]; }, true), { pos: [x, h + 0.48, z], rot: [0.08, 0, x > 0 ? 0.1 : -0.1], laag: 'strepen', uv: [10, 1, true], kleur: k, kleur2: '#fff6e4', ruw: 0.7 });
    b.voeg(v.blok(1.3, 0.05, 2.3, 0.02, 1), { pos: [x + (x > 0 ? -0.4 : 0.4), 0.03, z + 0.5], rot: [0, x * 0.04, 0], laag: 'strepen', maat: 0.7, kleur: k, kleur2: '#fff6e4', ruw: 0.95 });
    b.voeg(v.draai([[0, 0], [0.22, 0], [0.32, 0.46], [0.35, 0.48], [0.28, 0.46], [0.2, 0.38]], 14), { pos: [x + 1.3, 0, z + 0.9], kleur: FEL[(abs(x * 3) | 0) % 5], ruw: 0.3 });
    b.voeg(v.staaf(0.035, 0.035, 0.6, 6), { pos: [x + 1.7, 0.22, z + 0.8], rot: [0.5, 0, -0.7], laag: 'hout', uv: [0.2, 1], kleur: '#c9945a' }).voeg(v.blok(0.22, 0.04, 0.28, 0.02, 1), { pos: [x + 1.94, 0.04, z + 0.9], rot: [0, 0.4, 0], kleur: '#ff5d6c' });
  }
  // strandballen en zwembanden
  for (const [x, z, m] of [[-12.8, 0.4, 0.55], [9.6, -4.3, 0.42], [12.9, 6, 0.6], [-5.2, 6.6, 0.4]]) b.voeg(v.bol(m, 20, 14), { pos: [x, m, z], rot: [0.4, x, 0.3], ruw: 0.25, kleur: '#ffffff', tint: (k, p, n, q) => k.set(['#ff5d6c', '#fefefe', '#35b6c9', '#fefefe', '#ffd23f', '#fefefe'][((atan2(q.z, q.x) / (2 * PI) + 1) * 6 | 0) % 6]) });
  for (const [x, z, k] of [[-9.4, 5.2, '#ff8fb8'], [13.2, -0.4, '#ffd23f'], [3.6, -6.4, '#ff5d6c']]) b.voeg(v.ring(0.48, 0.19, 24, 10), { pos: [x, 0.18, z], rot: [PI / 2, 0, 0], laag: 'strepen', uv: [8, 1, true], kleur: k, kleur2: '#fff6e4', ruw: 0.3 });
  // palmen, rotsen en helmgras aan de zijkanten
  for (const [x, z, s, n] of [[-14, -5, 1.25, 1], [-15.5, 1.6, 1.1, 2], [14.2, -5.6, 1.3, 3], [15.8, 1.2, 1, 4]]) st.palm(b, l, [x, 0, z], s, n);
  for (const [x, z, s, n] of [[-12.4, -7, 1.4, 1], [-13.6, -8, 2, 2], [12.8, -7.4, 1.6, 3], [14.4, -8.6, 2.2, 4], [2, -9.6, 0.9, 5], [-16, 5.5, 1.3, 6], [16, 5, 1.5, 7]]) st.kei(b, [x, diepte(z), z], s, n, { kleur: '#a89078', kleur2: '#6f5c50' });
  for (let i = 0; i < 160; i++) { const m = i % 2 ? 1 : -1, x = m * (10 + r() * 9), z = -5 + r() * 14; l.voeg(v.blad(0.35 + r() * 0.35, 0.06, { krul: 0.4, nu: 3, nv: 1 }), { pos: [x, 0, z], rot: [(r() - 0.5) * 0.4, r() * 6, 0], kleur: '#93b552', kleur2: '#c8d77a', wind: (q) => q.y * 0.2 }); }
  // vlaggen achter het veld, laag genoeg voor een telefoon
  for (const [x, k] of [[-5, '#ff5d6c'], [0, '#ffd23f'], [5, '#35b6c9']]) st.vlag(b, l, [x, 0, -6], 1.6, k);
  st.slinger(b, l, [-10, 1.5, -6.4], [-5, 1.5, -6], { n: 9, door: 0.4 }); st.slinger(b, l, [5, 1.5, -6], [10, 1.5, -6.4], { n: 9, door: 0.4 });
}

// Een zandkasteel: ronde wal met kantelen, torens en een vlag. Alles binnen de straal waar je tegenaan loopt.
function bouwKasteel(THREE, b, l, [x, z, r], vlag) {
  const v = vormen(THREE), zand = { laag: 'zand', maat: 0.9, relief: 0.9, kleur: '#d59c55', kleur2: '#e8b874', ruw: 1 };
  b.voeg(v.draai([[r + 0.14, 0], [r + 0.04, 0.09], [r * 0.92, 0.14], [r * 0.86, 0.52], [r * 0.9, 0.58], [r * 0.7, 0.58], [0, 0.62]], 30), { pos: [x, 0, z], ...zand });
  for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; b.voeg(v.blok(0.17, 0.15, 0.13, 0.03, 1), { pos: [x + cos(a) * r * 0.82, 0.65, z + sin(a) * r * 0.82], rot: [0, PI / 2 - a, 0], ...zand }); }
  const toren = (tx, tz, m, h) => {
    b.voeg(v.draai([[m * 1.15, 0.5], [m, 0.62], [m * 0.9, h], [m * 1.15, h + 0.06], [m * 1.1, h + 0.13], [0, h + 0.13]], 18), { pos: [tx, 0, tz], ...zand });
    b.voeg(v.kegel(m * 1.05, m * 1.6, 14), { pos: [tx, h + 0.13 + m * 0.8, tz], ...zand, kleur: '#c98a48' });
    b.voeg(v.blok(0.09, 0.16, 0.05, 0.02, 1), { pos: [tx, h - 0.14, tz + m * 0.93], kleur: '#7a4d26' });
  };
  toren(x, z, r * 0.36, 0.5 + r * 0.45);
  for (const [i, k] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) toren(x + i * r * 0.52, z + k * r * 0.52, r * 0.2, 0.75);
  b.voeg(v.blok(r * 0.34, 0.34, 0.08, 0.04, 1), { pos: [x, 0.19, z + r * 0.93], kleur: '#6b4020' });
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2; b.voeg(v.bol(0.06, 6, 4), { pos: [x + cos(a) * r * 0.9, 0.34, z + sin(a) * r * 0.9], schaal: [1, 0.8, 1], kleur: ['#fff4e6', '#ffc2b0', '#d9c3e8'][i % 3], ruw: 0.3 }); }
  stukken(THREE).vlag(b, l, [x, 0.5 + r * 0.45 + r * 0.55, z], 0.7, vlag);
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(47), o = new THREE.Object3D(), poppen = new Map();
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE), fx = maakEffecten(THREE, 500);
  bouwStrand(THREE, b, l, r);
  KASTELEN.forEach((k, i) => bouwKasteel(THREE, b, l, k, i ? FEL[i] : FEL[0]));
  groep.add(b.mesh(), l.mesh({ dubbel: true }), fx.mesh, maakWater(THREE, { diep: '#0f6fa8', ondiep: '#58d6cf', y: -0.35 }), maakHorizon(THREE, 'eilanden', { y: -0.4, hoogte: 9, zaad: 4 }));

  // toeschouwers op het strand, krabben, meeuwen, bootjes en boeien
  groep.add(maakPubliek(THREE, [[-9.5, -2.4], [-9.9, -1.4], [-9.4, 0.4], [9.6, -0.9], [10, 0.1], [9.5, 1.6], [-8.6, -6.4], [9, -6.3], [-2.2, -6.5], [2.4, -6.6]].map(([x, z]) => [x, 0, z, 1.1, atan2(-x, 3 - z)])));
  const krab = new Bouwer(THREE).voeg(v.bol(0.2, 12, 8), { pos: [0, 0.13, 0], schaal: [1.3, 0.6, 1], kleur: '#e8503a', ruw: 0.35 });
  for (const k of [-1, 1]) {
    krab.voeg(v.bol(0.09, 8, 6), { pos: [k * 0.28, 0.2, 0.17], schaal: [1, 0.7, 1.3], kleur: '#ff6b4a' }).voeg(v.bol(0.05, 7, 5), { pos: [k * 0.08, 0.27, 0.12], kleur: '#fefefe' }).voeg(v.bol(0.025, 5, 4), { pos: [k * 0.08, 0.28, 0.165], kleur: '#1a1722' });
    for (let i = 0; i < 3; i++) krab.voeg(v.slang([[k * 0.2, 0.12, i * 0.1 - 0.1], [k * 0.35, 0.16, i * 0.15 - 0.15], [k * 0.42, 0, i * 0.18 - 0.18]], 0.025, { nu: 3, nv: 4 }), { kleur: '#c93f30' });
  }
  const KRAB = [[-9.2, 3.9], [9.3, 2.9], [-1, 6.2], [6.8, -5.9]], krabben = strooi(THREE, krab.geo(), KRAB.map(([x, z]) => [x, 0, z]));
  const meeuw = new Bouwer(THREE).voeg(v.bol(0.17, 10, 7), { schaal: [0.8, 0.7, 1.8], kleur: '#fefefe' }).voeg(v.kegel(0.05, 0.16, 6), { pos: [0, 0, 0.36], rot: [PI / 2, 0, 0], kleur: '#ffb02e' });
  for (const k of [-1, 1]) meeuw.voeg(v.blad(0.8, 0.26, { krul: 0.15, dik: 0.012, nu: 5, nv: 2 }), { richt: [k, 0.18, -0.15], kleur: '#eef2f6', wind: (q) => q.y * 0.16 });
  const meeuwen = strooi(THREE, meeuw.geo(), [[0, 2, -9], [0, 2.4, -10], [0, 1.8, -11]], { schaduw: false });
  const boot = new Bouwer(THREE).voeg(v.romp([[0, 0.05, 0.4], [0.18, 0.42, 1], [0.45, 0.55, 1.2], [0.47, 0.45, 1.05]], { nu: 6, nv: 16 }), { rot: [0, PI / 2, 0], laag: 'hout', uv: [4, 1], kleur: '#ffffff' }).voeg(v.staaf(0.04, 0.03, 1.5, 7), { pos: [0, 1.15, 0], kleur: '#7a5233' }).voeg(v.kegel(0.6, 1.2, 3), { pos: [0.3, 1.25, 0], schaal: [1, 1, 0.08], kleur: '#fefefe' });
  const BOOT = [[-7.5, -11.5, '#ff5d6c'], [8.5, -13, '#35b6c9']], boten = strooi(THREE, boot.geo(), BOOT.map(([x, z, k]) => [x, -0.35, z, 1, 0, k]));
  const BOEI = [[-11, -9], [-3, -10], [4, -9.4], [11.5, -10]], boeien = strooi(THREE, new Bouwer(THREE).voeg(v.bol(0.3, 12, 8), { laag: 'strepen', maat: 0.3, kleur: '#ff5d3a', kleur2: '#fff6e4', ruw: 0.3 }).voeg(v.kegel(0.07, 0.3, 6), { pos: [0, 0.4, 0], kleur: '#3a3f4a' }).geo(), BOEI.map(([x, z]) => [x, -0.3, z]));
  const schuim = new Bouwer(THREE).voeg(v.rooster(160, 1, (u, w) => { const x = mix(-30, 30, u); return [x, 0, (w - 0.5) * (0.35 + 0.2 * sin(x * 2.3)) + 0.22 * sin(x * 0.9)]; }), { laag: 'ruis', maat: 0.6, kleur: '#ffffff', kleur2: '#d8f6f4', gloei: 0.25 }).mesh({ schaduw: false });
  groep.add(krabben, meeuwen, boten, boeien, schuim);

  // de tikker: grote rode ring op de grond en een wijzer boven zijn hoofd
  const rg = new Bouwer(THREE).voeg(v.ring(1.02, 0.11, 40, 8), { pos: [0, 0.09, 0], rot: [PI / 2, 0, 0], kleur: '#ff1f2d', gloei: 0.8 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI; rg.voeg(v.kegel(0.15, 0.32, 4), { pos: [cos(a) * 1.28, 0.08, sin(a) * 1.28], richt: [cos(a), 0, sin(a)], schaal: [1, 1, 0.35], kleur: '#ff1f2d', gloei: 0.8 }); }
  const ring = rg.mesh({ schaduw: false });
  const wijzer = new Bouwer(THREE).voeg(v.kegel(0.34, 0.5, 4), { rot: [PI, 0, 0], kleur: '#ff1f2d', gloei: 0.6 }).voeg(v.blok(0.17, 0.42, 0.17, 0.05, 1), { pos: [0, 0.62, 0], kleur: '#ff1f2d', gloei: 0.6 }).voeg(v.bol(0.11, 10, 8), { pos: [0, 0.98, 0], kleur: '#ff1f2d', gloei: 0.6 }).mesh({ schaduw: false });
  // wie net getikt heeft is even veilig: een draaiende kring van witte schildjes
  const sb = new Bouwer(THREE);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI; sb.voeg(v.blok(0.34, 0.42, 0.07, 0.03, 1), { pos: [cos(a) * 0.9, 0.3, sin(a) * 0.9], rot: [0, PI / 2 - a, 0], kleur: i % 2 ? '#ffffff' : '#7fd8ff', gloei: 0.5 }); }
  const schild = sb.mesh({ schaduw: false });
  groep.add(ring, wijzer, schild);

  // per speler onder de voeten: rode balk = tijd als tikker, gele streep = duik weer klaar
  const balk = (h, d, kleur, gloei) => strooi(THREE, new Bouwer(THREE).voeg(v.blok(1, h, d, 0.02, 1), { kleur, gloei }).geo(), [0, 1, 2, 3].map(() => [0, -5, 0]), { schaduw: false });
  const achter = balk(0.06, 0.52, '#2a2233', 0), tijd = balk(0.11, 0.3, '#d40012', 0.15), duik = balk(0.09, 0.08, '#ffd23f', 0.5);
  groep.add(achter, tijd, duik);
  const zetBalk = (m, i, x, y, z, sx) => { o.position.set(x, y, z); o.rotation.set(0, 0, 0); o.scale.set(sx, 1, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true; };
  const zetPlek = (m, i, x, y, z, ry = 0, s = 1) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true; };

  let tikkerWas = null, gejuicht = false, stofT = 0;

  return {
    zet(staat) {
      const t = staat.t, k = klok.tijd.value, voorbij = t > 0 && klaar(staat);
      const schaal = max(15, ...staat.spelers.map((s) => s.tikTijd)), eerste = [rangorde(staat)[0]].flat();
      staat.spelers.forEach((s, i) => {
        if (!poppen.has(s.id)) {
          const houder = new THREE.Group(), figuur = maakFiguur(s.figuur, THREE);
          houder.add(figuur, spelerRing(THREE, figuurInfo(s.figuur).kleur)); houder.position.set(s.x, 0, s.z); groep.add(houder);
          poppen.set(s.id, { houder, figuur, duik: 0 });
        }
        const p = poppen.get(s.id), h = p.houder;
        h.position.x += (s.x - h.position.x) * 0.45; h.position.z += (s.z - h.position.z) * 0.45;
        const d = s.kijk - h.rotation.y; h.rotation.y += atan2(sin(d), cos(d)) * 0.3;
        const stil = s.id === staat.tikker && staat.vast > 0;
        stand(p.figuur, voorbij ? (eerste.includes(s.id) ? 'juich' : 'baal') : s.duik > 0 ? 'duw' : stil ? 'baal' : '');
        if (s.duik > 0 && !p.duik) fx.stof(h.position.x, 0, h.position.z, '#f6dca6');
        if (s.duik > 0 && k > stofT) { stofT = k + 0.04; fx.spuit('wolk', h.position.x, 0.2, h.position.z, { n: 3, kleur: '#fff0c9', snel: 0.6, omhoog: 0.5, val: 0, duur: 0.45, maat: 0.45 }); }
        p.duik = s.duik;
        const x = h.position.x, z = h.position.z + 0.98, vol = min(1, s.tikTijd / schaal);
        zetBalk(achter, i, x, 0.34, z, 1.46);
        zetBalk(tijd, i, x - 0.68 + 0.68 * vol, 0.4, z - 0.07, max(0.001, 1.36 * vol));
        const klaarDuik = 1 - s.koel / DUIK_KOEL;
        zetBalk(duik, i, x - 0.68 + 0.68 * klaarDuik, 0.39, z + 0.17, max(0.001, 1.36 * klaarDuik));
      });
      achter.count = tijd.count = duik.count = staat.spelers.length;

      const h = poppen.get(staat.tikker).houder;
      ring.visible = wijzer.visible = !voorbij;
      ring.position.copy(h.position); ring.rotation.y = k * 1.6; ring.scale.setScalar(1 + 0.1 * sin(k * 9));
      wijzer.position.set(h.position.x, 2.35 + abs(sin(k * 5)) * 0.25, h.position.z); wijzer.rotation.y = k * 2.5;
      const veilig = staat.veilig && poppen.get(staat.veilig);
      schild.visible = !!veilig && !voorbij;
      if (veilig) { schild.position.copy(veilig.houder.position); schild.rotation.y = -k * 2.5; schild.scale.setScalar(staat.veiligT < 0.7 && sin(k * 30) < 0 ? 0.8 : 1); }
      if (tikkerWas && tikkerWas !== staat.tikker) {
        const { x, z } = h.position;
        fx.sterren(x, 1.7, z, '#ff5d6c'); fx.stof(x, 0, z, '#ffd9a0');
        fx.spuit('ring', x, 0.3, z, { n: 1, kleur: '#ff1f2d', snel: 0, omhoog: 0, val: 0, duur: 0.7, maat: 3.4, spreid: 0 });
      }
      tikkerWas = staat.tikker;
      if (voorbij && !gejuicht) { gejuicht = true; for (const s of staat.spelers) if (eerste.includes(s.id)) fx.confetti(s.x, 1.4, s.z); }

      // omgeving op de gedeelde klok
      KRAB.forEach(([x, z], i) => zetPlek(krabben, i, x + sin(k * 0.6 + i * 2) * 0.9, abs(sin(k * 9 + i)) * 0.03, z, sin(k * 0.3 + i) * 0.3, 1.2));
      for (let i = 0; i < 3; i++) { const a = k * (0.18 + i * 0.03) + i * 2.1; zetPlek(meeuwen, i, cos(a) * (9 + i * 2), 2.2 + i * 0.5 + sin(k + i) * 0.3, -10 + sin(a) * 2.4, atan2(-sin(a) * (9 + i * 2), cos(a) * 2.4)); }
      BOOT.forEach(([x, z], i) => zetPlek(boten, i, x + sin(k * 0.12 + i * 3) * 3, -0.36 + sin(k * 1.4 + i) * 0.07, z, sin(k * 0.2 + i) * 0.25));
      BOEI.forEach(([x, z], i) => zetPlek(boeien, i, x, -0.27 + sin(k * 2 + i * 1.6) * 0.09, z));
      schuim.position.set(0, -0.24, -7.45 + sin(k * 1.1) * 0.28);
    },
    weg() { thema.weg(); ruimOp(groep); poppen.clear(); },
  };
}
