// Appareil où tourne le jeu : cran d'allègement pour Android (0 : ordinateur, aucun changement).
// Le facteur limitant y est la mémoire, pas la vitesse : au-delà d'une limite, Android arrête le jeu d'un coup.
//   1 : réglages de départ d'Android ; 2 et 3 : après un arrêt (MainActivity.java relance avec ?leger=2 puis 3),
//       images bornées à 512 puis 256 px, moins d'habitants.
// Les images de l'APK sont déjà réduites à la construction (scripts/android/alleger.py). ?leger=N marche aussi sur
// l'ordinateur, pour essayer. Pur : ni Three.js, ni page à l'import (tests).
export function lireCran(recherche = '', agent = '') {
  const v = new URLSearchParams(recherche).get('leger');
  if (v !== null && /^[0-3]$/.test(v)) return Number(v);
  return /Android/i.test(agent) ? 1 : 0;
}

export const CRAN = lireCran(globalThis.location?.search, globalThis.navigator?.userAgent);

export const APPAREIL = {
  cran: CRAN,
  cote: [Infinity, 1024, 512, 256][CRAN], // côté le plus grand d'une image envoyée à la puce graphique (px)
  qualite: CRAN ? 'low' : 'medium', // qualité d'une partie neuve
  force: CRAN >= 2, // après un arrêt : qualité basse, quel que soit le réglage enregistré
  // un pixel de page vaut 2 à 3 pixels d'un petit écran dense : sans ce facteur l'image y serait très floue
  pixels: CRAN ? 1.5 : 1,
  habitants: [1, 1, 0.5, 0.5][CRAN],
};

// Images trop grandes réduites par Three.js à l'envoi (WebGLTextures.resizeImage lit cette limite)
export function bornerImages(renderer) {
  const c = renderer.capabilities;
  if (APPAREIL.cote < c.maxTextureSize) c.maxTextureSize = APPAREIL.cote;
}

// Image perdue (puce graphique à court de mémoire) : la partie est enregistrée, puis la coque Android relance plus léger.
// Sur l'ordinateur, rien ne change.
export function surveillerImage(toile, enregistrer) {
  if (!CRAN) return;
  toile.addEventListener('webglcontextlost', () => {
    Promise.resolve().then(enregistrer).catch(() => {}).then(() => setTimeout(() => { globalThis.location.href = '/panne'; }, 400));
  });
}
