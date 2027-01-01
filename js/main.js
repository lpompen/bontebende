// Opstart en lus. De gastheer (ook bij alleen spelen) draait het verloop en zendt het beeld; gasten sturen alleen invoer.
import { VERSIE } from './versie.js';
import { TIK } from './config.js';
import { FIGUREN, figuurInfo } from './figuren.js';
import { vulSpelers, RAD } from './spelkern.js';
import { maakNet, schoneNaam } from './net.js';
import { maakVerloop } from './verloop.js';
import { MINIGAMES } from './minigames/index.js';
import { ROOD } from './minigames/ballon.js';
import { maakInvoer, BEDIENING } from './invoer.js';
import { maakScherm, indeling } from './scherm.js';
import { maakUi } from './ui.js';
import * as audio from './audio.js';
import { maakRad } from './rad.js';

const $ = (id) => document.getElementById(id);
const STIL = 8000; // ms niets horen = weggevallen
const FASEN = ['kaart', 'aftel', 'spel', 'na', 'uitslag', 'rad', 'eind'];
const params = new URLSearchParams(location.search);
const lokaal = ['localhost', '127.0.0.1'].includes(location.hostname);

const ik = { naam: '', figuur: FIGUREN[0].id };
try {
  const oud = JSON.parse(localStorage.getItem('bontebende-ik'));
  ik.naam = schoneNaam(oud?.naam);
  if (figuurInfo(oud?.figuur)) ik.figuur = oud.figuur;
} catch { /* eerste keer */ }
const bewaar = () => { try { localStorage.setItem('bontebende-ik', JSON.stringify(ik)); } catch { /* niet bewaard */ } };

const ui = maakUi(), scherm = maakScherm($('spel')), rad = maakRad(audio.speel);
const invoer = maakInvoer({
  vlak: $('stuur'), basis: $('basis'), knopje: $('knopje'), knop: $('actie'),
  opDruk: () => { if (modus === 'gast') net.stuurInvoer(invoer.neemNet()); },
});

// modus: menu · solo · gastheer · gast. potje: de verloop-machine (niet bij gast). nu: laatste beeld.
let modus = 'menu', menu = 'start', potje = null, nu = null, mijnId = 'p1', potjeNr = 0, lobbyInfo = null;
let acc = 0, vorigeTijd = 0, gezonden = 0, zoekNr = 0, vorigBeeld = null;

// ---- schermen buiten het spel ----
function naarMenu(naam) {
  menu = naam; nu = null; potje = null; vorigBeeld = null;
  invoer.wis(); ui.hud(null); toonBediening(null);
  scherm.figuur(ik.figuur);
  ui.toon(naam);
  if (naam === 'kies') ui.figuurKnoppen($('kies-figuren'), ik.figuur, [], kiesFiguur);
  audio.zetMuziek(true);
}
function kiesFiguur(id) {
  ik.figuur = id; bewaar(); audio.speel('knop');
  scherm.figuur(id);
  ui.figuurKnoppen($('kies-figuren'), id, [], kiesFiguur);
}
function stopAlles(tekst = '') {
  zoekNr++; net.stop(); modus = 'menu'; lobbyInfo = null; ui.vergeet();
  naarMenu(tekst ? 'start' : 'modus');
  if (tekst) ui.melding(tekst);
}

// ---- lobby ----
function toonLobby() {
  const mensen = modus === 'solo' ? [{ plek: 0, ...ik }] : lobbyInfo.spelers;
  mijnId = `p${modus === 'solo' ? 1 : lobbyInfo.ik + 1}`;
  const eigen = mensen.find((s) => `p${(s.plek ?? 0) + 1}` === mijnId);
  const spelers = vulSpelers(mensen);
  if (nu || menu !== 'lobby') { naarMenu('lobby'); ui.vergeet(); }
  ui.lobby(spelers, mijnId);
  scherm.figuur(eigen.figuur);
  ui.figuurKnoppen($('lobby-figuren'), eigen.figuur, mensen.filter((s) => s !== eigen).map((s) => s.figuur), (id) => {
    ik.figuur = id; bewaar(); audio.speel('knop');
    if (modus === 'solo') toonLobby(); else net.kies(id);
  });
  $('lobby-start').hidden = modus === 'gast';
  $('lobby-wacht').hidden = modus !== 'gast';
  $('lobby-kop').textContent = modus === 'solo' ? 'Alleen spelen' : 'Samen spelen';
}

// ---- netwerk ----
const net = maakNet({
  lobby(info, toon) {
    // Tijdens een potje verandert de kamer alleen doordat iemand wegvalt; toon = de gastheer wil opnieuw.
    if (nu && !toon) return;
    lobbyInfo = info;
    modus = info.gastheer ? 'gastheer' : 'gast';
    if (toon) nu = null;
    toonLobby();
  },
  start({ jij }) { modus = 'gast'; mijnId = `p${jij + 1}`; potjeNr++; ui.vergeet(); },
  spel(d) {
    if (modus !== 'gast' || !d || !FASEN.includes(d.fase) || !MINIGAMES.some((m) => m.meta.id === d.spelId)) return;
    if (!Array.isArray(d.spelers) || !d.spelers.every((s) => figuurInfo(s?.figuur))) return;
    if (d.fase === 'rad' && (!d.spelers.some((s) => s.id === d.rad?.draaier) || (d.rad.uitkomst && !RAD[d.rad.uitkomst.vak]))) return;
    nu = d;
  },
  weg(plek) {
    if (modus !== 'gastheer' || !potje) return;
    const s = nu?.spelers.find((q) => q.id === `p${plek + 1}`);
    potje.neemOver(`p${plek + 1}`);
    if (s) ui.melding(`${s.naam} is weg, de computer speelt verder`);
  },
  kwijt() { stopAlles('De gastheer is weg'); },
  bezet() { meedoen(); },
  fout(tekst) { net.stop(); modus = 'menu'; ui.wacht(tekst); menu = 'wacht'; },
}, lokaal ? params.get('ruimte') ?? '' : '');

// maken: true bij "Kamer maken", false bij "Meedoen".
async function meedoen(maken = true) {
  net.stop(); menu = 'wacht';
  const nr = ++zoekNr;
  ui.wacht('Zoeken op dit wifi…');
  const r = await net.zoek();
  if (nr !== zoekNr || r.soort === 'gestopt') return;
  const maak = () => { ui.wacht('Kamer wordt gemaakt…'); net.maak(ik, r.ruimte); };
  if (r.soort === 'gevonden') ui.wacht(maken ? 'Er is al een kamer op dit wifi. Meedoen?' : 'Kamer gevonden. Meedoen?', 'Ja, meedoen', () => { ui.wacht('Meedoen…'); net.meld(ik); });
  else if (r.soort === 'leeg' && maken) maak();
  else if (r.soort === 'leeg') ui.wacht('Nog geen kamer op dit wifi.', 'Zelf een kamer maken', maak);
  else ui.wacht('Samen spelen lukt nu niet. Is er internet?');
}

// ---- het potje ----
function startPotje() {
  if (modus === 'gastheer' && !net.actief) return;
  const mensen = modus === 'solo' ? [{ plek: 0, ...ik }] : net.start().spelers;
  potje = maakVerloop(mensen, MINIGAMES);
  potjeNr++; acc = 0; ui.vergeet(); invoer.wis();
  zendBeeld(true);
}
function zendBeeld(altijd) {
  nu = potje.beeld();
  const t = performance.now();
  if (modus === 'gastheer' && (altijd || t - gezonden >= 50)) { gezonden = t; net.zend(nu); }
}
const stilstand = () => document.hidden || indeling(innerWidth, innerHeight).draai;

function logica(dt) {
  // Alleen spelen pauzeert als het toestel rechtop staat; samen wacht het spel op niemand.
  if (modus === 'solo' && stilstand()) return;
  const oudeFase = nu?.fase;
  for (acc = Math.min(acc + dt, 0.25); acc >= TIK; acc -= TIK) potje.stap({ ...net.invoer(), [mijnId]: invoer.neem() });
  zendBeeld(potje.fase !== oudeFase);
}

function toonBediening(b) {
  const bed = b && ['aftel', 'spel'].includes(b.fase) ? BEDIENING[b.spelId] : null;
  $('stuur').hidden = !bed?.stuur;
  $('actie').hidden = !bed?.knop;
  if (bed?.knop && $('actie-tekst').textContent !== bed.knop) $('actie-tekst').textContent = bed.knop;
}

// Geluid volgt uit wat er verandert, zodat gasten hetzelfde horen.
let gepiept = 0;
function klanken(b) {
  const oud = vorigBeeld;
  const mij = (x) => x?.staat?.spelers?.find((s) => s.id === mijnId);
  // Waarschuwing zolang de eigen ballon in het rood zit, hooguit drie keer per seconde.
  if (b.spelId === 'ballon' && b.fase === 'spel' && mij(b)?.druk >= ROOD && performance.now() - gepiept >= 350) {
    gepiept = performance.now();
    audio.speel('rood');
  }
  const tel = b.fase === 'aftel' ? Math.ceil(3 - b.tijd) : 0;
  vorigBeeld = { fase: b.fase, tel, staat: { spelers: (b.staat?.spelers ?? []).map((s) => ({ id: s.id, score: s.score, uit: s.uit })), houder: b.staat?.houder } };
  if (b.fase === 'aftel' && tel !== oud?.tel) audio.speel('tel');
  if (!oud || oud.fase !== b.fase) {
    if (b.fase === 'spel') audio.speel('start');
    if (b.fase === 'uitslag') audio.speel(Math.max(...Object.values(b.punten)) === b.punten[mijnId] ? 'winst' : 'punt');
    if (b.fase === 'eind') audio.speel('winst');
    audio.zetMuziek(b.fase === 'uitslag' || b.fase === 'eind');
  }
  if (b.fase !== 'spel' || !oud) return;
  const was = mij(oud), is = mij(b);
  if (oud.staat.houder && !b.staat.houder && b.spelId === 'bomdoorgeven') audio.speel('boem');
  else if (b.spelId === 'ballon' && b.staat.spelers.some((s, i) => s.uit && !oud.staat.spelers[i]?.uit)) audio.speel('boem');
  else if (is?.uit && !was?.uit) audio.speel('verlies');
  // Ballon en wiebelvloer tellen doorlopend op; daar geen puntgeluid.
  else if (!['ballon', 'wegvallendetegels'].includes(b.spelId) && is?.score > was?.score) audio.speel('punt');
}

function tekenPotje(b) {
  menu = 'spel'; // zodat de lobby daarna echt opnieuw opent
  const mg = MINIGAMES.find((m) => m.meta.id === b.spelId);
  klanken(b);
  toonBediening(b);
  ui.hud(b, mg, mijnId);
  if (b.fase === 'eind') { scherm.podium(b.stand); ui.eind(b, modus !== 'gast'); ui.toon('eind'); return; }
  scherm.spel(`${potjeNr}.${b.nr}`, mg, b.staat, b.fase, b.spelers.find((s) => s.id === mijnId)?.figuur);
  if (b.fase === 'kaart') { ui.kaart(b, mg, mijnId); ui.toon('kaart'); }
  else if (b.fase === 'uitslag') { ui.uitslag(b, mg, mijnId); ui.toon('uitslag'); }
  else if (b.fase === 'rad') { ui.toon('rad'); rad.zet(b, mijnId, potjeNr); }
  else ui.toon('');
}

function lus(t) {
  requestAnimationFrame(lus);
  const dt = Math.min(0.25, (t - vorigeTijd) / 1000 || 0);
  vorigeTijd = t;
  if (potje) logica(dt);
  if (nu) tekenPotje(nu);
  scherm.teken(t / 1000);
}

// Elke 33 ms de eigen invoer naar de gastheer.
setInterval(() => { if (modus === 'gast' && nu) net.stuurInvoer(invoer.neemNet()); }, 33);
// Bewaking in een timer: requestAnimationFrame stopt op de achtergrond.
let bewaakt = performance.now();
setInterval(() => {
  const t = performance.now(), gat = t - bewaakt;
  bewaakt = t;
  if (modus === 'gastheer' && potje) net.zend(potje.beeld()); // ook als het beeld stilstaat
  net.ping(); // hartslag, ook in de wachtkamer
  if (gat > 3000) { net.vers(); return; } // dit toestel sliep zelf: nog niemand afschrijven
  if (modus === 'gastheer') for (const plek of net.stil(STIL)) net.weg(plek);
  if (modus === 'gast' && net.stilte() > STIL) stopAlles('De gastheer is weg');
}, 1000);

// ---- knoppen ----
const DOE = {
  spelen: () => naarMenu('kies'),
  gekozen: () => { ik.naam = schoneNaam($('naam').value); bewaar(); naarMenu('modus'); },
  maak: () => meedoen(true),
  meedoen: () => meedoen(false),
  alleen: () => { modus = 'solo'; toonLobby(); },
  start: startPotje,
  terugStart: () => naarMenu('start'),
  terugKies: () => naarMenu('kies'),
  stop: () => stopAlles(),
  klaar: () => invoer.tik(),
  nogEens: () => { if (modus === 'solo') toonLobby(); else { potje = null; nu = null; net.naarLobby(); } },
  geluid: () => { audio.zetAan(!audio.isAan()); zetGeluidKnop(); },
};
const zetGeluidKnop = () => {
  $('geluid').textContent = audio.isAan() ? 'Geluid aan' : 'Geluid uit';
  $('geluid').setAttribute('aria-pressed', audio.isAan());
};
document.addEventListener('click', (e) => {
  const k = e.target.closest('[data-doe]');
  if (!k) return;
  audio.ontgrendel(); audio.speel('knop');
  DOE[k.dataset.doe]();
  if (k.dataset.doe === 'klaar' && modus === 'gast') net.stuurInvoer(invoer.neemNet());
  k.blur(); // anders drukt de spatiebalk later nog eens op deze knop
});
for (const soort of ['pointerdown', 'keydown']) addEventListener(soort, () => audio.ontgrendel());
// Niet zoomen of selecteren tijdens het spelen.
for (const soort of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(soort, (e) => e.preventDefault());

const pasIn = () => { document.body.dataset.toestel = indeling(innerWidth, innerHeight).toestel; };
addEventListener('resize', pasIn);
pasIn();

$('naam').value = ik.naam;
$('versie').textContent = `versie ${VERSIE}`;
zetGeluidKnop();
naarMenu('start');
requestAnimationFrame(lus);

// Op de eigen pc geen offline opslag (anders zie je oude bestanden), tenzij met ?sw.
if ('serviceWorker' in navigator && (!lokaal || params.has('sw'))) navigator.serviceWorker.register('sw.js').catch(() => {});
