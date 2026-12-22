// Herbe en tapis (refonte « façon Breath of the Wild ») : placement pur des brins, sans THREE.
// Les brins sont générés par le shader (render/herbe/materiau.js) à partir de leur indice dans une
// cellule de CELL m et d'un hachage de la cellule : aucune donnée n'est stockée par brin. Les brins
// d'une cellule suivent une suite R2, dont tout préfixe reste bien réparti : un anneau de densité
// dessine seulement les premiers brins de chaque cellule (drawRange), et la densité locale (carte
// d'herbe de la tuile) en efface d'autres, sans changer la place de ceux qui restent.

export const CELL = 2; // m, côté d'une cellule
export const BLADES = 800; // brins par cellule au plus (200 par m²)
// Profil d'un brin par anneau (hauteurs relatives des rangées, la dernière est la pointe) : courbe souple de près,
// trois triangles au loin (21/12/2026, herbe réaliste)
export const RANGS = [
  [0, 0.24, 0.5, 0.76, 1],
  [0, 0.34, 0.7, 1],
  [0, 0.55, 1],
];
export const brinSommets = (r) => RANGS[r].length * 2 - 1;
export const brinTriangles = (r) => RANGS[r].length * 2 - 3;

// Forme d'un brin : une feuille fine, pleine au tiers bas puis effilée (profil) ; largeur (m) avec tous les brins
// d'une cellule ; moins de brins au loin, donc plus larges (part de BLADES à la puissance −WIDEN_EXP, au
// plus × WIDEN_MAX) : en 1/√part, la surface des brins par m² tomberait comme √n au loin et le sol
// percerait aux anneaux B et C. Le shader fait le même calcul (render/herbe/materiau.js).
export const BLADE_WIDTH = 0.026; // 0,047 jusqu'au 21/12/2026 : des feuilles, pas des brins ; la largeur au loin n'a pas changé
export const WIDEN_EXP = 0.88;
export const WIDEN_MAX = 11;
export function bladeWidth(n) {
  return BLADE_WIDTH * Math.min(WIDEN_MAX, Math.pow(Math.max(n, 1e-6) / BLADES, -WIDEN_EXP));
}
// largeur relative à la hauteur t (0 à 1) : même formule dans le shader
export const profil = (t) => (0.72 + 0.28 * Math.min(1, t / 0.3)) * (1 - t ** 1.45);
// surface d'un brin de largeur 1 et de longueur 1
export const BLADE_AREA = RANGS[0].slice(1).reduce((s, t, k) => s + ((profil(t) + profil(RANGS[0][k])) / 2) * (t - RANGS[0][k]), 0);

// Couverture : surface des brins (largeur × longueur, la longueur d'un brin incliné restant celle
// de sa tige) par m² de sol à la distance d du joueur, pour une densité R et une longueur L (m).
export function couverture(d, P, R, L) {
  const n = bladesAt(d, P);
  if (n <= 0) return 0;
  return (n / (CELL * CELL)) * R * bladeWidth(n) * L * BLADE_AREA;
}

// Préréglages par qualité : anneaux centrés sur le joueur (distance horizontale, m) et brins par
// cellule de chaque anneau (A près, B à mi-distance, C loin) ; fade : part de chaque anneau où la
// densité glisse vers celle de l'anneau suivant (ni saut d'anneau ni pop de densité).
// 800 / 240 / 54 brins par cellule = 200 / 60 / 14 brins par m² (Moyen) ; fondus longs : le bord d'un anneau
// ne suit pas le joueur.
export const HERBE_PRESETS = {
  // herbe réaliste (21/12/2026) : brins deux fois plus fins, donc plus nombreux
  high: { rings: [10.5, 38, 72], blades: [800, 300, 68], fade: 0.4 },
  medium: { rings: [8.5, 32, 62], blades: [800, 240, 54], fade: 0.4 },
  low: { rings: [7, 22, 22], blades: [208, 80, 0], fade: 0.4 },
};

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// Nombre continu de brins par cellule à la distance d du joueur (le shader fait le même calcul).
export function bladesAt(d, P) {
  const [rA, rB, rC] = P.rings;
  const [nA, nB, nC] = P.blades;
  const f = P.fade;
  const ramp = (r, n0, n1) => n0 + (n1 - n0) * smooth((d - r * (1 - f)) / (r * f));
  if (d <= rA * (1 - f)) return nA;
  if (d <= rA) return ramp(rA, nA, nB);
  if (d <= rB * (1 - f)) return nB;
  if (d <= rB) return ramp(rB, nB, nC);
  if (d <= rC * (1 - f)) return nC;
  if (d <= rC) return ramp(rC, nC, 0);
  return 0;
}

// PALIERS (22/12/2026, cadence) : la densité baisse à l'intérieur d'un anneau, et avec la carte d'herbe. Envoyer à chaque
// cellule tous les brins de son anneau en faisait calculer la moitié pour rien (le shader les efface). Les cellules sont
// rangées par nombre de brins utiles ; aucun brin visible n'est retiré. Part des brins de l'anneau, du plus fourni au moins.
export const PALIERS = [1, 0.885, 0.62, 0.4, 0.24];
export const brinsPalier = (n, p) => Math.ceil(n * PALIERS[p]);
// palier d'une cellule qui a besoin de `utile` éléments sur n (parts : du plus grand au plus petit) ; -1 : rien à dessiner
export function palier(utile, n, parts = PALIERS) {
  if (utile <= 0) return -1;
  let p = 0;
  while (p + 1 < parts.length && Math.ceil(n * parts[p + 1]) >= utile) p++;
  return p;
}
// un brin sort de sa cellule de 25 cm au plus (JIT, RAYON), et le joueur bouge un peu entre deux rangements
export const MARGE_PALIER = 0.7;
// brins utiles d'une cellule dont le centre est à dc m du joueur ; part : densité la plus forte de sa carte d'herbe (0 à 1).
// Le shader garde le brin i si bladesAt × densité dépasse i
export function brinsUtiles(dc, P, part) {
  if (part <= 0) return 0;
  return Math.ceil(bladesAt(Math.max(0, dc - HALF_DIAG - MARGE_PALIER), P) * part) + 1;
}
// densité la plus forte (0 à 255) lue par chaque cellule d'une carte de V × V nœuds (canal R), un nœud de marge compris
export function densitesMax(champ, V) {
  const n = (V - 1) / CELL;
  const out = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      let m = 0;
      for (let b = Math.max(0, j * CELL - 1); b <= Math.min(V - 1, (j + 1) * CELL + 1); b++) {
        for (let a = Math.max(0, i * CELL - 1); a <= Math.min(V - 1, (i + 1) * CELL + 1); a++) m = Math.max(m, champ[(b * V + a) * 4]);
      }
      out[j * n + i] = m;
    }
  }
  return out;
}

// Position (0 à 1 dans la cellule) du brin i selon la suite R2, avant le décalage propre à la cellule.
const R2X = 0.7548776662466927;
const R2Y = 0.5698402909980532;
export function r2(i, out = [0, 0]) {
  out[0] = (0.5 + i * R2X) % 1;
  out[1] = (0.5 + i * R2Y) % 1;
  return out;
}

// Le motif R2 de chaque cellule est tourné ou retourné (8 symétries) et chaque pied bougé de ±JIT de la cellule :
// plus de motif qui se répète de cellule en cellule. Le shader (materiau.js) fait le même calcul ; ce miroir sert
// aux tests.
export const JIT = 0.08;
// Petites touffes (21/12/2026, références du remake d'Ocarina of Time) : les SEULS premiers brins d'une cellule ont
// chacun leur pied (ce sont eux qui restent au loin) ; les suivants partent par PAR_PIED d'un même pied, à RAYON m au
// plus, penchés vers l'extérieur. Un pied tous les 20 cm environ : ni bosses rondes d'un mètre (refusées par
// l'utilisateur le 21/11/2026), ni brins plantés un par un comme des feuilles de tulipe.
export const SEULS = 64;
export const PAR_PIED = 6;
export const RAYON = 0.065;
export const pied = (i) => (i < SEULS ? i : SEULS + Math.floor((i - SEULS) / PAR_PIED));
const fract = (x) => x - Math.floor(x);
// même hachage que hash12 de shaders/chunks.js (sans sinus)
export function hash12(x, y) {
  let a = fract(x * 0.1031);
  let b = fract(y * 0.1031);
  let c = fract(x * 0.1031);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
}

// place du brin i d'une cellule d'origine (ax, az) : pied (x0, z0), brin (x, z) et rang du pied
export function placeBrin(ax, az, i) {
  const ci = Math.floor(ax * 0.5 + 0.5);
  const cj = Math.floor(az * 0.5 + 0.5);
  const q = pied(i);
  const jx = hash12(ci * 1.37 + 11, cj * 1.37 + 11);
  const jz = hash12(ci * 1.91 - 7, cj * 1.91 - 7);
  let px = fract(0.5 + q * R2X + jx) - 0.5;
  let pz = fract(0.5 + q * R2Y + jz) - 0.5;
  const sym = Math.floor(hash12(ci * 0.53 + 2, cj * 0.53 + 2) * 8);
  if (sym % 2 >= 1) [px, pz] = [pz, px];
  if (Math.floor(sym / 2) % 2 >= 1) px = -px;
  if (sym >= 4) pz = -pz;
  px += (hash12(ci * 3.1 + q * 0.37, cj * 3.1 + q * 0.37) - 0.5) * 2 * JIT;
  pz += (hash12(ci * 2.3 - q * 0.53, cj * 2.3 - q * 0.53) - 0.5) * 2 * JIT;
  const x0 = ax + CELL / 2 + px * CELL;
  const z0 = az + CELL / 2 + pz * CELL;
  if (i < SEULS) return { x0, z0, x: x0, z: z0, q };
  const a = hash12(ci * 0.83 + i * 0.193, cj * 0.83 + i * 0.193) * Math.PI * 2;
  const r = RAYON * Math.sqrt(hash12(ci * 1.27 - i * 0.319, cj * 1.27 - i * 0.319));
  return { x0, z0, x: x0 + Math.cos(a) * r, z: z0 + Math.sin(a) * r, q };
}

// Anneau d'une cellule dont le centre est à la distance dc du joueur : celui de son point le plus
// proche (la densité ne fait que décroître avec la distance), -1 au-delà du dernier anneau.
const HALF_DIAG = (CELL * Math.SQRT2) / 2;
export function ringOf(dc, P) {
  const d = Math.max(0, dc - HALF_DIAG);
  const [rA, rB, rC] = P.rings;
  if (d <= rA && P.blades[0] > 0) return 0;
  if (d <= rB && P.blades[1] > 0) return 1;
  if (d <= rC && P.blades[2] > 0) return 2;
  return -1;
}

// Cellules d'une tuile (origine x0, z0, côté size, coordonnées de l'île) à dessiner autour du
// joueur (fx, fz), réparties par anneau dans out[0..2] (origines x, z à la suite). visible(cx, cz),
// facultatif, écarte les cellules hors du champ de la caméra. Renvoie le nombre de cellules gardées.
export function cellsForTile(x0, z0, size, fx, fz, P, out, visible = null) {
  for (const o of out) o.length = 0;
  const rMax = Math.max(...P.rings) + HALF_DIAG;
  const n = Math.round(size / CELL);
  const i0 = Math.max(0, Math.floor((fx - rMax - x0) / CELL));
  const i1 = Math.min(n - 1, Math.floor((fx + rMax - x0) / CELL));
  const j0 = Math.max(0, Math.floor((fz - rMax - z0) / CELL));
  const j1 = Math.min(n - 1, Math.floor((fz + rMax - z0) / CELL));
  let kept = 0;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const cx = x0 + i * CELL;
      const cz = z0 + j * CELL;
      const ring = ringOf(Math.hypot(cx + CELL / 2 - fx, cz + CELL / 2 - fz), P);
      if (ring < 0) continue;
      if (visible && !visible(cx + CELL / 2, cz + CELL / 2)) continue;
      out[ring].push(cx, cz);
      kept++;
    }
  }
  return kept;
}

// Brins dessinés pour des listes de cellules par anneau (budget).
export function bladesDrawn(out, P) {
  let n = 0;
  for (let r = 0; r < 3; r++) n += (out[r].length / 2) * P.blades[r];
  return n;
}
