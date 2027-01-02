// Duwplateau: drie levens op een draaiende, krimpende schijf; wie als laatste overblijft, wint.
import { Bouwer, klok, maakEffecten, maakHorizon, maakPubliek, maakWater, ruis, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = Object.freeze({ id: 'duwplateau', titel: 'Duwplateau', uitleg: 'Duw de anderen met de knop in het water en blijf zelf op de schijf.', duurSec: 45 });

const STRAAL = 4.8, EIND_STRAAL = 1.8, LIJF = 0.6, LEVENS = 3, TERUG = 1.5;
// De duw: iedereen binnen BEREIK en binnen 60 graden van de kijkrichting schuift weg. REM is de wrijving per seconde.
const BEREIK = 1.8, WACHT = 1.4, UITHAAL = 0.3, VERDOOFD = 0.45, REM = 3.5;
// Hoe ver een duw iemand verplaatst: nooit genoeg om uit het midden in één keer in het water te belanden.
const duwAfstand = (straal) => Math.min(1.8, straal * 0.6);

export function start(spelers) {
  const draai = Math.random() * Math.PI * 2;
  return {
    t: 0, straal: STRAAL, hoek: 0, tekst: 'Blijf erop!',
    spelers: spelers.map((s, i) => {
      const a = draai + i * Math.PI * 2 / spelers.length;
      return { ...s, x: Math.cos(a) * 2.6, z: Math.sin(a) * 2.6, vx: 0, vz: 0, kijk: a + Math.PI, stoot: 0, wacht: 0, geraakt: 0, vast: false, score: LEVENS, weg: 0, viel: 0, uit: false, uitT: 0 };
    }),
  };
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  staat.tekst = staat.t < 1.5 ? 'Blijf erop!' : '';
  staat.straal = STRAAL - (STRAAL - EIND_STRAAL) * Math.min(1, Math.max(0, staat.t - 8) / (meta.duurSec - 10));
  const w = 0.5 * Math.sin(staat.t * 0.3), c = Math.cos(w * dt), s = Math.sin(w * dt);
  staat.hoek += w * dt;
  for (const p of staat.spelers) {
    if (p.uit || !p.weg) continue;
    p.weg = Math.max(0, p.weg - dt);
    if (!p.weg) Object.assign(p, { x: 0, z: 0, vx: 0, vz: 0, stoot: 0, geraakt: 0 }); // terug in het midden
  }
  const levend = staat.spelers.filter((p) => !p.uit && !p.weg), duwers = [];
  for (const p of levend) {
    const i = invoer[p.id], len = Math.max(1, Math.hypot(i.x, i.y)), ix = i.x / len, iz = -i.y / len;
    if (ix || iz) p.kijk = Math.atan2(iz, ix);
    p.wacht = Math.max(0, p.wacht - dt); p.stoot = Math.max(0, p.stoot - dt); p.geraakt = Math.max(0, p.geraakt - dt);
    const grip = p.geraakt ? 6 : 18; // wie net geraakt is, heeft even minder grip
    p.vx += ix * grip * dt; p.vz += iz * grip * dt;
    if (i.actie && !p.vast && !p.wacht) { p.wacht = WACHT; p.stoot = UITHAAL; duwers.push(p); }
    p.vast = i.actie;
    const rem = Math.exp(-REM * dt);
    p.vx *= rem; p.vz *= rem;
    p.x += p.vx * dt; p.z += p.vz * dt;
    [p.x, p.z] = [p.x * c - p.z * s, p.x * s + p.z * c]; // de schijf neemt iedereen mee
  }
  duw(duwers, levend, staat.straal); // na het bewegen, zodat de volgorde van spelers niet uitmaakt
  // alle botsingen eerst uitrekenen en dan pas verrekenen: anders maakt de volgorde van spelers uit
  const erbij = levend.map(() => ({ x: 0, z: 0, vx: 0, vz: 0 }));
  for (let a = 0; a < levend.length; a++) for (let b = a + 1; b < levend.length; b++) botsing(levend[a], levend[b], erbij[a], erbij[b]);
  levend.forEach((p, i) => { for (const k in erbij[i]) p[k] += erbij[i][k]; });
  for (const p of levend) {
    if (Math.hypot(p.x, p.z) <= staat.straal) continue;
    p.score -= 1; p.viel = staat.t;
    if (p.score) p.weg = TERUG; else { p.uit = true; p.uitT = staat.t; }
  }
  return staat;
}

// Alle duwen van deze tik tegelijk: eerst de uitvalletjes, dan de treffers. Anders wint bij twee duwen op
// hetzelfde moment de speler die later in de lijst staat.
function duw(duwers, levend, straal) {
  const snel = duwAfstand(straal) * REM, raak = new Map();
  for (const p of duwers) {
    const kx = Math.cos(p.kijk), kz = Math.sin(p.kijk);
    for (const q of levend) {
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (q === p || !d || d > BEREIK || (dx * kx + dz * kz) / d < 0.5) continue;
      const [x, z, n] = raak.get(q) ?? [0, 0, 0];
      raak.set(q, [x + dx / d, z + dz / d, n + 1]);
    }
  }
  for (const p of duwers) { p.vx += Math.cos(p.kijk) * 2.5; p.vz += Math.sin(p.kijk) * 2.5; } // klein uitvalletje
  for (const [q, [x, z, n]] of raak) { q.vx = x / n * snel; q.vz = z / n * snel; q.geraakt = VERDOOFD; }
}

// Leest alleen a en b; wat erbij komt gaat in da en db.
function botsing(a, b, da, db) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  if (d >= LIJF * 2) return;
  const nx = d ? dx / d : 1, nz = d ? dz / d : 0, over = (LIJF * 2 - d) / 2;
  da.x -= nx * over; da.z -= nz * over; db.x += nx * over; db.z += nz * over;
  const va = a.vx * nx + a.vz * nz, vb = b.vx * nx + b.vz * nz;
  if (va > vb) { da.vx += (vb - va) * nx; da.vz += (vb - va) * nz; db.vx += (va - vb) * nx; db.vz += (va - vb) * nz; }
}

export const klaar = (staat) => staat.t >= meta.duurSec || staat.spelers.filter((p) => !p.uit).length <= 1;

export function rangorde(staat) {
  const sleutel = (p) => (p.uit ? p.uitT : 1e6 + p.score);
  return [...new Set(staat.spelers.map(sleutel))].sort((a, b) => b - a)
    .map((w) => staat.spelers.filter((p) => sleutel(p) === w).map((p) => p.id));
}

export function bot(staat, spelerId) {
  const ik = staat.spelers.find((p) => p.id === spelerId);
  const stil = { x: 0, y: 0, actie: false };
  if (ik.uit || ik.weg) return stil;
  const r = Math.hypot(ik.x, ik.z);
  if (r > staat.straal - 1) return { x: -ik.x / r, y: ik.z / r, actie: false };
  const afstand = (p) => Math.hypot(p.x - ik.x, p.z - ik.z);
  const doel = staat.spelers.filter((p) => !p.uit && !p.weg && p !== ik).sort((a, b) => afstand(a) - afstand(b))[0];
  if (!doel) return stil;
  const d = afstand(doel) || 1;
  return { x: (doel.x - ik.x) / d, y: -(doel.z - ik.z) / d, actie: !ik.wacht && d < BEREIK - 0.2 && Math.hypot(doel.x, doel.z) > r };
}

// ---------------------------------------------------------------- beeld: een oud stenen draaiplateau in een lagune
const WATER = -0.9, DIKTE = 0.3, STENEN = 30;
const THEMA = {
  zenit: '#1f6fc4', midden: '#79c6ea', kim: '#ffe6c0', zon: [-9, 11, 5], zonKleur: '#ffdca6', zonKracht: 3.6, gloed: [0.45, 0.16, -1], gloedKleur: '#ffcf8c',
  hemel: '#c9e8ff', bodem: '#3f9a90', vulKracht: 0.45, rand: '#9fe4ff', randKracht: 1.3, mist: [26, 120], mistKleur: '#cfe6e2', wolk: 0.8, schaduw: 12.5,
};
// [x, z, straal, hoogte]; de schuimranden van het water volgen hier ook uit.
const EILANDEN = [[-11.2, -3.6, 2.6, 0.75], [10.9, -4.6, 2.3, 0.65], [11.6, 4.6, 1.9, 0.5], [-11.8, 4.4, 1.5, 0.4], [-4.5, -9.6, 2.7, 0.6], [3.8, -10, 3, 0.7]];
// Plek per speler om in een zwemband verder te kijken: buiten het speelvlak, vrij van de knoppen.
const BANDPLEK = [[-6.3, -3.3], [6.3, -3.3], [-6.5, 1.6], [6.5, 1.6]];
const { sin, cos, PI, floor, hypot, atan2 } = Math;

// Alles wat stilstaat: eilanden, rotswand, steiger, vlotten, slingers. b = dicht, l = dubbelzijdig blad en doek.
function bouwOmgeving(THREE, b, l, r) {
  const v = vormen(THREE), s = stukken(THREE);
  EILANDEN.forEach(([x, z, q, h], i) => {
    b.voeg(v.rooster(6, 24, (u, w) => { const a = w * 2 * PI, k = q * u * (1 + 0.32 * (ruis(cos(a) * 1.6 + i * 9, sin(a) * 1.6) - 0.5)); return [x + cos(a) * k, WATER - 0.35 + (h + 0.35) * (1 - u * u * u) + 0.05 * sin(a * 5 + u * 6), z + sin(a) * k]; }), { laag: 'zand', kleur: '#f2dba0', kleur2: '#d9b874', ruw: 0.95, tint: (k, p) => { if (p.y < WATER + 0.08) k.multiplyScalar(0.72); } });
    const top = WATER + h - 0.05;
    s.palm(b, l, [x - q * 0.22, top, z - q * 0.2], [1.05, 1.1, 0.8, 0.7, 0.72, 0.75][i], i + 2);
    if (i < 2) s.palm(b, l, [x + q * 0.35, top - 0.1, z + 0.1], 0.78, i + 9);
    s.struik(b, [x + q * 0.3, top - 0.02, z - q * 0.35], 0.95, i + 3, { bloem: ['#ff6f91', '#ffd23f', '#ff9a4a'][i % 3] });
    s.struik(b, [x - q * 0.5, top - 0.12, z + q * 0.1], 0.75, i + 30, { kleur: '#2f8a58', kleur2: '#7ecb6a' });
    for (let j = 0; j < 5; j++) { const a = j * 1.4 + i, d = q * (0.92 + r() * 0.16); s.kei(b, [x + cos(a) * d, WATER - 0.1, z + sin(a) * d], 0.38 + r() * 0.5, i * 7 + j, { kleur: '#9b948a', kleur2: '#625d5c', mos: j % 2 ? '#6fa34a' : '' }); }
  });
  // bemoste rotswand (waterval apart) en losse rotsen in het water
  for (const [x, z, m, i] of [[-1.6, -11.6, 2.9, 1], [-3.2, -12.4, 2.6, 2], [1.4, -12.2, 2.7, 3], [0, -13.2, 3.4, 4], [-8.4, -7.6, 1.1, 5], [7.4, -8.2, 1.3, 6], [-7.6, 6.2, 0.9, 7], [6.8, -8.9, 0.8, 8]]) s.kei(b, [x, WATER - 0.1, z], m, i + 50, { kleur: '#a39a8b', kleur2: '#5f5b5a', mos: '#5f9d45' });

  const plank = (x, y, z, lang, draai = 0) => b.voeg(v.blok(lang, 0.07, 0.3, 0.02, 1), { pos: [x, y, z], rot: [0, draai, (r() - 0.5) * 0.03], laag: 'hout', maat: 1.1, kleur: ['#b98a58', '#a87848', '#c59763'][floor(r() * 3)], kleur2: '#6d4526', ruw: 0.9 });
  const paal = (x, z, h, kleur = '#8a5f39') => {
    b.voeg(v.staaf(0.11, 0.1, h, 9), { pos: [x, WATER - 0.3 + h / 2, z], laag: 'schors', maat: 0.9, kleur, kleur2: '#4e321d', ruw: 0.95 });
    b.voeg(v.ring(0.115, 0.03, 9, 4), { pos: [x, WATER + h * 0.55, z], rot: [PI / 2, 0, 0], laag: 'stof', maat: 0.1, kleur: '#e9dcbc' });
  };
  const vlot = (x0, z0, breed, diep) => {
    for (let z = 0; z < diep / 0.33; z++) plank(x0 + (r() - 0.5) * 0.1, WATER + 0.42, z0 + z * 0.33, breed);
    for (const x of [-1, 1]) for (const z of [0, diep - 0.3]) paal(x0 + x * (breed / 2 - 0.12), z0 + z, 1.1);
  };
  vlot(12.2, -1.9, 3.6, 3.4); vlot(-12.3, -0.4, 3.4, 2.6);
  for (let i = 0; i < 9; i++) plank(7.1 + i * 0.34, WATER + 0.42, -6.6, 1.2, PI / 2);
  for (const [x, z] of [[7, -7.1], [7, -6.1], [9.6, -7.1], [9.6, -6.1]]) paal(x, z, 1.25);
  s.ton(b, [13.3, WATER + 0.45, -1.5], 0.75); s.ton(b, [-13.4, WATER + 0.45, 0], 0.7, '#8f5a30');
  s.lantaarn(b, [10.6, WATER + 0.4, 1.2], 1.5); s.lantaarn(b, [-10.9, WATER + 0.4, 1.9], 1.5);
  s.vlag(b, l, [10.6, WATER + 0.4, -1.9], 2.1, '#ff5d6c'); s.vlag(b, l, [-10.8, WATER + 0.4, -0.5], 2, '#35b6c9');
  const masten = [[-7.3, -6.7], [-2.5, -7.9], [2.7, -7.9], [7, -6.1]];
  for (const [x, z] of masten) { paal(x, z, 2.1, '#a9713d'); b.voeg(v.bol(0.13, 12, 8), { pos: [x, WATER + 1.85, z], kleur: '#ffc93c', metaal: 0.6, ruw: 0.3 }); }
  for (let i = 0; i < 3; i++) s.slinger(b, l, [masten[i][0], 0.85, masten[i][1]], [masten[i + 1][0], 0.85, masten[i + 1][1]], { n: 8, door: 0.45, maat: 0.4 });
  // zuil onder het plateau
  b.voeg(v.draai([[1.2, -2], [1.05, -1.1], [0.9, -0.8], [1.15, -0.62], [1.15, -0.5], [0.7, -0.3]], 28), { laag: 'steen', maat: 1.2, kleur: '#a89c86', kleur2: '#5c564c', ruw: 0.95 });
}

// Losse vormen die vaker of bewegend voorkomen.
function bouwLelie(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(new THREE.CircleGeometry(0.5, 20, 0.25, PI * 1.86).rotateX(-PI / 2), { laag: 'blad', maat: 0.9, kleur: '#3f9e58', kleur2: '#8fdc7a', ruw: 0.45 });
  b.voeg(v.ring(0.49, 0.022, 18, 3), { rot: [PI / 2, 0, 0], kleur: '#8a5a3c' });
  for (let i = 0; i < 12; i++) b.voeg(v.blad(0.24, 0.12, { dik: 0.01, krul: 0.4, nu: 3, nv: 1 }), { pos: [0.12, 0.02, 0.05], rot: [i < 7 ? 1 : 0.45, i * 0.9, 0, 'YXZ'], kleur: i % 2 ? '#ff8fc0' : '#ffc2dd', ruw: 0.6 });
  return b.voeg(v.bol(0.05, 8, 6), { pos: [0.12, 0.07, 0.05], kleur: '#ffd23f', gloei: 0.2 }).geo();
}
function bouwBoei(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.draai([[0.02, -0.34], [0.2, -0.26], [0.3, 0], [0.24, 0.24], [0.1, 0.42], [0.05, 0.46]], 14), { laag: 'strepen', uv: [1, 1.5], kleur: '#ff5340', kleur2: '#fff6e6', ruw: 0.35 });
  b.voeg(v.bol(0.085, 9, 6), { pos: [0, 0.52, 0], kleur: '#ffe08a', gloei: 1.4 });
  return b.voeg(v.ring(0.29, 0.035, 14, 5), { rot: [PI / 2, 0, 0], laag: 'stof', maat: 0.1, kleur: '#e9dcbc' }).geo();
}
function bouwBoot(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.rooster(14, 14, (u, w) => { const a = w * 2 * PI, k = sin(PI * (0.06 + u * 0.88)) ** 0.6; return [cos(a) * 0.62 * k, 0.16 + (sin(a) > 0 ? 0.22 + 0.25 * (u * 2 - 1) ** 2 : sin(a) * 0.42 * k), (u - 0.5) * 2.5]; }, true), { laag: 'hout', maat: 0.9, kleur: '#d9683c', kleur2: '#7d3016', ruw: 0.6 });
  b.voeg(v.blok(0.8, 0.06, 0.28, 0.02, 1), { pos: [0, 0.42, 0.35], laag: 'hout', kleur: '#d9b077' });
  b.voeg(v.staaf(0.05, 0.035, 2.3, 8), { pos: [0, 1.4, -0.15], laag: 'hout', uv: [0.2, 1], kleur: '#c69a63' });
  b.voeg(v.rooster(8, 6, (u, w) => [0.03 + 0.2 * sin(u * PI) * sin(w * PI), 0.55 + u * 1.9, -0.1 + w * 1.15 * (1 - u)]), { laag: 'strepen', maat: 0.55, kleur: '#fff6e6', kleur2: '#35a6c4', ruw: 0.85 });
  return b.mesh({ dubbel: true });
}
function bouwMeeuw(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.romp([[-0.3, 0.01, 0.01], [-0.16, 0.055, 0.05], [0.06, 0.08, 0.07], [0.22, 0.05, 0.05], [0.3, 0.045, 0.045], [0.34, 0.01, 0.01]], { nu: 8, nv: 8 }), { rot: [PI / 2, 0, 0], kleur: '#fefefe' });
  b.voeg(v.kegel(0.022, 0.1, 5), { pos: [0, 0, 0.37], rot: [PI / 2, 0, 0], kleur: '#ffa52a' });
  for (const k of [-1, 1]) b.voeg(v.blad(0.75, 0.24, { krul: -0.3, nu: 6, nv: 2 }), { richt: [k, 0.12, 0], kleur: '#f4f6f8', tint: (c, p) => { if (Math.abs(p.x) > 0.58) c.set('#3d4450'); }, wind: (q) => 0.28 * q.y * q.y });
  return b.geo();
}

// Het plateau krimpt door de punten naar binnen te trekken: steen en patroon schalen dus niet mee.
function bouwPlateau(THREE) {
  const v = vormen(THREE), groep = new THREE.Group(), hulp = new THREE.Object3D(), warm = new THREE.Color('#f5e3bb'), koel = new THREE.Color('#e3cda0');
  const dek = new Bouwer(THREE).voeg(v.rooster(20, 64, (u, w) => { const a = w * 2 * PI, k = u * (STRAAL - 0.1); return [cos(a) * k, 0, sin(a) * k]; }), {
    laag: 'ruis', maat: 1.7, relief: 0.35, kleur: '#f3e0b6', kleur2: '#e2cb98', ruw: 0.85, tint: (k, p) => k.copy(floor(hypot(p.x, p.z) * 2) % 2 ? warm : koel) }).mesh({ schaduw: false });
  groep.add(dek);
  // ingelegde ringen net boven het dek: [binnen, buiten, kleur, kleur2]; verdwijnen zodra de rand ze raakt
  const ringen = [[0.35, 0.95, '#1fa79a', '#157f78'], [2.45, 2.95, '#ef8a4c', '#d0662c'], [3.72, 3.84, '#1fa79a', '#157f78']].map(([r0, r1, kleur, kleur2], nr) => {
    const q = new Bouwer(THREE).voeg(new THREE.RingGeometry(r0, r1, 64, 1).rotateX(-PI / 2), { pos: [0, 0.012, 0], laag: 'steen', maat: 0.55, relief: 0.5, kleur, kleur2, ruw: 0.5 });
    if (nr === 0) {
      q.voeg(new THREE.RingGeometry(1.02, 1.1, 64, 1).rotateX(-PI / 2), { pos: [0, 0.012, 0], kleur: '#c9973f', ruw: 0.45 });
      for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI, k = i % 2; q.voeg(new THREE.CircleGeometry(k ? 0.17 : 0.26, 3).rotateX(-PI / 2), { pos: [cos(a) * (k ? 1.34 : 1.44), 0.012, sin(a) * (k ? 1.34 : 1.44)], rot: [0, -a, 0], schaal: [1.5, 1, 0.7], laag: 'steen', maat: 0.5, relief: 0.4, kleur: '#d9a64c', kleur2: '#a87528', ruw: 0.45 }); }
    }
    if (nr === 1) for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI; q.voeg(v.bol(0.11, 12, 6), { pos: [cos(a) * 2.7, 0.01, sin(a) * 2.7], schaal: [1, 0.25, 1], kleur: '#ffe9b0', gloei: 0.25, ruw: 0.35 }); }
    const m = q.mesh({ schaduw: false }); m.userData.buiten = nr === 0 ? 1.75 : r1; groep.add(m); return m;
  });
  // rand van losse gebeeldhouwde stenen met mos en een koraalrode knop
  const rb = new Bouwer(THREE), breed = 2 * PI * STRAAL / STENEN;
  rb.voeg(v.blok(0.46, DIKTE + 0.1, breed * 0.95, 0.07, 1), { pos: [-0.16, -DIKTE / 2, 0], laag: 'ruis', maat: 0.8, relief: 0.9, kleur: '#ffffff', kleur2: '#c9bda8', ruw: 0.9 });
  rb.voeg(v.bol(0.085, 10, 5), { pos: [-0.16, 0.045, 0], schaal: [1, 0.35, 1], kleur: '#ff6a4d', gloei: 0.35, ruw: 0.4 });
  rb.voeg(v.blok(0.4, 0.42, breed * 0.7, 0.1, 1), { pos: [-0.32, -0.46, 0], laag: 'rots', maat: 1.3, kleur: '#9a8c75', kleur2: '#5d5547', ruw: 0.95 });
  rb.voeg(v.kei(0.11, 3, 0, 7, 4), { pos: [0.07, -0.16, breed * 0.3], laag: 'mos', maat: 0.2, kleur: '#5f9d45', kleur2: '#a6d65c' });
  const stenen = strooi(THREE, rb.geo(), Array.from({ length: STENEN }, (_, i) => [0, 0, 0, 1, 0, i % 2 ? '#dccaa4' : '#c7b38b']));
  groep.add(stenen);

  const P = dek.geometry.attributes.position, basis = Float32Array.from({ length: P.count }, (_, i) => hypot(P.getX(i), P.getZ(i)));
  let straal = 0;
  return {
    groep,
    krimp(nieuw) {
      if (Math.abs(nieuw - straal) < 0.002) return;
      straal = nieuw;
      for (let i = 0; i < P.count; i++) { const nu = hypot(P.getX(i), P.getZ(i)), k = nu ? Math.min(basis[i], straal - 0.1) / nu : 0; P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); }
      P.needsUpdate = true;
      for (let i = 0; i < STENEN; i++) { const a = i / STENEN * 2 * PI; hulp.position.set(cos(a) * straal, 0, sin(a) * straal); hulp.rotation.y = -a; hulp.scale.set(1, 1, straal / STRAAL); hulp.updateMatrix(); stenen.setMatrixAt(i, hulp.matrix); }
      stenen.instanceMatrix.needsUpdate = true;
      for (const m of ringen) m.visible = m.userData.buiten < straal - 0.3;
    },
  };
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(8), poppen = new Map(), hulp = new THREE.Object3D();
  scene.add(groep);

  const water = maakWater(THREE, { diep: '#0b6a93', ondiep: '#47d3c2', y: WATER, oevers: [[0, 0, STRAAL], ...EILANDEN.map(([x, z, q]) => [x, z, q]), [-7.6, 6.2, 0.5], [7.4, -8.2, 0.8], [-8.4, -7.6, 0.7]] });
  const b = new Bouwer(THREE), l = new Bouwer(THREE); bouwOmgeving(THREE, b, l, r);
  const val = new Bouwer(THREE).voeg(v.rooster(10, 8, (u, w) => { const d = w * 2 - 1; return [-0.2 + d * (0.55 + u * 0.15), WATER + 1.95 - 2.05 * u ** 1.4, -11 + 1.15 * Math.sqrt(u) - d * d * 0.18]; }), { laag: 'vezel', uv: [1.6, 0.7], kleur: '#8fe2ee', kleur2: '#ffffff', ruw: 0.25, gloei: 0.12, relief: 1 });
  groep.add(water, maakHorizon(THREE, 'eilanden', { kleur: '#8d9a8e', kleur2: '#4f8f5b', straal: 75, hoogte: 15, y: WATER - 0.5, zaad: 4 }), b.mesh(), l.mesh({ dubbel: true }), val.mesh({ dubbel: true, stroom: 0.55, schaduw: false }));

  // publiek op de vlotten en het strand, lelies, boeien, bootje, meeuwen
  const rij = (n, per, x, dx, z, dz, draai) => Array.from({ length: n }, (_, i) => [x + (i % per) * dx, WATER + 0.47, z + floor(i / per) * dz, 1 + r() * 0.3, draai + (r() - 0.5) * 0.3]);
  groep.add(maakPubliek(THREE, [...rij(12, 4, 11, 0.78, -1.5, 0.95, -PI / 2), ...rij(9, 3, -11.2, -0.85, 0, 0.85, PI / 2), ...[-5.6, -4.7, -3.9, 2.6, 3.5, 4.5].map((x) => [x, WATER + 0.42, -8.3 + r() * 0.5, 1 + r() * 0.25, (r() - 0.5) * 0.4])]));
  groep.add(strooi(THREE, bouwLelie(THREE), [[-7.6, 1.6, 1], [-8.3, 2.5, 0.75], [-7.2, 2.9, 0.6], [8, 1.8, 0.9], [8.7, 2.7, 0.7], [7.5, 2.9, 0.55], [-6.2, -5.2, 0.7], [6, -5.4, 0.65], [5.7, 5.9, 0.9], [-5.3, 6.2, 0.8], [8.4, -2.9, 0.6], [-8.6, -6, 0.6]].map(([x, z, m], i) => [x, WATER + 0.05, z, m, i * 1.7]), { schaduw: false }));
  const boeiPlek = Array.from({ length: 12 }, (_, i) => { const a = (i + 0.5) / 12 * 2 * PI; return [cos(a) * 6.9, WATER, sin(a) * 6.1]; }), boeien = strooi(THREE, bouwBoei(THREE), boeiPlek);
  const boot = bouwBoot(THREE), meeuwen = strooi(THREE, bouwMeeuw(THREE), [0, 1, 2, 3].map(() => [0, 9, 0]), { dubbel: true });
  boot.position.set(9.4, WATER, 7.4);
  const plateau = bouwPlateau(THREE), fx = maakEffecten(THREE);
  groep.add(boeien, boot, meeuwen, plateau.groep, fx.mesh);

  const zetPlek = (m, i, x, y, z, rx, ry, rz) => { hulp.position.set(x, y, z); hulp.rotation.set(rx, ry, rz, 'YXZ'); hulp.updateMatrix(); m.setMatrixAt(i, hulp.matrix); m.instanceMatrix.needsUpdate = true; };
  function nieuwePop(q) {
    const houder = new THREE.Group(), figuur = maakFiguur(q.figuur, THREE), { kleur } = figuurInfo(q.figuur), ring = spelerRing(THREE, kleur);
    const band = new Bouwer(THREE).voeg(v.ring(0.62, 0.2, 22, 9), { pos: [0, 0.62, 0], rot: [PI / 2, 0, 0], laag: 'strepen', uv: [4, 1, true], kleur, kleur2: '#fff6e6', ruw: 0.35 }).mesh();
    // duwgolf: drie bogen voor het figuur die naar voren uitrollen; parels rond de ring tonen hoe ver de duw weer geladen is
    const gb = new Bouwer(THREE);
    [[1, 0.2, kleur], [0.74, 0.13, '#fefefe'], [0.52, 0.1, kleur]].forEach(([q0, dik, k]) => gb.voeg(v.rooster(3, 12, (u, w) => { const a = PI / 6 + w * PI * 2 / 3, d = dik * sin(w * PI); return [cos(a) * (q0 + (u - 0.5) * d), 0.06 + sin(u * PI) * d * 0.9, sin(a) * (q0 + (u - 0.5) * d)]; }), { kleur: k, gloei: 0.55, ruw: 0.4 }));
    const golf = gb.mesh({ schaduw: false }), parel = new Bouwer(THREE).voeg(v.bol(0.1, 6, 3), { kleur: '#ff9d0a', gloei: 0.3 }).geo();
    const lading = strooi(THREE, parel, Array.from({ length: 12 }, (_, i) => { const a = i / 12 * 2 * PI; return [sin(a) * 0.93, 0.05, cos(a) * 0.93]; }), { schaduw: false });
    houder.add(figuur, ring, band, golf, lading); houder.position.set(q.x, 0, q.z); groep.add(houder);
    return { houder, figuur, ring, band, golf, lading, golfT: -9, onder: q.uit || q.weg > 0, stoot: 0, geraakt: 0, geplonsd: false };
  }
  let kruimel = 0, gejuicht = false;

  return {
    zet(staat) {
      const t = klok.tijd.value, voorbij = staat.t > 0 && klaar(staat);
      plateau.krimp(staat.straal); plateau.groep.rotation.y = -staat.hoek; water.userData.oevers[0].z = staat.straal - 0.1;
      if (staat.t > 8 && !voorbij && t > kruimel) {           // de rand brokkelt af zolang het plateau krimpt
        kruimel = t + 0.28; const a = Math.random() * 2 * PI, x = cos(a) * staat.straal, z = sin(a) * staat.straal;
        fx.spuit('druppel', x, -0.1, z, { n: 3, kleur: ['#b8a67f', '#8a7d68'], snel: 0.8, omhoog: 1, val: 9, duur: 0.6, maat: 0.16 });
        fx.spuit('ring', x * 1.05, WATER + 0.06, z * 1.05, { n: 1, snel: 0, omhoog: 0, val: 0, duur: 1, maat: 0.9, spreid: 0 });
      }
      staat.spelers.forEach((q, i) => {
        if (!poppen.has(q.id)) poppen.set(q.id, nieuwePop(q));
        const p = poppen.get(q.id), h = p.houder, onder = q.uit || q.weg > 0, sinds = onder ? staat.t - q.viel : 0, dobber = q.uit && (sinds > 1.1 || voorbij);
        if (!onder && p.onder) { p.geplonsd = false; h.position.set(q.x, 0, q.z); fx.sterren(q.x, 0.9, q.z, '#9ff5e6'); }
        if (dobber) {
          const [x, z] = BANDPLEK[i];
          h.position.set(x, WATER - 0.42 + sin(t * 1.7 + i) * 0.06, z); h.rotation.set(sin(t * 1.3 + i) * 0.05, atan2(-x, -z), 0); stand(p.figuur, 'baal');
        } else if (onder) {
          h.position.y = Math.max(-2.6, -sinds * sinds * 12); stand(p.figuur, 'val');
          if (!p.geplonsd && h.position.y < WATER + 0.25) { p.geplonsd = true; fx.plons(h.position.x, WATER, h.position.z); }
        } else {
          h.position.set(h.position.x + (q.x - h.position.x) * 0.5, 0, h.position.z + (q.z - h.position.z) * 0.5); h.rotation.set(0, atan2(cos(q.kijk), sin(q.kijk)), 0);
          if (q.stoot > p.stoot) { p.golfT = t; fx.stof(q.x - cos(q.kijk) * 0.5, 0, q.z - sin(q.kijk) * 0.5); }
          if (q.geraakt > p.geraakt) fx.sterren(q.x, 1, q.z);
          stand(p.figuur, voorbij ? 'juich' : q.geraakt > 0 ? 'val' : q.stoot > 0 ? 'duw' : '');
        }
        const g = (t - p.golfT) / 0.4; p.golf.visible = g < 1 && !onder;
        if (p.golf.visible) { const m = 0.5 + (BEREIK - 0.5) * (1 - (1 - g) ** 2); p.golf.scale.set(m, 1.6 * (1 - g * g) + 0.05, m); }
        p.lading.visible = !onder; p.lading.count = q.wacht > 0 ? floor(12 * (1 - q.wacht / WACHT)) : 12;
        p.onder = onder; p.stoot = q.stoot; p.geraakt = q.geraakt; p.ring.visible = !onder; p.band.visible = dobber; p.figuur.visible = !onder || dobber || sinds < 0.5;
      });
      if (voorbij && !gejuicht) { gejuicht = true; for (const q of staat.spelers) if (!q.uit) fx.confetti(q.x, 1.4, q.z); }
      // omgeving: op de gedeelde klok, dus ook tijdens de uitlegkaart
      boeiPlek.forEach(([x, , z], i) => zetPlek(boeien, i, x, WATER + 0.08 + sin(t * 1.9 + i * 1.3) * 0.08, z, sin(t * 1.3 + i) * 0.16, i, sin(t * 1.6 + i * 2) * 0.16));
      for (let i = 0; i < 4; i++) { const a = t * (0.16 + i * 0.03) + i * 1.9, q = 8 + i * 1.3; zetPlek(meeuwen, i, cos(a) * q, 3.4 + sin(t * 0.7 + i) * 0.3, -6 + sin(a) * 4, 0, -a, 0.3); }
      boot.position.y = WATER + sin(t * 1.2) * 0.06; boot.rotation.set(sin(t * 0.9) * 0.05, -0.9 + sin(t * 0.3) * 0.08, sin(t * 1.4) * 0.07);
    },
    weg() { thema.weg(); ruimOp(groep); poppen.clear(); },
  };
}
