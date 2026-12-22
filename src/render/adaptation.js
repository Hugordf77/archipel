// Résolution adaptative : décision seule, sans THREE (Pipeline.adapt l'applique). Une image trop lente fait baisser la
// résolution ; une cadence tenue la fait remonter. Jusqu'au 21/12/2026, elle ne remontait que sous 15,2 ms par image :
// un écran à 60 Hz n'affiche jamais plus vite que 16,7 ms, donc un seul ralentissement laissait l'image floue pour de bon.
// On compte la part d'images lentes, pas leur moyenne : un accroc isolé (carte d'ombre large, zone qui se charge) ne se
// corrige pas en floutant l'image.
export const IMAGE_LENTE = 20; // ms
export const LENT = 0.12; // part d'images lentes : au-dessus, la cadence n'est pas tenue
export const TENU = 0.05; // au-dessous, elle l'est
const FENETRE = 2.5; // s entre deux décisions
const ATTENTE = 5; // s de cadence tenue avant d'essayer plus net
const ATTENTE_MAX = 80;
const EPREUVE = 10; // s : un cran repris qui ne tient pas jusque-là est un essai manqué
const GEL = 60; // s sans baisser quand la résolution n'est pas ce qui ralentit

export class Adaptation {
  constructor() {
    this.reset();
  }

  reset() {
    this.t = 0;
    this.n = 0;
    this.lentes = 0;
    this.part = 0; // part d'images lentes et durée moyenne de la dernière fenêtre
    this.moy = 0;
    this.calme = 0;
    this.attente = ATTENTE;
    this.epreuve = 0;
    this.gel = 0;
    this.baisse = null; // dernière baisse : { echelle, moy } d'avant
  }

  // ms : durée de l'image ; alleger / renforcer : un cran d'herbe en moins ou en plus (vrai si fait). Rend l'échelle voulue
  image(ms, echelle, min, alleger, renforcer) {
    this.t += ms / 1000;
    this.n++;
    if (ms > IMAGE_LENTE) this.lentes++;
    if (this.t < FENETRE) return echelle;
    const dt = this.t;
    this.part = this.lentes / this.n;
    this.moy = (dt * 1000) / this.n;
    this.t = this.n = this.lentes = 0;
    this.gel = Math.max(0, this.gel - dt);
    if (this.part > LENT) {
      this.calme = 0;
      // cran repris trop tôt : on attendra deux fois plus longtemps avant le prochain essai
      if (this.epreuve > 0) this.attente = Math.min(ATTENTE_MAX, this.attente * 2);
      this.epreuve = 0;
      if (this.gel > 0 || alleger?.()) return echelle;
      // la baisse d'avant n'a rien fait gagner : le frein est ailleurs (processeur), autant rendre l'image nette
      const b = this.baisse;
      this.baisse = null;
      if (b && this.moy > b.moy * 0.97) {
        this.gel = GEL;
        return b.echelle;
      }
      if (echelle <= min) return echelle;
      this.baisse = { echelle, moy: this.moy };
      return Math.max(min, echelle - 0.1);
    }
    this.baisse = null;
    if (this.epreuve > 0) {
      this.epreuve -= dt;
      if (this.epreuve <= 0) this.attente = ATTENTE;
    }
    if (this.part > TENU) {
      this.calme = 0;
      return echelle;
    }
    this.calme += dt;
    if (this.calme < this.attente) return echelle;
    this.calme = 0;
    if (echelle < 1) {
      this.epreuve = EPREUVE;
      return Math.min(1, echelle + 0.1);
    }
    if (renforcer?.()) this.epreuve = EPREUVE;
    return echelle;
  }
}
