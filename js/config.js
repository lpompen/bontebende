// Vaste spelwaarden. Eenheden: meters en seconden.
export const TIK = 1 / 60; // vaste tijdstap van elke minigame
export const AANTAL_SPELERS = 4; // lege plekken worden computerspelers
export const PUNTEN = Object.freeze([3, 2, 1, 0]); // per minigame: 1e t/m 4e

// Speelveld: grondvlak y = 0, midden (0, 0), x van -8 tot 8, z van -5 (achter) tot 5 (voor, bij de camera).
export const VELD = Object.freeze({ breedte: 16, diepte: 10, hoogte: 2.5 });
// Vaste camera. Bij een beeldverhouding vanaf 4:3 (iPad liggend) past het hele speelveld in beeld.
export const CAMERA = Object.freeze({ fov: 40, positie: Object.freeze([0, 16, 16]), doel: Object.freeze([0, 0, 0]) });

// Beeldbudget voor vloeiend op iPad. Scene = een heel speelveld met vier figuren, zonder de schaduwronde geteld;
// tekenopdrachten tellen die ronde wel mee (elke mesh met castShadow telt dubbel).
export const BUDGET = Object.freeze({ driehoekenFiguur: 16000, driehoekenScene: 130000, tekenopdrachten: 120 });
