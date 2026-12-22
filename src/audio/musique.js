// Musique du jeu : six morceaux de Scott Buckley (CC-BY 4.0, public/audio/CREDITS.md), un choix par moment du jeu.
//   - lecture en flux (balise audio) : rien n'attend le téléchargement, et 30 minutes de musique ne remplissent pas la mémoire ;
//   - fondu enchaîné d'un moment à l'autre ; un morceau quitté reprend où il en était ;
//   - en fin de morceau, le suivant (ou le même) entre pendant que celui-ci s'éteint.
// La sortie est le canal « Musique » du moteur audio : volume, coupure du son et effacement sous la voix restent les siens.

// gain : ramène chaque morceau au même niveau, −14 LUFS
export const PISTES = {
  amberlight: { titre: 'Amberlight', gain: 1.27 },
  reawakening: { titre: 'Reawakening', gain: 1.05 },
  'adrift-among-infinite-stars': { titre: 'Adrift Among Infinite Stars', gain: 1.12 },
  'beautiful-oblivion': { titre: 'Beautiful Oblivion', gain: 1.05 },
  'bring-me-the-sky': { titre: 'Bring Me The Sky', gain: 1 },
  pathfinder: { titre: 'Pathfinder', gain: 1 },
};

// pistes jouées à tour de rôle ; patience : s avant de changer pour ce moment ; fondu : s
export const MOMENTS = {
  jour: { pistes: ['amberlight', 'reawakening'], patience: 4, fondu: 5 },
  nuit: { pistes: ['adrift-among-infinite-stars'], patience: 4, fondu: 6 },
  mer: { pistes: ['beautiful-oblivion'], patience: 3, fondu: 5 },
  vol: { pistes: ['bring-me-the-sky'], patience: 1, fondu: 3 },
  golem: { pistes: ['pathfinder'], patience: 0, fondu: 1.5 },
};

// le golem : on l'affronte s'il arme un coup ou si on l'approche à `entre` m ; c'est fini passé `sort` m.
// Sa ronde passe à 23 m du point de départ : y rester ne suffit pas
export const AFFRONTE = { entre: 17, sort: 40 };
const NUIT = { tombe: 0.6, leve: 0.4 }; // part de nuit, avec de la marge entre les deux
const CROISE = 6; // s : fondu d'un morceau au suivant, en fin de piste

// golem : distance au joueur à pied (m ; Infinity : absent, en bateau ou en vol) ; arme : il vient d'armer un coup
export function affronte(deja, { distance = Infinity, arme = false } = {}) {
  if (deja) return distance < AFFRONTE.sort;
  return distance < AFFRONTE.entre || (arme && distance < AFFRONTE.sort);
}

export function choisirMoment({ golem = false, vol = false, mer = false, night = 0 } = {}, actuel = null) {
  if (golem) return 'golem';
  if (vol) return 'vol';
  if (mer) return 'mer';
  return night > (actuel === 'nuit' ? NUIT.leve : NUIT.tombe) ? 'nuit' : 'jour';
}

const baliseAudio = (src) => {
  const a = new Audio();
  a.preload = 'auto';
  a.src = src;
  return a;
};

export class MusiqueJeu {
  // base : dossier des morceaux ; creer : fabrique de balises audio (remplacée dans les tests)
  constructor(ctx, sortie, { base = '/audio/musique/', creer = baliseAudio } = {}) {
    this.ctx = ctx;
    this.sortie = sortie;
    this.base = base;
    this.creer = creer;
    this.moment = null;
    this.envie = null; // moment qui se présente, et depuis combien de temps
    this.attente = 0;
    this.voix = null; // morceau entendu
    this.suivante = null; // morceau qui se charge ; il prend la place au premier son
    this.rang = {}; // moment → rang dans ses pistes
    this.places = {}; // piste → s où la reprendre
    this.absentes = new Set(); // fichiers illisibles
    this.bloquee = false; // le navigateur attend un geste
  }

  // aucun morceau lisible : le moteur passe à sa boîte à musique de secours
  get enPanne() {
    return this.absentes.size === Object.keys(PISTES).length;
  }

  // à chaque image ; info : voir choisirMoment ; entree : s de fondu du tout premier morceau
  update(dt, info, entree = 2) {
    const m = choisirMoment(info, this.moment);
    if (!this.moment) {
      this.aller(m, entree);
      return;
    }
    if (m === this.moment) {
      this.envie = null;
      return;
    }
    if (m !== this.envie) {
      this.envie = m;
      this.attente = 0;
    } else this.attente += dt;
    if (this.attente >= MOMENTS[m].patience) this.aller(m);
  }

  aller(moment, fondu = MOMENTS[moment].fondu) {
    this.moment = moment;
    this.envie = null;
    this.jouer(this.piste(), fondu);
  }

  // piste du moment, sans les fichiers illisibles ; à défaut, n'importe quelle autre
  piste() {
    const bonnes = (l) => l.filter((id) => !this.absentes.has(id));
    const l = bonnes(MOMENTS[this.moment].pistes);
    if (l.length) return l[(this.rang[this.moment] || 0) % l.length];
    return bonnes(Object.keys(PISTES))[0] || null;
  }

  jouer(id, fondu) {
    this.lacher(this.suivante);
    this.suivante = null;
    if (!id || (this.voix?.id === id && !this.voix.finit)) return;
    const { ctx } = this;
    const el = this.creer(`${this.base}${id}.m4a`);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const source = ctx.createMediaElementSource(el);
    source.connect(gain);
    gain.connect(this.sortie);
    const v = { id, el, gain, source, fondu, finit: false };
    if (this.places[id]) el.currentTime = this.places[id];
    el.ontimeupdate = () => {
      if (Number.isFinite(el.duration) && el.duration - el.currentTime < CROISE) this.enchainer(v);
    };
    el.onended = () => this.enchainer(v);
    el.onerror = () => this.rater(v);
    this.suivante = v;
    this.lancer(v);
  }

  lancer(v) {
    this.bloquee = false;
    v.el.play().then(
      () => this.entrer(v),
      (e) => {
        if (v.lachee) return;
        if (e?.name === 'NotAllowedError') this.bloquee = true; // reprendre() au prochain geste
        else this.rater(v);
      },
    );
  }

  // premier son : il monte pendant que l'ancien s'éteint
  entrer(v) {
    if (v !== this.suivante) return;
    const ancienne = this.voix;
    this.suivante = null;
    this.voix = v;
    this.mener(v, PISTES[v.id].gain, v.fondu);
    if (!ancienne) return;
    if (ancienne.finit) delete this.places[ancienne.id];
    else this.places[ancienne.id] = ancienne.el.currentTime;
    this.mener(ancienne, 0, v.fondu);
    setTimeout(() => this.lacher(ancienne), v.fondu * 1500);
  }

  // approche exponentielle : repart toujours du niveau présent, même au milieu d'un autre fondu
  mener(v, niveau, fondu) {
    const t = this.ctx.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setTargetAtTime(niveau, t, Math.max(0.01, fondu / 4));
  }

  enchainer(v) {
    if (v !== this.voix || v.finit) return;
    v.finit = true;
    delete this.places[v.id];
    // un autre moment est déjà en train d'entrer : il suffit
    if (this.suivante) return;
    if (MOMENTS[this.moment].pistes.includes(v.id)) this.rang[this.moment] = (this.rang[this.moment] || 0) + 1;
    this.jouer(this.piste(), CROISE);
  }

  rater(v) {
    if (v.lachee || this.absentes.has(v.id)) return;
    console.warn(`Musique « ${PISTES[v.id].titre} » indisponible.`, v.el.error || '');
    this.absentes.add(v.id);
    if (v === this.voix) this.voix = null;
    const etaitAttendue = v === this.suivante || !this.voix;
    if (v === this.suivante) this.suivante = null;
    this.lacher(v);
    if (etaitAttendue) this.jouer(this.piste(), v.fondu);
  }

  // à chaque geste du joueur : relance ce que le navigateur avait retenu
  reprendre() {
    if (this.bloquee && this.suivante) this.lancer(this.suivante);
  }

  // rend la balise et sa mémoire
  lacher(v) {
    if (!v || v.lachee) return;
    v.lachee = true;
    v.el.ontimeupdate = v.el.onended = v.el.onerror = null;
    v.el.pause();
    v.el.removeAttribute('src');
    v.el.load();
    v.source.disconnect();
    v.gain.disconnect();
  }
}
