// Kamer op hetzelfde wifi (patroon IJsvonk): PeerJS van cdnjs, pas geladen als iemand samen wil spelen.
// De gastheer is de baas over de spelstand; gasten sturen alleen hun keuze en invoer.
//
// Wifi-ruimte: een browser kan het wifi niet afzoeken. Toestellen achter hetzelfde wifi delen wel één internetadres,
// dus de ruimte-code is een hash van dat adres (opgevraagd bij ipify; het adres zelf gaat niet naar de PeerJS-server).
// Op een hotspot kan een vreemde hetzelfde adres hebben: daarom bevestigt de gast eerst (meld()).
//
// Berichten (JSON):
//   gast -> gastheer   { t:'hallo', naam, figuur } · { t:'kies', figuur } · { t:'in', x, y, a, n } (n: drukken sinds het vorige)
//   gastheer -> gast   { t:'lobby', jij, aantal, spelers:[{plek,naam,figuur}] } · { t:'vol' }
//                      { t:'start', jij, spelers } · { t:'spel', d } (d: vrij, van de gastheer)
//   beide kanten       { t:'ping' } elke seconde: een dichtgeklapt tabblad meldt zichzelf niet
// plek 0 = gastheer, 1..3 = gasten; speler-id = 'p' + (plek + 1).
import { FIGUREN, figuurInfo } from './figuren.js';

const PREFIX = 'bontebende-1-';
const PEERJS = 'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.2/peerjs.min.js';
const PEERJS_SHA = 'sha512-o/HHmG8jeysxAxgj7HH5ZZnXOwWYS7D9oGVJH+TdRIpEYj01/m9Dm26vmcOtfhou2QbzPXFdnewbEp6v9I0U0g==';
const IP_URL = 'https://api.ipify.org?format=json'; // alleen IPv4: IPv6-adressen verschillen per toestel
const NUL = Object.freeze({ x: 0, y: 0, actie: false });

// FNV-1a: korte, vaste ruimte-code uit het internetadres.
export function ruimteVan(ip) {
  let h = 0x811c9dc5;
  for (const ch of `bontebende|${ip}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

// Wat van een ander toestel komt, eerst keuren.
const as = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
export const schoneInvoer = (d) => ({ x: as(d?.x), y: as(d?.y), actie: (d?.actie ?? d?.a) === true });
export const schoneNaam = (n) => (typeof n === 'string' ? n.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12) : '');

// Wie zit op welke plek en met welk figuur. sleutel = de verbinding van die gast; 'gastheer' is plek 0.
export function maakKamer() {
  const plekken = new Map(); // sleutel -> { plek, naam, figuur }
  const vrijFiguur = (wens, eigen) => {
    const bezet = new Set([...plekken.values()].filter((q) => q !== eigen).map((q) => q.figuur));
    return figuurInfo(wens) && !bezet.has(wens) ? wens : null;
  };
  const eersteFiguur = () => FIGUREN.find((f) => vrijFiguur(f.id)).id;
  return {
    // Geeft de plek, of -1 als de kamer vol is.
    erbij(sleutel, naam, figuur) {
      if (plekken.has(sleutel)) return plekken.get(sleutel).plek;
      const bezet = [...plekken.values()].map((q) => q.plek);
      const plek = (sleutel === 'gastheer' ? [0] : [1, 2, 3]).find((i) => !bezet.includes(i)) ?? -1;
      if (plek >= 0) plekken.set(sleutel, { plek, naam: schoneNaam(naam), figuur: vrijFiguur(figuur) ?? eersteFiguur() });
      return plek;
    },
    // Bezet figuur of onbekend: de oude keuze blijft.
    kies(sleutel, figuur) {
      const q = plekken.get(sleutel);
      if (q && vrijFiguur(figuur, q)) q.figuur = figuur;
    },
    weg(sleutel) { const q = plekken.get(sleutel); plekken.delete(sleutel); return q ? q.plek : -1; },
    plekVan: (sleutel) => plekken.get(sleutel)?.plek ?? -1,
    spelers: () => [...plekken.values()].map((q) => ({ ...q })).sort((a, b) => a.plek - b.plek),
    leeg() { plekken.clear(); },
  };
}

// Een lijst van de gastheer, alleen geldige en unieke plekken.
function schoneSpelers(lijst) {
  if (!Array.isArray(lijst)) return [];
  return [0, 1, 2, 3].flatMap((plek) => {
    const q = lijst.find((s) => s?.plek === plek);
    return q && figuurInfo(q.figuur) ? [{ plek, naam: schoneNaam(q.naam), figuur: q.figuur }] : [];
  });
}

let peerjs = null;
function laadPeer() {
  peerjs ??= new Promise((ok, mis) => {
    const s = document.createElement('script');
    s.src = PEERJS; s.crossOrigin = 'anonymous'; s.integrity = PEERJS_SHA; // een ander bestand weigert de browser
    s.onload = ok; s.onerror = () => { peerjs = null; s.remove(); mis(new Error('laden mislukt')); };
    document.head.append(s);
  });
  return peerjs;
}

async function haalRuimte() {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
  try {
    const r = await fetch(IP_URL, { cache: 'no-store', signal: ctl.signal });
    const { ip } = await r.json();
    return /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) ? ruimteVan(ip) : null;
  } catch { return null; } finally { clearTimeout(t); }
}

// cb (alle zeven verplicht): lobby(info, toon) · start({spelers, jij}) · spel(d) · weg(plek) · kwijt() · bezet() · fout(tekst)
// ruimteVast (alleen ontwikkelen/test): vaste code, dan wordt het internetadres niet opgevraagd.
export function maakNet(cb, ruimteVast = '') {
  let sessie = 0; // elke stop() maakt oude callbacks onschadelijk
  let peers = [], gastheer = false, bezig = false, hc = null, ik = -1, lobbySpelers = [], aantal = 4, timer = 0, gezien = false, gemeld = false, zoeker = null;
  const kamer = maakKamer(), gasten = new Map(); // peer-id -> verbinding
  const knoppen = new Map(); // plek -> { x, y, actie, n: drukken nog uit te spelen, vorige, op: laatst gehoord (ms) }
  const NIEUWE_KNOP = () => ({ ...NUL, n: 0, vorige: false, op: performance.now() });
  let opGast = 0; // gast: laatst iets van de gastheer gehoord (ms)

  // aantal: zoveel spelers in totaal wil de gastheer (computers vullen aan).
  const info = () => ({ gastheer, ik, aantal, spelers: gastheer ? kamer.spelers() : lobbySpelers });
  const veilig = (c, msg) => { if (c && c.open) { try { c.send(msg); } catch { /* verbinding weg */ } } };

  function stop() {
    sessie += 1; clearTimeout(timer);
    for (const p of peers) { try { p.destroy(); } catch { /* al weg */ } }
    peers = []; gasten.clear(); kamer.leeg(); knoppen.clear();
    hc = null; gastheer = bezig = false; ik = -1; lobbySpelers = []; gezien = gemeld = false; zoeker = null;
  }

  // ---- gastheer ----
  function lobbyNaarAllen(toon = false) {
    for (const [p, c] of gasten) veilig(c, { t: 'lobby', jij: kamer.plekVan(p), aantal, spelers: kamer.spelers(), toon });
    cb.lobby(info(), toon);
  }
  function vanGast(c, d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'hallo') {
      if (gasten.has(c.peer)) return;
      if (bezig || kamer.erbij(c.peer, d.naam, d.figuur) < 0) { veilig(c, { t: 'vol' }); return; }
      gasten.set(c.peer, c);
      knoppen.set(kamer.plekVan(c.peer), NIEUWE_KNOP());
      lobbyNaarAllen();
      return;
    }
    if (!gasten.has(c.peer)) return;
    const k = knoppen.get(kamer.plekVan(c.peer));
    k.op = performance.now();
    if (d.t === 'kies' && !bezig) { kamer.kies(c.peer, d.figuur); lobbyNaarAllen(); }
    else if (d.t === 'in') {
      Object.assign(k, schoneInvoer(d));
      // Elke tik telt, ook als er meer tegelijk binnenkomen; de grens houdt een vreemd bericht kort.
      if (Number.isInteger(d.n) && d.n > 0) k.n = Math.min(30, k.n + d.n);
    }
  }
  function gastWeg(c) {
    if (!gasten.has(c.peer)) return;
    gasten.delete(c.peer);
    const plek = kamer.weg(c.peer);
    knoppen.delete(plek);
    cb.weg(plek);
    lobbyNaarAllen();
  }
  // Word gastheer van deze wifi-ruimte. ik = { naam, figuur }.
  async function maak(ikzelf, code = '') {
    stop();
    const s = sessie, ruimte = code || ruimteVast || await haalRuimte();
    if (s !== sessie) return;
    if (!ruimte) { cb.fout('Samen spelen lukt nu niet. Is er internet?'); return; }
    try { await laadPeer(); } catch { cb.fout('Samen spelen lukt nu niet. Is er internet?'); return; }
    if (s !== sessie) return;
    gastheer = true; ik = kamer.erbij('gastheer', ikzelf?.naam, ikzelf?.figuur);
    const p = new window.Peer(PREFIX + ruimte); peers.push(p);
    // De makelaar is alleen nodig om gevonden te worden; 'open' kan na herverbinden nog eens komen.
    let geopend = false;
    p.on('open', () => { if (sessie === s && !geopend) { geopend = true; cb.lobby(info(), true); } });
    p.on('connection', (c) => {
      c.on('data', (d) => { if (sessie === s) vanGast(c, d); });
      c.on('close', () => { if (sessie === s) gastWeg(c); });
      c.on('error', () => { if (sessie === s) gastWeg(c); });
    });
    p.on('disconnected', () => { setTimeout(() => { if (sessie === s) { try { p.reconnect(); } catch { /* later opnieuw */ } } }, 3000); });
    p.on('error', (e) => {
      if (sessie !== s || geopend || e.type === 'peer-unavailable') return;
      if (e.type === 'unavailable-id') { stop(); cb.bezet(); return; } // iemand anders was net eerder: opnieuw zoeken
      if (!p.open) { stop(); cb.fout('Kamer maken mislukt. Is er internet?'); }
    });
  }

  // ---- gast ----
  function kwijt() {
    if (zoeker) { const z = zoeker; stop(); z('leeg'); return; }
    const was = gezien; stop();
    if (was) cb.kwijt(); else cb.fout('Geen spel gevonden.');
  }
  // Wie de ruimte claimde kan een vreemde zijn: niets aannemen vóór meld().
  function vanGastheer(d) {
    if (!gemeld || !d || typeof d !== 'object') return;
    opGast = performance.now();
    if (d.t === 'lobby' || d.t === 'start') {
      const spelers = schoneSpelers(d.spelers);
      if (!spelers.some((q) => q.plek === d.jij) || (d.t === 'start' && !gezien)) return;
      clearTimeout(timer); gezien = true;
      ik = d.jij; lobbySpelers = spelers;
      if (d.t === 'lobby') aantal = [2, 3, 4].includes(d.aantal) ? d.aantal : 4;
      if (d.t === 'lobby') cb.lobby(info(), !!d.toon); else cb.start({ spelers, jij: ik });
    } else if (d.t === 'spel') { if (gezien) cb.spel(d.d); }
    else if (d.t === 'vol') { stop(); cb.fout('Dit spel zit al vol of is al begonnen.'); }
  }
  // Zoek een kamer op dit wifi. Uitkomst: { soort: 'gevonden'|'leeg'|'geen-wifi'|'gestopt', ruimte }.
  // Bij 'gevonden' staat de verbinding al open; meld() doet dan echt mee. Bij 'leeg': maak(ik, ruimte).
  async function zoek(code = '') {
    stop();
    const s = sessie, ruimte = code || ruimteVast || await haalRuimte();
    if (s !== sessie) return { soort: 'gestopt', ruimte: '' };
    if (!ruimte) return { soort: 'geen-wifi', ruimte: '' };
    try { await laadPeer(); } catch { return { soort: 'geen-wifi', ruimte }; }
    if (s !== sessie) return { soort: 'gestopt', ruimte: '' };
    return new Promise((klaar) => {
      zoeker = (soort) => klaar({ soort, ruimte });
      timer = setTimeout(kwijt, 8000);
      const p = new window.Peer(); peers.push(p);
      p.on('open', () => {
        if (sessie !== s) return;
        const v = hc = p.connect(PREFIX + ruimte, { serialization: 'json', reliable: true });
        v.on('open', () => { if (sessie === s && zoeker) { clearTimeout(timer); const z = zoeker; zoeker = null; z('gevonden'); } });
        v.on('data', (d) => { if (sessie === s) vanGastheer(d); });
        v.on('close', () => { if (sessie === s) kwijt(); });
      });
      // Alleen fouten die de verbinding raken; een haperende seinserver bij een open verbinding negeren we.
      p.on('error', (e) => { if (sessie === s && !(hc && hc.open && e.type !== 'peer-unavailable')) kwijt(); });
    });
  }
  function meld(ikzelf) {
    const s = sessie;
    gemeld = true;
    veilig(hc, { t: 'hallo', naam: schoneNaam(ikzelf?.naam), figuur: ikzelf?.figuur });
    clearTimeout(timer); timer = setTimeout(() => { if (sessie === s && !gezien) kwijt(); }, 8000);
  }

  return {
    zoek, maak, meld, stop, info,
    get actief() { return peers.length > 0; },
    get gastheer() { return gastheer; },
    // Gastheer: het gekozen aantal spelers; mag ook voor maak().
    zetAantal(n) { aantal = n; if (gastheer && !bezig) lobbyNaarAllen(); },
    // Eigen figuur wisselen in de wachtkamer.
    kies(figuur) { if (gastheer) { kamer.kies('gastheer', figuur); lobbyNaarAllen(); } else veilig(hc, { t: 'kies', figuur }); },
    // Gast: eigen invoer (invoer.neemNet) naar de gastheer (ongeveer 30 keer per seconde, en direct bij een druk).
    stuurInvoer(i) { if (!gastheer) veilig(hc, { t: 'in', x: as(i.x), y: as(i.y), a: !!i.actie, n: i.n ?? 0 }); },
    // Gastheer: invoer van de gasten voor de volgende spelstap, { p2: {x,y,actie}, ... }. Eén keer per stap aanroepen.
    invoer() {
      const uit = {};
      for (const { plek } of kamer.spelers()) {
        if (plek === 0) continue;
        const k = knoppen.get(plek);
        if (!k) { uit[`p${plek + 1}`] = { ...NUL }; continue; }
        // Per stap één flank: tussen twee drukken eerst een stap "los".
        let actie = false;
        if (!(k.n && k.vorige)) { actie = k.n > 0 || k.actie; if (k.n) k.n--; }
        k.vorige = actie;
        uit[`p${plek + 1}`] = { x: k.x, y: k.y, actie };
      }
      return uit;
    },
    // Gastheer: spelstand of schermwissel naar alle gasten.
    zend(d) { if (gastheer) for (const c of gasten.values()) veilig(c, { t: 'spel', d }); },
    // Gastheer: het potje begint. Geeft { spelers, jij } voor de gastheer; spelers kan zo in maakPotje().
    start() {
      bezig = true;
      const spelers = kamer.spelers();
      for (const { plek } of spelers) knoppen.set(plek, NIEUWE_KNOP());
      for (const [p, c] of gasten) veilig(c, { t: 'start', jij: kamer.plekVan(p), spelers });
      return { spelers, jij: 0 };
    },
    // Elke seconde, in wachtkamer en potje: teken van leven naar de andere kant.
    ping() { if (gastheer) for (const c of gasten.values()) veilig(c, { t: 'ping' }); else if (gemeld) veilig(hc, { t: 'ping' }); },
    // Gastheer: plekken van gasten die al `ms` niets lieten horen (tabblad dicht, toestel in slaap, wifi weg).
    stil: (ms) => kamer.spelers().map((s) => s.plek).filter((p) => p && performance.now() - (knoppen.get(p)?.op ?? 0) > ms),
    // Gast: zo lang (ms) is de gastheer al stil.
    stilte: () => performance.now() - opGast,
    // Dit toestel sliep zelf: nog niemand afschrijven.
    vers() { opGast = performance.now(); for (const k of knoppen.values()) k.op = opGast; },
    naarLobby() { if (gastheer) { bezig = false; lobbyNaarAllen(true); } },
    // Gastheer: de gast op deze plek laat niets meer horen (tabblad dicht, toestel in slaap).
    weg(plek) { for (const [p, c] of [...gasten]) if (kamer.plekVan(p) === plek) { gastWeg(c); try { c.close(); } catch { /* al weg */ } } },
  };
}
