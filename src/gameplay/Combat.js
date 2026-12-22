// Épée du joueur dans le monde : arc de la lame image par image, traînée, herbe fauchée, cibles touchées, et ce que
// la lame heurte vraiment (contactLame.js) avec ses effets visibles (effetsCoup.js).
// Les gestes viennent du moteur (locomotion/motor.js) et des poses (locomotion/combatPose.js).
//
// Cibles : rien n'en crée encore (pas d'ennemis). Un futur système inscrit les siennes par `cibles.add({ x, y, z,
// r, h, onCoup })` ; chaque coup rend la liste de celles que la lame a traversées (`touches`, et onCoup si présent).
// Le joueur est intouchable quand `player.invincible` est vrai (fenêtre d'une esquive).
import * as THREE from 'three';
import { groundAt } from '../world/navigation.js';
import { arcLame, ciblesTouchees, reserveArc } from '../entities/locomotion/arcLame.js';
import { TraineeLame } from '../entities/character/traineeLame.js';
import { freezeMotor } from '../entities/locomotion/motor.js';
import { ContactLame } from './contactLame.js';
import { EffetsCoup, FORCE } from './effetsCoup.js';

const FAUCHE_HAUT = 1.35; // m au-dessus du sol : plus haut, la lame passe au-dessus de l'herbe
const FAUCHE_RAYON = 0.65; // m autour du bout de la lame (grille de coupe de 0,5 m)
const FAUCHE_PAS = 0.35; // m entre deux passages
const BUSTE = 0.85; // m : centre des arcs au-dessus des pieds

const segment = () => ({ base: [0, 0, 0], pointe: [0, 0, 0], centre: [0, 0, 0], ok: false });

// la lame frappe-t-elle à cet instant du geste ?
export function lameActive(L) {
  const T = L.tuning;
  if (!T) return false;
  if (L.state === 'SLASH' && L.coup) {
    const C = T.coups[L.coup - 1];
    return L.t >= C.elan && L.t <= C.elan + C.frappe + 0.035;
  }
  if (L.state === 'LEAP') return L.tti <= T.sautFrappe;
  return L.state === 'SLAM' && L.t <= 0.03;
}

export class Combat {
  constructor(game) {
    this.game = game;
    this.cibles = new Set();
    this.touches = []; // cibles touchées par le coup en cours
    this.trainee = new TraineeLame();
    this.contact = new ContactLame(game);
    this.effets = new EffetsCoup(game);
    this.arc = reserveArc();
    this.force = 1;
    this.onContact = (c) => {
      this.dernier = c; // dernier contact (tests, mise au point)
      this.effets.impact(c, this.force);
    };
    this.avant = segment();
    this.apres = segment();
    this.deja = new Set();
    this.geste = -1;
    this.active = false;
    this.fauche = [0, 0];
    this.herbe = 0;
    this._b = new THREE.Vector3();
    this._p = new THREE.Vector3();
  }

  // range l'épée sans attendre (vol, bateau…)
  ranger() {
    this.game.player.epeeT = 0;
    this.game.character.epee.ranger();
    this.trainee.vider();
    if (this.game.pipeline) this.game.pipeline.air = null;
    this.avant.ok = false;
  }

  update(dt) {
    const g = this.game;
    const p = g.player;
    const c = g.character;
    const pied = (p.mode === 'free' || p.mode === 'goto') && !g.airRide?.riding && !g.creation?.actif;
    if (!pied) {
      if (c.epee.sortie || this.avant.ok) this.ranger();
      this.effets.update(dt);
      return;
    }
    const L = p.loco;
    const S = this.apres;
    S.ok = c.epee.segment(this._b, this._p);
    if (S.ok) {
      this._b.toArray(S.base);
      this._p.toArray(S.pointe);
      S.centre[0] = p.pos.x;
      S.centre[1] = p.pos.y + BUSTE;
      S.centre[2] = p.pos.z;
    }
    if (L.coupId !== this.geste) {
      this.geste = L.coupId;
      this.deja.clear();
      this.touches.length = 0;
      this.fauche[0] = this.fauche[1] = Infinity;
      this.herbe = 0;
      this.contact.nouveau();
      this.force = FORCE[(L.state === 'SLASH' ? L.coup : 5) - 1] ?? 1;
    }
    const active = S.ok && lameActive(L);
    if (L.state === 'SLASH' || L.state === 'LEAP' || L.state === 'SLAM') this.contact.preparer(p.pos, active || this.active);
    if (!L.gel) {
      this.trainee.vieillir(dt);
      this.effets.update(dt);
    }
    // l'image où la frappe finit compte encore : la lame y a fait son dernier bout d'arc
    if ((active || this.active) && S.ok && this.avant.ok && !L.gel) {
      const arc = arcLame(this.avant, S, this.arc);
      this.trainee.ajouter(arc, dt);
      this.effets.souffle(arc, this.avant, dt, this.force);
      this.contact.chercherContacts(arc, this.avant, dt, this.onContact, L.state === 'SLAM');
      this.faucher(arc);
      this.toucher(arc, L);
    }
    this.active = active;
    this.trainee.dessiner(p.pos, g.pipeline, g.camera, 0.6 + 0.4 * this.force);
    this.apres = this.avant;
    this.avant = S;
  }

  // l'herbe tombe sous le bout de la lame, là où elle passe
  faucher(arc) {
    const H = this.game.islands?.herbe;
    if (!H) return;
    for (const s of arc) {
      const x = s.base[0] + (s.pointe[0] - s.base[0]) * 0.8;
      const z = s.base[2] + (s.pointe[2] - s.base[2]) * 0.8;
      if (Math.hypot(x - this.fauche[0], z - this.fauche[1]) < FAUCHE_PAS) continue;
      if (Math.min(s.base[1], s.pointe[1]) - groundAt(x, z).y > FAUCHE_HAUT) continue;
      this.fauche[0] = x;
      this.fauche[1] = z;
      const part = H.cut(x, z, FAUCHE_RAYON);
      this.game.petiteFaune?.effrayer(x, z, FAUCHE_RAYON + 1.2);
      // un seul bruissement par coup
      if (part > 0.15 && this.herbe === 0) this.game.audio?.grassCut?.(part);
      this.herbe = Math.max(this.herbe, part);
    }
  }

  toucher(arc, L) {
    if (!this.cibles.size) return;
    const liste = ciblesTouchees(arc, this.cibles, this.deja);
    if (!liste.length) return;
    this.touches.push(...liste);
    const info = { coup: L.state === 'SLASH' ? L.coup : 5 };
    for (const t of liste) t.cible.onCoup?.({ ...info, point: t.point });
    // le coup porte : arrêt sur image, petite secousse, vibration
    freezeMotor(this.game.player.motor);
    this.game.locoFx?.touche(liste[0].point, info.coup);
  }
}
