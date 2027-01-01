// Bediening: stuurvlak links, actieknop rechts, meerdere vingers tegelijk, en toetsenbord om op de pc te testen.
// maakKern is puur (testbaar in node); maakInvoer koppelt hem aan de pagina.

// Per minigame op deze ene plek: wel of niet sturen, en wat de knop doet (null = geen knop).
export const BEDIENING = Object.freeze({
  duwplateau: { stuur: true, knop: 'Duw', hoe: 'Links sturen, rechts op de knop duwen.' },
  muntenvangen: { stuur: true, knop: 'Duik', hoe: 'Links sturen, rechts op de knop een duik maken.' },
  balkspringen: { stuur: false, knop: 'Spring', hoe: 'Alleen de knop: spring over rood, blijf staan onder blauw.' },
  sprintrace: { stuur: true, knop: 'Spring', hoe: 'Duw naar rechts om te rennen, tik of houd de knop om te springen, duw omlaag om te glijden.' },
  volgordetegels: { stuur: true, knop: 'Stamp', hoe: 'Loop naar de tegel en druk op de knop om te stampen.' },
  ballon: { stuur: false, knop: 'Pomp', hoe: 'Tik om te pompen. Meter rood? Even wachten.' },
  wegvallendetegels: { stuur: true, knop: null, hoe: 'Alleen sturen, links.' },
  kleurvlak: { stuur: true, knop: null, hoe: 'Alleen sturen, links.' },
  bomdoorgeven: { stuur: true, knop: 'Geef', hoe: 'Links sturen; met de knop geef je de bom door.' },
  kistkiezen: { stuur: true, knop: 'Kies', hoe: 'Loop naar een kist en druk op de knop.' },
});

const TOETS = { arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r', arrowup: 'o', w: 'o', arrowdown: 'n', s: 'n', ' ': 'actie' };
const DOOD = 0.12;

export function maakKern() {
  let stick = null, sx = 0, sy = 0, nieuw = 0, vorige = false; // nieuw: drukken die nog niet zijn meegegaan
  const knop = new Set(), toetsen = new Set();
  const drukNeer = (bron) => { if (!knop.has(bron)) { knop.add(bron); nieuw++; } };
  const richting = () => ({
    x: Math.max(-1, Math.min(1, sx + toetsen.has('r') - toetsen.has('l'))),
    y: Math.max(-1, Math.min(1, sy + toetsen.has('o') - toetsen.has('n'))),
  });
  return {
    stickNeer(vinger, x, y) { if (stick) return false; stick = { vinger, x, y }; sx = sy = 0; return true; },
    // straal: zoveel pixels vanaf het beginpunt is volle kracht.
    stickBeweeg(vinger, x, y, straal) {
      if (stick?.vinger !== vinger) return;
      const dx = (x - stick.x) / straal, dy = (y - stick.y) / straal, n = Math.max(1, Math.hypot(dx, dy));
      [sx, sy] = Math.hypot(dx, dy) < DOOD ? [0, 0] : [dx / n, -dy / n];
    },
    stickLos(vinger) { if (stick?.vinger === vinger) { stick = null; sx = sy = 0; } },
    stick: () => ({ begin: stick, x: sx, y: sy }),
    knopNeer: drukNeer,
    knopLos(vinger) { knop.delete(vinger); },
    // Een korte tik zonder vasthouden (de knoppen "Klaar" en "Verder").
    tik() { nieuw++; },
    // true als het een speltoets is.
    toets(naam, neer) {
      const t = TOETS[naam.toLowerCase()];
      if (!t) return false;
      if (t === 'actie') { if (neer) drukNeer('toets'); else knop.delete('toets'); }
      else if (neer) toetsen.add(t); else toetsen.delete(t);
      return true;
    },
    // Invoer voor precies één spelstap. Een druk blijft bewaard tot hij hier is meegegaan,
    // en elke nieuwe druk geeft een eigen flank (zo nodig eerst één keer "los").
    neem() {
      let actie = false;
      if (!(nieuw && vorige)) { actie = nieuw > 0 || knop.size > 0; if (nieuw) nieuw--; }
      vorige = actie;
      return { ...richting(), actie };
    },
    // Invoer voor één netwerkbericht van een gast: vasthouden plus het aantal drukken sinds het vorige bericht.
    neemNet() {
      const n = nieuw;
      nieuw = 0;
      return { ...richting(), actie: knop.size > 0, n };
    },
    wis() { stick = null; sx = sy = 0; nieuw = 0; vorige = false; knop.clear(); toetsen.clear(); },
  };
}

// vlak: het stuurgebied links; knopje: de cirkel die meebeweegt; knop: de actieknop. opDruk: meteen na een druk.
export function maakInvoer({ vlak, basis, knopje, knop, opDruk }) {
  const kern = maakKern();
  const teken = () => {
    const s = kern.stick();
    basis.classList.toggle('vast', !!s.begin);
    if (s.begin) {
      const r = vlak.getBoundingClientRect();
      basis.style.left = `${s.begin.x - r.left}px`; basis.style.top = `${s.begin.y - r.top}px`;
    } else basis.style.left = basis.style.top = '';
    knopje.style.transform = `translate(${s.x * 60}%, ${-s.y * 60}%)`;
  };
  vlak.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (kern.stickNeer(e.pointerId, e.clientX, e.clientY)) teken();
  });
  knop.addEventListener('pointerdown', (e) => {
    e.preventDefault(); kern.knopNeer(e.pointerId); knop.classList.add('in'); opDruk?.();
  });
  // Op het venster: een vlak kan verdwijnen terwijl de vinger er nog op staat.
  addEventListener('pointermove', (e) => { kern.stickBeweeg(e.pointerId, e.clientX, e.clientY, basis.offsetWidth / 2 || 60); teken(); });
  for (const soort of ['pointerup', 'pointercancel']) addEventListener(soort, (e) => {
    kern.stickLos(e.pointerId); kern.knopLos(e.pointerId); knop.classList.remove('in'); teken();
  });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
    if (e.repeat) { if (TOETS[e.key.toLowerCase()]) e.preventDefault(); return; }
    if (kern.toets(e.key, true)) { e.preventDefault(); if (e.key === ' ') opDruk?.(); }
  });
  addEventListener('keyup', (e) => { if (kern.toets(e.key, false)) e.preventDefault(); });
  addEventListener('blur', () => { kern.wis(); teken(); });
  return { neem: kern.neem, neemNet: kern.neemNet, tik: kern.tik, wis() { kern.wis(); knop.classList.remove('in'); teken(); } };
}
