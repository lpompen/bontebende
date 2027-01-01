// Computerspelers: de bot() van de minigame met traagheid en echte fouten erbovenop. Iedereen speelt op
// dezelfde regels; alleen de computer wordt menselijker gemaakt.

// [zo lang houdt hij een stuurrichting vast (s), deel van de volle snelheid]
const STUUR = {
  duwplateau: [0.18, 0.85], muntenvangen: [0.22, 0.78], balkspringen: [0, 1], sprintrace: [0, 0.9],
  volgordetegels: [0.12, 0.85], ballon: [0, 1], wegvallendetegels: [0.12, 0.9], kleurvlak: [0.12, 0.85],
  bomdoorgeven: [0.15, 0.9], kistkiezen: [0.1, 0.8],
};
// Af en toe even niet opletten: [kans per seconde, kortst (s), langst (s)]
const DROMEN = { duwplateau: [0.2, 0.3, 0.8], muntenvangen: [0.25, 0.3, 0.7], wegvallendetegels: [0.12, 0.3, 0.8] };
// Reageren op iets nieuws: [waaraan je het merkt, kortst (s), langst (s)]
const NIEUW = {
  volgordetegels: [(s, id) => `${s.fase}${s.reeks.length}.${s.spelers.find((p) => p.id === id).stap}`, 0.2, 0.6],
  kleurvlak: [(s) => `${s.ronde}${s.fase}`, 0.35, 1.3],
  bomdoorgeven: [(s) => s.houder, 0.2, 0.9],
  kistkiezen: [(s) => s.ronde, 0.4, 2.2],
};

// denk = de bot() van de minigame. Eén maakBot per computerspeler per minigame.
export function maakBot(spelId, denk, rnd = Math.random) {
  const [herdenk, basis] = STUUR[spelId] ?? [0.15, 0.85];
  const vaardig = rnd(), tussen = (a, b) => a + rnd() * (b - a);
  // Eigen aard wordt per potje getrokken en hangt dus nooit van de plek af.
  const vaart = spelId === 'sprintrace' || spelId === 'volgordetegels' ? basis * tussen(0.93, 1.07) : basis;
  const lui = tussen(0.1, 0.35);
  let gretig = rnd() < 0.15 ? tussen(8, 26) : Infinity; // ballon
  const eigen = spelId === 'ballon' ? { tempo: tussen(3.6, 4.4), fase: rnd() } : undefined;
  let stil = 0, sleutel, x = 0, y = 0, houd = 0, druk = null, flits = false, fout = null, ronde = null, hek = null, poortMis = false;

  // Per nieuwe druk op de knop beslissen: overslaan, of iets later.
  function knop(staat, wil, dt) {
    if (!wil) { druk = null; return false; }
    if (!druk) {
      const mis = spelId === 'balkspringen' ? 0.04 + 0.1 * Math.min(1, staat.t / 45) + 0.05 * (1 - vaardig)
        : spelId === 'sprintrace' ? 0.18 : spelId === 'ballon' ? lui : spelId === 'duwplateau' ? 0.3 : 0;
      const wacht = spelId === 'balkspringen' || spelId === 'sprintrace' ? tussen(0.02, 0.12) : 0;
      druk = { mis: rnd() < mis, wacht };
    }
    druk.wacht -= dt;
    return !druk.mis && druk.wacht <= 0;
  }

  // Wat de computer denkt te zien: soms onthoudt hij de reeks of de kleur verkeerd.
  function zicht(staat) {
    if (spelId === 'volgordetegels') {
      if (staat.ronde !== ronde) {
        ronde = staat.ronde;
        const lang = staat.reeks.length;
        // Vaak fout en onderling verschillend: anders eindigen de computers te vaak gelijk.
        const kans = 0.3 + 0.6 * (1 - vaardig);
        fout = rnd() < kans ? { i: Math.floor(rnd() * lang), schuif: 1 + Math.floor(rnd() * 3) } : null;
      }
      if (fout) return { ...staat, reeks: staat.reeks.map((k, i) => (i === fout.i ? (k + fout.schuif) % 4 : k)) };
    }
    if (spelId === 'kleurvlak') {
      if (staat.ronde !== ronde) { ronde = staat.ronde; fout = rnd() < 0.15 + 0.4 * (1 - vaardig) ? 1 + Math.floor(rnd() * 5) : 0; }
      if (fout) return { ...staat, doel: (staat.doel + fout) % 6 };
    }
    return staat;
  }

  return (staat, id, dt) => {
    const nieuw = NIEUW[spelId];
    if (nieuw) {
      const k = nieuw[0](staat, id);
      if (k !== sleutel) { sleutel = k; stil = tussen(nieuw[1], nieuw[2]); houd = 0; }
    }
    const droom = DROMEN[spelId];
    if (droom && stil <= 0 && rnd() < droom[0] * dt) stil = tussen(droom[1], droom[2]);
    if (stil > 0) { stil -= dt; return { x: 0, y: 0, actie: false }; }

    const wens = denk(zicht(staat), id, eigen);
    houd -= dt;
    if (houd <= 0) { houd = herdenk; x = wens.x * vaart; y = wens.y * vaart; }
    let actie = knop(staat, wens.actie, dt);
    // Soms te gretig bij de ballon: hij pompt door tot de knal, daarna heeft hij zijn les geleerd.
    if (spelId === 'ballon') {
      if (staat.spelers.find((p) => p.id === id).uit) { if (staat.t > gretig) gretig = Infinity; }
      else if (staat.t > gretig) actie = flits = !flits;
    }
    // Soms vergeet hij onder de poort door te glijden.
    if (spelId === 'sprintrace') {
      const ik = staat.spelers.find((p) => p.id === id);
      if (ik.nr !== hek) { hek = ik.nr; poortMis = rnd() < 0.18; }
      if (poortMis && staat.baan[ik.nr]?.s === 'poort') return { x, y: 0, actie };
    }
    return { x, y, actie };
  };
}
