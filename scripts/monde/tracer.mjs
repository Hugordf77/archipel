// Trace et entaille tous les itinéraires (sentiers.mjs) dans le relief H de la région. Module pur.
import { tracer, adoucir, entailler } from '../../src/world/chemins/traceur.js';
import { REGION, MASSIFS } from './fleuve.mjs';
import { dansPolygone } from './base.mjs';
import { MONTEE_HORS } from './sentiers.mjs';
import { ITINERAIRES } from './sentiers.mjs';

export function tousLesSentiers({ H, B, M, w, h }) {
  const [x0, z0] = REGION;
  const caseEn = (x, z) => Math.max(0, Math.min(h - 1, Math.round((z - z0) / 4))) * w + Math.max(0, Math.min(w - 1, Math.round((x - x0) / 4)));
  const lire = (x, z) => {
    const fi = Math.max(0, Math.min(w - 1.001, (x - x0) / 4));
    const fj = Math.max(0, Math.min(h - 1.001, (z - z0) / 4));
    const i = Math.floor(fi);
    const j = Math.floor(fj);
    const u = fi - i;
    const v = fj - j;
    const k = j * w + i;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + w] * (1 - u) + H[k + w + 1] * u) * v;
  };
  const faits = [];
  const grille = { w, h, s: 4, x0, z0 };
  const libre = (k) => M[k] === 255;
  // sentiers déjà tracés : les suivants les empruntent volontiers au lieu de les longer
  const sur = new Uint8Array(w * h);
  for (const it of ITINERAIRES) {
    const belvederes = [];
    const pts = it.etapes.map((e) => {
      if (Array.isArray(e)) return e;
      if (e.sur) {
        const p = faits.find((f) => f.id === e.sur).pts;
        return p[Math.round((p.length - 1) * e.part)];
      }
      const [cx, cz, r] = e.sommet;
      let best = null;
      for (let z = cz - r; z <= cz + r; z += 4) for (let x = cx - r; x <= cx + r; x += 4) if (Math.hypot(x - cx, z - cz) <= r && (!best || lire(x, z) > lire(...best))) best = [x, z];
      if (e.belvedere) belvederes.push({ nom: e.belvedere, x: best[0], z: best[1] });
      return best;
    });
    let ligne = [];
    for (let k = 1; k < pts.length; k++) {
      const m = 420;
      const bx = [Math.min(pts[k - 1][0], pts[k][0]) - m, Math.min(pts[k - 1][1], pts[k][1]) - m, Math.max(pts[k - 1][0], pts[k][0]) + m, Math.max(pts[k - 1][1], pts[k][1]) + m];
      const boite = [Math.max(x0, bx[0]), Math.max(z0, bx[1]), Math.min(REGION[2], bx[2]), Math.min(REGION[3], bx[3])];
      const t = tracer(pts[k - 1], pts[k], { sol: lire, boite, interdit: (x, z) => lire(x, z) < 0.6, prix: (x, z) => (M[caseEn(x, z)] < 255 ? 4 : sur[caseEn(x, z)] ? 0.45 : 1), pente: 0.18 });
      if (!t) throw new Error(`${it.id} : étape ${k} sans passage`);
      ligne = ligne.concat(k > 1 ? t.slice(1) : t);
    }
    // départ sur le dernier point commun avec un sentier déjà tracé : un seul embranchement
    const deja = faits.flatMap((f) => f.pts);
    let depart = null;
    const commun = (p) => deja.find((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 6);
    for (let k = ligne.length - 2; k > 0; k--) {
      const q = commun(ligne[k]);
      if (!q) continue;
      ligne = [q.slice(0, 2), ...ligne.slice(k + 1)];
      depart = q[2];
      break;
    }
    const trace = adoucir(ligne, lire, { max: 0.34, voisins: deja, depart });
    const D = entailler(H, grille, [trace], { libre });
    for (let k = 0; k < D.length; k++) if (D[k] < 7) sur[k] = 1;
    faits.push({ id: it.id, nom: it.nom, vers: it.vers, l: it.l, pts: trace, belvederes });
  }
  // belvédères : petite terrasse au bout du sentier
  for (const f of faits) for (const b of f.belvederes) {
    const y = f.pts.at(-1)[2];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const d = Math.hypot(x0 + i * 4 - b.x, z0 + j * 4 - b.z);
      if (d < 22) H[j * w + i] = Math.max(y - 1.2 * Math.max(0, d - 9), Math.min(y + 1.6 * Math.max(0, d - 9), H[j * w + i]));
    }
    b.y = y;
  }
  // tous repris ensemble : une paroi taillée pour l'un ne comble pas l'autre
  entailler(H, grille, faits.map((f) => f.pts), { libre });
  return faits;
}

// Creux sans issue : hors sentier, on ne remonte pas plus raide que MONTEE_HORS. Toute case du massif d'où l'on ne
// pourrait rejoindre ni un sentier ni le pied est comblée jusqu'à la pente permise. Rend le nombre de cases comblées
export function ouvrirCreux(H, w, h, sentiers) {
  const [x0, z0] = REGION;
  const sauf = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!MASSIFS.some((m) => dansPolygone(m.contour, x0 + i * 4, z0 + j * 4) > 0)) sauf[j * w + i] = 1;
  for (const s of sentiers) for (const [x, z] of s.pts) sauf[Math.round((z - z0) / 4) * w + Math.round((x - x0) / 4)] = 1;
  const VOISINS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const pile = [];
  const etendre = () => {
    while (pile.length) {
      const k = pile.pop();
      const i = k % w;
      const j = (k - i) / w;
      for (const [a, b] of VOISINS) {
        if (i + a < 0 || j + b < 0 || i + a >= w || j + b >= h) continue;
        const n = (j + b) * w + i + a;
        if (sauf[n] || (H[k] - H[n]) / (4 * Math.hypot(a, b)) > MONTEE_HORS) continue;
        sauf[n] = 1;
        pile.push(n);
      }
    }
  };
  for (let k = 0; k < sauf.length; k++) if (sauf[k]) pile.push(k);
  etendre();
  let n = 0;
  for (let encore = true; encore; ) {
    encore = false;
    for (let k = 0; k < sauf.length; k++) {
      if (sauf[k]) continue;
      const i = k % w;
      const j = (k - i) / w;
      let y = Infinity;
      for (const [a, b] of VOISINS) {
        const q = (j + b) * w + i + a;
        if (sauf[q]) y = Math.min(y, H[q] - 0.95 * MONTEE_HORS * 4 * Math.hypot(a, b));
      }
      if (y === Infinity) continue;
      H[k] = Math.max(H[k], y);
      sauf[k] = 1;
      pile.push(k);
      etendre();
      n++;
      encore = true;
    }
  }
  return n;
}
