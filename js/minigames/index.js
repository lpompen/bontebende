// Alle minigames. Een potje speelt er een deel van (kiesSpellen in js/spelkern.js).
import * as duwplateau from './duwplateau.js';
import * as muntenvangen from './muntenvangen.js';
import * as balkspringen from './balkspringen.js';
import * as sprintrace from './sprintrace.js';
import * as ballon from './ballon.js';
import * as wegvallendetegels from './wegvallendetegels.js';
import * as kleurvlak from './kleurvlak.js';
import * as bomdoorgeven from './bomdoorgeven.js';
import * as kistkiezen from './kistkiezen.js';
import * as hengelen from './hengelen.js';
import * as uilenwacht from './uilenwacht.js';
import * as kroonjacht from './kroonjacht.js';
import * as verfstrijd from './verfstrijd.js';
import * as krukkendans from './krukkendans.js';
import * as tikkertje from './tikkertje.js';
import * as verfballen from './verfballen.js';
import * as schietkraam from './schietkraam.js';
import * as schapendrijven from './schapendrijven.js';
import * as rollendetonnen from './rollendetonnen.js';
import * as vloedgolf from './vloedgolf.js';
import * as sjoelbaan from './sjoelbaan.js';

export const MINIGAMES = Object.freeze([
  duwplateau, muntenvangen, balkspringen, sprintrace, ballon, wegvallendetegels, kleurvlak, bomdoorgeven, kistkiezen,
  hengelen, uilenwacht, kroonjacht, verfstrijd, krukkendans, tikkertje, verfballen, schietkraam, schapendrijven, rollendetonnen, vloedgolf, sjoelbaan,
]);
