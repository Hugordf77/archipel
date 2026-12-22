// Pinceaux « lisser » et « aplanir » de l'Atelier (docs/atelier-monde/PLAN.md, 3a) : module pur, à côté du
// pinceau monter / creuser (couche.js, coupDePinceau). Comme lui, ils n'écrivent que des décalages.
//
// Ils ont besoin du sol réel : sol(x, z) rend la hauteur (m) du relief au moment du coup, retouches comprises, ou
// null là où il n'est pas chargé (le nœud est alors laissé tel quel). Pendant un geste, `etat` (Map, vide au
// départ) retient par nœud la hauteur d'origine h0 et le plus fort poids reçu ; `avant` (Map) les décalages
// d'origine, qui servent aussi à l'historique. Un nœud ne s'écarte jamais de plus que ce qu'il faut pour atteindre
// son but : près d'un lieu protégé, où le relief ne suit qu'en partie, les décalages ne s'emballent pas.
import { PAS, CARREAU, DECALAGE_MIN, DECALAGE_MAX, cleDe, poidsPinceau } from './couche.js';

// nœuds du disque : but(E, k, w, d, d0, gi, gj) rend le nouveau décalage du nœud
function parcourir(c, { x, z, rayon, douceur, avant, etat, sol, poids }, but) {
  const r = Math.max(PAS * 0.5, rayon);
  const plein = r * (1 - Math.max(0, Math.min(1, douceur)));
  const gi0 = Math.floor((x - r) / PAS);
  const gi1 = Math.ceil((x + r) / PAS);
  const gj0 = Math.floor((z - r) / PAS);
  const gj1 = Math.ceil((z + r) / PAS);
  const cles = new Set();
  for (let tj = Math.floor(gj0 / CARREAU); tj <= Math.floor(gj1 / CARREAU); tj++) {
    for (let ti = Math.floor(gi0 / CARREAU); ti <= Math.floor(gi1 / CARREAU); ti++) {
      const cle = cleDe(ti, tj);
      let a = c.carreaux.get(cle) || null;
      const a0 = avant.has(cle) ? avant.get(cle) : a;
      let E = etat.get(cle);
      for (let gj = Math.max(gj0, tj * CARREAU); gj <= Math.min(gj1, tj * CARREAU + CARREAU - 1); gj++) {
        for (let gi = Math.max(gi0, ti * CARREAU); gi <= Math.min(gi1, ti * CARREAU + CARREAU - 1); gi++) {
          const px = gi * PAS;
          const pz = gj * PAS;
          const dist = Math.hypot(px - x, pz - z);
          if (dist >= r) continue;
          const w = poidsPinceau(dist, r, plein) * (poids ? poids(px, pz) : 1);
          if (w <= 0) continue;
          if (!E) etat.set(cle, (E = { h0: new Float32Array(CARREAU * CARREAU).fill(NaN), w: new Float32Array(CARREAU * CARREAU) }));
          const k = (gj - tj * CARREAU) * CARREAU + (gi - ti * CARREAU);
          if (Number.isNaN(E.h0[k])) {
            const h = sol(px, pz);
            if (h === null) continue;
            E.h0[k] = h;
          }
          const d = a ? a[k] : 0;
          const v = Math.fround(Math.max(DECALAGE_MIN, Math.min(DECALAGE_MAX, but(E, k, w, d, a0 ? a0[k] : 0, gi, gj))));
          if (v === d) continue;
          if (!avant.has(cle)) avant.set(cle, a ? a.slice() : null);
          if (!a || a === a0) c.carreaux.set(cle, (a = a ? a.slice() : new Float32Array(CARREAU * CARREAU)));
          a[k] = v;
          cles.add(cle);
        }
      }
    }
  }
  if (!cles.size) return null;
  c.version++;
  return { boite: [gi0 * PAS, gj0 * PAS, gi1 * PAS, gj1 * PAS], cles };
}

// Aplanir : le sol rejoint l'altitude `cible` (m), d'au plus `pas` mètres pour ce coup. Le bord est un talus : entre
// le sol d'origine et la cible, selon le poids du pinceau ; insister ne creuse pas de marche au bord.
export function aplanirPinceau(c, { cible, pas, douceur = 0.6, ...o }) {
  return parcourir(c, { douceur, ...o }, (E, k, w, d, d0) => {
    if (w > E.w[k]) E.w[k] = w;
    const but = d0 + E.w[k] * (cible - E.h0[k]);
    return d + Math.max(-pas, Math.min(pas, but - d));
  });
}

// Lisser : le sol rejoint la moyenne de ses voisins (carré d'un quart du rayon de part et d'autre) ; part (0 à 1) :
// chemin parcouru par ce coup au centre. Les bosses et les marches fondent, la pente d'ensemble reste.
export function lisserPinceau(c, { part, douceur = 0.6, ...o }) {
  const { x, z, rayon, sol } = o;
  const m = Math.max(1, Math.round(rayon / PAS / 4));
  const i0 = Math.floor((x - rayon) / PAS) - m;
  const j0 = Math.floor((z - rayon) / PAS) - m;
  const l = Math.ceil((x + rayon) / PAS) + m - i0 + 1;
  const h = Math.ceil((z + rayon) / PAS) + m - j0 + 1;
  // sommes cumulées des hauteurs et du nombre de nœuds connus : moyenne d'un carré en quatre lectures
  const L = l + 1;
  const S = new Float64Array(L * (h + 1));
  const N = new Int32Array(L * (h + 1));
  for (let j = 0; j < h; j++) {
    let s = 0;
    let n = 0;
    for (let i = 0; i < l; i++) {
      const v = sol((i0 + i) * PAS, (j0 + j) * PAS);
      if (v !== null) {
        s += v;
        n++;
      }
      S[(j + 1) * L + i + 1] = S[j * L + i + 1] + s;
      N[(j + 1) * L + i + 1] = N[j * L + i + 1] + n;
    }
  }
  const carre = (T, a, b, p, q) => T[q * L + p] - T[b * L + p] - T[q * L + a] + T[b * L + a];
  return parcourir(c, { douceur, ...o }, (E, k, w, d, d0, gi, gj) => {
    const a = gi - i0 - m;
    const b = gj - j0 - m;
    const n = carre(N, a, b, a + 2 * m + 1, b + 2 * m + 1);
    if (!n) return d;
    const moyenne = carre(S, a, b, a + 2 * m + 1, b + 2 * m + 1) / n;
    const v = d + w * part * (moyenne - (E.h0[k] + d - d0));
    // sous le demi-millimètre, plus rien à faire : le nœud est lisse
    return Math.abs(v - d) < 5e-4 ? d : v;
  });
}
