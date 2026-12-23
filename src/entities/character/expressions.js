// Expressions du visage mobile du joueur (pur : ni Three.js ni DOM). Une expression n'est pas une image mais un réglage
// de muscles ; le visage passe de l'une à l'autre par ressorts, et vit même quand rien ne se passe : souffle, petits
// tremblements, gestes du quotidien (soupir, moue, sourcil levé…), jamais tout à fait symétriques.
// Longueurs en mètres affichés ; paires : [gauche, droite] (droite : x > 0).

// visage au repos
export const REPOS = {
  // sourcils : bouts intérieur et extérieur (m, vers le haut), bombé, froncement (0 à 1)
  inter: [0, 0], exter: [0, 0], arc: 0, fronce: 0,
  // lèvres : coins écartés, coins levés, avancée ; ouverture vers le haut et vers le bas ; demi-largeur (part) ; dents serrées
  large: 0, coin: [0.0006, 0.0006], avance: 0, haut: 0, bas: 0, demi: 1, dents: 0,
  // mâchoire, joues gonflées et levées, narines, rougeur
  machoire: 0, gonfle: 0, leve: 0, narine: 0, rouge: 0.78,
  // yeux : fermeture, froncement de la paupière, paupière du bas, clin, iris, taille, ligne des paupières closes, regard
  c: 0, pince: 0, pbas: 0, clin: [0, 0], iris: 1, taille: 1, y0: -0.008, k: -0.012, regard: [0, 0],
};
const E = (o) => ({ ...REPOS, ...o });
const deux = (v) => [v, v];
const RIRE = { y0: -0.012, k: 0.02, c: 1 };

// mêmes noms que EXPRESSIONS de face.js (le chibi et les habitants, peints), plus celles propres au visage mobile
export const VISAGES = {
  neutre: REPOS,
  clignement: E({ c: 1 }),
  joie: E({ ...RIRE, inter: deux(0.005), exter: deux(0.004), arc: 0.003, large: 0.006, coin: deux(0.007), haut: 0.003, bas: 0.0155, machoire: 0.7, leve: 1, rouge: 1 }),
  joieOuverte: E({ ...RIRE, inter: deux(0.006), exter: deux(0.005), arc: 0.004, large: 0.007, coin: deux(0.008), haut: 0.004, bas: 0.018, machoire: 0.95, leve: 1, rouge: 1 }),
  content: E({ inter: deux(0.002), exter: deux(0.002), arc: 0.002, large: 0.006, coin: deux(0.0065), leve: 0.75, pbas: 0.16, rouge: 0.92 }),
  concentre: E({ inter: deux(-0.0085), exter: deux(0.0025), fronce: 0.7, large: -0.003, coin: deux(-0.0012), demi: 0.92, narine: 0.25, c: 0.1, pince: 0.006 }),
  determine: E({ inter: [-0.01, -0.0085], exter: [0.0025, 0.005], fronce: 0.8, coin: [-0.0008, 0.0055], leve: 0.25, narine: 0.4, c: 0.1, pince: 0.007, pbas: 0.1 }),
  pensif: E({ inter: [-0.002, 0.0055], exter: [-0.001, 0.0075], arc: 0.001, fronce: 0.15, large: -0.005, coin: [0.0015, -0.002], avance: 0.0015, demi: 0.85, c: 0.03, regard: [0.007, 0.006] }),
  somnolent: E({ inter: deux(0.001), exter: deux(-0.0035), machoire: 0.15, haut: 0.0004, bas: 0.0028, demi: 0.6, coin: deux(-0.0012), c: 0.46, regard: [0, -0.004] }),
  endormi: E({ inter: deux(0), exter: deux(-0.002), machoire: 0.2, haut: 0.0006, bas: 0.0034, demi: 0.5, coin: deux(-0.0008), c: 1 }),
  surpris: E({ inter: deux(0.0095), exter: deux(0.007), arc: 0.004, machoire: 0.45, haut: 0.0035, bas: 0.0095, demi: 0.62, large: -0.009, avance: 0.002, iris: 0.8, taille: 1.05 }),
  baillement: E({ inter: deux(0.0085), exter: deux(-0.001), fronce: 0.25, machoire: 1, haut: 0.0065, bas: 0.02, demi: 0.78, large: -0.006, narine: 0.7, leve: 0.3, c: 1 }),
  effort: E({ inter: deux(-0.0115), exter: deux(0.004), fronce: 1, haut: 0.0032, bas: 0.0048, large: 0.006, coin: deux(-0.002), dents: 1, leve: 0.5, narine: 1, c: 0.3, pince: 0.007, pbas: 0.2, rouge: 0.95 }),
  effortSouffle: E({ inter: deux(-0.0065), exter: deux(0.001), fronce: 0.75, machoire: 0.3, haut: 0.0026, bas: 0.0065, demi: 0.55, large: -0.009, avance: 0.004, gonfle: 0.25, narine: 0.5, c: 0.28, pince: 0.005, pbas: 0.15, rouge: 0.95 }),
  // deux doigts entre les lèvres : elles se serrent autour, les joues se tendent, le souffle est poussé d'un coup
  siffle: E({ inter: deux(-0.0055), exter: deux(0.003), fronce: 0.55, machoire: 0.3, haut: 0.0034, bas: 0.0105, demi: 0.8, large: -0.002, avance: 0.003, gonfle: 1.4, narine: 0.6, c: 0.16, pince: 0.005, pbas: 0.16, rouge: 1 }),
  essouffle: E({ inter: deux(0.004), exter: deux(-0.002), fronce: 0.2, machoire: 0.5, haut: 0.003, bas: 0.0105, demi: 0.78, coin: deux(-0.002), narine: 0.7, c: 0.28, rouge: 1.1 }),
  // propres au visage mobile
  cri: E({ inter: deux(-0.0115), exter: deux(0.0065), fronce: 1, machoire: 1, haut: 0.0055, bas: 0.0205, demi: 0.95, large: 0.001, coin: deux(0.0015), leve: 0.7, narine: 1, c: 0.2, pince: 0.008, pbas: 0.22, rouge: 1 }),
  agace: E({ inter: [-0.0105, -0.0085], exter: deux(0.0035), fronce: 0.85, large: -0.004, coin: deux(-0.0028), demi: 0.9, narine: 0.6, c: 0.14, pince: 0.005 }),
  curieux: E({ inter: [-0.001, 0.007], exter: [0, 0.0085], arc: 0.002, coin: [0.0005, 0.0025], taille: 1.02 }),
  moue: E({ inter: deux(0.003), exter: deux(-0.0015), large: -0.011, avance: 0.0055, coin: deux(-0.0012), demi: 0.9, gonfle: 0.35, c: 0.06 }),
  joues: E({ inter: deux(0.004), exter: deux(0.002), large: -0.009, avance: 0.003, gonfle: 1, coin: deux(0), demi: 0.9 }),
  clin: E({ inter: [0.003, -0.002], exter: [0.004, -0.002], large: 0.004, coin: [0.003, 0.0075], leve: 0.5, clin: [0, 1], pbas: 0.1, rouge: 0.9 }),
  inspire: E({ inter: deux(0.0045), exter: deux(0.001), machoire: 0.12, haut: 0.0012, bas: 0.0035, demi: 0.62, large: -0.004, narine: 0.9, c: 0.06, regard: [0, 0.002] }),
  expire: E({ inter: deux(0.0045), exter: deux(-0.0035), machoire: 0.22, haut: 0.0022, bas: 0.0058, demi: 0.5, large: -0.009, avance: 0.004, gonfle: 0.4, coin: deux(-0.0015), c: 0.42, regard: [0, -0.005] }),
};

// Gestes du quotidien, au repos : suite de [durée, expression, force]. poitrine : le corps suit (0 à 1 à l'inspiration,
// négatif quand il se relâche) ; son : à jouer au début du geste.
export const GESTES_VIE = {
  soupir: { poids: 3, son: 'soupir', pas: [[0.95, 'inspire', 1, 1], [1.35, 'expire', 1, -0.8], [0.5, 'neutre', 1, -0.2]] },
  fronce: { poids: 3, pas: [[1.1, 'agace', 0.6], [0.3, 'neutre', 1]] },
  curieux: { poids: 3, pas: [[1.5, 'curieux', 1], [0.2, 'neutre', 1]] },
  sourire: { poids: 4, pas: [[1.9, 'content', 0.8], [0.3, 'neutre', 1]] },
  moue: { poids: 2, pas: [[1.2, 'moue', 0.9], [0.2, 'neutre', 1]] },
  joues: { poids: 1.5, pas: [[0.9, 'joues', 1], [0.5, 'expire', 0.7], [0.2, 'neutre', 1]] },
  pensif: { poids: 2.5, pas: [[2.1, 'pensif', 1], [0.2, 'neutre', 1]] },
  clin: { poids: 0.6, pas: [[0.34, 'clin', 1], [0.8, 'content', 0.8], [0.2, 'neutre', 1]] },
};
// la nuit, il a sommeil : il bâille, ses yeux se ferment tout seuls puis il se reprend
export const GESTES_NUIT = {
  soupir: GESTES_VIE.soupir,
  baille: { poids: 3, son: 'soupir', pas: [[0.5, 'inspire', 1, 0.6], [1.5, 'baillement', 1, 1], [0.9, 'somnolent', 1, -0.6]] },
  pique: { poids: 3, pas: [[1.3, 'endormi', 1, -0.7], [0.45, 'surpris', 0.55, 0.3], [0.4, 'somnolent', 1]] },
};
// gestes possibles selon l'expression de base ; aucun pendant les autres
const CALMES = { neutre: GESTES_VIE, content: GESTES_VIE, somnolent: GESTES_NUIT };
// raideur des ressorts (rad/s) : les sourcils et le regard devancent la bouche
const VITESSE = { inter: 17, exter: 15, arc: 15, fronce: 15, rouge: 2.2, gonfle: 14, machoire: 19, bas: 21, haut: 21 };
const AMORTI = 0.82;
const PAIRES = new Set(Object.keys(REPOS).filter((n) => Array.isArray(REPOS[n])));
// laissés à yeuxVolume.js, qui a ses propres mouvements
const YEUX = new Set(['c', 'pince', 'pbas', 'clin', 'iris', 'taille', 'y0', 'k', 'regard']);

const copie = (e) => Object.fromEntries(Object.entries(e).map(([n, v]) => [n, Array.isArray(v) ? [...v] : v]));
export const melange = (a, b, t) => Object.fromEntries(Object.keys(a).map((n) => [n,
  PAIRES.has(n) ? [a[n][0] + (b[n][0] - a[n][0]) * t, a[n][1] + (b[n][1] - a[n][1]) * t] : a[n] + (b[n] - a[n]) * t]));
// l'autre moitié du visage
const miroir = (e) => Object.fromEntries(Object.entries(e).map(([n, v]) => [n, n === 'regard' ? [-v[0], v[1]] : PAIRES.has(n) ? [v[1], v[0]] : v]));

export class VisageVivant {
  constructor(hasard = Math.random) {
    this.hasard = hasard;
    this.etat = copie(REPOS);
    this.vitesse = copie(REPOS);
    for (const n of Object.keys(REPOS)) this.vitesse[n] = PAIRES.has(n) ? [0, 0] : 0;
    this.t = hasard() * 100;
    this.attente = 3 + hasard() * 4;
    this.geste = null;
    this.dernier = '';
    this.cri = null;
    this.parole = null;
    this.poitrine = 0;
    this.sons = []; // sons demandés par les gestes, vidés par Character
    this.asym = 0;
  }

  // la bouche crie (coup d'épée) : après `dans` secondes, pendant `duree`
  crier(duree = 0.3, dans = 0, force = 1) {
    this.cri = { t: -dans, duree, force };
    this.geste = null;
  }

  // il parle (gameplay/VoixEnfant.js) : ouverture de la bouche (0 à 1) à cette image, humeur (clé de VISAGES) ; null : il se tait
  parler(ouverture, humeur = 'neutre') {
    this.parole = ouverture === null ? null : { ouverture, humeur: VISAGES[humeur] || REPOS };
  }

  // lance un geste du quotidien ; au hasard selon les poids, jamais deux fois le même de suite
  jouer(nom = null, gestes = GESTES_VIE) {
    if (!nom) {
      const L = Object.entries(gestes).filter(([n]) => n !== this.dernier);
      let r = this.hasard() * L.reduce((s, [, g]) => s + g.poids, 0);
      nom = (L.find(([, g]) => (r -= g.poids) < 0) || L[0])[0];
    }
    this.dernier = nom;
    const rythme = 0.85 + this.hasard() * 0.35;
    this.geste = { nom, t: 0, i: 0, rythme, retourne: this.hasard() < 0.5, pas: gestes[nom].pas };
    if (gestes[nom].son) this.sons.push(gestes[nom].son);
  }

  // expression voulue à cet instant ; souffle : essoufflement (0 à 1) ; calme : le personnage ne fait rien
  but(dt, nom, { souffle = 0, calme = false } = {}) {
    let e = VISAGES[nom] || REPOS;
    let poitrine = 0;
    const libre = calme && CALMES[nom] && souffle < 0.2 && !this.parole;
    if (!libre) {
      this.geste = null;
      this.attente = Math.max(this.attente, 2.5);
    } else if (this.geste) {
      const g = this.geste;
      g.t += dt;
      while (g.i < g.pas.length && g.t > g.pas[g.i][0] * g.rythme) {
        g.t -= g.pas[g.i][0] * g.rythme;
        g.i++;
      }
      if (g.i >= g.pas.length) {
        this.geste = null;
        this.attente = 4 + this.hasard() * 7;
      } else {
        const [, n, force, p = 0] = g.pas[g.i];
        const v = g.retourne ? miroir(VISAGES[n]) : VISAGES[n];
        e = melange(e, v, force);
        poitrine = p;
      }
    } else {
      this.attente -= dt;
      if (this.attente < 0) this.jouer(null, CALMES[nom]);
    }
    this.poitrine += (poitrine - this.poitrine) * (1 - Math.exp(-dt * 3.2));
    if (this.parole) {
      // l'humeur tient le haut du visage, la voix tient la bouche
      const { ouverture: k, humeur } = this.parole;
      e = { ...melange(e, humeur, 0.8), haut: 0.0032 * k, bas: 0.0135 * k, machoire: 0.65 * k, demi: 0.82, dents: 0, gonfle: 0 };
    }
    if (this.cri) {
      const c = this.cri;
      c.t += dt;
      if (c.t > c.duree) this.cri = null;
      else if (c.t > 0) e = melange(e, VISAGES.cri, c.force * (c.t > c.duree * 0.65 ? 0.6 : 1));
    }
    return e;
  }

  update(dt, nom, ctx = {}) {
    const e = this.but(dt, nom, ctx);
    const t = (this.t += dt);
    const s = ctx.souffle || 0;
    // frémissements : le visage n'est jamais immobile ; plus vifs quand il est essoufflé
    const f1 = Math.sin(t * 0.73) * Math.sin(t * 0.31 + 1.3);
    const f2 = Math.sin(t * 0.57 + 2.1) * Math.sin(t * 0.23);
    const air = Math.sin(t * (2.1 + 3.4 * s)); // souffle, accéléré par l'effort
    const X = this.etat;
    const V = this.vitesse;
    const petits = {
      inter: [0.0009 * f1, 0.0009 * f1 + 0.0005 * f2], exter: [0.0006 * f2, 0.0006 * f1], coin: [0.0006 * f2, 0.0006 * f2 + 0.0004 * f1],
      narine: 0.12 * Math.max(0, air) * (1 + 2 * s), machoire: 0.2 * s * Math.max(0, air), bas: 0.0025 * s * (0.5 + 0.5 * air) * (e.bas > 0.004 ? 1 : 0),
      rouge: 0.25 * s,
    };
    const N = dt > 0.02 ? Math.ceil(dt / 0.02) : 1;
    const h = dt / N;
    const pousser = (x, v, but, w) => {
      for (let i = 0; i < N; i++) {
        v += (w * w * (but - x) - 2 * AMORTI * w * v) * h;
        x += v * h;
      }
      return [x, v];
    };
    for (const n of Object.keys(REPOS)) {
      if (YEUX.has(n)) {
        X[n] = PAIRES.has(n) ? [...e[n]] : e[n];
        continue;
      }
      // pendant un cri, la bouche claque ; sinon chacun son allure
      const w = (VITESSE[n] || 16) * ((this.cri || this.parole) && n !== 'rouge' ? 2 : 1);
      const p = petits[n];
      if (PAIRES.has(n)) {
        for (const i of [0, 1]) [X[n][i], V[n][i]] = pousser(X[n][i], V[n][i], e[n][i] + (p ? p[i] : 0), w);
      } else [X[n], V[n]] = pousser(X[n], V[n], e[n] + (p || 0), w);
    }
    // une bouche ne s'ouvre pas à l'envers
    X.haut = Math.max(0, X.haut);
    X.bas = Math.max(0, X.bas);
    return X;
  }

  // va tout de suite à une expression (bancs de capture)
  figer(nom) {
    this.etat = copie(VISAGES[nom] || REPOS);
    for (const n of Object.keys(REPOS)) this.vitesse[n] = PAIRES.has(n) ? [0, 0] : 0;
    this.geste = this.cri = this.parole = null;
    return this.etat;
  }
}

// part des yeux d'une expression, au format de yeuxVolume.js (GESTES)
export const gesteYeux = (e) => ({ c: e.c, y0: e.y0, k: e.k, fronce: e.pince, bas: e.pbas, clin: e.clin, iris: e.iris, taille: e.taille, regard: e.regard });
