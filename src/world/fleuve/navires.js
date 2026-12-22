// ESSAI du 22/12/2026 (demande de l'utilisateur, « juste pour voir ») : l'ancien Navire-forteresse, sans ses bâtiments,
// posé en nombre sur le grand bras d'eau au sud du village. Données pures : tous les réglages sont dans FLOTTE ; le dessin
// est dans FlotteFleuve.js. Pour tout remettre comme avant : active: false et navireVolant: true.
import { mulberry32 } from '../../core/random.js';
import { pont } from '../../models/batiments/navire-coque/physique.js';

export const FLOTTE = {
  active: true, //         les navires du fleuve
  navireVolant: false, //  l'ancien navire dans le ciel du Plateau venté (plateau/NavireVolant.js)
  nombre: 22, //           au plus : ceux qui ne tiennent pas dans la longueur du fleuve sont laissés
  ecart: 84, //            m entre deux navires le long du fleuve
  echelle: [0.46, 0.62], // 1 = 64 m de coque ; ici 29 à 40 m
  voies: [0.05, 0.4, -0.38, 0.2, -0.16, -0.44, 0.36], // place en travers, en fraction de la demi-largeur du fleuve
  flottaison: 5.6, //      hauteur de la ligne d'eau sur la coque (m, avant échelle)
  houle: 0.1, //           m
  roulis: 0.022, //        rad
  tangage: 0.009, //       rad
  graine: 2212,
};

// milieu du fleuve, de l'amont (est) à l'aval (ouest) : [x, z, demi-largeur], d'après scripts/monde/fleuve.mjs
export const AXE = [[1330, -490, 100], [1120, -345, 108], [960, -248, 116], [820, -186, 110], [600, -112, 98], [360, -66, 92], [180, -48, 90], [0, -48, 84], [-200, -60, 80], [-440, -95, 78]];

// eaux à laisser libres [x, z, rayon] : le port et son chenal, les deux manoirs posés dans l'eau, l'îlot du plateau
export const LIBRES = [[-8, -112, 48], [81, 2, 48], [940, -200, 62]];

// Pièces du navire simple (repère de navire-coque : proue vers +Z) : la coque et trois mâts, agrandis (k) puisqu'il n'y a
// plus de maisons autour d'eux
const mat = (forme, dz, k) => ({ t: 'navire_mat', forme, dx: 0, dy: pont(dz), dz, k });
export const PIECES = [{ t: 'navire_coque', simple: true, dx: 0, dy: 0, dz: 0 }, mat(1, 16.5, 1.75), mat(0, 0, 1.85), mat(1, -16, 1.6)];

// longueur hors tout de l'arrière au bout du beaupré, et demi-largeur (m, avant échelle)
export const GABARIT = { arriere: 33.5, avant: 42.5, demi: 9.2 };

// Les navires : { x, z, cap, ech, phase } ; cap : rotation autour de Y, proue vers l'aval
export function placer(F = FLOTTE, axe = AXE, libres = LIBRES) {
  const rand = mulberry32(F.graine);
  const out = [];
  let reste = F.ecart * 0.5;
  let i = 0;
  for (let k = 0; k + 1 < axe.length; k++) {
    const [ax, az, al] = axe[k];
    const [bx, bz, bl] = axe[k + 1];
    const l = Math.hypot(bx - ax, bz - az);
    const [ux, uz] = [(bx - ax) / l, (bz - az) / l];
    for (; reste < l && out.length < F.nombre; reste += F.ecart) {
      const t = reste / l;
      const d = F.voies[i++ % F.voies.length] * (al + (bl - al) * t);
      const [x, z] = [ax + (bx - ax) * t - uz * d, az + (bz - az) * t + ux * d];
      const n = { x, z, cap: Math.atan2(ux, uz) + (rand() - 0.5) * 0.16, ech: F.echelle[0] + (F.echelle[1] - F.echelle[0]) * rand(), phase: rand() * 20 };
      if (libres.every(([lx, lz, r]) => Math.hypot(x - lx, z - lz) > r + 20)) out.push(n);
    }
    reste -= l;
  }
  return out;
}

export const NAVIRES = FLOTTE.active ? placer() : [];

// Cercles qui arrêtent un nageur le long de la coque (r ≤ 4 m : navigation.js), par paires là où elle est plus large
export function cercles(n) {
  const [s, c] = [Math.sin(n.cap), Math.cos(n.cap)];
  return [[-27, 7.5], [-20, 8.7], [-13, 9], [-6, 9], [1, 9], [8, 8.8], [15, 8], [22, 6.2], [28, 3.4]].flatMap(([dz, demi]) => {
    const r = Math.min(3.6, demi * n.ech);
    const e = demi * n.ech - r;
    return (e > 0.1 ? [-e, e] : [0]).map((d) => ({ x: n.x + s * dz * n.ech + c * d, z: n.z + c * dz * n.ech - s * d, r }));
  });
}

// Un point est-il dans la coque d'un navire (marge en m) ? Arrête le bateau du joueur (Sailing.js)
export function dansNavire(x, z, marge = 0) {
  for (const n of NAVIRES) {
    const [dx, dz] = [x - n.x, z - n.z];
    if (dx * dx + dz * dz > 1600) continue;
    const [s, c] = [Math.sin(n.cap), Math.cos(n.cap)];
    const [long, trav] = [(dx * s + dz * c) / n.ech, Math.abs(dx * c - dz * s) / n.ech];
    const m = marge / n.ech;
    // la coque s'affine de z = 12 à la proue (32)
    const demi = long < 12 ? 9 : 9 * Math.sqrt(Math.max(0, 1 - ((long - 12) / 20) ** 2));
    if (long > -32 - m && long < 32 + m && trav < demi + m) return true;
  }
  return false;
}
