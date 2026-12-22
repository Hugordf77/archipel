// Où planter les cheveux du modèle renforcé (21/12/2026 ; demande : « remets la physique cheveu par cheveu, avec quelques
// cheveux flous, pour un maximum de réalisme »). Les 88 mèches sculptées restent la coupe ; des milliers de cheveux
// (filaments.js) se couchent sur leur peau, du pied à la pointe, et un duvet de cheveux fous, très fins, s'en écarte.
// Chacun est porté par sa mèche simulée (mechesSim.js), à son propre retard : il se détache quand la tête bouge et
// revient exactement à sa place au calme. Pur calcul : ni DOM ni carte graphique.
import * as THREE from 'three';

export const SEMIS = {
  cheveux: 9000, // sur toute la coupe, au prorata de la surface des mèches
  duvet: 900,
  touffes: 6, // par mèche : les cheveux d'une touffe se rejoignent vers la pointe
  leve: 0.0012, // m au-dessus de la mèche sculptée
  largeur: [0.0004, 0.00085], // demi-largeur (m)
  largeurDuvet: [0.0004, 0.0007],
};
const NT = 16; // tranches le long d'une mèche
const NA = 36; // et autour

// points relevés sur un triangle : une grille de cinq par côté
const GRILLE = [];
for (let a = 0; a <= 4; a++) for (let b = 0; a + b <= 4; b++) GRILLE.push([a / 4, b / 4]);

const _d = new THREE.Vector3();
const _k = new THREE.Vector3();

// Forme d'une mèche : rayon de sa peau à la place t et à l'angle a autour de sa courbe
class Peau {
  // courbe(t, C, T) : centre et sens ; dehors : vers l'extérieur de la tête, à mi-longueur
  constructor(courbe, dehors) {
    this.courbe = courbe;
    this.dehors = dehors;
    this.r = new Float32Array(NT * NA);
    this.C = new THREE.Vector3();
    this.T = new THREE.Vector3();
    this.e1 = new THREE.Vector3();
    this.e2 = new THREE.Vector3();
  }

  repere(t) {
    this.courbe(t, this.C, this.T);
    this.e1.copy(this.dehors).addScaledVector(this.T, -this.T.dot(this.dehors)).normalize();
    this.e2.crossVectors(this.T, this.e1);
  }

  noter(p, t) {
    this.repere(t);
    _d.subVectors(p, this.C);
    const x = _d.dot(this.e1);
    const y = _d.dot(this.e2);
    const i = Math.min(NT - 1, Math.floor(t * NT)) * NA + (Math.floor((Math.atan2(y, x) / (Math.PI * 2) + 1) * NA) % NA);
    this.r[i] = Math.max(this.r[i], Math.hypot(x, y));
  }

  // cases sans mesure : la voisine la plus proche, autour puis le long
  fermer() {
    for (let i = 0; i < NT; i++) {
      const o = i * NA;
      const plein = [...this.r.subarray(o, o + NA)];
      for (let a = 0; a < NA; a++) {
        for (let k = 1; !this.r[o + a] && k <= NA / 2; k++) this.r[o + a] = Math.max(plein[(a + k) % NA], plein[(a - k + NA) % NA]);
        if (!this.r[o + a] && i) this.r[o + a] = this.r[o - NA + a];
      }
    }
  }

  rayon(t, a) {
    const x = Math.min(NT - 1.001, Math.max(0, t * NT - 0.5));
    const y = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * NA - 0.5 + NA;
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const v = (p, q) => this.r[p * NA + (q % NA)];
    const [f, g] = [x - i, y - j];
    const coins = [v(i, j), v(i, j + 1), v(i + 1, j), v(i + 1, j + 1)];
    // entre la moyenne et le plus haut des voisins : sur une arête vive, le cheveu passe au-dessus, jamais dedans
    const r = ((coins[0] * (1 - g) + coins[1] * g) * (1 - f) + (coins[2] * (1 - g) + coins[3] * g) * f) * 0.45 + Math.max(...coins) * 0.55;
    // la dernière tranche s'effile jusqu'à la pointe
    return t > 1 - 0.5 / NT ? r * Math.max(0, (1.02 - t) / (0.02 + 0.5 / NT)) : r;
  }

  // point à la place t, à l'angle a, à h au-dessus de la peau
  point(t, a, h, out) {
    this.repere(t);
    const q = this.rayon(t, a) + h;
    return out.copy(this.C).addScaledVector(this.e1, Math.cos(a) * q).addScaledVector(this.e2, Math.sin(a) * q);
  }
}

// meches : [{ i : rang dans le fichier, courbe(t, C, T) }] ; g : la pièce { pos, idx, meche } dans le repère de la tête ;
// tete : centre du crâne ; r : tirage de 0 à 1. Rend { cheveux, duvet } : listes de { p : 4 points, n, guide, t, w }
export function semerModele(meches, g, tete, r, S = SEMIS) {
  const rang = new Map(meches.map((m, j) => [m.i, j]));
  const milieu = new THREE.Vector3();
  const sens = new THREE.Vector3();
  const peaux = meches.map((m) => {
    m.courbe(0.5, milieu, sens);
    return new Peau(m.courbe, milieu.clone().sub(tete).normalize());
  });
  const aires = new Float32Array(meches.length);
  const [A, B, D] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const p = new THREE.Vector3();
  for (let i = 0; i < g.idx.length; i += 3) {
    const [a, b, c] = [g.idx[i], g.idx[i + 1], g.idx[i + 2]];
    const j = rang.get(Math.round(g.meche[a * 2]));
    if (j === undefined) continue;
    A.fromArray(g.pos, a * 3);
    B.fromArray(g.pos, b * 3);
    D.fromArray(g.pos, c * 3);
    aires[j] += _d.subVectors(B, A).cross(_k.subVectors(D, A)).length() / 2;
    for (const [x, y] of GRILLE) {
      const z = 1 - x - y;
      p.set(0, 0, 0).addScaledVector(A, x).addScaledVector(B, y).addScaledVector(D, z);
      peaux[j].noter(p, Math.min(1, Math.max(0, x * g.meche[a * 2 + 1] + y * g.meche[b * 2 + 1] + z * g.meche[c * 2 + 1])));
    }
  }
  for (const q of peaux) q.fermer();
  const total = aires.reduce((a, b) => a + b, 0) || 1;
  const demi = ([a, b]) => a + (b - a) * r();

  const cheveux = [];
  const duvet = [];
  // angle autour de la mèche : surtout la face visible, tournée vers l'extérieur
  const angle = () => (r() < 0.8 ? (r() + r() - 1) * 2.1 : r() * Math.PI * 2);
  peaux.forEach((peau, j) => {
    const touffes = Array.from({ length: S.touffes }, angle);
    const planter = (fou) => {
      const a0 = angle();
      const vers = touffes[Math.floor(r() * touffes.length)];
      // plus court chemin vers la touffe
      const ecart = Math.atan2(Math.sin(vers - a0), Math.cos(vers - a0));
      const t0 = fou ? 0.05 + 0.7 * r() : r() < 0.35 ? 0.3 + 0.35 * r() : 0.02 + 0.22 * r();
      const t1 = fou ? Math.min(1.12, t0 + 0.3 + 0.4 * r()) : Math.max(t0 + 0.3, 1.03 - 0.3 * r() * r());
      const haut = fou ? 0.004 + 0.016 * r() * r() : r() < 0.07 ? 0.004 * r() : 0;
      const [ox, oy] = fou ? [(r() - 0.5) * 0.9, (r() - 0.5) * 0.007] : [(r() - 0.5) * 0.1, 0];
      const points = [];
      const n = new THREE.Vector3();
      for (let k = 0; k < 4; k++) {
        const s = k / 3;
        const a = a0 + ecart * (fou ? 0.2 : 0.55) * s + ox * Math.sin(s * 3.1);
        const q = peau.point(t0 + (t1 - t0) * s, a, S.leve * (0.6 + 0.8 * r()) + haut * s ** 1.5, new THREE.Vector3());
        q.addScaledVector(peau.e2, oy * Math.sin(s * 5));
        points.push(q);
        if (k === 1) n.copy(peau.e1).multiplyScalar(Math.cos(a)).addScaledVector(peau.e2, Math.sin(a));
      }
      n.addScaledVector(_d.subVectors(points[1], tete).normalize(), 0.45).normalize();
      return { p: points, n, guide: j, t: [t0, t1], w: demi(fou ? S.largeurDuvet : S.largeur) };
    };
    const part = aires[j] / total;
    for (let i = Math.round(S.cheveux * part); i > 0; i--) cheveux.push(planter(false));
    for (let i = Math.round(S.duvet * part); i > 0; i--) duvet.push(planter(true));
  });
  return { cheveux, duvet };
}
