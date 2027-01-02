// Schietkraam: doelen schuiven voorbij, jij drukt op het goede moment. Schijf = 1, ster = 3, stinkbom = -1.
// Het schot gaat meteen recht vooruit en raakt het eerste doel dat op jouw richtkruis staat (voorste rij eerst).
//
// Eerlijk per plek: elke rij is een rondgaande band van lengte BAAN en de banen van de spelers liggen er op gelijke
// afstand op. Daardoor is elke plek wiskundig gelijk: niemand heeft altijd de eerste kans.
import { Bouwer, klok, maakEffecten, maakGrond, maakHorizon, maakPubliek, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'schietkraam', titel: 'Schietkraam', uitleg: 'Schiet als een doel op jouw kruis staat: schijf 1, ster 3, stinkbom min 1!', duurSec: 40 };

export const BAAN = 14;                                  // lengte van de band; buiten beeld achter de gordijnen gaat hij rond
export const HERLAAD = 0.55;
export const RIJEN = Object.freeze([{ z: 0.3, y: 0.45 }, { z: -1.8, y: 1.0 }, { z: -3.9, y: 1.55 }].map(Object.freeze));
export const SOORTEN = Object.freeze({ schijf: { half: 0.75, punten: 1 }, ster: { half: 0.4, punten: 3 }, stink: { half: 0.5, punten: -1 } });
const PER_RIJ = 5, HART = 0.75;                          // HART: hoogte van het midden van een doel boven zijn rij

// Baan (x) van speler i van n.
export const baanX = (i, n) => -BAAN / 2 + BAAN / n * (i + 0.5);

const nieuwSoort = (mix) => { const r = Math.random(); return r < mix.stink ? 'stink' : r < mix.stink + mix.ster ? 'ster' : 'schijf'; };
function nieuwDoel(staat, d) {
  d.id = ++staat.nr;
  d.soort = nieuwSoort(staat.mix);
  d.neer = 0;                                            // > 0: zo lang geleden geraakt
  // Een stinkbom klapt vanzelf weer om: anders blijven die staan (niemand schiet erop) en vullen ze de kraam.
  d.weg = d.soort === 'stink' ? 2.5 + Math.random() * 2 : 0;
}

export function start(spelers) {
  const richting = Math.random() < 0.5 ? 1 : -1;
  const staat = {
    t: 0, nr: 0, mix: { ster: 0.28 + Math.random() * 0.14, stink: 0.16 + Math.random() * 0.08 }, rijen: [],
    // oog en zaad: alleen voor de computer (hoe scherp hij mikt), per potje getrokken, los van de plek
    spelers: spelers.map((s, i) => ({ ...s, x: baanX(i, spelers.length), score: 0, vorige: false, herlaad: 0, schot: null, oog: 1 + Math.random() * 0.8, zaad: Math.random() })),
  };
  const snel = [2.1, 2.5, 2.9].sort(() => Math.random() - 0.5);
  staat.rijen = RIJEN.map((_, r) => {
    const fase = Math.random() * BAAN;
    return {
      ri: richting * (r % 2 ? -1 : 1), v: snel[r] * (0.93 + Math.random() * 0.14),
      doelen: Array.from({ length: PER_RIJ }, (_, i) => { const d = { x: (fase + i * BAAN / PER_RIJ) % BAAN - BAAN / 2, rust: 1.5 + Math.random() }; nieuwDoel(staat, d); return d; }),
    };
  });
  return staat;
}

// Wat een schot in baan x nu zou raken: { d, r } (voorste rij eerst), of null.
export function trefbaar(staat, x) {
  for (let r = 0; r < staat.rijen.length; r++) {
    const d = staat.rijen[r].doelen.find((q) => !q.neer && Math.abs(q.x - x) <= SOORTEN[q.soort].half);
    if (d) return { d, r };
  }
  return null;
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  for (const rij of staat.rijen) for (const d of rij.doelen) {
    d.x = ((d.x + rij.ri * rij.v * dt + BAAN / 2) % BAAN + BAAN) % BAAN - BAAN / 2;
    if (d.neer) { d.neer += dt; if (d.neer >= d.rust) nieuwDoel(staat, d); }
    else if (d.weg && (d.weg = Math.max(0, d.weg - dt)) === 0) d.neer = dt;
  }
  // Eerst alle treffers zoeken, dan pas omklappen: de volgorde van de spelers doet er niet toe.
  const raak = [];
  for (const s of staat.spelers) {
    s.herlaad = Math.max(0, s.herlaad - dt);
    const actie = !!invoer[s.id]?.actie;
    if (actie && !s.vorige && s.herlaad === 0) raak.push([s, trefbaar(staat, s.x)]);
    s.vorige = actie;
  }
  for (const [s, doel] of raak) {
    const punten = doel ? SOORTEN[doel.d.soort].punten : 0;
    s.score += punten;
    s.herlaad = HERLAAD;
    s.schot = { nr: (s.schot?.nr ?? 0) + 1, t: staat.t, rij: doel ? doel.r : -1, punten };
  }
  for (const [, doel] of raak) if (doel) doel.d.neer = dt;
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec - 1e-9;

export function rangorde(staat) {
  const scores = [...new Set(staat.spelers.map((s) => s.score))].sort((a, b) => b - a);
  return scores.map((n) => staat.spelers.filter((s) => s.score === n).map((s) => s.id));
}

// Vast "toevallig" getal 0..1 per doel en computer, zodat bot() niets hoeft te onthouden.
const kans = (a, b) => { const q = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return q - Math.floor(q); };

export function bot(staat, spelerId) {
  const s = staat.spelers.find((p) => p.id === spelerId), niets = { x: 0, y: 0, actie: false };
  if (s.herlaad > 0 || s.vorige) return niets;
  for (const rij of staat.rijen) for (const d of rij.doelen) {
    if (d.neer) continue;
    if (d.soort === 'stink' ? kans(d.id, s.zaad + 1) > 0.25 : kans(d.id, s.zaad + 2) < 0.55) continue;   // trapt er soms in, laat soms lopen
    const mis = (kans(d.id, s.zaad) * 2 - 1) * s.oog;    // zo ver naast het midden denkt hij dat het goed is
    if (Math.abs(d.x + mis - s.x) > rij.v / 30) continue;
    const doel = trefbaar(staat, s.x);
    if (doel && doel.d.soort === 'stink' && doel.d !== d) continue;   // er zit een stinkbom voor
    return { x: 0, y: 0, actie: true };
  }
  return niets;
}

// ---------------------------------------------------------------- beeld: een kermiskraam bij avond
const { sin, cos, PI, abs, max, min } = Math;
const THEMA = {
  zenit: '#141a48', midden: '#3a2d72', kim: '#e8846a', zon: [-5, 12, 9], zonKleur: '#ffdfb0', zonKracht: 2.7, gloed: [0.5, 0.25, -1], gloedKleur: '#ffd9a0', maan: true,
  hemel: '#cfd6ff', bodem: '#6a4458', vulKracht: 0.95, rand: '#ff9ad0', randKracht: 1, mist: [36, 120], mistKleur: '#6a4a7a', wolk: 0.4, sterren: 0.9, schaduw: 12,
};
const TOONBANK = 2.1, SPELER_Z = 3.75, LOOP_Y = 1.0, LOOP_Z = 1.55, FEL = ['#ff5d6c', '#ffd23f', '#35b6c9', '#7bd88f', '#b98cff'];
const WIEL = [13, 8, -34];
const rand1 = (x) => max(0, min(1, (BAAN / 2 - abs(x)) / 0.6));   // aan de uiteinden krimpt een doel het gordijn in

function bouwKraam(THREE, b, l, r) {
  const v = vormen(THREE), s = stukken(THREE);
  // plankenvloer van de kraam en de toonbank
  b.voeg(v.blok(17.6, 0.2, 13, 0.05, 1), { pos: [0, -0.11, 0.6], laag: 'hout', maat: 2.4, kleur: '#8a5a3c', kleur2: '#5b3726', ruw: 0.85 });
  b.voeg(v.blok(16.4, 0.66, 0.6, 0.06, 1), { pos: [0, 0.33, TOONBANK], laag: 'strepen', maat: 1.1, kleur: '#d8404f', kleur2: '#fff0d8', ruw: 0.6 });
  b.voeg(v.blok(16.8, 0.12, 0.86, 0.05, 1), { pos: [0, 0.7, TOONBANK], laag: 'hout', maat: 1.6, kleur: '#c98e52', kleur2: '#8c5a30', ruw: 0.4 });
  for (let i = 0; i < 33; i++) b.voeg(v.bol(0.07, 6, 4), { pos: [-8 + i * 0.5, 0.6, TOONBANK + 0.32], kleur: i % 2 ? '#ffe39a' : '#ffb0d0', gloei: 1.3 });
  // drie rijen: een plank met een donker doek eronder en een rail met lampjes
  RIJEN.forEach(({ z, y }, i) => {
    b.voeg(v.blok(15, y - 0.08, 0.12, 0.03, 1), { pos: [0, (y - 0.08) / 2, z - 0.3], laag: 'stof', maat: 1.2, kleur: ['#2d4f8f', '#54357f', '#1f6a72'][i], kleur2: ['#3d66ad', '#6d49a0', '#2b8590'][i], ruw: 0.95 });
    b.voeg(v.blok(15, 0.13, 0.5, 0.04, 1), { pos: [0, y - 0.07, z - 0.1], laag: 'hout', maat: 1.4, kleur: '#b87c45', kleur2: '#7a4a27', ruw: 0.6 });
    b.voeg(v.staaf(0.045, 0.045, 15, 8), { pos: [0, y - 0.04, z + 0.16], rot: [0, 0, PI / 2], kleur: '#c9d2e0', metaal: 0.85, ruw: 0.3 });
    for (let k = 0; k < 15; k++) b.voeg(v.bol(0.05, 6, 5), { pos: [-7 + k, y - 0.2, z - 0.22], kleur: FEL[(k + i) % 5], gloei: 0.9 });
  });
  // achterwand: nachtblauw zeil met sterren (daar komen de missers)
  b.voeg(v.blok(15.6, 2.9, 0.2, 0.05, 1), { pos: [0, 1.45, -5.3], laag: 'stof', maat: 1.6, kleur: '#232b66', kleur2: '#303a82', ruw: 0.95 });
  for (let i = 0; i < 46; i++) b.voeg(new THREE.CircleGeometry(0.05 + r() * 0.07, 5), { pos: [(r() - 0.5) * 15, 1.9 + r() * 1, -5.18], kleur: '#fff3c0', gloei: 0.9 });
  // gordijnen en palen aan de zijkanten: daarachter gaat de band rond
  for (const k of [-1, 1]) {
    l.voeg(v.rooster(8, 22, (u, w) => [k * (7.2 + w * 1.1 + 0.14 * sin(w * 25)), 3.1 - u * 3.1, 1 - w * 0.4 + 0.18 * sin(w * 31)]), { laag: 'stof', maat: 1.4, kleur: '#b92f57', kleur2: '#8e2045', ruw: 0.9 });
    b.voeg(v.blok(1.2, 2.6, 5.4, 0.08, 1), { pos: [k * 7.95, 1.3, -2.4], laag: 'stof', maat: 1.2, kleur: '#8e2045', kleur2: '#6f1836', ruw: 0.95 });
    for (const z of [1.15, -5.2]) {
      b.voeg(v.staaf(0.17, 0.17, 3.5, 12), { pos: [k * 8.4, 1.75, z], laag: 'strepen', uv: [1.5, 3], kleur: '#fff2df', kleur2: '#e0455c', ruw: 0.35 });
      b.voeg(v.bol(0.27, 12, 9), { pos: [k * 8.4, 3.6, z], kleur: '#ffd46a', gloei: 0.8 });
    }
    s.vlag(b, l, [k * 10.2, 0, -4], 2.4, k > 0 ? '#35b6c9' : '#ffd23f');
    s.lantaarn(b, [k * 9.4 - 0.3, 0, 2.2], 1.7);
    // kraampjes-spullen naast de kraam
    s.ton(b, [k * 9.5, 0, -0.6], 1.3); s.ton(b, [k * 10.1, 0, 0.2], 0.9, '#8a5a8f');
    for (const [dx, dz, m, kl] of [[10.6, -2.2, 1.1, '#3fa7b5'], [9.6, -2.9, 0.75, '#ffc94d'], [10.8, 3.6, 0.9, '#b07be0']]) {
      b.voeg(v.blok(m, m, m, 0.08, 1), { pos: [k * dx, m / 2, dz], rot: [0, k * 0.4, 0], laag: 'stippen', maat: 0.7, kleur: kl, kleur2: '#fff4e0', ruw: 0.6 });
      b.voeg(v.blok(m + 0.06, 0.16, m + 0.06, 0.04, 1), { pos: [k * dx, m, dz], rot: [0, k * 0.4, 0], kleur: '#e0455c', ruw: 0.35 });
    }
    s.struik(b, [k * 11.6, 0, -6], 1.4, k + 3, { bloem: '#ff9ec4' });
  }
  for (const y of [3.35, 3.0]) s.slinger(b, l, [-8.4, y, y > 3.1 ? -5.2 : 1.15], [8.4, y, y > 3.1 ? -5.2 : 1.15], { n: 22, door: y > 3.1 ? 0.25 : -0.05, maat: 0.3, kleuren: FEL });
  s.slinger(b, l, [-18, 4, -12], [-2, 5, -16], { n: 14, door: 1.2, maat: 0.6, kleuren: FEL }); s.slinger(b, l, [2, 5, -16], [18, 4, -12], { n: 14, door: 1.2, maat: 0.6, kleuren: FEL });
  // andere kraampjes in de verte, met puntdak
  for (const [x, z, kl] of [[-15, -14, '#e0455c'], [-6, -20, '#35b6c9'], [17, -11, '#b98cff'], [-19, -3, '#ffc94d'], [20, -22, '#7bd88f']]) {
    b.voeg(v.blok(4.4, 2.4, 3, 0.1, 1), { pos: [x, 1.2, z], laag: 'hout', maat: 2, kleur: '#7a4d3a', kleur2: '#553224', ruw: 0.8 });
    b.voeg(v.kegel(3.4, 2.1, 10), { pos: [x, 3.45, z], laag: 'strepen', uv: [10, 1, true], kleur: kl, kleur2: '#fff2df', ruw: 0.7 });
    b.voeg(v.blok(3, 0.9, 0.1, 0.03, 1), { pos: [x, 1.5, z + 1.52], kleur: '#ffd890', gloei: 0.8 });
  }
  // voet van het reuzenrad
  for (const k of [-1, 1]) b.voeg(v.staaf(0.5, 0.35, 10, 8), { pos: [WIEL[0] + k * 2.6, WIEL[1] / 2 - 0.2, WIEL[2] - 0.8], rot: [0, 0, k * 0.31], kleur: '#c9d2e0', metaal: 0.6, ruw: 0.4 });
}

function bouwWiel(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  for (const rr of [7, 5.4]) b.voeg(v.ring(rr, 0.16, 48, 6), { kleur: '#e8ecf6', metaal: 0.5, ruw: 0.4, gloei: 0.15 });
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * 2 * PI;
    b.voeg(new THREE.BoxGeometry(14, 0.1, 0.1), { rot: [0, 0, a / 2], kleur: '#c9d2e0', metaal: 0.6, ruw: 0.4 });
    b.voeg(v.blok(1.4, 1.1, 1, 0.3, 1), { pos: [cos(a) * 7, sin(a) * 7, 0.4], kleur: FEL[i % 5], gloei: 0.45, ruw: 0.4 });
    for (let k = 0; k < 3; k++) { const q = a + k * PI / 18; b.voeg(v.bol(0.2, 6, 4), { pos: [cos(q) * 7, sin(q) * 7, 0.2], kleur: k % 2 ? '#ffd884' : '#ff9ac0', gloei: 1.5 }); }
  }
  b.voeg(v.bol(0.9, 12, 9), { kleur: '#ffd46a', gloei: 0.8 });
  return b.mesh({ schaduw: false, ontvang: false });
}

// De drie doelen, elk met hun voet op y = 0 en het midden op HART. Vorm verschilt: ronde schijf, ster, bol met punten.
function doelGeo(THREE, soort) {
  const v = vormen(THREE), b = new Bouwer(THREE), op = (z) => ({ pos: [0, HART, z], rot: [PI / 2, 0, 0] });
  b.voeg(v.staaf(0.06, 0.045, HART, 8), { pos: [0, HART / 2, -0.06], kleur: '#c9d2e0', metaal: 0.8, ruw: 0.35 });
  b.voeg(v.blok(0.4, 0.1, 0.24, 0.03, 1), { pos: [0, 0.05, -0.05], kleur: '#3b414d', metaal: 0.7, ruw: 0.4 });
  if (soort === 'schijf') {
    [[0.72, '#e0353f'], [0.54, '#fff6e6'], [0.36, '#e0353f'], [0.18, '#ffd23f']].forEach(([rr, kl], i) => b.voeg(v.staaf(rr, rr, 0.1, 18), { ...op(i * 0.022), kleur: kl, ruw: 0.35, gloei: 0.18 }));
  } else if (soort === 'ster') {
    const vorm = (rr) => new THREE.Shape(Array.from({ length: 10 }, (_, i) => { const a = PI / 2 + i * PI / 5, q = i % 2 ? rr * 0.46 : rr; return new THREE.Vector2(cos(a) * q, sin(a) * q); }));
    const plat = (rr, d) => new THREE.ExtrudeGeometry(vorm(rr), { depth: d, bevelEnabled: false });
    b.voeg(plat(0.56, 0.08), { pos: [0, HART, -0.04], kleur: '#fff6e6', ruw: 0.3, gloei: 0.5 });
    b.voeg(plat(0.44, 0.12), { pos: [0, HART, -0.01], kleur: '#ffc21a', metaal: 0.35, ruw: 0.25, gloei: 0.55 });
  } else {
    b.voeg(v.bol(0.37, 11, 8), { pos: [0, HART, 0], laag: 'mos', maat: 0.4, kleur: '#5b2a78', kleur2: '#8c46a8', ruw: 0.6 });
    for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI; b.voeg(v.kegel(0.11, 0.3, 4), { pos: [cos(a) * 0.47, HART + sin(a) * 0.47, 0], richt: [cos(a), sin(a), 0], kleur: '#9be22d', gloei: 0.35 }); }
    for (const k of [-1, 1]) b.voeg(v.blok(0.44, 0.09, 0.08, 0.03, 1), { pos: [0, HART, 0.37], rot: [0, 0, k * PI / 4], kleur: '#e9ff9a', gloei: 0.9 });
  }
  return b.geo();
}

// Kurkenblazer op een standaard, wijst de kraam in.
function bouwBlazer(THREE, kleur) {
  const v = vormen(THREE), b = new Bouwer(THREE), hoek = [-PI / 2 + 0.22, 0, 0];
  b.voeg(v.staaf(0.14, 0.14, 0.75, 16), { pos: [0, 0.22, 0], rot: hoek, kleur, ruw: 0.3, metaal: 0.2 });
  b.voeg(v.staaf(0.14, 0.23, 0.22, 16), { pos: [0, 0.325, -0.47], rot: hoek, kleur: '#ffd46a', metaal: 0.75, ruw: 0.25 });
  b.voeg(v.bol(0.2, 14, 10), { pos: [0, 0.12, 0.36], kleur: '#2d3142', ruw: 0.7 });
  b.voeg(v.blok(0.22, 0.2, 0.3, 0.05, 1), { pos: [0, 0.07, 0], laag: 'hout', maat: 0.6, kleur: '#9a6536', kleur2: '#6a4020' });
  return b.mesh();
}

function maakKruis(THREE, kleur) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  const een = (x, yc, z) => {
    // wit met donkere rand eromheen: leesbaar op een ster, een schijf en de donkere doeken
    b.voeg(new THREE.RingGeometry(0.27, 0.47, 28), { pos: [x, yc, z], kleur: '#15102a' });
    b.voeg(new THREE.RingGeometry(0.3, 0.44, 28), { pos: [x, yc, z + 0.001], kleur: '#fefefe' });
    b.voeg(new THREE.RingGeometry(0.33, 0.41, 28), { pos: [x, yc, z + 0.002], kleur });
    for (let i = 0; i < 4; i++) { const a = i * PI / 2; b.voeg(v.blok(0.24, 0.09, 0.02, 0.01, 1), { pos: [x + cos(a) * 0.5, yc + sin(a) * 0.5, z], rot: [0, 0, a], kleur }); }
  };
  RIJEN.forEach(({ y, z }) => een(0, y + HART, z));
  const m = b.mesh({ schaduw: false, ontvang: false });
  // Altijd vooraan: het kruis moet over het doel heen te zien zijn.
  m.material = new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, toneMapped: false, fog: false });
  m.renderOrder = 4;
  return m;
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(17), poppen = new Map(), o = new THREE.Object3D();
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE), fx = maakEffecten(THREE, 520);
  bouwKraam(THREE, b, l, r);
  const wiel = bouwWiel(THREE); wiel.position.set(...WIEL);
  groep.add(b.mesh(), l.mesh({ dubbel: true }), fx.mesh, wiel,
    maakGrond(THREE, { laag: 'zand', kleur: '#6d5560', kleur2: '#8b6c6a', vlak: 14, y: -0.22, zaad: 3 }),
    maakHorizon(THREE, 'heuvels', { kleur: '#2c3a5e', kleur2: '#455a80', hoogte: 11, zaad: 4 }));

  // de doelen: één instantiegroep per soort, elke plek op de band heeft in alle drie een vak
  const doelen = Object.fromEntries(Object.keys(SOORTEN).map((s) => [s, strooi(THREE, doelGeo(THREE, s), Array.from({ length: RIJEN.length * PER_RIJ }, () => [0, -9, 0, 0]), { schaduw: false })]));
  groep.add(...Object.values(doelen));

  // prijzen aan het dak (knuffelballen, ballonnen), lampenlijnen in de lucht en publiek naast de kraam
  const prijs = new Bouwer(THREE).voeg(v.bol(0.3, 10, 7),{ pos: [0, -0.62, 0], laag: 'veren', maat: 0.35, kleur: '#ffffff', kleur2: '#e4e4e4', ruw: 0.9 });
  for (const k of [-1, 1]) { prijs.voeg(v.bol(0.11, 6, 4), { pos: [k * 0.19, -0.37, 0], kleur: '#ffffff' }); prijs.voeg(v.bol(0.045, 5, 4), { pos: [k * 0.1, -0.56, 0.27], kleur: '#1a1722', ruw: 0.2 }); }
  prijs.voeg(v.staaf(0.012, 0.012, 0.34, 4), { pos: [0, -0.17, 0], kleur: '#f1e6cf' });
  const hang = Array.from({ length: 13 }, (_, i) => [-7.2 + i * 1.2, 3.3 - (i % 2) * 0.12, -4.9]);
  const prijzen = strooi(THREE, prijs.geo(), hang.map(([x, y, z], i) => [x, y, z, 1, 0, FEL[i % 5]]));
  const lampen = [];
  for (let k = 0; k < 3; k++) for (let i = 0; i <= 20; i++) { const u = i / 20; lampen.push([-22 + u * 44, 7 + k * 1.5 - 8 * u * (1 - u), -11 - k * 5, 1, 0, FEL[(i + k) % 5]]); }
  groep.add(prijzen, strooi(THREE, new Bouwer(THREE).voeg(v.bol(0.16, 6, 5), { kleur: '#ffffff', gloei: 1.4 }).geo(), lampen, { schaduw: false }),
    maakPubliek(THREE, [[-10.6, -1.6], [-10.4, 4.4], [10.5, -1.5], [10.3, 4.6], [-9, -9], [9.5, -9.5]].map(([x, z]) => [x, 0, z, 1.2, Math.atan2(-x, 6 - z)])));

  function nieuwePop(s) {
    const kleur = figuurInfo(s.figuur).kleur, houder = new THREE.Group(), figuur = maakFiguur(s.figuur, THREE), ring = spelerRing(THREE, kleur, 0.6);
    houder.add(figuur, ring); houder.position.set(s.x, 0, SPELER_Z); houder.rotation.y = PI;
    const blazer = bouwBlazer(THREE, kleur); blazer.position.set(s.x, 0.76, TOONBANK);
    const kurk = new Bouwer(THREE).voeg(v.staaf(0.13, 0.17, 0.24, 12), { rot: [-PI / 2 + 0.22, 0, 0], laag: 'ruis', maat: 0.3, kleur: '#e2b878', kleur2: '#b98a4e', gloei: 0.25 }).mesh({ schaduw: false });
    kurk.position.set(s.x, LOOP_Y + 0.17, LOOP_Z - 0.02);
    // herlaadbalk op de toonbank: vult van links naar rechts
    const vak = new Bouwer(THREE).voeg(v.blok(1.3, 0.05, 0.22, 0.02, 1), { kleur: '#20183a', ruw: 0.8 }).mesh({ schaduw: false });
    vak.position.set(s.x, 0.775, TOONBANK + 0.3);
    const vul = new Bouwer(THREE).voeg(v.blok(1.22, 0.05, 0.15, 0.02, 1), { pos: [0.61, 0, 0], kleur: '#ffffff', gloei: 0.7 }).mesh({ schaduw: false });
    vul.position.set(s.x - 0.61, 0.8, TOONBANK + 0.3);
    const kruis = maakKruis(THREE, kleur); kruis.position.x = s.x;
    const streep = new Bouwer(THREE).voeg(v.staaf(0.07, 0.12, 1, 8), { pos: [0, 0.5, 0], kleur: '#fff4c8', gloei: 1.8 }).mesh({ schaduw: false });
    streep.visible = false;
    const prop = new Bouwer(THREE).voeg(v.bol(0.17, 10, 8), { kleur, gloei: 0.9 }).mesh({ schaduw: false });
    prop.visible = false;
    groep.add(houder, blazer, kurk, vak, vul, kruis, streep, prop);
    return { figuur, houder, blazer, kurk, vul, kruis, streep, prop, nr: s.schot?.nr ?? 0, knal: -9, punten: 0, eind: new THREE.Vector3() };
  }

  const van = new THREE.Vector3(), naar = new THREE.Vector3(), OP = new THREE.Vector3(0, 1, 0);
  let wolk = 0, gejuicht = false;
  const op = [];
  return {
    zet(staat) {
      const k = klok.tijd.value, voorbij = klaar(staat);
      staat.rijen.forEach((rij, ri) => rij.doelen.forEach((d, i) => {
        const vak = ri * PER_RIJ + i, { y, z } = RIJEN[ri];
        // geraakt: klapt naar achteren om; een nieuw doel komt overeind
        if (op[vak]?.id !== d.id) op[vak] = { id: d.id, sinds: op[vak] ? k : -9 };
        const om = d.neer ? min(1.5, d.neer * 11) : 1.5 * max(0, 1 - (k - op[vak].sinds) * 5);
        for (const [soort, m] of Object.entries(doelen)) {
          const s = soort === d.soort ? rand1(d.x) : 0;
          o.position.set(d.x, y, z); o.rotation.set(-om, 0, soort === 'stink' ? sin(k * 5 + vak) * 0.08 : 0); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(vak, o.matrix);
          m.instanceMatrix.needsUpdate = true;
        }
      }));
      for (const s of staat.spelers) {
        if (!poppen.has(s.id)) poppen.set(s.id, nieuwePop(s));
        const p = poppen.get(s.id);
        if ((s.schot?.nr ?? 0) !== p.nr) {
          p.nr = s.schot.nr; p.knal = k; p.punten = s.schot.punten;
          const rij = RIJEN[s.schot.rij];
          if (rij) p.eind.set(s.x, rij.y + HART, rij.z); else p.eind.set(s.x, 2.35, -5.15);
          const { x, y, z } = p.eind;
          if (p.punten > 0) { fx.sterren(x, y, z + 0.2, p.punten > 1 ? '#ffd23f' : '#fff3c0'); if (p.punten > 1) fx.confetti(x, y, z + 0.2); else fx.vonken(x, y, z + 0.2); }
          else if (p.punten < 0) fx.spuit('wolk', x, y, z + 0.2, { n: 18, kleur: ['#9be22d', '#c7f25a', '#7a3a96'], snel: 2.4, omhoog: 1.8, val: 0, duur: 1.2, maat: 0.9 });
          else fx.stof(x, y - 0.1, z + 0.2, '#8fa0e8');
          fx.spuit('wolk', s.x, LOOP_Y + 0.2, LOOP_Z - 0.15, { n: 4, kleur: '#fff4e0', snel: 0.9, omhoog: 0.6, val: 0, duur: 0.35, maat: 0.35 });
        }
        const sinds = k - p.knal, geladen = s.herlaad === 0, deel = 1 - s.herlaad / HERLAAD;
        stand(p.figuur, voorbij ? 'juich' : sinds < 0.18 ? 'duw' : sinds < 0.9 && p.punten < 0 ? 'baal' : '');
        p.houder.rotation.y = voorbij ? 0 : PI;
        p.blazer.position.z = TOONBANK + max(0, 0.25 - sinds) * 1.1;
        p.kurk.visible = geladen;
        p.vul.scale.x = max(0.02, deel);
        p.vul.position.y = geladen ? 0.815 : 0.8;
        p.kruis.visible = !voorbij;
        p.kruis.material.opacity = geladen ? 1 : 0.4;
        // streep van de loop naar waar het schot aankomt
        p.streep.visible = p.prop.visible = sinds < 0.16;
        if (p.streep.visible) {
          van.set(s.x, LOOP_Y + 0.22, LOOP_Z - 0.1); naar.copy(p.eind).sub(van);
          p.streep.position.copy(van); p.streep.scale.set(1, naar.length(), 1); p.streep.quaternion.setFromUnitVectors(OP, naar.normalize());
          p.prop.position.copy(p.eind); p.prop.scale.setScalar(1 + sinds * 5);
        }
      }
      if (voorbij && !gejuicht) {
        gejuicht = true;
        const top = max(...staat.spelers.map((s) => s.score));
        for (const s of staat.spelers) if (s.score === top) fx.confetti(s.x, 1.6, SPELER_Z - 0.5);
      }
      // omgeving op de gedeelde klok
      wiel.rotation.z = k * 0.12;
      hang.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.rotation.set(0, 0, sin(k * 1.4 + i * 1.3) * 0.16); o.scale.setScalar(0.85 + (i % 3) * 0.1); o.updateMatrix(); prijzen.setMatrixAt(i, o.matrix); });
      prijzen.instanceMatrix.needsUpdate = true;
      if (k > wolk) {                                     // stinkbommen dampen, zodat je ze ook aan de beweging herkent
        wolk = k + 0.22;
        staat.rijen.forEach((rij, ri) => rij.doelen.forEach((d) => {
          if (d.soort === 'stink' && !d.neer && rand1(d.x) === 1) fx.spuit('wolk', d.x, RIJEN[ri].y + HART + 0.5, RIJEN[ri].z, { n: 1, kleur: '#b6ee4a', snel: 0.2, omhoog: 0.9, val: 0, duur: 0.7, maat: 0.34 });
        }));
      }
    },
    weg() { thema.weg(); ruimOp(groep); poppen.clear(); },
  };
}
