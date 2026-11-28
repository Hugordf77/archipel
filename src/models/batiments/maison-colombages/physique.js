// Physique : maison à colombages (BAT-022).
// Données pures, sans import (lisibles par le Worker) : obstacles [[x, z, r]] en mètres, dans le
// repère du modèle (pied à l'origine, façade vers +Z). Le constructeur lit ici les cotes du corps de
// logis, pour que la forme et ses obstacles ne divergent pas. Intérieur non visitable : aucun plancher.

// corps de logis : longueur (X), profondeur (Z), dessus du soubassement, sablière haute, faîtage
export const CORPS = { L: 6, P: 4.6, Y0: 0.55, YS: 3.0, YF: 5.3 };

// appentis contre les pignons (sx : −1 ouest, +1 est) : étendue en Z, haut du pan contre le mur, saillie,
// poteaux (z) ; les poteaux sont à 0,12 m en retrait du bord du pan
export const APPENTIS = {
  ouest: { sx: -1, z0: -2.4, z1: -0.1, haut: 2.95, ext: 1.6, poteaux: [-2.15, -0.35] },
  est: { sx: 1, z0: -2.4, z1: -0.72, haut: 2.75, ext: 1.35, poteaux: [-2.15, -0.9] },
};
export const poteauX = ({ sx, ext }) => sx * (CORPS.L / 2 + ext - 0.12);

const r2 = (v) => Math.round(v * 100) / 100;
// chaîne de cercles de rayon r de (x0, z0) à (x1, z1), espacés de pas au plus (sans trou si pas < r √2)
function chaine(x0, z0, x1, z1, r, pas) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / pas));
  return Array.from({ length: n + 1 }, (_, i) => [r2(x0 + ((x1 - x0) * i) / n), r2(z0 + ((z1 - z0) * i) / n), r]);
}

// murs : une enceinte de cercles de 0,38 m sur le nu du soubassement (l'intérieur, sans géométrie, est
// fermé par la chaîne) ; puis cheminée, perron, appentis, tonneaux, caisses et clôtures
function murs() {
  const [x, z] = [CORPS.L / 2 + 0.05, CORPS.P / 2 + 0.05];
  return [
    ...chaine(-x, z, x, z, 0.38, 0.5), ...chaine(-x, -z, x, -z, 0.38, 0.5),
    ...chaine(-x, -z + 0.5, -x, z - 0.5, 0.38, 0.5), ...chaine(x, -z + 0.5, x, z - 0.5, 0.38, 0.5),
  ];
}

export default {
  obstacles: () => {
    const [xo, xe] = [poteauX(APPENTIS.ouest), poteauX(APPENTIS.est)];
    return [
      ...murs(),
      // cheminée de pierre contre le pignon est
      [3.4, -0.25, 0.42], [3.4, 0.25, 0.42],
      // tonneaux et caisses de la façade (le perron, de deux marches de 19 cm, se monte)
      [-1.32, 2.98, 0.33], [-0.95, 2.72, 0.26], [1.08, 2.78, 0.3], [3.38, 2.2, 0.33],
      // appentis ouest : poteaux et garde-corps, lanterne pendue, tonneau, caisse
      ...chaine(xo, -2.15, xo, -1.25, 0.18, 0.3), [xo, -0.35, 0.18], [xo, -0.62, 0.18], [-3.62, -1.72, 0.33], [-3.5, -0.8, 0.3],
      // appentis est : poteaux, aisseliers et lanterne, tonneau, caisse
      ...chaine(xe, -2.15, xe, -0.9, 0.2, 0.3), [3.62, -1.82, 0.33], [3.62, -1.08, 0.28],
      // clôtures de la façade : à gauche en équerre, à droite droite
      ...chaine(-1.75, 2.9, -3.9, 2.9, 0.18, 0.3), ...chaine(-3.9, 2.6, -3.9, 1.3, 0.18, 0.3), ...chaine(1.75, 2.9, 3.0, 2.9, 0.18, 0.3),
    ];
  },
};
