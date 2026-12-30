// Murs, sols et plafonds de la taverne : les boîtes écrites par Blender (salle.json) et le toit à deux pans. Même contrat que la
// structure du bar (../bar/batisse.js), dont les murs, le sol et la poussée servent tels quels.
import { MAISON, PLAN, RUE, S, SOL } from './plan.js';
import { Batisse } from '../bar/batisse.js';

export { S };
export const sousToit = (z) => S.faite - ((S.faite - S.egout) / (S.z1 - S.zc)) * Math.abs(z - S.zc) - 0.35;

const GENRES = { plein: 'mur', sol: 'dalle', marche: 'escalier', fin: 'mobilier', borne: 'borne' }; // borne : fin de la cour, invisible, la caméra passe
// b : [x0, x1, y0, y1, z0, z1, genre]
export const volumes = () => [
  { piece: 'dalle', x0: S.xr - 0.5, x1: S.x1 + 0.5, y0: 0, y1: SOL, z0: S.z0 - 0.5, z1: RUE }, // le plancher, deux marches au-dessus de la cour
  ...[...PLAN.boites, ...MAISON.boites].map(([x0, x1, y0, y1, z0, z1, g]) => ({ piece: GENRES[g], x0, x1, y0, y1, z0, z1, fin: g === 'fin' || g === 'borne' || (g === 'plein' && y1 < 1.3 + SOL), invisible: g === 'borne' })),
];

const borne = (v, a, b) => (v < a ? a : v > b ? b : v);

export class BatisseTaverne extends Batisse {
  constructor(v = volumes()) {
    super(v);
  }

  dedans(x, y, z) {
    return x > S.xr && x < S.x1 && z > S.z0 && z < S.z1 && !(x < S.x0 && z > S.zr) && y < sousToit(z);
  }

  plafond(x, z, rayon, pieds) {
    let y = this.dedans(x, pieds + 1, z) ? sousToit(z) : Infinity;
    for (const b of this.solides) {
      if (b.y0 < pieds + 1.2 || b.y0 >= y) continue;
      const dx = x - borne(x, b.x0, b.x1);
      const dz = z - borne(z, b.z0, b.z1);
      if (dx * dx + dz * dz < rayon * rayon) y = b.y0;
    }
    return y;
  }

  // distance libre de o vers d (unitaire) : seuls murs, planchers et toit arrêtent la caméra ; elle voit par-dessus les meubles
  libre(o, d, max, marge = 0.12) {
    let t = max;
    const entree = (b, m) => {
      let a = 0;
      let z = Infinity;
      for (const [k, lo, hi] of [[0, b.x0, b.x1], [1, b.y0, b.y1], [2, b.z0, b.z1]]) {
        if (Math.abs(d[k]) < 1e-9) {
          if (o[k] <= lo - m || o[k] >= hi + m) return null;
          continue;
        }
        const p = (lo - m - o[k]) / d[k];
        const q = (hi + m - o[k]) / d[k];
        a = Math.max(a, Math.min(p, q));
        z = Math.min(z, Math.max(p, q));
      }
      return z > a + 1e-9 ? [a, z] : null;
    };
    const passants = [...this.fins];
    for (const b of this.pleins) {
      if (b.piece === 'escalier' || (b.piece === 'dalle' && b.y1 === SOL)) { // marches, perron et bord du plancher : le regard passe au ras
        passants.push(b);
        continue;
      }
      const e = Math.max(Math.abs(o[0] - borne(o[0], b.x0, b.x1)), Math.abs(o[1] - borne(o[1], b.y0, b.y1)), Math.abs(o[2] - borne(o[2], b.z0, b.z1)));
      if (e < 1e-6) continue;
      const s = entree(b, Math.min(marge, e * 0.6));
      if (s && s[0] < t) t = s[0];
    }
    const pente = (S.faite - S.egout) / (S.z1 - S.zc);
    if (this.dedans(o[0], o[1], o[2])) for (const s of [-1, 1]) {
      const v = d[1] + s * pente * d[2];
      const reste = S.faite - 0.35 - o[1] - s * pente * (o[2] - S.zc) - marge;
      if (v > 1e-9) t = Math.min(t, Math.max(0, reste) / v);
    }
    for (let i = 0; i < 4; i++) {
      let recule = false;
      for (const b of passants) {
        const s = entree(b, 0.12);
        if (s && s[0] > 1e-6 && t > s[0] && t < s[1]) {
          t = s[0];
          recule = true;
        }
      }
      if (!recule) break;
    }
    return t;
  }
}
