// Appel de l'oiseau : la scène (bond géant, chute libre, sifflet, l'oiseau qui surgit, choc) en calculs purs, sans
// THREE ni DOM. AirRide.js la fait avancer et l'applique au joueur, à l'oiseau et à la caméra.
//
// Phases : elan (accroupi au sol) → bond → chute → siffle → plonge (l'oiseau arrive) → choc (image retenue) → fini.
// En chute libre, on commence à « siffle » (ou à « chute » s'il y a de la hauteur). `libre` : bond de la touche F, la
// scène s'arrête au sommet et rend la chute au joueur.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
export const lisse = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const APPEL = {
  elan: 0.3, // s : accroupi avant le bond
  bond: 1.35, // s : montée
  sommet: 75, // m au-dessus du sol
  plafond: 8, // m gardés sous une île du ciel
  chute: 1.35, // s : la caméra tourne autour de lui
  siffle: 0.8, // s : gros plan, deux doigts entre les lèvres
  sifflet: 0.18, // s après le début de « siffle » : les doigts sont en place, le son part
  geste: 0.32, // s : la main monte à la bouche (elle part à la fin de « chute »)
  retour: 0.17, // s : elle redescend
  plonge: 0.72, // s : l'oiseau arrive
  plongeCourt: 0.42, // s : appel abrégé
  choc: 0.14, // s : l'image retenue au contact
  reprise: 0.95, // s : la caméra revient derrière, les commandes répondent déjà
  marge: 14, // m : hauteur visée pour le choc (au-dessus des chênes)
  margeMin: 3.4, // m : jamais plus bas (le vol tient 3,2 m)
  g: 20, // m/s² : chute ralentie, la caméra doit pouvoir la raconter
  vmax: 25, // m/s
  elanVol: 31, // m/s : vitesse du vol après le choc
};
const ORDRE = ['elan', 'bond', 'chute', 'siffle', 'plonge', 'choc', 'fini'];
const PAS = 1 / 240;

/**
 * Nouvelle scène. hauteur : m au-dessus du sol ou de l'eau ; vy : m/s ; auSol : debout ou à la nage ; tombe : déjà en
 * chute libre ; ciel : place libre au-dessus du joueur (m) ; libre : bond seul (touche F).
 */
export function creerAppel({ hauteur = 0, vy = 0, auSol = true, tombe = false, ciel = Infinity, libre = false } = {}) {
  const A = { phase: 'elan', t: 0, total: 0, vy: auSol ? 0 : vy, u: 0, libre, court: false, sifflet: false, presse: false, serre: false, marge: APPEL.marge, duree: { ...APPEL } };
  // geste du sifflet : main (0 : bras libre, 1 : doigts entre les lèvres), depuis (s après le départ du son), tenue (s)
  Object.assign(A, { main: 0, depuis: 0, montee: APPEL.geste, tenue: APPEL.siffle - APPEL.sifflet + 0.06 });
  if (tombe) {
    // déjà en chute : assez de temps pour le plan complet, ou plans raccourcis pour tenir dans la hauteur
    const reste = Math.max(0, hauteur - APPEL.marge) / Math.max(APPEL.vmax, -vy);
    const besoin = 0.8 + APPEL.siffle + APPEL.plonge;
    const k = clamp(reste / besoin, 0.3, 1);
    A.duree.chute = 0.8 * k;
    A.duree.siffle = APPEL.siffle * k;
    A.duree.plonge = Math.max(APPEL.plongeCourt * 0.8, APPEL.plonge * k);
    // peu de hauteur : pas de tour complet, la caméra reste de côté
    A.serre = k < 0.7;
    A.phase = A.serre ? 'siffle' : 'chute';
    // sans chute avant, tout le geste tient dans « siffle »
    if (A.serre) A.montee = Math.min(APPEL.geste, A.duree.siffle * 0.55);
    A.tenue = clamp(A.duree.siffle - (A.serre ? A.montee : APPEL.sifflet) + 0.06, 0.28, 0.7);
    A.marge = margeDe(hauteur);
    return A;
  }
  // bond : jusqu'au sommet voulu, moins s'il y a une île au-dessus ; la chute s'adapte à la hauteur gagnée
  const monte = clamp(Math.min(APPEL.sommet - hauteur, ciel - APPEL.plafond), 14, APPEL.sommet);
  A.monte = monte;
  const sommet = hauteur + monte;
  A.duree.bond = APPEL.bond * clamp(Math.sqrt(monte / APPEL.sommet), 0.5, 1);
  A.duree.chute = APPEL.chute * clamp((sommet - APPEL.marge) / (APPEL.sommet - APPEL.marge), 0.25, 1);
  if (!auSol) A.phase = 'bond';
  return A;
}

// hauteur du choc : au-dessus des arbres si possible, sinon ce que la hauteur permet
const margeDe = (h) => clamp(Math.min(APPEL.marge, h * 0.6), APPEL.margeMin, APPEL.marge);

/** G pendant la scène : l'oiseau vient tout de suite (dès qu'il y a la place sous le joueur). */
export function abreger(A) {
  if (!A.libre && ORDRE.indexOf(A.phase) < 4) A.presse = true;
}

function passer(A, phase, ev) {
  A.phase = phase;
  A.t = 0;
  if (phase === 'plonge') {
    if (!A.court) siffler(A, ev);
    else if (A.sifflet) A.tenue = Math.min(A.tenue, A.depuis);
    // appel abrégé : un coup de sifflet bref pendant que l'oiseau arrive
    else Object.assign(A, { montee: 0.17, tenue: 0.15 });
    ev.push('oiseau');
  } else if (phase === 'bond') ev.push('saut');
  else if (phase === 'chute') ev.push('sommet');
  else if (phase === 'choc') {
    siffler(A, ev);
    ev.push('choc');
  } else if (phase === 'fini') ev.push(A.libre ? 'libre' : 'vol');
}

function siffler(A, ev) {
  if (A.sifflet) return;
  A.sifflet = true;
  ev.push('siffle');
}

// La main monte à la bouche ; le son part quand les doigts y sont, puis elle redescend.
function pasMain(A, h, ev) {
  const { phase, duree: D } = A;
  if (A.sifflet) A.depuis += h;
  const appelle = phase === 'siffle' || (phase === 'plonge' && A.court) || (phase === 'chute' && D.chute - A.t < APPEL.geste - APPEL.sifflet);
  const monte = A.sifflet ? A.depuis < A.tenue : appelle;
  A.main = clamp(A.main + (monte ? h / A.montee : -h / APPEL.retour), 0, 1);
  if (A.main >= 1 && phase !== 'chute') siffler(A, ev);
}

/**
 * Avance la scène de dt ; hauteur : m au-dessus du sol maintenant. Rend le déplacement vertical (dy, m) et les
 * événements (saut, sommet, siffle, oiseau, choc, vol, libre). A.vy : vitesse verticale, A.u : part de la phase.
 */
export function pasAppel(A, dt, hauteur) {
  const ev = [];
  let dy = 0;
  let reste = dt;
  while (reste > 1e-9 && A.phase !== 'fini') {
    const h = Math.min(PAS, reste);
    reste -= h;
    A.t += h;
    A.total += h;
    pasMain(A, h, ev);
    const y = hauteur + dy;
    const D = A.duree;
    if (A.presse && y > 8 && A.phase !== 'elan') {
      A.presse = false;
      A.court = true;
      A.serre ||= A.phase === 'bond' || (A.phase === 'chute' && A.t < D.chute * 0.6);
      D.plonge = APPEL.plongeCourt;
      A.marge = margeDe(y);
      passer(A, 'plonge', ev);
    }
    if (A.phase === 'elan') {
      A.vy = 0;
      if (A.t >= D.elan) passer(A, 'bond', ev);
    } else if (A.phase === 'bond') {
      // vitesse qui tombe à zéro au sommet : la montée part d'un coup et se pose
      A.vy = ((2 * A.monte) / D.bond) * Math.max(0, 1 - A.t / D.bond);
      if (A.t >= D.bond) {
        A.marge = margeDe(y);
        passer(A, A.libre ? 'fini' : 'chute', ev);
      }
    } else if (A.phase === 'choc') {
      A.vy = 0;
      if (A.t >= D.choc) passer(A, 'fini', ev);
    } else {
      A.vy = A.vy < -APPEL.vmax ? Math.min(-APPEL.vmax, A.vy + 60 * h) : Math.max(-APPEL.vmax, A.vy - APPEL.g * h);
      // jamais sous la hauteur du choc, même si le terrain remonte : la chute se règle sur le temps qui reste
      const avant = tempsAvantChoc(A);
      A.vy = Math.max(A.vy, Math.min(12, (A.marge - y) / Math.max(avant, 0.05)));
      if (A.t >= D[A.phase]) passer(A, ORDRE[ORDRE.indexOf(A.phase) + 1], ev);
    }
    dy += A.vy * h;
  }
  A.u = A.phase === 'fini' ? 1 : clamp(A.t / A.duree[A.phase], 0, 1);
  return { dy, ev };
}

export function tempsAvantChoc(A) {
  let s = 0;
  for (const p of ['chute', 'siffle', 'plonge']) {
    const i = ORDRE.indexOf(p) - ORDRE.indexOf(A.phase);
    if (i > 0) s += A.duree[p];
    else if (i === 0) s += A.duree[p] - A.t;
  }
  return Math.max(0, s);
}

/**
 * Place de l'oiseau pendant « plonge », par rapport aux pieds du joueur, dans le repère du cap (l : à droite, h : haut,
 * f : devant). u : 0 → 1. Il monte de l'arrière, d'en dessous, et accélère jusqu'au contact. fond : creux possible (m) ;
 * cote : 1 ou -1, à l'opposé de la caméra.
 */
export const SOUS_LES_PIEDS = -0.7; // base du cou de l’aigle, où le joueur s’assied (aigle/cavalier.js, SELLE)
export function placeOiseau(u, fond = 10, out = {}, cote = 1) {
  const e = Math.pow(clamp(u, 0, 1), 1.5);
  const a = (1 - e) * (1 - e);
  const b = 2 * e * (1 - e);
  const c = e * e;
  // du côté opposé à la caméra : on le voit grandir derrière le joueur, puis passer dessous
  const bas = -clamp(fond, 2, 10);
  out.l = (a * 24 + b * 10) * cote;
  out.h = a * bas + b * bas * 0.72 + c * SOUS_LES_PIEDS;
  out.f = a * -44 + b * -17;
  return out;
}

/**
 * Plan de caméra : az (autour du cap ; 0 = de face, π = de dos, continu), pitch, dist (m), roulis, champ (degrés en
 * plus), tete (part de la visée sur la tête), vif (1/s : allure du suivi). az0 : angle au début de la scène.
 * calme : « Caméra stable », sans roulis ni champ qui pousse.
 */
export function planCamera(A, az0 = Math.PI, calme = false, out = {}) {
  const u = A.u;
  // de dos, au plus près de l'angle du joueur ; toute la scène tourne ensuite dans le même sens
  const dos = Math.PI + Math.PI * 2 * Math.round((az0 - Math.PI) / (Math.PI * 2));
  let P;
  if (A.serre && A.phase !== 'elan' && A.phase !== 'bond') {
    // plan serré dans le temps : de dos vers le profil, puis retour derrière l'oiseau
    switch (A.phase) {
      case 'siffle': P = [dos - 1.8, 0.12, 6, 0.1, 6, 0.4, 7]; break;
      case 'plonge': P = [dos - 1.95 - 0.25 * u, 0.14, 8.5, 0.12 * u, 10 * u, 0, 7]; break;
      case 'choc': P = [dos - 2.25, 0.12, 6.2, 0.16, -8, 0, 10]; break;
      default: P = [dos, 0.36, 15, 0, 12, 0, 4];
    }
  } else switch (A.phase) {
    case 'elan': P = [lerp(az0, dos, 0.3 * u), 0.16, 4.6, 0, -4, 0.2, 7]; break;
    case 'bond': P = [lerp(az0, dos, 0.3 + 0.7 * u) - 0.5 * u, lerp(-0.1, 1.12, lisse(0.15, 0.95, u)), lerp(5.5, 8.5, u), 0.1 * u, 16 * (1 - u), 0, 7]; break;
    case 'chute': P = [dos - 0.5 - 2.35 * lisse(-0.25, 1, u), lerp(1.12, -0.3, lisse(0.05, 0.95, u)), lerp(7.5, 3.1, lisse(0.2, 1, u)), lerp(0.1, 0.26, u), 9, lerp(0, 0.8, u), 7]; break;
    case 'siffle': P = [dos - 2.85 - 0.12 * u, lerp(-0.3, -0.22, u), lerp(2.5, 2.05, u), lerp(0.2, 0.08, u), 0, 1, 7]; break;
    case 'plonge': P = [dos - 2.97 - 1.15 * lisse(0, 0.8, u), lerp(-0.05, 0.12, u), lerp(5.5, 9.5, lisse(0, 0.6, u)), -0.12 * u, 10 * u, 1 - u, A.court ? 11 : 8]; break;
    case 'choc': P = [dos - 4.15, 0.12, 6.2, -0.16, -8, 0, 13]; break;
    default: P = [dos - Math.PI * 2, 0.36, 15, 0, 12, 0, 4]; // reprise : derrière l'oiseau, un tour complet bouclé
  }
  [out.az, out.pitch, out.dist, out.roulis, out.champ, out.tete, out.vif] = P;
  if (calme) {
    out.roulis = 0;
    out.champ = 0;
  }
  return out;
}

/** Ressort du choc : le poids enfonce l'oiseau, qui remonte (s : { y, v }, en mètres). */
export function pasRessort(s, dt) {
  let reste = dt;
  while (reste > 1e-9) {
    const h = Math.min(PAS, reste);
    reste -= h;
    s.v += (-130 * s.y - 11 * s.v) * h;
    s.y += s.v * h;
  }
  return s.y;
}
