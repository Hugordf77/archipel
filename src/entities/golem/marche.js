// Marche du golem : une ronde fermée parcourue à pas lourds. Les pieds sont posés un par un et ne glissent jamais ; le
// corps passe au-dessus du pied d'appui, tombe un peu à chaque choc et se stabilise. Ici, le trajet, les pas et la
// place des pieds (monde) ; Golem.js en tire les angles des jambes. Déterministe : ni hasard, ni horloge.
import * as THREE from 'three';

// longueurs dans le repère du fichier (m, golem de 3,99 m ; × hauteur / 3,99 en jeu)
export const MARCHE = {
  pas: 1.15, // d'un pied à l'autre
  duree: 2.1, // s par pas : 2,5 m/s à 18 m de haut
  levee: 0.3, // hauteur du pied en l'air
  flexion: 0.17, // le bassin descend en marchant : genoux souples
  balance: 0.13, // le poids passe au-dessus du pied d'appui
  ecart: 1.6, // m (monde) : il attend si le joueur est à moins de cela de la place de son prochain pied
};
// chevilles au repos (repère du fichier) et demi-semelle
export const CHEVILLES = { D: [-0.633, 0.467, -0.1], G: [0.7, 0.467, -0.1] };
const SEMELLE = { x: 0.42, z: 0.6, dz: 0.15 };
const PENTE = 0.3; // rad : un pied ne se couche pas davantage

const HAUT = new THREE.Vector3(0, 1, 0);
const lisse = (t) => t * t * (3 - 2 * t);
const borne = (v, a, b) => Math.min(b, Math.max(a, v));

// trajet fermé passant par `points` [[x, z], …] : place et cap à l'abscisse s (m)
export class Ronde {
  constructor(points) {
    this.courbe = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
    this.courbe.arcLengthDivisions = 400;
    this.longueur = this.courbe.getLength();
    this._p = new THREE.Vector3();
    this._t = new THREE.Vector3();
  }

  en(s) {
    const u = (((s / this.longueur) % 1) + 1) % 1;
    this.courbe.getPointAt(u, this._p);
    this.courbe.getTangentAt(u, this._t);
    return { x: this._p.x, z: this._p.z, cap: Math.atan2(this._t.x, this._t.z) };
  }
}

// semelle posée à plat sur le relief : hauteur et orientation du pied de cap donné
export function poserPied(x, z, cap, k, sol) {
  const c = Math.cos(cap);
  const s = Math.sin(cap);
  const h = (lx, lz) => sol(x + (lx * c + lz * s) * k, z + (-lx * s + lz * c) * k);
  const av = h(0, SEMELLE.dz + SEMELLE.z);
  const ar = h(0, SEMELLE.dz - SEMELLE.z);
  const g = h(SEMELLE.x, SEMELLE.dz);
  const d = h(-SEMELLE.x, SEMELLE.dz);
  const m = h(0, SEMELLE.dz);
  if (![av, ar, g, d, m].every(Number.isFinite)) return null;
  const tang = borne(Math.atan2(ar - av, 2 * SEMELLE.z * k), -PENTE, PENTE);
  const roul = borne(Math.atan2(g - d, 2 * SEMELLE.x * k), -PENTE, PENTE);
  // un peu enfoncé : le talon ne flotte pas sur une bosse
  const y = Math.min(m, (av + ar + g + d) / 4) - 0.03 * k + SEMELLE.dz * k * Math.sin(tang);
  const q = new THREE.Quaternion().setFromAxisAngle(HAUT, cap).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tang, 0, roul, 'XZY')));
  return { x, y, z, cap, q };
}

export class Marche {
  // points : ronde ; k : échelle du golem ; sol(x, z) : hauteur, non finie si le relief n'est pas chargé
  // haltes : [{ part (0 à 1 de la ronde), duree (s) }]
  constructor({ points, haltes = [], k, sol, depart = 0 }) {
    this.ronde = new Ronde(points);
    this.k = k;
    this.sol = sol;
    this.pasM = MARCHE.pas * k;
    this.haltes = haltes.map((h) => ({ s: h.part * this.ronde.longueur, duree: h.duree }));
    this.s = depart; // abscisse du corps
    // il part d'une halte
    this.faite = this.haltes.find((h) => h.s === depart) || null;
    this.pause = this.faite ? this.faite.duree : 0;
    this.pas = null; // pas en cours : { cote, u, de, vers, corps: [de, vers], halte, lance }
    this.appui = 'G';
    this.pieds = { D: this.placeDe('D', depart), G: this.placeDe('G', depart) };
    this.pret = !!(this.pieds.D && this.pieds.G);
    this.allure = 0; // 0 debout, 1 en marche
    this.evenements = [];
  }

  // pied du côté donné quand le corps est à l'abscisse s
  placeDe(cote, s) {
    const p = this.ronde.en(s);
    const [cx, , cz] = CHEVILLES[cote];
    const c = Math.cos(p.cap);
    const si = Math.sin(p.cap);
    const f = poserPied(p.x + (cx * c + cz * si) * this.k, p.z + (-cx * si + cz * c) * this.k, p.cap, this.k, this.sol);
    return f && Object.assign(f, { s });
  }

  // chemin (m) de l'abscisse a à b, dans le sens de la marche
  ecart(a, b) {
    const L = this.ronde.longueur;
    return (((b - a) % L) + L) % L;
  }

  commencer(joueur) {
    const pose = this.pieds[this.appui];
    const cote = this.appui === 'D' ? 'G' : 'D';
    // une halte ne se refait qu'au tour suivant
    if (this.faite && this.ecart(this.faite.s, pose.s) > this.pasM * 1.5 && this.ecart(pose.s, this.faite.s) > this.pasM * 1.5) this.faite = null;
    const halte = this.haltes.find((h) => h !== this.faite && this.ecart(pose.s, h.s) < this.pasM);
    const vers = this.placeDe(cote, halte ? pose.s : pose.s + this.pasM);
    if (!vers) return false;
    if (joueur && Math.hypot(joueur.x - vers.x, joueur.z - vers.z) < 0.95 * this.k + MARCHE.ecart) return false;
    this.pas = { cote, u: 0, de: this.pieds[cote], vers, corps: [this.s, halte ? pose.s : pose.s + this.pasM / 2], halte, lance: Math.abs(this.s - pose.s) < 1e-6 };
    this.evenements.push({ type: 'leve', cote, x: this.pieds[cote].x, y: this.pieds[cote].y, z: this.pieds[cote].z });
    return true;
  }

  // avance de dt ; retenu : finit le pas en cours, n'en commence pas d'autre ; les chocs et les levées s'ajoutent à `evenements`, que l'appelant vide
  avancer(dt, joueur = null, retenu = false) {
    if (!this.pret) return;
    if (this.pause > 0) {
      this.pause -= dt;
    } else if (this.pas || (!retenu && this.commencer(joueur))) {
      const p = this.pas;
      p.u = Math.min(1, p.u + dt / MARCHE.duree);
      const { u } = p;
      // départ lancé, arrivée retenue ; entre les deux, le corps ralentit à chaque choc
      const e = p.halte ? 1 - (1 - u) ** 2 : p.lance ? u * u : u - (0.3 * Math.sin(2 * Math.PI * u)) / (2 * Math.PI);
      this.s = p.corps[0] + (p.corps[1] - p.corps[0]) * e;
      if (u >= 1) {
        this.pieds[p.cote] = p.vers;
        this.appui = p.cote;
        this.pas = null;
        this.evenements.push({ type: 'pas', cote: p.cote, x: p.vers.x, y: p.vers.y, z: p.vers.z });
        if (p.halte) {
          this.pause = p.halte.duree;
          this.faite = p.halte;
        }
      }
    }
    const marche = this.pause > 0 || (retenu && !this.pas) ? 0 : 1;
    this.allure += borne(marche - this.allure, -dt / 1.6, dt / 1.6);
  }

  // place d'un pied maintenant : { x, y, z, q, s, leve (0 à 1), plat (bascule, rad) }
  pied(cote) {
    const p = this.pas;
    if (!p || p.cote !== cote) return { ...this.pieds[cote], leve: 0, plat: 0 };
    // il s'arrache lentement, passe, puis retombe de tout son poids
    const v = borne((p.u - 0.1) / 0.9, 0, 1);
    const h = lisse(borne(v * 1.08, 0, 1));
    const leve = 6.75 * v * v * (1 - v);
    const a = p.de;
    const b = p.vers;
    const l = (m) => a[m] + (b[m] - a[m]) * h;
    return { x: l('x'), y: l('y') + leve * MARCHE.levee * this.k, z: l('z'), s: l('s'), q: a.q.clone().slerp(b.q, h), leve, plat: 0.17 * Math.sin(2 * Math.PI * v) };
  }

  corps() {
    return this.ronde.en(this.s);
  }
}
