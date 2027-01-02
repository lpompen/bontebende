// Verfballen: gooi in je kijkrichting, ontwijk die van de anderen. Drie keer geraakt = af.
// Alles wat in dezelfde stap gebeurt wordt eerst verzameld en dan verrekend, zodat de plek niets uitmaakt.
import { Bouwer, klok, maakEffecten, maakGrond, maakHorizon, maakPubliek, mix, ruis, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'verfballen', titel: 'Verfballen', uitleg: 'Gooi verf naar de anderen en duik weg: drie keer geraakt en je bent af!', duurSec: 45 };

const { sin, cos, PI, abs, hypot, atan2, min, max, floor, sign } = Math;
const LOOP = 4.5, BAL = 7, RAAK = 0.72, LAAD = 0.8, VEILIG = 1.5, LEVENS = 3;
const LIJF = 0.45, BALMAAT = 0.2, RAND_X = 7.2, RAND_Z = 4.2, NA = 1.4;
const klem = (v, g) => max(-g, min(g, v));

// Muurtjes [x, z, breed, diep]; elke opstelling is links/rechts en voor/achter gespiegeld.
const spiegel = (x, z, b, d) => [...new Set([x, -x])].flatMap((a) => [...new Set([z, -z])].map((c) => [a, c, b, d]));
export const OPSTELLINGEN = [
  spiegel(2.7, 1.7, 2.1, 0.5),
  [...spiegel(3.1, 0, 0.5, 2.1), ...spiegel(0, 2.2, 1.9, 0.5)],
  [[0, 0, 2.4, 0.6], ...spiegel(3.9, 1.5, 0.5, 1.5)],
];
// Startplekken per aantal spelers; wie waar staat is per potje geschud.
const PLEKKEN = {
  2: [[-5.6, 0], [5.6, 0]],
  3: [[-5.6, 1.9], [5.6, 1.9], [0, -3.6]],
  4: [[-5.6, -2.7], [5.6, -2.7], [-5.6, 2.7], [5.6, 2.7]],
};

const in_ = (staat) => staat.spelers.filter((s) => !s.uit);
const inMuur = (x, z, muren, r) => muren.some(([mx, mz, b, d]) => hypot(max(0, abs(x - mx) - b / 2), max(0, abs(z - mz) - d / 2)) < r);
const zicht = (a, b, muren) => { for (let i = 1; i < 16; i++) if (inMuur(mix(a.x, b.x, i / 16), mix(a.z, b.z, i / 16), muren, BALMAAT)) return false; return true; };

function uitMuren(s, muren) {
  for (const [mx, mz, b, d] of muren) {
    const dx = s.x - mx, dz = s.z - mz, ox = abs(dx) - b / 2, oz = abs(dz) - d / 2, ver = hypot(max(0, ox), max(0, oz));
    if (ver >= LIJF) continue;
    if (ver > 1e-6) { const k = (LIJF - ver) / ver; s.x += max(0, ox) * sign(dx) * k; s.z += max(0, oz) * sign(dz) * k; }
    else if (ox > oz) s.x = mx + (sign(dx) || 1) * (b / 2 + LIJF);
    else s.z = mz + (sign(dz) || 1) * (d / 2 + LIJF);
  }
  s.x = klem(s.x, RAND_X);
  s.z = klem(s.z, RAND_Z);
}

export function start(spelers) {
  const plekken = [...PLEKKEN[spelers.length]];
  for (let i = plekken.length - 1; i > 0; i--) { const j = floor(Math.random() * (i + 1)); [plekken[i], plekken[j]] = [plekken[j], plekken[i]]; }
  return {
    t: 0, tekst: '', tekstT: 0, eind: 0, nr: 0, ballen: [], spetters: [],
    muren: OPSTELLINGEN[floor(Math.random() * OPSTELLINGEN.length)].map((m) => [...m]),
    spelers: spelers.map((s, i) => {
      const [x, z] = plekken[i];
      return { ...s, x, z, kijk: atan2(-x, -z), levens: LEVENS, score: 0, geraakt: 0, veilig: 0, laad: 1, uit: false, uitT: 0, vlek: [], vorige: false, aard: floor(Math.random() * 1e6) };
    }),
  };
}

// Wat er gebeurde, voor het beeld (ook bij gasten). Alleen de laatste paar blijven in de staat.
function spet(staat, soort, x, z, van) {
  staat.spetters.push({ nr: ++staat.nr, soort, x, z, van });
  if (staat.spetters.length > 10) staat.spetters.shift();
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  if (staat.tekstT > 0 && (staat.tekstT -= dt) <= 0) { staat.tekstT = 0; staat.tekst = ''; }
  const over = in_(staat), muren = staat.muren;

  for (const s of over) {
    const { x, y } = invoer[s.id], n = max(1, hypot(x, y));
    s.x += x / n * LOOP * dt;
    s.z -= y / n * LOOP * dt;
    if (x || y) s.kijk = atan2(x, -y);
    s.veilig = max(0, s.veilig - dt);
    s.laad = max(0, s.laad - dt);
    uitMuren(s, muren);
  }
  // Niet door elkaar heen: eerst alle duwtjes uitrekenen, dan pas verschuiven.
  const duw = over.map((s) => over.reduce(([px, pz], o) => {
    const d = hypot(s.x - o.x, s.z - o.z);
    return o === s || d >= 2 * LIJF || d < 1e-6 ? [px, pz] : [px + (s.x - o.x) / d * (LIJF - d / 2), pz + (s.z - o.z) / d * (LIJF - d / 2)];
  }, [0, 0]));
  over.forEach((s, i) => { s.x += duw[i][0]; s.z += duw[i][1]; uitMuren(s, muren); });

  if (!staat.eind) {
    for (const s of over) {
      if (!invoer[s.id].actie || s.vorige || s.laad > 0) continue;
      s.laad = LAAD;
      const dx = sin(s.kijk), dz = cos(s.kijk), van = staat.spelers.indexOf(s);
      staat.ballen.push({ nr: ++staat.nr, van, x: s.x + dx * 0.4, z: s.z + dz * 0.4, dx, dz, leeft: 0 });
    }

    const raak = new Map();   // doel -> wie hem in deze stap raakte
    staat.ballen = staat.ballen.filter((b) => {
      b.x += b.dx * BAL * dt;
      b.z += b.dz * BAL * dt;
      b.leeft += dt;
      let weg = false;
      for (const s of over) {
        if (staat.spelers[b.van] === s || hypot(s.x - b.x, s.z - b.z) >= RAAK) continue;
        weg = true;   // op wie nog knippert spat hij zonder gevolg uit elkaar
        if (s.veilig === 0) raak.set(s, [...(raak.get(s) ?? []), b.van]);
        else spet(staat, 'muur', b.x, b.z, b.van);
      }
      if (!weg && (inMuur(b.x, b.z, muren, BALMAAT) || abs(b.x) > RAND_X + 0.5 || abs(b.z) > RAND_Z + 0.5)) {
        spet(staat, 'muur', b.x, b.z, b.van);
        weg = true;
      }
      return !weg;
    });

    for (const [s, wie] of raak) {
      s.levens -= 1;
      s.geraakt += 1;
      s.veilig = VEILIG;
      s.vlek.push(wie[0]);
      for (const i of wie) staat.spelers[i].score += 1;
      spet(staat, 'raak', s.x, s.z, wie[0]);
      if (s.levens === 0) {
        s.uit = true;
        s.uitT = staat.t;
        staat.tekst = staat.tekst.endsWith('is af') && staat.tekstT > 1.4 ? 'Dubbel raak!' : `${s.naam} is af`;
        staat.tekstT = 1.5;
      }
    }
    if (in_(staat).length <= 1) { staat.eind = staat.t; staat.ballen = []; }
  }
  for (const s of staat.spelers) s.vorige = invoer[s.id].actie;
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec || (staat.eind > 0 && staat.t - staat.eind >= NA);

export function rangorde(staat) {
  const groepen = (lijst, verschil) => [...lijst].sort(verschil).reduce((uit, s, i, rij) => {
    if (i && verschil(rij[i - 1], s) === 0) uit.at(-1).push(s.id); else uit.push([s.id]);
    return uit;
  }, []);
  return [
    ...groepen(in_(staat), (a, b) => b.levens - a.levens || b.score - a.score),
    ...groepen(staat.spelers.filter((s) => s.uit), (a, b) => b.uitT - a.uitT),
  ];
}

// ---------------------------------------------------------------- computer
// Vaste "willekeur" uit aard en een volgnummer: zo wisselt hij niet elke tik van gedachten en blijft bot() zuiver.
const dobbel = (aard, n) => { const q = sin(aard * 12.9898 + n * 78.233) * 43758.5453; return q - floor(q); };

export function bot(staat, spelerId) {
  const s = staat.spelers.find((p) => p.id === spelerId), ik = staat.spelers.indexOf(s), muren = staat.muren;
  if (s.uit) return { x: 0, y: 0, actie: false };
  const uit = (dx, dz, actie = false, kracht = 1) => { const n = hypot(dx, dz) || 1; return { x: dx / n * kracht, y: -dz / n * kracht, actie }; };

  // Opzij voor een bal: soms wel, soms niet, en nooit meteen.
  for (const b of staat.ballen) {
    if (b.van === ik || b.leeft < 0.15 + 0.25 * dobbel(s.aard, b.nr + 0.5) || dobbel(s.aard, b.nr) > 0.6) continue;
    const rx = s.x - b.x, rz = s.z - b.z, langs = rx * b.dx + rz * b.dz, dwars = rz * b.dx - rx * b.dz;
    if (langs < 0 || langs > 5 || abs(dwars) > 0.95) continue;
    const k = sign(dwars) || 1;
    return uit(-b.dz * k, b.dx * k);
  }

  const anderen = staat.spelers.filter((p) => p !== s && !p.uit);
  if (!anderen.length) return { x: 0, y: 0, actie: false };
  // Doel: wie dichtbij en in zicht is, met een eigen voorkeur die om de paar seconden wisselt.
  const beurt = floor(staat.t / 2.5);
  const waarde = (p) => hypot(p.x - s.x, p.z - s.z) * (0.5 + dobbel(s.aard, beurt + p.aard % 97)) + (zicht(s, p, muren) ? 0 : 6) + (p.veilig > 0 ? 5 : 0);
  const doel = anderen.reduce((a, b) => (waarde(b) < waarde(a) ? b : a));
  const dx = doel.x - s.x, dz = doel.z - s.z, ver = hypot(dx, dz), vrij = zicht(s, doel, muren);

  // Af en toe even achter een muurtje.
  if (dobbel(s.aard, floor(staat.t / 3) + 31) < 0.15) {
    const [mx, mz, b, d] = muren.reduce((a, m) => (hypot(m[0] - s.x, m[1] - s.z) < hypot(a[0] - s.x, a[1] - s.z) ? m : a));
    const vx = mx - doel.x, vz = mz - doel.z, n = hypot(vx, vz) || 1, px = mx + vx / n * (b / 2 + 0.7) - s.x, pz = mz + vz / n * (d / 2 + 0.7) - s.z;
    return hypot(px, pz) < 0.2 ? { x: 0, y: 0, actie: false } : uit(px, pz);
  }

  // Niet aan de lopende band: eens in de paar seconden een gooimoment (rustiger als er nog maar twee zijn).
  const ritme = (2.1 + 1.3 * dobbel(s.aard, 3)) * (anderen.length === 1 ? 1.4 : 1);
  if (vrij && ver < 8.5 && doel.veilig < ver / BAL && s.laad < 0.2 && (staat.t + ritme * dobbel(s.aard, 5)) % ritme < 0.8) {
    const mik = atan2(dx, dz) + (dobbel(s.aard, floor(staat.t / 0.6)) - 0.5) * 0.8;
    const scheef = abs(atan2(sin(mik - s.kijk), cos(mik - s.kijk)));
    return uit(sin(mik), cos(mik), s.laad === 0 && scheef < 0.15 && !s.vorige, 0.35);
  }
  // Anders op werpafstand blijven en om de muurtjes heen cirkelen.
  const kant = dobbel(s.aard, floor(staat.t / 2) + 7) < 0.5 ? -1 : 1, naar = !vrij || ver > 5.5 ? 0.6 : ver < 3 ? -1 : 0;
  let gx = dx / ver * naar - dz / ver * kant, gz = dz / ver * naar + dx / ver * kant;
  if (inMuur(s.x + gx * 0.5, s.z + gz * 0.5, muren, LIJF)) [gx, gz] = [-dz / ver * kant, dx / ver * kant];
  if (abs(s.x) > 6.3) gx -= sign(s.x);
  if (abs(s.z) > 3.5) gz -= sign(s.z);
  return uit(gx, gz);
}

// ---------------------------------------------------------------- beeld: verfgevecht in een besneeuwde achtertuin
const THEMA = {
  zenit: '#3d7fd0', midden: '#93c4ee', kim: '#ffe6cf', zon: [-9, 12, 6], zonKleur: '#ffe2b8', zonKracht: 2.2, gloed: [-0.6, 0.25, -1], gloedKleur: '#fff0cc',
  hemel: '#dbeaff', bodem: '#8d9cc0', vulKracht: 0.75, rand: '#ffd0a8', randKracht: 0.9, mist: [36, 150], mistKleur: '#dfe6f4', wolk: 0.5, schaduw: 13,
};
const SNEEUW = { laag: 'ruis', maat: 1.6, relief: 0.3, kleur: '#eef3fc', kleur2: '#d8e2f3', ruw: 0.9 };
const KRIJT = ['#ff5d6c', '#ffd23f', '#35b6c9', '#7bd88f', '#b98cff'];
// Wie af is, kijkt toe vanaf de sneeuwbank achter het hek.
const BANK = [-5.4, -1.8, 1.8, 5.4], BANKZ = -6.1, BANKY = 0.35;

function bouwTuin(THREE, b, l, r) {
  const v = vormen(THREE), s = stukken(THREE);
  // speelveld: aangestampte sneeuw, met wat voetstappen
  b.voeg(v.rooster(10, 16, (u, w) => [mix(-8, 8, w), 0.004, mix(-4.9, 4.9, u)]), { laag: 'zand', maat: 3.4, relief: 0.25, kleur: '#dde6f6', kleur2: '#ccd9ef', ruw: 0.95 });
  for (let i = 0; i < 70; i++) b.voeg(new THREE.CircleGeometry(0.09, 6).rotateX(-PI / 2), { pos: [(r() - 0.5) * 15, 0.008, (r() - 0.5) * 9], schaal: [1, 1, 1.5], rot: [0, r() * 6, 0], kleur: '#c4d1e9', ruw: 1 });
  // hek van rondhout met sneeuwmutsjes
  const paal = (x, z, h) => {
    b.voeg(v.staaf(0.13, 0.12, h, 7), { pos: [x, h / 2, z], laag: 'schors', maat: 0.6, kleur: '#9a6a43', kleur2: '#5d3d26', ruw: 0.95 });
    b.voeg(v.bol(0.17, 8, 5), { pos: [x, h, z], schaal: [1, 0.6, 1], ...SNEEUW });
  };
  const balk = (x, z, lang, ry, y) => b.voeg(v.blok(lang, 0.11, 0.09, 0.03, 1), { pos: [x, y, z], rot: [0, ry, 0], laag: 'hout', maat: 1.4, kleur: '#b8835a', kleur2: '#7a5034', ruw: 0.85 });
  for (let i = 0; i <= 10; i++) paal(-8 + i * 1.6, -4.95, 0.75);
  for (const y of [0.3, 0.55]) balk(0, -4.95, 16, 0, y);
  for (const k of [-1, 1]) {
    for (let i = 1; i <= 6; i++) paal(8 * k, -4.95 + i * 1.6, 0.6);
    for (const y of [0.24, 0.44]) balk(8 * k, -0.15, 9.6, PI / 2, y);
  }
  // sneeuwrandje vooraan en de bank voor wie af is
  for (let i = 0; i < 24; i++) b.voeg(v.kei(0.3 + r() * 0.16, i, 0, 8, 5), { pos: [-8 + i * 0.7, -0.02, 5.25 + r() * 0.15], schaal: [1.4, 0.55, 1], ...SNEEUW });
  b.voeg(v.blok(13.6, BANKY, 1.3, 0.16, 2), { pos: [0, BANKY / 2, BANKZ], ...SNEEUW });
  // dennen in groepjes
  const den = (x, z, m) => {
    b.voeg(v.staaf(0.14 * m, 0.11 * m, 0.6 * m, 6), { pos: [x, 0.3 * m, z], laag: 'schors', kleur: '#6e4a30' });
    for (let i = 0; i < 3; i++) {
      const straal = (0.9 - i * 0.22) * m, y = (0.75 + i * 0.55) * m;
      b.voeg(v.kegel(straal, 0.9 * m, 9), { pos: [x, y, z], laag: 'blad', maat: 0.5, kleur: '#2f6b52', kleur2: '#4f8f68', ruw: 0.9 });
      b.voeg(v.kegel(straal * 0.55, 0.5 * m, 9), { pos: [x, y + 0.24 * m, z], ...SNEEUW });
    }
  };
  for (const [x, z, m] of [[-9.6, -4, 1.1], [-10.6, -2.6, 0.8], [-10, 1.6, 0.9], [9.8, -3.4, 1.2], [10.9, -1.7, 0.75], [9.7, 2.6, 0.85], [-12.5, -8.5, 1.7], [-10.4, -9.6, 1.2], [-3.2, -10.4, 1], [-2, -11, 0.8], [11.8, -8.2, 1.6], [13.4, -6.8, 1.1], [13, 1, 1.3], [-13, -0.5, 1.4], [12, 5.5, 1], [-11.5, 5.2, 1.2]]) den(x, z, m);
  // sneeuwpoppen
  const pop = (x, z, m, sjaal) => {
    for (const [y, straal] of [[0.42, 0.55], [1.08, 0.4], [1.6, 0.28]]) b.voeg(v.bol(straal * m, 12, 9), { pos: [x, y * m, z], ...SNEEUW });
    b.voeg(v.ring(0.25 * m, 0.07 * m, 14, 6), { pos: [x, 1.38 * m, z], rot: [PI / 2, 0, 0], laag: 'stof', maat: 0.2, kleur: sjaal });
    b.voeg(v.kegel(0.06 * m, 0.3 * m, 6), { pos: [x, 1.6 * m, z + 0.38 * m], rot: [PI / 2, 0, 0], kleur: '#ff8a2a' });
    for (const k of [-1, 1]) {
      b.voeg(v.bol(0.04 * m, 6, 4), { pos: [x + k * 0.1 * m, 1.69 * m, z + 0.25 * m], kleur: '#22242e' });
      b.voeg(v.slang([[k * 0.36, 1.15, 0], [k * 0.75, 1.4, 0.05], [k * 0.9, 1.65, 0]], 0.03, { nu: 4, nv: 4 }), { pos: [x, 0, z], schaal: m, kleur: '#5d3d26' });
    }
    b.voeg(v.staaf(0.2 * m, 0.17 * m, 0.32 * m, 10), { pos: [x, 1.97 * m, z], kleur: '#2c2f45' });
  };
  pop(-9.3, -0.9, 1, '#ff5d6c'); pop(9.4, 0.4, 0.85, '#35b6c9'); pop(-7.4, -8.2, 1.15, '#ffd23f'); pop(-6.4, -7.9, 0.7, '#b98cff');
  // huisje met verlichte ramen en een schoorsteen
  b.voeg(v.blok(4.4, 2, 2.6, 0.08, 1), { pos: [4, 1, -10.4], laag: 'hout', maat: 1.2, kleur: '#c4623f', kleur2: '#8c3f29' });
  for (const k of [-1, 1]) b.voeg(v.blok(2.9, 0.22, 3.1, 0.08, 1), { pos: [4 + k * 1.2, 2.55, -10.4], rot: [0, 0, -k * 0.5], ...SNEEUW });
  b.voeg(v.blok(0.5, 1, 0.5, 0.05, 1), { pos: [5.4, 2.8, -10.8], laag: 'steen', maat: 0.7, kleur: '#9a8f94' });
  for (const x of [2.9, 5.1]) {
    b.voeg(v.blok(0.86, 0.76, 0.08, 0.03, 1), { pos: [x, 1.1, -9.08], kleur: '#fff1d8' });
    b.voeg(v.blok(0.7, 0.6, 0.08, 0.02, 1), { pos: [x, 1.1, -9.05], kleur: '#ffd27a', gloei: 1.1 });
    b.voeg(v.blok(0.06, 0.6, 0.06, 0.01, 1), { pos: [x, 1.1, -9], kleur: '#fff1d8' });
  }
  b.voeg(v.blok(0.75, 1.35, 0.1, 0.05, 1), { pos: [4, 0.68, -9.07], laag: 'hout', maat: 0.8, kleur: '#3f7f6a' });
  // iglo
  b.voeg(new THREE.SphereGeometry(1.7, 20, 8, 0, 2 * PI, 0, PI / 2), { pos: [-11.6, 0, -5.6], laag: 'tegels', maat: 0.8, relief: 0.8, kleur: '#e4eefc', kleur2: '#c3d4f0', ruw: 0.7 });
  b.voeg(v.staaf(0.7, 0.7, 1, 12), { pos: [-10.3, 0.1, -4.9], rot: [0, -1.05, PI / 2], ...SNEEUW });
  b.voeg(new THREE.CircleGeometry(0.48, 14), { pos: [-9.86, 0.2, -4.65], rot: [0, 1.05, 0], kleur: '#3a4666' });
  // emmers verf en klodders van eerdere gevechten
  for (const [x, z, k] of [[-8.9, 3.4, 0], [-9.5, 4.1, 1], [8.9, -0.9, 2], [9.4, 4.2, 4], [-1.2, -7.6, 3], [0.1, -7.9, 0], [1.1, -7.4, 2]]) {
    b.voeg(v.staaf(0.26, 0.32, 0.5, 12), { pos: [x, 0.25, z], laag: 'metaal', maat: 0.5, kleur: '#aeb8c8', metaal: 0.6, ruw: 0.4 });
    b.voeg(v.staaf(0.3, 0.3, 0.06, 12), { pos: [x, 0.5, z], kleur: KRIJT[k], ruw: 0.2 });
    b.voeg(new THREE.CircleGeometry(0.35, 9).rotateX(-PI / 2), { pos: [x + 0.4, 0.012, z + 0.2], schaal: [1, 1, 0.7], kleur: KRIJT[k], ruw: 0.3 });
  }
  // slee
  for (const k of [-1, 1]) b.voeg(v.slang([[-0.8, 0.06, k * 0.3], [0.5, 0.06, k * 0.3], [0.85, 0.18, k * 0.3], [0.8, 0.38, k * 0.3]], 0.045, { nu: 10, nv: 5 }), { pos: [8.9, 0, -5.9], kleur: '#d9433c', ruw: 0.4 });
  for (let i = 0; i < 4; i++) b.voeg(v.blok(0.22, 0.07, 0.75, 0.02, 1), { pos: [8.3 + i * 0.3, 0.3, -5.9], laag: 'hout', maat: 0.6, kleur: '#d09a62' });
  // lantaarns, vlaggen en wimpels
  for (const [x, z] of [[-8.5, -5.3], [8.2, -5.3]]) s.lantaarn(b, [x, 0, z], 1.5);
  s.vlag(b, l, [-9.4, 0, 2.9], 1.8, '#ff5d6c'); s.vlag(b, l, [9.3, 0, -5], 2, '#35b6c9'); s.vlag(b, l, [10.2, 0, 3.8], 1.6, '#ffd23f');
  s.slinger(b, l, [-8.6, 2.1, -8.6], [-2, 2.1, -9], { n: 12, door: 0.5, kleuren: KRIJT });
  s.slinger(b, l, [6.4, 2.1, -9], [11.5, 1.9, -7.4], { n: 9, door: 0.4, kleuren: KRIJT });
  for (const x of [-8.6, -2, 6.4, 11.5]) paal(x, x > 11 ? -7.4 : -8.8, 2.1);
  // sneeuwbergjes tussen veld en horizon
  for (let i = 0; i < 26; i++) { const x = (r() - 0.5) * 32, z = -12 - r() * 6; b.voeg(v.kei(0.7 + r(), i, 0, 8, 5), { pos: [x, -0.1, z], schaal: [1.6, 0.4 + 0.3 * ruis(i, 2), 1.2], ...SNEEUW }); }
}

// Muurtje van sneeuwblokken, met een rand van oude verfspatten.
function bouwMuren(THREE, muren) {
  const v = vormen(THREE), b = new Bouwer(THREE), r = toeval(8);
  for (const [x, z, br, d] of muren) {
    const lang = max(br, d), dwars = br < d, n = Math.round(lang / 0.6);
    for (const [laag, aantal, y] of [[0, n, 0.17], [1, n - 1, 0.47]]) for (let i = 0; i < aantal; i++) {
      const q = (i + 0.5 + laag * 0.5) * (lang / n) - lang / 2;
      b.voeg(v.blok(lang / n - 0.03, 0.31, min(br, d), 0.08, 1), { pos: [x + (dwars ? 0 : q), y, z + (dwars ? q : 0)], rot: [0, dwars ? PI / 2 : 0, 0], ...SNEEUW, kleur: '#93b9ee', kleur2: '#6288c6' });
    }
    b.voeg(v.blok(br + 0.08, 0.04, d + 0.08, 0.02, 1), { pos: [x, 0.02, z], kleur: '#8fa3cc' });   // donkere voet: het muurtje steekt af
    b.voeg(v.blok(br + 0.06, 0.14, d + 0.06, 0.07, 2), { pos: [x, 0.66, z], ...SNEEUW, kleur: '#ffffff' });
    for (let i = 0; i < 3; i++) b.voeg(v.bol(0.07, 7, 5), { pos: [x + (r() - 0.5) * br * 0.8, 0.2 + r() * 0.35, z + d / 2], schaal: [1.3, 1, 0.3], kleur: KRIJT[floor(r() * 5)], ruw: 0.3 });
  }
  return b.mesh();
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(41), o = new THREE.Object3D(), kleur = new THREE.Color(), poppen = new Map();
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE), fx = maakEffecten(THREE, 600);
  bouwTuin(THREE, b, l, r);
  groep.add(b.mesh(), l.mesh({ dubbel: true }), fx.mesh);
  groep.add(maakGrond(THREE, { laag: 'ruis', kleur: '#e6edfa', kleur2: '#cdd9ef', y: -0.02, vlak: 14 }));
  groep.add(maakHorizon(THREE, 'bergen', { kleur: '#8ea1c4', kleur2: '#6c7fa6', top: '#f4f8ff', hoogte: 13 }));
  groep.add(maakPubliek(THREE, [[-9.4, -6.6], [-8.6, -7], [8.4, -7], [9.3, -6.7], [10.1, -7.2], [-10.4, 3.3], [10.5, 1.7], [-1, -9.2], [0.4, -9.5]].map(([x, z]) => [x, 0, z, 1.1, atan2(-x, 2 - z)])));

  const zet = (m, i, x, y, z, s = 1, ry = 0, sy = s, sz = s) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(s, sy, sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true; };
  const verf = (m, i, k) => { m.setColorAt(i, kleur.set(k)); m.instanceColor.needsUpdate = true; };
  const leeg = (geo, n, opties = { schaduw: false }) => { const m = strooi(THREE, geo, Array.from({ length: n }, () => [0, -9, 0, 0, 0, '#ff5d6c']), opties); groep.add(m); return m; };
  const wit = (vorm, o2) => new Bouwer(THREE).voeg(vorm, { kleur: '#ffffff', ruw: 0.2, ...o2 });

  const ballen = leeg(wit(v.kei(0.27, 5, 0, 12, 9), { laag: 'ruis', maat: 0.4, kleur2: '#e8e8f4', gloei: 0.25 }).geo(), 16, { schaduw: true });
  const spat = leeg(wit(v.rooster(2, 22, (u, w) => { const a = w * 2 * PI, k = u * (0.34 + 0.14 * sin(a * 6) * ruis(w * 11, 3) + 0.08 * sin(a * 3)); return [cos(a) * k, 0.02 * (1 - u * u), sin(a) * k]; }), { gloei: 0.12 }).geo(), 48, { schaduw: false });
  const ballonnen = leeg(wit(v.bol(0.17, 12, 9), { gloei: 0.25 }).voeg(v.kegel(0.05, 0.08, 5), { pos: [0, -0.19, 0], kleur: '#ffffff' }).voeg(v.staaf(0.008, 0.008, 0.42, 3), { pos: [0, -0.42, 0], kleur: '#fefefe' }).geo(), 12);
  const vlokken = leeg(wit(v.bol(0.045, 5, 4), { gloei: 0.5 }).geo(), 90);
  const vlok = Array.from({ length: 90 }, () => [(r() - 0.5) * 26, r() * 5, -12 + r() * 16, 0.4 + r() * 0.5, r() * 6]);
  vlok.forEach((_, i) => verf(vlokken, i, '#ffffff'));

  function nieuwePop(s) {
    const houder = new THREE.Group(), figuur = maakFiguur(s.figuur, THREE), k = figuurInfo(s.figuur).kleur;
    const ring = spelerRing(THREE, k);
    // richtlijn: drie pijlpunten over de grond in de eigen kleur, met een donkere onderlaag voor op de sneeuw
    const pb = new Bouwer(THREE);
    for (let i = 0; i < 3; i++) for (const kant of [-1, 1]) {
      const pos = [kant * 0.16, 0.05, 1.15 + i * 0.55], rot = [0, kant * 0.8, 0];
      pb.voeg(v.blok(0.5, 0.03, 0.2, 0.01, 1), { pos: [pos[0], 0.035, pos[2]], rot, kleur: '#2c3358' });
      pb.voeg(v.blok(0.44, 0.04, 0.13, 0.01, 1), { pos, rot, kleur: k, gloei: 0.5 });
    }
    const pijl = pb.mesh({ schaduw: false });
    const hand = new Bouwer(THREE).voeg(v.kei(0.2, 9, 0, 10, 8), { kleur: k, gloei: 0.2, ruw: 0.2 }).mesh({ schaduw: false });
    houder.add(figuur, ring, pijl, hand);
    houder.position.set(s.x, 0, s.z); houder.rotation.y = s.kijk; groep.add(houder);
    return { houder, figuur, ring, pijl, hand, vlekken: 0, levens: s.levens, van: null };
  }
  // Verfklodder op de figuur, voor op buik, wang of zij.
  function klodder(p, n, k) {
    const [x, y, z] = [[-0.16, 0.72, 0.42], [0.2, 1.18, 0.38], [0.02, 0.42, 0.44]][n % 3];
    const q = new Bouwer(THREE);
    for (let i = 0; i < 6; i++) q.voeg(v.bol(i ? 0.065 : 0.15, 8, 6), { pos: [x + (i ? cos(i * 1.3) * 0.18 : 0), y + (i ? sin(i * 1.3) * 0.16 : 0), z], schaal: [1, 1, 0.55], kleur: k, ruw: 0.15, gloei: 0.15 });
    p.figuur.add(q.mesh({ schaduw: false }));
  }

  let muren = false, laatste = 0, spatNr = 0, juich = false, snip = 0;
  return {
    zet(staat) {
      const t = staat.t, k = klok.tijd.value, voorbij = t > 0 && klaar(staat), kleurVan = (i) => figuurInfo(staat.spelers[i].figuur).kleur;
      if (!muren) { muren = true; groep.add(bouwMuren(THREE, staat.muren)); }
      let ballon = 0;
      staat.spelers.forEach((s, i) => {
        if (!poppen.has(s.id)) poppen.set(s.id, nieuwePop(s));
        const p = poppen.get(s.id), h = p.houder, lijf = p.figuur.userData.leef.lijf;
        while (p.vlekken < s.vlek.length) { klodder(p, p.vlekken, kleurVan(s.vlek[p.vlekken])); p.vlekken++; }
        if (s.uit) {                                  // met een boogje naar de sneeuwbank
          p.van ??= h.position.clone();
          const u = min(1, (t - s.uitT) / 1.1), x = BANK[i];
          h.position.set(mix(p.van.x, x, u), mix(0, BANKY, u) + sin(u * PI) * 2.6, mix(p.van.z, BANKZ, u));
          h.rotation.y = u < 1 ? u * 2 * PI : atan2(-x, 8);
          stand(p.figuur, u < 1 ? 'val' : voorbij ? 'juich' : t - s.uitT < 4 ? 'baal' : '');
          p.ring.visible = p.pijl.visible = p.hand.visible = false; lijf.visible = true;
        } else {
          h.position.x += (s.x - h.position.x) * 0.45; h.position.z += (s.z - h.position.z) * 0.45;
          const d = s.kijk - h.rotation.y; h.rotation.y += atan2(sin(d), cos(d)) * 0.4;
          stand(p.figuur, voorbij ? 'juich' : s.laad > LAAD - 0.25 && t > 0.3 ? 'duw' : '');
          lijf.visible = voorbij || s.veilig === 0 || sin(k * 28) > -0.2;   // knippert zolang hij niet geraakt kan worden
          const vol = 1 - min(1, s.laad / LAAD);
          p.pijl.visible = !voorbij; p.pijl.scale.set(vol < 1 ? 0.75 : 1, 1, vol < 1 ? 0.75 : 1);
          p.hand.visible = !voorbij; p.hand.position.set(0.5, 0.75, 0.35); p.hand.scale.setScalar(0.25 + 0.75 * vol + (vol === 1 ? sin(k * 6) * 0.07 : 0));
        }
        if (s.levens < p.levens) { fx.sterren(h.position.x, 1.5, h.position.z); fx.spuit('druppel', h.position.x, 1.9, h.position.z, { n: 10, kleur: kleurVan(i), snel: 1.6, omhoog: 2, val: 9, duur: 0.6, maat: 0.22 }); }
        p.levens = s.levens;
        // levens: ballonnen aan een touwtje achter de figuur, recht op het scherm naast elkaar
        for (let j = 0; j < LEVENS; j++) {
          const q = j - 1, zien = !s.uit && j < s.levens;
          zet(ballonnen, ballon, h.position.x + q * 0.38, zien ? 2.08 - abs(q) * 0.12 + sin(k * 2.2 + j + i) * 0.05 : -9, h.position.z - 0.35, zien ? 1 : 0, 0, zien ? 1.15 : 0);
          verf(ballonnen, ballon++, kleurVan(i));
        }
      });
      for (; ballon < 12; ballon++) zet(ballonnen, ballon, 0, -9, 0, 0);

      for (let i = 0; i < 16; i++) {
        const bal = staat.ballen[i];
        if (!bal) { zet(ballen, i, 0, -9, 0, 0); continue; }
        zet(ballen, i, bal.x, 0.72, bal.z, 1, atan2(bal.dx, bal.dz), 1, 1.3);
        verf(ballen, i, kleurVan(bal.van));
      }
      if (k > snip && staat.ballen.length) {          // druppelspoor
        snip = k + 0.05;
        for (const bal of staat.ballen) fx.spuit('druppel', bal.x - bal.dx * 0.25, 0.7, bal.z - bal.dz * 0.25, { n: 1, kleur: kleurVan(bal.van), snel: 0.2, omhoog: 0, val: 4, duur: 0.35, maat: 0.2, spreid: 0.08 });
      }
      for (const e of staat.spetters) {
        if (e.nr <= laatste) continue;
        laatste = e.nr;
        const c = kleurVan(e.van), raak = e.soort === 'raak';
        fx.spuit('druppel', e.x, 0.75, e.z, { n: raak ? 26 : 14, kleur: c, snel: raak ? 3.4 : 2.2, omhoog: 3.5, val: 11, duur: 0.7, maat: 0.24 });
        fx.spuit('ring', e.x, 0.75, e.z, { n: 1, kleur: c, snel: 0, omhoog: 0, val: 0, duur: 0.4, maat: raak ? 2.6 : 1.3, spreid: 0 });
        // een vlek op de grond, vlak voor het muurtje of onder wie geraakt is
        const plek = spatNr % 48;
        zet(spat, plek, klem(e.x, 7.8), 0.012 + (spatNr % 7) * 0.002, klem(e.z, 4.8), raak ? 1.5 : 0.9, spatNr * 2.4, 1);
        verf(spat, plek, c); spatNr++;
      }
      if (voorbij && !juich) { juich = true; for (const s of staat.spelers) if (!s.uit) fx.confetti(s.x, 1.4, s.z); }

      // sneeuw en schoorsteenrook op de gedeelde klok
      vlok.forEach(([x, y, z, snel, fase], i) => zet(vlokken, i, x + sin(k * 0.8 + fase) * 0.4, 5 - ((5 - y + k * snel) % 5), z, 0.7 + (i % 3) * 0.3));
      if (k > (groep.userData.rook ?? 0)) { groep.userData.rook = k + 0.5; fx.spuit('wolk', 5.4, 3.4, -10.8, { n: 1, kleur: '#c9cfe0', snel: 0.2, omhoog: 0.9, val: 0, duur: 2.6, maat: 0.8, spreid: 0.1 }); }
    },
    weg() { thema.weg(); ruimOp(groep); poppen.clear(); },
  };
}
