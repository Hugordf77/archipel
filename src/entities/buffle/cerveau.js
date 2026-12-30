// Ce que décide le buffle : garder son camp, repérer le joueur, le jauger, choisir un coup, enchaîner ou s'arrêter,
// encaisser, changer de visage à mi-vie, mourir, revenir. Sans THREE ni monde : Buffle.js lui dit ce qu'il voit et exécute ce
// qu'il veut (vitesse, cap, geste). Les techniques sont dans gestes.js, la mémoire et le tirage dans combat/decision.js.
import { COMBOS, TECHNIQUES } from './gestes.js';
import { Habitudes, preparer, tirer } from '../combat/decision.js';

export const BUFFLE = {
  pv: 36, // un coup d'épée en retire 1 à 3 ; réglé au simulateur (tests/buffle-duel.test.js)
  posture: 12, // ce que les coups d'épée entament ; à bout, il s'effondre (rompu)
  postureRepos: 4, // s sans coup avant qu'elle ne remonte
  postureMonte: 0.5, // par s
  rompuDegats: 1.5, // × quand il est à genoux
  vue: 24, // m, devant lui
  entend: 9, // m, dans son dos
  coince: 1.6, // s : son coup au sol manque, le fer reste planté : on peut lui courir dessus (gameplay/moments.js)
  coinceDelai: 6, // s avant de se faire avoir de nouveau
  coinceLoin: 5.5, // m
  laisse: 46, // m du camp : il renonce
  perd: 40, // m : il ne te voit plus
  marche: 1.35, // m/s
  toise: 2.1, // il tourne autour de sa proie
  course: 9, // plus vite que toi (6) : lui tourner le dos ne sauve pas, il faut sortir de son territoire
  charge: 16,
  chargeDuree: 1.15, // s
  chargeRayon: 1.15, // m autour de lui
  chargeCoup: { degats: 4, vol: 9.5, envol: 7, lourd: true, garde: 'ecrase' },
  // durée de l'élan, du coup et du retour, par phase, rapportée aux fiches (gestes.js). L'élan se ramasse, puis le fer part d'un
  // bloc : c'est l'écart entre les deux qui pèse. Les coups lourds gardent un élan plus long, on les voit venir et on les craint
  // Entre deux coups d'une série, presque rien (lie) : c'est l'élan trop court qui rendrait un coup injuste, pas l'enchaînement
  elan: [0.77, 0.67],
  elanLourd: [0.88, 0.78],
  fer: [0.62, 0.55],
  // un salto ne se presse pas autant (plus court, il pèserait trop lourd en l'air), ni le séisme, ni la hache lancée
  elanSalto: [0.9, 0.8],
  elanLance: [0.8, 0.7],
  ferSalto: [0.72, 0.64],
  rend: [0.74, 0.62],
  elanMin: [0.46, 0.38], // s : jamais moins, pour un coup qui ouvre, pour un coup enchaîné
  tour: 4.4, // rad/s
  tourVise: 4.2, // pendant l'élan d'un coup : esquiver trop tôt ne suffit pas
  tourCharge: 0.55,
  lie: [0.4, 0.28], // un coup en appelle un autre : temps mort entre deux coups d'une série
  // il ne s'arrête que vidé, brisé ou sonné : ce sont tes ouvertures, tu les as gagnées. Le reste du temps, il est sur toi
  repit: [[0, 0.14], [0, 0.06]], // s entre deux séquences, par phase
  repos: 0.12, // s avant de repartir quand il a repris son souffle
  releve: 0.1, // s laissées à un joueur qui vient de se relever ; l'élan du coup (elanMin) fait le reste
  reprend: [0.8, 1], // chance de couper le retour d'un coup pour en ouvrir un autre, quand aucune suite ne convient
  suite: [0.98, 1], // chance d'enchaîner une première fois, par phase…
  suiteBaisse: [0.94, 0.97], // … multipliée par ceci à chaque coup de plus
  // combos composés (gestes.js, COMBOS) : chance d'en jouer un quand son premier coup part, par phase. Chaque coup presse un peu plus
  // que le précédent ; le dernier est retenu, pour qui esquive en rythme sans regarder
  combo: [0.75, 0.9],
  comboSouffle: 45, // il n'en commence pas un à bout de souffle…
  comboCoute: 0.6, // … et ses coups, liés, le fatiguent moins
  presse: 0.95, // × l'élan, à chaque coup du combo
  chute: [0.12, 0.22], // s : le dernier élan retenu
  relance: [0, 0.4], // le combo fini, il va au bout de son geste, c'est ton tour ; en colère, il repart parfois
  longueur: [9, 13], // … et nombre de coups au plus
  retard: [0.2, 0.32], // part des coups retenus, par phase ; monte si le joueur esquive trop tôt…
  retardMax: 0.45, // … jamais au-delà
  prise: 0.4, // chance de tenter la prise au milieu d'une série, quand il le peut
  envie: 7, // × au plus, pour la prise et le séisme qui se font attendre
  retient: [0.26, 0.42], // s : durée d'un élan retenu
  feinte: [0.16, 0.28],
  souffleMax: 100,
  souffleCoute: [1, 0.75], // × le souffle que coûte chaque coup : une longue série le vide, et c'est alors ton tour
  souffleRend: 15, // par s, hors d'un geste
  patience: 10, // s sans pouvoir l'atteindre (à terre, dans l'eau, perché) avant de renoncer
  revient: 75, // s après sa mort
};
// dégâts et usure de la posture de chaque coup d'épée : diagonal, latéral, inverse, ample, sauté
export const DEGATS_EPEE = [1, 1, 1, 2, 3];
export const USURE_EPEE = [1, 1, 1.2, 2, 3];
const borne = (v, a, b) => Math.min(b, Math.max(a, v));
export const ecartAngle = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const SOUFFRE = new Set(['chancelle', 'rompu', 'essouffle', 'flechit', 'flechitG', 'flechitD', 'chevauche', 'bloque', 'fracas']); // il subit, ou il tient sa proie
const PLACE = new Set(['recul', 'ecart', 'rebours', 'roue', 'voltige']); // il se replace, sans frapper
const BONDS = new Set(['bond', 'salto', 'vrillon', 'double', 'gratte']); // il franchit la distance
// il ne te laisse pas filer : quand aucune suite n'est à portée, il franchit la distance
const POURSUITE = [{ nom: 'estoc', poids: 7 }, { nom: 'tornade', poids: 7 }, { nom: 'lamefeu', poids: 5 }, { nom: 'vrillon', poids: 7 }, { nom: 'sillon', poids: 8 }, { nom: 'papillon', poids: 6 }, { nom: 'bond', poids: 4 }, { nom: 'salto', poids: 4 }, { nom: 'double', poids: 9, phase: 2 }];
const HORS = new Set(['cri', 'rage', ...SOUFFRE]);

export class Cerveau {
  constructor({ x, z, rayon = 9, hasard = Math.random } = {}) {
    this.camp = { x, z, rayon };
    this.hasard = hasard;
    this.habitudes = new Habitudes();
    this.delais = {};
    this.schema = []; // coups de la séquence en cours
    this.combo = null; // combo composé en cours : { liste, i }
    this.ordre = { v: 0, dir: 0, cap: 0, tour: 0, faits: [] };
    this._l = [];
    this.renaitre();
  }

  renaitre() {
    this.etat = 'garde'; // garde, combat, geste, charge, retour, mort
    this.soigner();
    this.geste = null; // coup en cours (combat/decision.js, preparer)
    this.repit = 0;
    this.pause = 2;
    this.but = null;
    this.mortT = 0;
    this.sensTour = 1;
    this.allureT = 0;
    this.lent = false; // il vient à pas comptés, la hache au sol
    this.fier = false;
    this.attente = 0;
    this.schema.length = 0;
    this.dernier = null; // séquence précédente
    this.habitudes.oublier();
  }

  soigner() {
    this.pv = BUFFLE.pv;
    this.phase = 1;
    this.posture = BUFFLE.posture;
    this.postureT = 0;
    this.souffle = BUFFLE.souffleMax;
    this.retenu = false; // le coup d'avant était retenu
    for (const n in TECHNIQUES) this.delais[n] = 0;
    this.rue = true; // sa première attaque, sitôt le cri poussé : il se jette sur sa proie
    this.delais.empoigne = 12;
    this.sansTir = 4; // s depuis qu'il n'a rien lancé
    this.sansGrand = 0; // s depuis sa dernière prise ou son dernier séisme
  }

  get enCombat() {
    return this.etat === 'combat' || this.etat === 'geste' || this.etat === 'charge';
  }

  // 0 frais à 1 épuisé : souffle court, épaules basses
  get fatigue() {
    return 1 - this.souffle / BUFFLE.souffleMax;
  }

  entre([a, b]) {
    return a + (b - a) * this.hasard();
  }

  lancer(nom, faits, options) {
    const T = TECHNIQUES[nom];
    this.etat = 'geste';
    this.geste = preparer(nom, T, this.tempo(nom, T, options));
    this.souffle = Math.max(0, this.souffle - (T.souffle || 0) * BUFFLE.souffleCoute[this.phase - 1] * (this.combo ? BUFFLE.comboCoute : 1));
    this.delais[T.alias || nom] = T.delai || 0;
    if (T.miroir) this.delais[nom] = T.delai;
    if (T.tirs) this.sansTir = 0;
    if (T.grand) this.sansGrand = 0;
    if (T.actif) this.schema.push(nom);
    faits.push(nom === 'cri' || SOUFFRE.has(nom) || nom === 'rage' || PLACE.has(nom) ? nom : T.signe ? 'signe' : 'arme');
  }

  // le temps d'une technique : la fiche, pressée selon la phase ; ce qu'il subit garde sa durée, c'est l'ouverture du joueur
  tempo(nom, T, { vite = 1, retard = 0 } = {}) {
    const B = BUFFLE;
    const f = this.phase - 1;
    const o = (this._tempo ||= {});
    o.retard = retard;
    o.vite = o.fer = o.rend = o.lie = 1;
    if (SOUFFRE.has(nom) || nom === 'rage') return o;
    o.rend = T.lance ? Math.max(0.8, B.rend[f]) : B.rend[f]; // la hache qui revient garde son vol
    o.lie = B.lie[f];
    if (T.actif) {
      o.fer = (T.salto || T.onde || T.lance ? B.ferSalto : B.fer)[f];
      o.vite = Math.min(1, Math.max(B.elanMin[this.schema.length ? 1 : 0] / T.actif[0], vite * (T.lance ? B.elanLance : T.salto ? B.elanSalto : T.lourd ? B.elanLourd : B.elan)[f]));
    }
    return o;
  }

  // coup reçu ; cote : la lame l'emporte vers sa gauche (+) ou sa droite. Rend 'mort', 'rompu', 'rage', 'flechit' (il est ébranlé),
  // 'tient' (il ne bronche pas) ou 'touche' ; null s'il est déjà à terre
  // il subit un exploit du joueur (gameplay/moments.js)
  subir(nom) {
    if (this.etat === 'mort') return;
    this.finir();
    this.lancer(nom, []);
  }

  recevoir(coup, faits = [], cote = 1, fort = 1) {
    if (this.etat === 'mort') return null;
    const nom = this.geste?.nom;
    const rompu = nom === 'rompu';
    // pendant qu'il se transforme, les coups glissent sur lui
    let n = (DEGATS_EPEE[coup - 1] ?? 1) * fort * (rompu ? BUFFLE.rompuDegats : nom === 'rage' ? 0.34 : 1);
    const mi = BUFFLE.pv / 2;
    // la mi-vie se voit toujours : aucun coup ne la saute
    const bascule = this.phase === 1 && this.pv - n <= mi;
    if (bascule) n = this.pv - mi;
    this.pv = Math.max(0, this.pv - n);
    // le dernier coup se gagne : leurs lames se bloquent d'abord
    if (!this.pv && this.sursis) {
      this.pv = 0.5;
      this.sursis = false;
      this.subir('bloque');
      return 'croise';
    }
    if (!this.pv) {
      this.etat = 'mort';
      this.mortT = 0;
      this.geste = null;
      faits.push('mort');
      return 'mort';
    }
    if (this.etat === 'garde' || this.etat === 'retour') this.etat = 'combat';
    if (bascule) {
      this.phase = 2;
      this.posture = BUFFLE.posture;
      this.souffle = BUFFLE.souffleMax;
      this.lancer('rage', faits);
      this.rue = true;
      return 'rage';
    }
    // frappé entre deux coups, il ne reste pas planté là : il recule ou réplique
    if (this.etat === 'combat') {
      this.repit = Math.min(this.repit, 0.22);
      this.pique = 1.2;
    }
    const tenace = this.etat === 'charge' || !!TECHNIQUES[nom]?.tenace;
    if (!rompu && nom !== 'rage') {
      this.posture -= (USURE_EPEE[coup - 1] ?? 1) * (tenace ? 0.8 : 1);
      this.postureT = BUFFLE.postureRepos;
      if (this.posture <= 0 && this.etat !== 'charge') {
        this.posture = BUFFLE.posture;
        this.lancer('rompu', faits);
        return 'rompu';
      }
      // un coup fort, reçu entre deux des siens, l'ébranle : bref, et pas deux fois de suite. Il ne coupe jamais une attaque
      const g = this.geste;
      const libre = this.etat === 'combat' || (this.etat === 'geste' && !!g?.G.actif && !g.G.lance && g.t > Math.max(g.actif[1], g.a ?? 0));
      if (coup >= 4 && libre && !(this.delais.flechit > 0)) {
        this.finir();
        this.lancer(coup === 5 ? 'flechit' : cote > 0 ? 'flechitG' : 'flechitD', faits);
        return 'flechit';
      }
    }
    return tenace && coup < 5 ? 'tient' : 'touche';
  }

  // poids d'une technique dans la situation présente ; 0 : impossible
  peser(nom, vu, base) {
    const T = TECHNIQUES[nom];
    const H = this.habitudes;
    if (!(base > 0) || (T.phase || 1) > this.phase || this.delais[T.alias || nom] > 0) return 0;
    if (vu.d < T.portee[0] || vu.d > T.portee[1]) return 0;
    if ((T.passe && !vu.derriere) || (T.plante && !vu.large)) return 0;
    const a = Math.abs(vu.ang);
    if (T.dos ? a < T.dos : a > (T.cote ?? 0.6)) return 0;
    let k = base;
    // il tient sa garde : il faut passer au travers
    if (H.garde > 0.6) k *= T.garde === 'ecrase' ? 2.6 : T.garde === 'ignore' ? 4 : 0.7;
    // il fuit : on le rattrape
    if (H.fuite > 0.6) k *= BONDS.has(nom) || T.tirs ? 2.4 : 1;
    // il varie : plus il est resté au contact, plus il a envie de se dégager d'un salto pour frapper de loin
    if (T.tirs) k *= 1 + Math.min(2.5, this.sansTir / 8);
    // ses grands coups n'ouvrent que des séquences, et elles sont longues : l'envie monte, sinon on ne les verrait jamais
    if (T.grand) k *= 1 + Math.min(BUFFLE.envie, this.sansGrand / 3);
    if (nom === 'rebours') k *= 0.5 + Math.min(4, this.sansTir / 5);
    // il se colle et frappe : du court
    if (vu.d < 2.2 && (H.etat === 'frappe' || this.pique > 0)) k *= T.portee[1] < 2.5 ? 1.8 : 0.8;
    if (this.rue && (BONDS.has(nom) || nom === 'sillon')) k *= 6;
    if (H.etat === 'air' && T.onde) k = 0;
    // la lame n'aime pas être collée à sa proie
    if (T.par === 'lame' && vu.d < 1.7 && !T.dos) k *= 0.7;
    return k;
  }

  // choisit et lance l'ouverture d'une séquence ; faux si rien ne convient d'ici
  ouvrir(vu, faits) {
    const L = this._l;
    L.length = 0;
    for (const nom in TECHNIQUES) {
      // jamais deux séquences qui commencent pareil
      const d = this.dernier?.[0];
      if (d && (d === nom || TECHNIQUES[d].alias === nom)) continue;
      const poids = this.peser(nom, vu, TECHNIQUES[nom].poids);
      if (poids > 0) L.push({ nom, poids });
    }
    const c = tirer(L, this.hasard);
    if (!c) return false;
    this.schema.length = 0;
    this.rue = false;
    this.composer(c.nom);
    this.dosage(c.nom, vu, faits, 1);
    return true;
  }

  // ce coup ouvre-t-il un combo composé ? Jamais deux fois de suite le même
  composer(nom) {
    this.combo = null;
    const L = COMBOS.filter((c) => c.coups[0] === nom && (c.phase || 1) <= this.phase && c !== this.dernierCombo);
    // il lui faut de quoi le finir
    if (!L.length || this.souffle < BUFFLE.comboSouffle || this.hasard() >= BUFFLE.combo[this.phase - 1]) return;
    const c = L[Math.floor(this.hasard() * L.length)];
    this.combo = { liste: c.coups, i: 0 };
    this.dernierCombo = c;
  }

  // le coup suivant du combo, si la proie est encore où il faut ; sinon il l'abandonne et improvise
  poursuivre(vu, faits) {
    const c = this.combo;
    const nom = c?.liste[c.i + 1];
    const T = TECHNIQUES[nom];
    if (!T || (T.passe && !vu.derriere) || Math.abs(vu.ang) > 1.7 || vu.d < T.portee[0] - 0.8 || vu.d > T.portee[1] + 1) {
      this.combo = null;
      return false;
    }
    c.i++;
    const fin = c.i === c.liste.length - 1;
    const s = this.geste.G.suites?.find((q) => q.nom === nom);
    const retard = fin && T.tenu !== undefined ? this.entre(BUFFLE.chute) : 0;
    this.retenu = retard > 0;
    this.lancer(nom, faits, { vite: (s?.vite ?? 1) * (fin ? 1 : BUFFLE.presse ** c.i), retard });
    this.geste.finale = fin;
    return true;
  }

  // lance un coup, son élan retenu ou non
  dosage(nom, vu, faits, vite) {
    const B = BUFFLE;
    const T = TECHNIQUES[nom];
    if (T.miroir && vu.ang < 0) nom = T.miroir;
    let retard = 0;
    if (T.tenu !== undefined) {
      const chance = Math.min(B.retardMax, B.retard[this.phase - 1] + 0.32 * this.habitudes.tot);
      // jamais deux de suite
      if (!this.retenu && this.hasard() < chance) retard = this.entre(B.retient);
      this.retenu = retard > 0;
    }
    this.lancer(nom, faits, { vite, retard });
  }

  // assez près, au milieu d'une série : il lâche la hampe d'une main et tente la prise. Son signe et son élan restent entiers
  saisir(vu, faits) {
    const [a, b] = TECHNIQUES.empoigne.portee;
    if (this.delais.empoigne > 0 || vu.d < a || vu.d > b || Math.abs(vu.ang) > 0.6) return false;
    if (!this.geste.G.suites.some((s) => s.nom === 'empoigne') || this.hasard() >= BUFFLE.prise) return false;
    this.combo = null;
    this.lancer('empoigne', faits);
    return true;
  }

  // au point de suite : enchaîner, et sur quoi ? Faux : il s'arrête là
  suivre(vu, faits, liste, chance) {
    const g = this.geste;
    if (chance && liste === g.G.suites && (this.saisir(vu, faits) || this.poursuivre(vu, faits))) return true;
    if (this.hasard() >= chance) return false;
    const L = this._l;
    L.length = 0;
    for (const s of liste) {
      const T = TECHNIQUES[s.nom];
      if ((s.phase || 1) > this.phase || (s.pres && vu.d > s.pres) || (s.loin && vu.d < s.loin)) continue;
      if ((T.passe && !vu.derriere) || (T.plante && !vu.large) || ((T.tirs || T.grand) && this.delais[s.nom] > 0)) continue;
      const a = Math.abs(vu.ang);
      if (s.dos ? a < 1.5 : a > (s.nom === 'recharge' ? 4 : 1.7)) continue;
      if (vu.d < T.portee[0] - 0.6 || vu.d > T.portee[1] + 0.6) continue;
      let poids = s.poids * (T.tirs && g.nom === 'rebours' ? 1 + Math.min(3, this.sansTir / 6) : 1);
      if (this.habitudes.garde > 0.6 && T.garde === 'ecrase') poids *= 2;
      // la même suite que la dernière fois : rarement
      const i = this.schema.length;
      // et jamais deux coups en boucle
      if (this.schema[i - 2] === s.nom || this.schema[i - 4] === s.nom) poids *= 0.45;
      if (this.dernier && this.dernier[i] === s.nom && this.dernier[i - 1] === g.nom) poids *= 0.25;
      if (poids > 0) L.push({ nom: s.nom, poids, vite: s.vite });
    }
    const c = tirer(L, this.hasard);
    if (!c) return false;
    this.dosage(c.nom, vu, faits, c.vite ?? 1);
    if (liste === g.G.suites) this.composer(this.geste.nom); // en plein échange aussi, il peut partir sur un combo
    return true;
  }

  finir() {
    if (this.schema.length) this.dernier = this.schema.slice();
    this.schema.length = 0;
    this.combo = null;
  }

  /**
   * vu : { x, z, cap (lui), d, ang (écart de cap vers le joueur), dy, touchable, libre (rien entre eux), mur (il vient de
   *        buter), etat (du corps du joueur, combat/decision.js), recul (m/s dont il s'éloigne) }
   * rend { v, dir (sens du déplacement), cap (cap voulu), tour (rad/s), faits: [événements] }, réutilisé d'un appel à l'autre
   */
  penser(vu, dt) {
    const B = BUFFLE;
    const ordre = this.ordre;
    const faits = ordre.faits;
    faits.length = 0;
    ordre.v = 0;
    ordre.dir = ordre.cap = vu.cap;
    ordre.tour = B.tour;
    const vers = vu.cap + vu.ang;
    const camp = Math.hypot(vu.x - this.camp.x, vu.z - this.camp.z);
    const accessible = vu.touchable && Math.abs(vu.dy) < 3.5;
    const f = this.phase - 1;

    if (this.etat === 'mort') {
      this.mortT += dt;
      if (this.mortT > B.revient && vu.d > 45) {
        this.renaitre();
        faits.push('revient');
      }
      return ordre;
    }

    this.repit = Math.max(0, this.repit - dt);
    for (const n in this.delais) if (this.delais[n] > 0) this.delais[n] -= dt;
    this.postureT -= dt;
    if (this.enCombat) this.sansTir += dt;
    if (this.enCombat) this.sansGrand += dt;
    this.pique = Math.max(0, (this.pique || 0) - dt);
    if (this.postureT <= 0) this.posture = Math.min(B.posture, this.posture + B.postureMonte * dt);
    const g = this.geste;
    if (this.enCombat) this.habitudes.voir(dt, accessible ? vu.etat || 'libre' : 'terre', vu.recul || 0, g?.actif && g.t < g.actif[1] ? g.actif[0] - g.t : null);

    if (this.etat === 'geste') {
      const G = g.G;
      const avant = g.t;
      // coincé : le fer reste dans le sol, il tire dessus
      if (g.coince > 0 && g.t >= g.coinceA) g.coince -= dt;
      else g.t += dt;
      const t = g.t;
      const passe = (s) => s !== undefined && avant < s && t >= s;
      if (passe(g.siffle)) faits.push('siffle');
      if (passe(g.sol)) {
        faits.push('sol');
        // il frappait le sol de toutes ses forces et sa proie s'est dérobée : le fer reste coincé un instant (gameplay/moments.js)
        if (G.par === 'lame' && g.nom !== 'arrache' && !g.touche && vu.etat !== 'terre' && vu.d < B.coinceLoin && !(this.delais.coince > 0)) {
          this.delais.coince = B.coinceDelai;
          g.coince = B.coince;
          g.coinceA = Math.max(g.actif[1], g.sol) + 0.03;
        }
      }
      if (passe(g.onde)) faits.push('onde');
      // il ajuste sa visée pendant l'élan ; passé le point d'engagement, plus rien ne la corrige
      if (t < g.vise && !G.tour && !G.pirouette) {
        ordre.cap = G.arriere ? vers + Math.PI : vers;
        ordre.tour = B.tourVise;
      } else ordre.tour = 0;
      if (PLACE.has(g.nom) && !G.passe) {
        ordre.cap = vers;
        ordre.tour = B.tour;
      }
      // feinte : l'élan est retenu, un autre coup part à sa place
      if (passe(g.aFeinte) && accessible && !g.retard && this.schema.length === 1 && this.suivre(vu, faits, G.feintes, B.feinte[f])) {
        faits.push('feinte');
        this.schema.shift();
        this.composer(this.geste.nom); // un autre coup est parti : une autre phrase commence
        return ordre;
      }
      // l'avoir touché ne l'arrête pas : tant que sa proie tient debout, il continue
      if (passe(g.a) && accessible && G.suites) {
        const tenu = g.finale && this.hasard() >= B.relance[f];
        const chance = tenu || (!this.combo && this.schema.length >= B.longueur[f]) || this.souffle < 12 ? 0 : this.schema.length ? B.suite[f] * B.suiteBaisse[f] ** (this.schema.length - 1) : 0.85;
        if (this.suivre(vu, faits, G.suites, chance)) return ordre;
        if (chance && vu.d > 3 && G.actif && this.suivre(vu, faits, POURSUITE, chance)) return ordre;
        g.reprend = !tenu && this.hasard() < B.reprend[f];
        if (tenu) g.touche = false;
      }
      // rien ne suivait d'ici, ou sa proie était à terre : dès qu'une ouverture convient, il coupe son retour
      if (g.a !== undefined && t > g.a && G.actif && !G.lance && accessible && (g.reprend || g.touche) && vu.libre && this.souffle >= 30 && t > (g.quand ?? 0)) {
        g.quand = t + 0.08;
        const avant = this.schema.slice();
        const dernier = this.dernier;
        this.finir();
        if (this.ouvrir(vu, faits)) return ordre;
        this.dernier = dernier;
        this.schema.push(...avant);
      }
      if (t >= g.fin) {
        this.geste = null;
        this.etat = 'combat';
        if (g.nom === 'gratte' || g.nom === 'recharge') {
          this.etat = 'charge';
          this.chargeS = 0;
          this.chargeTouche = false;
          this.seconde = g.nom === 'recharge';
          faits.push('charge');
        } else if (g.nom === 'cri' || g.nom === 'rage') this.repit = 0;
        else if (PLACE.has(g.nom)) this.repit = 0;
        else if (G.actif && this.souffle < 30) {
          // un long enchaînement l'a vidé
          this.finir();
          this.lancer('essouffle', faits);
          this.souffle = 70;
        } else {
          this.finir();
          this.repit = HORS.has(g.nom) ? B.repos : this.entre(B.repit[f]);
        }
      }
      return ordre;
    }

    if (this.etat === 'charge') {
      this.chargeS += dt;
      ordre.v = B.charge;
      ordre.tour = B.tourCharge;
      // il ajuste à peine : un pas de côté suffit
      if (vu.d > 4 && Math.abs(vu.ang) < 1.2) ordre.cap = vers;
      ordre.dir = vu.cap;
      if (vu.mur) {
        this.finir();
        faits.push('mur');
        this.lancer('chancelle', faits);
      } else if (this.chargeS > B.chargeDuree || (this.chargeTouche && this.chargeS > 0.3) || camp > B.laisse || (Math.abs(vu.ang) > 1.7 && vu.d > 2)) {
        this.schema.push(this.seconde ? 'recharge' : 'gratte');
        this.lancer('derape', faits);
        // une seule seconde charge, et jamais après avoir touché
        if (this.seconde || this.chargeTouche) this.geste.a = undefined;
        faits.push('freine');
      }
      return ordre;
    }

    this.souffle = Math.min(B.souffleMax, this.souffle + B.souffleRend * dt);
    if (this.etat === 'combat') {
      // à terre : il attend que tu te relèves, et t'en laisse le temps
      this.attente = accessible ? 0 : this.attente + dt;
      if (!accessible) this.repit = Math.max(this.repit, B.releve);
      if (this.attente > B.patience || vu.d > B.perd || camp > B.laisse) {
        this.etat = 'retour';
        this.attente = 0;
        return ordre;
      }
      ordre.cap = vers;
      if (this.repit <= 0 && vu.libre && this.ouvrir(vu, faits)) return ordre;
      this.deplacer(vu, ordre, vers, accessible, dt);
      return ordre;
    }

    // garde et retour : il voit devant lui, il entend tout près
    if (accessible && camp < B.laisse - 6 && (vu.d < B.entend || (vu.d < B.vue && Math.abs(vu.ang) < 1.25 && vu.libre))) {
      this.lancer('cri', faits);
      this.sensTour = this.hasard() < 0.5 ? 1 : -1;
      return ordre;
    }
    if (this.etat === 'retour') {
      if (camp < this.camp.rayon * 0.6) {
        this.etat = 'garde';
        this.soigner(); // il a repris son souffle
        this.but = null;
      } else {
        ordre.cap = ordre.dir = Math.atan2(this.camp.x - vu.x, this.camp.z - vu.z);
        if (vu.mur) ordre.dir += this.sensTour * 1.2;
        ordre.v = camp > 14 ? 3.2 : B.marche;
      }
      return ordre;
    }
    return this.flaner(vu, ordre, dt);
  }

  // entre deux séquences : il tourne, avance à pas comptés, cède du terrain, change de rythme
  deplacer(vu, ordre, vers, accessible, dt) {
    const B = BUFFLE;
    this.allureT -= dt;
    // de loin, ou face à un joueur à terre, il ne se protège pas : la hache traîne derrière lui
    this.fier = !accessible || vu.d > 3.4;
    if (this.allureT <= 0) {
      this.allureT = 0.9 + this.hasard() * 1.6;
      this.lent = this.hasard() < 0.45;
      if (this.hasard() < 0.4) this.sensTour *= -1;
    }
    if (vu.mur) this.sensTour *= -1;
    if (!accessible) {
      // un joueur à terre a de la place pour se relever
      // il fond sur toi, puis te tourne autour, à portée : debout, tu l'as déjà sur toi
      const loin = borne((3.1 - vu.d) * 1.2, -1, 1);
      ordre.dir = vu.d > 4.4 ? vers : vers + this.sensTour * (Math.PI / 2 + loin);
      ordre.v = this.attente > 5 ? (vu.d < 3.6 ? 0 : 0.8) : vu.d > 7 ? B.course : vu.d > 4.4 ? 5 : B.toise;
      return;
    }
    if (this.repit > 0 && vu.d < 6) {
      const loin = borne((4.2 - vu.d) * 1.1, -1, 1);
      ordre.dir = vers + this.sensTour * (Math.PI / 2 + loin * 0.9);
      ordre.v = this.lent ? 0.9 : B.toise;
      return;
    }
    ordre.dir = vers;
    ordre.v = vu.d > 8 ? B.course : vu.d > 4.6 ? 7.6 : vu.d > 2.4 ? 5 : 0;
  }

  // seul dans son camp
  flaner(vu, ordre, dt) {
    if (this.pause > 0) {
      this.pause -= dt;
      return ordre;
    }
    if (!this.but || vu.mur) {
      const a = this.hasard() * Math.PI * 2;
      const r = Math.sqrt(this.hasard()) * this.camp.rayon;
      this.but = { x: this.camp.x + Math.sin(a) * r, z: this.camp.z + Math.cos(a) * r };
    }
    const bx = this.but.x - vu.x;
    const bz = this.but.z - vu.z;
    if (Math.hypot(bx, bz) < 0.8) {
      this.but = null;
      this.pause = 2.5 + this.hasard() * 4;
      return ordre;
    }
    ordre.cap = Math.atan2(bx, bz);
    ordre.dir = vu.cap;
    ordre.tour = 1.6;
    ordre.v = Math.abs(ecartAngle(ordre.cap, vu.cap)) > 0.9 ? 0.25 : BUFFLE.marche;
    return ordre;
  }
}
