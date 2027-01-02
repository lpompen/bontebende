// Hengelwedstrijd: 2 tot 4 hengels aan een vijver. Gaat de dobber echt onder, dan wint wie het eerst trekt.
// Trek je te vroeg, dan ben je je beurt voor deze vis kwijt.
import { Bouwer, glad, graspol, klok, maakEffecten, maakHorizon, maakPubliek, maakWater, mix, ruis, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'hengelen', titel: 'Hengelwedstrijd', uitleg: 'Dobber weg? Trek! Maar niet te vroeg.', duurSec: 45 };

// BEET: zo lang wacht de vis; NA: rust na een vis; LAATSTE: na deze tijd wordt er niet meer ingegooid.
export const BEET = 2, NA = 1.2, LAATSTE = 36, GROOT = 3, NEPDUUR = 0.4;
const tussen = (a, b) => a + Math.random() * (b - a);

function nieuweVis(staat) {
  staat.nr++;
  staat.fase = 'wacht';
  staat.klok = 0;
  staat.neps = [];
  let t = 0;
  for (let i = Math.floor(Math.random() * 3); i > 0; i--) staat.neps.push(t += tussen(0.6, 1.3));
  staat.wacht = (t || 0.5) + tussen(0.7, 1.9);
  staat.groot = staat.grote.includes(staat.nr);
  staat.gevangen = [];
  staat.tekst = staat.groot ? `Grote vis! ${GROOT} punten` : '';
  for (const s of staat.spelers) {
    s.fout = false;
    // wat een computer bij deze vis doet; voor iedereen op dezelfde manier getrokken
    s.reactie = Math.max(0.3, s.vlot + tussen(-0.12, 0.16)) + (Math.random() < 0.12 ? 0.35 : 0);
    s.trap = staat.neps.length && Math.random() < 0.12 ? Math.floor(Math.random() * staat.neps.length) : -1;
  }
}

export function start(spelers) {
  const staat = {
    t: 0, nr: 0, fase: 'wacht', klok: 0, wacht: 0, neps: [], groot: false, gevangen: [], tekst: '', gedaan: false,
    grote: [3 + Math.floor(Math.random() * 3), 7 + Math.floor(Math.random() * 3)],
    spelers: spelers.map((s) => ({ ...s, score: 0, fout: false, foutT: 0, vorige: false, vlot: tussen(0.6, 0.85), reactie: 0, trap: -1 })),
  };
  nieuweVis(staat);
  return staat;
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  if (staat.gedaan) return staat;
  staat.klok += dt;
  // eerst alle drukken van deze stap verzamelen, dan pas verrekenen: gelijktijdig is gedeeld
  const trekt = staat.spelers.filter((s) => {
    const nu = invoer[s.id].actie, druk = nu && !s.vorige;
    s.vorige = nu;
    return druk && !s.fout;
  });
  if (staat.fase === 'na') {
    if (staat.klok >= NA) {
      if (staat.t >= LAATSTE) staat.gedaan = true;
      else nieuweVis(staat);
    }
    return staat;
  }
  const klaarMet = (tekst) => { staat.fase = 'na'; staat.klok = 0; staat.tekst = tekst; };
  if (staat.fase === 'wacht') {
    for (const s of trekt) { s.fout = true; s.foutT = staat.t; }
    if (staat.spelers.every((s) => s.fout)) klaarMet('Allemaal te vroeg!');
    else if (staat.klok >= staat.wacht) { staat.fase = 'beet'; staat.klok = 0; }
  } else if (trekt.length) {
    for (const s of trekt) s.score += staat.groot ? GROOT : 1;
    staat.gevangen = trekt.map((s) => s.id);
    klaarMet(`${trekt.map((s) => s.naam).join(' en ')} ${trekt.length > 1 ? 'vangen' : 'vangt'} ${staat.groot ? 'de grote vis' : 'de vis'}!`);
  } else if (staat.klok >= BEET) klaarMet('De vis zwemt weg');
  return staat;
}

export const klaar = (staat) => staat.gedaan || staat.t >= meta.duurSec;

export function rangorde(staat) {
  const scores = [...new Set(staat.spelers.map((s) => s.score))].sort((a, b) => b - a);
  return scores.map((n) => staat.spelers.filter((s) => s.score === n).map((s) => s.id));
}

export function bot(staat, spelerId) {
  const s = staat.spelers.find((p) => p.id === spelerId);
  const wil = !s.fout && ((staat.fase === 'beet' && staat.klok >= s.reactie)
    || (staat.fase === 'wacht' && s.trap >= 0 && staat.klok >= staat.neps[s.trap] + 0.3));
  return { x: 0, y: 0, actie: wil && !s.vorige };
}

// ---------------------------------------------------------------- beeld: een steiger aan een vijver op een zomerochtend
const { sin, cos, PI, abs, min, max } = Math;
const WATER = -0.35, VOET = -1.9, DOBBER = 2;
// plekken op de steiger, netjes verdeeld per aantal spelers
export const plekken = (n) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * [4.8, 3.9, 3.2][n - 2]);
const THEMA = {
  zenit: '#3f86d8', midden: '#9ccdf0', kim: '#ffe4c0', zon: [-9, 12, 6], zonKleur: '#ffe2b0', zonKracht: 2.9, gloed: [-0.6, 0.22, -1], gloedKleur: '#fff0c4',
  hemel: '#dff0ff', bodem: '#6f8a58', vulKracht: 0.85, rand: '#ffd9b0', randKracht: 1.1, mist: [32, 130], mistKleur: '#e8d9c4', wolk: 0.6, schaduw: 13,
};
// oever: een superellips rond de vijver
const oever = (a, r = 1) => { const c = cos(a), s = sin(a); return [11.4 * r * Math.sign(c) * abs(c) ** 0.75, 0.8 + 7.4 * r * Math.sign(s) * abs(s) ** 0.75]; };

function bouwVijver(THREE, b, l, r) {
  const v = vormen(THREE), s = stukken(THREE);
  // land rondom de vijver: van onder water omhoog tot een glooiend grasveld
  const ringen = [0.94, 1, 1.05, 1.18, 1.5, 2.2, 4, 9], hoog = [-1.1, -0.35, -0.08, 0.02, 0.05, 0.3, 1, 2.2];
  b.voeg(v.rooster(7, 96, (u, w) => { const i = Math.round(u * 7), [x, z] = oever(w * 2 * PI, ringen[i] + (i < 3 ? 0.035 * (ruis(w * 40, i) - 0.5) : 0)); return [x, hoog[i] + (i > 3 ? 0.25 * (ruis(x * 0.3, z * 0.3) - 0.5) : 0), z]; }),
    { laag: 'gras', kleur: '#69a63e', kleur2: '#93c654', ruw: 0.95, tint: (k, p, n, _, k2) => { if (p.y < 0) { k.set('#b89562'); k2.set('#d8bc84'); } else k.multiplyScalar(0.85 + 0.28 * ruis(p.x * 0.3, p.z * 0.3)); } });
  // keien en riet langs de waterkant
  for (let i = 0; i < 26; i++) { const [x, z] = oever(i / 26 * 2 * PI + r() * 0.15, 0.99 + r() * 0.05); s.kei(b, [x, -0.15, z], 0.35 + r() * 0.65, i + 2, { mos: i % 3 ? '' : '#6f9a46' }); }
  const riet = [[-9.6, -2.6, 16], [-10.6, 0.2, 9], [10, -1.8, 14], [10.6, 2.4, 8], [-8.6, 5.4, 12], [8.8, 5.7, 15], [-6.6, -5.4, 9], [7.2, -5.2, 7], [-3, 7.7, 6], [4.6, 7.6, 5], [-11, 3.6, 7]];
  for (const [x, z, n] of riet) for (let i = 0; i < n; i++) {
    const px = x + (r() - 0.5) * 1.5, pz = z + (r() - 0.5) * 1.1, h = 0.8 + r() * (z > 4 ? 0.5 : 1);
    l.voeg(v.blad(h, 0.16, { krul: 0.25, nu: 4, nv: 1 }), { pos: [px, WATER, pz], rot: [0, r() * 6, (r() - 0.5) * 0.3], laag: 'vezel', kleur: '#4f8f3a', kleur2: '#b4cf62', wind: (q) => q.y * 0.07 });
    if (i % 3 === 0) {
      b.voeg(v.staaf(0.022, 0.016, h + 0.35, 5), { pos: [px + 0.1, WATER + (h + 0.35) / 2, pz], kleur: '#8fae4c', wind: (q) => (q.y + h / 2) * 0.05 });
      b.voeg(v.staaf(0.075, 0.07, 0.34, 8), { pos: [px + 0.1, WATER + h + 0.42, pz], laag: 'vezel', maat: 0.2, kleur: '#7a4a26', kleur2: '#a5693a', wind: 0.05 });
    }
  }
  // waterlelies, weg van de dobbers
  for (const [x, z, m] of [[-7.8, 1.4, 1], [-7, 2.7, 0.7], [-8.3, 3, 0.55], [7.7, 0.6, 0.9], [8.2, 2.2, 0.65], [-3.3, 5.4, 0.8], [3.4, 5.9, 1], [2.5, 5.1, 0.6], [0, 6.4, 0.5], [-9, -4.2, 0.8], [8.6, -3.8, 0.9], [6.6, 4.4, 0.55]]) {
    b.voeg(v.rooster(2, 26, (u, w) => { const a = w * 5.6, k = u * 0.62 * m; return [cos(a) * k, 0.02 * u * u, sin(a) * k]; }), { pos: [x, WATER + 0.02, z], rot: [0, r() * 6, 0], laag: 'blad', kleur: '#3f9448', kleur2: '#7fc25c', ruw: 0.5 });
    if (m > 0.75) { for (let i = 0; i < 9; i++) l.voeg(v.blad(0.3 * m, 0.16 * m, { krul: 0.4, nu: 3, nv: 2 }), { pos: [x, WATER + 0.05, z], rot: [0.85, i * 0.7, 0, 'YXZ'], kleur: i % 2 ? '#fff0f6' : '#ff9fc4', ruw: 0.5 }); b.voeg(v.bol(0.09 * m, 8, 6), { pos: [x, WATER + 0.16, z], kleur: '#ffcf3a', gloei: 0.2 }); }
  }
  // steiger: planken op palen, met een loopplank naar de achterkant
  const plank = (x, z, w, d, i) => b.voeg(v.blok(w, 0.18, d, 0.04, 1), { pos: [x, -0.09 - (i % 3) * 0.006, z], laag: 'hout', maat: 1.6, kleur: ['#c99a62', '#b9874f', '#d4a970'][i % 3], kleur2: '#7c5330', ruw: 0.8 });
  for (let i = 0; i < 30; i++) plank(-7.25 + i * 0.5, -2.05, 0.47, 2.6 + (ruis(i * 3.1, 1) - 0.5) * 0.25, i);
  for (let i = 0; i < 9; i++) plank(0, -3.65 - i * 0.5, 2.2, 0.46, i + 1);
  for (const x of [-7.4, -3.7, 0, 3.7, 7.4]) for (const z of [-0.8, -3.3]) {
    b.voeg(v.staaf(0.17, 0.15, 1.7, 10), { pos: [x, -0.55, z], laag: 'schors', maat: 0.8, kleur: '#8a6038', kleur2: '#4b2f1c' });
    b.voeg(v.ring(0.17, 0.035, 14, 5), { pos: [x, 0.19, z], rot: [PI / 2, 0, 0], laag: 'stof', kleur: '#efe2c4' });
  }
  for (const x of [-7.4, 7.4]) s.vlag(b, l, [x, 0.2, -3.3], 1.5, x < 0 ? '#ff5d6c' : '#35b6c9');
  s.slinger(b, l, [-7.4, 1.25, -3.3], [-1.2, 1.25, -3.3], { n: 12, door: 0.35 }); s.slinger(b, l, [1.2, 1.25, -3.3], [7.4, 1.25, -3.3], { n: 12, door: 0.35 });
  for (const x of [-1.2, 1.2]) s.lantaarn(b, [x - 0.3, 0, -3.3], 1.25);
  s.ton(b, [-6.9, 0, -2.9], 0.9); s.ton(b, [7, 0, -2.8], 0.75, '#8d5f36');
  // roeibootje aan de steiger
  const boot = (u, w, k) => { const t = w * 2 - 1, br = k * max(0, 1 - t * t) ** 0.55; return [br * cos(PI * u), -br * 0.55 * sin(PI * u) + 0.12 * t * t, t * 1.6]; };
  for (const [k, kleur] of [[0.72, '#c4473f'], [0.62, '#e8c99a']]) l.voeg(v.rooster(10, 16, (u, w) => boot(u, w, k)), { pos: [-9, WATER + 0.3, 2.3], rot: [0, 0.5, 0], laag: 'hout', uv: [1, 3], kleur, kleur2: '#6a3322' });
  b.voeg(v.blok(1.2, 0.09, 0.32, 0.03, 1), { pos: [-9, WATER + 0.22, 2.3], rot: [0, 0.5, 0], laag: 'hout', kleur: '#a9713d' });
  // oevergroen en bomen; achteraan laag
  for (const [x, z, m] of [[-13, -4, 1.25], [-14.5, 2.5, 1.1], [13.2, -3, 1.3], [14.2, 4.5, 1]]) s.boom(b, [x, 0, z], m, Math.round(x + 20));
  for (const [x, z, m, bl] of [[-10.5, -7.5, 1.1, '#fff0a0'], [-8.6, -8.4, 0.8], [-3.4, -9.2, 0.9, '#ff9fc4'], [3.8, -8.8, 1, '#ffffff'], [9.6, -7.6, 1.2], [11.4, -6.2, 0.8, '#ff8a6a'], [-12.4, 6.6, 1, '#ff9fc4'], [12, 7, 1.1, '#fff0a0'], [-6, 9.4, 0.9], [6.8, 9.5, 0.9, '#ffffff'], [0.8, -10.6, 0.7]]) s.struik(b, [x, 0, z], m, Math.round(x * 3 + 60), { bloem: bl });
  for (const [x, z] of [[-6.4, -8.4], [6.2, -9], [12.6, 0.5], [-12.2, -0.6]]) {   // paddenstoelen
    b.voeg(v.staaf(0.14, 0.1, 0.4, 8), { pos: [x, 0.2, z], kleur: '#f4e8d0' });
    b.voeg(v.draai([[0.42, 0.36], [0.38, 0.52], [0.2, 0.66], [0, 0.7]], 16), { pos: [x, 0, z], laag: 'stippen', maat: 0.3, kleur: '#e4483c', kleur2: '#fff3e0', ruw: 0.4 });
  }
}

function bouwVis(THREE, kleur, buik) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.romp([[-0.42, 0.03, 0.03], [-0.3, 0.1, 0.17], [0, 0.16, 0.27], [0.25, 0.14, 0.22], [0.42, 0.02, 0.03]], { nu: 9, nv: 12 }), { rot: [0, 0, -PI / 2], laag: 'veren', maat: 0.3, kleur, kleur2: buik, ruw: 0.25, metaal: 0.2 });
  b.voeg(v.blad(0.3, 0.38, { krul: 0.1, dik: 0.015, nu: 3, nv: 3, punt: 0 }), { pos: [-0.38, 0, 0], rot: [0, PI / 2, PI / 2], kleur: buik });
  b.voeg(v.blad(0.22, 0.2, { krul: 0.5, dik: 0.015, nu: 3, nv: 2 }), { pos: [0, 0.22, 0], rot: [0, PI / 2, 0.6], kleur: buik });
  for (const k of [-1, 1]) b.voeg(v.bol(0.055, 8, 6), { pos: [0.27, 0.08, k * 0.15], kleur: '#fefefe' }).voeg(v.bol(0.03, 6, 5), { pos: [0.29, 0.085, k * 0.19], kleur: '#15131c' });
  return b.mesh();
}
const VISSEN = [['#ff8a3d', '#ffd9a0'], ['#4fa8d8', '#d8f2ff'], ['#8fbf4a', '#eef7b0'], ['#d8628f', '#ffd2e2']];

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(47);
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE), fx = maakEffecten(THREE, 520), water = maakWater(THREE, { diep: '#17657a', ondiep: '#52b9ad', y: WATER, oevers: [[-7.4, -0.8, 0.2], [-3.7, -0.8, 0.2], [0, -0.8, 0.2], [3.7, -0.8, 0.2], [7.4, -0.8, 0.2], [-9, 2.3, 0.9], [-9.6, -2.6, 0.9], [10, -1.8, 0.9], [-8.6, 5.4, 0.9], [8.8, 5.7, 1]] });
  bouwVijver(THREE, b, l, r);
  groep.add(water, b.mesh(), l.mesh({ dubbel: true }), maakHorizon(THREE, 'bomen', { straal: 70, hoogte: 9, y: 0.5 }), fx.mesh);

  // graspollen, publiek op de oever en de beesten
  const pollen = Array.from({ length: 150 }, () => { const [x, z] = oever(r() * 2 * PI, 1.08 + r() * 0.5); return [x, 0, z, 0.7 + r() * 0.7, r() * 6]; });
  groep.add(strooi(THREE, graspol(THREE), pollen, { schaduw: false, dubbel: true }));
  groep.add(maakPubliek(THREE, [[-12.4, -6.4], [-11.4, -7], [-13.2, -1.6], [-4.8, -8], [-3.9, -8.5], [4.9, -7.8], [5.8, -8.3], [11.9, -4.8], [13, 1.8], [12.5, 2.8]].map(([x, z]) => [x, 0.05, z, 1.1, Math.atan2(-x, 2 - z)])));
  const eendB = new Bouwer(THREE);
  eendB.voeg(v.romp([[-0.38, 0.01, 0.01], [-0.2, 0.2, 0.17], [0.08, 0.24, 0.2], [0.34, 0.06, 0.05]], { nu: 8, nv: 12 }), { pos: [0, 0.14, 0], rot: [PI / 2, 0, 0], kleur: '#ffe15a', ruw: 0.5 });
  eendB.voeg(v.bol(0.15, 12, 9), { pos: [0, 0.42, 0.24], kleur: '#ffe15a', ruw: 0.5 }).voeg(v.kegel(0.065, 0.17, 7), { pos: [0, 0.4, 0.42], rot: [PI / 2, 0, 0], kleur: '#ff8f2e' });
  for (const k of [-1, 1]) eendB.voeg(v.bol(0.03, 6, 5), { pos: [k * 0.09, 0.47, 0.34], kleur: '#15131c' });
  const eenden = strooi(THREE, eendB.geo(), [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]);
  const libB = new Bouwer(THREE).voeg(v.staaf(0.035, 0.015, 0.5, 6), { rot: [PI / 2, 0, 0], kleur: '#2fd0c8', metaal: 0.5, gloei: 0.2 });
  for (const [x, z] of [[-0.2, 0.08], [0.2, 0.08], [-0.17, -0.07], [0.17, -0.07]]) libB.voeg(v.bol(0.09, 7, 4), { pos: [x, 0.02, z], schaal: [2, 0.08, 0.55], kleur: '#eaffff', gloei: 0.5 });
  const libellen = strooi(THREE, libB.geo(), [[0, 0, 0], [0, 0, 0], [0, 0, 0]], { schaduw: false });
  groep.add(eenden, libellen);

  // schaduwen onder water: een kleine per dobber, een grote voor de grote vis
  const donker = new THREE.MeshBasicMaterial({ color: '#05242e', transparent: true, opacity: 0.55, depthWrite: false });
  const silhouet = () => {
    const vorm = new THREE.Shape();
    vorm.moveTo(0.6, 0); vorm.bezierCurveTo(0.35, 0.34, -0.15, 0.24, -0.38, 0.06); vorm.lineTo(-0.66, 0.24); vorm.lineTo(-0.58, 0); vorm.lineTo(-0.66, -0.24); vorm.lineTo(-0.38, -0.06); vorm.bezierCurveTo(-0.15, -0.24, 0.35, -0.34, 0.6, 0);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(vorm, 10).rotateX(-PI / 2), donker);
    m.position.y = WATER + 0.015; groep.add(m); return m;
  };
  const reus = silhouet();

  const o = new THREE.Object3D(), op = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  const zetPlek = (m, i, x, y, z, ry = 0, s = 1) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true; };
  const spelers = new Map();
  function nieuweSpeler(s, i, x) {
    const kleur = figuurInfo(s.figuur).kleur, figuur = maakFiguur(s.figuur, THREE), ring = spelerRing(THREE, kleur);
    figuur.position.set(x, 0, VOET); ring.position.set(x, 0, VOET);
    // hengel: ligt langs +z vanaf de handen
    const hb = new Bouwer(THREE);
    hb.voeg(v.slang([[0, 0, -0.25], [0, 0.04, 0.9], [0, 0, 2.3]], [0.07, 0.045, 0.022], { nu: 10, nv: 7 }), { laag: 'vezel', kleur: '#d9b070', kleur2: '#a8773f', ruw: 0.4 });
    hb.voeg(v.staaf(0.085, 0.085, 0.45, 10), { pos: [0, 0, 0], rot: [PI / 2, 0, 0], kleur, ruw: 0.5 }).voeg(v.ring(0.12, 0.04, 14, 6), { pos: [0.1, 0, 0.35], rot: [0, PI / 2, 0], kleur: '#d6dbe2', metaal: 0.8, ruw: 0.3 });
    const hengel = hb.mesh(); hengel.position.set(x + 0.28, 0.75, VOET + 0.35); hengel.rotation.order = 'YXZ';
    // dobber: rood boven, wit onder, wit pennetje met een bolletje in de eigen kleur
    const db = new Bouwer(THREE);
    db.voeg(new THREE.SphereGeometry(0.3, 18, 8, 0, 2 * PI, 0, PI / 2), { kleur: '#f0342c', ruw: 0.2 }).voeg(new THREE.SphereGeometry(0.3, 18, 8, 0, 2 * PI, PI / 2, PI / 2), { kleur: '#fefefe', ruw: 0.2 });
    db.voeg(v.staaf(0.04, 0.03, 0.34, 6), { pos: [0, 0.43, 0], kleur: '#fefefe' }).voeg(v.bol(0.11, 10, 8), { pos: [0, 0.65, 0], kleur, gloei: 0.3 });
    const dobber = db.mesh();
    const lijn = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 4), new THREE.MeshBasicMaterial({ color: '#f4fbff' }));
    // uitroepteken: geel met donkere rand, schuin naar de camera
    const ub = new Bouwer(THREE);
    for (const [dik, z, k, gl] of [[0.09, -0.12, '#3a1c10', 0], [0, 0, '#ffe02e', 0.9]]) ub.voeg(v.staaf(0.11 + dik, 0.25 + dik, 0.75 + dik, 14), { pos: [0, 0.34, z], kleur: k, gloei: gl }).voeg(v.bol(0.19 + dik, 14, 10), { pos: [0, -0.3, z], kleur: k, gloei: gl });
    const roep = ub.mesh({ schaduw: false }); roep.rotation.x = -PI / 4; roep.position.set(x, 1.3, DOBBER);
    // emmer in de eigen kleur, met een staart per gevangen punt
    const ex = x - 0.85, ez = VOET + 0.55;
    const emmer = new Bouwer(THREE)
      .voeg(v.draai([[0, 0.02], [0.32, 0.02], [0.43, 0.62], [0.38, 0.6], [0.29, 0.1], [0, 0.1]], 20), { laag: 'metaal', kleur, ruw: 0.35, metaal: 0.2 })
      .voeg(v.ring(0.43, 0.035, 24, 6), { pos: [0, 0.62, 0], rot: [PI / 2, 0, 0], kleur: '#eef2f6', metaal: 0.7, ruw: 0.3 })
      .voeg(new THREE.CircleGeometry(0.37, 20).rotateX(-PI / 2), { pos: [0, 0.5, 0], kleur: '#3f93b5', ruw: 0.15 }).mesh();
    emmer.position.set(ex, 0, ez);
    const staart = strooi(THREE, new Bouwer(THREE).voeg(v.blad(0.38, 0.26, { krul: 0.2, dik: 0.012, nu: 3, nv: 3, punt: 0 }), { kleur: '#ffffff', ruw: 0.3 }).geo(),
      Array.from({ length: 12 }, (_, n) => { const m = new THREE.Object3D(), a = n * 2.4; m.position.set(ex + cos(a) * 0.2, 0.46 + n * 0.018, ez + sin(a) * 0.2); m.rotation.set(sin(a) * 0.5, 0, -cos(a) * 0.5); m.updateMatrix(); return m.matrix; }));
    for (let n = 0; n < 12; n++) staart.setColorAt(n, new THREE.Color(VISSEN[n % 4][0]));
    const vis = bouwVis(THREE, ...VISSEN[i]); vis.visible = false;
    const schaduw = silhouet();
    groep.add(figuur, ring, hengel, dobber, lijn, roep, emmer, staart, vis);
    return { x, figuur, hengel, dobber, lijn, roep, staart, vis, schaduw, fout: false, spat: 0, delen: [figuur, ring, hengel, dobber, lijn, roep, emmer, staart, vis, schaduw] };
  }

  let vorig = null, aantal = 0;
  // Kringen staan rechtop naar de camera en zouden half onder water verdwijnen: hoger en evenveel naar voren.
  const kring = (x, maat, duur, kleur = '#ffffff') => { const h = maat * 0.4; fx.spuit('ring', x, WATER + h, DOBBER + h, { n: 1, kleur, snel: 0, omhoog: 0, val: 0, duur, maat, spreid: 0 }); };
  const spetter = (x, n, omhoog) => fx.spuit('druppel', x, WATER + 0.1, DOBBER, { n, kleur: ['#e9fbff', '#9fe3f2'], snel: 2.2, omhoog, val: 12, duur: 0.8, maat: 0.2, spreid: 0.35 });
  return {
    zet(staat) {
      const k = klok.tijd.value, voorbij = staat.t > 0 && klaar(staat), nieuw = !vorig || vorig.nr !== staat.nr || vorig.fase !== staat.fase;
      const beet = staat.fase === 'beet', na = staat.fase === 'na';
      const nep = staat.fase === 'wacht' ? staat.neps.find((n) => staat.klok >= n && staat.klok < n + NEPDUUR) : undefined;
      const nepNieuw = nep !== undefined && (vorig?.nep !== nep || vorig?.nr !== staat.nr);
      const top = max(...staat.spelers.map((s) => s.score)), xs = plekken(staat.spelers.length);
      if (aantal !== staat.spelers.length) {       // ander aantal: de plekken opnieuw verdelen
        for (const p of spelers.values()) for (const deel of p.delen) ruimOp(deel);
        spelers.clear(); aantal = staat.spelers.length;
      }

      staat.spelers.forEach((s, i) => {
        if (!spelers.has(s.id)) spelers.set(s.id, nieuweSpeler(s, i, xs[i]));
        const p = spelers.get(s.id), x = p.x, vangt = na && staat.gevangen.includes(s.id), mis = s.fout ? staat.t - s.foutT : -1;
        // stand van hengel en dobber
        let helling = -0.5 + sin(k * 1.3 + i) * 0.03, dx = x, dy = WATER + 0.04 + sin(k * 2 + i * 2) * 0.025, dz = DOBBER, kantel = sin(k * 1.4 + i) * 0.08, zien = true;
        if (nep !== undefined && !s.fout) { const u = staat.klok - nep; dy += sin(u * 32) * 0.1 * (1 - u / NEPDUUR); kantel = sin(u * 26) * 0.4; }
        if (beet && !s.fout) { zien = false; dy = WATER - 0.6; helling = -0.12 + sin(k * 30) * 0.05; }
        if (vangt) helling = -0.5 - 0.75 * glad(0, 0.15, staat.klok);
        if (s.fout) {                               // lege lijn uit het water: de dobber bungelt aan de hengel
          const u = glad(0, 0.35, mis);
          helling = -0.5 - 0.65 * u; dz = mix(DOBBER, 0.35, u); dy = mix(WATER, 1.15, u) + sin(u * PI) * 0.8; dx = x + 0.28 * u + sin(k * 5 + i) * 0.12 * u; kantel = sin(k * 5 + i) * 0.4;
        }
        p.hengel.rotation.set(helling, -0.08, 0);
        p.dobber.position.set(dx, dy, dz); p.dobber.rotation.z = kantel; p.dobber.visible = zien;
        // lijn van de top van de hengel naar de dobber (of het water in)
        d.set(0, 0, 2.3).applyEuler(p.hengel.rotation).add(p.hengel.position);
        o.position.set(dx, zien ? dy + 0.6 : WATER, dz).sub(d);
        const lang = o.position.length();
        p.lijn.position.copy(d).addScaledVector(o.position, 0.5); p.lijn.quaternion.setFromUnitVectors(op, o.position.normalize()); p.lijn.scale.set(1, lang, 1);
        p.roep.visible = beet && !s.fout;
        if (p.roep.visible) { const pop = glad(0, 0.12, staat.klok); p.roep.scale.setScalar(pop * (1.15 + abs(sin(k * 9)) * 0.2)); p.roep.position.y = 1.25 + abs(sin(k * 9)) * 0.2; }

        // effecten
        if (beet && !s.fout) {
          if (nieuw) { spetter(x, 26, 6.5); kring(x, 3.2, 0.9); }
          else if (k > p.spat) { p.spat = k + 0.18; spetter(x, 5, 3); kring(x, 2.2, 0.7); }
        }
        if (nepNieuw && !s.fout) kring(x, 1.3, 0.6, '#d6f6f2');
        if (s.fout && !p.fout) { spetter(x, 12, 4);fx.spuit('wolk', x, 2.1, VOET, { n: 6, kleur: '#8d93a6', snel: 0.8, omhoog: 0.6, val: 0, duur: 0.9, maat: 0.5 }); }
        p.fout = s.fout;
        stand(p.figuur, voorbij ? (s.score === top ? 'juich' : '') : vangt ? 'juich' : s.fout ? 'baal' : beet ? 'duw' : '');

        // de vis vliegt met een boog van het water in de emmer
        const vlucht = staat.klok / 0.75;
        p.vis.visible = vangt && vlucht < 1;
        if (p.vis.visible) {
          p.vis.position.set(mix(x, x - 0.85, vlucht), mix(WATER, 0.6, vlucht) + sin(vlucht * PI) * 2.6, mix(DOBBER, VOET + 0.55, vlucht));
          p.vis.rotation.set(0, PI / 2, mix(1.3, -1.5, vlucht) + sin(k * 25) * 0.25); p.vis.scale.setScalar(staat.groot ? 2.4 : 1.35);
        }
        if (vangt && nieuw) { spetter(x, 26, 6.5); kring(x, 3, 1); fx.sterren(x, 1.2, DOBBER); if (staat.groot) fx.confetti(x, 1.5, VOET); }
        if (vangt && vorig?.fase === 'na' && vorig.klok < 0.75 && staat.klok >= 0.75) fx.spuit('druppel', x - 0.85, 0.65, VOET + 0.55, { n: 14, kleur: '#bfeaff', snel: 1.6, omhoog: 3.4, val: 9, duur: 0.6, maat: 0.16 });
        p.staart.count = max(0, min(12, s.score - (p.vis.visible ? (staat.groot ? GROOT : 1) : 0)));

        // kleine schaduw draait rond de dobber; bij de beet duikt hij erop af
        const sch = p.schaduw, a = k * (0.9 + i * 0.07) + i * 1.9 + staat.nr, straal = beet ? 0.1 : 0.75 + sin(k * 0.7 + i) * 0.2;
        sch.visible = !staat.groot && !na;
        sch.position.x = x + cos(a) * straal; sch.position.z = DOBBER + sin(a) * straal * 0.7; sch.rotation.y = Math.atan2(-cos(a) * 0.7, -sin(a)); sch.scale.setScalar(0.85);
      });

      // de grote schaduw zwemt onder alle dobbers door
      reus.visible = staat.groot && !(na && staat.gevangen.length);
      const q = k * 0.85, weg = na ? staat.klok * 4 : 0;
      reus.position.x = sin(q) * xs.at(-1); reus.position.z = DOBBER + 0.9 + cos(q * 2) * 0.35 + weg; reus.rotation.y = cos(q) >= 0 ? 0 : PI; reus.scale.set(3.4, 1, 3.2 + sin(k * 6) * 0.15);

      // omgeving op de gedeelde klok
      for (let i = 0; i < 4; i++) { const t = k * 0.16 + i * 0.45 + (i > 1 ? 3 : 0), px = cos(t) * 8.6, pz = 1.6 + sin(t) * 4.8; zetPlek(eenden, i, px, WATER - 0.06 + sin(k * 3 + i) * 0.025, pz, Math.atan2(-sin(t) * 8.6, cos(t) * 4.8), i % 2 ? 0.7 : 1); }
      [[-8, 0.8, -1], [8, 0.7, 3], [1, 0.6, 5.6]].forEach(([x, y, z], i) => zetPlek(libellen, i, x + sin(k * 1.3 + i * 2) * 1.2, y + sin(k * 5 + i) * 0.1, z + cos(k * 1.7 + i) * 0.6, k * 1.3 + i));
      vorig = { nr: staat.nr, fase: staat.fase, klok: staat.klok, nep };
    },
    weg() { thema.weg(); ruimOp(groep); donker.dispose(); spelers.clear(); },
  };
}
