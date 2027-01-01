// Het Bonusrad: 2D-canvas plus een paar HTML-regels boven het speelveld. De uitkomst komt van de gastheer
// (js/verloop.js); hier wordt alleen getekend, dus elk toestel draait hetzelfde rad naar hetzelfde vakje.
import { RAD } from './spelkern.js';
import { figuurInfo } from './figuren.js';
import { DUUR } from './verloop.js';
import { punten, wachtKnop } from './ui.js';

const $ = (id) => document.getElementById(id);
const TAU = 2 * Math.PI, STUK = TAU / RAD.length, RONDEN = 5;
const KLEUR = { plus1: '#1fae8f', plus2: '#2f7de8', plus3: '#8a4fd6', steel3: '#f26a2e', x2: '#ffcf33', nul: '#2a1030' };
const GOUD = '#ffc93c', NACHT = '#2b1b4d', LICHT = '#fff8e8';

// Hoek van het rad (radialen, met de klok mee) bij voortgang p 0..1; bij p = 1 staat vak onder de wijzer.
export function radHoek(vak, p, nr = 0) {
  const scheef = ((nr * 7) % 5 - 2) * 0.13; // niet altijd precies midden in het vakje, wel op elk toestel gelijk
  return (RONDEN * TAU - (vak + 0.5 + scheef) * STUK) * (1 - (1 - p) ** 3.2);
}

// Wat er gebeurde, in gewone woorden. naam(id) geeft de spelersnaam.
export function uitkomstTekst(u, draaier, totaal, naam) {
  const wie = naam(draaier), n = (x) => `${punten(x)} ${x === 1 ? 'punt' : 'punten'}`;
  if (u.soort === 'x2') return u.bedrag ? `${wie} verdubbelt naar ${n(totaal)}!` : `${wie} verdubbelt… nul punten!`;
  if (u.soort === 'nul') return `${wie} gaat terug naar 0!`;
  if (u.soort === 'plus') return `${wie} krijgt ${n(u.bedrag)} erbij!`;
  return u.bedrag ? `${wie} steelt ${n(u.bedrag)} van ${naam(u.slachtoffer)}!` : `Bij ${naam(u.slachtoffer)} valt niets te stelen`;
}

// ---- tekenen ----
function cirkel(g, x, y, r, vul, rand, dik = 1) {
  g.beginPath(); g.arc(x, y, r, 0, TAU);
  if (vul) { g.fillStyle = vul; g.fill(); }
  if (rand) { g.strokeStyle = rand; g.lineWidth = dik; g.stroke(); }
}
function ster(g, x, y, r, vul) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = i * TAU / 10, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); }
  g.closePath(); g.fillStyle = vul; g.fill(); g.strokeStyle = NACHT; g.lineWidth = r * 0.14; g.stroke();
}
// Pictogrammen, getekend rond (0,0) met straal r.
const PICTO = {
  // stapel munten, een per punt
  plus(g, r, n) {
    for (let i = 0; i < n; i++) {
      const y = r * (0.55 - i * 0.48);
      g.beginPath(); g.ellipse(0, y, r * 0.8, r * 0.36, 0, 0, TAU); g.fillStyle = '#b9811a'; g.fill();
      g.beginPath(); g.ellipse(0, y - r * 0.14, r * 0.8, r * 0.36, 0, 0, TAU); g.fillStyle = GOUD; g.fill();
      g.strokeStyle = NACHT; g.lineWidth = r * 0.09; g.stroke();
      g.beginPath(); g.ellipse(0, y - r * 0.14, r * 0.42, r * 0.18, 0, 0, TAU); g.strokeStyle = '#fff3c4'; g.stroke();
    }
  },
  // magneet die een munt aantrekt
  steel(g, r) {
    const boog = (dik, kleur) => {
      g.beginPath(); g.moveTo(-r * 0.5, -r * 0.35); g.lineTo(-r * 0.5, r * 0.25); g.arc(0, r * 0.25, r * 0.5, Math.PI, 0, true); g.lineTo(r * 0.5, -r * 0.35);
      g.strokeStyle = kleur; g.lineWidth = dik; g.stroke();
    };
    boog(r * 0.52, NACHT); boog(r * 0.38, '#e2342f');
    for (const x of [-0.5, 0.5]) { g.fillStyle = LICHT; g.fillRect(r * (x - 0.19), -r * 0.5, r * 0.38, r * 0.24); }
    cirkel(g, 0, -r * 0.72, r * 0.26, GOUD, NACHT, r * 0.09);
  },
  // twee sterren over elkaar
  x2(g, r) { ster(g, -r * 0.3, -r * 0.12, r * 0.65, '#fff3c4'); ster(g, r * 0.28, r * 0.18, r * 0.75, '#ff7a3c'); },
  // donderwolk met bliksem
  nul(g, r) {
    g.fillStyle = '#b9b2d6';
    for (const [x, y, q] of [[-0.42, -0.15, 0.38], [0.05, -0.36, 0.5], [0.48, -0.1, 0.34]]) cirkel(g, r * x, r * y, r * q, '#b9b2d6');
    g.fillRect(-r * 0.45, -r * 0.15, r * 0.95, r * 0.33);
    g.beginPath();
    [[0.14, 0.05], [-0.3, 0.6], [-0.02, 0.6], [-0.18, 1.05], [0.36, 0.38], [0.08, 0.38], [0.34, 0.05]].forEach(([x, y]) => g.lineTo(r * x, r * y));
    g.closePath(); g.fillStyle = GOUD; g.fill();
  },
};
const woorden = ({ soort, n }) => (soort === 'plus' ? [`+${n}`] : soort === 'steel' ? ['Steel', `${n}`] : soort === 'x2' ? ['x2'] : ['Naar', '0']);

// De draaiende schijf: vakjes, opschrift, pictogram en pinnen. Eén keer per maat getekend.
function maakSchijf(S) {
  const c = document.createElement('canvas'), R = S * 0.41;
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.translate(S / 2, S / 2);
  g.lineJoin = g.lineCap = 'round';
  RAD.forEach((v, i) => {
    g.save(); g.rotate((i + 0.5) * STUK);
    const vak = () => { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, -TAU / 4 - STUK / 2, -TAU / 4 + STUK / 2); g.closePath(); };
    const glans = g.createRadialGradient(0, 0, R * 0.15, 0, 0, R);
    const kleur = KLEUR[v.soort === 'plus' || v.soort === 'steel' ? v.soort + v.n : v.soort];
    glans.addColorStop(0, NACHT); glans.addColorStop(0.55, kleur); glans.addColorStop(1, kleur);
    vak(); g.fillStyle = glans; g.fill(); g.strokeStyle = LICHT; g.lineWidth = S * 0.006; g.stroke();
    g.beginPath(); g.arc(0, 0, R * 0.95, -TAU / 4 - STUK * 0.4, -TAU / 4 + STUK * 0.4); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = R * 0.025; g.stroke();
    const regels = woorden(v), maat = R * (regels[0].length > 2 ? 0.095 : 0.15);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${maat}px ui-rounded, "Arial Rounded MT Bold", "Segoe UI", sans-serif`;
    g.fillStyle = v.soort === 'x2' ? NACHT : LICHT; g.strokeStyle = v.soort === 'x2' ? LICHT : NACHT; g.lineWidth = maat * 0.22;
    regels.forEach((t, j) => { const y = -R * 0.8 + j * maat; g.strokeText(t, 0, y); g.fillText(t, 0, y); });
    g.translate(0, -R * 0.49); PICTO[v.soort](g, R * 0.105, v.n);
    g.restore();
  });
  for (let i = 0; i < RAD.length; i++) {
    const a = i * STUK, x = Math.sin(a) * R * 0.97, y = -Math.cos(a) * R * 0.97;
    cirkel(g, x, y, S * 0.014, LICHT, NACHT, S * 0.005); cirkel(g, x - S * 0.003, y - S * 0.003, S * 0.004, '#fff');
  }
  return c;
}

function tekenWiel(g, S, schijf, hoek, t, kleur, klap, feest) {
  const m = S / 2, R = S * 0.41;
  g.clearRect(0, 0, S, S);
  // rand met lampjes
  cirkel(g, m, m + S * 0.012, S * 0.475, 'rgba(0,0,0,.35)');
  const hout = g.createLinearGradient(0, 0, S, S);
  hout.addColorStop(0, '#ffe08a'); hout.addColorStop(0.45, '#d98a1f'); hout.addColorStop(1, '#8a4b12');
  cirkel(g, m, m, S * 0.47, hout, NACHT, S * 0.008);
  cirkel(g, m, m, S * 0.443, '#5b2f7d', NACHT, S * 0.005);
  for (let i = 0; i < 24; i++) {
    const a = i * TAU / 24, x = m + Math.sin(a) * S * 0.427, y = m - Math.cos(a) * S * 0.427;
    const aan = feest ? Math.floor(t * 6) % 2 === i % 2 : (i + Math.floor(t * 4)) % 3 === 0;
    if (aan) cirkel(g, x, y, S * 0.022, 'rgba(255,230,140,.35)');
    cirkel(g, x, y, S * 0.012, aan ? '#fff3a8' : '#a88fc4', NACHT, S * 0.003);
  }
  g.save(); g.translate(m, m); g.rotate(hoek); g.drawImage(schijf, -m, -m); g.restore();
  cirkel(g, m, m, R, null, GOUD, S * 0.012);
  // naaf in de kleur van de draaier
  cirkel(g, m, m, S * 0.085, GOUD, NACHT, S * 0.008);
  cirkel(g, m, m, S * 0.062, kleur, LICHT, S * 0.008);
  for (let i = 0; i < 6; i++) { const a = hoek + i * TAU / 6; cirkel(g, m + Math.sin(a) * S * 0.073, m - Math.cos(a) * S * 0.073, S * 0.006, NACHT); }
  ster(g, m, m, S * 0.035, LICHT);
  // wijzer: scharniert boven de rand en veert mee met de pinnen
  g.save(); g.translate(m, m - S * 0.445); g.rotate(-klap);
  g.beginPath(); g.moveTo(-S * 0.045, 0); g.arc(0, 0, S * 0.045, Math.PI, 0); g.lineTo(0, S * 0.13); g.closePath();
  g.fillStyle = '#e2342f'; g.fill(); g.strokeStyle = LICHT; g.lineWidth = S * 0.01; g.stroke();
  cirkel(g, 0, 0, S * 0.016, GOUD, NACHT, S * 0.004);
  g.restore();
}

// speel(naam): een klank uit js/synth.js.
export function maakRad(speel) {
  const canvas = $('rad-wiel'), g = canvas.getContext('2d');
  let schijf = null, sleutel = '', tekstSleutel = '', basis = 0, basisOp = 0, pin = 0, laatsteTik = 0, geklonken = false;

  return {
    zet(b, ik, potjeNr) {
      const rad = b.rad, u = rad.uitkomst, nu = performance.now();
      const speler = (id) => b.spelers.find((s) => s.id === id), d = speler(rad.draaier);
      const k = `${potjeNr}.${b.nr}.${rad.draaier}`;
      if (k !== sleutel) { sleutel = k; pin = 0; geklonken = false; basis = -1; }
      // Tussen twee berichten van de gastheer loopt de klok hier door, hooguit een kwart seconde.
      if (b.tijd !== basis) { basis = b.tijd; basisOp = nu; }
      const tijd = b.tijd + Math.min(0.25, (nu - basisOp) / 1000);
      const p = u ? Math.max(0, Math.min(1, (tijd - rad.sinds) / DUUR.radDraai)) : 0;
      const klaar = p >= 1, hoek = u ? radHoek(u.vak, p, b.nr) : 0;

      const geteld = Math.floor(hoek / STUK);
      if (u && geteld !== pin) {
        pin = geteld;
        if (!klaar && nu - laatsteTik > 55) { laatsteTik = nu; speel('radtik'); }
      }
      // Alleen een klank als we de draai zagen; wie te laat aansluit hoort niets.
      if (klaar && !geklonken) { geklonken = true; speel(u.soort === 'nul' ? 'radpech' : u.soort === 'steel' ? 'radsteel' : 'radgoed'); }

      const S = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio));
      if (S) {
        // Ook de hoogte toetsen: een vers canvas is 300 x 150, en 300 is toevallig de maat op een kleine telefoon.
        if (canvas.width !== S || canvas.height !== S) { canvas.width = canvas.height = S; schijf = null; }
        schijf ??= maakSchijf(S);
        const voorbij = ((hoek % STUK) + STUK) % STUK / STUK; // 0 = er tikt net een pin langs
        const klap = u && !klaar && voorbij < 0.35 ? 0.5 * (1 - voorbij / 0.35) : 0;
        tekenWiel(g, S, schijf, hoek, nu / 1000, figuurInfo(d.figuur).kleur, klap, klaar);
      }

      // teksten en stand: alleen bijwerken als er iets verandert
      const mag = !u && d.id === ik && !d.computer;
      const vroeg = b.tijd < DUUR.radLees; // een druk telt pas na de leestijd (js/verloop.js)
      const nieuw = JSON.stringify([k, mag, vroeg, !!u, klaar, b.spelers.map((s) => s.naam)]);
      if (nieuw === tekstSleutel) return;
      tekstSleutel = nieuw;
      $('rad-wie').textContent = d.id === ik ? `${d.naam}, jij mag!` : `${d.naam} draait`;
      $('rad-wie').style.borderColor = figuurInfo(d.figuur).kleur;
      $('rad-knop').hidden = !mag;
      wachtKnop($('rad-knop'), false, vroeg, DUUR.radLees);
      const totaal = Object.fromEntries(b.stand.map((s) => [s.id, s.punten]));
      const tekst = $('rad-tekst');
      tekst.textContent = klaar ? uitkomstTekst(u, d.id, totaal[d.id], (id) => speler(id).naam) : u ? 'Daar gaat hij…' : mag ? '' : 'Laatste in dit spel, dus aan het rad';
      tekst.className = klaar ? `uit ${u.soort}` : '';
      const nuStand = klaar ? totaal : rad.voor;
      $('rad-stand').replaceChildren(...[...b.spelers].sort((a, c) => nuStand[c.id] - nuStand[a.id]).map((s) => {
        const li = document.createElement('li');
        if (s.id === ik) li.className = 'ik';
        const stip = document.createElement('span'), naam = document.createElement('span'), erbij = document.createElement('em'), n = document.createElement('b');
        stip.className = 'stip'; stip.style.background = figuurInfo(s.figuur).kleur;
        naam.textContent = s.naam;
        const verschil = nuStand[s.id] - rad.voor[s.id];
        erbij.textContent = verschil ? `${verschil > 0 ? '+' : ''}${punten(verschil)}` : '';
        erbij.className = verschil < 0 ? 'eraf' : '';
        n.textContent = punten(nuStand[s.id]);
        li.append(stip, naam, erbij, n);
        return li;
      }));
    },
  };
}
