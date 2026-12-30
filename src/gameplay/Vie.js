// Vie du joueur, en demi-cœurs (state.vie.pv, sur 2 × state.vie.coeurs).
// Seuls dégâts pour l'instant : les chutes lourdes, mesurées à la hauteur réelle de la chute (le moteur
// plafonne la vitesse à 22 m/s, atteinte dès 7,4 m : l'impact seul ne distingue pas 8 m de 30 m).
// Regain lent hors des coups ; à zéro, fondu de papier et retour au dernier sol sûr, vie pleine.
// Rien en mode Création (vol libre), à dos d'aigle, à bord, ni dans l'eau.

export const VIE = {
  coeurs: 5,
  chuteSure: 5, // m : en dessous, aucune perte
  parDemi: 2.5, // m de chute en plus par demi-cœur
  regainApres: 6, // s sans coup avant de regagner
  regainPas: 15, // s par demi-cœur regagné
  solSurPas: 1, // s entre deux relevés du dernier sol sûr
};

// douleur visible (0 à 1) : à vif après un coup, puis elle ne le quitte plus quand la vie est basse (locomotion/blesse.js)
export function douleur(pv, max, depuis) {
  const part = max > 0 ? pv / max : 1;
  const bas = Math.min(1, Math.max(0, (0.5 - part) / 0.4));
  const vif = depuis < 4 ? 0.8 * (1 - depuis / 4) : 0;
  return Math.max(bas, vif);
}

// Demi-cœurs perdus pour une chute de `hauteur` mètres
export function degatsChute(hauteur, T = VIE) {
  if (!(hauteur > T.chuteSure)) return 0;
  return 1 + Math.floor((hauteur - T.chuteSure) / T.parDemi);
}

// Vie lue d'une sauvegarde : bornée, pleine si absente ou illisible
export function vieValide(raw, T = VIE) {
  const coeurs = Number.isInteger(raw?.coeurs) && raw.coeurs >= 1 && raw.coeurs <= 20 ? raw.coeurs : T.coeurs;
  const max = coeurs * 2;
  const pv = Number.isFinite(raw?.pv) ? Math.max(0, Math.min(max, Math.round(raw.pv))) : max;
  // une partie quittée à zéro reprend vie pleine
  return { coeurs, pv: pv > 0 ? pv : max };
}

// états du moteur où le corps tient à quelque chose (la chute repart de là)
const ACCROCHE = new Set(['CLIMB', 'CLIMB_TOP', 'WALL_CLIMB', 'LEDGE', 'MANTLE', 'SWIM']);
// états où le joueur est posé, debout, sur un sol où l'on peut le ramener
const SOL = new Set(['IDLE', 'WALK', 'RUN', 'SPRINT', 'TURN', 'PIVOT', 'SKID']);

export class Vie {
  constructor(game) {
    this.game = game;
    game.state.vie = vieValide(game.state.vie);
    this.v = game.state.vie;
    this.envol = null; // y du départ d'un envol (revers du golem) : le coup a déjà coûté, la chute qui suit est gratuite
    this.sommet = null; // plus haut point de la chute en cours (y absolu)
    this.dernier = null; // position de l'image précédente (téléportations)
    this.depuisCoup = Infinity;
    this.regain = 0;
    this.solSur = null; // { x, y, z, facing }
    this.solT = 0;
    this.ko = false;
  }

  get max() {
    return this.v.coeurs * 2;
  }

  get pv() {
    return this.v.pv;
  }

  // la vie compte-t-elle en ce moment ? (aventure, à pied)
  get active() {
    const g = this.game;
    return !g.creation?.actif && !g.airRide?.riding && !g.sailing?.aboard && !g.titre?.actif;
  }

  // Événements de locomotion de l'image (appelé avant update, qui suit encore le sommet de la chute)
  evenement(e) {
    if (e.type !== 'land' && e.type !== 'faceplant') return;
    const haut = this.envol === null ? this.sommet : null;
    this.sommet = this.envol = null;
    if (!this.active || haut === null || !Number.isFinite(e.y)) return;
    const d = degatsChute(haut - e.y);
    if (d) this.blesser(d);
  }

  // coup qui projette le joueur depuis la hauteur y
  projete(y, n) {
    this.envol = y;
    this.blesser(n);
  }

  blesser(n) {
    if (this.ko || n <= 0) return;
    this.v.pv = Math.max(0, this.v.pv - n);
    this.depuisCoup = 0;
    this.regain = 0;
    this.game.ui?.coeurs?.regler(this.v.pv, this.max, -n);
    this.game.blessure?.(Math.min(1, 0.45 + 0.14 * n));
    this.game.markDirty?.();
    if (this.v.pv === 0) this.tomber();
  }

  soigner(n) {
    if (this.ko || n <= 0 || this.v.pv >= this.max) return;
    this.v.pv = Math.min(this.max, this.v.pv + n);
    this.game.ui?.coeurs?.regler(this.v.pv, this.max, n);
    this.game.markDirty?.();
  }

  // Vie à zéro : fondu, retour au dernier sol sûr (sinon sur place), vie pleine
  tomber() {
    const g = this.game;
    this.ko = true;
    g.fade?.classList.add('on');
    setTimeout(() => {
      const s = this.solSur;
      if (s) g.reposer?.(s.x, s.y, s.z, s.facing);
      this.v.pv = this.max;
      this.sommet = null;
      this.dernier = null;
      this.depuisCoup = Infinity;
      g.ui?.coeurs?.regler(this.v.pv, this.max, this.max);
      g.fade?.classList.remove('on');
      g.ui?.toast('Ouf ! Tu reprends tes esprits.', { icon: 'leaf', duration: 3000 });
      g.markDirty?.();
      this.ko = false;
    }, 650);
  }

  update(dt) {
    const g = this.game;
    const P = g.player;
    const L = P?.loco;
    if (!P || !L) return;
    const p = P.pos;
    // téléportation (plus de 25 m en une image) : la chute en cours ne compte plus
    const saut = this.dernier && Math.hypot(p.x - this.dernier.x, p.z - this.dernier.z) > 25;
    this.dernier = { x: p.x, z: p.z };
    // en l'air (ni accroché ni dans l'eau) : on suit le plus haut point atteint depuis le décollage
    if (!this.active || saut || L.grounded || ACCROCHE.has(L.state) || P.swimming) this.sommet = this.envol = null;
    else {
      // hauteur du moteur : même repère que l'événement d'atterrissage (la vue est lissée)
      const y = Number.isFinite(P.motor?.y) ? P.motor.y : p.y;
      this.sommet = this.sommet === null ? y : Math.max(this.sommet, y);
    }

    g.ui?.coeurs?.montrer(!g.creation?.actif);
    if (this.ko) return;
    // dernier sol sûr : à pied, posé, debout, hors de l'eau, pas sur un toit
    this.solT -= dt;
    if (this.solT <= 0 && this.active && L.grounded && !L.toit && !P.swimming && SOL.has(L.state)) {
      this.solT = VIE.solSurPas;
      this.solSur = { x: p.x, y: p.y, z: p.z, facing: P.facing };
    }
    // regain lent, après quelques secondes sans coup
    this.depuisCoup += dt;
    if (g.character) g.character.mal = this.active ? douleur(this.v.pv, this.max, this.depuisCoup) : 0;
    if (this.v.pv < this.max && this.depuisCoup > VIE.regainApres) {
      this.regain += dt;
      if (this.regain >= VIE.regainPas) {
        this.regain = 0;
        this.soigner(1);
      }
    } else this.regain = 0;
  }
}
