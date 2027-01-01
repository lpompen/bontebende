// Het feestterrein: achtergrond van start, figuurkeuze, lobby en podium. Alleen beeld.
import { bloem, Bouwer, graspol, klok, maakGrond, maakHorizon, maakPubliek, mix, strooi, stukken, toeval, vormen, zetThema } from './bouw.js';
import { ruimOp } from './figuren.js';

const { sin, cos, PI, hypot } = Math;
const THEMA = {
  zenit: '#2b6fd0', midden: '#86c5f2', kim: '#ffe3b8', zon: [-5, 8, 7], zonKleur: '#ffdfae', zonKracht: 3.4, gloed: [-0.95, 0.3, -1], gloedKleur: '#ffcf8a',
  hemel: '#d3e8ff', bodem: '#8fa35c', vulKracht: 0.45, rand: '#ffd0a0', randKracht: 1.5, mist: [40, 300], mistKleur: '#cfe2ee', wolk: 0.85, schaduw: 7,
};

/** straal: halve breedte van het houten podium. Geeft { groep, zet(), weg() }; zet elk beeld aanroepen. */
export function maakFeest(THREE, scene, straal = 2.2) {
  const thema = zetThema(THREE, scene, THEMA), groep = new THREE.Group(), v = vormen(THREE), s = stukken(THREE), b = new Bouwer(THREE), l = new Bouwer(THREE), r = toeval(21);
  scene.add(groep);
  groep.add(maakGrond(THREE, { laag: 'gras', kleur: '#549c38', kleur2: '#96cf52', vlak: 12, heuvel: 2.6, y: -0.55 }), maakHorizon(THREE, 'bomen', { kleur: '#4a8d47', kleur2: '#86bb55', straal: 62, hoogte: 9, y: -1 }), maakHorizon(THREE, 'bergen', { kleur: '#8fa0c4', kleur2: '#6d7ba3', top: '#f6f4f0', straal: 120, hoogte: 30, y: -2, zaad: 3 }));

  // houten podium met rand, lampjes en trapje
  b.voeg(v.staaf(straal, straal, 0.12, 48), { pos: [0, -0.06, 0], laag: 'hout', maat: 1.3, kleur: '#c98f55', kleur2: '#8d5a2f', ruw: 0.7 });
  b.voeg(v.draai([[straal - 0.03, -0.55], [straal + 0.05, -0.5], [straal + 0.06, -0.12], [straal + 0.1, -0.09], [straal + 0.1, 0.005], [straal + 0.02, 0.03], [straal - 0.07, 0.005]], 48), { laag: 'strepen', uv: [14, 1, true], kleur: '#e8484f', kleur2: '#fff1d6', ruw: 0.6, tint: (k, p, n, q, k2) => { if (p.y > -0.1) { k.set('#ffc93c'); k2.copy(k); } } });
  const lampen = Math.round(straal * 11);
  for (let i = 0; i < lampen; i++) { const a = i / lampen * 2 * PI; b.voeg(v.bol(0.055, 12, 10), { pos: [cos(a) * (straal + 0.13), -0.045, sin(a) * (straal + 0.13)], kleur: i % 2 ? '#fff3c4' : '#ffd36b', gloei: 0.5 }); }

  // tenten met gestreept doek, schulprand en vlag
  const tent = (x, z, m, k1, draai) => {
    const y = -0.5, p = (a, q, c) => [x + (cos(draai) * a + sin(draai) * c) * m, y + q * m, z + (-sin(draai) * a + cos(draai) * c) * m], doek = { kleur: k1, kleur2: '#fff3df', laag: 'strepen', uv: [12, 1, true], ruw: 0.9 };
    b.voeg(v.draai([[1.7, 1.5], [1.28, 1.78], [0.75, 2.2], [0.3, 2.75], [0.03, 3.15]].map(([q, h]) => [q * m, h * m]), 48), { pos: [x, y, z], rot: [0, draai, 0], ...doek });
    b.voeg(v.draai([[1.5, 0], [1.5, 1.55]].map(([q, h]) => [q * m, h * m]), 48), { pos: [x, y, z], rot: [0, draai, 0], ...doek });
    for (let i = 0; i < 24; i++) { const a = (i + 0.5) / 24 * 2 * PI + draai; b.voeg(v.bol(0.21 * m, 8, 6), { pos: [x + sin(a) * 1.68 * m, y + 1.47 * m, z + cos(a) * 1.68 * m], rot: [0, a, 0], schaal: [1, 0.8, 0.14], kleur: i % 2 ? '#fff3df' : k1, laag: 'stof' }); }
    b.voeg(v.rooster(1, 10, (u, w) => { const a = (w - 0.5) * 0.75; return [sin(a) * 1.53 * m, u * 1.3 * m * (1 - (w * 2 - 1) ** 4 * 0.5), cos(a) * 1.53 * m]; }), { pos: [x, y, z], rot: [0, draai, 0], kleur: '#4a2b3e', ruw: 1 });
    s.vlag(b, l, p(0, 3.05, 0), 0.9 * m, k1);
  };
  tent(-5.6, -7.5, 1.25, '#e8484f', 0.5); tent(7.5, -11, 1.5, '#2f9fb8', -0.35); tent(-12.5, -12, 1.3, '#f0a62c', 0.4);

  // bomen, struiken, keien, tonnen en slingers
  for (const [x, z, m, k] of [[-9.2, -4.4, 1.25, 0], [-3.2, -14, 1.6, 1], [3.6, -15, 1.35, 0], [12.5, -6.5, 1.5, 1], [-15, -6, 1.5, 0], [17, -13, 1.9, 0], [-20, -14, 2, 1]]) s.boom(b, [x, -0.5, z], m, Math.round(x * 3 + 90), k ? { kleur: '#6aa83a', kleur2: '#b7d94e' } : {});
  for (const [x, z, k] of [[-3.9, -3.4, '#ff8fb8'], [4.6, -4.6, '#ffd23f'], [-7.4, -2.6, '#fefefe'], [8.6, -5.2, '#ff8fb8'], [0.6, -8.8, '#ffd23f'], [-10.5, -8.2, '#b98cff']]) s.struik(b, [x, -0.5, z], 1.15, Math.round(x * 7 + 99), { bloem: k });
  for (const [x, z, m] of [[-2.9, -4.2, 0.7], [5.6, -3.4, 0.9], [-6, -1.9, 0.6], [3.5, 2.6, 0.45]]) s.kei(b, [x, -0.5, z], m, Math.round(x * 5 + 60), { mos: '#6fa53f' });
  s.ton(b, [3.4, -0.5, -3.1], 1.05); s.ton(b, [4.1, -0.5, -3.5], 1, '#8f5a30'); s.ton(b, [-4.2, -0.5, -2.2], 0.95, '#b5793f');
  const palen = [[-4.4, -4.6], [-0.9, -6], [3, -6], [6.4, -4.4]];
  for (const [x, z] of palen) { b.voeg(v.staaf(0.07, 0.05, 3.5, 10), { pos: [x, 1.2, z], laag: 'strepen', uv: [1, 7], kleur: '#fff3df', kleur2: '#e8484f', ruw: 0.6 }); b.voeg(v.bol(0.11, 12, 8), { pos: [x, 3, z], kleur: '#ffc93c', metaal: 0.6, ruw: 0.3 }); }
  for (let i = 0; i < 3; i++) s.slinger(b, l, [palen[i][0], 2.9, palen[i][1]], [palen[i + 1][0], 2.9, palen[i + 1][1]], { n: 10, door: 0.65, maat: 0.42 });
  for (const [x, z] of [[-2.9, 0.4], [3.1, 0.2]]) s.lantaarn(b, [x, -0.5, z], 1.9);

  groep.add(b.mesh(), l.mesh({ dubbel: true }));

  // gras en bloemen rond het podium
  const buiten = (n, rMin, rMax) => Array.from({ length: n }, () => { const a = r() * 2 * PI, q = mix(rMin, rMax, r() ** 1.3); return [cos(a) * q, -0.56, sin(a) * q]; });
  groep.add(strooi(THREE, graspol(THREE), buiten(520, straal + 0.25, 11).map(([x, y, z]) => [x, y, z, 0.7 + r() * 0.8, r() * 6]), { dubbel: true, schaduw: false }));
  groep.add(strooi(THREE, bloem(THREE), buiten(110, straal + 0.4, 9).map(([x, y, z], i) => [x, y, z, 0.9 + r() * 0.6, r() * 6, ['#ffffff', '#ffd23f', '#ff8fb8', '#b98cff'][i % 4]]), { dubbel: true, schaduw: false }));
  groep.add(maakPubliek(THREE, Array.from({ length: 22 }, (_, i) => { const a = -PI / 2 + (i - 10.5) * 0.15 + (r() - 0.5) * 0.06, q = straal + 3.1 + (i % 2) * 0.75 + r() * 0.3, x = cos(a) * q, z = sin(a) * q; return [x, -0.53, z, 1.05 + r() * 0.35, Math.atan2(-x, -z)]; })));

  // reuzenrad: draait langzaam achter de tenten
  const rad = new THREE.Group(), w = new Bouwer(THREE), voet = new Bouwer(THREE), R = 4.3;
  for (const z of [-0.45, 0.45]) { w.voeg(v.ring(R, 0.08, 48, 6), { pos: [0, 0, z], kleur: '#fff3df', ruw: 0.5 }); w.voeg(v.ring(R * 0.55, 0.05, 36, 6), { pos: [0, 0, z], kleur: '#ffc93c', ruw: 0.5 }); }
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * 2 * PI, x = cos(a), y = sin(a), k = ['#e8484f', '#2f9fb8', '#ffc93c', '#8b55d6'][i % 4];
    for (const z of [-0.45, 0.45]) w.voeg(v.staaf(0.035, 0.035, R, 6), { pos: [x * R / 2, y * R / 2, z], rot: [0, 0, a - PI / 2], kleur: '#f2e6d2' });
    w.voeg(v.bol(0.5, 16, 12), { pos: [x * R, y * R, 0], rot: [0, 0, 0], laag: 'strepen', maat: 0.5, kleur: k, kleur2: '#fff3df', ruw: 0.45 });
    for (let j = 0; j < 3; j++) { const q = a + j * PI / 18; w.voeg(v.bol(0.07, 6, 5), { pos: [cos(q) * R, sin(q) * R, 0.55], kleur: '#fff0b8', gloei: 1.5 }); }
  }
  w.voeg(v.staaf(0.45, 0.45, 1.2, 20), { rot: [PI / 2, 0, 0], kleur: '#e8484f', laag: 'metaal', ruw: 0.4 });
  for (const z of [-0.75, 0.75]) for (const k of [-1, 1]) voet.voeg(v.staaf(0.14, 0.1, hypot(5.3, 2.2), 8), { pos: [k * 1.1, -2.6, z], rot: [0, 0, k * 0.4], laag: 'metaal', kleur: '#35597a', metaal: 0.3, ruw: 0.5 });
  rad.add(w.mesh({ schaduw: false })); const radPlek = new THREE.Group(); radPlek.position.set(-9.5, 4.9, -20); radPlek.rotation.y = 0.35; radPlek.add(rad, voet.mesh({ schaduw: false })); groep.add(radPlek);

  // luchtballonnen
  const ballon = (k1, k2) => {
    const q = new Bouwer(THREE);
    q.voeg(v.draai([[0.16, -1.15], [0.36, -0.85], [0.78, -0.25], [0.95, 0.25], [0.82, 0.72], [0.42, 1.02], [0.01, 1.1]], 32), { laag: 'strepen', uv: [8, 1, true], kleur: k1, kleur2: k2, ruw: 0.7 }); q.voeg(v.ring(0.945, 0.05, 32, 6), { pos: [0, 0.1, 0], rot: [PI / 2, 0, 0], schaal: [1, 1, 2.4], kleur: '#ffc93c' });
    q.voeg(v.blok(0.3, 0.24, 0.3, 0.05, 1), { pos: [0, -1.7, 0], laag: 'stof', kleur: '#a9713d', kleur2: '#6a4020' });
    for (const x of [-1, 1]) for (const z of [-1, 1]) q.voeg(v.staaf(0.01, 0.01, 0.5, 4), { pos: [x * 0.13, -1.38, z * 0.13], kleur: '#6a4020' });
    const m = q.mesh({ schaduw: false }); groep.add(m); return m;
  };
  const ballonnen = [[ballon('#8b55d6', '#fff3df'), -2.6, 7, -17, 1.5], [ballon('#ff7d3c', '#ffd23f'), 6.5, 8.6, -24, 1.7], [ballon('#2f9fb8', '#e8f8ff'), 15, 6.6, -28, 1.8]];
  for (const [m, , , , q] of ballonnen) m.scale.setScalar(q);

  return {
    groep,
    zet() {
      const t = klok.tijd.value;
      rad.rotation.z = t * 0.12;
      ballonnen.forEach(([m, x, y, z], i) => { m.position.set(x + sin(t * 0.13 + i * 2) * 1.4, y + sin(t * 0.5 + i) * 0.3, z); m.rotation.y = t * 0.15 + i; });
    },
    weg() { thema.weg(); ruimOp(groep); },
  };
}
