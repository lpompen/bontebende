// Puur: spelers, ronde-verloop en punten. Geen DOM, geen netwerk; alle uitkomsten zijn gewone JSON.
import { AANTAL_SPELERS, PUNTEN } from './config.js';
import { FIGUREN, figuurInfo } from './figuren.js';

// mensen: 0..4 x { plek?: 0..3, naam?: string, figuur: id }. aantal: zoveel spelers in totaal (2..4, nooit minder dan
// er mensen zijn); computers met een vrij figuur vullen de laagste vrije plekken. De id's sluiten dus niet altijd aan.
// Speler-id is 'p' + (plek + 1), gelijk aan de plek in de kamer van js/net.js.
export function vulSpelers(mensen, aantal = AANTAL_SPELERS) {
  if (!Array.isArray(mensen) || mensen.length > AANTAL_SPELERS) throw new Error('te veel spelers');
  const rij = new Array(AANTAL_SPELERS).fill(null), gebruikt = new Set();
  mensen.forEach((m, i) => {
    const plek = m.plek ?? i;
    if (!Number.isInteger(plek) || plek < 0 || plek >= AANTAL_SPELERS || rij[plek]) throw new Error(`ongeldige plek: ${plek}`);
    if (!figuurInfo(m.figuur)) throw new Error(`onbekend figuur: ${m.figuur}`);
    if (gebruikt.has(m.figuur)) throw new Error(`figuur dubbel: ${m.figuur}`);
    gebruikt.add(m.figuur);
    rij[plek] = { id: `p${plek + 1}`, naam: m.naam || figuurInfo(m.figuur).naam, figuur: m.figuur, computer: false };
  });
  const vrij = FIGUREN.filter((f) => !gebruikt.has(f.id));
  let erbij = Math.max(2, Math.min(AANTAL_SPELERS, aantal)) - mensen.length;
  return rij.map((s, plek) => {
    if (s || erbij-- <= 0) return s;
    const f = vrij.shift();
    return { id: `p${plek + 1}`, naam: f.naam, figuur: f.id, computer: true };
  }).filter(Boolean);
}

// rangorde (zie js/minigame.js) -> { spelerId: punten }.
// Gelijkspel: de gedeelde plaatsen tellen hun punten op en verdelen die gelijk (twee eersten: elk 2,5).
// Zo zijn er per minigame altijd evenveel punten te verdienen (met vier spelers 6).
export function puntenVoor(rangorde, spelers) {
  const uit = {};
  let plaats = 0;
  for (const deel of rangorde) {
    const groep = [deel].flat();
    const som = PUNTEN[spelers.length].slice(plaats, plaats + groep.length).reduce((a, b) => a + b, 0);
    for (const id of groep) {
      if (Object.hasOwn(uit, id) || !spelers.some((s) => s.id === id)) throw new Error(`rangorde: speler dubbel of onbekend: ${id}`);
      uit[id] = som / groep.length;
    }
    plaats += groep.length;
  }
  if (plaats !== spelers.length) throw new Error('rangorde: niet elke speler staat erin');
  return uit;
}

// Het Bonusrad: de twaalf vakjes, met de klok mee vanaf boven. Dit is de enige plek met de verdeling;
// 'x2' en 'nul' staan expres niet naast elkaar.
export const RAD = Object.freeze([
  ['plus', 1], ['plus', 2], ['steel', 3], ['x2'], ['plus', 1], ['plus', 3],
  ['plus', 2], ['plus', 1], ['nul'], ['plus', 2], ['steel', 3], ['plus', 3],
].map(([soort, n = 0]) => Object.freeze({ soort, n })));

const kiesUit = (rij, rnd) => rij[Math.floor(rnd() * rij.length)];

// Wie laatste werd in de minigame mag draaien; bij een gedeelde laatste plaats kiest de gastheer.
export function draaierKeuze(punten, rnd = Math.random) {
  const laagst = Math.min(...Object.values(punten));
  return kiesUit(Object.keys(punten).filter((id) => punten[id] === laagst), rnd);
}

// Wie staat in deze minigame bovenaan? Alleen bij een score, en niet bij gelijke stand.
export function koploper(spelers) {
  const mee = spelers.filter((s) => !s.uit && s.score !== undefined);
  const top = mee.filter((s) => s.score === Math.max(...mee.map((q) => q.score)));
  return top.length === 1 ? top[0].id : null;
}

// Een potje speelt n van alle minigames. rij = de geschudde voorraad ids die over potjes heen doorloopt, zodat elk
// spel aan bod komt voor er een terugkomt. Geeft { ids, rij }: de spellen van dit potje en wat er overblijft.
export function kiesSpellen(alle, rij, n, rnd = Math.random) {
  rij = (Array.isArray(rij) ? rij : []).filter((id, i, r) => alle.includes(id) && r.indexOf(id) === i);
  const ids = [];
  while (ids.length < Math.min(n, alle.length)) {
    if (!rij.length) {
      rij = [...alle];
      for (let i = rij.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rij[i], rij[j]] = [rij[j], rij[i]]; }
    }
    ids.push(...rij.splice(rij.findIndex((id) => !ids.includes(id)), 1)); // wat dit potje al heeft blijft liggen
  }
  return { ids, rij };
}

// minigames: de modules in speelvolgorde.
export function maakPotje(mensen, minigames, aantal) {
  if (!minigames?.length) throw new Error('geen minigames');
  const spelers = vulSpelers(mensen, aantal), rondes = []; // per gespeelde ronde: { id, punten, rad?: { spelerId: erbij of eraf } }

  const totaal = (id) => rondes.reduce((n, r) => n + r.punten[id] + (r.rad?.[id] ?? 0), 0);

  // Totaal, dan aantal eerste, tweede en derde plaatsen, dan de laatste ronde die verschil maakt, dan de plek.
  // shortcut: bij volledig gelijke rondes wint de laagste plek; een beslissingsronde pas als dat echt voorkomt.
  function stand() {
    const aantal = (id, min, max) => rondes.filter((r) => r.punten[id] > min && r.punten[id] <= max).length;
    const sleutel = (id) => [totaal(id), aantal(id, 2, 3), aantal(id, 1, 2), aantal(id, 0, 1), ...rondes.map((r) => r.punten[id]).reverse()];
    const rij = spelers.map((s) => ({ ...s, punten: totaal(s.id), k: sleutel(s.id) }));
    rij.sort((a, b) => { const i = a.k.findIndex((v, j) => v !== b.k[j]); return i < 0 ? 0 : b.k[i] - a.k[i]; });
    return rij.map(({ k, ...s }) => ({ ...s, plaats: 1 + rij.filter((o) => o.punten > s.punten).length }));
  }

  return {
    spelers,
    get ronde() { return rondes.length; }, // 0-gebaseerd nummer van de volgende ronde
    get aantal() { return minigames.length; },
    get klaar() { return rondes.length >= minigames.length; },
    huidige: () => minigames[rondes.length] ?? null,
    // Sluit de huidige ronde af; geeft { punten, stand }.
    verwerk(rangorde) {
      if (rondes.length >= minigames.length) throw new Error('potje is al klaar');
      const punten = puntenVoor(rangorde, spelers);
      rondes.push({ id: minigames[rondes.length].meta.id, punten });
      return { punten, stand: stand() };
    },
    stand,
    // Een draai aan het Bonusrad na de laatst verwerkte ronde. vak: 0..11 (weglaten = willekeurig).
    // Geeft { vak, soort, bedrag, slachtoffer }; bedrag = wat de draaier erbij of eraf krijgt.
    draai(id, vak, rnd = Math.random) {
      const r = rondes.at(-1);
      if (!r || r.rad) throw new Error('nu niet draaien');
      if (!spelers.some((s) => s.id === id)) throw new Error(`onbekende speler: ${id}`);
      vak ??= Math.floor(rnd() * RAD.length);
      const { soort, n } = RAD[vak], eigen = totaal(id);
      let bedrag = n, slachtoffer = null;
      if (soort === 'x2') bedrag = eigen;
      else if (soort === 'nul') bedrag = -eigen;
      else if (soort === 'steel') {
        // De hoogste ander: de koploper, of de nummer twee als de draaier zelf bovenaan staat.
        const anderen = spelers.filter((s) => s.id !== id), top = Math.max(...anderen.map((s) => totaal(s.id)));
        slachtoffer = kiesUit(anderen.filter((s) => totaal(s.id) === top), rnd).id;
        bedrag = Math.min(n, top);
      }
      r.rad = { [id]: bedrag };
      if (slachtoffer) r.rad[slachtoffer] = -bedrag;
      return { vak, soort, bedrag, slachtoffer };
    },
    // null zolang het potje loopt.
    eindstand() {
      if (rondes.length < minigames.length) return null;
      const rij = stand();
      return { winnaar: rij[0].id, stand: rij };
    },
    // Een weggevallen speler speelt verder als computer. Geldt vanaf de volgende start(); de host geeft voor de
    // lopende minigame zelf bot-invoer.
    neemOver(id) { const s = spelers.find((x) => x.id === id); if (s) s.computer = true; },
  };
}
