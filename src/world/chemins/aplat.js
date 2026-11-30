// Terrain aplani sous les chemins (mode Création) : partie pure, testée par tests/chemins.test.js.
//
// Le relief des îles accepte des décalages par point entier du maillage au mètre (comme le terrassement à
// la pelle, gen/surface.js). Sous un chemin, chaque point « cœur » (touché par une case) prend la hauteur
// du plan ajusté (moindres carrés) aux hauteurs d'origine des points cœur voisins (carré de ± rayon m), puis
// une passe de moyenne (± 2 m) : plus de bosses, une place est plate, un chemin sur une pente régulière la
// suit exactement, sur une grande colline il en suit la forme générale.
// Les points du bord (jusqu'à `bord` m du cœur) reçoivent une part décroissante du décalage du cœur voisin :
// pente douce entre le chemin et le terrain, sans marche. Rien n'est enregistré : tout se déduit de
// chemins.json.
export const RAYON = 5;
const LISSAGE = 2;
export const BORD = 2;

const cle = (i, j) => `${i},${j}`;

// coeur : Map(cle → [i, j]) ; h0(i, j) : hauteur d'origine ; rend { "i,j": décalage } (cœur et bord)
export function aplanir(coeur, h0, { rayon = RAYON, bord = BORD } = {}) {
  const out = {};
  if (!coeur.size) return out;
  const base = new Map();
  for (const [k, [i, j]] of coeur) base.set(k, h0(i, j));
  // plan local (moindres carrés), puis moyenne, sur le cœur seulement
  let h = new Map();
  for (const [k, [i, j]] of coeur) h.set(k, planLocal(base, i, j, rayon));
  const lisse = new Map();
  for (const [k, [i, j]] of coeur) {
    let s = 0;
    let n = 0;
    for (let dj = -LISSAGE; dj <= LISSAGE; dj++) {
      for (let di = -LISSAGE; di <= LISSAGE; di++) {
        const v = h.get(cle(i + di, j + dj));
        if (v === undefined) continue;
        s += v;
        n++;
      }
    }
    lisse.set(k, s / n);
  }
  h = lisse;
  // décalage plein propagé du cœur vers l'extérieur ; part appliquée : (bord + 1 − anneau) / (bord + 1)
  const plein = new Map();
  for (const [k, v] of h) {
    const d = v - base.get(k);
    plein.set(k, d);
    // gardé même nul : sous un chemin, la hauteur suit le maillage (gen/surface.js)
    out[k] = Math.abs(d) > 1e-6 ? d : 0;
  }
  let front = coeur;
  for (let a = 1; a <= bord; a++) {
    const anneau = new Map();
    for (const [, [i, j]] of front) {
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const k = cle(i + di, j + dj);
          if (!plein.has(k) && !anneau.has(k)) anneau.set(k, [i + di, j + dj]);
        }
      }
    }
    const f = (bord + 1 - a) / (bord + 1);
    const vals = new Map();
    for (const [k, [i, j]] of anneau) {
      let s = 0;
      let n = 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const kk = cle(i + di, j + dj);
          if (!front.has(kk)) continue;
          s += plein.get(kk);
          n++;
        }
      }
      vals.set(k, n ? s / n : 0);
    }
    for (const [k, v] of vals) {
      plein.set(k, v);
      if (Math.abs(v * f) > 1e-4) out[k] = v * f;
    }
    front = anneau;
  }
  return out;
}

// hauteur en (i, j) du plan h = a + b·di + c·dj ajusté aux points connus à ± r (léger rappel de b et c vers 0 :
// un chemin d'une case de large n'a pas de pente en travers à estimer)
function planLocal(base, i, j, r) {
  let n = 0;
  let sx = 0;
  let sz = 0;
  let sxx = 0;
  let szz = 0;
  let sxz = 0;
  let sh = 0;
  let sxh = 0;
  let szh = 0;
  for (let dj = -r; dj <= r; dj++) {
    for (let di = -r; di <= r; di++) {
      const v = base.get(cle(i + di, j + dj));
      if (v === undefined) continue;
      n++;
      sx += di;
      sz += dj;
      sxx += di * di;
      szz += dj * dj;
      sxz += di * dj;
      sh += v;
      sxh += di * v;
      szh += dj * v;
    }
  }
  const l = 1e-3 * n + 1e-6;
  // système [[n, sx, sz], [sx, sxx + l, sxz], [sz, sxz, szz + l]] · [a, b, c] = [sh, sxh, szh] (Cramer)
  const A = [[n, sx, sz], [sx, sxx + l, sxz], [sz, sxz, szz + l]];
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(A);
  if (Math.abs(D) < 1e-9) return sh / n;
  const Aa = [[sh, sx, sz], [sxh, sxx + l, sxz], [szh, sxz, szz + l]];
  return det(Aa) / D;
}

// points cœur (coordonnées locales entières d'une île de centre (cx, cz)) touchés par des cases de taille s
// [[i, j]…] : un point est cœur si une case recouvre l'un des quatre points à ± 0,45 m autour
export function coeurDeCases(cases, s, cx, cz) {
  const out = new Map();
  for (const [i, j] of cases) {
    const x0 = Math.ceil(i * s - cx - 0.45);
    const x1 = Math.floor((i + 1) * s - cx + 0.45);
    const z0 = Math.ceil(j * s - cz - 0.45);
    const z1 = Math.floor((j + 1) * s - cz + 0.45);
    for (let b = z0; b <= z1; b++) for (let a = x0; a <= x1; a++) out.set(cle(a, b), [a, b]);
  }
  return out;
}
