// Montagnes par soulèvement et érosion des rivières (loi de puissance, schéma implicite de Braun et Willett) : le massif
// monte, chaque pluie creuse sa vallée ; crêtes et vallées se ramifient comme dans une vraie chaîne, sans aucune
// cuvette fermée (on peut toujours redescendre). Puis éboulis au-delà de la pente de rupture. Module pur.
import { MinHeap } from '../../src/world/islands/gen/grid.js';

const DI = [1, -1, 0, 0, 1, 1, -1, -1];
const DJ = [0, 0, 1, -1, 1, -1, 1, -1];
const DL = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

// H : relief (modifié) ; U : soulèvement (m par pas) ; fixe : cases tenues ; K : force des rivières ; m : exposant
export function soulever(H, U, fixe, w, h, s, { pas = 100, K = 0.02, m = 0.45, diffusion = 0 } = {}) {
  const N = w * h;
  const rec = new Int32Array(N);
  const lon = new Float32Array(N);
  const aire = new Float32Array(N);
  const ordre = new Int32Array(N);
  const F = new Float32Array(N);
  const ferme = new Uint8Array(N);
  const T = new Float32Array(N);
  for (let p = 0; p < pas; p++) {
    // inondation par priorité : chaque case reçoit une sortie (jamais de creux fermé), dans l'ordre des hauteurs
    const tas = new MinHeap(N);
    ferme.fill(0);
    let n = 0;
    for (let k = 0; k < N; k++) {
      if (!fixe[k]) continue;
      ferme[k] = 1;
      rec[k] = k;
      F[k] = H[k];
      let bord = false;
      const i = k % w;
      const j = (k - i) / w;
      for (let d = 0; d < 4 && !bord; d++) {
        const a = i + DI[d];
        const b = j + DJ[d];
        if (a >= 0 && b >= 0 && a < w && b < h && !fixe[b * w + a]) bord = true;
      }
      if (bord) tas.push(H[k], k);
      else ordre[n++] = k;
    }
    while (tas.size) {
      const k = tas.pop();
      ordre[n++] = k;
      const i = k % w;
      const j = (k - i) / w;
      for (let d = 0; d < 8; d++) {
        const a = i + DI[d];
        const b = j + DJ[d];
        if (a < 0 || b < 0 || a >= w || b >= h) continue;
        const q = b * w + a;
        if (ferme[q]) continue;
        ferme[q] = 1;
        rec[q] = k;
        lon[q] = DL[d] * s;
        F[q] = Math.max(H[q], F[k] + 1e-4);
        tas.push(F[q], q);
      }
    }
    // plus forte pente sur le relief inondé
    for (let o = 0; o < n; o++) {
      const k = ordre[o];
      aire[k] = s * s;
      if (fixe[k]) continue;
      const i = k % w;
      const j = (k - i) / w;
      let best = 0;
      for (let d = 0; d < 8; d++) {
        const a = i + DI[d];
        const b = j + DJ[d];
        if (a < 0 || b < 0 || a >= w || b >= h) continue;
        const q = b * w + a;
        const g = (F[k] - F[q]) / (DL[d] * s);
        if (g > best) {
          best = g;
          rec[k] = q;
          lon[k] = DL[d] * s;
        }
      }
    }
    for (let o = n - 1; o >= 0; o--) {
      const k = ordre[o];
      if (!fixe[k]) aire[rec[k]] += aire[k];
    }
    for (let o = 0; o < n; o++) {
      const k = ordre[o];
      if (fixe[k]) continue;
      const c = (K * Math.pow(aire[k], m)) / lon[k];
      H[k] = Math.max((H[k] + U[k] + c * H[rec[k]]) / (1 + c), H[rec[k]] + 1e-3);
    }
    if (diffusion) {
      T.set(H);
      for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
        const k = j * w + i;
        if (!fixe[k]) H[k] = T[k] + diffusion * (T[k - 1] + T[k + 1] + T[k - w] + T[k + w] - 4 * T[k]);
      }
    }
  }
  return aire;
}

// éboulis : aucune pente (d'une case à l'autre) au-delà de talus[k] ; les parois reculent jusqu'à leur pied, partant du
// plus bas (même parcours que l'inondation, donc exact en une passe)
export function ebouler(H, fixe, w, h, s, talus) {
  const N = w * h;
  const tas = new MinHeap(N);
  for (let k = 0; k < N; k++) if (!fixe[k] || bordFixe(fixe, w, h, k)) tas.push(H[k], k);
  const ferme = new Uint8Array(N);
  while (tas.size) {
    const k = tas.pop();
    if (ferme[k]) continue;
    ferme[k] = 1;
    const i = k % w;
    const j = (k - i) / w;
    for (let d = 0; d < 8; d++) {
      const a = i + DI[d];
      const b = j + DJ[d];
      if (a < 0 || b < 0 || a >= w || b >= h) continue;
      const q = b * w + a;
      if (ferme[q] || fixe[q]) continue;
      const v = H[k] + talus[q] * DL[d] * s;
      if (v < H[q]) {
        H[q] = v;
        tas.push(v, q);
      }
    }
  }
}
function bordFixe(fixe, w, h, k) {
  const i = k % w;
  const j = (k - i) / w;
  for (let d = 0; d < 8; d++) {
    const a = i + DI[d];
    const b = j + DJ[d];
    if (a >= 0 && b >= 0 && a < w && b < h && !fixe[b * w + a]) return true;
  }
  return false;
}
