// Alle klanken zelf berekend (geen bestanden): korte effecten en een eigen deuntje. Puur, geen WebAudio.
export const HZ = 22050;
const TAU = 2 * Math.PI;
const toon = (n) => 261.63 * 2 ** (n / 12); // halve tonen vanaf de middelste c

// Aangeslagen toon met boventonen, die van hz naar `naar` kan glijden.
function tik(uit, { van = 0, hz, naar = hz, val = 0.12, sterk = 1, tonen = [[1, 1], [2, 0.3], [3, 0.1]] }) {
  const begin = Math.round(van * HZ);
  let fase = 0;
  for (let i = begin; i < uit.length; i++) {
    const t = (i - begin) / HZ;
    if (t > val * 7) break;
    fase += (TAU * (naar + (hz - naar) * Math.exp(-t / 0.06))) / HZ;
    let s = 0;
    for (const [veel, deel] of tonen) s += deel * Math.sin(fase * veel) * Math.exp((-t * veel) / val);
    uit[i] += s * sterk * Math.min(1, t / 0.005);
  }
}
// Doffe dreun: gefilterde, snel wegstervende korrel onder een zakkende toon.
function dreun(uit) {
  let a = 12345, laag = 0;
  for (let i = 0; i < uit.length; i++) {
    a = (a * 1103515245 + 12345) & 0x7fffffff;
    laag += 0.06 * (a / 0x3fffffff - 1 - laag);
    uit[i] += laag * 2.2 * Math.exp(-i / HZ / 0.13);
  }
  tik(uit, { hz: 190, naar: 45, val: 0.22, sterk: 1.2 });
}

// Deuntje: acht maten, eigen melodietje in f met een huppelende bas. null = rust.
const MELODIE = [
  5, null, 12, 9, 14, null, 12, null, 10, 9, 5, null, 7, null, null, null,
  9, null, 14, 17, 16, null, 12, 9, 10, null, 7, 12, 5, null, null, null,
  17, 16, 12, null, 14, null, 9, null, 10, 14, 17, null, 16, null, 12, null,
  9, 12, 10, null, 7, 4, 7, null, 5, null, 12, null, 5, null, null, null,
];
const BAS = [-19, -14, -17, -12, -15, -14, -19, -12, -10, -15, -14, -12, -17, -12, -19, -19];
const ACHTSTE = 0.23;

const MAAK = {
  knop: [0.15, (u) => tik(u, { hz: toon(12), naar: toon(16), val: 0.04 })],
  tel: [0.3, (u) => tik(u, { hz: toon(7), val: 0.09 })],
  start: [0.6, (u) => { tik(u, { hz: toon(19), val: 0.18 }); tik(u, { hz: toon(12), val: 0.18, sterk: 0.6 }); }],
  punt: [0.4, (u) => { tik(u, { hz: toon(16), val: 0.07 }); tik(u, { van: 0.07, hz: toon(23), val: 0.1 }); }],
  winst: [1.3, (u) => [0, 4, 7, 12, 7, 12].forEach((n, i) => tik(u, { van: i * 0.11, hz: toon(n + 5), val: i === 5 ? 0.3 : 0.12 }))],
  verlies: [0.9, (u) => [7, 3, -2].forEach((n, i) => tik(u, { van: i * 0.18, hz: toon(n), naar: toon(n - 1), val: 0.18 }))],
  boem: [0.9, dreun],
  // Geraakt, gestruikeld of fout: een korte zakkende toon.
  fout: [0.25, (u) => tik(u, { hz: toon(2), naar: toon(-5), val: 0.06 })],
  // Ballon in het rood: een kort, zacht piepje.
  rood: [0.09, (u) => tik(u, { hz: toon(24), val: 0.025, tonen: [[1, 1]] })],
  // Bonusrad: een houten tik en per soort uitkomst een eigen deuntje.
  radtik: [0.06, (u) => tik(u, { hz: toon(31), naar: toon(24), val: 0.012, tonen: [[1, 1], [2.7, 0.5]] })],
  radgoed: [0.9, (u) => [2, 6, 9, 14].forEach((n, i) => tik(u, { van: i * 0.09, hz: toon(n + 5), val: i === 3 ? 0.22 : 0.09 }))],
  radsteel: [0.9, (u) => [12, 11, 8, 12, 18].forEach((n, i) => tik(u, { van: [0, 0.12, 0.24, 0.42, 0.54][i], hz: toon(n), val: i === 4 ? 0.16 : 0.07, tonen: [[1, 1], [3, 0.35]] }))],
  radpech: [1.4, (u) => [4, 3, 2, -5].forEach((n, i) => tik(u, { van: i * 0.24, hz: toon(n - 7), naar: toon(n - 8), val: i === 3 ? 0.3 : 0.13, tonen: [[1, 1], [1.5, 0.4], [2, 0.3]] }))],
  deuntje: [MELODIE.length * ACHTSTE, (u) => {
    MELODIE.forEach((n, i) => { if (n !== null) tik(u, { van: i * ACHTSTE, hz: toon(n), val: 0.14, sterk: 0.7 }); });
    BAS.forEach((n, i) => {
      for (const [d, plus] of [[0, 0], [2, 7]]) tik(u, { van: (i * 4 + d) * ACHTSTE, hz: toon(n + plus), val: 0.16, sterk: d ? 0.45 : 0.8, tonen: [[1, 1], [2, 0.2]] });
    });
  }],
};
export const EFFECTEN = Object.freeze(Object.keys(MAAK));
const PIEK = { deuntje: 0.16, knop: 0.25, tel: 0.3, radtik: 0.22, rood: 0.22 };

export function render(naam) {
  const [duur, maak] = MAAK[naam], uit = new Float32Array(Math.round(duur * HZ));
  maak(uit);
  const staart = Math.round(0.02 * HZ);
  for (let i = 0; i < staart; i++) uit[uit.length - 1 - i] *= i / staart;
  let piek = 0;
  for (const s of uit) piek = Math.max(piek, Math.abs(s));
  for (let i = 0; i < uit.length; i++) uit[i] *= (PIEK[naam] ?? 0.4) / piek;
  return uit;
}
