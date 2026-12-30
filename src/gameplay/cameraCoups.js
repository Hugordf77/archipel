// La caméra joue les coups : elle part à l'opposé de la lame, plonge dans l'herbe quand il s'accroupit, monte et retombe avec lui, le
// regarde filer entre les jambes du buffle, penche avec son salto. Elle vit en temps vrai : quand le choc fige les deux corps, elle glisse encore autour
// d'eux. Tout s'ajoute à la caméra du duel (CameraRig, `jeu`) sans toucher à l'angle qui sert de repère au stick. Un coup ennemi arrive :
// elle se calme, on doit le lire. « Caméra stable » la coupe.
import { figureDe } from '../entities/locomotion/figures.js';
import { coupN } from '../entities/locomotion/motor.js';

// lacet : tour autour du joueur (rad, + vers la droite de l'écran) ; haut : hauteur (rad) ; recul : part de la distance ; roulis (rad) ;
// champ (degrés) ; vif : raideur du ressort (1/s) ; vise : hauteur du regard (m)
const plan = (lacet, haut, recul, roulis, champ, vif, vise = 0) => ({ lacet, haut, recul, roulis, champ, vif, vise });
const REPOS = plan(0, 0, 0, 0, 0, 5);
export const CLES = ['lacet', 'haut', 'recul', 'roulis', 'champ', 'vise'];
// de près, elle se tient à son épaule, côté épée, et regarde plus bas : ni lui ni sa lame ne se perdent devant la masse du géant
export const EPAULE = { lacet: 0.34, vise: -0.3 };
const PRES = [3.6, 8]; // m : entière, puis nulle

// [armé, frappe] ; tient : s où elle reste après la frappe
export const PLANS = {
  1: { arme: plan(-0.06, 0, 0, 0.03, 1, 12), frappe: plan(0.2, -0.03, -0.15, -0.07, -1, 16), tient: 0.07 },
  2: { arme: plan(0.08, -0.02, 0, -0.03, 1, 12), frappe: plan(-0.36, -0.04, -0.2, 0.09, -1, 15), tient: 0.08 },
  // la lame remonte : la caméra tombe
  3: { arme: plan(-0.1, 0.06, -0.04, 0.04, 2, 13), frappe: plan(0.34, -0.09, -0.25, -0.12, -2, 16, -0.05), tient: 0.1 },
  // l'ample : couchée dans l'herbe, champ grand ouvert, puis elle le contourne d'un trait pendant que tout est figé
  4: { arme: plan(0.34, -0.13, -0.22, -0.1, 7, 15, -0.2), frappe: plan(-1.05, -0.08, -0.3, 0.16, 0, 12, -0.25), tient: 0.3 },
  // la remontée : du ras du sol au-dessus de l'épaule, avec la lame
  6: { arme: plan(0.1, -0.13, -0.24, 0.06, 6, 15, -0.35), frappe: plan(0.4, 0.04, -0.22, -0.11, 0, 13, -0.05), tient: 0.16 },
  // l'estoc : elle se retient, puis part comme si la lame la tirait
  7: { arme: plan(0.3, -0.02, 0.1, 0, -4, 13), frappe: plan(0.55, -0.08, -0.26, -0.07, 8, 18, -0.15), tient: 0.14 },
  leve: plan(0.12, -0.12, -0.1, 0, 5, 9), // il monte : vu d'en bas
  tombe: plan(-0.75, -0.13, -0.08, 0.08, 3, 8, 0.1), // au sommet, de profil : il se découpe sur le ciel…
  abat: plan(-0.6, -0.14, -0.24, -0.14, 7, 16, -0.35), // … puis elle s'écrase au sol avec la lame
  dessous: plan(0.85, -0.15, -0.3, 0.07, 6, 13, -0.75), // de côté, au ras du sol : il file entre les jambes du géant
  ressort: plan(0.45, -0.12, -0.24, -0.1, 5, 9, -0.45), // il pivote : elle balaie l'herbe
  elan: plan(-0.7, -0.11, -0.16, 0.04, 4, 12, -0.1), // le pied se lève vers son torse : elle passe de profil
  salto: plan(-1.0, -0.13, -0.04, 0, 4, 9, 0.1), // roulis : à part, avec le tour
  esquive: plan(0.12, -0.04, 0.03, 0.08, 2, 11), // côté : celui de l'esquive
  recule: plan(0, -0.05, 0.12, 0, 3, 10),
  course: plan(-0.95, -0.12, 0.05, 0.05, 5, 11, 0.1), // sur la hampe : de profil, il monte vers son visage
  toupie: plan(0.5, 0.1, 0.24, 0.04, 9, 9), // la hache fait deux mètres et demi : de la place, et d'un peu plus haut
};
const PENCHE = 0.26; // rad au milieu du salto

// ce que demande l'instant du geste (pur)
export function planDe(m, out = {}) {
  const T = m.T;
  const pose = (p, cote = 1) => {
    for (const k of CLES) out[k] = p[k];
    out.lacet *= cote;
    out.roulis *= cote;
    out.vif = p.vif;
    return out;
  };
  switch (m.state) {
    case 'SLASH': {
      const P = PLANS[m.coup];
      const C = coupN(T, m.coup);
      if (!P || !C) break;
      if (m.t < C.elan) return pose(P.arme);
      return pose(m.t < C.elan + C.frappe + P.tient ? P.frappe : REPOS);
    }
    case 'LEAP':
      return pose(m.vy > 1 ? PLANS.leve : PLANS.tombe);
    case 'SLAM':
      return pose(m.t < 0.34 ? PLANS.abat : REPOS);
    case 'PASSE':
      return pose(m.t < 0.52 * m.duree ? PLANS.dessous : PLANS.ressort);
    case 'APPUI': {
      if (m.t < T.appuiChoc) return pose(PLANS.elan);
      pose(PLANS.salto);
      const v = Math.min(1, (m.t - T.appuiChoc) / Math.max(0.1, m.duree - T.appuiChoc));
      out.roulis = PENCHE * Math.sin(Math.PI * v);
      return out;
    }
    case 'EXPLOIT':
      return pose(m.figure === 1 ? PLANS.toupie : m.figure ? REPOS : PLANS.course);
    case 'DODGE':
      pose(PLANS.esquive, m.cote || 1);
      // un salto : elle penche avec lui, du côté où il part
      if (figureDe('DODGE', m.figure).saut) out.roulis = (m.cote || 1) * PENCHE * 0.6 * Math.sin(Math.PI * Math.min(1, m.t / T.esquiveSalto.temps));
      return out;
    case 'FLIP':
      return pose(PLANS.recule);
  }
  return pose(REPOS);
}

// un coup de l'ennemi est-il sur le point de tomber ? g : son geste
export const menace = (g, avance = 0.5) => !!g?.actif && g.t <= g.actif[1] && g.actif[0] - g.t < avance;

// flamme dans les yeux du joueur : éteinte hors duel, elle monte avec les coups d'affilée et brûle au gros plan
export const flammeDesYeux = (pris, serie, portrait) => (portrait ? 1 : pris ? 0.25 + 0.09 * serie : 0);

export class CameraCoups {
  constructor() {
    this.x = Object.fromEntries(CLES.map((c) => [c, 0]));
    this.v = Object.fromEntries(CLES.map((c) => [c, 0]));
    this.but = {};
    this.k = 1; // part gardée quand l'ennemi va frapper
    this.serie = 0; // coups d'affilée : chacun l'emporte un peu plus loin
    this.id = -1;
    this.depuis = 9;
    this.nette = 1; // part du flou de mouvement gardée : les deux corps restent nets quand elle file
  }

  // dt : temps vrai (s) ; d : distance à l'ennemi (m) ; permis : face à l'ennemi verrouillé, caméra libre de bouger. Rend les écarts, ou null si tout est au repos
  update(dt, m, geste, permis = true, d = 0) {
    const { x, v, but } = this;
    this.depuis += dt;
    if (m.coupId !== this.id) {
      this.id = m.coupId;
      this.serie = this.depuis < 1.3 ? Math.min(5, this.serie + 1) : 0;
      this.depuis = 0;
    }
    planDe(m, but);
    // dessous ou en appui sur lui, rien ne peut l'atteindre : elle garde tout son élan
    const lire = menace(geste) && m.state !== 'PASSE' && m.state !== 'APPUI' && m.state !== 'EXPLOIT';
    this.k += ((lire ? 0.25 : 1) - this.k) * (1 - Math.exp(-(lire ? 14 : 5) * dt));
    const force = permis ? this.k * (1 + 0.06 * this.serie) : 0;
    const pres = permis ? Math.min(1, Math.max(0, (PRES[1] - d) / (PRES[1] - PRES[0]))) : 0;
    const w = permis ? but.vif : 6;
    const e = Math.exp(-w * dt);
    let bouge = 0;
    for (const c of CLES) {
      // seuls le tour et le penché grandissent avec la série : le reste colle déjà au plus près
      const b = but[c] * (c === 'lacet' || c === 'roulis' ? force : Math.min(1, force)) + (EPAULE[c] || 0) * pres;
      const q = x[c] - b;
      const a = v[c] + w * q;
      x[c] = b + (q + a * dt) * e;
      v[c] = (v[c] - w * a * dt) * e;
      bouge += Math.abs(x[c]);
    }
    this.nette = 1 / (1 + 0.8 * (Math.abs(v.lacet) + Math.abs(v.roulis)));
    return bouge > 1e-4 ? x : null;
  }
}
