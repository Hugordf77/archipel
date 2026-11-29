// Physique : maison au balcon (BAT-023).
// Données pures, sans import (lisibles par le Worker) : obstacles [[x, z, r]] en mètres, dans le
// repère du modèle (pied à l'origine, façade vers +Z). Le constructeur lit ici les cotes du corps de
// logis, du porche, de l'appentis, du balcon et de la cheminée, pour que la forme et ses obstacles ne
// divergent pas. Intérieur non visitable : aucun plancher (le balcon n'est pas accessible).

// corps de logis : longueur (X), profondeur (Z), dessus du soubassement, plancher de l'étage, sablière
// haute (égout), pente du toit en degrés
export const CORPS = { L: 6, P: 4.8, Y0: 0.5, YE: 2.65, YS: 4.4, PENTE: 50 };
// faîtage (au milieu : le toit est creusé, ses bouts se relèvent)
export const YF = CORPS.YS + (CORPS.P / 2) * Math.tan((CORPS.PENTE * Math.PI) / 180);

// porche de façade : appentis de x0 à x1 (haut contre le mur, saillie ext), poteaux (x), coupé au droit
// de la porte (x : porte) par un petit pignon de demi-largeur wa
export const PORCHE = { x0: -3.42, x1: 1.4, haut: 3.35, ext: 1.55, poteaux: [-3.28, -0.42, 1.32], porte: 0.45, wa: 0.87 };
export const zPorche = CORPS.P / 2 + PORCHE.ext - 0.12;

// appentis contre le pignon ouest : étendue en Z, haut du pan contre le mur, saillie, poteaux (z)
export const APPENTIS = { sx: -1, z0: -2.4, z1: -0.25, haut: 3.05, ext: 1.4, poteaux: [-2.15, -0.5] };
export const poteauX = ({ sx, ext }) => sx * (CORPS.L / 2 + ext - 0.12);

// balcon de l'étage contre le pignon est : étendue en Z, saillie
export const BALCON = { z0: 0.45, z1: 2.4, ext: 1.0 };
// cheminée de pierre contre le pignon est : centre en Z, pied (w0 × d0, jusqu'à h0), fût (w1 × d1), haut
export const CHEMINEE = { z: -0.35, w0: 1.4, d0: 0.86, h0: 1.8, w1: 1.0, d1: 0.72, h: 8.25 };

const r2 = (v) => Math.round(v * 100) / 100;
// chaîne de cercles de rayon r de (x0, z0) à (x1, z1), espacés de pas au plus (sans trou si pas < r √2)
function chaine(x0, z0, x1, z1, r, pas) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / pas));
  return Array.from({ length: n + 1 }, (_, i) => [r2(x0 + ((x1 - x0) * i) / n), r2(z0 + ((z1 - z0) * i) / n), r]);
}

// murs : une enceinte de cercles de 0,3 m tous les 0,4 m, centrés dans l'épaisseur des moellons du
// soubassement (l'intérieur, sans géométrie, est fermé par la chaîne)
function murs() {
  const [x, z] = [CORPS.L / 2 + 0.06, CORPS.P / 2 + 0.06];
  return [
    ...chaine(-x, z, x, z, 0.3, 0.4), ...chaine(-x, -z, x, -z, 0.3, 0.4),
    ...chaine(-x, -z + 0.4, -x, z - 0.4, 0.3, 0.4), ...chaine(x, -z + 0.4, x, z - 0.4, 0.3, 0.4),
  ];
}

export default {
  obstacles: () => {
    const xo = poteauX(APPENTIS);
    const xc = CORPS.L / 2 + CHEMINEE.d0 / 2;
    const zp = PORCHE.porte;
    return [
      ...murs(),
      // cheminée de pierre contre le pignon est
      [xc, CHEMINEE.z - 0.38, 0.45], [xc, CHEMINEE.z + 0.38, 0.45],
      // porche : poteaux, joues de pierre du perron (ses trois marches de 17 cm se montent), tonneau et seau
      ...PORCHE.poteaux.map((x) => [x, zPorche, 0.17]),
      [zp - 0.86, CORPS.P / 2 + 0.25, 0.16], [zp - 0.86, CORPS.P / 2 + 0.62, 0.16],
      [zp + 0.86, CORPS.P / 2 + 0.25, 0.16], [zp + 0.86, CORPS.P / 2 + 0.62, 0.16],
      [-2.72, CORPS.P / 2 + 0.48, 0.33], [-2.2, CORPS.P / 2 + 0.34, 0.2],
      // appentis ouest : poteaux, tonneau
      ...APPENTIS.poteaux.map((z) => [xo, z, 0.18]), [-3.62, -1.7, 0.33],
    ];
  },
};
