// Répliques de l'enfant face au golem : il parle tout haut, en japonais, sous-titré en français. Données et choix, sans
// DOM ni son (VoixEnfant.js les joue). Pour changer un texte : modifier TABLE, puis refaire les voix avec
// `node scripts/audio/voix-enfant.mjs` (qui écrit public/audio/voix/ et voixEnfant.json).
//
// Par événement : rang (une réplique de rang COUPE ou plus interrompt celle en cours), repos (s avant de redire quelque
// chose sur le même événement), lignes : id (nom du fichier), ja (affiché), dit (prononcé : katakana, ' après la syllabe
// accentuée (を s'écrit オ), / entre les groupes, 、 pour une pause, _ devant une voyelle muette), jeu (façon de le dire : JEUX dans
// scripts/audio/voix-enfant.py), fr (sous-titre), humeur (expression du visage, VISAGES dans expressions.js).
export const TABLE = {
  // il aperçoit le golem
  decouverte: {
    rang: 1, repos: 180,
    lignes: [
      { id: 'decouverte1', ja: 'うわぁ…でっかい！', dit: "ウ'ワア、デッカ'イ", jeu: 'emerveille', fr: 'Waouh… qu’il est gros !', humeur: 'surpris' },
      { id: 'decouverte2', ja: 'すっごく大きい…！山みたいだ。', dit: "スッゴ'ク/オオキ'イ、ヤマ'ミタイダ", jeu: 'emerveille', fr: 'Il est énorme… on dirait une montagne.', humeur: 'surpris' },
      { id: 'decouverte3', ja: 'な、なにあれ…！大きすぎるよ。', dit: "ナ'、ナ'ニアレ、オオキスギ'ルヨ", jeu: 'emerveille', fr: 'C’est… c’est quoi, ça ? Il est bien trop grand !', humeur: 'surpris' },
    ],
  },
  // il reste près de lui sans savoir quoi faire
  hesitation: {
    rang: 0, repos: 50,
    lignes: [
      { id: 'hesitation1', ja: 'どうしよう…。どうやって倒すの？', dit: "ド'オシヨオ、ド'オヤッテ/タオ'スノ？", jeu: 'doute', fr: 'Comment je vais faire… ? Comment on le bat ?', humeur: 'pensif' },
      { id: 'hesitation2', ja: 'ぼくひとりで、大丈夫かな…。', dit: "ボ'ク/_ヒト'リデ、ダイジョ'オブカナ", jeu: 'doute', fr: 'Tout seul… est-ce que je vais y arriver ?', humeur: 'moue' },
      { id: 'hesitation3', ja: 'うーん、どこを狙えばいいんだろう。', dit: "ウウ'ン、ド'コオ/ネラエ'バ/イ'インダロオ", jeu: 'doute', fr: 'Hmm… il faut viser où ?', humeur: 'pensif' },
    ],
  },
  // le golem arme son bras : il reste un peu plus d'une seconde
  arme: {
    rang: 2, repos: 14, urgent: true,
    lignes: [
      { id: 'arme1', ja: '来るっ！来るよ！', dit: "ク'ルッ/ク'ルヨ", jeu: 'alerte', fr: 'Il attaque !', humeur: 'surpris' },
      { id: 'arme2', ja: '危ないっ！', dit: "アブナ'イッ", jeu: 'alerte', fr: 'Attention !', humeur: 'surpris' },
      { id: 'arme3', ja: 'よけなきゃ！', dit: "ヨケ'ナキャ", jeu: 'alerte', fr: 'Il faut que j’esquive !', humeur: 'effort' },
    ],
  },
  // le bras est passé à côté
  esquive: {
    rang: 2, repos: 8,
    lignes: [
      { id: 'esquive1', ja: 'ふぅ…危なかった。', dit: "フ'ウ、アブナ'カッタ", jeu: 'doute', fr: 'Ouf… c’était moins une.', humeur: 'essouffle' },
      { id: 'esquive2', ja: 'へへっ、当たらないよ！', dit: "ヘ'ヘッ、アタラナ'イヨ", jeu: 'fier', fr: 'Héhé, raté !', humeur: 'content' },
      { id: 'esquive3', ja: 'よし、よけた！', dit: "ヨ'シ、ヨ'ケタ", jeu: 'fier', fr: 'Oui ! Je l’ai évité !', humeur: 'determine' },
    ],
  },
  // coup reçu : dit une fois retombé au sol
  touche: {
    rang: 3, repos: 0,
    lignes: [
      { id: 'touche1', ja: 'いったぁ…。なんて力だ…。', dit: "イッタ'ア、ナ'ンテ/チカラ'ダ", jeu: 'mal', fr: 'Aïe… quelle force…', humeur: 'essouffle' },
      { id: 'touche2', ja: 'いてて…。まだ、負けないぞ！', dit: "イテテ'、マ'ダ、マケナ'イゾ", jeu: 'ferme', fr: 'Aïe, aïe… je n’ai pas dit mon dernier mot !', humeur: 'agace' },
      { id: 'touche3', ja: 'うう…。強すぎるよ…。', dit: "ウ'ウ、ツヨスギ'ルヨ", jeu: 'mal', fr: 'Ouh là… il est trop fort…', humeur: 'essouffle' },
    ],
  },
  // l'épée heurte sa pierre : pour l'instant rien ne le blesse
  pierre: {
    rang: 1, repos: 20,
    lignes: [
      { id: 'pierre1', ja: 'かたっ！全然効かない…。', dit: "カ'タッ、ゼンゼン'/_キカナ'イ", jeu: 'ferme', fr: 'C’est dur ! Ça ne lui fait rien…', humeur: 'agace' },
      { id: 'pierre2', ja: 'うそ、傷ひとつ付いてない！', dit: "ウ'ソ、キズ'/_ヒト'ツ/ツ'イテナイ", jeu: 'ferme', fr: 'C’est pas vrai… pas une égratignure !', humeur: 'surpris' },
    ],
  },
  // pas encore déclenchés : le golem n'a pas de vie. Le jour où il en aura une : game.voixEnfant.dire('blesse') et dire('vaincu')
  blesse: {
    rang: 2, repos: 12,
    lignes: [
      { id: 'blesse1', ja: 'やった、効いてる！', dit: "ヤッタ'ア、キイテル'", jeu: 'fier', fr: 'Oui ! Ça marche !', humeur: 'determine' },
      { id: 'blesse2', ja: '今だ、もう一回！', dit: "イ'マダ、モオイ'ッカイ", jeu: 'ferme', fr: 'Maintenant, encore une fois !', humeur: 'determine' },
    ],
  },
  vaincu: {
    rang: 4, repos: 0,
    lignes: [
      { id: 'vaincu1', ja: 'やったぁ！倒したぞ！', dit: "ヤッタ'ア、タオ'_シタゾ", jeu: 'fier', fr: 'Youpi ! Je l’ai battu !', humeur: 'joie' },
      { id: 'vaincu2', ja: '勝った…。ほんとに、勝ったんだ！', dit: "カ'ッタ、ホントニ'、カ'ッタンダ", jeu: 'fier', fr: 'J’ai gagné… j’ai vraiment gagné !', humeur: 'joie' },
    ],
  },
};

export const SILENCE = 1.6; // s entre la fin d'une réplique et la suivante
const URGENT = 0.25; // s : la même attente pour un avertissement
export const COUPE = 3; // rang à partir duquel une réplique interrompt l'autre

// Choisit ce qu'il dit et quand : jamais deux répliques à la fois, un silence entre deux, jamais deux fois la même
// variante de suite. Le temps (s) est donné par l'appelant ; durees : { id: s }.
export class ChoixRepliques {
  constructor(durees = {}, { table = TABLE, hasard = Math.random } = {}) {
    this.durees = durees;
    this.table = table;
    this.hasard = hasard;
    this.enCours = null; // { evenement, rang, ligne, duree, debut, fin }
    this.finDerniere = -Infinity;
    this.dit = {}; // par événement : { t: fin de la dernière, id }
  }

  // la réplique en cours à l'instant t, ou null
  a(t) {
    if (this.enCours && t >= this.enCours.fin) {
      this.finDerniere = this.enCours.fin;
      this.enCours = null;
    }
    return this.enCours;
  }

  // demande une réplique ; rend celle qui commence, ou null s'il doit se taire
  demander(evenement, t) {
    const E = this.table[evenement];
    if (!E) return null;
    const la = this.a(t);
    if (la && !(E.rang >= COUPE && E.rang > la.rang)) return null;
    if (!la && E.rang < COUPE && t < this.finDerniere + (E.urgent ? URGENT : SILENCE)) return null;
    const avant = this.dit[evenement];
    if (avant && t < avant.t + E.repos) return null;
    const choix = E.lignes.length > 1 ? E.lignes.filter((l) => l.id !== avant?.id) : E.lignes;
    const ligne = choix[Math.min(choix.length - 1, Math.floor(this.hasard() * choix.length))];
    const duree = this.durees[ligne.id] ?? Math.max(0.8, ligne.ja.length * 0.16);
    this.enCours = { evenement, rang: E.rang, ligne, duree, debut: t, fin: t + duree };
    this.dit[evenement] = { t: t + duree, id: ligne.id };
    return this.enCours;
  }

  // il se tait tout de suite
  couper(t) {
    if (!this.a(t)) return;
    this.enCours = null;
    this.finDerniere = t;
  }
}
