// Het 3D-beeld: één canvas voor de minigames, het draaiende figuur in het menu en het podium.
import * as THREE from './vendor/three.module.js';
import { CAMERA, VELD } from './config.js';
import { Bouwer, glad, klok, leefAlles, maakEffecten, mix, stand, vormen } from './bouw.js';
import { maakFeest } from './feest.js';
import { maakFiguur, figuurInfo, ruimOp } from './figuren.js';

// Toestel herkennen aan de maat; er is geen keuzescherm.
export const indeling = (breed, hoog) => ({ toestel: Math.min(breed, hoog) >= 700 ? 'tablet' : 'telefoon' });

// Hier loopt de score vanzelf of per tik op: geen gouden flits en geen zwevende getallen.
const DOORLOPEND = ['ballon', 'wegvallendetegels', 'kroonjacht', 'verfstrijd', 'sjoelbaan'];
// Wat er voor speler id veranderde tussen twee staten: flits 'goed', 'slecht' of null, erbij = het zwevende getal.
// "Slecht nieuws" per minigame:
//   duwplateau: geraakt loopt op (geduwd), score omlaag (leven kwijt), uit
//   muntenvangen: niets (er zijn geen minpunten)
//   balkspringen: uit          sprintrace: val loopt op (struikelen)
//   ballon: uit en score omlaag (knal)    wegvallendetegels: uit         kleurvlak: straf loopt op (laatste)
//   bomdoorgeven: je krijgt de bom (staat.houder), uit                   kistkiezen: niets (inhoud is 0 tot 3)
//   hengelen: fout (te vroeg)     uilenwacht, kroonjacht, verfballen: geraakt loopt op     krukkendans: straf, fout
//   tikkertje: je wordt tikker (staat.tikker)     schietkraam: score omlaag (stinkbom)     schapendrijven: niets
//   verfstrijd: niets (de score zakt vanzelf als een ander over jouw verf loopt)
export function nieuws(spelId, oud, nieuw, id) {
  const was = oud.spelers.find((s) => s.id === id), is = nieuw.spelers.find((s) => s.id === id);
  if (!was || !is) return { flits: null, erbij: 0 };
  const erbij = DOORLOPEND.includes(spelId) ? 0 : (is.score ?? 0) - (was.score ?? 0);
  const slecht = erbij < 0 || (is.uit && !was.uit) || (is.fout && !was.fout)
    || is.val > was.val || is.straf > was.straf || is.geraakt > was.geraakt
    || (spelId === 'bomdoorgeven' && nieuw.houder === id && oud.houder !== id) || (nieuw.tikker === id && oud.tikker !== id);
  return { flits: slecht ? 'slecht' : erbij > 0 ? 'goed' : null, erbij };
}

const RICHTING = new THREE.Vector3(...CAMERA.positie).normalize();
// Kleinste camera-afstand waarbij het hele speelveld in beeld is, met ruimte voor de balk boven en de duimen opzij.
export function cameraAfstand(verhouding) {
  const th = Math.tan((CAMERA.fov * Math.PI) / 360), breed = verhouding > 1.6 ? 0.86 : 0.97;
  const boven = new THREE.Vector3(0, RICHTING.z, -RICHTING.y), p = new THREE.Vector3();
  let afstand = 0;
  for (const x of [-VELD.breedte / 2, VELD.breedte / 2]) for (const y of [0, VELD.hoogte]) for (const z of [-VELD.diepte / 2, VELD.diepte / 2]) {
    p.set(x, y, z);
    afstand = Math.max(afstand, p.dot(RICHTING) + Math.max(Math.abs(x) / (th * verhouding * breed), Math.abs(p.dot(boven)) / (th * 0.8)));
  }
  return afstand;
}

// Kwaliteitstrappen: eerst minder beeldpunten, dan pas een kleinere schaduwkaart.
export const TRAPPEN = Object.freeze([[2, 2048], [1.6, 2048], [1.3, 2048], [1.3, 1024], [1, 1024], [1, 512]].map(Object.freeze));
const TRAAG = 1000 / 45, METINGEN = 50; // langzamer dan 45 beelden per seconde telt als traag

// meet(ms) -> trap. Gaat alleen omlaag. Helpt een trap niet, dan ligt de traagheid ergens anders (bijvoorbeeld een iPad in
// energiebesparing, die altijd 30 beelden per seconde toont): dan terug en niet verder verslechteren.
export function maakRegelaar() {
  let trap = 0, som = 0, n = 0, overslaan = 30, vorige = 0, begin = 0, mis = 0, vast = false;
  return {
    meet(ms) {
      if (ms <= 0 || ms > 250) return trap;          // stilstand of een verborgen tabblad
      if (overslaan > 0) { overslaan--; return trap; }
      som += ms;
      if (++n < METINGEN) return trap;
      const gem = som / n; som = n = 0;
      if (vast || gem < TRAAG) { vorige = 0; mis = 0; return trap; }
      mis = vorige && gem > vorige * 0.93 ? mis + 1 : 0;
      if (!mis) begin = trap;                        // deze trap hielp (of is de eerste): hierheen terug als de volgende niets doen
      if (mis >= 2) { trap = begin; vast = true; return trap; }
      vorige = gem;
      if (trap < TRAPPEN.length - 1) { trap++; overslaan = 10; }
      return trap;
    },
    rust() { overslaan = 30; som = n = 0; vorige = 0; mis = 0; },   // na een nieuw veld: opbouwen telt niet mee
  };
}

const GEWOON = { hemel: '#ffffff', bodem: '#8a7ab0', vulKracht: 1.5, zon: [-7, 14, 8], zonKleur: '#fff3dc', zonKracht: 2.4, rand: '#ffffff', randKracht: 0, schaduw: 12 };

export function maakScherm(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(CAMERA.fov, 4 / 3, 0.25, 400);
  scene.background = new THREE.Color('#9fd3f2');
  // Hoofdlicht met schaduw, invullicht van boven en onder, randlicht van schuin achter.
  const zon = new THREE.DirectionalLight(), rand = new THREE.DirectionalLight(), vul = new THREE.HemisphereLight(), pmrem = new THREE.PMREMGenerator(renderer);
  zon.castShadow = true; zon.shadow.normalBias = 0.03; zon.shadow.bias = -0.0004; zon.shadow.radius = 2; rand.position.set(6, 7, -10);
  scene.add(vul, zon, rand);
  let spiegel = null;
  // Een minigame roept dit niet zelf aan maar via zetThema in js/bouw.js; null = het gewone licht.
  scene.userData.zetLicht = (t, lucht) => {
    const q = t ?? GEWOON;
    vul.color.set(q.hemel); vul.groundColor.set(q.bodem); vul.intensity = q.vulKracht; zon.color.set(q.zonKleur); zon.intensity = q.zonKracht; zon.position.set(...q.zon).setLength(24);
    rand.color.set(q.rand); rand.intensity = q.randKracht;
    Object.assign(zon.shadow.camera, { left: -q.schaduw, right: q.schaduw, top: q.schaduw, bottom: -q.schaduw, near: 2, far: 50 }); zon.shadow.camera.updateProjectionMatrix();
    spiegel?.dispose(); spiegel = null; scene.userData.opening = !!t;
    if (!lucht) return;
    const los = new THREE.Scene(); los.add(lucht.clone());   // de lucht weerspiegelt in metaal, water en ogen
    spiegel = pmrem.fromScene(los, 0, 1, 400); scene.environment = spiegel.texture;
  };
  scene.userData.zetLicht(null);

  let sleutel = '', beeld = null, beweeg = null, soort = '', vlucht = 1;
  const regelaar = maakRegelaar(); let trap = -1, vorigeT = 0;
  function zetTrap(nieuw) {
    if (nieuw === trap) return;
    const kaart = TRAPPEN[nieuw][1]; trap = nieuw;
    if (zon.shadow.mapSize.x !== kaart) { zon.shadow.mapSize.set(kaart, kaart); zon.shadow.map?.dispose(); zon.shadow.map = null; }
    maat();
  }

  const eind = new THREE.Vector3(), laag = new THREE.Vector3(), kijk = new THREE.Vector3();
  function richt() {
    if (soort === 'figuur') { const b = Math.min(1.35, 0.62 * camera.aspect); camera.position.set(b, 1.75, 5.2); camera.lookAt(b, 0.95, 0); }
    else if (soort === 'podium') { camera.position.set(0, 3, 10.5); camera.lookAt(0, 1.75, 0); }
    else {
      // vlucht 0 = laag openingsshot met lucht en horizon (uitlegkaart), 1 = de vaste spelcamera
      const d = cameraAfstand(camera.aspect), v = glad(0, 1, vlucht), t = klok.tijd.value * 0.09;
      eind.copy(RICHTING).multiplyScalar(d); laag.set(Math.sin(t) * 7, 4.2, d * 0.92);
      camera.position.lerpVectors(laag, eind, v); camera.lookAt(kijk.set(CAMERA.doel[0], mix(2.1, CAMERA.doel[1], v), mix(-4, CAMERA.doel[2], v)));
    }
  }
  function maat() {
    const b = canvas.clientWidth, h = canvas.clientHeight;
    if (!b || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, TRAPPEN[Math.max(0, trap)][0]));
    renderer.setSize(b, h, false);
    camera.aspect = b / h; camera.updateProjectionMatrix();
    klok.hoogte.value = canvas.height / (2 * Math.tan((CAMERA.fov * Math.PI) / 360));
    richt();
  }
  addEventListener('resize', maat);
  zetTrap(0);

  // Nieuwe inhoud alleen als de sleutel wisselt.
  function wissel(nieuweSleutel, nieuweSoort, bouw) {
    if (nieuweSleutel === sleutel) return;
    beeld?.weg();
    // De pijl moet opnieuw zoeken: weg() haalt alleen de bovenste groep weg, de oude figuur houdt zijn parent.
    mijnGroep = null;
    for (const z of zwevers.splice(0)) z.el.remove();
    sleutel = nieuweSleutel; soort = nieuweSoort; beweeg = null; vlucht = 1;
    beeld = bouw(); regelaar.rust();
    richt();
  }

  // Draaiplateau in de kleur van het figuur. Het feestterrein blijft staan als alleen het figuur wisselt.
  let feest = null, pop = null;
  function zetPop(id) {
    if (pop) ruimOp(pop);
    const v = vormen(THREE), b = new Bouwer(THREE), f = maakFiguur(id, THREE), { kleur } = figuurInfo(id);
    b.voeg(v.draai([[1.28, 0], [1.34, 0.04], [1.3, 0.16], [1.16, 0.22], [1.14, 0.3]], 56), { laag: 'metaal', uv: [8, 0.6], kleur, kleur2: '#ffffff', ruw: 0.35, metaal: 0.25 });
    b.voeg(v.staaf(1.14, 1.14, 0.02, 56), { pos: [0, 0.3, 0], laag: 'tegels', maat: 0.56, kleur: '#fff1d8', kleur2: kleur, ruw: 0.45 });
    b.voeg(v.ring(1.15, 0.035, 64, 8), { pos: [0, 0.31, 0], rot: [Math.PI / 2, 0, 0], kleur: '#ffc93c', metaal: 0.8, ruw: 0.25 });
    for (let i = 0; i < 20; i++) { const a = i / 20 * 2 * Math.PI; b.voeg(v.bol(0.05, 14, 10), { pos: [Math.cos(a) * 1.32, 0.12, Math.sin(a) * 1.32], kleur: '#ffe9a8', gloei: 0.5 }); }
    pop = new THREE.Group(); f.scale.setScalar(1.12); f.position.y = 0.31; pop.add(b.mesh(), f); pop.userData.figuur = f; feest.groep.add(pop);
  }
  function figuur(id) {
    if (soort !== 'figuur') wissel(`figuur:${id}`, 'figuur', () => { feest = maakFeest(THREE, scene, 2.2); zetPop(id); return feest; });
    else if (sleutel !== `figuur:${id}`) { sleutel = `figuur:${id}`; zetPop(id); }
    else return;
    const begin = klok.tijd.value, f = pop.userData.figuur;
    stand(f, 'juich');                  // even zwaaien bij het kiezen, daarna rustig rondkijken
    beweeg = (t) => { const x = t - begin; if (x > 1.5) stand(f); pop.rotation.y = 0.3 + Math.sin(Math.max(0, x - 1.2) * 0.55) * 0.8; feest.zet(); };
  }

  // stand: van eerste naar laatste, met figuur en plaats.
  function podium(uitslag) {
    wissel(`podium:${uitslag.map((s) => s.id + s.figuur + s.plaats).join()}`, 'podium', () => {
      const veld = maakFeest(THREE, scene, 6.2), v = vormen(THREE), b = new Bouwer(THREE), fx = maakEffecten(THREE, 700), figuren = [];
      uitslag.forEach((s, i) => {
        const x = [0, -2.3, 2.3, 4.5][i], h = [0, 1.9, 1.25, 0.8, 0.14][s.plaats], kleur = ['#ffc93c', '#cfd6e6', '#d9915a', '#8a76c9'][s.plaats - 1];
        b.voeg(v.blok(2, h, 1.8, 0.07, 2), { pos: [x, h / 2, 0], laag: 'metaal', maat: 1, kleur, ruw: 0.35, metaal: s.plaats < 4 ? 0.45 : 0.1 });
        b.voeg(v.blok(2.1, 0.1, 1.9, 0.04, 1), { pos: [x, h, 0], kleur: '#fff1d8', laag: 'hout', maat: 1.2, kleur2: '#d9b98a' });
        for (let j = 0; j < 4 - s.plaats; j++) b.voeg(v.bol(0.1, 14, 8), { pos: [x + (j - (3 - s.plaats) / 2) * 0.3, h * 0.55, 0.92], schaal: [1, 1, 0.4], kleur: '#fff3c4', gloei: 0.9 });
        const f = maakFiguur(s.figuur, THREE);
        f.position.set(x, h + 0.05, 0.1); veld.groep.add(f); stand(f, s.plaats === 4 ? 'baal' : s.plaats === 1 ? 'juich' : '');
        figuren.push(f);
      });
      veld.groep.add(b.mesh(), fx.mesh);
      let volgende = 0;
      beweeg = (t) => {
        veld.zet();
        figuren.forEach((f, i) => { f.rotation.y = Math.sin(t * 1.2 + i) * 0.35; });
        if (t > volgende) { volgende = t + 0.55; fx.confetti(Math.random() * 10 - 5, 0.3, Math.random() * 1.5 - 2); }
      };
      return veld;
    });
  }

  // De pijl "jij": gewone HTML boven het canvas, elk beeld boven de eigen figuur gezet.
  const pijl = document.getElementById('jij'), kop = new THREE.Vector3();
  let spel = null, mijn = '', mijnGroep = null;
  function zoek(figuurId) {
    let groep = null;
    scene.traverse((o) => { if (!groep && o.userData.figuur === figuurId) groep = o; });
    return groep;
  }
  // Schermplek boven een figuur, of null als die niet in beeld is.
  function plek(groep, hoog) {
    for (let o = groep; o; o = o.parent) if (!o.visible) return null;
    groep.localToWorld(kop.set(0, hoog, 0)).project(camera);
    if (Math.abs(kop.x) >= 1 || Math.abs(kop.y) >= 1.2 || kop.z >= 1) return null;
    return [(kop.x + 1) / 2 * canvas.clientWidth, Math.max(48, (1 - kop.y) / 2 * canvas.clientHeight)];
  }
  function wijs() {
    const zien = soort === 'spel' && !!mijn;
    if (zien && (mijnGroep?.userData.figuur !== mijn || !mijnGroep.parent)) mijnGroep = zoek(mijn);
    const p = zien && mijnGroep ? plek(mijnGroep, 1.75) : null;
    pijl.hidden = !p;
    if (p) pijl.style.transform = `translate(${p[0]}px, ${p[1]}px)`;
    for (const z of zwevers) zetZwever(z);
  }

  // Zwevende getallen bij de figuren: zelfde techniek als de pijl, hooguit vijf tegelijk.
  const zwevers = [];
  function zetZwever(z) {
    const p = plek(z.groep, 1.4);
    if (!p) return;                          // uit beeld (in het water gevallen): blijft staan waar hij was
    z.el.style.transform = `translate(${p[0]}px, ${p[1]}px)`;
    z.el.hidden = false;
  }
  function weg(z) {
    const i = zwevers.indexOf(z);
    if (i >= 0) zwevers.splice(i, 1);
    z.el.remove();
  }
  function zweef(figuurId, erbij) {
    const groep = soort === 'spel' ? zoek(figuurId) : null;
    if (!groep) return;
    if (zwevers.length >= 5) weg(zwevers[0]);
    const el = document.createElement('div'), tekst = document.createElement('b');
    el.className = 'zweef'; el.hidden = true; el.setAttribute('aria-hidden', 'true');
    tekst.textContent = erbij > 0 ? `+${erbij}` : String(erbij);
    el.style.setProperty('--kleur', figuurInfo(figuurId).kleur);
    el.append(tekst); pijl.after(el);
    const z = { el, groep };
    zwevers.push(z); zetZwever(z);
    setTimeout(() => weg(z), 800);
  }

  // Lichte flits langs de schermrand; rustig, hooguit een paar per seconde. Slecht nieuws mag goud wel opvolgen.
  const rand2 = document.getElementById('flits');
  let flitsT = -Infinity, flitsSoort = '';
  function flits(nieuweSoort) {
    const t = performance.now();
    if (t - flitsT < 400 && !(nieuweSoort === 'slecht' && flitsSoort === 'goed')) return;
    flitsT = t; flitsSoort = nieuweSoort;
    rand2.dataset.soort = nieuweSoort;
    // Bij minder beweging blijft de rand even vol staan en verdwijnt dan, zonder uitvloeien.
    const rustig = matchMedia('(prefers-reduced-motion: reduce)').matches;
    rand2.animate([{ opacity: 1 }, { opacity: rustig ? 1 : 0 }], { duration: 300, easing: 'ease-in' });
    if (nieuweSoort === 'slecht') navigator.vibrate?.(60);   // Android; iPhone en iPad kennen dit niet
  }
  return {
    figuur, podium, renderer, scene, flits, zweef,
    // sleutel: uniek per ronde, zodat elke ronde met een vers beeld begint. fase: van het verloop, voor het openingsshot.
    // ikFiguur: het figuur-id van dit toestel, voor de pijl. Alleen tijdens aftellen en spelen.
    spel(nieuweSleutel, mg, staat, fase = 'spel', ikFiguur = '') {
      const nieuw = `spel:${nieuweSleutel}` !== sleutel;
      wissel(`spel:${nieuweSleutel}`, 'spel', () => (spel = mg.maakBeeld(THREE, scene)));
      mijn = ['aftel', 'spel', 'na'].includes(fase) ? ikFiguur : '';
      if (mijn) {
        pijl.style.setProperty('--kleur', figuurInfo(mijn).kleur);
        // Groot tijdens het aftellen en de eerste seconden, daarna klein en half doorzichtig.
        pijl.classList.toggle('klein', fase !== 'aftel' && (staat.t ?? 0) > 3);
      }
      if (scene.userData.opening && fase === 'kaart') vlucht = 0; else if (nieuw) vlucht = 1;
      spel.zet(staat);
    },
    teken(t) {
      const dt = vorigeT ? t - vorigeT : 0; vorigeT = t; klok.tijd.value = t;
      zetTrap(regelaar.meet(dt * 1000));
      if (canvas.width !== Math.floor(canvas.clientWidth * renderer.getPixelRatio()) || canvas.height !== Math.floor(canvas.clientHeight * renderer.getPixelRatio())) maat();
      beweeg?.(t);
      if (soort === 'spel' && scene.userData.opening) { vlucht = Math.min(1, vlucht + Math.min(dt, 0.05) / 1.7); richt(); }   // landt ruim voor de start
      leefAlles(scene, t);
      renderer.render(scene, camera);
      wijs();
    },
  };
}
