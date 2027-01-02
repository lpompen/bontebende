// Sjoelbaan: houd de knop vast voor kracht, laat los en schuif je schijf naar de roos. Iedereen tegelijk; schijven van
// anderen mag je wegtikken. Aan het eind telt elke schijf de punten van de ring waarin hij ligt.
import { Bouwer, glad, klem, klok, maakEffecten, maakPubliek, mix, spelerRing, stand, strooi, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = { id: 'sjoelbaan', titel: 'Sjoelbaan', uitleg: 'Houd de knop vast, laat los en schuif in de roos. Tik gerust een ander weg!', duurSec: 45 };

const { sin, cos, atan2, hypot, min, max, abs, PI, sqrt } = Math;

export const ROOS = Object.freeze([0, -3]);
const RZ = ROOS[1];
export const STRAAL = 6.8;                        // elke startplek ligt even ver van de roos
export const RINGEN = Object.freeze([[0.7, 5], [1.5, 3], [2.5, 1]]);
const HOEKEN = { 2: [-24, 24], 3: [-32, 0, 32], 4: [-36, -12, 12, 36] };
export const plekken = (n) => HOEKEN[n].map((g) => [STRAAL * sin(g * PI / 180), RZ + STRAAL * cos(g * PI / 180)]);
// Het bord: achter de roos een halve cirkel (voor iedereen even ver doorschieten), ervoor loopt het wijder uit.
export const RAND = 3.2, VOOR = 5, SCHUIN = 0.4;
export const opBord = (x, z) => (z < RZ ? hypot(x, z - RZ) <= RAND : abs(x) <= RAND + (z - RZ) * SCHUIN && z <= VOOR);

export const R = 0.38, OP = 1.2;                   // OP: seconden van lege naar volle meter
// Schijven per speler: altijd zo dat je even vaak vanaf elke startplek schuift (met twee zijn de plekken elkaars spiegelbeeld).
export const VOORRAAD = Object.freeze({ 2: 5, 3: 6, 4: 4 });
export const DMIN = 1.8, DMAX = 11.5, WRIJF = 4, KLETS = 0.85, HOEKMAX = 0.4;
const DRAAI = 0.7, BEURT = 7, PAUZE = 1.1, WISSEL = 0.6, TIJD = 37, UITGLIJ = 3.5;
// In deze volgorde schuift iedereen door (nummers van plekken()). Met vier om en om buiten en binnen: zo maakt het
// niet uit op welke plek je begint (gemeten).
const DOORSCHUIF = { 2: [0, 1], 3: [0, 1, 2], 4: [0, 1, 3, 2] };

export const meter = (t) => { const u = (t / OP) % 2; return u <= 1 ? u : 2 - u; };
export const snelheid = (kracht) => sqrt(2 * WRIJF * mix(DMIN, DMAX, kracht));
export const punten = (x, z) => RINGEN.find(([r]) => hypot(x - ROOS[0], z - RZ) <= r)?.[1] ?? 0;
const basis = ([x, z]) => atan2(ROOS[0] - x, z - RZ);            // richting 0 = recht op de roos

const nieuwPlan = (n) => ({ denk: (1.8 + Math.random() * 3.4) * 4 / VOORRAAD[n], dh: (Math.random() - 0.5) * 0.13, dd: (Math.random() - 0.5) * 2, jaag: Math.random() < 0.3 });

// Iedereen schuift tegelijk één schijf; daarna schuift iedereen een startplek door.
function nieuweBeurt(staat) {
  const n = staat.spelers.length, p = plekken(n);
  staat.beurt += 1;
  staat.beurtT = 0;
  staat.rustT = 0;
  staat.spelers.forEach((s, i) => {
    const spot = DOORSCHUIF[n][(i + staat.begin + staat.beurt) % n];
    Object.assign(s, { px: p[spot][0], pz: p[spot][1], hoek: 0, lading: -1, klaarT: 0, gegooid: s.over === 0, plan: nieuwPlan(n) });
  });
}

export function start(spelers) {
  const n = spelers.length;
  const staat = {
    t: 0, fase: 'schuif', faseT: 0, tekst: '', schijven: [], volg: [], geteld: 0, klap: { n: 0, x: 0, z: 0 },
    beurt: -1, beurtT: 0, rustT: 0, wissel: 0, begin: Math.floor(Math.random() * n),
    spelers: spelers.map((s) => ({ ...s, score: 0, over: VOORRAAD[n] })),
  };
  nieuweBeurt(staat);
  return staat;
}

function schuif(staat, s, i) {
  const f = basis([s.px, s.pz]) + s.hoek, v = snelheid(meter(s.lading));
  staat.schijven.push({ i, x: s.px, z: s.pz, vx: sin(f) * v, vz: -cos(f) * v, p: 0, weg: 0 });
  Object.assign(s, { over: s.over - 1, lading: -1, gegooid: true });
}

const rolt = (d) => !d.weg && (d.vx !== 0 || d.vz !== 0);

// Eerst alle botsingen verzamelen, dan pas toepassen: de volgorde in de lijst doet er niet toe.
function natuur(staat, dt) {
  const ligt = staat.schijven.filter((d) => !d.weg);
  for (let stap_ = 0; stap_ < 3; stap_++) {
    const h = dt / 3;
    for (const d of ligt) { d.x += d.vx * h; d.z += d.vz * h; }
    const duw = ligt.map(() => [0, 0, 0, 0]);
    for (let a = 0; a < ligt.length; a++) for (let b = a + 1; b < ligt.length; b++) {
      const p = ligt[a], q = ligt[b], dx = q.x - p.x, dz = q.z - p.z, d = hypot(dx, dz);
      if (d >= 2 * R) continue;
      const nx = d ? dx / d : 1, nz = d ? dz / d : 0, los = (2 * R - d) / 2, vn = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz;
      duw[a][2] -= nx * los; duw[a][3] -= nz * los; duw[b][2] += nx * los; duw[b][3] += nz * los;
      if (vn <= 0) continue;
      const j = vn * (1 + KLETS) / 2;
      duw[a][0] -= nx * j; duw[a][1] -= nz * j; duw[b][0] += nx * j; duw[b][1] += nz * j;
      if (vn > 0.8) staat.klap = { n: staat.klap.n + 1, x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
    }
    ligt.forEach((d, k) => {
      d.vx += duw[k][0]; d.vz += duw[k][1]; d.x += duw[k][2]; d.z += duw[k][3];
      const v = hypot(d.vx, d.vz), over = v - WRIJF * h;
      if (over > 0.05) { d.vx *= over / v; d.vz *= over / v; } else d.vx = d.vz = 0;
    });
  }
  for (const d of ligt) {
    if (!opBord(d.x, d.z)) Object.assign(d, { weg: staat.t, vx: 0, vz: 0, p: 0 });
    else if (d.vx === 0 && d.vz === 0) d.p = punten(d.x, d.z);   // telt zoals hij nu ligt, zodra hij stil is
  }
}

const naarFase = (staat, fase, tekst) => Object.assign(staat, { fase, faseT: 0, tekst });

export function stap(staat, invoer, dt) {
  staat.t += dt;
  staat.faseT += dt;
  staat.wissel = max(0, staat.wissel - dt);
  if (staat.fase === 'schuif' && staat.wissel === 0) {
    staat.beurtT += dt;
    staat.spelers.forEach((s, i) => {
      const { x, actie } = invoer[s.id];
      s.hoek = klem(s.hoek + klem(x, -1, 1) * DRAAI * dt, -HOEKMAX, HOEKMAX);
      if (s.gegooid) return;
      s.klaarT += dt;
      if (actie && staat.beurtT < BEURT) s.lading = s.lading < 0 ? 0 : s.lading + dt;
      else if (s.lading >= 0.1) schuif(staat, s, i);   // ook als de beurt om is
      else s.lading = -1;                          // per ongeluk even aangeraakt: geen schijf kwijt
    });
  }
  natuur(staat, dt);
  for (const s of staat.spelers) s.score = 0;
  for (const d of staat.schijven) staat.spelers[d.i].score += d.p;

  const stil = !staat.schijven.some(rolt);
  const om = staat.beurtT >= BEURT || staat.spelers.every((s) => s.gegooid);
  const laatste = staat.beurt + 1 >= VOORRAAD[staat.spelers.length];
  if (om) staat.rustT += dt;
  if (staat.fase === 'schuif' && (staat.t >= TIJD || (om && stil && laatste))) {
    for (const s of staat.spelers) s.lading = -1;
    naarFase(staat, 'uit', staat.t >= TIJD ? 'Tijd!' : '');
  } else if (staat.fase === 'schuif' && !laatste && om && staat.rustT >= PAUZE) {   // wat nog glijdt, glijdt gewoon door
    nieuweBeurt(staat);
    staat.wissel = WISSEL;
    staat.tekst = 'Doorschuiven!';
  } else if (staat.fase === 'schuif' && staat.wissel === 0) {
    staat.tekst = '';
  } else if (staat.fase === 'uit' && ((stil && staat.faseT > 0.4) || staat.faseT > UITGLIJ)) {
    for (const d of staat.schijven) if (!d.weg) { d.vx = d.vz = 0; d.p = punten(d.x, d.z); }
    staat.volg = staat.schijven.map((d, k) => [d.p + Math.random() * 0.5, k]).filter(([p]) => p >= 1).sort((a, b) => a[0] - b[0]).map(([, k]) => k);
    naarFase(staat, 'tel', 'Tellen!');
  } else if (staat.fase === 'tel') {
    const n = staat.volg.length, elk = min(0.45, 3.2 / max(1, n));
    staat.geteld = min(n, Math.floor(staat.faseT / elk));
    if (staat.geteld === n && staat.faseT > n * elk + 0.2) {
      const top = max(...staat.spelers.map((s) => s.score)), w = staat.spelers.filter((s) => s.score === top);
      staat.tekst = w.length === 1 ? `${w[0].naam} wint met ${top}!` : `Gelijk met ${top}!`;
    }
  }
  return staat;
}

const telDuur = (staat) => staat.volg.length * min(0.45, 3.2 / max(1, staat.volg.length)) + 1.5;
export const klaar = (staat) => staat.t >= meta.duurSec || (staat.fase === 'tel' && staat.faseT >= telDuur(staat));

export function rangorde(staat) {
  const scores = [...new Set(staat.spelers.map((s) => s.score))].sort((a, b) => b - a);
  return scores.map((n) => staat.spelers.filter((s) => s.score === n).map((s) => s.id));
}

export function bot(staat, spelerId) {
  const s = staat.spelers.find((p) => p.id === spelerId), ik = staat.spelers.indexOf(s);
  if (staat.fase !== 'schuif' || staat.wissel > 0 || s.gegooid) return { x: 0, y: 0, actie: false };
  let doel = ROOS, door = 0;
  if (s.plan.jaag) {                              // de beste schijf van wie voorstaat wegtikken
    const voor = staat.spelers.filter((p) => p !== s && p.score > s.score).sort((a, b) => b.score - a.score)[0];
    const schijf = voor && staat.schijven.filter((d) => staat.spelers[d.i] === voor && d.p >= 3 && d.i !== ik).sort((a, b) => b.p - a.p)[0];
    if (schijf) { doel = [schijf.x, schijf.z]; door = 1; }
  }
  const dx = doel[0] - s.px, dz = doel[1] - s.pz;
  const wilHoek = klem(atan2(dx, -dz) - basis([s.px, s.pz]) + s.plan.dh, -HOEKMAX, HOEKMAX), fout = wilHoek - s.hoek;
  const kracht = klem((hypot(dx, dz) + door + s.plan.dd - DMIN) / (DMAX - DMIN), 0.12, 0.95);
  const actie = s.lading >= 0 ? s.lading < kracht * OP : s.klaarT >= s.plan.denk && abs(fout) < 0.04;
  return { x: klem(fout / 0.12, -1, 1), y: 0, actie };
}

// ---------------------------------------------------------------- beeld: een reuzensjoelbord op een speelzolder
const THEMA = {
  zenit: '#1b2348', midden: '#3d3f74', kim: '#b0716a', zon: [-7, 13, 7], zonKleur: '#ffe0b0', zonKracht: 2.7, gloed: [0.35, 0.4, -1], gloedKleur: '#cfe0ff', maan: true,
  hemel: '#fff0dc', bodem: '#6b4a3e', vulKracht: 0.75, rand: '#9fb8ff', randKracht: 1.1, mist: [32, 90], mistKleur: '#5b425c', wolk: 0, sterren: 0.6, schaduw: 13,
};
const VLOER = -1.5, HOOGTE = 0.2;                 // HOOGTE: dikte van een schijf
// Zeven streepjes per cijfer: boven, rechtsboven, rechtsonder, onder, linksonder, linksboven, midden.
const CIJFER = { 1: [1, 2], 3: [0, 1, 2, 3, 6], 5: [0, 5, 6, 2, 3] };
const STREEP = [[0, -0.5, 1], [0.25, -0.25, 0], [0.25, 0.25, 0], [0, 0.5, 1], [-0.25, 0.25, 0], [-0.25, -0.25, 0], [0, 0, 1]];
function cijfer(THREE, b, n, [x, y, z], s, o) {
  for (const k of CIJFER[n]) {
    const [a, c, plat] = STREEP[k];
    b.voeg(new THREE.BoxGeometry(plat ? 0.62 * s : 0.15 * s, 0.04, plat ? 0.15 * s : 0.56 * s), { pos: [x + a * s, y, z + c * s], ...o });
  }
}

// Het teken van een speler: rondje, driehoek, vierkant of kruis. Zo zie je ook zonder kleur van wie iets is.
function teken(THREE, b, i, y, s, o) {
  const v = vormen(THREE);
  if (i === 0) b.voeg(v.ring(0.17 * s, 0.05 * s, 20, 6), { pos: [0, y, 0], rot: [PI / 2, 0, 0], ...o });
  else if (i === 1) b.voeg(v.staaf(0.24 * s, 0.24 * s, 0.06, 3), { pos: [0, y, 0], rot: [0, PI, 0], ...o });
  else if (i === 2) b.voeg(v.blok(0.32 * s, 0.06, 0.32 * s, 0.02, 1), { pos: [0, y, 0], ...o });
  else for (const r of [PI / 4, -PI / 4]) b.voeg(v.blok(0.47 * s, 0.06, 0.12 * s, 0.02, 1), { pos: [0, y, 0], rot: [0, r, 0], ...o });
}

function schijfGeo(THREE, i, kleur) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.draai([[0, 0], [R - 0.04, 0], [R, 0.05], [R, HOOGTE - 0.05], [R - 0.05, HOOGTE], [R - 0.1, HOOGTE - 0.04], [0, HOOGTE - 0.04]], 28), { laag: 'vezel', maat: 0.5, relief: 0.4, kleur, ruw: 0.3, gloei: 0.12 });
  teken(THREE, b, i, HOOGTE - 0.015, 1.15, { kleur: '#fffaf0', ruw: 0.4, gloei: 0.25 });
  return b.geo();
}

const omtrek = () => {                            // de rand van het bord, met de klok mee vanaf linksachter
  const p = [];
  for (let i = 0; i <= 30; i++) { const a = PI + i / 30 * PI; p.push([cos(a) * RAND, RZ + sin(a) * RAND]); }
  const breed = RAND + (VOOR - RZ) * SCHUIN;
  p.push([breed, VOOR], [-breed, VOOR]);
  return p;
};

function bouwBord(THREE, b) {
  const v = vormen(THREE), rand = omtrek(), breed = (z) => (z < RZ ? sqrt(max(0, RAND * RAND - (z - RZ) ** 2)) : RAND + (z - RZ) * SCHUIN);
  const achter = RZ - RAND;
  // speelvlak in planken en de zijkant van het bord
  b.voeg(v.rooster(44, 12, (u, w) => { const z = mix(VOOR, achter, u); return [(w * 2 - 1) * breed(z), 0, z]; }), { laag: 'hout', maat: 3.2, relief: 0.25, kleur: '#f2cf94', kleur2: '#dba964', ruw: 0.35 });
  const ring = [...rand, rand[0]];
  for (let i = 0; i + 1 < ring.length; i++) {
    const [x0, z0] = ring[i], [x1, z1] = ring[i + 1], l = hypot(x1 - x0, z1 - z0), ry = -atan2(z1 - z0, x1 - x0);
    b.voeg(v.blok(l + 0.14, 0.55, 0.24, 0.08, 1), { pos: [(x0 + x1) / 2, -0.28, (z0 + z1) / 2], rot: [0, ry, 0], laag: 'hout', maat: 1.4, kleur: '#9c5f35', kleur2: '#6d3c1f', ruw: 0.5 });
    if (l > 1) for (let k = 0.6; k < l; k += 1.3) b.voeg(v.bol(0.07, 8, 5), { pos: [mix(x0, x1, k / l), 0.01, mix(z0, z1, k / l)], schaal: [1, 0.6, 1], kleur: '#f0bc4c', metaal: 0.8, ruw: 0.3 });
  }
  for (const [x, z] of [[-3.2, -3], [3.2, -3], [-5.5, 4.3], [5.5, 4.3]]) b.voeg(v.draai([[0.25, 0], [0.3, 0.25], [0.18, 0.6], [0.26, 1.1], [0.3, 1.2]], 14), { pos: [x, VLOER, z], laag: 'hout', uv: [1, 2], kleur: '#8a5230', ruw: 0.6 });
  // de roos: drie ringen met elk een eigen patroon en cijfer
  const vlak = (r0, r1, y, o) => b.voeg(v.rooster(1, 64, (u, w) => { const a = w * 2 * PI, r = mix(r0, r1, u); return [cos(a) * r, y, RZ + sin(a) * r]; }), o);
  vlak(1.5, 2.5, 0.006, { laag: 'tegels', maat: 0.7, relief: 0.1, kleur: '#7fc4c9', kleur2: '#9bd6d6', ruw: 0.4 });
  vlak(0.7, 1.5, 0.008, { laag: 'strepen', maat: 0.5, relief: 0.1, kleur: '#fff1d2', kleur2: '#f3d29a', ruw: 0.4 });
  vlak(0.001, 0.7, 0.01, { laag: 'stippen', maat: 0.42, relief: 0.1, kleur: '#e5574f', kleur2: '#f58a70', ruw: 0.4 });
  for (const r of [0.7, 1.5, 2.5]) b.voeg(v.ring(r, 0.035, 72, 5), { pos: [0, 0.01, RZ], rot: [PI / 2, 0, 0], schaal: [1, 1, 0.6], kleur: '#6d3c1f', ruw: 0.5 });
  const inkt = { kleur: '#4a2412', ruw: 0.6 };
  cijfer(THREE, b, 5, [0, 0.03, RZ], 0.7, { kleur: '#fffdf4', ruw: 0.5, gloei: 0.2 });
  for (const k of [-1, 1]) { cijfer(THREE, b, 3, [k * 1.1, 0.025, RZ], 0.55, inkt); cijfer(THREE, b, 1, [k * 2, 0.025, RZ], 0.55, inkt); }
  cijfer(THREE, b, 3, [0, 0.025, RZ - 1.1], 0.55, inkt); cijfer(THREE, b, 1, [0, 0.025, RZ - 2], 0.55, inkt);
}

function bouwZolder(THREE, b, l, r) {
  const v = vormen(THREE), KLEUR = ['#e5574f', '#ffc94d', '#4fb3bf', '#8a6fd1', '#6fbf6a'];
  b.voeg(v.rooster(6, 48, (u, w) => { const a = w * 2 * PI, k = 40 * u; return [cos(a) * k, VLOER, sin(a) * k]; }), { laag: 'hout', maat: 4, kleur: '#8f5c40', kleur2: '#5f3a28', ruw: 0.8 });
  for (const [x, m] of [[-10.5, -1], [10.5, 1]]) {   // vloerkleden
    b.voeg(v.rooster(1, 40, (u, w) => { const a = w * 2 * PI; return [x + cos(a) * 3.8 * u, VLOER + 0.03, m + sin(a) * 4.6 * u]; }), { laag: 'stof', maat: 0.9, kleur: m < 0 ? '#a8455a' : '#3f6f86', kleur2: m < 0 ? '#c9697a' : '#5b93a8', ruw: 1 });
    b.voeg(v.ring(4, 0.09, 56, 5), { pos: [x, VLOER + 0.05, m], rot: [PI / 2, 0, 0], schaal: [0.92, 1.12, 0.4], laag: 'stof', kleur: '#f1d9a4', ruw: 1 });
  }
  // schuine wand met balken en een rond raam met de maan erachter
  b.voeg(v.rooster(1, 1, (u, w) => [mix(-34, 34, w), mix(VLOER, 10, u), -17 - u * 3]), { laag: 'hout', maat: 5, kleur: '#7c5266', kleur2: '#5c3a50', ruw: 0.9 });
  for (let x = -24; x <= 24; x += 8) b.voeg(v.blok(0.8, 14, 0.8, 0.1, 1), { pos: [x, 4, -17.6], laag: 'hout', uv: [1, 5], kleur: '#6a4030', ruw: 0.8 });
  b.voeg(v.blok(56, 0.8, 0.9, 0.1, 1), { pos: [0, 1.4, -17], laag: 'hout', maat: 3, kleur: '#6a4030', ruw: 0.8 });
  b.voeg(new THREE.CircleGeometry(2.6, 32), { pos: [4, 4.4, -16.9], kleur: '#27407e', gloei: 0.6 }).voeg(new THREE.CircleGeometry(0.9, 24), { pos: [4.9, 5.1, -16.85], kleur: '#fff2c4', gloei: 1.2 });
  b.voeg(v.ring(2.65, 0.22, 40, 7), { pos: [4, 4.4, -16.8], kleur: '#e9c894', ruw: 0.6 }).voeg(v.blok(5.2, 0.18, 0.15, 0.04, 1), { pos: [4, 4.4, -16.75], kleur: '#e9c894' }).voeg(v.blok(0.18, 5.2, 0.15, 0.04, 1), { pos: [4, 4.4, -16.75], kleur: '#e9c894' });
  // boekenkasten
  for (const [x, z] of [[-9.5, -10.5], [10.5, -11]]) {
    for (const y of [0, 1.1, 2.2]) {
      b.voeg(v.blok(5, 0.16, 1.1, 0.04, 1), { pos: [x, VLOER + y + 0.08, z], laag: 'hout', maat: 1.5, kleur: '#a8683f', ruw: 0.7 });
      if (y < 2) for (let k = -2.2; k < 2.2;) { const d = 0.18 + r() * 0.22, h = 0.6 + r() * 0.35; b.voeg(v.blok(d, h, 0.8, 0.03, 1), { pos: [x + k + d / 2, VLOER + y + 0.16 + h / 2, z], rot: [0, 0, r() < 0.12 ? 0.18 : 0], laag: 'strepen', maat: 0.45, kleur: KLEUR[(r() * 5) | 0], kleur2: '#f4e4c1', ruw: 0.7 }); k += d + 0.03; }
    }
    for (const k of [-2.5, 2.5]) b.voeg(v.blok(0.16, 2.5, 1.15, 0.04, 1), { pos: [x + k, VLOER + 1.25, z], laag: 'hout', maat: 1.5, kleur: '#96582f' });
  }
  // dobbelstenen
  for (const [x, z, s, ry, k] of [[-7.6, -4.6, 1.5, 0.4, '#fff4e2'], [-8.9, -3.1, 1, -0.3, '#e5574f'], [8.2, -5.4, 1.7, -0.5, '#4fb3bf'], [9.4, 2.4, 1.1, 0.7, '#fff4e2']]) {
    const y = VLOER + s / 2, stip = k === '#fff4e2' ? '#2a2038' : '#fffdf4';
    b.voeg(v.blok(s, s, s, s * 0.16, 3), { pos: [x, y, z], rot: [0, ry, 0], kleur: k, ruw: 0.3 });
    for (const [a, c] of [[-1, -1], [0, 0], [1, 1], [-1, 1], [1, -1]]) { const px = a * s * 0.26, pz = c * s * 0.26; b.voeg(v.bol(s * 0.085, 10, 6), { pos: [x + px * cos(ry) + pz * sin(ry), y + s / 2, z - px * sin(ry) + pz * cos(ry)], schaal: [1, 0.25, 1], kleur: stip, ruw: 0.4 }); }
  }
  // blokkentorens
  for (const [x, z, n] of [[-12.5, -6.5, 3], [13, -6, 2], [-9, 3.4, 2], [12, -1.5, 3], [-5.5, -9.5, 2]]) for (let i = 0; i < n; i++) {
    const s = 1.1 - i * 0.12, ry = r() * 0.8;
    b.voeg(v.blok(s, s, s, 0.08, 1), { pos: [x, VLOER + 0.5 + i * 1.02, z], rot: [0, ry, 0], laag: 'hout', maat: 1, kleur: KLEUR[(i + n) % 5], ruw: 0.5 });
    b.voeg(v.ring(s * 0.25, 0.07, 3 + ((i + n) % 3), 5), { pos: [x + sin(ry) * s * 0.5, VLOER + 0.5 + i * 1.02, z + cos(ry) * s * 0.5], rot: [0, ry, 0], kleur: '#fff4e2' });
  }
  // schemerlampen
  for (const [x, z] of [[-6.8, -7.4], [6.9, -8]]) {
    b.voeg(v.draai([[0.9, 0], [0.8, 0.2], [0.2, 0.35], [0.14, 2.2], [0.14, 2.4]], 18), { pos: [x, VLOER, z], kleur: '#d9a544', metaal: 0.7, ruw: 0.35 });
    b.voeg(v.draai([[1.25, 2.2], [0.65, 3.3], [0.6, 3.3]], 24), { pos: [x, VLOER, z], laag: 'strepen', uv: [12, 1, true], kleur: '#ffd58a', kleur2: '#ffb45c', gloei: 0.75, ruw: 0.9 });
    b.voeg(v.bol(0.35, 12, 8), { pos: [x, VLOER + 2.35, z], kleur: '#fff3c4', gloei: 1.8 });
  }
  // rails voor het treintje, en een slinger
  for (const s of [-0.22, 0.22]) b.voeg(v.ring(1, 0.035, 90, 5), { pos: [0, VLOER + 0.08, -8.6], rot: [PI / 2, 0, 0], schaal: [4.2 + s, 1.5 + s, 1], kleur: '#9aa2b4', metaal: 0.8, ruw: 0.35 });
  for (let i = 0; i < 36; i++) { const a = i / 36 * 2 * PI; b.voeg(v.blok(0.16, 0.06, 0.75, 0.02, 1), { pos: [cos(a) * 4.2, VLOER + 0.03, -8.6 + sin(a) * 1.5], rot: [0, atan2(-cos(a) * 1.5, -sin(a) * 4.2), 0], laag: 'hout', kleur: '#7a4a2c' }); }
  for (let i = 0; i < 28; i++) { const u = i / 27, x = mix(-16, 16, u), y = 4.4 - sin((u * 4 % 1) * PI) * 0.9; l.voeg(v.rooster(2, 2, (a, c) => [(c - 0.5) * 0.7 * (1 - a), -a * 0.8, 0]), { pos: [x, y, -14.5], laag: 'strepen', maat: 0.5, kleur: KLEUR[i % 5], kleur2: '#fff1d6', wind: (q) => -q.y * 0.2 }); b.voeg(v.bol(0.11, 7, 5), { pos: [x + 0.55, y, -14.5], kleur: '#ffe3a0', gloei: 1.4 }); }
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(47), o = new THREE.Object3D();
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE), fx = maakEffecten(THREE, 420);
  bouwBord(THREE, b); bouwZolder(THREE, b, l, r);
  groep.add(b.mesh(), l.mesh({ dubbel: true, schaduw: false }), fx.mesh);
  groep.add(maakPubliek(THREE, [[-10.5, -10.5, 1.4], [-8.6, -10.5, 1.4], [9.6, -11, 1.4], [11.5, -11, 1.4], [-7.6, -4.6, 1.5], [8.2, -5.4, 1.7], [-12.5, -6.5, 3], [12, -1.5, 3]].map(([x, z, h]) => [x, VLOER + h, z, 1.1, atan2(-x, 2 - z)])));
  // knikkers op de vloer en een treintje dat rondjes rijdt
  const knikker = new Bouwer(THREE).voeg(v.bol(0.22, 10, 8), { laag: 'strepen', maat: 0.3, kleur: '#ffffff', kleur2: '#d6ecff', ruw: 0.05, metaal: 0.2 }).geo();
  groep.add(strooi(THREE, knikker, Array.from({ length: 34 }, (_, i) => { const k = i % 2 ? 1 : -1; return [k * (7 + r() * 5), VLOER + 0.22, -2 + r() * 8, 0.6 + r() * 0.8, r() * 6, ['#ff6f7d', '#5fd0e0', '#ffd35c', '#a98cff', '#7bd88f'][i % 5]]; })));
  const wg = new Bouwer(THREE);
  wg.voeg(v.blok(0.9, 0.35, 0.6, 0.08, 1), { pos: [0, 0.35, 0], kleur: '#ffffff', ruw: 0.35 }).voeg(v.blok(0.45, 0.4, 0.55, 0.06, 1), { pos: [-0.2, 0.7, 0], kleur: '#ffffff', ruw: 0.35 }).voeg(v.staaf(0.13, 0.17, 0.35, 10), { pos: [0.25, 0.68, 0], kleur: '#2d2a3a' });
  for (const x of [-0.3, 0.3]) for (const z of [-0.3, 0.3]) wg.voeg(v.staaf(0.18, 0.18, 0.1, 12), { pos: [x, 0.18, z], rot: [PI / 2, 0, 0], kleur: '#3a2a30', ruw: 0.5 });
  const trein = strooi(THREE, wg.geo(), ['#e5574f', '#4fb3bf', '#ffc94d', '#8a6fd1'].map((k) => [0, VLOER, -8.6, 1, 0, k]));
  groep.add(trein);

  const plek = (m, i, x, y, z, s = 1, ry = 0, rx = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.instanceMatrix.needsUpdate = true; };
  // tellen: een zwevend cijfer en een lichtring per getelde schijf
  const nul = () => Array.from({ length: 20 }, () => [0, -9, 0, 0]);
  const getal = Object.fromEntries([1, 3, 5].map((n) => { const g = new Bouwer(THREE); cijfer(THREE, g, n, [0, 0, 0], 0.9, { kleur: '#fff6b0', gloei: 1.4, schaal: [1, 3, 1] }); const m = strooi(THREE, g.geo(), nul(), { schaduw: false, ontvang: false }); groep.add(m); return [n, m]; }));
  const licht = strooi(THREE, new Bouwer(THREE).voeg(v.ring(R + 0.08, 0.05, 30, 6), { rot: [PI / 2, 0, 0], kleur: '#ffe45c', gloei: 1.5 }).geo(), nul(), { schaduw: false });
  groep.add(licht);

  const poppen = [];
  function nieuwePop(s, i, n) {
    const kleur = figuurInfo(s.figuur).kleur, figuur = maakFiguur(s.figuur, THREE), ring = spelerRing(THREE, kleur, 0.55);
    const houder = new THREE.Group(); houder.add(figuur, ring); houder.position.set(s.px - 0.8, 0, s.pz + 0.1);
    figuur.scale.setScalar(0.8);
    const schijven = strooi(THREE, schijfGeo(THREE, i, kleur), Array.from({ length: VOORRAAD[n] }, () => [0, -9, 0, 0]));
    // meter: een balk op het bord met een verhoogd gouden doelvak (pijlpunten) waarin je in de roos komt
    const LANG = 2.1, op = (k) => -k * LANG, q = (d) => (d - DMIN) / (DMAX - DMIN);
    const m = new Bouwer(THREE);
    m.voeg(v.blok(0.24, 0.08, LANG + 0.14, 0.03, 1), { pos: [0, 0.03, -LANG / 2], kleur: '#3a2430', ruw: 0.6 });
    for (const [marge, breed, k] of [[1.5, 0.28, '#d89a2c'], [0.7, 0.34, '#ffe45c']]) m.voeg(v.blok(breed, 0.09, (q(STRAAL + marge) - q(STRAAL - marge)) * LANG, 0.02, 1), { pos: [0, 0.035 + (marge < 1 ? 0.01 : 0), op(q(STRAAL))], kleur: k, ruw: 0.4, gloei: marge < 1 ? 0.5 : 0.2 });
    for (const k of [-1, 1]) m.voeg(v.kegel(0.14, 0.24, 3), { pos: [k * 0.27, 0.08, op(q(STRAAL))], rot: [0, 0, k * PI / 2], kleur: '#fff6b0', gloei: 0.7 });
    const balk = m.mesh({ schaduw: false });
    const vul = new Bouwer(THREE).voeg(v.blok(0.14, 0.07, 1, 0.02, 1), { pos: [0, 0, -0.5], kleur, gloei: 0.5 }).mesh({ schaduw: false });
    const wijzer = new Bouwer(THREE).voeg(v.blok(0.42, 0.14, 0.1, 0.04, 1), { kleur: '#ffffff', gloei: 0.8 }).mesh({ schaduw: false });
    const meterG = new THREE.Group(); meterG.add(balk, vul, wijzer);
    // richtlijn van pijlpunten, met het teken van de speler
    const rl = new Bouwer(THREE);
    for (let k = 0; k < 5; k++) for (const m2 of [-1, 1]) rl.voeg(v.blok(0.24, 0.03, 0.07, 0.015, 1), { pos: [m2 * 0.08, 0.04, -0.75 - k * 0.38], rot: [0, m2 * 0.7, 0], kleur, gloei: 0.6 });
    const richt = rl.mesh({ schaduw: false });
    groep.add(houder, schijven, meterG, richt);
    return { houder, figuur, schijven, vul, wijzer, richt, LANG, meterG, x: s.px, z: s.pz, score: 0, sip: -9 };
  }

  let klap = null, geteld = 0, vallend = new Set(), gejuicht = false, stofje = 0;
  return {
    zet(staat) {
      const k = klok.tijd.value, voorbij = staat.fase === 'tel' && staat.faseT >= telDuur(staat) - 1.3;
      staat.spelers.forEach((s, i) => {
        poppen[i] ??= nieuwePop(s, i, staat.spelers.length);
        const p = poppen[i], eigen = staat.schijven.filter((d) => d.i === i), laadt = s.lading >= 0, totaal = VOORRAAD[staat.spelers.length];
        p.x += (s.px - p.x) * 0.15; p.z += (s.pz - p.z) * 0.15;
        p.houder.position.set(p.x - 0.8, 0, p.z + 0.1); p.houder.rotation.y = atan2(ROOS[0] - p.x, RZ - p.z);
        p.meterG.position.set(p.x + 0.6, 0, p.z + 0.4); p.richt.position.set(p.x, 0, p.z);
        // schijven: eerst de geschoven, dan die in de hand, de rest op het stapeltje
        let n = 0;
        for (const d of eigen) {
          const u = d.weg ? min(1, (staat.t - d.weg) / 0.5) : 0;
          plek(p.schijven, n++, d.x, 0.015 - u * u * 1.4, d.z, d.weg && u >= 1 ? 0 : 1, 0, u * 2.5);
        }
        const hand = s.over > 0 && !s.gegooid && staat.fase === 'schuif';
        if (hand) plek(p.schijven, n++, p.x, 0.015 + (laadt ? 0.03 * sin(k * 30) : 0), p.z);
        for (let j = 0; n < totaal; j++) plek(p.schijven, n++, p.x - 0.05, 0.015 + j * HOOGTE * 0.7, min(VOOR - 0.35, p.z + 0.85), 0.7);
        const m = meter(max(0, s.lading));
        p.meterG.visible = staat.fase === 'schuif' && s.over > 0;
        p.vul.visible = p.wijzer.visible = laadt;
        p.vul.scale.z = max(0.01, m * p.LANG); p.vul.position.y = 0.13; p.wijzer.position.set(0, 0.16, -m * p.LANG);
        p.richt.visible = hand; p.richt.rotation.y = -(basis([s.px, s.pz]) + s.hoek);
        if (s.score < p.score) p.sip = k;
        p.score = s.score;
        const top = max(...staat.spelers.map((q) => q.score));
        stand(p.figuur, voorbij ? (s.score === top ? 'juich' : 'baal') : k - p.sip < 1.5 ? 'baal' : laadt ? 'duw' : '');
      });

      for (const [j, d] of staat.schijven.entries()) if (d.weg && !vallend.has(j)) { vallend.add(j); fx.stof(d.x, 0, d.z); }
      if (klap !== null && staat.klap.n > klap) { fx.vonken(staat.klap.x, 0.25, staat.klap.z, ['#fff3c4', '#ffd23f']); fx.stof(staat.klap.x, 0, staat.klap.z); }
      klap = staat.klap.n;

      const teller = { 1: 0, 3: 0, 5: 0 };
      for (let j = 0; j < 20; j++) {
        const d = j < staat.geteld ? staat.schijven[staat.volg[j]] : null;
        if (d) {
          plek(licht, j, d.x, 0.06, d.z, 1 + 0.08 * sin(k * 6 + j));
          plek(getal[d.p], teller[d.p]++, d.x, 0.95 + 0.06 * sin(k * 4 + j), d.z, 1, 0, PI / 4);
          if (j >= geteld) fx.sterren(d.x, 0.5, d.z);
        } else plek(licht, j, 0, -9, 0, 0);
      }
      for (const n of [1, 3, 5]) for (let j = teller[n]; j < 20; j++) plek(getal[n], j, 0, -9, 0, 0);
      geteld = staat.geteld;
      if (voorbij && !gejuicht) { gejuicht = true; const top = max(...staat.spelers.map((s) => s.score)); for (const s of staat.spelers) if (s.score === top) fx.confetti(s.px - 0.8, 1.4, s.pz); }

      // omgeving op de gedeelde klok
      for (let j = 0; j < 4; j++) { const a = k * 0.35 - j * 0.28, x = cos(a) * 4.2, z = -8.6 + sin(a) * 1.5; plek(trein, j, x, VLOER + 0.1, z, j ? 0.9 : 1.05, atan2(-cos(a) * 1.5, -sin(a) * 4.2)); }
      if (k > stofje) { stofje = k + 0.45; fx.spuit('ster', (Math.random() - 0.5) * 20, 1 + Math.random() * 2, -6 - Math.random() * 5, { n: 1, kleur: '#ffe9b0', snel: 0.2, omhoog: 0.15, val: 0, duur: 3, maat: 0.14 }); }
    },
    weg() { thema.weg(); ruimOp(groep); poppen.length = 0; },
  };
}
