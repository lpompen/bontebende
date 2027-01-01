// De HTML-schermen en de balk boven het spel. Namen (ook van andere toestellen) gaan altijd via textContent.
import { FIGUREN, figuurInfo } from './figuren.js';
import { BEDIENING } from './invoer.js';
import { koploper } from './spelkern.js';
import { DUUR } from './verloop.js';

const $ = (id) => document.getElementById(id);

function el(soort, klas, tekst) {
  const e = document.createElement(soort);
  if (klas) e.className = klas;
  if (tekst !== undefined) e.textContent = tekst;
  return e;
}
function stip(figuur) {
  const s = el('span', 'stip');
  s.style.background = figuurInfo(figuur)?.kleur ?? '#888';
  return s;
}
// Zolang de gastheer een druk nog niet telt (leestijd) is de knop zichtbaar niet actief.
export function wachtKnop(knop, gedrukt, vroeg, sec) {
  knop.disabled = gedrukt || vroeg;
  knop.style.setProperty('--lees', `${sec}s`);
  knop.classList.toggle('vult', vroeg && !gedrukt);
}
// 2,5 en niet 2.5
export const punten = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

export function maakUi() {
  let actief = '', hudKlas = '', meldingTimer = 0, sleutel = {};
  // Alleen opnieuw opbouwen als er iets veranderd is: anders verdwijnt een knop onder de vinger.
  const nieuw = (naam, waarde) => { const k = JSON.stringify(waarde); if (sleutel[naam] === k) return false; sleutel[naam] = k; return true; };

  function toon(naam) {
    if (naam === actief) return;
    actief = naam;
    for (const s of document.querySelectorAll('[data-scherm]')) s.hidden = s.dataset.scherm !== naam;
  }

  function figuurKnoppen(doel, gekozen, bezet, kies) {
    if (!nieuw(doel.id, [gekozen, bezet])) return;
    doel.replaceChildren(...FIGUREN.map((f) => {
      const k = el('button', f.id === gekozen ? 'figuur gekozen' : 'figuur');
      k.type = 'button'; k.disabled = bezet.includes(f.id); k.setAttribute('aria-pressed', f.id === gekozen);
      k.append(stip(f.id), el('small', '', f.naam));
      k.addEventListener('click', () => kies(f.id));
      return k;
    }));
  }

  // spelers: altijd vier (met computers), ik: eigen id.
  function lobby(spelers, ik) {
    if (!nieuw('lobby', [spelers, ik])) return;
    $('lobby-spelers').replaceChildren(...spelers.map((s) => {
      const li = el('li', s.id === ik ? 'ik' : '');
      li.append(stip(s.figuur), el('b', '', s.naam), el('small', '', s.computer ? 'computer' : s.id === ik ? 'jij' : 'doet mee'));
      return li;
    }));
  }

  function kaart(b, mg, ik) {
    const klaarGedrukt = b.gereed.includes(ik), vroeg = b.tijd < DUUR.kaartLees;
    if (!nieuw('kaart', [b.nr, b.spelers.map((s) => [s.naam, s.computer, b.gereed.includes(s.id)]), klaarGedrukt, vroeg])) return;
    $('kaart-nr').textContent = `Ronde ${b.nr + 1} van ${b.aantal}`;
    $('kaart-titel').textContent = mg.meta.titel;
    $('kaart-uitleg').textContent = mg.meta.uitleg;
    $('kaart-hoe').textContent = BEDIENING[mg.meta.id].hoe;
    wachtKnop($('kaart-klaar'), klaarGedrukt, vroeg, DUUR.kaartLees);
    $('kaart-klaar').textContent = klaarGedrukt ? 'Wachten op de rest' : 'Ik ben klaar';
    $('kaart-wie').replaceChildren(...b.spelers.filter((s) => !s.computer).map((s) => {
      const li = el('li');
      li.append(stip(s.figuur), el('span', '', `${s.naam}${b.gereed.includes(s.id) ? ' is klaar' : ''}`));
      return li;
    }));
  }

  function uitslag(b, mg, ik) {
    const vroeg = b.tijd < DUUR.uitslagLees;
    if (!nieuw('uitslag', [b.nr, b.punten, b.gereed.includes(ik), vroeg])) return;
    $('uitslag-titel').textContent = `Uitslag: ${mg.meta.titel}`;
    const rij = [...b.spelers].sort((a, c) => b.punten[c.id] - b.punten[a.id]);
    const totaal = Object.fromEntries(b.stand.map((s) => [s.id, s]));
    $('uitslag-lijst').replaceChildren(...rij.map((s) => {
      const tr = el('tr', s.id === ik ? 'ik' : ''), naam = el('td');
      naam.append(stip(s.figuur), el('span', '', s.naam));
      tr.append(naam, el('td', 'erbij', `+${punten(b.punten[s.id])}`), el('td', '', punten(totaal[s.id].punten)), el('td', '', `${totaal[s.id].plaats}e`));
      return tr;
    }));
    const gedrukt = b.gereed.includes(ik);
    wachtKnop($('uitslag-verder'), gedrukt, vroeg, DUUR.uitslagLees);
    $('uitslag-verder').textContent = gedrukt ? 'Wachten op de rest' : 'Naar het Bonusrad';
  }

  function eind(b, baas) {
    if (!nieuw('eind', [b.winnaar, baas])) return;
    const w = b.stand.find((s) => s.id === b.winnaar);
    $('eind-kop').textContent = `${w.naam} wint!`;
    $('eind-lijst').replaceChildren(...b.stand.map((s) => {
      const li = el('li');
      li.append(el('b', '', `${s.plaats}e`), stip(s.figuur), el('span', '', `${s.naam}: ${punten(s.punten)}`));
      return li;
    }));
    $('eind-nog').hidden = !baas;
    $('eind-wacht').hidden = baas;
  }

  // Balk en grote melding; b = null verbergt alles.
  function hud(b, mg, ik) {
    const aan = !!b && ['aftel', 'spel', 'na'].includes(b.fase);
    const klas = aan ? 'aan' : '';
    if (klas !== hudKlas) { hudKlas = klas; $('hud').hidden = !aan; }
    if (!aan) return;
    const rest = Math.max(0, Math.ceil(mg.meta.duurSec - (b.staat.t ?? 0)));
    if (nieuw('tijd', rest)) $('tijd').textContent = rest;
    const roep = b.fase === 'aftel' ? String(Math.max(1, Math.ceil(3 - b.tijd))) : b.fase === 'na' ? 'Stop!' : b.staat.tekst ?? '';
    if (nieuw('roep', roep)) { $('roep').textContent = roep; $('roep').classList.toggle('groot', b.fase === 'aftel'); }
    const voor = koploper(b.staat.spelers);
    const chips = b.spelers.map((s, i) => [s.id, s.naam, s.figuur, b.staat.spelers[i]?.score, !!b.staat.spelers[i]?.uit, s.id === voor]);
    // Bij de ballon ben je na een knal niet af: twee tellen later pomp je weer.
    const weg = b.spelId === 'ballon' ? 'Pof!' : 'af';
    if (!nieuw('chips', [weg, chips])) return;
    $('chips').replaceChildren(...chips.map(([id, naam, figuur, score, uit, kop]) => {
      const li = el('li', `${id === ik ? 'ik' : ''}${uit ? ' uit' : ''}${kop ? ' voor' : ''}`);
      if (kop) li.title = 'staat voor';
      li.append(stip(figuur), el('span', '', naam));
      if (uit) li.append(el('b', '', weg));
      else if (score !== undefined) li.append(el('b', '', String(score)));
      return li;
    }));
  }

  function melding(tekst) {
    $('melding').textContent = tekst;
    clearTimeout(meldingTimer);
    meldingTimer = setTimeout(() => { $('melding').textContent = ''; }, 5000);
  }

  // Zoekscherm: tekst plus de knoppen die nu kunnen.
  function wacht(tekst, ja = '', doe = null) {
    $('wacht-tekst').textContent = tekst;
    const k = $('wacht-ja');
    k.hidden = !ja; k.textContent = ja; k.onclick = doe;
    toon('wacht');
  }

  return { toon, figuurKnoppen, lobby, kaart, uitslag, eind, hud, melding, wacht, vergeet: () => { sleutel = {}; } };
}
