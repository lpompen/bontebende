// Het verloop van een potje, zoals de gastheer het draait (ook bij alleen spelen). Puur: geen DOM, geen netwerk.
// Fasen per ronde: kaart -> aftel -> spel -> na -> uitslag -> rad (Bonusrad), en na de laatste ronde: eind.
import { TIK } from './config.js';
import { maakPotje, draaierKeuze } from './spelkern.js';
import { maakBot } from './bot.js';

// Rad: een computer draait na radBot s, een mens na radMens s niets doen; de draai duurt radDraai s en de
// uitkomst blijft radToon s staan.
export const DUUR = Object.freeze({
  kaartLees: 0.8, kaartMax: 30, aftel: 3, na: 1.8, uitslagLees: 1.5, uitslagMax: 20,
  radLees: 0.6, radBot: 1, radMens: 8, radDraai: 4.4, radToon: 4,
});
const NUL = Object.freeze({ x: 0, y: 0, actie: false });

// mensen en aantal: zoals maakPotje. Computers vullen aan tot het aantal.
export function maakVerloop(mensen, minigames, rnd = Math.random, aantal) {
  const potje = maakPotje(mensen, minigames, aantal), vorige = {}, gereed = new Set();
  let fase, tijd, mg, staat, bots, punten = null, stand = potje.stand(), winnaar = null, rad = null;

  const naar = (f) => { fase = f; tijd = 0; gereed.clear(); };
  function nieuweRonde() {
    mg = potje.huidige();
    staat = mg.start(potje.spelers.map((s) => ({ ...s })));
    bots = {}; punten = null; rad = null;
    naar('kaart');
  }
  // De gastheer bepaalt de uitkomst op het moment van draaien; `voor` is de stand die getoond wordt tot het rad stilstaat.
  function naarRad() {
    const voor = Object.fromEntries(stand.map((s) => [s.id, s.punten]));
    rad = { draaier: draaierKeuze(punten, rnd), voor, uitkomst: null, sinds: 0 };
    naar('rad');
  }
  function stapRad() {
    if (!rad.uitkomst) {
      const s = potje.spelers.find((q) => q.id === rad.draaier);
      if (s.computer ? tijd < DUUR.radBot : tijd < DUUR.radMens && !gereed.has(s.id)) return;
      rad.uitkomst = potje.draai(s.id, undefined, rnd); rad.sinds = tijd; stand = potje.stand();
    } else if (tijd >= rad.sinds + DUUR.radDraai + DUUR.radToon) {
      if (potje.klaar) { winnaar = potje.eindstand().winnaar; naar('eind'); }
      else nieuweRonde();
    }
  }
  nieuweRonde();

  // Kaart en uitslag gaan verder als elke mens op de knop drukte, of vanzelf na een tijdje.
  const verder = (lees, max) => tijd >= max || (tijd >= lees && potje.spelers.every((s) => s.computer || gereed.has(s.id)));

  function stap(invoer = {}) {
    tijd += TIK;
    const lees = { kaart: DUUR.kaartLees, uitslag: DUUR.uitslagLees, rad: DUUR.radLees }[fase] ?? Infinity;
    for (const s of potje.spelers) {
      const actie = !!invoer[s.id]?.actie;
      if (actie && !vorige[s.id] && tijd >= lees) gereed.add(s.id);
      vorige[s.id] = actie;
    }
    if (fase === 'kaart') { if (verder(DUUR.kaartLees, DUUR.kaartMax)) naar('aftel'); }
    else if (fase === 'aftel') { if (tijd >= DUUR.aftel) naar('spel'); }
    else if (fase === 'spel') {
      const alle = {};
      for (const s of potje.spelers) {
        alle[s.id] = s.computer ? (bots[s.id] ??= maakBot(mg.meta.id, mg.bot, rnd))(staat, s.id, TIK) : invoer[s.id] ?? NUL;
      }
      staat = mg.stap(staat, alle, TIK);
      if (mg.klaar(staat)) naar('na');
    } else if (fase === 'na') {
      if (tijd >= DUUR.na) { ({ punten, stand } = potje.verwerk(mg.rangorde(staat))); naar('uitslag'); }
    } else if (fase === 'uitslag') { if (verder(DUUR.uitslagLees, DUUR.uitslagMax)) naarRad(); }
    else if (fase === 'rad') stapRad();
  }

  return {
    stap,
    // Alles wat een toestel nodig heeft om te tekenen; gaat als JSON naar de gasten.
    beeld: () => ({
      fase, tijd, spelId: mg.meta.id,
      nr: ['uitslag', 'rad', 'eind'].includes(fase) ? potje.ronde - 1 : potje.ronde, aantal: potje.aantal,
      spelers: potje.spelers, gereed: [...gereed], staat, punten, stand, winnaar, rad,
    }),
    // Een weggevallen speler gaat als computer verder, ook in de lopende minigame.
    neemOver: (id) => potje.neemOver(id),
    get fase() { return fase; },
  };
}
