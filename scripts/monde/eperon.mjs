// L'éperon du château-cité (23/12/2026, docs/chateau/CITE.md, étape 4) : la ville basse à 146 m sur une falaise, la vallée
// dégagée devant elle et sous le grand pont, la falaise d'en face et le rocher du petit pont. Mêmes contours et mêmes hauteurs
// que la silhouette validée (scripts/modeles/chateau/blender/cite.py). Module pur ; écriture : poser-eperon.mjs.
//
// Contours en repère du château : x vers l'est, y vers le nord, origine au point CENTRE du monde.
import { makeNoise, fbm } from '../../src/core/noise.js';

export const CENTRE = [-264, -1852];
export const VILLE = 146; // sol de la ville basse (m)
const TERRE = 145.5; // la terre s'arrête un demi-mètre sous les pavés de la ville
export const REGION = [-864, -2300, 416, -1100]; // carré du monde retouché [x0, z0, x1, z1]
export const PAS = 4;
export const T1 = [[-176, 26], [-150, 72], [-66, 96], [60, 98], [146, 70], [180, 18], [168, -54], [112, -106], [30, -130], [-68, -128], [-140, -98], [-184, -38]];
export const BUTTE = [[312, 44], [338, 74], [392, 62], [440, 84], [468, 30], [420, -6], [408, -52], [352, -34], [322, -50], [302, -4]];
export const BUTTE2 = [[232, -184], [262, -176], [284, -190], [322, -184], [306, -214], [270, -218], [252, -236], [230, -222]];
// gorges des chutes d'eau : [x, y, largeur, direction]
const CHUTES = [[-126, -106, 9], [62, -120, 7], [206, 8, 10, [0, -1]], [292, 8, 9, [0, -1]]];

const doux = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// distance signée au contour, négative dedans
export function distance(P, x, y) {
  let d = Infinity;
  let dedans = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, ay] = P[j];
    const [bx, by] = P[i];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
    if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) dedans = !dedans;
  }
  return dedans ? -d : d;
}
const n1 = makeNoise(0x5c11);
const n2 = makeNoise(0x5c12);
const borne = (v) => Math.max(0, Math.min(1, v));

// hauteur du point (x, z) du monde, y0 : sol d'avant ; eau : part permise au bord des rivières (0 sur l'eau, 1 au loin)
export function hauteur(x, z, y0, eau = 1) {
  const u = x - CENTRE[0];
  const v = CENTRE[1] - z;
  const d1 = distance(T1, u, v);
  const R = borne(0.5 + 0.75 * fbm(n1, u / 46, v / 46, 3));
  const bosse = 13 * n2(u / 60, v / 60) + (R - 0.5) * 12;
  // vallée dégagée au sud et à l'est : le relief n'y dépasse plus un plafond qui descend vers la plaine
  const devant = doux(0.15, 0.75, (-v * 0.9 + u * 0.35) / Math.max(Math.hypot(u, v), 1));
  const plafond = 92 - 26 * doux(20, 240, d1) + 9 * n2(u / 95 + 7, v / 95);
  const part = devant * (1 - doux(230, 430, d1));
  // plafond doux : les creux d'avant s'estompent au lieu de rester en cratères
  const plat = plafond - 10 * Math.log1p(Math.exp(Math.min(40, (plafond - y0) / 10)));
  let h = y0 * (1 - part) + plat * part;
  // paroi franche, puis éboulis
  const roc = (P, y, large, dos = 0) => {
    const e = distance(P, u, v);
    if (e > large + 14) return;
    const d = e + (R - 0.5) * 22 * doux(0, 14, e);
    const t = borne(d / large);
    const k = ((1 - (0.82 * doux(0, 0.3, t) + 0.18 * t ** 0.8)) * (1 - dos) + (1 - doux(0, 1, t)) * dos) * (e > 0 ? eau : 1);
    h = e <= 0 ? y : Math.max(h, h + (y - h) * k);
  };
  // falaise à pic face au château, versant plus doux au sud-est : le sentier y monte
  const [bu, bv] = [u - 385, v - 15];
  const dos = doux(0.25, 0.85, (bu * 0.86 - bv * 0.51) / Math.max(1, Math.hypot(bu, bv)));
  roc(BUTTE, VILLE + bosse * doux(14, 54, Math.hypot(u - 318, v - 13)), 52 + 150 * dos, dos);
  roc(BUTTE2, 112 + bosse * 0.7 * doux(10, 36, Math.hypot(u - 240, v + 204)), 40);
  roc(T1, VILLE - 21, 44);
  for (const [cx, cy, l, dir] of CHUTES) {
    const q = Math.hypot(cx, cy);
    const [dx, dy] = dir || [cx / q, cy / q];
    const lo = (u - cx) * dx + (v - cy) * dy;
    const tr = Math.abs((u - cx) * -dy + (v - cy) * dx + 11 * doux(8, 50, lo) * Math.sin(lo / 17 + cx) + 5 * (R - 0.5) * doux(4, 20, lo));
    const g = doux(l * 2.2, l * 0.7, tr) * doux(3, 9, lo) * (1 - doux(60, 130, lo));
    h = h * (1 - g) + Math.min(h, 58 + 8 * R) * g;
  }
  // la ville basse est plate ; ses derniers mètres descendent, sous les futurs remparts
  // (fondu sur 10 m : sur une grille de 4 m, une marche franche ferait des dents de scie)
  if (d1 < 4) h = Math.min(h, VILLE - 23);
  return d1 < -3 ? h + (TERRE - h) * doux(-3, -13, d1) : h;
}
