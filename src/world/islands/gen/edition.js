// Couche d'édition dans le plan d'une île (docs/atelier-monde/PLAN.md, 2.2 et 2.3).
//
// Ordre fixe, dans buildPlan : relief de base, érosion, rivières, lacs, terrassements → lieux posés (hauteur et
// marches lues sur ce relief) → couche d'édition (formes, puis pinceau), pondérée par le masque M → zones (seuils de forêt et de fleurs
// du relief d'origine) → aplanissement des lieux, lacs scellés → lacs et cours d'eau de la couche → couleurs, relief fin → végétation (par blocs).
//
// Le masque (0 à 255) protège les lieux posés (château…) et les bords de l'eau : la couche n'y change rien, si
// bien que l'aplanissement des lieux et le scellement des lacs donnent toujours le même résultat (« fixes »).
//
// retoucher() refait une fenêtre d'un plan entier gardé en cache (Worker) après un geste du pinceau : relief,
// pentes, zones, distances à la mer, couleurs, relief fin et blocs de végétation touchés. Le résultat est celui
// qu'aurait un plan complet avec la même couche, au bit près (tests/atelier-edition.test.js).
import { decalage } from '../../edition/formes.js';
import { solEaux, natureEaux, toucheEaux } from '../../edition/eaux.js';
import { slopeAt, distanceField, smooth } from './grid.js';
import { zonesFenetre, couleursFenetre, DIST_MAX } from './zones.js';
import { floraBloc, assemblerFlore, BLOC_CASES } from './flora.js';

// bords de l'eau protégés : cases à 2 cases au plus d'une case d'eau (rive des lacs scellée, lit des rivières),
// à moitié sur la troisième
const EAU_PLEIN = 2;
// lieux posés : protégés jusqu'à 2 m au-delà de leur raccord, fondu sur 12 m
const LIEU_MARGE = 2;
const LIEU_FONDU = 12;

export function masqueEdition(n, s, ext, water, stamps) {
  const N = n * n;
  // distance (cases, Tchebychev) à l'eau, jusqu'à EAU_PLEIN + 1
  const de = new Uint8Array(N).fill(255);
  for (let k = 0; k < N; k++) if (water[k]) de[k] = 0;
  for (let pas = 1; pas <= EAU_PLEIN + 1; pas++) {
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        if (de[k] !== 255) continue;
        let pres = false;
        for (let dj = -1; dj <= 1 && !pres; dj++) {
          for (let di = -1; di <= 1; di++) {
            const ii = i + di;
            const jj = j + dj;
            if (ii >= 0 && jj >= 0 && ii < n && jj < n && de[jj * n + ii] === pas - 1) {
              pres = true;
              break;
            }
          }
        }
        if (pres) de[k] = pas;
      }
    }
  }
  const M = new Uint8Array(N);
  for (let k = 0; k < N; k++) M[k] = de[k] <= EAU_PLEIN ? 0 : de[k] === EAU_PLEIN + 1 ? 128 : 255;
  for (const st of stamps || []) {
    // socle : plate-forme portée par le relief dessiné autour d'elle (pois.js, pose à altitude fixe)
    const reach = st.socle ? st.r : st.r + st.fall + LIEU_MARGE;
    const loin = st.socle ? reach + 0.01 : reach + LIEU_FONDU;
    const i0 = Math.max(0, Math.floor((st.x - loin + ext) / s));
    const i1 = Math.min(n - 1, Math.ceil((st.x + loin + ext) / s));
    const j0 = Math.max(0, Math.floor((st.z - loin + ext) / s));
    const j1 = Math.min(n - 1, Math.ceil((st.z + loin + ext) / s));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(-ext + i * s - st.x, -ext + j * s - st.z);
        if (d >= loin) continue;
        const t = d <= reach ? 0 : (d - reach) / LIEU_FONDU;
        const v = Math.round(255 * t * t * (3 - 2 * t));
        const k = j * n + i;
        if (v < M[k]) M[k] = v;
      }
    }
  }
  return M;
}

// plates-formes à altitude fixe : elles entrent dans le relief d'origine, la couche ne les touche pas (masque nul)
export function poserSocles(H, socles, n, s, ext) {
  for (const st of socles) {
    for (let j = Math.max(0, Math.floor((st.z - st.r + ext) / s)); j <= Math.min(n - 1, Math.ceil((st.z + st.r + ext) / s)); j++) {
      for (let i = Math.max(0, Math.floor((st.x - st.r + ext) / s)); i <= Math.min(n - 1, Math.ceil((st.x + st.r + ext) / s)); i++) {
        if (Math.hypot(-ext + i * s - st.x, -ext + j * s - st.z) <= st.r) H[j * n + i] = st.y;
      }
    }
  }
}

// relief d'une case avec la couche : relief d'origine + décalage pondéré par le masque (une seule formule, plan
// complet et fenêtre)
export const reliefCouche = (Hbase, M, couche, desc, n, s, ext, i, j) => {
  const k = j * n + i;
  if (M[k] === 0) return Hbase[k];
  const v = decalage(couche, desc.x - ext + i * s, desc.z - ext + j * s, Hbase[k]);
  return v === 0 ? Hbase[k] : Hbase[k] + (M[k] / 255) * v;
};

export function appliquerCouche(H, Hbase, M, couche, desc, n, s, ext) {
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = reliefCouche(Hbase, M, couche, desc, n, s, ext, i, j);
}

// Part des versants et des digues d'une eau de l'Atelier (0 à 255) : rien sur un lieu posé, rien au bord des rivières et
// lacs d'origine, fondu sur 40 m : ils gardent leurs berges, et la digue d'un lac ne comble pas la gorge d'à côté
export function masqueEaux(M, water, n, s) {
  const d = distanceField(n, s, (k) => water[k] > 0);
  return M.map((m, k) => Math.min(m, Math.round(255 * smooth(8, 48, d[k]))));
}

// Lacs et cours d'eau de la couche (edition/eaux.js) sur les cases [i0, j0, i1, j1] : H1 reçoit le sol H une fois l'eau
// posée, water1 les cases d'eau (water : celles du relief généré). Vrai si une case d'eau a changé
export function appliquerEaux(eaux, desc, n, s, ext, H, Me, water, [i0, j0, i1, j1], H1, water1) {
  let change = false;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const k = j * n + i;
      const x = desc.x - ext + i * s;
      const z = desc.z - ext + j * s;
      H1[k] = solEaux(eaux, x, z, H[k], { part: Me[k] / 255 });
      const w = water[k] || natureEaux(eaux, x, z);
      if (w !== water1[k]) change = true;
      water1[k] = w;
    }
  }
  return change;
}
export const eauxDuPlan = (eaux, desc, ext) => (toucheEaux(eaux, desc.x - ext, desc.z - ext, desc.x + ext, desc.z + ext) ? eaux : []);

// cases dont l'aplanissement des lieux ou le scellement des lacs a changé le relief : { k: Int32Array, v: Float32Array }
export function relever(avant, apres) {
  const k = [];
  const v = [];
  for (let q = 0; q < avant.length; q++) {
    if (avant[q] !== apres[q]) {
      k.push(q);
      v.push(apres[q]);
    }
  }
  return { k: Int32Array.from(k), v: Float32Array.from(v) };
}

// amplitude finale du relief fin d'une case (mêmes règles, même ordre que buildPlan)
function amplitude(E, k, a) {
  if (E.Anul[k]) return 0;
  if (E.pathMask && E.pathMask[k]) a = Math.min(a, 4);
  if (E.terre && E.terre[k] > 0) a = Math.round(a * (1 - E.terre[k]));
  return a;
}
export function amplitudeFinale(E, A) {
  for (let k = 0; k < A.length; k++) A[k] = amplitude(E, k, A[k]);
}

const borner = (r, n) => [Math.max(0, r[0]), Math.max(0, r[1]), Math.min(n - 1, r[2]), Math.min(n - 1, r[3])];
const elargir = (r, m) => [r[0] - m, r[1] - m, r[2] + m, r[3] + m];

// Retouche d'un plan entier (Worker) dans la boîte absolue [x0, z0, x1, z1] où la couche a changé. Renvoie la
// boîte absolue de tout ce qui a pu changer (relief, couleurs, végétation), null si la boîte est hors du plan,
// 'complet' si le plan doit être refait en entier (île à lieux tirés).
export const retouchable = (plan) => !!plan.edition && !plan.edition.tirage;
export function retoucher(plan, couche, boite) {
  const E = plan.edition;
  if (!retouchable(plan)) return 'complet';
  const P = E.P;
  const { n, s, ext, desc } = P;
  const lx0 = boite[0] - desc.x;
  const lz0 = boite[1] - desc.z;
  const lx1 = boite[2] - desc.x;
  const lz1 = boite[3] - desc.z;
  if (lx1 < -ext || lz1 < -ext || lx0 > ext || lz0 > ext) return null;
  // cases du relief changé (une case de plus : l'interpolation de la couche)
  const W = borner([Math.floor((lx0 + ext) / s) - 1, Math.floor((lz0 + ext) / s) - 1, Math.ceil((lx1 + ext) / s) + 1, Math.ceil((lz1 + ext) / s) + 1], n);
  const eaux = eauxDuPlan(couche.eaux, desc, ext);
  const Hp = (i, j) => {
    const h = reliefCouche(E.Hbase, E.M, couche, desc, n, s, ext, i, j);
    return eaux.length ? solEaux(eaux, desc.x - ext + i * s, desc.z - ext + j * s, h, { part: E.Me[j * n + i] / 255 }) : h;
  };
  // 1. relief, puis lieux et lacs (fixes)
  const H = P.H;
  for (let j = W[1]; j <= W[3]; j++) for (let i = W[0]; i <= W[2]; i++) H[j * n + i] = reliefCouche(E.Hbase, E.M, couche, desc, n, s, ext, i, j);
  const fx = E.fixes;
  for (let q = 0; q < fx.k.length; q++) {
    const k = fx.k[q];
    const i = k % n;
    const j = (k - i) / n;
    if (i >= W[0] && i <= W[2] && j >= W[1] && j <= W[3]) H[k] = fx.v[q];
  }
  const eauChange = (eaux.length || E.eaux) && appliquerEaux(eaux, desc, n, s, ext, H, E.Me, E.water0, W, H, P.water);
  E.eaux = eaux.length > 0;
  // 2. pentes finales (une case autour)
  const W1 = borner(elargir(W, 1), n);
  for (let j = W1[1]; j <= W1[3]; j++) for (let i = W1[0]; i <= W1[2]; i++) P.slope[j * n + i] = slopeAt(H, n, s, i, j);
  // 3. zones : 45 m de plage au plus (12 cases) + la case des lisières ; distances à la mer sur 100 m
  const Rz = borner(elargir(W, 13), n);
  const Rd = borner(elargir(W, Math.ceil(DIST_MAX / s) + 1), n);
  zonesFenetre(P, desc, P, Hp, Rz, Rd, eauChange);
  // 4. couleurs et relief fin (les deux flous du fondu des biomes : 2 cases)
  const Rc = borner(elargir(Rz, 2), n);
  couleursFenetre(P, desc, Rc, P.C, P.A);
  for (let j = Rc[1]; j <= Rc[3]; j++) for (let i = Rc[0]; i <= Rc[2]; i++) P.A[j * n + i] = amplitude(E, j * n + i, P.A[j * n + i]);
  // 5. végétation : blocs qui touchent les zones changées (+ une case : hauteur et case la plus proche)
  const F = E.flore.F;
  const bloc = BLOC_CASES * 2.5;
  const bi0 = Math.max(0, Math.floor((Rz[0] - 1) * s / bloc));
  const bj0 = Math.max(0, Math.floor((Rz[1] - 1) * s / bloc));
  const bi1 = Math.min(F.NB - 1, Math.floor((Rz[2] + 1) * s / bloc));
  const bj1 = Math.min(F.NB - 1, Math.floor((Rz[3] + 1) * s / bloc));
  for (let bj = bj0; bj <= bj1; bj++) for (let bi = bi0; bi <= bi1; bi++) E.flore.blocs[bj * F.NB + bi] = floraBloc(F, bi, bj);
  const { items, ids } = assemblerFlore(E.flore.blocs, E.flore.suite);
  plan.items = items;
  plan.ids = ids;
  // boîte absolue de ce qui a changé
  const cx0 = Math.min(-ext + Rc[0] * s, -ext + bi0 * bloc);
  const cz0 = Math.min(-ext + Rc[1] * s, -ext + bj0 * bloc);
  const cx1 = Math.max(-ext + Rc[2] * s, -ext + (bi1 + 1) * bloc);
  const cz1 = Math.max(-ext + Rc[3] * s, -ext + (bj1 + 1) * bloc);
  return [desc.x + cx0, desc.z + cz0, desc.x + cx1, desc.z + cz1];
}
