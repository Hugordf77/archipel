// La Grande Chaîne resculptée (23/12/2026, demande de l'utilisateur : « modifie drastiquement la zone de la montagne […]
// un résultat impressionnant »). Avant : une muraille de 1,7 km, cannelée et d'égale hauteur. Maintenant : des aiguilles de
// granit aux parois franches, posées sur de grands éboulis, une cime qui domine tout, un cirque ouvert vers le fleuve avec
// un lac suspendu, et deux grandes chutes (une vers le village, une vers la baie). Module pur ; écriture : poser-massif.mjs.
//
// Une arête est une suite de points [x, z, hauteur (m)] ; le relief descend de part et d'autre : paroi, puis éboulis.
import { makeNoise, fbm } from '../../src/core/noise.js';
import { soulever, ebouler } from './erosion.mjs';

export const REGION = [-1040, 120, 1040, 1120];
export const PAS = 4;
export const CONTOUR = [[-930, 500], [-760, 440], [-480, 420], [-300, 300], [-240, 190], [-60, 165], [160, 170], [400, 160], [620, 150], [780, 230], [830, 420], [810, 640], [840, 800], [700, 885], [420, 905], [160, 920], [-120, 880], [-420, 840], [-700, 790], [-900, 680]];

// crête principale, d'ouest en est ; le cirque la creuse vers le sud entre la Corne et le Toit
const CRETE = [[-850, 590, 60], [-745, 612, 190], [-655, 622, 330], [-585, 600, 190], [-515, 642, 450], [-455, 625, 270], [-385, 655, 580], [-300, 622, 300], [-205, 580, 500], [-156, 566, 360], [-100, 548, 700], [-40, 616, 390], [25, 664, 350], [95, 690, 520], [165, 668, 370], [228, 618, 520], [288, 566, 850], [345, 606, 470], [420, 640, 330], [505, 596, 700], [575, 616, 350], [645, 560, 530], [712, 520, 230], [790, 480, 70]];
const EPERONS = [
  // nord : les deux bras du cirque, puis l'est et l'ouest
  [[-100, 548, 700], [-132, 480, 400], [-152, 410, 270], [-188, 340, 140], [-215, 280, 50]],
  [[288, 566, 850], [288, 486, 500], [305, 425, 320], [312, 355, 170], [322, 290, 60]],
  [[288, 566, 850], [360, 480, 430], [420, 400, 270], [452, 320, 130], [470, 260, 50]],
  [[505, 596, 700], [545, 500, 360], [560, 420, 220], [585, 340, 110], [610, 270, 40]],
  [[645, 560, 530], [700, 440, 220], [730, 340, 80]],
  [[-205, 580, 500], [-262, 490, 260], [-305, 410, 120], [-330, 350, 40]],
  [[-385, 655, 580], [-420, 550, 280], [-460, 480, 100]],
  [[-655, 622, 330], [-680, 535, 130]],
  // sud
  [[-100, 548, 700], [-78, 650, 340], [-110, 750, 170], [-100, 830, 50]],
  [[-385, 655, 580], [-400, 745, 220], [-380, 815, 60]],
  [[-515, 642, 450], [-565, 725, 160], [-590, 785, 40]],
  [[-205, 580, 500], [-250, 690, 230], [-225, 780, 70]],
  [[95, 690, 520], [66, 770, 210], [80, 850, 60]],
  [[288, 566, 850], [246, 670, 430], [222, 760, 230], [206, 850, 60]],
  [[505, 596, 700], [478, 700, 350], [486, 780, 180], [500, 860, 50]],
  [[505, 596, 700], [600, 700, 260], [640, 790, 110]],
  [[645, 560, 530], [730, 650, 180], [770, 730, 60]],
];
// flèches de granit : [x, z, hauteur au-dessus de l'arête (m), rayon (m)]
const FLECHES = [[-655, 622, 60, 26], [-628, 612, 60, 20], [-515, 642, 60, 26], [-487, 634, 80, 20], [-425, 642, 90, 22], [-385, 655, 60, 30], [-345, 640, 100, 22], [-205, 580, 60, 26], [-138, 556, 90, 22], [-100, 548, 40, 34], [-66, 584, 100, 22], [95, 690, 70, 26], [135, 678, 80, 20], [55, 676, 80, 20], [250, 600, 110, 24], [322, 590, 120, 24], [505, 596, 50, 34], [472, 614, 110, 22], [545, 610, 110, 22], [645, 560, 50, 28], [612, 588, 100, 20]];

// vallons suspendus : [x, z, rayon, plancher (m), largeur du raccord (m)]
export const CIRQUE = [92, 510, 98, 193, 62];
export const COMBE = [394, 700, 26, 300, 34];
// versant du lac, à l'est de la chute : la route y monte en lacets [x0, x1, z du bas, z du haut, bas (m), haut (m)]
export const VERSANT = [128, 268, 286, 462, 38, 194];
export const LAC = { x: 92, z: 500, y: 196, r: 46, a: 1.25, rot: 0.15, p: 14, graine: 7 };
// lignes de chute, de l'amont à l'aval : [x, z, eau (m)] ; elles rejoignent les sources des deux rivières d'avant
export const CHUTE_NORD = [[88, 470, 195.6], [84, 450, 195.4], [81, 436, 195], [79, 427, 186], [77, 418, 158], [75.5, 409, 124], [74, 400, 96], [73, 390, 82]];
export const CHUTE_SUD = [[402, 694, 304], [394, 704, 302], [386, 711, 300], [378, 715, 276], [370, 717, 226], [362, 717, 176], [354, 715, 136], [348, 711, 112]];

const doux = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export function dansPolygone(P, x, z) {
  let d = Infinity;
  let dedans = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const dx = P[i][0] - P[j][0];
    const dz = P[i][1] - P[j][1];
    const t = Math.max(0, Math.min(1, ((x - P[j][0]) * dx + (z - P[j][1]) * dz) / (dx * dx + dz * dz)));
    d = Math.min(d, Math.hypot(x - P[j][0] - dx * t, z - P[j][1] - dz * t));
    if (P[i][1] > z !== P[j][1] > z && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) dedans = !dedans;
  }
  return dedans ? d : -d;
}

const n1 = makeNoise(0x7a11);
const n2 = makeNoise(0x7a12);
const n3 = makeNoise(0x7a13);
const SEG = [CRETE, ...EPERONS].flatMap((L, l) => L.slice(1).map((b, k) => ({ a: L[k], b, principal: l === 0 })));

// descente depuis une arête de hauteur h, à d mètres : paroi, épaule où la neige tient, ressaut, puis éboulis
const PROFIL = [[0, 1], [0.13, 0.64], [0.3, 0.54], [0.39, 0.33], [0.6, 0.15], [0.85, 0.04], [1.1, 0]];
function versant(h, d) {
  const u = d / (0.46 * h + 45);
  if (u >= 1.1) return 0;
  for (let k = 1; k < PROFIL.length; k++) {
    const [b, y1] = PROFIL[k];
    if (u > b) continue;
    const [a, y0] = PROFIL[k - 1];
    return h * (y0 + ((y1 - y0) * (u - a)) / (b - a));
  }
  return 0;
}
function brut(x, z) {
  // contreforts et couloirs : le bord des parois ondule à trois tailles
  const jx = x + 30 * fbm(n1, x / 130, z / 130, 2) + 11 * n2(x / 44, z / 44) + 4 * n3(x / 17, z / 17);
  const jz = z + 30 * fbm(n1, x / 130 + 31, z / 130 - 17, 2) + 11 * n2(x / 44 - 13, z / 44 + 7) + 4 * n3(x / 17 + 5, z / 17);
  let H = 0;
  let second = 0;
  for (const { a, b } of SEG) {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((jx - a[0]) * dx + (jz - a[1]) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(jx - a[0] - dx * t, jz - a[1] - dz * t);
    if (d > 620) continue;
    // arête dentelée
    const u = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
    let h = a[2] + (b[2] - a[2]) * (0.4 * t + 0.6 * u);
    h *= 1 + 0.07 * n3((a[0] + dx * t) / 21, (a[1] + dz * t) / 21);
    const v = versant(h, d);
    if (v > H) {
      second = H;
      H = v;
    } else if (v > second) second = v;
  }
  // raccord doux dans les creux entre deux versants (névés, vallons) : pas d'angle vif au fond
  const e = H - second;
  if (e < 26) H += ((26 - e) ** 2) / 104;
  for (const [fx, fz, fh, r] of FLECHES) {
    const d = Math.hypot(jx - fx, jz - fz);
    if (d < r) H += fh * (1 - d / r) ** 0.8;
  }
  return H;
}
// bancs de roche : gradins irréguliers sur les parois, un peu penchés, où la neige tient
function gradins(H, x, z, force) {
  const s = H + 0.1 * x - 0.05 * z + 22 * fbm(n2, x / 190, z / 190, 2);
  const E = 58;
  const q = s / E - Math.floor(s / E);
  return H + force * E * (doux(0.18, 0.72, q) - q);
}

// ---------------------------------------------------------------- le pourtour (« je veux que tu rendes la zone en terrain
// extrêmement riche ») : collines en gradins rocheux, pointes de granit, bosses et creux, à la place d'une plaine lisse
export const LACS = [
  { id: 'lac-du-couchant', x: -256, z: 846, y: 7.9, r: 30, a: 1.45, rot: 2.35, p: 5, graine: 21 },
  { id: 'lac-de-la-baie', x: 333, z: 937, y: 9.5, r: 34, a: 1.4, rot: 1.2, p: 6, graine: 5 },
];
// pointes de granit semées au bruit : [x, z, hauteur, rayon, sens]
export const POINTES = (() => {
  const out = [];
  for (let j = 0; j < 26; j++) for (let i = 0; i < 54; i++) {
    const x = -1030 + i * 38 + 30 * n1(i * 3.7, j * 5.1);
    const z = 130 + j * 38 + 30 * n1(i * 5.3 + 40, j * 3.1);
    const v = n2(i * 7.7 + 0.3, j * 9.1 + 0.7);
    if (v < 0.42) continue;
    const bord = dansPolygone(CONTOUR, x, z);
    if (bord > 110 || bord < -250) continue;
    const r = 9 + 26 * Math.min(1, (v - 0.42) * 2.4);
    out.push([x, z, r * (0.95 + 0.6 * n3(i * 2.3, j * 1.9)), r, n3(i, j) * Math.PI]);
  }
  return out;
})();
export function pourtour(x, z, y) {
  const bord = dansPolygone(CONTOUR, x, z);
  const p = doux(-330, -200, bord);
  if (!p) return 0;
  const b = Math.max(0, fbm(n1, x / 190 + 3, z / 190 - 8, 3) + 0.2);
  let h = 34 * b + 1.8 * fbm(n3, x / 23, z / 23, 3);
  // gradins : bancs de roche de 11 m, francs par endroits, effacés ailleurs pour laisser passer
  const force = 0.95 * doux(-0.12, 0.25, fbm(n2, x / 135 + 9, z / 135, 2));
  const s = y + h + 5 * fbm(n2, x / 75, z / 75, 2);
  const q = s / 11 - Math.floor(s / 11);
  h += force * 11 * (doux(0.3, 0.68, q) - q);
  for (const [rx, rz, ph, r, a] of POINTES) {
    if (Math.abs(x - rx) > r * 1.7 || Math.abs(z - rz) > r * 1.7) continue;
    const dx = x - rx + 4 * n2(x / 13, z / 13);
    const dz = z - rz + 4 * n2(x / 13 + 9, z / 13);
    const u = (dx * Math.cos(a) + dz * Math.sin(a)) / (r * 1.25);
    const v = (dz * Math.cos(a) - dx * Math.sin(a)) / (r * 0.8);
    const k = Math.hypot(u, v);
    if (k < 1) h += ph * (1 - 0.4 * doux(-0.3, 0.7, u) + 0.22 * n3(x / 9, z / 9)) * (1 - doux(0.2, 1, k));
  }
  return h * p;
}

// sol : hauteur actuelle (m) au point ; garde(x, z) : part gardée du sol actuel (1 : rien ne bouge)
export function sculpter({ sol, garde }) {
  const [x0, z0, x1, z1] = REGION;
  const w = (x1 - x0) / PAS + 1;
  const h = (z1 - z0) / PAS + 1;
  const N = w * h;
  const A = new Float32Array(N);
  const H = new Float32Array(N);
  const G = new Float32Array(N);
  const fixe = new Uint8Array(N);
  for (let k = 0; k < N; k++) {
    const x = x0 + (k % w) * PAS;
    const z = z0 + Math.floor(k / w) * PAS;
    A[k] = sol(x, z);
    const jx = x + 26 * fbm(n1, x / 110 + 9, z / 110, 2);
    const jz = z + 26 * fbm(n1, x / 110, z / 110 + 9, 2);
    const bord = dansPolygone(CONTOUR, jx, jz);
    G[k] = Math.max(garde(x, z), 1 - doux(0, 120, bord));
    fixe[k] = G[k] >= 0.999 ? 1 : 0;
    if (fixe[k]) {
      H[k] = A[k];
      continue;
    }
    // plancher : le pied actuel, plafonné, pour que prés et vallons du bas gardent leur dessin
    const pied = Math.min(A[k], 26 + 0.12 * Math.max(0, A[k] - 26));
    let y = Math.max(pied, brut(x, z));
    y = gradins(y, x, z, 0.62 * doux(190, 330, y));
    H[k] = y;
  }
  // l'eau et la glace ont creusé leurs couloirs
  const U = new Float32Array(N);
  soulever(H, U, fixe, w, h, PAS, { pas: 7, K: 0.05, m: 0.42, diffusion: 0.012 });
  // vallons suspendus : plancher de glacier, ressaut net vers l'aval
  for (const [cx, cz, r, y, l] of [CIRQUE, COMBE]) for (let k = 0; k < N; k++) {
    const x = x0 + (k % w) * PAS;
    const z = z0 + Math.floor(k / w) * PAS;
    const d = Math.hypot(x - cx, z - cz) + 14 * n2(x / 60, z / 60);
    if (d > r + l || fixe[k]) continue;
    const fond = y + 5 * fbm(n1, x / 50, z / 50, 2) + 0.06 * Math.max(0, d - r * 0.6);
    H[k] += (fond - H[k]) * (1 - doux(r * 0.86, r + l, d));
  }
  for (let k = 0; k < N; k++) {
    if (fixe[k]) continue;
    const x = x0 + (k % w) * PAS + 9 * n2(Math.floor(k / w) / 9, 3);
    const z = z0 + Math.floor(k / w) * PAS;
    const [xa, xb, za, zb, ya, yb] = VERSANT;
    const p = doux(xa - 26, xa + 14, x) * (1 - doux(xb - 20, xb + 40, x)) * doux(za - 20, za + 26, z) * (1 - doux(zb + 4, zb + 44, z));
    if (!p) continue;
    const t = Math.max(0, Math.min(1, (z - za) / (zb - za)));
    H[k] += (ya + (yb - ya) * (0.25 * t * t + 0.75 * t) + 7 * fbm(n1, x / 60, z / 60, 3) - H[k]) * p;
  }
  // ressauts : la roche tombe droit sous chaque chute, dans une niche arrondie
  for (const [L, haut] of [[CHUTE_NORD, 192], [CHUTE_SUD, 298]]) {
    const bas = L.at(-1);
    const [bx, bz] = L[2];
    const dir = [bas[0] - bx, bas[1] - bz];
    const n = Math.hypot(...dir);
    for (let k = 0; k < N; k++) {
      const x = x0 + (k % w) * PAS - bx;
      const z = z0 + Math.floor(k / w) * PAS - bz;
      const px = x + bx;
      const pz = z + bz;
      // vers l'aval ; piliers et dièdres : le bord du ressaut n'est pas une ligne
      const s0 = (z * dir[0] - x * dir[1]) / n;
      const libre = doux(6, 22, Math.abs(s0));
      const u = (x * dir[0] + z * dir[1]) / n + libre * (13 * n2(s0 / 27, bx) + 6 * n3(s0 / 10, pz / 30) + 5 * n1(px / 40, pz / 40));
      const v = Math.abs((z * dir[0] - x * dir[1]) / n);
      if (u < -8 || u > n + 60 || v > 95 || fixe[k]) continue;
      // au ressaut, le sol du haut tient jusqu'à u = 4, puis tombe ; niche plus creuse au milieu
      const c = 1 - doux(24, 66, v + 16 * n2(px / 38, pz / 38));
      const mur = bas[2] - 4 + (haut - bas[2] + 4) * (1 - doux(2, n - 4, u - v * 0.12));
      const cible = u < 4 ? Math.max(H[k], mur) : mur;
      H[k] += (cible - H[k]) * c * (1 - doux(n + 8, n + 58, u));
    }
  }
  // éboulis : pieds praticables, parois franches en haut
  const talus = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const x = x0 + (k % w) * PAS;
    const z = z0 + Math.floor(k / w) * PAS;
    talus[k] = 0.72 + 0.5 * doux(60, 200, H[k]) + 3.4 * doux(170, 300, H[k]) + 0.25 * fbm(n1, x / 80, z / 80, 2);
    for (const L of [CHUTE_NORD, CHUTE_SUD]) for (const p of L) if (Math.hypot(x - p[0], z - p[1]) < 100) talus[k] = 5;
  }
  ebouler(H, fixe, w, h, PAS, talus);
  for (let k = 0; k < N; k++) if (!fixe[k]) H[k] = H[k] * (1 - G[k]) + A[k] * G[k];
  return { H, A, G, w, h };
}
