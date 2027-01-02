// Krukkendans: zolang de muziek speelt dans je rond, stopt hij dan ren je naar een kruk en druk je op "Zit".
// Er is een kruk te weinig: elke beurt precies een strafpunt, de minste strafpunten wint.
// De krukken staan op een draaiplaat die tegen de dans in draait, zodat je niet naast een kruk kunt wachten.
import { Bouwer, klok, maakEffecten, maakGrond, maakHorizon, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'krukkendans', titel: 'Krukkendans', uitleg: 'Stopt de muziek? Ren naar een kruk en ga zitten! Wie blijft staan krijgt een strafpunt.', duurSec: 45 };

// BINNEN..BUITEN: de dansring. DUW is sneller dan SNELHEID, dus tijdens de muziek blijf je niet bij een kruk.
const SNELHEID = 5, BINNEN = 3, MIDDEN = 3.6, BUITEN = 4.4, DUW = 7, ZWIER = 1.4, DRAAI = 1.2, GRIJP = 1.1;
// RONDEN gewone beurten (na LAATSTE_START begint er geen gewone meer); daarna beslisbeurten tot er een alleen voor staat.
const VANGNET = 6, PAUZE = 0.9, RONDEN = 9, LAATSTE_START = 34;
// waar de toeschouwers van een beslisbeurt wachten (naast de dansvloer)
const KANT = [[-6.3, 0], [6.3, 0], [-6.3, -2]];
const { sin, cos, hypot, atan2, min, max, abs, PI } = Math;
const tussen = (a, b) => a + Math.random() * (b - a);
const staand = (staat) => staat.spelers.filter((s) => s.zit < 0 && !s.kijkt);
// hoe ver tot de dichtstbijzijnde vrije kruk, en welke
function vrijeKruk(staat, s) {
  let nr = -1, d = Infinity;
  staat.krukken.forEach((k, i) => { const q = hypot(k.x - s.x, k.z - s.z); if (!k.wie && q < d) { nr = i; d = q; } });
  return { nr, d };
}

function zetKrukken(staat) {
  const n = staat.krukken.length;
  staat.krukken.forEach((k, i) => { const a = staat.hoek + i / n * 2 * PI; k.x = cos(a) * staat.straal; k.z = sin(a) * staat.straal; });
}

function nieuweRonde(staat) {
  // beslisbeurt: alleen wie nu gedeeld eerste staat doet mee, met een kruk minder dan zij
  staat.beslissing ||= staat.ronde >= RONDEN || staat.t >= LAATSTE_START;
  const mee = staat.beslissing ? rangorde(staat)[0] : staat.spelers.map((s) => s.id);
  let kant = 0;
  for (const s of staat.spelers) {
    s.kijkt = !mee.includes(s.id);
    if (s.kijkt) [s.x, s.z] = KANT[kant++];
  }
  staat.krukken = mee.slice(1).map(() => ({ x: 0, z: 0, wie: '' }));
  staat.ronde += 1;
  staat.fase = 'muziek';
  staat.sinds = 0;
  staat.rest = staat.beslissing ? tussen(1.5, 2.5) : tussen(1.6, 3.2);
  staat.hoek = tussen(0, 2 * PI);
  staat.draai = Math.random() < 0.5 ? -1 : 1;
  staat.straal = tussen(1.25, 1.6);
  staat.laatste = '';
  staat.tekst = staat.beslissing ? 'Beslissing!' : '';
  // reactie: alleen voor computerspelers, elke beurt opnieuw en los van de plek
  for (const s of staat.spelers) { s.zit = -1; s.reactie = tussen(0.35, 1); s.blok = 0; }
  zetKrukken(staat);
}

export function start(spelers) {
  const basis = tussen(0, 2 * PI);
  const staat = {
    t: 0, ronde: 0, fase: '', sinds: 0, rest: 0, hoek: 0, draai: 1, straal: 1.5, laatste: '', tekst: '', stuit: 0, beslissing: false, krukken: [],
    spelers: spelers.map((s, i) => {
      const a = basis + i / spelers.length * 2 * PI;
      return { ...s, x: cos(a) * MIDDEN, z: sin(a) * MIDDEN, kijk: 0, straf: 0, beslis: 0, fout: 0, kijkt: false, zit: -1, vorige: false, reactie: 0, blok: 0 };
    }),
  };
  nieuweRonde(staat);
  return staat;
}

function loop(staat, invoer, dt) {
  for (const s of staat.spelers) {
    if (s.zit >= 0 || s.kijkt) continue;
    const { x, y } = invoer[s.id], n = max(1, hypot(x, y));
    s.x += x / n * SNELHEID * dt; s.z -= y / n * SNELHEID * dt;
    if (x || y) s.kijk = atan2(x, -y);
    if (staat.fase === 'muziek') {
      // de dans neemt je mee (tegen de draaiplaat in) en houdt je in de ring
      let r = hypot(s.x, s.z), a = atan2(s.z, s.x) - staat.draai * ZWIER / max(r, BINNEN) * dt;
      r = r < BINNEN ? min(BINNEN, r + DUW * dt) : r > BUITEN ? max(BUITEN, r - DUW * dt) : r;
      s.x = cos(a) * r; s.z = sin(a) * r;
      if (!x && !y) s.kijk = atan2(staat.draai * sin(a), -staat.draai * cos(a));
    }
    s.x = max(-7.4, min(7.4, s.x)); s.z = max(-4.5, min(4.5, s.z));
  }
  // zacht uit elkaar duwen: eerst alles optellen, dan verplaatsen (volgorde van spelers maakt niet uit)
  const los = staand(staat), opzij = los.map(() => [0, 0]);
  for (let i = 0; i < los.length; i++) for (let j = i + 1; j < los.length; j++) {
    const dx = los[j].x - los[i].x, dz = los[j].z - los[i].z, d = hypot(dx, dz);
    if (d >= 1.1 || d === 0) continue;
    const duw = (1.1 - d) / 2 / d;
    opzij[i][0] -= dx * duw; opzij[i][1] -= dz * duw; opzij[j][0] += dx * duw; opzij[j][1] += dz * duw;
  }
  los.forEach((s, i) => { s.x += opzij[i][0]; s.z += opzij[i][1]; });
}

// Alle drukken van deze stap eerst verzamelen, dan per kruk verrekenen: dichtstbij wint, precies gelijk = niemand.
function gaZitten(staat, drukkers) {
  const per = new Map();
  for (const s of drukkers) {
    const { nr, d } = vrijeKruk(staat, s);
    if (d <= GRIJP) per.set(nr, [...(per.get(nr) ?? []), { s, d }]);
  }
  for (const [nr, wie] of per) {
    const k = staat.krukken[nr];
    wie.sort((a, b) => a.d - b.d);
    if (wie.length > 1 && wie[1].d - wie[0].d < 1e-6) {
      staat.stuit += 1;
      for (const { s, d } of wie.filter((w) => w.d - wie[0].d < 1e-6)) {
        const q = d || 1; s.x += (s.x - k.x) / q * 0.8; s.z += (s.z - k.z) / q * 0.8; s.blok = 0.35;
      }
      continue;
    }
    const { s } = wie[0];
    k.wie = s.id; s.zit = nr; s.x = k.x; s.z = k.z; s.kijk = 0;
  }
}

function beoordeel(staat) {
  // een kruk te weinig: staan er meer (vangnet), dan is het de verste van een vrije kruk; precies gelijk = loten
  const los = staand(staat).map((s) => ({ s, d: vrijeKruk(staat, s).d }));
  const ver = max(...los.map((q) => q.d)), pech = los.filter((q) => q.d === ver || ver - q.d < 1e-6);   // === : alle krukken bezet is oneindig ver
  const af = pech[Math.floor(Math.random() * pech.length)].s;
  staat.laatste = af.id;
  staat.tekst = `${af.naam} heeft geen kruk!`;
  if (staat.beslissing) {
    // geen extra strafpunt, wel uit de strijd om de eerste plaats: wie eerder afvalt krijgt een hoger getal
    af.beslis = staat.krukken.length + 1;
    af.fout = 1;   // js/scherm.js flitst rood op fout
    const over = rangorde(staat)[0];
    if (over.length === 1) staat.tekst = `${staat.spelers.find((s) => s.id === over[0]).naam} wint de beslissing!`;
  } else af.straf += 1;
  staat.fase = 'uitslag';
  staat.sinds = 0;
  staat.rest = PAUZE;
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  staat.sinds += dt;
  if (staat.fase === 'muziek') {
    staat.hoek += staat.draai * DRAAI * dt;
    zetKrukken(staat);
  }
  loop(staat, invoer, dt);
  const drukkers = [];
  for (const s of staat.spelers) {
    const i = invoer[s.id];
    s.blok = max(0, s.blok - dt);
    if (staat.fase === 'zit' && s.zit < 0 && !s.kijkt && s.blok === 0 && ((i.actie && !s.vorige) || i.n > 0)) drukkers.push(s);
    s.vorige = i.actie;
  }
  if (staat.fase === 'muziek') {
    staat.rest -= dt;
    if (staat.rest <= 0) { staat.fase = 'zit'; staat.sinds = 0; staat.tekst = 'Zit!'; }
  } else if (staat.fase === 'zit') {
    gaZitten(staat, drukkers);
    // ook aan het eind van de speeltijd: een begonnen beurt levert altijd een strafpunt op
    if (staand(staat).length <= 1 || staat.sinds >= VANGNET || staat.t >= meta.duurSec) beoordeel(staat);
  } else {
    staat.rest -= dt;
    if (staat.rest <= 0 && !klaar(staat)) nieuweRonde(staat);
  }
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec || (staat.fase === 'uitslag' && staat.rest <= 0
  && (staat.ronde >= RONDEN || staat.t >= LAATSTE_START) && rangorde(staat)[0].length === 1);

// minste strafpunten eerst; daarbinnen beslist de slotbeurt
export function rangorde(staat) {
  const maat = (s) => s.straf * 10 + s.beslis;
  const standen = [...new Set(staat.spelers.map(maat))].sort((a, b) => a - b);
  return standen.map((n) => staat.spelers.filter((s) => maat(s) === n).map((s) => s.id));
}

export function bot(staat, spelerId) {
  const s = staat.spelers.find((p) => p.id === spelerId);
  let dx = 0, dz = 0, actie = false;
  if (staat.fase === 'muziek' && !s.kijkt) {
    const a = atan2(s.z, s.x), r = hypot(s.x, s.z);
    dx = staat.draai * sin(a) * 0.4 + cos(a) * (MIDDEN - r);
    dz = -staat.draai * cos(a) * 0.4 + sin(a) * (MIDDEN - r);
  } else if (staat.fase === 'zit' && s.zit < 0 && !s.kijkt && staat.sinds >= s.reactie) {
    const { nr, d } = vrijeKruk(staat, s);
    if (nr >= 0) {
      const vaart = min(1, d / 0.5) / (d || 1);
      dx = (staat.krukken[nr].x - s.x) * vaart; dz = (staat.krukken[nr].z - s.z) * vaart;
      actie = d < GRIJP - 0.05 && !s.vorige;
    }
  }
  const n = max(1, hypot(dx, dz));
  return { x: dx / n, y: -dz / n, actie };
}

// ---------------------------------------------------------------- beeld: een muziekfeest in het park, dansen rond een reuzenplatenspeler
const GROND = -0.34, ZITHOOGTE = 0.36;
const THEMA = {
  zenit: '#3a3f8f', midden: '#a86fa8', kim: '#ffc58f', zon: [-8, 11, 6], zonKleur: '#ffe2b8', zonKracht: 2.8, gloed: [0.5, 0.18, -1], gloedKleur: '#ffb36b',
  hemel: '#e8e0ff', bodem: '#6f7a55', vulKracht: 0.75, rand: '#b9c4ff', randKracht: 1.2, mist: [28, 100], mistKleur: '#c98f9a', wolk: 0.5, schaduw: 13,
};
const FEEST = ['#ff6f91', '#ffd166', '#5ad1c8', '#b794f6', '#ff9f5a'];
const HOUT = { laag: 'hout', maat: 1.2, kleur: '#c98f55', kleur2: '#8a5a32', ruw: 0.75 };
const MESSING = { kleur: '#f0bc4e', metaal: 0.75, ruw: 0.28 };

// platte ring op hoogte y
const ring = (v, b, r0, r1, y, o, seg = 72) => b.voeg(v.rooster(1, seg, (u, w) => { const a = w * 2 * PI, r = r0 + (r1 - r0) * u; return [cos(a) * r, y, sin(a) * r]; }), o);

// vloer: houten rand, dansring in taartpunten met voetstappen die de richting wijzen
function bouwVloer(v, b) {
  b.voeg(v.rooster(1, 72, (u, w) => { const a = -w * 2 * PI; return [cos(a) * 5.25, GROND + (1 - u) * 0.34, sin(a) * 5.25]; }), { ...HOUT, uv: [30, 1] });
  ring(v, b, 4.65, 5.25, 0, { ...HOUT });
  ring(v, b, 2.55, 4.65, 0.002, { laag: 'tegels', maat: 1.3, kleur: '#fbe8c4', kleur2: '#f3cf9e', ruw: 0.6 });
  ring(v, b, 4.6, 4.72, 0.012, MESSING); ring(v, b, 2.55, 2.68, 0.012, MESSING); ring(v, b, 0, 2.55, -0.01, { laag: 'ruis', kleur: '#4a3550', ruw: 0.8 });
}
// draaiplaat: een grote grammofoonplaat met groeven, etiket en witte merktekens zodat je ziet dat hij draait
function bouwPlaat(v, b) {
  ring(v, b, 0, 2.45, 0.03, { laag: 'ruis', maat: 1, kleur: '#2a2438', kleur2: '#3a3150', ruw: 0.3 });
  for (const r of [1, 1.35, 1.75, 2.1]) ring(v, b, r, r + 0.035, 0.036, { kleur: '#675a86', ruw: 0.25 });
  ring(v, b, 2.35, 2.45, 0.04, MESSING);
  ring(v, b, 0, 0.62, 0.042, { laag: 'stippen', maat: 0.4, kleur: '#ff6f91', kleur2: '#ffe3a8', ruw: 0.5 });
  b.voeg(v.bol(0.12, 10, 8), { pos: [0, 0.07, 0], ...MESSING });
  for (const a of [0, PI]) b.voeg(v.rooster(1, 10, (u, w) => { const q = a + w * 0.7, r = 2.25 - u * 1.5; return [cos(q) * r, 0.047 + u * 0.001, sin(q) * r]; }), { kleur: '#8d7fb5', ruw: 0.2 });
}
// kruk: drie poten, dik kussen met knoop (de figuur zakt er een stukje in)
function bouwKruk(v, b) {
  for (let i = 0; i < 3; i++) { const a = i / 3 * 2 * PI + 0.5; b.voeg(v.staaf(0.09, 0.07, 0.44, 8), { pos: [cos(a) * 0.34, 0.22, sin(a) * 0.34], rot: [sin(a) * 0.22, 0, -cos(a) * 0.22], ...HOUT }); }
  b.voeg(v.ring(0.34, 0.035, 20, 6), { pos: [0, 0.18, 0], rot: [PI / 2, 0, 0], ...MESSING });
  b.voeg(v.draai([[0, 0.4], [0.52, 0.4], [0.55, 0.47], [0, 0.48]], 22), HOUT);
  b.voeg(v.draai([[0.5, 0.47], [0.6, 0.53], [0.57, 0.63], [0.4, 0.69], [0, 0.71]], 22), { laag: 'stof', maat: 0.5, kleur: '#e8455f', kleur2: '#ff7d8f', ruw: 0.85 });
  b.voeg(v.ring(0.585, 0.028, 28, 5), { pos: [0, 0.54, 0], rot: [PI / 2, 0, 0], ...MESSING });
}
function bouwPark(v, s, b, l, r) {
  // podium van het orkest met treden en een boog met vaandels
  b.voeg(v.blok(9, 0.5, 2.6, 0.08, 1), { pos: [0, GROND + 0.25, -7.3], ...HOUT });
  b.voeg(v.blok(9.4, 0.12, 2.9, 0.05, 1), { pos: [0, GROND + 0.53, -7.3], laag: 'strepen', maat: 0.8, kleur: '#b794f6', kleur2: '#fff0d8', ruw: 0.6 });
  for (const x of [-4.6, 4.6]) {
    b.voeg(v.staaf(0.14, 0.11, 2.6, 10), { pos: [x, GROND + 1.3, -8.5], laag: 'strepen', uv: [1, 4], kleur: '#fff0d8', kleur2: '#e8455f', ruw: 0.4 });
    b.voeg(v.bol(0.22, 12, 8), { pos: [x, GROND + 2.7, -8.5], ...MESSING });
  }
  s.slinger(b, l, [-4.6, GROND + 2.55, -8.5], [4.6, GROND + 2.55, -8.5], { kleuren: FEEST, n: 16, door: 0.65, maat: 0.45 });
  // bomen, struiken, lantaarns, banken en tonnen, in ongelijke groepjes
  [[-12.5, -7, 1.3], [-10.6, -10.2, 1], [-14.4, -2.4, 1.1], [12.2, -8.2, 1.4], [14.3, -3.6, 0.95], [7.4, -12.4, 1.1], [-6.6, -12.8, 0.9], [-13.4, 4.8, 0.8], [13.6, 4.4, 0.9]]
    .forEach(([x, z, m], i) => s.boom(b, [x, GROND, z], m, i + 3, i % 3 ? {} : { kleur: '#7a8f3c', kleur2: '#d9b64a' }));
  [[-8.6, -6.4], [-7.6, -7.2], [8, -6.8], [10, -4.6], [-10.4, -2.2], [-9.6, 4.6], [10.2, 3.8], [1.8, -10.4], [-3.2, -10.6]]
    .forEach(([x, z], i) => s.struik(b, [x, GROND, z], 0.9 + r() * 0.4, i + 1, { bloem: FEEST[i % 5] }));
  for (const [x, z, h] of [[-6.6, -4.6, 1.7], [6.6, -4.6, 1.7], [-7.6, 3.6, 1.5], [7.6, 3.6, 1.5]]) s.lantaarn(b, [x, GROND, z], h, '#ffe3a0');
  for (const [x, z, ry] of [[-9.2, 0.6, 1.4], [9.2, -0.4, -1.4], [9.6, 1.9, -1.7]]) {
    const o = (dx, y, dz) => ({ pos: [x + cos(ry) * dx + sin(ry) * dz, GROND + y, z - sin(ry) * dx + cos(ry) * dz], rot: [0, ry, 0], ...HOUT });
    b.voeg(v.blok(2, 0.12, 0.7, 0.04, 1), o(0, 0.5, 0)).voeg(v.blok(2, 0.4, 0.1, 0.04, 1), o(0, 0.95, -0.34));
    for (const k of [-0.85, 0.85]) b.voeg(v.blok(0.14, 0.5, 0.6, 0.03, 1), o(k, 0.25, 0));
  }
  s.ton(b, [-8.2, GROND, -3], 1.3); s.ton(b, [-8.9, GROND, -3.6], 1); s.ton(b, [8.6, GROND, 5.6], 1.1);
  // bloemperkjes en feeststrikjes op het gras
  for (let i = 0; i < 90; i++) {
    const a = r() * 2 * PI, q = 5.7 + r() * 5;
    b.voeg(v.bol(0.07 + r() * 0.05, 5, 3), { pos: [cos(a) * q * 1.3, GROND + 0.08, sin(a) * q], schaal: [1, 0.6, 1], kleur: FEEST[i % 5], gloei: 0.15 });
  }
  // taartenkraam opzij achteraan
  b.voeg(v.blok(2.4, 1, 1.2, 0.06, 1), { pos: [-9.4, GROND + 0.5, -5.4], ...HOUT });
  b.voeg(v.kegel(1.9, 0.8, 8), { pos: [-9.4, GROND + 2.35, -5.4], laag: 'strepen', uv: [8, 1, true], kleur: '#5ad1c8', kleur2: '#fff0d8', ruw: 0.7 });
  for (const k of [-1.1, 1.1]) b.voeg(v.staaf(0.06, 0.06, 2, 6), { pos: [-9.4 + k, GROND + 1, -5.4], ...HOUT });
  for (let i = 0; i < 4; i++) b.voeg(v.draai([[0, 0], [0.22, 0], [0.2, 0.2], [0.1, 0.32], [0, 0.34]], 10), { pos: [-10.2 + i * 0.55, GROND + 1, -5.3], kleur: FEEST[i], ruw: 0.4 });
}
// speelman: wit lijf krijgt de kleur van de plek
function bouwSpeelman(v, b) {
  b.voeg(v.romp([[0, 0.02, 0.02], [0.02, 0.28, 0.24], [0.3, 0.34, 0.3], [0.62, 0.26, 0.23], [0.8, 0.02, 0.02]], { nu: 8, nv: 12 }), { kleur: '#ffffff', ruw: 0.7 });
  for (const k of [-1, 1]) { b.voeg(v.bol(0.065, 8, 5), { pos: [k * 0.1, 0.58, 0.25], kleur: '#fefefe' }); b.voeg(v.bol(0.035, 6, 4), { pos: [k * 0.095, 0.585, 0.305], kleur: '#1d1826' }); }
  b.voeg(v.draai([[0.16, 0], [0.15, 0.22], [0, 0.24]], 12), { pos: [0, 0.78, 0], kleur: '#2d2440' }).voeg(v.ring(0.22, 0.03, 16, 5), { pos: [0, 0.79, 0], rot: [PI / 2, 0, 0], kleur: '#2d2440' });
  b.voeg(v.draai([[0.03, 0], [0.035, 0.3], [0.08, 0.42], [0.2, 0.5]], 12), { pos: [0.08, 0.35, 0.3], rot: [1.15, 0, -0.2], ...MESSING });
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), s = stukken(THREE), r = toeval(47), poppen = new Map(), o = new THREE.Object3D(), kleur = new THREE.Color();
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE), fx = maakEffecten(THREE);
  bouwVloer(v, b); bouwPark(v, s, b, l, r);
  groep.add(maakGrond(THREE, { laag: 'gras', kleur: '#5f9a4a', kleur2: '#93bd5c', vlak: 16, heuvel: 2.2, y: GROND, zaad: 4 }),
    maakHorizon(THREE, 'bomen', { kleur: '#4f7a55', kleur2: '#c98f6a', straal: 66, hoogte: 9, y: GROND, zaad: 8 }), b.mesh(), l.mesh({ dubbel: true }), fx.mesh);
  const pb = new Bouwer(THREE); bouwPlaat(v, pb); const plaat = pb.mesh(); groep.add(plaat);
  const kb = new Bouwer(THREE); bouwKruk(v, kb); const krukGeo = kb.geo(), krukken = strooi(THREE, krukGeo, [[0, 0, 0], [0, 0, 0], [0, 0, 0]]);
  groep.add(krukken);

  // reuzengrammofoon naast het podium: plaat draait alleen als er muziek is
  const gb = new Bouwer(THREE);
  gb.voeg(v.blok(2.6, 0.9, 2, 0.12, 1), { pos: [7, GROND + 0.45, -6.6], ...HOUT });
  gb.voeg(v.slang([[7.9, 0.6, -7.2], [8, 1.5, -7.3], [7.4, 1.8, -7], [6.8, 1.7, -6.2]], [0.1, 0.14, 0.28, 0.75], { nu: 14, nv: 14 }), { pos: [0, GROND, 0], ...MESSING });
  const schijf = new THREE.Group(), sb = new Bouwer(THREE); schijf.position.set(6.7, GROND + 0.93, -6.4);
  ring(v, sb, 0, 0.9, 0, { kleur: '#2a2438', ruw: 0.3 }, 32); ring(v, sb, 0, 0.3, 0.012, { kleur: '#ffd166' }, 20);
  sb.voeg(v.blok(0.5, 0.02, 0.12, 0.005, 1), { pos: [0.55, 0.014, 0], kleur: '#fefefe' });
  schijf.add(sb.mesh()); groep.add(gb.mesh(), schijf);

  // orkest en publiek: bewegen alleen zolang de muziek speelt
  const mb = new Bouwer(THREE); bouwSpeelman(v, mb);
  const LEDEN = [[-3.4, -7.4, 0.25], [-1.7, -7.8, 0.1], [0, -7.2, 0], [1.7, -7.8, -0.1], [3.4, -7.4, -0.25], [-7.4, -1.6, 1.4], [-7.8, 0.4, 1.6], [7.6, -2.4, -1.4], [7.4, 1.4, -1.7], [-6.9, 5.4, 2.4], [6.9, 5.4, -2.4]];
  const orkest = strooi(THREE, mb.geo(), LEDEN.map(([x, z], i) => [x, 0, z, 1, 0, FEEST[i % 5]])); groep.add(orkest);

  // muzieknoten boven podium en randen, en de lampjes rond de dansvloer
  const nb = new Bouwer(THREE);
  nb.voeg(v.bol(0.16, 10, 7), { schaal: [1.2, 0.85, 0.8], rot: [0, 0, 0.35], kleur: '#ffffff', gloei: 0.6 });
  nb.voeg(v.staaf(0.035, 0.035, 0.6, 6), { pos: [0.16, 0.32, 0], kleur: '#ffffff', gloei: 0.6 });
  nb.voeg(v.slang([[0.16, 0.62, 0], [0.36, 0.5, 0], [0.34, 0.3, 0]], [0.06, 0.05, 0.015], { nu: 5, nv: 5 }), { kleur: '#ffffff', gloei: 0.6 });
  const NOTEN = 22, noten = strooi(THREE, nb.geo(), Array.from({ length: NOTEN }, (_, i) => [0, -5, 0, 1, 0, FEEST[i % 5]]), { schaduw: false }); groep.add(noten);
  const LAMPEN = 36, lampen = strooi(THREE, new Bouwer(THREE).voeg(v.bol(0.13, 8, 6), { kleur: '#ffffff', gloei: 1.2 }).geo(), Array.from({ length: LAMPEN }, (_, i) => { const a = i / LAMPEN * 2 * PI; return [cos(a) * 4.95, 0.09, sin(a) * 4.95, 1, 0, '#fff0c0']; }), { schaduw: false }); groep.add(lampen);

  // "hier kun je zitten": klopende ring en een pijl omlaag bij elke vrije kruk; rood kruis bij de pechvogel
  const merk = strooi(THREE, new Bouwer(THREE).voeg(v.ring(0.82, 0.09, 30, 6), { rot: [PI / 2, 0, 0], kleur: '#fff27a', gloei: 1.3 }).geo(), [[0, -5, 0], [0, -5, 0], [0, -5, 0]], { schaduw: false });
  const pijlen = strooi(THREE, new Bouwer(THREE).voeg(v.kegel(0.34, 0.5, 10), { rot: [PI, 0, 0], kleur: '#ff8a1f', gloei: 0.8 }).voeg(v.staaf(0.12, 0.12, 0.36, 8), { pos: [0, 0.42, 0], kleur: '#ff8a1f', gloei: 0.8 }).geo(), [[0, -5, 0], [0, -5, 0], [0, -5, 0]], { schaduw: false });
  const xb = new Bouwer(THREE);
  for (const k of [-1, 1]) xb.voeg(v.blok(1.2, 0.36, 0.08, 0.04, 1), { rot: [0, 0, k * PI / 4], pos: [0, 0, -0.06], kleur: '#ffffff', gloei: 0.7 }).voeg(v.blok(1.04, 0.2, 0.1, 0.03, 1), { rot: [0, 0, k * PI / 4], kleur: '#e5202a', gloei: 0.8 });
  const kruis = xb.mesh({ schaduw: false, ontvang: false }); kruis.visible = false;
  groep.add(merk, pijlen, kruis);

  const zetPlek = (m, i, x, y, z, schaal = 1, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(0, ry, rz); o.scale.setScalar(schaal); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true; };
  let was = null, vorigeK = null, maat = 0, gejuicht = false;

  return {
    zet(staat) {
      const k = klok.tijd.value, dk = vorigeK === null ? 0 : min(0.1, max(0, k - vorigeK)); vorigeK = k;
      const voorbij = staat.t > 0 && klaar(staat), speelt = staat.fase === 'muziek' && !voorbij, zit = staat.fase === 'zit', top = min(...staat.spelers.map((p) => p.straf));
      if (speelt) maat += dk;

      plaat.rotation.y = -staat.hoek; schijf.rotation.y = -maat * 4;
      for (let i = 0; i < 3; i++) {
        const kr = staat.krukken[i], vrij = zit && kr && !kr.wie;
        zetPlek(krukken, i, kr?.x ?? 0, kr ? 0.03 : -5, kr?.z ?? 0, kr ? 1 : 0.001, -staat.hoek);
        zetPlek(merk, i, kr?.x ?? 0, vrij ? 0.1 : -5, kr?.z ?? 0, vrij ? 1 + abs(sin(k * 9)) * 0.14 : 0.001);
        zetPlek(pijlen, i, kr?.x ?? 0, vrij ? 2 + abs(sin(k * 6)) * 0.35 : -5, kr?.z ?? 0, vrij ? 1.3 : 0.001);
      }
      LEDEN.forEach(([x, z, ry], i) => { const y = i < 5 ? GROND + 0.59 : GROND; zetPlek(orkest, i, x, y + abs(sin(maat * 6 + i * 1.3)) * 0.22, z, 1.1, ry, sin(maat * 6 + i) * 0.14); });
      for (let i = 0; i < NOTEN; i++) {
        const u = (maat * 0.35 + i * 0.137) % 1, a = i * 2.39;
        const x = i < 14 ? -4.5 + (i / 13) * 9 : cos(a) * 6.6, z = i < 14 ? -7 + sin(a) * 0.6 : sin(a) * 4.6;
        zetPlek(noten, i, x + sin(u * 7 + i) * 0.35, speelt ? 0.5 + u * 2.1 : -5, z, speelt ? 0.5 + sin(u * PI) * 0.75 : 0.001, 0, sin(u * 9 + i) * 0.4);
      }
      // lampjes: lopen mee met de muziek; bij stilte allemaal aan en wit, knipperend na "Zit!"
      for (let i = 0; i < LAMPEN; i++) {
        if (speelt) kleur.set(staat.beslissing ? '#ffd166' : FEEST[i % 5]).multiplyScalar((i + Math.floor(maat * 8)) % 3 ? 0.25 : 1.2);
        else kleur.set('#fff6d0').multiplyScalar(zit && sin(k * 16) > 0 ? 1.3 : 0.7);
        lampen.setColorAt(i, kleur);
      }
      lampen.instanceColor.needsUpdate = true;

      if (was) {
        if (zit && was.fase === 'muziek') for (const kr of staat.krukken) fx.stof(kr.x, 0.1, kr.z, '#fff0d0');
        for (const p of staat.spelers) if (p.zit >= 0 && was.zit[p.id] < 0) fx.sterren(p.x, 1.6, p.z);
        if (staat.stuit > was.stuit) for (const kr of staat.krukken) if (!kr.wie) fx.vonken(kr.x, 1, kr.z);
        if (staat.laatste && !was.laatste) { const p = staat.spelers.find((q) => q.id === staat.laatste); fx.sterren(p.x, 1.5, p.z); fx.stof(p.x, 0, p.z, '#ffd0d0'); }
      }
      was = { fase: staat.fase, stuit: staat.stuit, laatste: staat.laatste, zit: Object.fromEntries(staat.spelers.map((p) => [p.id, p.zit])) };

      kruis.visible = false;
      for (const p of staat.spelers) {
        let pop = poppen.get(p.id);
        if (!pop) {
          pop = { h: new THREE.Group(), figuur: maakFiguur(p.figuur, THREE), ring: spelerRing(THREE, figuurInfo(p.figuur).kleur) };
          pop.h.add(pop.figuur, pop.ring); pop.h.position.set(p.x, 0, p.z); groep.add(pop.h); poppen.set(p.id, pop);
        }
        const h = pop.h.position, op = p.zit >= 0, f = op ? 0.6 : 0.45;
        h.x += (p.x - h.x) * f; h.z += (p.z - h.z) * f; h.y += ((op ? ZITHOOGTE : 0.05) - h.y) * 0.4;
        pop.ring.visible = !op;
        const mis = p.id === staat.laatste && !voorbij;
        const d = p.kijk + (mis ? sin(k * 9) * 0.6 : 0) - pop.h.rotation.y; pop.h.rotation.y += atan2(sin(d), cos(d)) * 0.3;
        if (mis) { kruis.visible = true; kruis.position.set(h.x, 2.5, h.z); kruis.rotation.x = -0.6; kruis.scale.setScalar(0.8 + abs(sin(k * 6)) * 0.12); }
        stand(pop.figuur, voorbij ? (p.straf === top ? 'juich' : 'baal') : mis ? 'baal' : staat.fase === 'uitslag' && op ? 'juich' : '');
      }
      if (voorbij && !gejuicht) { gejuicht = true; for (const p of staat.spelers) if (p.straf === top) fx.confetti(p.x, 1.4, p.z); }
    },
    weg() { thema.weg(); ruimOp(groep); poppen.clear(); },
  };
}
