// De acht eigen figuren van Bonte Bende. Geen import van three.js: de aanroeper geeft THREE mee.
// Vorm: voeten op y = 0, ongeveer 1,6 hoog, hooguit 1,75 breed en 1,5 diep (houd in het spel ~1,4 afstand), kijkt naar +z.
// Draaien in de looprichting: groep.rotation.y = Math.atan2(dx, dz).
// Elk figuur is één mesh met een skelet: één tekenopdracht, en toch bewegen armen, benen, ogen en staart los.
// Lopen, springen, knipperen gaat vanzelf (leefAlles in js/bouw.js); stemming zet je met stand(figuur, 'juich').
// Budget: BUDGET.driehoekenFiguur (getest in tests/figuren.test.js).
import { Bouwer, glad, kistMateriaal, klem, maakVlek, toeval, vormen } from './bouw.js';

export const FIGUREN = Object.freeze([
  { id: 'stekkie', naam: 'Stekkie', soort: 'dier (egel)', kleur: '#e8842c' },
  { id: 'kwibus', naam: 'Kwibus', soort: 'dier (axolotl)', kleur: '#ff6f9f' },
  { id: 'toeter', naam: 'Toeter', soort: 'dier (neushoornvogel)', kleur: '#159c8c' },
  { id: 'bliep', naam: 'Bliep', soort: 'robot (blokrobot)', kleur: '#2f74e0' },
  { id: 'wielo', naam: 'Wielo', soort: 'robot (eenwieler)', kleur: '#f4c21f' },
  { id: 'mospol', naam: 'Mospol', soort: 'wezen (mossteen)', kleur: '#5aa83c' },
  { id: 'wiebel', naam: 'Wiebel', soort: 'wezen (drie-oog)', kleur: '#8b55d6' },
  { id: 'knetter', naam: 'Knetter', soort: 'wezen (vonkgeest)', kleur: '#d93a32' },
].map(Object.freeze));

const { sin, cos, PI, abs, sqrt } = Math;
const ZWART = '#15131c', STAAL = { kleur: '#aab4c4', metaal: 0.85, ruw: 0.35 }, DONKER = { kleur: '#3b414d', metaal: 0.7, ruw: 0.45 }, RUBBER = { kleur: '#25272f', ruw: 0.9, laag: 'ruis' };

// Oog met iris, pupil, twee glansjes en een ooglid (bot `lid` draait om de x-as, zie leef in js/bouw.js).
function oog(z, v, x, y, zz, r, { iris, lid, bot = 'kop', lidBot = 'lid', laag = 'glad' }) {
  const k = Math.sign(x), rot = [-0.3, -k * 0.1, 0], p = [x, y, zz];
  z(bot, v.bol(r, 16, 12), { pos: p, kleur: '#fefdf8', ruw: 0.2, relief: 0 });
  z(bot, v.kap(r * 1.03, 0.78, 18, 4), { pos: p, rot, kleur: iris, ruw: 0.15, relief: 0, tint: (c, q, n, l) => c.multiplyScalar(0.6 + 0.7 * klem(0.5 - l.y / r)) });
  z(bot, v.kap(r * 1.06, 0.46, 14, 3), { pos: p, rot, kleur: ZWART, ruw: 0.1, relief: 0 });
  z(bot, v.bol(r * 0.2, 8, 6), { pos: [x - r * 0.28, y + r * 0.62, zz + r * 0.82], kleur: '#fefefe', gloei: 0.9 });
  z(bot, v.bol(r * 0.1, 6, 4), { pos: [x + r * 0.32, y + r * 0.08, zz + r * 1.02], kleur: '#fefefe', gloei: 0.9 });
  z(lidBot, v.kap(r * 1.12, PI / 2, 14, 5), { pos: p, kleur: lid, laag, ruw: 0.7 });
}
// Hand of voet met losse tenen.
function voet(z, v, bot, x, zz, { kleur, teen = kleur, b = 0.15, l = 0.2, h = 0.1, n = 3, ruw = 0.7, laag = 'ruis' }) {
  z(bot, v.bol(1, 12, 8), { pos: [x, h * 0.75, zz], schaal: [b, h * 0.78, l], kleur, laag, ruw });
  for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.55; z(bot, v.bol(1, 8, 6), { pos: [x + sin(a) * b * 0.95, h * 0.42, zz + cos(a) * l * 0.9], schaal: [b * 0.34, h * 0.45, b * 0.46], kleur: teen, ruw: 0.5 }); }
}
const wang = (z, v, x, y, zz, kleur, bot = 'kop') => z(bot, v.bol(0.075, 10, 6), { pos: [x, y, zz], schaal: [1, 0.7, 0.35], rot: [0, x * 1.2, 0], kleur, ruw: 0.9 });
const ledematen = (arm, been) => ({ armL: ['', -arm[0], arm[1], arm[2] ?? 0], armR: ['', arm[0], arm[1], arm[2] ?? 0], ...(been && { beenL: ['', -been[0], been[1], been[2] ?? 0], beenR: ['', been[0], been[1], been[2] ?? 0] }) });
const KANTEN = [['L', -1], ['R', 1]];

// Per figuur: botten { naam: [ouder, x, y, z] }, bouw(z, v, kleur, THREE) met z(bot, vorm, opties), en extra(botten, stand).
const PLAN = {
  // Egel: drie lagen stekels, rond buikje, bladerdas met eikel.
  stekkie: {
    botten: { kop: ['', 0, 0.98, 0.05], lid: ['kop', 0, 1.2, 0.36], ...ledematen([0.42, 0.78, 0.14], [0.22, 0.26, 0.02]) },
    bouw(z, v, kleur, THREE) {
      const vacht = '#f3cfa2', bruin = '#8a4a1c', r = toeval(3), buik = new THREE.Color('#ffe9c8');
      z('romp', v.romp([[0.1, 0.05, 0.05, 0.02], [0.16, 0.3, 0.27, 0.02], [0.36, 0.47, 0.42], [0.62, 0.52, 0.46, -0.02], [0.88, 0.45, 0.41, -0.02], [1.04, 0.3, 0.3], [1.1, 0.02, 0.02]], { nu: 18, nv: 28 }), { laag: 'vezel', maat: 0.5, kleur: vacht, kleur2: '#e6b985', ruw: 0.95, tint: (c, p, n, _, c2) => { if (n.z < 0.1) { c.set(bruin); c2.set('#6b3411'); } else { const t = glad(0.5, 0.8, n.z); c.lerp(buik, t); c2.lerp(buik, t * 0.8); } } });
      z('kop', v.bol(0.4, 24, 18), { pos: [0, 1.14, 0.08], schaal: [1.06, 0.95, 0.92], laag: 'vezel', maat: 0.5, kleur: vacht, kleur2: '#eac08f', ruw: 0.95, tint: (c, p, n, _, c2) => { const t = n.z < -0.05 ? 1 : glad(0.55, 0.85, n.y); c.lerp(new THREE.Color(bruin), t); c2.lerp(new THREE.Color('#6b3411'), t); } });
      z('kop', v.slang([[0, 1.06, 0.32], [0, 1.05, 0.5], [0, 1.08, 0.66]], [0.23, 0.16, 0.07], { nu: 7, nv: 14 }), { laag: 'vezel', maat: 0.4, kleur: '#ffe9c8', kleur2: '#eec08a', ruw: 0.95 });
      z('kop', v.bol(0.085, 14, 10), { pos: [0, 1.11, 0.69], schaal: [1.15, 0.85, 0.9], kleur: '#2b1a1c', ruw: 0.15 });
      z('kop', v.slang([[-0.11, 0.97, 0.47], [0, 0.93, 0.555], [0.11, 0.97, 0.47]], 0.016, { nu: 8, nv: 5 }), { kleur: '#7a3a1e' });
      for (const k of [-1, 1]) {
        oog(z, v, k * 0.19, 1.2, 0.36, 0.125, { iris: '#7a4520', lid: '#d79a5c', laag: 'vezel' });
        z('kop', v.bol(0.13, 14, 10), { pos: [k * 0.35, 1.42, 0.06], schaal: [1, 1.1, 0.55], rot: [0, k * 0.3, -k * 0.5], kleur: bruin, laag: 'vezel' }); z('kop', v.bol(0.085, 12, 8), { pos: [k * 0.355, 1.42, 0.115], schaal: [1, 1.1, 0.4], rot: [0, k * 0.3, -k * 0.5], kleur: '#f0a58a' });
        wang(z, v, k * 0.3, 1.05, 0.36, '#f58f6c');
      }
      // stekels: gelijkmatig over rug en kruin, drie lengtes, donkere voet en lichte punt
      const voetK = new THREE.Color('#5b2a10'), midK = new THREE.Color(kleur), puntK = new THREE.Color('#ffe2a6');
      for (let i = 0, n = 210; i < n; i++) {
        const y = 1 - (i + 0.5) / n * 1.62, s = sqrt(1 - y * y), a = i * 2.39996, nx = cos(a) * s, nz = sin(a) * s;
        if (nz > (y > 0.45 ? 0.1 + (y - 0.45) * 0.75 : -0.12) || (abs(nx) > 0.9 && y < 0.5)) continue;
        const lang = [0.3, 0.38, 0.25][i % 3] * (0.9 + r() * 0.2) * (1 - 0.25 * glad(-0.6, -1, nz)), pos = [nx * 0.47, 0.82 + y * 0.64, -0.04 + nz * 0.38], krom = 0.07;
        z(pos[1] > 1.02 ? 'kop' : 'romp', v.slang([[0, -0.03, 0], [0, lang * 0.5, 0], [0, lang, -krom]], [0.058, 0.042, 0.004], { nu: 3, nv: 5 }), { pos, richt: [nx * 1.05, y * 0.85 + 0.12, nz - 0.3], laag: 'vezel', uv: [1, 0.5], ruw: 0.55, kleur, tint: (c, p, _, l, c2) => { const t = klem(l.y / lang); c.copy(voetK).lerp(midK, glad(0, 0.42, t)).lerp(puntK, glad(0.62, 0.9, t)); c2.copy(c).multiplyScalar(0.7); } });
      }
      for (const [n, k] of KANTEN) {
        z(`arm${n}`, v.slang([[k * 0.38, 0.8, 0.14], [k * 0.5, 0.66, 0.24], [k * 0.46, 0.5, 0.34]], [0.1, 0.085, 0.08], { nu: 6, nv: 10 }), { laag: 'vezel', maat: 0.4, kleur: vacht, kleur2: '#d79a5c', ruw: 0.95 });
        for (let i = -1; i <= 1; i++) z(`arm${n}`, v.bol(0.04, 8, 6), { pos: [k * 0.45 + i * 0.05, 0.44, 0.38], schaal: [0.8, 1.3, 0.9], kleur: '#c9814a' });
        voet(z, v, `been${n}`, k * 0.23, 0.13, { kleur: '#a85f2c', teen: '#f3cfa2', b: 0.17, l: 0.22, h: 0.15 });
      }
      z('romp', v.ring(0.38, 0.06, 32, 8), { pos: [0, 0.87, 0.05], rot: [PI / 2 + 0.16, 0, 0], schaal: [1, 0.98, 1.3], laag: 'stof', kleur: '#4f9e3c', kleur2: '#387a2c', ruw: 0.9 });
      for (const k of [-1, 1]) z('romp', v.blad(0.3, 0.2, { dik: 0.012, krul: 0.25 }), { pos: [k * 0.05, 0.83, 0.44], rot: [0.2, 0, PI + k * 0.5], laag: 'blad', uv: [1, 1], kleur: k > 0 ? '#63b845' : '#4f9e3c', kleur2: '#b7e07a' });
      z('romp', v.bol(0.055, 10, 8), { pos: [0, 0.8, 0.49], schaal: [1, 1.25, 1], kleur: '#c98a3a', ruw: 0.35 }); z('romp', v.bol(0.06, 10, 5), { pos: [0, 0.845, 0.49], schaal: [1, 0.6, 1], laag: 'mos', maat: 0.1, kleur: '#70431f' });
    },
  },
  // Axolotl: kieuwpluimen met franje, vlekken, vinstaart en een duikbril op het voorhoofd.
  kwibus: {
    botten: { kop: ['', 0, 0.78, 0], lid: ['kop', 0, 1.14, 0.33], kieuwL: ['kop', -0.5, 1.1, -0.05], kieuwR: ['kop', 0.5, 1.1, -0.05], staart: ['', 0, 0.34, -0.22], ...ledematen([0.28, 0.66, 0.06], [0.18, 0.24, 0.04]) },
    bouw(z, v, kleur, THREE) {
      const licht = new THREE.Color('#ffd3df'), fel = '#d22f72', vlek = '#e84a86';
      z('romp', v.romp([[0.1, 0.04, 0.04], [0.15, 0.24, 0.22], [0.34, 0.34, 0.31], [0.56, 0.32, 0.28], [0.76, 0.24, 0.22], [0.9, 0.1, 0.1]], { nu: 16, nv: 24 }), { laag: 'ruis', maat: 0.9, kleur, kleur2: '#f6558c', ruw: 0.45, tint: (c, p, n, _, c2) => { const t = glad(0.45, 0.75, n.z - abs(p.x) * 0.6); c.lerp(licht, t); c2.lerp(licht, t); } });
      z('kop', v.romp([[0.72, 0.05, 0.05, 0.05], [0.77, 0.36, 0.3, 0.05], [0.92, 0.55, 0.43, 0.05], [1.1, 0.58, 0.44, 0.02], [1.3, 0.46, 0.37, -0.02], [1.43, 0.26, 0.22, -0.03], [1.47, 0.02, 0.02, -0.03]], { nu: 20, nv: 32, macht: 2.3 }), { laag: 'ruis', maat: 1.1, kleur, kleur2: '#f6558c', ruw: 0.4, tint: (c, p, n, _, c2) => { const t = glad(0.93, 0.84, p.y) * glad(0, 0.5, n.z); c.lerp(licht, t); c2.lerp(licht, t); } });
      for (let i = 0; i < 15; i++) { const a = -PI / 2 + sin(i * 5.3) * 1.9 + (i % 2 ? 0 : PI * 0.15), y = 1.12 + (i % 5) * 0.06, q = sqrt(Math.max(0.05, 1 - ((y - 1.08) / 0.4) ** 2)); z('kop', v.bol(0.035 + (i % 3) * 0.014, 8, 5), { pos: [cos(a) * 0.55 * q, y, sin(a) * 0.4 * q], schaal: [1, 1, 0.35], rot: [0, PI / 2 - a, 0], kleur: vlek, ruw: 0.5 }); }
      for (const [n, k] of KANTEN) {
        for (let i = 0; i < 3; i++) {       // kieuwtak met franje aan beide kanten
          const a = 0.95 - i * 0.62, l = 0.34 - abs(i - 1) * 0.04, o = [k * (0.5 - abs(i - 1) * 0.03), 1.14 - i * 0.13, -0.06], t = [cos(a) * k, sin(a), -0.35], pt = (s) => [o[0] + t[0] * l * s, o[1] + t[1] * l * s + s * s * 0.03, o[2] + t[2] * l * s];
          z(`kieuw${n}`, v.slang([pt(-0.15), pt(0.5), pt(1)], [0.05, 0.036, 0.016], { nu: 6, nv: 7 }), { kleur: '#f0457f', ruw: 0.5 });
          for (let j = 2; j <= 9; j++) for (const m of [-1, 1]) { const q = pt(j / 9), d = 0.105 * (1.15 - j / 14); z(`kieuw${n}`, v.slang([[0, 0, 0], [0, d * 0.6, 0.01], [0, d, 0.035]], [0.017, 0.013, 0.005], { nu: 2, nv: 4 }), { pos: q, richt: [t[0] * 0.55 - t[1] * m * k, t[1] * 0.55 + t[0] * m * k, 0.15], kleur: fel, ruw: 0.6, gloei: 0.12 }); }
        }
        oog(z, v, k * 0.3, 1.14, 0.33, 0.115, { iris: '#31206b', lid: '#ff8db3' });
        wang(z, v, k * 0.4, 0.98, 0.33, '#ff3f7f');
        z(`arm${n}`, v.slang([[k * 0.24, 0.68, 0.05], [k * 0.36, 0.56, 0.12], [k * 0.38, 0.42, 0.22]], [0.08, 0.065, 0.06], { nu: 6, nv: 9 }), { kleur, ruw: 0.45 });
        for (let i = 0; i < 4; i++) z(`arm${n}`, v.slang([[0, 0, 0], [0, 0.05, 0], [0, 0.1, 0.015]], [0.024, 0.02, 0.016], { nu: 2, nv: 5 }), { pos: [k * 0.38, 0.4, 0.23], richt: [(i - 1.5) * 0.5, -0.5, 0.7], kleur: fel });
        z(`been${n}`, v.slang([[k * 0.17, 0.26, 0.02], [k * 0.2, 0.12, 0.06]], [0.1, 0.08], { nu: 3, nv: 9 }), { kleur, ruw: 0.45 });
        voet(z, v, `been${n}`, k * 0.2, 0.12, { kleur, teen: fel, b: 0.13, l: 0.17, h: 0.1, n: 4, ruw: 0.45 });
      }
      z('kop', v.slang([[-0.25, 0.95, 0.43], [-0.13, 0.885, 0.485], [0, 0.9, 0.5], [0.13, 0.885, 0.485], [0.25, 0.95, 0.43]], 0.017, { nu: 14, nv: 5 }), { kleur: '#8e1e49' });
      for (const k of [-1, 1]) z('kop', v.bol(0.014, 6, 4), { pos: [k * 0.045, 1.02, 0.485], kleur: '#8e1e49' });
      // staart met vin
      z('staart', v.slang([[0, 0.34, -0.2], [0, 0.26, -0.42], [0, 0.34, -0.6], [0, 0.5, -0.7]], [0.19, 0.13, 0.08, 0.02], { nu: 10, nv: 10 }), { laag: 'ruis', kleur, kleur2: '#f6558c', ruw: 0.45 });
      z('staart', v.rooster(10, 8, (u, w) => { const a = w * 2 * PI, y = 0.44 + 0.16 * sin(u * PI) - 0.1 * sin(u * 3) + u * 0.14; return [cos(a) * 0.012 * sin(u * PI), y + sin(a) * 0.15 * sin(u * PI) ** 0.6, -0.2 - u * 0.55]; }, true), { laag: 'vezel', maat: 0.3, kleur: '#ff9dbf', kleur2: fel, ruw: 0.5, gloei: 0.08 });
      // duikbril
      z('kop', v.slang(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * 2 * PI; return [cos(a) * 0.475, 1.335 - sin(a) * 0.05, sin(a) * 0.37 - 0.02]; }), 0.028, { nu: 26, nv: 6, plat: 0.6 }), { laag: 'stof', maat: 0.1, kleur: '#27345c', ruw: 0.8 });
      for (const k of [-1, 1]) { z('kop', v.ring(0.115, 0.03, 20, 8), { pos: [k * 0.13, 1.37, 0.325], rot: [-0.75, k * 0.2, 0], kleur: '#ffc93c', ruw: 0.35 }); z('kop', v.bol(0.11, 16, 8), { pos: [k * 0.13, 1.365, 0.318], rot: [-0.75, k * 0.2, 0], schaal: [1, 1, 0.3], kleur: '#59d6ee', ruw: 0.05, metaal: 0.3, gloei: 0.12 }); }
    },
    extra(B, { t, g, fase }) { B.staart.rotation.y = sin(t * 2.2) * 0.25 + sin(fase) * 0.4 * g; for (const [n, k] of KANTEN) { B[`kieuw${n}`].rotation.z = k * (sin(t * 1.9 + k) * 0.09 + g * 0.15); B[`kieuw${n}`].rotation.y = k * (g * 0.35 + sin(t * 1.3) * 0.06); } },
  },
  // Neushoornvogel: dakpansveren, losse slagpennen, gestreepte kousen en een grote snavel met hoorn.
  toeter: {
    botten: { kop: ['', 0, 1.1, 0], lid: ['kop', 0, 1.4, 0.16], bek: ['kop', 0, 1.27, 0.2], staart: ['', 0, 0.58, -0.3], kuif: ['kop', 0, 1.56, -0.06], ...ledematen([0.34, 0.98, 0], [0.16, 0.42, 0]) },
    bouw(z, v, kleur, THREE) {
      const diep = '#0b6a60', wit = new THREE.Color('#fff6e4'), oker = '#ffb21f';
      z('romp', v.romp([[0.3, 0.03, 0.03, -0.02], [0.35, 0.24, 0.24, -0.02], [0.52, 0.38, 0.36, 0], [0.74, 0.4, 0.37, 0], [0.95, 0.32, 0.29, 0], [1.12, 0.2, 0.19, 0.01], [1.2, 0.1, 0.1, 0.01]], { nu: 20, nv: 28 }), { laag: 'veren', uv: [3, 1.6], kleur, kleur2: '#4fd3b6', ruw: 0.7, tint: (c, p, n, _, c2) => { const t = glad(0.52, 0.62, n.z - abs(p.x) * 0.5) * glad(1.1, 1, p.y); c.lerp(wit, t); c2.lerp(new THREE.Color('#d8cdb4'), t); } });
      z('kop', v.bol(0.28, 24, 18), { pos: [0, 1.36, 0], schaal: [1, 1.02, 0.98], laag: 'veren', uv: [3, 1.5], kleur, kleur2: '#4fd3b6', ruw: 0.7 });
      const snK = new THREE.Color('#e8502a'), puntK = new THREE.Color('#2b1b22');
      z('kop', v.slang([[0, 1.33, 0.18], [0, 1.37, 0.42], [0, 1.3, 0.62], [0, 1.14, 0.73]], [0.17, 0.145, 0.095, 0.012], { nu: 16, nv: 16, plat: 0.8 }), { kleur: oker, ruw: 0.3, tint: (c, p) => { if (p.z > 0.655) c.copy(puntK); else if (abs(p.z - 0.4) < 0.045) c.copy(snK); } });
      z('bek', v.slang([[0, 1.25, 0.2], [0, 1.24, 0.42], [0, 1.16, 0.6]], [0.11, 0.085, 0.012], { nu: 8, nv: 12, plat: 0.7 }), { kleur: '#f39a17', ruw: 0.35 });
      z('kop', v.slang([[0, 1.47, 0.16], [0, 1.56, 0.32], [0, 1.58, 0.47], [0, 1.66, 0.56]], [0.1, 0.1, 0.075, 0.015], { nu: 12, nv: 12 }), { laag: 'strepen', uv: [1, 3], kleur: '#e8502a', kleur2: '#ff8a3c', ruw: 0.3 });
      for (const k of [-1, 1]) {
        z('kop', v.bol(0.14, 16, 10), { pos: [k * 0.15, 1.4, 0.13], schaal: [1, 1.05, 0.62], rot: [0, k * 0.5, 0], kleur: '#57c7ea', laag: 'ruis', maat: 0.3, ruw: 0.6 });
        oog(z, v, k * 0.17, 1.4, 0.16, 0.1, { iris: '#c9571a', lid: '#3aa9cf' });
        z('bek', v.bol(0.012, 6, 4), { pos: [k * 0.05, 1.43, 0.35], kleur: '#8a3a10' });
      }
      for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.26, l = 0.34 - abs(i - 3) * 0.03; z('kuif', v.blad(l, 0.085, { dik: 0.01, krul: -0.55, nu: 5, nv: 2 }), { pos: [(i - 3) * 0.035, 1.56, -0.04 - abs(i - 3) * 0.01], rot: [-0.55, 0, -a], kleur: i % 2 ? oker : '#ff7a2c', ruw: 0.6, tint: (c, p, _, q) => c.lerp(wit, glad(0.6, 1, q.y / l) * 0.5) }); }
      for (const [n, k] of KANTEN) {
        z(`arm${n}`, v.romp([[0.44, 0.02, 0.04, -0.1], [0.56, 0.055, 0.16, -0.08], [0.78, 0.08, 0.2, -0.03], [0.96, 0.06, 0.13, 0], [1.02, 0.01, 0.03, 0]], { nu: 10, nv: 14 }), { pos: [k * 0.37, 0, 0], rot: [0, 0, 0], laag: 'veren', uv: [1.5, 1], kleur: diep, kleur2: '#2fc4ae', ruw: 0.65 });
        for (let i = 0; i < 6; i++) z(`arm${n}`, v.blad(0.4 - i * 0.035, 0.12, { dik: 0.012, krul: 0.18, nu: 6, nv: 2 }), { pos: [k * (0.41 + i * 0.006), 0.68 - i * 0.012, 0.06 - i * 0.065], rot: [0.12 + i * 0.13, k * PI / 2, PI, 'YXZ'], laag: 'vezel', uv: [2, 0.6], kleur: i % 2 ? kleur : '#0d8a7b', kleur2: '#063f3a', ruw: 0.6, tint: (c, p, _, q) => c.lerp(new THREE.Color('#ffd34d'), glad(0.3, 0.38, q.y) * (i < 3 ? 1 : 0)) });
        // gestreepte kous en klauwen
        z(`been${n}`, v.slang([[k * 0.16, 0.44, -0.01], [k * 0.17, 0.24, 0], [k * 0.17, 0.07, 0]], [0.1, 0.06, 0.062], { nu: 7, nv: 12 }), { laag: 'strepen', uv: [1, 2.4], kleur: '#f04f5f', kleur2: '#fff3dc', ruw: 0.9 });
        for (const a of [-0.5, 0, 0.5, PI]) z(`been${n}`, v.slang([[k * 0.17, 0.06, 0], [k * 0.17 + sin(a) * 0.1, 0.055, cos(a) * 0.12], [k * 0.17 + sin(a) * 0.18, 0.02, cos(a) * (a > 1 ? 0.14 : 0.23)]], [0.05, 0.042, 0.012], { nu: 4, nv: 7 }), { kleur: oker, ruw: 0.5, laag: 'schors', maat: 0.12 });
      }
      for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.28; z('staart', v.blad(0.5 - abs(i - 2) * 0.05, 0.16, { dik: 0.012, krul: -0.25, nu: 6, nv: 2 }), { pos: [(i - 2) * 0.05, 0.56, -0.27], rot: [-2, a, 0, 'YXZ'], laag: 'vezel', uv: [2, 0.8], kleur: i % 2 ? '#0d8a7b' : diep, kleur2: '#05403a', ruw: 0.6, tint: (c, p, _, q) => { if (q.y > 0.3) c.copy(wit); } }); }
    },
    extra(B, { t, g, st }) { B.staart.rotation.x = sin(t * 2.5) * 0.06 - g * 0.15; B.kuif.rotation.x = sin(t * 1.7) * 0.06 - (st === 'juich' ? 0.3 : 0) - g * 0.2; B.bek.rotation.x = st === 'juich' ? 0.18 + 0.14 * sin(t * 17) : st === 'val' ? 0.3 : 0; },
  },
  // Blokrobot: panelen met klinknagels, schermgezicht, meters, slangarmen met grijpers en rupslaarzen.
  bliep: {
    botten: { kop: ['', 0, 0.96, 0], ogen: ['kop', 0, 1.25, 0.33], antenne: ['kop', 0, 1.5, 0], ...ledematen([0.42, 0.82, 0], [0.19, 0.38, 0]) },
    bouw(z, v, kleur) {
      const plaat = { laag: 'metaal', kleur, kleur2: '#173a7a', ruw: 0.4, metaal: 0.25 }, geel = '#ffcf33', cyaan = '#7df2ff';
      z('romp', v.blok(0.68, 0.54, 0.48, 0.08, 2), { pos: [0, 0.68, 0], maat: 0.62, ...plaat });
      z('romp', v.blok(0.72, 0.1, 0.52, 0.04, 1), { pos: [0, 0.44, 0], laag: 'strepen', maat: 0.18, kleur: geel, kleur2: '#262a35', ruw: 0.5 });
      z('romp', v.staaf(0.16, 0.16, 0.12, 20), { pos: [0, 0.97, 0], ...DONKER }); for (let i = 0; i < 3; i++) z('romp', v.ring(0.165, 0.016, 20, 6), { pos: [0, 0.94 + i * 0.03, 0], rot: [PI / 2, 0, 0], ...STAAL });
      z('kop', v.blok(0.86, 0.58, 0.58, 0.11, 3), { pos: [0, 1.26, 0], maat: 0.8, ...plaat });
      z('kop', v.blok(0.72, 0.43, 0.06, 0.05, 2), { pos: [0, 1.25, 0.29], ...STAAL }); z('kop', v.blok(0.64, 0.35, 0.05, 0.05, 2), { pos: [0, 1.25, 0.305], kleur: '#0a1322', ruw: 0.08, laag: 'strepen', maat: 0.05, kleur2: '#101d33', relief: 0 });
      for (const k of [-1, 1]) {
        z('ogen', v.blok(0.13, 0.17, 0.02, 0.03, 1), { pos: [k * 0.155, 1.28, 0.335], kleur: cyaan, gloei: 1.3 }); z('ogen', v.blok(0.045, 0.06, 0.02, 0.01, 1), { pos: [k * 0.155 - 0.025, 1.315, 0.345], kleur: '#fefefe', gloei: 1.6 });
        for (const [y, d] of [[1.5, 0.23], [1.02, 0.23], [1.5, -0.23]]) z('kop', v.staaf(0.026, 0.022, 0.03, 6), { pos: [k * 0.37, y, d], rot: [0, 0, 0], ...STAAL });
        z('kop', v.staaf(0.13, 0.13, 0.07, 18), { pos: [k * 0.455, 1.26, 0], rot: [0, 0, PI / 2], ...DONKER }); z('kop', v.staaf(0.085, 0.07, 0.07, 16), { pos: [k * 0.5, 1.26, 0], rot: [0, 0, -k * PI / 2], kleur: geel, ruw: 0.4 }); z('kop', v.ring(0.105, 0.014, 16, 5), { pos: [k * 0.492, 1.26, 0], rot: [0, PI / 2, 0], ...STAAL });
      }
      for (let i = 0; i < 5; i++) { const a = (i - 2) / 2; z('kop', v.blok(0.05, 0.035, 0.02, 0.01, 1), { pos: [a * 0.11, 1.115 + a * a * 0.025, 0.335], kleur: cyaan, gloei: 1.2 }); }
      // borst: meter met wijzer, drie lampjes, schuifje
      z('romp', v.blok(0.5, 0.3, 0.04, 0.04, 2), { pos: [0, 0.72, 0.245], ...DONKER });
      z('romp', v.staaf(0.095, 0.095, 0.03, 22), { pos: [-0.12, 0.73, 0.27], rot: [PI / 2, 0, 0], kleur: '#fff3d6', ruw: 0.3 }); z('romp', v.ring(0.1, 0.016, 22, 6), { pos: [-0.12, 0.73, 0.282], ...STAAL }); z('romp', v.blok(0.014, 0.08, 0.012, 0.005, 1), { pos: [-0.1, 0.75, 0.292], rot: [0, 0, -0.7], kleur: '#e2402a' });
      ['#ff5a3c', '#ffcf33', '#5df08a'].forEach((c, i) => { z('romp', v.bol(0.032, 10, 6), { pos: [0.05 + i * 0.075, 0.79, 0.268], kleur: c, gloei: 1 }); });
      z('romp', v.blok(0.2, 0.025, 0.02, 0.01, 1), { pos: [0.125, 0.68, 0.27], ...STAAL }); z('romp', v.blok(0.045, 0.07, 0.035, 0.012, 1), { pos: [0.16, 0.68, 0.28], kleur: geel, ruw: 0.4 });
      // rooster en rugtank
      for (let i = 0; i < 4; i++) z('romp', v.blok(0.4, 0.03, 0.03, 0.01, 1), { pos: [0, 0.58 + i * 0.07, -0.245], rot: [0.5, 0, 0], ...DONKER });
      for (const [n, k] of KANTEN) {
        z(`arm${n}`, v.bol(0.11, 16, 12), { pos: [k * 0.42, 0.82, 0], ...STAAL }); z(`arm${n}`, v.slang([[k * 0.44, 0.8, 0], [k * 0.56, 0.68, 0.02], [k * 0.54, 0.52, 0.08]], 0.05, { nu: 8, nv: 10 }), { laag: 'strepen', uv: [1, 5], kleur: '#3b414d', kleur2: '#7d8798', relief: 1, ruw: 0.7 });
        z(`arm${n}`, v.staaf(0.085, 0.1, 0.12, 14), { pos: [k * 0.54, 0.48, 0.09], kleur, laag: 'metaal', maat: 0.4, ruw: 0.4, metaal: 0.25 });
        for (const a of [-0.9, 0.3, 1.5]) z(`arm${n}`, v.slang([[0, 0, 0], [0.06, -0.05, 0], [0.035, -0.13, 0]], [0.035, 0.032, 0.022], { nu: 4, nv: 7 }), { pos: [k * 0.54, 0.43, 0.09], rot: [0, a * 2, 0], ...STAAL });
        z(`been${n}`, v.staaf(0.075, 0.075, 0.26, 14), { pos: [k * 0.19, 0.3, 0], ...STAAL }); z(`been${n}`, v.bol(0.095, 12, 8), { pos: [k * 0.19, 0.28, 0.01], ...DONKER });
        z(`been${n}`, v.blok(0.29, 0.16, 0.42, 0.06, 2), { pos: [k * 0.2, 0.13, 0.05], maat: 0.4, ...plaat }); z(`been${n}`, v.blok(0.3, 0.07, 0.44, 0.02, 1), { pos: [k * 0.2, 0.035, 0.05], ...RUBBER });
        for (let i = 0; i < 5; i++) z(`been${n}`, v.blok(0.32, 0.05, 0.035, 0.01, 1), { pos: [k * 0.2, 0.03, -0.13 + i * 0.09], ...RUBBER });
      }
      z('antenne', v.staaf(0.018, 0.012, 0.22, 8), { pos: [0.18, 1.62, 0], ...STAAL }); z('antenne', v.slang(Array.from({ length: 13 }, (_, i) => [0.18 + cos(i * 1.57) * 0.035, 1.55 + i * 0.009, sin(i * 1.57) * 0.035]), 0.008, { nu: 30, nv: 4 }), { kleur: '#e08a3a', metaal: 0.8, ruw: 0.3 }); z('antenne', v.bol(0.06, 14, 10), { pos: [0.18, 1.75, 0], kleur: '#ff5a3c', gloei: 1.1 });
    },
    extra(B, { t, g, fase, dicht, st }) { B.ogen.scale.y = Math.max(0.08, 1 - dicht); B.ogen.position.y = B.ogen.userData.y0 + (st === 'baal' ? -0.05 : 0); B.antenne.rotation.z = sin(t * 3) * 0.05 + sin(fase * 2) * 0.12 * g; },
  },
  // Eenwieler: band met noppen, geveerde vork, één grote lens, rotor en een vlaggetje.
  wielo: {
    botten: { wiel: ['', 0, 0.37, 0], kop: ['', 0, 0.95, 0], lens: ['kop', 0, 1.25, 0.3], rotor: ['kop', 0, 1.66, 0], vlag: ['', 0, 0.9, -0.24], ...ledematen([0.3, 0.98, 0.02]) },
    bouw(z, v, kleur, THREE) {
      const plaat = { laag: 'metaal', kleur: '#ffcb1c', kleur2: '#a5740c', ruw: 0.35, metaal: 0.08 };
      z('wiel', v.ring(0.265, 0.1, 32, 12), { pos: [0, 0.37, 0], rot: [0, PI / 2, 0], schaal: [1, 1, 1.15], ...RUBBER });
      for (let i = 0; i < 18; i++) { const a = i / 18 * 2 * PI; for (const k of [-1, 1]) z('wiel', v.blok(0.085, 0.045, 0.06, 0.012, 1), { pos: [k * 0.05, 0.37 + cos(a + k * 0.09) * 0.35, sin(a + k * 0.09) * 0.35], rot: [a + k * 0.09, k * 0.35, 0], ...RUBBER }); }
      for (const k of [-1, 1]) { z('wiel', v.ring(0.19, 0.022, 28, 6), { pos: [k * 0.075, 0.37, 0], rot: [0, PI / 2, 0], ...STAAL }); z('wiel', v.staaf(0.07, 0.05, 0.05, 14), { pos: [k * 0.11, 0.37, 0], rot: [0, 0, -k * PI / 2], kleur: '#ff6a3c', ruw: 0.35 }); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI; z('wiel', v.staaf(0.012, 0.012, 0.19, 5), { pos: [(i % 2 ? 1 : -1) * 0.04, 0.37 + cos(a) * 0.1, sin(a) * 0.1], rot: [a, 0, 0], ...STAAL }); }
      // spatbord, vork en veren
      z('romp', v.rooster(10, 6, (u, w) => { const a = -0.9 + u * 2.2, d = w * 2 - 1; return [d * 0.155, 0.37 + cos(a) * (0.43 - d * d * 0.03), -sin(a) * (0.43 - d * d * 0.03)]; }), { ...plaat, tint: null }); z('romp', v.rooster(10, 6, (u, w) => { const a = -0.9 + u * 2.2, d = 1 - w * 2; return [d * 0.155, 0.37 + cos(a) * (0.42 - d * d * 0.03), -sin(a) * (0.42 - d * d * 0.03)]; }), DONKER);
      for (const k of [-1, 1]) { z('romp', v.slang([[k * 0.19, 0.35, 0], [k * 0.2, 0.55, 0], [k * 0.16, 0.84, 0]], [0.042, 0.036, 0.045], { nu: 6, nv: 8 }), STAAL); z('romp', v.slang(Array.from({ length: 19 }, (_, i) => [k * 0.2 + cos(i * 1.2) * 0.058, 0.56 + i * 0.012, sin(i * 1.2) * 0.058]), 0.013, { nu: 44, nv: 5 }), { kleur: '#ff6a3c', ruw: 0.4, metaal: 0.3 }); }
      z('kop', v.draai([[0.1, 0.8], [0.21, 0.8], [0.25, 0.86], [0.27, 0.98], [0.32, 1.02], [0.33, 1.06]], 28), { maat: 0.5, ...plaat }); z('kop', v.ring(0.33, 0.028, 32, 8), { pos: [0, 1.06, 0], rot: [PI / 2, 0, 0], ...STAAL });
      // kop: een liggende ton met oranje doppen, donkere band, twee staande lampogen en een rooster
      const dwars = [0, 0, PI / 2], om = (q, a) => [1.3 + sin(a) * q, cos(a) * q], band = (b, q, a0, a1) => v.rooster(4, 14, (u, w) => { const [y, d] = om(q, a0 + w * (a1 - a0)); return [(0.5 - u) * b, y, d]; });
      z('kop', v.staaf(0.34, 0.34, 0.78, 36), { pos: [0, 1.3, 0], rot: dwars, maat: 0.62, ...plaat });
      for (const k of [-1, 1]) {
        z('kop', v.bol(0.34, 26, 10), { pos: [k * 0.39, 1.3, 0], schaal: [0.3, 1, 1], laag: 'metaal', maat: 0.46, kleur: '#ff6a3c', kleur2: '#a83a14', ruw: 0.35 }); z('kop', v.ring(0.2, 0.02, 24, 5), { pos: [k * 0.475, 1.3, 0], rot: [0, PI / 2, 0], kleur: '#fff3dc', ruw: 0.4 }); z('kop', v.ring(0.345, 0.022, 36, 8), { pos: [k * 0.385, 1.3, 0], rot: [0, PI / 2, 0], ...STAAL }); z('kop', v.staaf(0.1, 0.1, 0.06, 16), { pos: [k * 0.49, 1.3, 0], rot: dwars, ...STAAL });
        for (let i = 0; i < 9; i++) { const a = i / 9 * 2 * PI; z('kop', v.bol(0.018, 7, 5), { pos: [k * 0.335, 1.3 + sin(a) * 0.342, cos(a) * 0.342], ...STAAL }); }
        z('lens', v.bol(0.1, 18, 12), { pos: [k * 0.145, 1.34, 0.335], schaal: [0.62, 1.2, 0.35], kleur: '#8dffb0', gloei: 0.9 }); z('lens', v.bol(0.05, 12, 8), { pos: [k * 0.145 - 0.012, 1.365, 0.362], schaal: [0.6, 1.1, 0.35], kleur: '#fefefe', gloei: 1.1 });
      }
      z('kop', band(0.58, 0.352, -0.34, 0.56), { kleur: '#101a30', ruw: 0.08 }); for (const a of [-0.36, 0.58]) { const [y, d] = om(0.352, a); z('kop', v.staaf(0.016, 0.016, 0.6, 8), { pos: [0, y, d], rot: dwars, ...STAAL }); }
      for (let i = 0; i < 6; i++) { const [y, d] = om(0.345, -0.66); z('kop', v.blok(0.032, 0.1, 0.03, 0.01, 1), { pos: [(i - 2.5) * 0.06, y, d], rot: [0.66, 0, 0], ...DONKER }); }
      // rotor, koplampjes, armen, vlag
      z('kop', v.staaf(0.05, 0.035, 0.12, 12), { pos: [0, 1.68, 0], ...DONKER }); z('rotor', v.bol(0.045, 12, 8), { pos: [0, 1.745, 0], kleur: '#ff6a3c', ruw: 0.3 });
      for (let i = 0; i < 3; i++) z('rotor', v.blad(0.34, 0.13, { dik: 0.008, krul: 0.06, nu: 5, nv: 2, punt: 0 }), { pos: [0, 1.735, 0], rot: [PI / 2 - 0.15, i * 2 * PI / 3, 0, 'YXZ'], ...STAAL, tint: (c, p, _, l) => { if (l.y > 0.23) c.set('#ff6a3c'); } });
      for (const [n, k] of KANTEN) {
        z(`arm${n}`, v.bol(0.075, 14, 10), { pos: [k * 0.31, 0.97, 0.02], ...DONKER }); z(`arm${n}`, v.slang([[k * 0.32, 0.96, 0.02], [k * 0.5, 0.88, 0.06], [k * 0.56, 0.72, 0.16]], 0.035, { nu: 8, nv: 8 }), STAAL);
        z(`arm${n}`, v.slang([[k * 0.56, 0.74, 0.14], [k * 0.57, 0.62, 0.25]], 0.05, { nu: 5, nv: 10 }), { laag: 'strepen', uv: [1, 3], relief: 1, kleur: '#ff6a3c', kleur2: '#b93f1c', ruw: 0.85 }); z(`arm${n}`, v.bol(0.06, 10, 8), { pos: [k * 0.57, 0.61, 0.26], ...RUBBER });
      }
      z('vlag', v.slang([[0, 0.86, -0.24], [0, 1.1, -0.42], [0, 1.42, -0.52]], 0.011, { nu: 6, nv: 5 }), STAAL); z('vlag', v.slang([[0.0, 1.38, -0.52], [0.02, 1.34, -0.62], [-0.02, 1.33, -0.72]], [0.1, 0.07, 0.01], { nu: 7, nv: 8, plat: 0.14 }), { kleur: '#ff5d6c', laag: 'strepen', maat: 0.12, kleur2: '#fff3dc', ruw: 0.8 });
    },
    extra(B, { t, fase, g, dicht }) { B.wiel.rotation.x = fase * 0.8; B.rotor.rotation.y = t * (6 + g * 20); B.vlag.rotation.x = -g * 0.25 + sin(t * 4) * 0.05; B.vlag.rotation.y = sin(t * 5) * 0.18; B.lens.scale.y = Math.max(0.1, 1 - dicht); B.lens.rotation.y = sin(t * 0.9) * 0.1; },
  },
  // Mossteen: gebarsten kei met mosdak, paddenstoelen, varen en een slakje op de schouder.
  mospol: {
    botten: { kop: ['', 0, 0.9, 0], lid: ['kop', 0, 0.94, 0.52], spruit: ['kop', 0.06, 1.38, 0], slak: ['kop', -0.38, 1.27, 0.08], ...ledematen([0.56, 0.86, 0.04], [0.26, 0.3, 0.02]) },
    bouw(z, v, kleur, THREE) {
      const steen = { laag: 'barst', maat: 0.95, kleur: '#9a9c92', kleur2: '#4c4f4c', ruw: 0.95, relief: 1.3 }, mos = new THREE.Color(kleur), mos2 = new THREE.Color('#9ed957');
      z('romp', v.kei(0.66, 4, 0.55, 30, 22), { pos: [0, 0.78, 0], schaal: [1.02, 1.0, 0.86], ...steen, tint: (c, p, n, _, c2) => { const t = glad(0.15, 0.6, n.y + sin(p.x * 9 + p.z * 7) * 0.14) * glad(0.75, 1, p.y); c.lerp(mos, t); c2.lerp(mos2, t); } });
      const r = toeval(12);
      for (let i = 0; i < 26; i++) { const a = i * 2.4, q = sqrt(i / 26), x = cos(a) * q * 0.5, zz = sin(a) * q * 0.42 - 0.04; if (zz > 0.3) continue; z('kop', v.kei(0.15 + r() * 0.07, i, 0, 9, 6), { pos: [x, 1.3 - q * q * 0.24, zz], schaal: [1.1, 0.75, 1.1], laag: 'mos', maat: 0.42, kleur: i % 3 ? kleur : '#4b9434', kleur2: '#93cf4e', ruw: 0.95 }); }
      for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.225; z('kop', v.slang([[0, 0, 0], [0.01, -0.07, 0.02], [0, -0.14 - (i % 3) * 0.045, 0.01]], [0.035, 0.03, 0.008], { nu: 4, nv: 6 }), { pos: [sin(a) * 0.52, 1.17 - abs(a) * 0.05, cos(a) * 0.4 + 0.03], laag: 'mos', maat: 0.2, kleur, kleur2: '#a6e05c', ruw: 0.95 }); }
      for (const k of [-1, 1]) {
        oog(z, v, k * 0.19, 0.94, 0.52, 0.13, { iris: '#3f8f5a', lid: '#85877d', laag: 'barst' });
        z('kop', v.kei(0.11, 20 + k, 0.6, 9, 6), { pos: [k * 0.2, 1.1, 0.5], schaal: [1.5, 0.5, 0.9], rot: [0.2, 0, -k * 0.18], ...steen });
      }
      z('kop', v.slang([[-0.14, 0.73, 0.56], [0, 0.69, 0.59], [0.16, 0.75, 0.55]], 0.024, { nu: 7, nv: 5 }), { kleur: '#35352f' }); for (const x of [-0.05, 0.07]) z('kop', v.blok(0.06, 0.055, 0.035, 0.012, 1), { pos: [x, 0.67, 0.59], kleur: '#e9e4d2', ruw: 0.6 });
      for (const [n, k] of KANTEN) {
        z(`arm${n}`, v.kei(0.16, 7 + k, 0.7, 12, 8), { pos: [k * 0.61, 0.8, 0.05], schaal: [1, 1.15, 1], ...steen }); z(`arm${n}`, v.slang([[k * 0.56, 0.9, 0.04], [k * 0.66, 0.78, 0.17], [k * 0.66, 0.62, 0.12]], 0.022, { nu: 7, nv: 5 }), { kleur: '#4f8f34', laag: 'vezel' });
        z(`arm${n}`, v.kei(0.21, 9 + k, 0.7, 14, 9), { pos: [k * 0.63, 0.56, 0.12], ...steen }); z(`arm${n}`, v.kei(0.1, 30 + k, 0, 8, 5), { pos: [k * 0.66, 0.92, 0.03], schaal: [1.3, 0.6, 1.3], laag: 'mos', maat: 0.2, kleur, kleur2: '#a6e05c' });
        z(`been${n}`, v.kei(0.27, 11 + k, 0.7, 14, 9), { pos: [k * 0.27, 0.205, 0.05], schaal: [1, 0.85, 1.2], ...steen });
      }
      // paddenstoelen, spruit, slak
      for (const [x, y, zz, s] of [[0.33, 1.27, 0.1, 1], [0.44, 1.17, 0.0, 0.7], [0.24, 1.33, -0.14, 0.8]]) { z('kop', v.slang([[0, 0, 0], [0.01, 0.08, 0], [0, 0.15, 0]], [0.035, 0.028, 0.03], { nu: 4, nv: 7 }), { pos: [x, y, zz], schaal: s, kleur: '#f6ead0' }); z('kop', v.draai([[0.02, 0.1], [0.095, 0.105], [0.1, 0.13], [0.075, 0.18], [0.035, 0.205], [0, 0.21]], 14), { pos: [x, y, zz], schaal: s, laag: 'stippen', maat: 0.13, kleur: '#f0843a', kleur2: '#fff1d8', ruw: 0.5 }); }
      z('spruit', v.slang([[0.06, 1.34, 0], [0.04, 1.5, 0.01], [0.09, 1.62, 0.02]], [0.03, 0.022, 0.016], { nu: 6, nv: 6 }), { kleur: '#63a83a' });
      for (const [a, l] of [[-1.05, 0.24], [0.75, 0.28]]) z('spruit', v.blad(l, 0.15, { dik: 0.01, krul: 0.4, nu: 6, nv: 2 }), { pos: [0.09, 1.6, 0.02], rot: [0.2, 0, a], laag: 'blad', uv: [1, 1], kleur: '#8ed34a', kleur2: '#d9f59a', ruw: 0.5 });
      z('slak', v.slang([[-0.3, 1.25, 0.12], [-0.4, 1.245, 0.14], [-0.5, 1.27, 0.17], [-0.53, 1.33, 0.18]], [0.02, 0.04, 0.036, 0.03], { nu: 7, nv: 7 }), { kleur: '#f2c98d', ruw: 0.4 }); z('slak', v.slang(Array.from({ length: 15 }, (_, i) => { const a = i * 0.62, q = 0.095 * (1 - i / 17); return [-0.4 + cos(a) * q, 1.345 + sin(a) * q, 0.14 + i * 0.003]; }), [0.045, 0.04, 0.03, 0.02], { nu: 22, nv: 7 }), { laag: 'strepen', uv: [1, 6], kleur: '#e0567a', kleur2: '#ffd9a6', ruw: 0.35 });
      for (const k of [-1, 1]) { z('slak', v.staaf(0.006, 0.006, 0.06, 4), { pos: [-0.54, 1.38, 0.18 + k * 0.02], rot: [k * 0.3, 0, 0.3], kleur: '#f2c98d' }); z('slak', v.bol(0.013, 6, 4), { pos: [-0.55, 1.41, 0.18 + k * 0.03], kleur: ZWART }); }
    },
    extra(B, { t, g, fase }) { B.spruit.rotation.z = sin(t * 1.8) * 0.14 + sin(fase) * 0.25 * g; B.spruit.rotation.x = -g * 0.3; B.slak.rotation.z = sin(t * 0.9) * 0.08; },
  },
  // Drie-oog: glanzende drilpudding met druipranden, noppen, gloeiend voelsprietje en een strik.
  wiebel: {
    botten: { kop: ['', 0, 0.8, 0], lid: ['kop', 0, 0.97, 0.35], lid2: ['kop', 0, 1.2, 0.27], spriet: ['kop', 0, 1.36, 0], rok: ['', 0, 0.3, 0], ...ledematen([0.48, 0.68, 0.06]) },
    bouw(z, v, kleur, THREE) {
      const drop = { laag: 'ruis', maat: 1.2, kleur, kleur2: '#a877ee', ruw: 0.14, relief: 0.15, gloei: 0.06 }, top = new THREE.Color('#b98cff'), onder = new THREE.Color('#5a2ba6');
      const verloop = (c, p) => { c.lerp(onder, glad(0.55, 0.05, p.y) * 0.7); c.lerp(top, glad(0.9, 1.45, p.y) * 0.5); };
      z('romp', v.romp([[0.06, 0.1, 0.1], [0.1, 0.5, 0.47], [0.26, 0.57, 0.53], [0.5, 0.54, 0.5], [0.72, 0.46, 0.43], [0.84, 0.43, 0.4], [1.0, 0.43, 0.4], [1.2, 0.36, 0.33], [1.36, 0.2, 0.19], [1.44, 0.02, 0.02]], { nu: 28, nv: 32 }), { ...drop, tint: verloop });
      for (let i = 0; i < 11; i++) { const a = i / 11 * 2 * PI + 0.28, l = cos(a) > 0.6 ? 0 : 0.1 + (i * 5 % 4) * 0.035; z('romp', v.slang([[sin(a) * 0.42, 0.84, cos(a) * 0.39], [sin(a) * 0.485, 0.77, cos(a) * 0.455], [sin(a) * 0.515, 0.72 - l, cos(a) * 0.48]], [0.07, 0.06, 0.05], { nu: 5, nv: 8 }), { ...drop, kleur: '#a877ee' }); }
      z('romp', v.slang(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * 2 * PI; return [sin(a) * 0.425, 0.84, cos(a) * 0.395]; }), 0.055, { nu: 30, nv: 7 }), { ...drop, kleur: '#a877ee' });
      for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * 2 * PI, x = sin(a), c = cos(a); z('rok', v.slang([[x * 0.4, 0.22, c * 0.38], [x * 0.58, 0.13, c * 0.54], [x * 0.66, 0.05, c * 0.61]], [0.13, 0.11, 0.06], { nu: 5, nv: 9 }), { ...drop, tint: verloop }); for (const q of [0.52, 0.6]) z('rok', v.bol(0.022, 7, 5), { pos: [x * q, 0.245 - (q - 0.5) * 0.55, c * q * 0.93], schaal: [1, 0.6, 1], kleur: '#e7d2ff', ruw: 0.3 }); }
      for (let i = 0; i < 20; i++) { const a = PI * 0.35 + i * 0.66, y = 0.32 + (i * 7 % 10) * 0.045; if (cos(a) > 0.55) continue; z('romp', v.bol(0.03 + (i % 4) * 0.013, 9, 6), { pos: [sin(a) * 0.53 * (1 - (y - 0.3) * 0.25), y, cos(a) * 0.49 * (1 - (y - 0.3) * 0.25)], schaal: [1, 1, 1], kleur: '#d9bcff', ruw: 0.15, gloei: 0.12 }); }
      for (const k of [-1, 1]) oog(z, v, k * 0.2, 0.97, 0.35, 0.13, { iris: '#1f9fb0', lid: '#9a63e6' });
      oog(z, v, 0.0001, 1.2, 0.27, 0.12, { iris: '#e8a21c', lid: '#9a63e6', lidBot: 'lid2' });
      z('romp', v.slang([[-0.2, 0.72, 0.43], [-0.1, 0.63, 0.49], [0.1, 0.63, 0.49], [0.2, 0.72, 0.43]], [0.02, 0.05, 0.05, 0.02], { nu: 12, nv: 8 }), { kleur: '#341457', ruw: 0.3 }); for (const [x, s] of [[-0.08, 1], [0.09, 0.8]]) z('romp', v.kegel(0.035 * s, 0.08 * s, 6), { pos: [x, 0.665, 0.525], rot: [PI, 0, 0], kleur: '#fefdf5', ruw: 0.3 });
      for (const [n, k] of KANTEN) { z(`arm${n}`, v.slang([[k * 0.42, 0.7, 0.05], [k * 0.6, 0.6, 0.12], [k * 0.63, 0.44, 0.2], [k * 0.57, 0.36, 0.26]], [0.095, 0.07, 0.06, 0.085], { nu: 10, nv: 10 }), { ...drop }); for (let i = 0; i < 3; i++) z(`arm${n}`, v.bol(0.042, 8, 6), { pos: [k * 0.57 + (i - 1) * 0.06, 0.31, 0.3], kleur: '#c9a3ff', ruw: 0.15 }); }
      z('spriet', v.slang([[0, 1.36, 0], [0.02, 1.5, -0.03], [0.1, 1.6, -0.02], [0.17, 1.62, 0.05]], [0.085, 0.045, 0.03, 0.025], { nu: 9, nv: 9 }), { ...drop }); z('spriet', v.bol(0.085, 16, 12), { pos: [0.18, 1.63, 0.07], kleur: '#ffe27a', gloei: 1.3 }); z('spriet', v.ring(0.045, 0.016, 12, 6), { pos: [0.155, 1.625, 0.02], rot: [0.9, 0.9, 0], kleur: '#d9bcff' });
      // strik
      for (const k of [-1, 1]) z('romp', v.slang([[k * 0.02, 0.5, 0.52], [k * 0.12, 0.51, 0.53], [k * 0.2, 0.5, 0.49]], [0.03, 0.085, 0.095], { nu: 5, nv: 8, plat: 0.4 }), { laag: 'stippen', maat: 0.12, kleur: '#ffcf33', kleur2: '#f0503c', ruw: 0.85 }); z('romp', v.bol(0.042, 10, 8), { pos: [0, 0.5, 0.545], kleur: '#f0503c', laag: 'stof', maat: 0.08 });
    },
    extra(B, { t, g, fase }) { B.spriet.rotation.z = sin(t * 2.6) * 0.14 - sin(fase) * 0.3 * g; B.spriet.rotation.x = sin(t * 2.1) * 0.1 - g * 0.3; const w = 1 + sin(t * 3.1) * 0.02 + abs(sin(fase)) * 0.07 * g; B.rok.scale.set(w, 1, w); B.rok.rotation.y = sin(fase) * 0.16 * g; },
  },
  // Vonkgeest: vlammen in lagen, gloeiende barsten, houtskoolhanden en een ijzeren lantaarnband.
  knetter: {
    botten: { kop: ['', 0, 0.85, 0], lid: ['kop', 0, 1.03, 0.35], vlam: ['kop', 0, 1.15, -0.02], vlamL: ['kop', -0.2, 1.1, -0.05], vlamR: ['kop', 0.2, 1.1, -0.05], staart: ['', 0, 0.5, -0.3], ...ledematen([0.42, 0.78, 0.04], [0.19, 0.32, 0]) },
    bouw(z, v, kleur, THREE) {
      const geel = new THREE.Color('#ffd84a'), oranje = new THREE.Color('#ff7a1a'), rood = new THREE.Color(kleur), kool = { laag: 'barst', maat: 0.42, kleur: '#3a2a2c', kleur2: '#ff8a1f', gloei: -1.8, ruw: 0.95 };
      const vuur = (h0, h1) => (c, p, n, l, c2) => { const t = klem((l.y - h0) / (h1 - h0)); c.copy(rood).lerp(oranje, glad(0.15, 0.6, t)).lerp(geel, glad(0.6, 1, t)); c2.copy(c).lerp(geel, 0.45); };
      z('romp', v.romp([[0.26, 0.03, 0.03], [0.3, 0.22, 0.2], [0.46, 0.38, 0.34], [0.7, 0.45, 0.4], [0.95, 0.43, 0.38], [1.16, 0.32, 0.29], [1.32, 0.16, 0.15], [1.4, 0.02, 0.02]], { nu: 24, nv: 28 }), { laag: 'vezel', maat: 0.8, kleur, kleur2: '#ff9a2e', ruw: 0.6, gloei: 0.28, tint: (c, p, n, _, c2) => { const t = glad(0.35, 0.85, n.z - abs(p.x) * 0.7) * glad(0.95, 0.72, p.y); c.lerp(geel, t * 0.9); c2.lerp(geel, t); } });
      const tong = (bot, pos, h, r0, buig, lig = 0.38) => z(bot, v.slang([[0, -0.06, 0], [buig * 0.25, h * 0.4, -0.02], [-buig * 0.15, h * 0.72, -0.05], [buig * 0.5, h, -0.03]], [r0, r0 * 0.86, r0 * 0.45, 0.006], { nu: 10, nv: 10 }), { pos, laag: 'vezel', maat: 0.5, kleur, kleur2: '#ffc23c', ruw: 0.6, gloei: lig, tint: vuur(0, h) });
      tong('vlam', [0, 1.14, -0.04], 0.62, 0.21, 0.16); tong('vlamL', [-0.18, 1.1, -0.06], 0.46, 0.16, -0.16); tong('vlamR', [0.18, 1.1, -0.06], 0.5, 0.16, 0.2);
      tong('vlamL', [-0.33, 0.96, -0.08], 0.34, 0.12, -0.14); tong('vlamR', [0.33, 0.96, -0.08], 0.32, 0.12, 0.14); tong('vlam', [0, 1.1, -0.22], 0.44, 0.16, -0.1); tong('vlam', [0.06, 1.24, 0.13], 0.26, 0.09, 0.12, 0.7); tong('vlam', [-0.07, 1.22, 0.14], 0.2, 0.075, -0.1, 0.7);
      for (let i = 0; i < 5; i++) { const a = PI + (i - 2) * 0.55; z('romp', v.slang([[0, 0, 0], [0, 0.14, 0.02], [0, 0.27, -0.05]], [0.1, 0.065, 0.006], { nu: 5, nv: 7 }), { pos: [sin(a) * 0.38, 0.72 + (i % 2) * 0.14, cos(a) * 0.33], richt: [sin(a) * 0.9, 0.8, cos(a) * 0.9], laag: 'vezel', maat: 0.4, kleur, kleur2: '#ffc23c', gloei: 0.35, tint: vuur(0, 0.27) }); }
      z('staart', v.slang([[0, 0.5, -0.26], [0, 0.42, -0.45], [0.04, 0.52, -0.6], [-0.02, 0.7, -0.66]], [0.13, 0.1, 0.06, 0.005], { nu: 10, nv: 9 }), { laag: 'vezel', maat: 0.5, kleur: '#ff7a1a', kleur2: '#ffd84a', gloei: 0.5, tint: (c, p) => c.copy(rood).lerp(geel, glad(-0.3, -0.64, p.z)) });
      for (const k of [-1, 1]) {
        oog(z, v, k * 0.17, 1.03, 0.33, 0.13, { iris: '#b8260f', lid: '#a3221c' });
        z('kop', v.slang([[k * 0.06, 1.16, 0.44], [k * 0.17, 1.21, 0.43], [k * 0.3, 1.24, 0.35]], [0.028, 0.038, 0.012], { nu: 6, nv: 7 }), { ...kool, gloei: 0 });
      }
      z('kop', v.slang([[-0.15, 0.85, 0.39], [-0.05, 0.795, 0.43], [0.07, 0.795, 0.43], [0.17, 0.86, 0.385]], [0.016, 0.042, 0.042, 0.014], { nu: 10, nv: 8 }), { kleur: '#5c1210' }); z('kop', v.kegel(0.028, 0.06, 6), { pos: [0.08, 0.815, 0.465], rot: [PI, 0, 0], kleur: '#fff6dc' });
      for (const [n, k] of KANTEN) {
        z(`arm${n}`, v.slang([[k * 0.38, 0.8, 0.03], [k * 0.52, 0.7, 0.08], [k * 0.54, 0.55, 0.16]], [0.085, 0.07, 0.07], { nu: 7, nv: 9 }), { laag: 'vezel', maat: 0.4, kleur: '#ff6a1f', kleur2: '#ffc23c', gloei: 0.35 }); z(`arm${n}`, v.kei(0.15, 5 + k, 0.7, 12, 8), { pos: [k * 0.55, 0.48, 0.19], ...kool }); for (let i = -1; i <= 1; i++) z(`arm${n}`, v.kei(0.06, 8 + i, 0.5, 8, 5), { pos: [k * 0.55 + i * 0.075, 0.39, 0.24], ...kool });
        z(`been${n}`, v.slang([[k * 0.17, 0.38, 0], [k * 0.19, 0.2, 0.02]], [0.1, 0.08], { nu: 3, nv: 9 }), { kleur: '#c9301f', laag: 'vezel', gloei: 0.2 }); z(`been${n}`, v.kei(0.21, 15 + k, 0.7, 14, 9), { pos: [k * 0.2, 0.13, 0.08], schaal: [0.95, 0.8, 1.3], ...kool });
      }
      // ijzeren band met klinknagels en gloeiend ruitje
      z('romp', v.romp([[0.5, 0.40, 0.355], [0.51, 0.428, 0.383], [0.63, 0.463, 0.412], [0.64, 0.44, 0.39]], { nu: 6, nv: 32 }), { laag: 'metaal', maat: 0.3, kleur: '#59606e', kleur2: '#2b2f38', metaal: 0.75, ruw: 0.45 });
      for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * 2 * PI; z('romp', v.bol(0.022, 7, 5), { pos: [sin(a) * 0.452, 0.575, cos(a) * 0.402], ...STAAL }); }
      z('romp', v.blok(0.2, 0.17, 0.05, 0.03, 2), { pos: [0, 0.575, 0.41], kleur: '#d9a13c', metaal: 0.8, ruw: 0.3 }); z('romp', v.blok(0.13, 0.1, 0.04, 0.02, 1), { pos: [0, 0.575, 0.425], kleur: '#fff0a0', gloei: 1.2 }); z('romp', v.blok(0.014, 0.11, 0.03, 0.005, 1), { pos: [0, 0.575, 0.438], kleur: '#d9a13c', metaal: 0.8, ruw: 0.3 });
    },
    extra(B, { t, g, fase, st }) {
      const w = st === 'juich' ? 1.25 : st === 'baal' ? 0.6 : 1;
      for (const [n, f] of [['vlam', 0], ['vlamL', 2], ['vlamR', 4]]) { B[n].scale.set(1, w * (1 + 0.1 * sin(t * 9 + f) + 0.06 * sin(t * 15 + f * 2)), 1); B[n].rotation.z = sin(t * 5 + f) * 0.1; B[n].rotation.x = -g * 0.55 + sin(t * 6 + f) * 0.06; }
      B.staart.rotation.y = sin(t * 4) * 0.3 + sin(fase) * 0.3 * g;
    },
  },
};

export function figuurInfo(id) {
  return FIGUREN.find((f) => f.id === id) ?? null;
}

const GEO = new Map(); // de vorm van een figuur wordt één keer gebouwd en daarna hergebruikt
// Nieuwe THREE.Group met het figuur. Opruimen met ruimOp(groep).
export function maakFiguur(id, THREE) {
  const info = figuurInfo(id);
  if (!info) throw new Error(`onbekend figuur: ${id}`);
  const plan = PLAN[id], plaats = { romp: ['', 0, 0, 0], ...plan.botten }, namen = Object.keys(plaats);
  if (!GEO.has(id)) {
    const b = new Bouwer(THREE); b.bot = [];
    plan.bouw((bot, vorm, o) => b.voeg(vorm, { ...o, bot: namen.indexOf(bot) }), vormen(THREE), info.kleur, THREE);
    GEO.set(id, b.geo());
  }
  const groep = new THREE.Group(), lijf = new THREE.Group(), botten = {};
  groep.name = id; groep.userData.figuur = id; groep.add(lijf); // het id: js/scherm.js zoekt zo de eigen figuur terug
  for (const naam of namen) {
    const [ouder, x, y, z] = plaats[naam], o = ouder ? plaats[ouder] : ['', 0, 0, 0], b = botten[naam] = new THREE.Bone();
    b.position.set(x - o[1], y - o[2], z - o[3]); b.userData.y0 = b.position.y;
    (ouder ? botten[ouder] : lijf).add(b);
  }
  groep.updateMatrixWorld(true);
  const mesh = new THREE.SkinnedMesh(GEO.get(id), kistMateriaal(THREE));
  lijf.add(mesh); mesh.bind(new THREE.Skeleton(Object.values(botten)));
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  for (const n of ['lid', 'lid2']) if (botten[n]) botten[n].rotation.x = -2.5; // ogen open
  const vlek = maakVlek(THREE); groep.add(vlek);
  groep.userData.leef = { botten, lijf, vlek, extra: plan.extra, zaad: FIGUREN.indexOf(info), p: new THREE.Vector3(), t: null, was: null, grond: 0, gang: 0, fase: 0, veer: 0, veerV: 0, los: false, stand: '', standT: 0 };
  return groep;
}

// Haal een object uit de scene en geef geometrie en materiaal vrij. Ook bruikbaar voor het decor van een minigame.
// Gedeelde materialen (userData.gedeeld, uit js/bouw.js) blijven bestaan: opnieuw opbouwen kost op een tablet een hapering.
export function ruimOp(object) {
  object.removeFromParent();
  object.traverse((o) => {
    o.geometry?.dispose();
    o.skeleton?.dispose();
    if (o.isInstancedMesh) o.dispose();
    for (const m of [o.material].flat()) if (m && !m.userData.gedeeld) { m.map?.dispose(); m.dispose(); }
  });
}
