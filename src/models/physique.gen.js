// Généré par « npm run modeles:index » (scripts/modeles/index.mjs) : ne pas modifier à la main.
// Encombrement (m) de chaque espèce de la végétation, lu dans le physique.js de son dossier. Module pur,
// sans Three : le Worker le lit (world/islands/gen/kinds.js).
import plantes_herbe from './plantes/herbe/physique.js';
import rochers_blocs from './rochers/blocs/physique.js';

export const ENCOMBREMENT = {
  herbe: plantes_herbe.encombrement,
  rocher: rochers_blocs.rocher.encombrement,
  rocher_mousse: rochers_blocs.rocher_mousse.encombrement,
};

// Tronc grimpable des espèces qui en ont un (grimpe de leur physique.js) : axe en polyligne [x, y, z, r]
// dans le repère du modèle (pied en 0) et sommet { y, pose } (format : docs/modeles-arborescence.md).
export const GRIMPE = {
};
