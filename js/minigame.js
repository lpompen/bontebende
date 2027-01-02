// Het contract voor een minigame. Elke module js/minigames/<id>.js exporteert precies de zeven namen hieronder.
// Controle: tests/mg-hulp.js (controleerMinigame).
//
// Wie draait wat: alleen de gastheer roept start, stap, klaar, rangorde en bot aan. Hij stuurt `staat` als JSON
// naar de andere toestellen; daar en bij hemzelf tekent maakBeeld die staat. Een minigame kent geen netwerk.

/**
 * @typedef {Object} Speler
 * @property {'p1'|'p2'|'p3'|'p4'} id
 * @property {string} naam      naam voor in beeld
 * @property {string} figuur    id uit FIGUREN (js/figuren.js)
 * @property {boolean} computer
 * Er zijn 2, 3 of 4 spelers (computers vullen aan); de id's sluiten niet altijd aan (p1 en p4 kan).
 */

/**
 * @typedef {Object} Invoer
 * @property {number} x      -1..1, positief = naar rechts op het scherm (= +x in de wereld)
 * @property {number} y      -1..1, positief = omhoog op het scherm, van de camera af (= -z in de wereld)
 * @property {boolean} actie true zolang de actieknop is ingedrukt. Wil je per druk één keer reageren, bewaar dan
 *                           zelf de vorige waarde in de staat (flank: actie && !vorige).
 * De invoer van een tik is { p1: Invoer, p2: Invoer, p3: Invoer, p4: Invoer }; elke speler staat erin.
 * x en y samen kunnen langer zijn dan 1 (hoek): deel zelf door Math.max(1, Math.hypot(x, y)).
 */

/**
 * @typedef {Object} Staat
 * Vorm is vrij per minigame, met deze regels:
 *  - alleen gewone JSON: objecten, arrays, strings, eindige getallen, booleans en null.
 *    Geen undefined, NaN, Infinity, Map, Set, functies, klassen of three.js-objecten.
 *  - alles wat maakBeeld nodig heeft staat erin (ook figuur-id's en toevallige waarden zoals een plattegrond).
 *  - verplichte velden:
 *      t        {number}  verstreken speeltijd in seconden (start op 0, += dt in stap)
 *      spelers  {Array<{id, naam, figuur, computer, ...eigen velden}>}  alle 4, in dezelfde volgorde als bij start
 *  - optionele velden die het spelscherm toont:
 *      spelers[i].score {number}   spelers[i].uit {boolean} (uitgeschakeld)
 *      tekst            {string}   korte grote melding midden boven ('' = niets)
 * Houd de staat klein (liefst onder 4 kB): hij gaat ongeveer 20 keer per seconde over het wifi.
 */

/**
 * @typedef {Array<string|string[]>} Rangorde
 * Speler-id's van eerste naar laatste. Gelijkspel = een geneste array met de gelijken:
 * ['p2', ['p1', 'p3'], 'p4'] betekent p2 eerste, p1 en p3 gedeeld tweede, p4 vierde. Elke speler precies één keer.
 * De punten (3-2-1-0, bij gelijkspel eerlijk verdeeld) rekent js/spelkern.js; de minigame niet.
 */

/**
 * De exports van js/minigames/<id>.js:
 *
 * meta       { id, titel, uitleg, duurSec }   id = bestandsnaam; uitleg is één zin; duurSec 30..60
 * start(spelers: Speler[]) -> Staat           nieuwe staat; wijzig `spelers` niet
 * stap(staat, invoer, dt) -> Staat            dt is altijd TIK (1/60 s). Mag de staat wijzigen en teruggeven;
 *                                             de aanroeper gebruikt altijd het resultaat.
 * klaar(staat) -> boolean                     uiterlijk true zodra staat.t >= meta.duurSec
 * rangorde(staat) -> Rangorde                 geldig op elk moment
 * bot(staat, spelerId) -> Invoer              wat een computerspeler nu zou doen, zonder fouten of vertraging
 *                                             (die voegt js/bot.js toe). Wijzigt de staat niet.
 * maakBeeld(THREE, scene) -> { zet(staat), weg() }
 *
 * Math.random mag in start, stap en bot (en in beeldeffecten die de uitslag niet raken). Geen DOM, geen window, geen timers, geen globale of module-state die
 * tussen potjes blijft staan, en geen import van three.js (THREE komt als parameter binnen).
 *
 * Speelveld (VELD in js/config.js): grondvlak y = 0, midden (0,0), x -8..8, z -5..5, hoogte 0..2,5 in beeld.
 * Alles wat de speler moet zien blijft daarbinnen.
 *
 * Wat maakBeeld mag aannemen:
 *  - importeer uit '../bouw.js' (de beeldkist) en '../figuren.js'; verder niets. Lees de beeldgids bovenaan js/bouw.js.
 *    Het voorbeeld van het gewenste niveau is js/minigames/duwplateau.js.
 *  - scene heeft al hoofd-, invul- en randlicht, schaduw en een achtergrond. Voeg zelf geen lichten of camera toe.
 *  - lucht, mist, lichtkleur, weerspiegeling en schaduwvlak zet je met één thema, als eerste in maakBeeld:
 *      const thema = zetThema(THREE, scene, { zenit, midden, kim, zon, zonKleur, mist, mistKleur, schaduw, ... });
 *    en in weg(), als eerste: thema.weg(). Dat zet licht, achtergrond, mist en weerspiegeling terug zoals ze waren.
 *    Verander scene.background, scene.fog, scene.environment en de lampen dus nooit met de hand.
 *  - camera tijdens het spel: vast (CAMERA in js/config.js: fov 40, op (0,16,16), kijkt naar (0,0,0)); +z is onder in
 *    beeld. Die ziet de horizon niet: achter het veld is op een telefoon maar ruimte voor 1,8 m hoog op z = -10.
 *    Een veld met een thema krijgt vanzelf een laag openingsshot bij de uitlegkaart; dáár zie je lucht en horizon.
 *  - beweging van de omgeving loopt op klok.tijd.value uit '../bouw.js', niet op staat.t (die staat stil op de kaart).
 *  - figuren lopen, ademen en knipperen vanzelf (js/scherm.js roept leefAlles aan, op grond van hun verplaatsing). Zet
 *    alleen de stemming: stand(figuur, 'duw' | 'juich' | 'baal' | 'val' | '').
 *  - zet de vloer zelf neer (receiveShadow = true); spelers en losse voorwerpen castShadow = true.
 *  - maakFiguur(id, THREE) uit '../figuren.js' geeft een figuur met voeten op y = 0, ~1,6 hoog, neus naar +z.
 *  - zet(staat) krijgt steeds een verse kopie (na JSON), soms met sprongen in t: bewaar geen verwijzingen naar
 *    de staat en maak meshes lui aan bij de eerste zet.
 *  - weg() haalt alles wat je toevoegde uit de scene en ruimt op: ruimOp(object) uit '../figuren.js'.
 *    Materialen uit de beeldkist zijn gedeeld; ruimOp laat die heel. Maak je zelf een materiaal, dan ruimt hij dat op.
 *  - structuren komen uit de beeldkist (LAGEN). Geen canvas- of plaatjestexturen (DOM); DataTexture tot 512 px mag.
 *  - Budget: BUDGET in js/config.js (driehoeken en tekenopdrachten); tests/mg-hulp.js controleert het.
 *
 * @example
 * // js/minigames/voorbeeld.js: wie drukt het vaakst?
 * import { maakFiguur, ruimOp } from '../figuren.js';
 * export const meta = { id: 'voorbeeld', titel: 'Voorbeeld', uitleg: 'Druk zo vaak als je kunt.', duurSec: 30 };
 * export const start = (spelers) => ({ t: 0, spelers: spelers.map((s) => ({ ...s, score: 0, vast: false })) });
 * export function stap(staat, invoer, dt) {
 *   staat.t += dt;
 *   for (const s of staat.spelers) {
 *     if (invoer[s.id].actie && !s.vast) s.score += 1;
 *     s.vast = invoer[s.id].actie;
 *   }
 *   return staat;
 * }
 * export const klaar = (staat) => staat.t >= meta.duurSec;
 * export function rangorde(staat) {
 *   const scores = [...new Set(staat.spelers.map((s) => s.score))].sort((a, b) => b - a);
 *   return scores.map((n) => staat.spelers.filter((s) => s.score === n).map((s) => s.id));
 * } // een groep van één mag ook als array
 * export const bot = (staat) => ({ x: 0, y: 0, actie: Math.floor(staat.t * 8) % 2 === 0 });
 * export function maakBeeld(THREE, scene) {
 *   const groep = new THREE.Group(), figuren = new Map();
 *   scene.add(groep);
 *   return {
 *     zet(staat) {
 *       staat.spelers.forEach((s, i) => {
 *         if (!figuren.has(s.id)) { const f = maakFiguur(s.figuur, THREE); figuren.set(s.id, f); groep.add(f); }
 *         figuren.get(s.id).position.set(-4.5 + i * 3, 0, 0);
 *       });
 *     },
 *     weg() { ruimOp(groep); figuren.clear(); },
 *   };
 * }
 */
export const CONTRACT_FUNCTIES = Object.freeze(['start', 'stap', 'klaar', 'rangorde', 'bot', 'maakBeeld']);
