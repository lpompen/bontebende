// Balkspringen: spring over de lage balken en blijf staan onder de hoge; wie geraakt wordt ligt eruit.
import { Bouwer, glad, graspol, klem, klok, bloem, maakEffecten, maakGrond, maakHorizon, maakPubliek, mix, ruis, spelerRing, stand, strooi, stukken, toeval, vormen, zetThema } from '../bouw.js';
import { maakFiguur, figuurInfo, ruimOp } from '../figuren.js';

export const meta = Object.freeze({ id: 'balkspringen', titel: 'Balkspringen', uitleg: 'Spring over de rode balken en blijf staan onder de blauwe.', duurSec: 45 });

const RONDJE = Math.PI * 2, R = 3.6, ZWAARTE = 18, SPRONG = 6.5;
const AANLOOP = 5.5;      // zo lang komt de eerste balk op gang; hij is na ruim 3 s bij de eerste speler
const RAAK = 0.55;        // zo hoog moeten je voeten zijn als een lage balk langskomt
const RAAK_HOOG = 0.3;    // en zo laag als de hoge balk langskomt
const SCHUIF = 1.6;       // zo lang schuift een nieuwe balk uit; zolang raakt hij niemand
const RUSTIG = 15;        // tot hier één rode balk
const PIJN = 1.5;         // zo lang na een misser kost de volgende niets
const TEKST = Object.freeze({
  dubbel: 'Twee achter elkaar!', hoog: 'Blauw: blijf staan!', andersom: 'Andersom!', tempo: 'Wisselend tempo!',
  traag: 'Even langzaam!', adem: 'Even uitblazen!', alles: 'Alles door elkaar!',
});

/**
 * Per potje getrokken: vier onderdelen in willekeurige volgorde, ergens ertussen een korte rustpauze, dan alles samen.
 * Een balk staat op kant * hoek + los; kant -1 draait de andere kant op. Een hoge balk draait altijd mee met alle
 * lage balken van dat moment: dan krijgt elke plek dezelfde volgorde.
 * `spiegel` verschuift een balk die tegen het begin in draait; nodig bij drie spelers, anders heeft één plek voordeel.
 */
function trekPlan(spiegel = 0) {
  const kiesUit = (n) => Math.floor(Math.random() * n);
  const delen = ['dubbel', 'hoog', 'andersom', 'tempo'];
  for (let i = delen.length - 1; i > 0; i--) { const j = kiesUit(i + 1); [delen[i], delen[j]] = [delen[j], delen[i]]; }
  delen.splice(kiesUit(5), 0, Math.random() < 0.5 ? 'traag' : 'adem');

  let hoofd = { van: 0, tot: 99, kant: Math.random() < 0.5 ? 1 : -1, los: 0 }, t = RUSTIG, golf = null, traag = null;
  const balken = [hoofd], plan = [];
  // Een balk erbij die met de hoofdbalk meedraait, zoveel radialen erachter.
  const erbij = (van, tot, achter, hoog = false) => balken.push({ van, tot, kant: hoofd.kant, los: hoofd.los - hoofd.kant * achter, ...(hoog && { hoog }) });
  const eerste = hoofd.kant, nieuweHoofd = (van, kant) => balken.push(hoofd = { van, tot: 99, kant, los: kant === eerste ? 0 : spiegel });
  for (const soort of delen) {
    const duur = soort === 'traag' || soort === 'adem' ? 2.8 : 5.4 + Math.random() * 0.4;
    plan.push({ soort, van: t });
    if (soort === 'dubbel') erbij(t, t + duur, 1.7);
    else if (soort === 'hoog') erbij(t, t + duur, Math.PI, true);
    else if (soort === 'andersom') { hoofd.tot = t + 3.5; nieuweHoofd(t, -hoofd.kant); } // de oude blijft nog even
    else if (soort === 'tempo') golf = t;
    else if (soort === 'traag') traag = [t, t + duur];
    else { hoofd.tot = t; nieuweHoofd(t + 1.4, hoofd.kant); }
    t += duur;
  }
  plan.push({ soort: 'alles', van: t });
  erbij(t, 99, 1.7); erbij(t, 99, 4, true);
  return { plan, balken, golf, traag };
}

// Begint rustig; vanaf het onderdeel 'tempo' golft het tempo, en bij 'traag' zakt het even in.
export function snelheid(t, { golf = null, traag = null } = {}) {
  let v = t < AANLOOP ? 1.25 * t / AANLOOP : 1.25 + (t - AANLOOP) * 0.033;
  if (golf !== null && t > golf) v *= 1 + 0.25 * Math.min(1, (t - golf) / 4) * Math.sin((t - golf) * 0.9);
  if (traag && t > traag[0] && t < traag[1]) v *= 1 - 0.4 * Math.sin(Math.PI * (t - traag[0]) / (traag[1] - traag[0]));
  return v;
}
// Hoe ver een balk is uitgeschoven, 0..1. Alleen een hele balk raakt.
export const schuif = (b, t) => (b.van && t < b.van + SCHUIF ? Math.max(0, (t - b.van) / SCHUIF) : t > b.tot ? Math.max(0, 1 - (t - b.tot) / 0.5) : 1);
const voor = (plek, b, hoek) => ((((plek - b.los) * b.kant - hoek) % RONDJE) + RONDJE) % RONDJE; // hoek die de balk nog moet

// Plekken rond de mast, gelijk verdeeld: twee links en rechts, drie met één vooraan (niet achter de mast), vier schuin.
const EERSTE_PLEK = { 2: Math.PI, 3: Math.PI / 2, 4: Math.PI / 4 };

export function start(spelers) {
  const n = spelers.length, plekken = spelers.map((_, i) => EERSTE_PLEK[n] + i * RONDJE / n);
  // De balk begint vlak na een speler; wie hem als eerste krijgt is toeval.
  const vorige = plekken[Math.floor(Math.random() * n)], plan = trekPlan(n === 3 ? 2 * vorige : 0);
  // Met z'n tweeën is een potje na één misser voorbij; daarom heeft dan ieder twee kansen.
  const levens = n === 2 ? 2 : 1;
  return {
    t: 0, hoek: plan.balken[0].kant * vorige + 0.3, tekst: levens > 1 ? 'Twee kansen!' : 'Spring!', ...plan,
    spelers: spelers.map((s, i) => ({ ...s, plek: plekken[i], y: 0, vy: 0, vast: false, score: 0, levens, pijn: 0, uit: false, uitT: 0 })),
  };
}

export function stap(staat, invoer, dt) {
  staat.t += dt;
  staat.tekst = staat.t < 1.5 ? (staat.spelers.length === 2 ? 'Twee kansen!' : 'Spring!') : TEKST[staat.plan.find((d) => staat.t >= d.van && staat.t < d.van + 2)?.soort] ?? '';
  const oud = staat.hoek;
  staat.hoek += snelheid(staat.t, staat) * dt;
  const heel = staat.balken.filter((b) => schuif(b, staat.t) === 1);
  for (const p of staat.spelers) {
    if (p.uit) continue;
    const actie = invoer[p.id].actie;
    if (actie && !p.vast && p.y === 0) p.vy = SPRONG;
    p.vast = actie;
    if (p.y > 0 || p.vy > 0) {
      p.y += p.vy * dt; p.vy -= ZWAARTE * dt;
      if (p.y <= 0) { p.y = 0; p.vy = 0; }
    }
    for (const b of heel) {
      if (p.uit || voor(p.plek, b, staat.hoek) <= voor(p.plek, b, oud)) continue; // komt nu niet langs
      if (!(b.hoog ? p.y > RAAK_HOOG : p.y < RAAK)) p.score += 1;
      else if (staat.t >= p.pijn) { // wie net geraakt is, kan heel even niet nog eens geraakt worden
        p.levens -= 1; p.pijn = staat.t + PIJN;
        if (!p.levens) { p.uit = true; p.uitT = staat.t; }
      }
    }
  }
  return staat;
}

export const klaar = (staat) => staat.t >= meta.duurSec || staat.spelers.filter((p) => !p.uit).length <= 1;

export function rangorde(staat) {
  const sleutel = (p) => (p.uit ? p.uitT : 1e6 + p.levens);
  return [...new Set(staat.spelers.map(sleutel))].sort((a, b) => b - a)
    .map((w) => staat.spelers.filter((p) => sleutel(p) === w).map((p) => p.id));
}

export function bot(staat, spelerId) {
  const ik = staat.spelers.find((p) => p.id === spelerId), w = snelheid(staat.t, staat), stil = { x: 0, y: 0, actie: false };
  if (ik.uit || ik.y > 0 || !w) return stil;
  // Alleen balken die heel zijn op het moment dat ze aankomen (met een kleine marge).
  const over = (hoog) => staat.balken.filter((b) => !!b.hoog === hoog).map((b) => ({ b, s: voor(ik.plek, b, staat.hoek) / w }))
    .filter(({ b, s }) => schuif(b, staat.t + s - 0.05) === 1 || schuif(b, staat.t + s + 0.05) === 1)
    .map(({ s }) => s).sort((a, b) => a - b);
  const [laag = 99, daarna = 99] = over(false), [hoog = 99] = over(true); // seconden tot de volgende lage en hoge balken
  // Twee rode net te ver uit elkaar voor een late sprong (tegen elkaar in): eerder afzetten, zodat één sprong beide haalt.
  const samen = daarna < 0.58 && daarna - laag > 0.24 && laag > 0.11;
  return { ...stil, actie: (laag < 0.34 || samen) && !(hoog < 0.7 && laag > 0.16) };
}

// ---------------------------------------------------------------- beeld: een reusachtige boomstronk bij een houtzagerij
const { sin, cos, PI, abs, hypot, floor, round } = Math;
const GROND = -0.75, STRONK = 5.15;
// Rood op twee hoogtes, per draairichting, zodat balken die elkaar kruisen niet door elkaar heen steken.
const hoogteVan = (b) => (b.hoog ? 2.12 : b.kant > 0 ? 0.25 : 0.54);
const THEMA = {
  zenit: '#3f93cf', midden: '#a9dcdf', kim: '#f3f3cf', zon: [8, 12, 6], zonKleur: '#fff0c2', zonKracht: 3.3, gloed: [-0.55, 0.3, -1], gloedKleur: '#fff3bd',
  hemel: '#d8f0ff', bodem: '#5d7a3d', vulKracht: 0.6, rand: '#d8ffcf', randKracht: 1.2, mist: [24, 88], mistKleur: '#cfe4cb', wolk: 0.55, schaduw: 13,
};
// Wie eraf gaat, landt in een hoop zaagsel naast de stronk. Er ligt er alleen een voor wie meedoet;
// HOOP_VAN zegt per aantal welke hoop bij de plaats in de lijst hoort (twee: links- en rechtsvoor).
const HOOP = [0, 1, 2, 3].map((i) => { const a = PI / 4 + i * PI / 2; return [cos(a) * 8.4, sin(a) * 6.1]; });
const HOOP_VAN = { 2: [1, 0], 3: [0, 2, 3], 4: [0, 1, 2, 3] };
function bouwHoop(THREE, [x, z]) {
  return new Bouwer(THREE).voeg(vormen(THREE).rooster(5, 16, (u, w) => { const a = w * 2 * PI, k = u * 1.05 * (1 + 0.2 * ruis(cos(a) * 2 + x, sin(a) * 2)); return [cos(a) * k, 0.4 * (1 - u * u), sin(a) * k]; }), { pos: [x, GROND - 0.02, z], laag: 'vezel', maat: 0.5, kleur: '#efcf8f', kleur2: '#cf9f57', ruw: 1 }).mesh();
}
const BEEK = (z) => 12 + sin(z * 0.34) * 0.7;
const HOUT = { laag: 'hout', maat: 1.1, kleur: '#c0905a', kleur2: '#76502d', ruw: 0.9 }, SCHORS = { laag: 'schors', maat: 0.9, kleur: '#7d5838', kleur2: '#46301d', ruw: 0.95 };

// Gezaagd vlak met jaarringen, naar +y.
function jaarringen(THREE, b, straal, pos, { rot = [0, 0, 0], n = 5, seg = 14, licht = '#f0d09a', donker = '#d3a566' } = {}) {
  const d = new THREE.Color(donker);
  b.voeg(new THREE.RingGeometry(0.001, straal, seg, n).rotateX(-PI / 2), { pos, rot, laag: 'ruis', maat: 0.8, relief: 0.2, kleur: licht, kleur2: '#deb67a', ruw: 0.85, tint: (k, _, __, l) => { if (round(hypot(l.x, l.z) / straal * n) % 2) k.lerp(d, 0.75); } });
}
function bouwStam(THREE, lang, straal, seg = 10) {     // liggend langs z, met beide koppen gezaagd
  const b = new Bouwer(THREE); b.voeg(new THREE.CylinderGeometry(straal * 0.94, straal, lang, seg, 1, true), { rot: [PI / 2, 0, 0], ...SCHORS });
  jaarringen(THREE, b, straal, [0, 0, lang / 2], { rot: [PI / 2, 0, 0], n: 3, seg }); jaarringen(THREE, b, straal * 0.94, [0, 0, -lang / 2], { rot: [-PI / 2, 0, 0], n: 1, seg });
  return b.geo();
}
function bouwSpar(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.staaf(0.2, 0.1, 1.2, 7), { pos: [0, 0.5, 0], ...SCHORS });
  for (let i = 0; i < 5; i++) {            // vijf rokken takken met een puntige zoom
    const r0 = 1.15 - i * 0.21, y = 0.75 + i * 0.58;
    b.voeg(v.rooster(2, 12, (u, w) => { const a = w * 2 * PI + i, punt = round(w * 12) % 2 ? 1 : 0.76, q = r0 * u * mix(1, punt, u); return [cos(a) * q, y + 0.85 * (1 - u) - 0.16 * u * u * punt, sin(a) * q]; }), { laag: 'mos', maat: 0.8, kleur: '#ffffff', kleur2: ['#8fa88a', '#a5bb94', '#bccc9c', '#d2dfa8', '#e8f2b8'][i], ruw: 0.95, wind: (q) => (q.y - 0.5) * 0.012 });
  }
  return b.geo();
}
function bouwVaren(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE);
  for (let i = 0; i < 8; i++) { const a = i * PI / 4; b.voeg(v.blad(0.62 + (i % 2) * 0.16, 0.19, { krul: 0.75, nu: 4, nv: 2 }), { richt: [cos(a), 0.75, sin(a)], laag: 'blad', maat: 0.22, kleur: i % 2 ? '#4f9a3f' : '#6cb34a', kleur2: '#b9de70', ruw: 0.8, wind: (q) => q.y * 0.07 }); }
  return b.geo();
}
function bouwPaddenstoel(THREE) {          // wit wordt de hoed
  const v = vormen(THREE), b = new Bouwer(THREE);
  b.voeg(v.draai([[0.09, 0], [0.065, 0.12], [0.06, 0.24]], 8), { kleur: '#fbeed2', ruw: 0.8 }); b.voeg(v.draai([[0.06, 0.2], [0.21, 0.19], [0.22, 0.24], [0.15, 0.34], [0, 0.38]], 12), { kleur: '#ffffff', kleur2: '#d9d9d9', laag: 'stippen', maat: 0.28, ruw: 0.45 });
  return b.geo();
}
// Zaagloods met open voorkant, schoorsteen en mos op het dak, met de zaagtafel ervoor.
function bouwLoods(THREE, b) {
  const v = vormen(THREE), [x, z] = [7.6, -9.6], doos = (dx, y, dz, w, h, d, o = HOUT) => b.voeg(v.blok(w, h, d, 0.03, 1), { pos: [x + dx, GROND + y, z + dz], ...o });
  doos(0, 1.2, -1.3, 5.4, 2.4, 0.16); for (const k of [-1, 1]) { doos(k * 2.65, 1.2, -0.3, 0.16, 2.4, 2.1); for (const dz of [0.9, -1.3]) b.voeg(v.staaf(0.14, 0.12, 2.5, 8), { pos: [x + k * 2.7, GROND + 1.25, z + dz], ...SCHORS }); }
  doos(0, 2.36, 0.95, 5.7, 0.22, 0.22, { ...HOUT, kleur: '#8b5c33' });
  const mos = new THREE.Color('#7da845');
  for (const k of [-1, 1]) b.voeg(new THREE.BoxGeometry(6.2, 0.14, 1.85, 24, 1, 6), { pos: [x, GROND + 2.95, z - 0.2 + k * 0.78], rot: [k * 0.5, 0, 0], laag: 'veren', maat: 1.1, kleur: '#a8764a', kleur2: '#5f3d22', ruw: 0.9, tint: (c, p, _, __, c2) => { const m = 0.8 * glad(0.5, 0.8, ruis(p.x * 1.7, p.z * 2.1 + 4)); c.lerp(mos, m); c2.lerp(mos, m); } });
  doos(0, 3.38, -0.2, 6.3, 0.14, 0.24, { ...HOUT, kleur: '#7a5130' }); doos(-1.9, 3.4, -0.7, 0.5, 1.2, 0.5, { laag: 'steen', maat: 0.6, kleur: '#a8a096', kleur2: '#625c56' });
  doos(-4.6, 0.55, 2.7, 3.9, 0.14, 0.95, { ...HOUT, kleur: '#a9763f' }); for (const k of [-1.75, 0, 1.75]) for (const d of [-0.36, 0.36]) doos(-4.6 + k, 0.26, 2.7 + d, 0.13, 0.52, 0.13, { ...HOUT, kleur: '#7a5130' });
  for (let i = 0; i < 7; i++) b.voeg(v.staaf(0.06, 0.06, 0.8, 7), { pos: [x - 6.2 + i * 0.53, GROND + 0.67, z + 2.7], rot: [PI / 2, 0, 0], kleur: '#9aa4ad', metaal: 0.7, ruw: 0.4 });
}
function bouwOpenPlek(THREE, b, l, r) {
  const v = vormen(THREE), s = stukken(THREE), donker = new THREE.Color('#d9ac6c'), mos = new THREE.Color('#7fae48');
  // het speelvlak: een gezaagde kop met golvende jaarringen en een paar drooggescheurde naden
  const golf = (a, d) => d + 0.13 * sin(a * 3 + 1) * d / STRONK + 0.06 * sin(a * 7) * d / STRONK;
  const hout = { laag: 'ruis', maat: 1.3, relief: 0.3, ruw: 0.85 };
  b.voeg(v.rooster(8, 64, (u, w) => { const a = w * 2 * PI, k = u * STRONK; return [cos(a) * k, 0, sin(a) * k]; }), { ...hout, kleur: '#f5dcab', kleur2: '#ecca90', tint: (k, p) => k.lerp(donker, 0.25 * (hypot(p.x, p.z) / STRONK) ** 3) });
  for (let i = 0, d = 1.15; d < 4.95; i++, d += 0.24 + (i * 5 % 4) * 0.07) b.voeg(v.rooster(1, 64, (u, w) => { const a = w * 2 * PI, k = golf(a, d + u * (i % 3 ? 0.05 : 0.11)); return [cos(a) * k, 0.006, sin(a) * k]; }), { ...hout, kleur: i % 3 ? '#e2bb7e' : '#d9ac6c', kleur2: '#cf9f5e' });
  for (const [a, d] of [[0.15, 3], [1.9, 2.5], [2.75, 3.4], [4.3, 2.8], [5.35, 3.3]]) b.voeg(v.rooster(5, 2, (u, w) => { const k = d + (STRONK - d) * u, q = a + 0.04 * sin(u * 7) + (w - 0.5) * 0.05 * u; return [cos(q) * k, 0.01, sin(q) * k]; }), { ...hout, kleur: '#8f6336', kleur2: '#6b4522' });
  b.voeg(v.rooster(7, 72, (u, w) => { const a = w * 2 * PI, h = 0.05 * sin(a * 23) + 0.07 * sin(a * 9 + 1), q = STRONK - 0.02 + (u < 0.15 ? u * 1.2 : 0.18 + h + glad(0.35, 1, u) * (0.45 + 0.25 * sin(a * 5))); return [cos(a) * q, 0.06 * (u < 0.3 ? sin(u * PI * 0.9) : 0) + u * (GROND - 0.05), sin(a) * q]; }), { laag: 'schors', maat: 1.3, relief: 1.4, kleur: '#8f6640', kleur2: '#4b331e', ruw: 0.95, tint: (k, p, n) => { if (ruis(p.x * 1.3, p.z * 1.3 + 7) > 0.58) k.lerp(mos, 0.65 * klem(n.y * 2 + 0.5)); } });
  for (let i = 0; i < 9; i++) { const a = i / 9 * 2 * PI + 0.3, c = cos(a), q = sin(a), k = a + 0.25; b.voeg(v.slang([[c * 4.9, GROND + 0.22, q * 4.9], [c * 5.9, GROND + 0.22, q * 5.9], [cos(k) * 7.1, GROND - 0.12, sin(k) * 6.9]], [0.42, 0.26, 0.08], { nu: 5, nv: 8 }), { ...SCHORS, maat: 1.1, kleur: '#8a623d', kleur2: '#4b331e' }); }
  // zaagselpaden op de bosgrond
  for (const [x, z, m, d] of [[4, -6.9, 3.4, 1.3], [9, -6.9, 2.6, 1.4], [-9.4, -1.2, 2.5, 3.6], [0, 7.4, 3.6, 1.4], [8.4, 1.6, 1.8, 2.6]]) b.voeg(v.rooster(3, 24, (u, w) => { const a = w * 2 * PI, k = u * (0.85 + 0.3 * ruis(cos(a) * 2 + x, sin(a) * 2 + z)); return [cos(a) * k * m, 0.03 * (1 - u) + 0.008, sin(a) * k * d]; }), { pos: [x, GROND, z], laag: 'zand', maat: 1.4, kleur: '#dcb878', kleur2: '#b98f50', ruw: 1, tint: (k, p) => k.multiplyScalar(0.9 + 0.15 * ruis(p.x, p.z)) });
  bouwLoods(THREE, b);
  // planken op stapels, omgezaagde stronken, hakblok met bijl
  for (const [x, z, a] of [[-9.9, 1.9, 0.12], [3.3, 7.7, -0.08]]) for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) b.voeg(v.blok(2.3, 0.1, 0.34, 0.02, 1), { pos: [x + (r() - 0.5) * 0.14, GROND + 0.08 + i * 0.14, z + (j - 1) * 0.38], rot: [0, a, 0], ...HOUT, kleur: ['#e0b478', '#d2a264', '#ecc78f'][(i + j) % 3], kleur2: '#9a6c3c' });
  for (const [x, z, m] of [[-7.2, 6.6, 0.5], [-6.9, -6, 0.42], [8.9, 3.3, 0.48], [7.1, 7.2, 0.55], [-12.6, 3.9, 0.5]]) { b.voeg(v.draai([[m * 1.35, 0], [m * 1.05, 0.14], [m, 0.5]], 14), { pos: [x, GROND, z], ...SCHORS }); jaarringen(THREE, b, m, [x, GROND + 0.505, z]); }
  b.voeg(v.slang([[8.9, GROND + 0.45, 3.3], [9.2, GROND + 0.85, 3.5], [9.65, GROND + 1.2, 3.75]], 0.045, { nu: 4, nv: 6 }), { kleur: '#d9a866', laag: 'hout' }); b.voeg(v.blok(0.16, 0.36, 0.34, 0.03, 1), { pos: [8.82, GROND + 0.55, 3.24], rot: [0, 0.6, 0.7], kleur: '#c3ccd4', metaal: 0.8, ruw: 0.3 });
  // zitbanken voor het publiek: hele stammen
  for (const [x, z, w, a] of [[-3.9, -7.1, 3.6, 0], [-4.2, -8.5, 4.2, 0], [-8.9, 4.4, 1.7, 1.27]]) b.voeg(v.staaf(0.24, 0.24, w, 10), { pos: [x, GROND + 0.3, z], richt: [cos(a), 0, sin(a)], ...SCHORS });
  for (const [x, z, m, i] of [[-5.6, 7.6, 0.7, 1], [6, -6.3, 0.5, 2], [-11.6, -4.4, 0.9, 3], [10.4, 5.6, 0.6, 4], [-10.7, 6.4, 0.8, 5], [0.8, -8.9, 0.7, 6], [9.9, -3.6, 0.5, 7], [1, 8.6, 0.5, 8]]) s.kei(b, [x, GROND - 0.05, z], m, i, { kleur: '#9a9c94', kleur2: '#5f645f', mos: '#7fae48' });
  for (let i = 0; i < 16; i++) { const z = -13 + i * 1.5; s.kei(b, [BEEK(z) + (i % 2 ? 1 : -1) * (1 + r() * 0.2), GROND - 0.1, z], 0.35 + r() * 0.35, i + 20, { kleur: '#a5a79d', kleur2: '#62685f', mos: i % 3 ? '' : '#7fae48' }); }
  for (const [x, z, m] of [[-6.4, -9.7, 1.1], [-13.6, 0.6, 1.05], [10.3, 8.9, 0.85]]) s.boom(b, [x, GROND, z], m, floor(x + 30), { kleur: '#6aa63f', kleur2: '#b4d858', stam: '#7a5a3c' });
  for (const [x, z, m] of [[-11, -2.9, 0.8], [3, -9.4, 0.9], [-7.9, 8.4, 0.8], [10.2, 0.2, 0.7]]) s.struik(b, [x, GROND, z], m, floor(x + 20), { kleur: '#5c9a3e', kleur2: '#a9d458', bloem: x < 0 ? '#ffe27a' : '#ffffff' });
  s.ton(b, [5.2, GROND, -8], 0.9); s.ton(b, [-11.8, GROND, 5.1], 0.9, '#8f5a30'); s.lantaarn(b, [-7, GROND, -4.9], 2, '#ffdf8a'); s.lantaarn(b, [9.6, GROND, 2.3], 1.9, '#ffdf8a');
  const masten = [[-7.4, -6.3], [-1.4, -7.8], [4.2, -7.4]];
  for (const [x, z] of masten) b.voeg(v.staaf(0.1, 0.07, 2.5, 8), { pos: [x, GROND + 1.2, z], ...SCHORS, kleur: '#a87a4c' });
  for (let i = 0; i < 2; i++) s.slinger(b, l, [masten[i][0], GROND + 2.35, masten[i][1]], [masten[i + 1][0], GROND + 2.35, masten[i + 1][1]], { kleuren: ['#ffd23f', '#8fd15a', '#ff9a3c', '#b98cff'], n: 9, door: 0.5, maat: 0.38 });
}
function bouwBalk(THREE, hoog) {          // langs +x vanaf de mast; rood = springen, blauw = blijven staan
  const v = vormen(THREE), b = new Bouwer(THREE), dik = hoog ? 0.11 : 0.15, kleur = hoog ? '#1677ff' : '#f0281e', lang = 4.35;
  b.voeg(new THREE.CylinderGeometry(dik, dik, lang, 14, 1, true), { pos: [0.35 + lang / 2, 0, 0], rot: [0, 0, PI / 2], laag: 'strepen', uv: [1, 5], kleur, kleur2: '#fefaf0', ruw: 0.5, gloei: 0.18 });
  for (const x of [0.5, 4.7]) b.voeg(v.ring(dik + 0.02, 0.045, 14, 6), { pos: [x, 0, 0], rot: [0, PI / 2, 0], kleur: '#4a515c', metaal: 0.8, ruw: 0.4 });
  b.voeg(v.bol(dik * 1.5, 14, 10), { pos: [4.75, 0, 0], kleur, gloei: 0.3, ruw: 0.35 }); b.voeg(v.staaf(0.3, 0.3, 0.22, 16), { kleur: '#4a515c', metaal: 0.7, ruw: 0.45 });
  if (hoog) {                              // tuidraad en een rij vaantjes: van ver al anders dan de rode balk
    b.voeg(v.slang([[0.05, 0.5, 0], [1.6, 0.32, 0], [3.3, 0.08, 0]], 0.025, { nu: 5, nv: 4 }), { kleur: '#e9dcbc' });
    for (let i = 0; i < 9; i++) b.voeg(v.rooster(3, 2, (u, w) => [0.95 + i * 0.44 + (w - 0.5) * 0.4 * (1 - u), -0.08 - u * 0.44, 0]), { laag: 'stof', maat: 0.2, kleur: i % 2 ? '#fefaf0' : kleur, kleur2: i % 2 ? '#d9e6f5' : '#0d55c4', gloei: 0.15, wind: (q) => -(q.y + 0.08) * 0.25 });
  }
  return b.geo();
}
function bouwMast(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE), ijzer = { kleur: '#565e6a', kleur2: '#2f343c', laag: 'metaal', maat: 0.6, metaal: 0.6, ruw: 0.45 };
  b.voeg(v.draai([[0.95, 0], [0.95, 0.05], [0.82, 0.08], [0.5, 0.09]], 30), ijzer); for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI; b.voeg(v.bol(0.06, 8, 5), { pos: [cos(a) * 0.84, 0.08, sin(a) * 0.84], kleur: '#ffc93c', metaal: 0.6, ruw: 0.35 }); }
  b.voeg(v.staaf(0.2, 0.12, 2.6, 12), { pos: [0, 1.35, 0], ...SCHORS, kleur: '#b98752', kleur2: '#7a5130' }); for (const y of [0.85, 1.75]) b.voeg(v.ring(0.19, 0.035, 14, 6), { pos: [0, y, 0], rot: [PI / 2, 0, 0], kleur: '#e9dcbc', laag: 'stof', maat: 0.1 });
  b.voeg(v.draai([[0.2, 2.6], [0.24, 2.68], [0.1, 2.85], [0.02, 3]], 14), { kleur: '#ffc93c', metaal: 0.6, ruw: 0.3 });
  return b.mesh();
}
function bouwZaag(THREE) {
  const b = new Bouwer(THREE), s = new THREE.Shape();
  for (let i = 0; i <= 48; i++) { const a = i / 48 * 2 * PI + (i % 2 ? 0 : 0.07), q = i % 2 ? 0.8 : 0.93; s[i ? 'lineTo' : 'moveTo'](cos(a) * q, sin(a) * q); }
  b.voeg(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }), { pos: [0, 0, -0.025], kleur: '#dfe7ee', kleur2: '#aab5c0', laag: 'metaal', maat: 1.4, relief: 0.2, metaal: 0.6, ruw: 0.3 }); b.voeg(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 14), { rot: [PI / 2, 0, 0], kleur: '#ffb52e', ruw: 0.5 });
  for (let i = 0; i < 5; i++) b.voeg(new THREE.CircleGeometry(0.07, 8), { pos: [cos(i * 1.2566) * 0.5, sin(i * 1.2566) * 0.5, 0.03], kleur: '#5b6570' });
  return b.mesh();
}
function bouwRad(THREE) {                // waterrad, as langs x
  const v = vormen(THREE), b = new Bouwer(THREE);
  for (const x of [-0.42, 0.42]) { b.voeg(v.ring(1.15, 0.07, 24, 5), { pos: [x, 0, 0], rot: [0, PI / 2, 0], ...HOUT, kleur: '#8b5c33' }); for (let i = 0; i < 4; i++) b.voeg(new THREE.BoxGeometry(0.07, 2.25, 0.1), { pos: [x, 0, 0], rot: [i * PI / 4, 0, 0], ...HOUT, kleur: '#a9763f' }); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; b.voeg(new THREE.BoxGeometry(0.9, 0.05, 0.34), { pos: [0, cos(a) * 1.2, sin(a) * 1.2], rot: [a + PI / 2, 0, 0], ...HOUT }); }
  b.voeg(v.staaf(0.12, 0.12, 2.4, 10), { pos: [-0.5, 0, 0], rot: [0, 0, PI / 2], ...SCHORS });
  return b.mesh();
}
function bouwVlinder(THREE) {
  const v = vormen(THREE), b = new Bouwer(THREE); b.voeg(v.staaf(0.015, 0.015, 0.16, 4), { rot: [PI / 2, 0, 0], kleur: '#3a2a20' });
  for (const k of [-1, 1]) for (const [d, m] of [[0.05, 0.2], [-0.05, 0.14]]) b.voeg(v.blad(m, m * 0.9, { krul: 0.1, nu: 3, nv: 1, punt: 0 }), { pos: [0, 0, d], richt: [k, 0.25, d * 3], kleur: '#ffffff', wind: (q) => q.y * 0.9 });
  return b.geo();
}

export function maakBeeld(THREE, scene) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), r = toeval(33), poppen = new Map(), hulp = new THREE.Object3D();
  scene.add(groep);
  const b = new Bouwer(THREE), l = new Bouwer(THREE); bouwOpenPlek(THREE, b, l, r);
  const ondiep = new THREE.Color('#6fcfc6'), beek = new Bouwer(THREE).voeg(v.rooster(44, 4, (u, w) => { const z = -40 + u * 56; return [BEEK(z) + (w - 0.5) * 1.9, GROND + 0.06, z]; }), { laag: 'ruis', uv: [1, 16], relief: 1.2, kleur: '#2f8fa0', kleur2: '#c8f2ec', ruw: 0.15, tint: (k, p) => k.lerp(ondiep, glad(0.45, 0.95, abs(p.x - BEEK(p.z)))) }).mesh({ dubbel: true, stroom: -0.28, schaduw: false });
  groep.add(maakGrond(THREE, { laag: 'gras', kleur: '#5f9a3e', kleur2: '#a4cc58', vlak: 15, heuvel: 3.2, y: GROND, zaad: 4 }), maakHorizon(THREE, 'bomen', { kleur: '#4f8a4a', kleur2: '#8fc063', straal: 62, hoogte: 13, y: GROND, zaad: 3 }), b.mesh(), l.mesh({ dubbel: true }), beek);

  // bos: sparren in groepjes, dicht achterin; varens, paddenstoelen, gras en bloemen ertussen
  const sparren = [[-9.4, -7.2, 0.95], [-11, -8.8, 1.2], [-12.6, -6.4, 1.1], [-8.2, -11.6, 1.25], [-3.4, -11.4, 1.1], [-1, -12.8, 1.3], [1.6, -11.6, 1.1], [3.4, -13.6, 1.35], [12.4, -12.6, 1.3], [14.6, -9.6, 1.2], [14.8, -4.4, 1.05], [14.6, 1, 1], [-14.8, -3.2, 1.2], [-14.9, 4.2, 1], [-13.4, 8.6, 0.95], [14.4, 7.4, 1]];
  for (let i = 0; i < 26; i++) { const a = PI + (i + r() * 0.7) / 26 * PI, q = 17 + r() * 9; sparren.push([cos(a) * q, sin(a) * q, 1.2 + r() * 0.8]); }
  groep.add(strooi(THREE, bouwSpar(THREE), sparren.map(([x, z, m], i) => [x, GROND, z, m, i * 1.7, ['#3f8a4a', '#5a9f48', '#2f7a50', '#78ad4a'][i % 4]]), { dubbel: true }));
  const vrij = (n, f) => { const u = []; for (let i = 0; u.length < n && i < n * 30; i++) { const x = r() * 30 - 15, z = r() * 22 - 12; if (hypot(x, z) > 6.9 && abs(x - BEEK(z)) > 1.5 && !(x > 1.4 && x < 11 && z < -6) && HOOP.every(([a, c]) => hypot(a - x, c - z) > 1.3)) u.push(f(x, z, u.length)); } return u; };
  groep.add(strooi(THREE, bouwVaren(THREE), vrij(26, (x, z, i) => [x, GROND, z, 0.8 + r() * 0.7, i]), { dubbel: true }));
  groep.add(strooi(THREE, graspol(THREE, { kleur: '#4f8f36', kleur2: '#b4da62', h: 0.42 }), vrij(70, (x, z, i) => [x, GROND, z, 0.8 + r() * 0.8, i]), { dubbel: true, schaduw: false }));
  groep.add(strooi(THREE, bloem(THREE), vrij(34, (x, z, i) => [x, GROND, z, 1.1 + r() * 0.5, i, ['#ffffff', '#ffe066', '#c9a2ff', '#ffc27a'][i % 4]]), { dubbel: true, schaduw: false }));
  groep.add(strooi(THREE, bouwPaddenstoel(THREE), [[-8, 1.6, 1.2], [-7.6, 2.1, 0.8], [-8.3, 2.3, 0.7], [6.9, -4.6, 1], [7.3, -4.9, 0.7], [-7.7, -3.6, 1], [-8, -3.1, 0.7], [5, 6.4, 1.1], [5.5, 6.7, 0.7], [-1.8, 6.6, 0.9], [-1.4, 6.9, 0.65], [1.2, -6.8, 0.8]].map(([x, z, m], i) => [x, GROND, z, m, i, ['#e9a53a', '#a46ad0', '#c98a5a'][floor(i / 2) % 3]])));
  // gestapelde stammen: de koppen wijzen naar de speler
  const stapel = (x, z, lagen, q = 0.36) => { const u = []; for (let i = 0; i < lagen; i++) for (let j = 0; j < lagen - i; j++) u.push([x + (j - (lagen - i - 1) / 2) * q * 2, GROND + q + i * q * 1.73, z + (r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.05]); return u; };
  groep.add(strooi(THREE, bouwStam(THREE, 2.3, 0.36), [...stapel(-9.9, -1.5, 4), ...stapel(-12.7, -1.8, 3), ...stapel(-3.2, 8.3, 3)]));
  groep.add(maakPubliek(THREE, [...Array.from({ length: 5 }, (_, i) => [-5.4 + i * 0.78, GROND + 0.5, -7]), ...Array.from({ length: 5 }, (_, i) => [-5.9 + i * 0.84, GROND + 0.5, -8.4]), [-8.8, GROND + 0.5, 3.9], [-9.1, GROND + 0.5, 4.8], [8.5, GROND, -3.3], [9.2, GROND, -2.5], [8.6, GROND, 0.9], [9, GROND, 1.7]].map(([x, y, z]) => [x, y, z, 1 + r() * 0.25, Math.atan2(-x, -z)]), ['#ffb13d', '#9fd45a', '#b58cf0', '#ffe066', '#f7a1c4', '#5fc7a8']));

  const mast = bouwMast(THREE), laag = bouwBalk(THREE, false), hoogGeo = bouwBalk(THREE, true), zaag = bouwZaag(THREE), rad = bouwRad(THREE), fx = maakEffecten(THREE);
  // Genoeg armen voor wat er tegelijk te zien kan zijn: drie rode en twee blauwe.
  const arm = (geo) => { const m = strooi(THREE, geo, [[0, 0, 0]], { dubbel: true }); m.visible = false; groep.add(m); return m; };
  const roodArmen = [0, 1, 2].map(() => arm(laag)), blauwArmen = [0, 1].map(() => arm(hoogGeo));
  const stam = new THREE.Mesh(bouwStam(THREE, 2.6, 0.3, 12), mast.material); stam.castShadow = stam.receiveShadow = true; stam.rotation.y = PI / 2;
  zaag.position.set(3, GROND + 0.95, -6.9); rad.position.set(BEEK(-6.5) - 0.1, GROND + 0.75, -6.5);
  const vlinders = strooi(THREE, bouwVlinder(THREE), Array.from({ length: 7 }, (_, i) => [0, 0, 0, 1, 0, ['#ffd23f', '#ffffff', '#c79bff', '#ffab5e'][i % 4]]), { dubbel: true, schaduw: false });
  groep.add(mast, zaag, rad, stam, vlinders, fx.mesh);

  const hart = new THREE.Shape();
  hart.moveTo(0, -0.24); hart.bezierCurveTo(-0.46, 0.04, -0.18, 0.36, 0, 0.1); hart.bezierCurveTo(0.18, 0.36, 0.46, 0.04, 0, -0.24);
  const hartGeo = new THREE.ShapeGeometry(hart, 10);

  let hoek = null, krul = 0, spaan = 0, rook = 0, gejuicht = false;
  return {
    zet(staat) {
      const t = klok.tijd.value, voorbij = staat.t > 0 && klaar(staat);
      staat.spelers.forEach((s, i) => {
        const x0 = cos(s.plek) * R, z0 = sin(s.plek) * R; let p = poppen.get(s.id);
        if (!p) {
          p = { h: new THREE.Group(), figuur: maakFiguur(s.figuur, THREE), ring: spelerRing(THREE, figuurInfo(s.figuur).kleur, 0.74), y: 0, lucht: false, score: s.score, uit: s.uit, uitT: -9, geland: s.uit, levens: s.levens };
          p.hoop = HOOP[HOOP_VAN[staat.spelers.length][i]];
          // met twee spelers: twee hartjes voor je voeten, aan de ring zodat ze mee verdwijnen als je eraf gaat
          p.harten = staat.spelers.length > 2 ? [] : [-0.36, 0.36].map((x) => { const m = new THREE.Mesh(hartGeo, new THREE.MeshBasicMaterial()); m.position.set(x, 0.25, 0.95); m.rotation.x = -0.75; p.ring.add(m); return m; });
          p.h.add(p.figuur); p.h.position.set(x0, 0, z0); p.ring.position.set(x0, 0, z0); groep.add(p.h, p.ring, bouwHoop(THREE, p.hoop)); poppen.set(s.id, p);
        }
        if (s.uit) {                       // met een boog van de stronk af, de zaagselhoop in (op de klok: na de laatste val staat staat.t stil)
          const [x1, z1] = p.hoop;
          if (!p.uit) { p.uitT = t; fx.sterren(x0, 0.9, z0); fx.stof(x0, 0, z0, '#f2d9a8'); }
          const ver = klem((t - p.uitT) / 0.75);
          p.h.position.set(mix(x0, x1, ver), mix(p.y, GROND + 0.3, ver) + 4.8 * ver * (1 - ver), mix(z0, z1, ver)); p.h.rotation.y = Math.atan2(-x1, 6 - z1) + (1 - ver) * 7;
          if (ver === 1 && !p.geland) { p.geland = true; fx.spuit('snipper', x1, GROND + 0.3, z1, { n: 26, kleur: ['#f5d99c', '#d9a75e', '#fff0cf'], snel: 2.2, omhoog: 3.6, val: 7, duur: 1, maat: 0.17 }); fx.stof(x1, GROND + 0.2, z1, '#f2d9a8'); }
          p.ring.visible = false; stand(p.figuur, ver < 1 ? 'val' : 'baal');
        } else {
          p.y += (s.y - p.y) * 0.6; p.h.position.y = p.y; p.h.rotation.y = Math.atan2(-x0, -z0) * 0.35;   // half naar het midden, zodat je het gezicht ziet
          if (p.lucht && s.y === 0) fx.stof(x0, 0, z0, '#f2d9a8');
          if (s.score > p.score) fx.spuit('ster', x0, 0.5, z0, { n: 4, kleur: ['#ffe066', '#b9f06a'], snel: 2.2, omhoog: 2.4, val: 5, duur: 0.55, maat: 0.3 });
          if (s.levens < p.levens) { fx.sterren(x0, 0.9, z0); fx.stof(x0, 0, z0, '#f2d9a8'); }
          p.lucht = s.y > 0; stand(p.figuur, voorbij ? 'juich' : staat.t < s.pijn ? 'val' : '');
        }
        p.harten.forEach((m, j) => m.material.color.set(j < s.levens ? '#ff3355' : '#6a6478'));
        p.score = s.score; p.uit = s.uit; p.levens = s.levens;
      });
      // bijdraaien, zodat 20 staten per seconde vloeiend blijven
      hoek = hoek === null || abs(staat.hoek - hoek) > 1 ? staat.hoek : hoek + (staat.hoek - hoek) * 0.6;
      let rood = 0, blauw = 0;
      for (const q of staat.balken) {
        const u = schuif(q, staat.t); if (u <= 0) continue;
        const a = q.hoog ? blauwArmen[blauw++] : roodArmen[rood++];
        a.visible = true; a.position.y = hoogteVan(q); a.rotation.y = -(q.kant * hoek + q.los); a.scale.set(0.12 + 0.88 * glad(0, 1, u), 1, 1);
      }
      roodArmen.slice(rood).concat(blauwArmen.slice(blauw)).forEach((a) => { a.visible = false; });
      if (t > krul && staat.t > 1 && !voorbij) {          // de lage balken vegen zaagsel op
        krul = t + 0.09;
        staat.balken.forEach((q) => { if (q.hoog || schuif(q, staat.t) < 1) return; const a = q.kant * hoek + q.los; fx.spuit('snipper', cos(a) * 4.6, hoogteVan(q), sin(a) * 4.6,{ n: 1, kleur: ['#f5d99c', '#d9a75e'], snel: 0.6, omhoog: 1.1, val: 4, duur: 0.7, maat: 0.13 }); });
      }
      if (voorbij && !gejuicht) { gejuicht = true; for (const s of staat.spelers) if (!s.uit) fx.confetti(cos(s.plek) * R, 1.4, sin(s.plek) * R); }
      // de zagerij draait altijd door
      const heen = (t * 0.1) % 1; zaag.rotation.z = -t * 9; rad.rotation.x = t * 0.8; stam.position.set(0.9 + heen * 3.9, GROND + 1.02, -6.55); stam.scale.setScalar(Math.min(1, heen * 9, (1 - heen) * 9) || 0.001);
      if (t > spaan) { spaan = t + 0.11; fx.spuit('snipper', 3, GROND + 1.25, -6.6, { n: 2, kleur: ['#f5d99c', '#e0b26a'], snel: 1, omhoog: 2.2, val: 6, duur: 0.9, maat: 0.13, spreid: 0.1 }); fx.spuit('druppel', rad.position.x, GROND + 0.3, -5.5, { n: 2, kleur: '#e4fbf7', snel: 0.9, omhoog: 1.6, val: 7, duur: 0.5, maat: 0.13, spreid: 0.4 }); }
      if (t > rook) { rook = t + 0.55; fx.spuit('wolk', 5.7, GROND + 4.1, -10.3, { n: 1, kleur: '#eef2ea', snel: 0.2, omhoog: 0.8, val: -0.2, duur: 3.6, maat: 1.1, spreid: 0.1 }); }
      for (let i = 0; i < 7; i++) { const f = t * (0.35 + i * 0.04) + i * 2.3, m = [[-7.6, 2], [7.4, 4.9], [-6.6, -5.6], [6.8, -4.9], [-5.4, 6.8], [10, 1], [1, 7.2]][i]; hulp.position.set(m[0] + sin(f) * 1.3, GROND + 0.9 + sin(f * 2.7) * 0.3, m[1] + cos(f * 1.3) * 0.9); hulp.rotation.set(0, f * 1.2, sin(t * 16 + i) * 0.35); hulp.scale.setScalar(1.5); hulp.updateMatrix(); vlinders.setMatrixAt(i, hulp.matrix); }
      vlinders.instanceMatrix.needsUpdate = true;
    },
    weg() { thema.weg(); hartGeo.dispose(); ruimOp(groep); poppen.clear(); },
  };
}
