// Après la porte enfoncée (demande de l'utilisateur, 24/12/2026 : « ça dure trop longtemps […] il faudrait detendre avec un mec qui dit
// "c'est qui ce garçon" et qu'il desamorce avec une blague ») : un blanc très court, un client pose la question, lâche sa blague, et
// toute la salle éclate de rire. C'est un grand-père jovial, bon vivant, la voix prise de la gorge (demandes du même jour). Module pur : le déroulé et les textes ; les gestes sont dans vie.js, les voix dans sons.js.
export const BLANC = 0.4; // s : le vrai silence, avant qu'il se racle la gorge et parle
export const SOUFFLE = 0.15; // s : entre la question et la blague, qui commence par son petit rire
export const RIRE = 0.9; // s : la salle rit déjà, encore tournée vers lui ; puis chacun reprend
export const QUESTION = { cle: 'question', texte: 'Eh ben ! C’est qui, ce garçon ?', dure: 2.1 };
// une par porte enfoncée, à tour de rôle
export const CHUTES = [
  { cle: 'chute1', texte: 'Ah, mon p’tit gars ! Au moins, t’as frappé avant d’entrer !', dure: 3.5 },
  { cle: 'chute2', texte: 'Eh, mon p’tit gars ! La porte, faut la pousser. Pas la tuer !', dure: 3.5 },
  { cle: 'chute3', texte: 'Allez, servez-y un lait, avant qu’il s’attaque aux murs !', dure: 2.7 },
];

export class Blague {
  // n : combien de portes déjà enfoncées ; durees : vraie longueur de chaque voix (s), par clé
  constructor(n = 0, durees = {}) {
    this.chute = CHUTES[n % CHUTES.length];
    const d = (r) => durees[r.cle] ?? r.dure;
    this.debut = BLANC;
    this.finQuestion = this.debut + d(QUESTION);
    this.debutChute = this.finQuestion + SOUFFLE;
    this.finChute = this.debutChute + d(this.chute);
    this.duree = this.finChute + RIRE;
    this.t = 0;
  }

  // la réplique en cours, ou null
  get replique() {
    if (this.t >= this.debut && this.t < this.finQuestion) return QUESTION;
    return this.t >= this.debutChute && this.t < this.finChute ? this.chute : null;
  }

  get raconte() {
    return this.t >= this.debutChute; // il se tourne vers la salle, la salle vers lui
  }

  get rire() {
    return this.t >= this.finChute;
  }

  get fini() {
    return this.t >= this.duree;
  }
}
