// Poses de l'aigle géant (monture du vol), en calcul pur : angles de chaque os (radians, repère de l'oiseau : x à sa gauche, y en haut,
// z devant) selon ce que fait le vol. AirRide.js donne l'état, Aigle.js applique. Au repos du modèle, les ailes sont ouvertes à plat et
// les pattes tendues vers le bas (scripts/modeles/aigle/blender/anatomie.py).
//
// Un battement : l'aile s'abaisse grande ouverte, bout relevé par l'air, puis remonte à demi pliée, le poignet en avant, bout traînant ;
// l'avant-bras puis la main suivent l'épaule avec retard.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lisse = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const ETAT_VOL = {
  phase: 0, // rad : ailes en haut à 3π/2, en bas à π/2
  ampleur: 0, // rad : battement à l'épaule ; 0 : plané
  repli: 0, // 0 ouvertes, 1 repliées vers l'arrière (piqué)
  leve: 0, // rad : ailes au-dessus de l'horizontale
  pattes: 0, // 0 rentrées sous la queue, 1 tendues vers l'avant, serres ouvertes
  debout: 0, // 1 : posé, pattes sous le corps
  tangage: 0, // rad : piqué du corps (positif : bec vers le bas), que la tête compense
  virage: 0, // rad : inclinaison du corps
  regard: 0, // rad : vers sa gauche
  eventail: 0, // 0 à 1 : queue ouverte
  cligne: 0, // 0 à 1 : paupières
  temps: 0, // s
};

const PAUPIERE = 2.15; // rad : de l'œil ouvert à l'œil fermé

/** Remplit `pose` : { os: [x, y, z] } ; les paupières rendent un seul angle, autour de l'axe en travers de l'œil. */
export function poseAigle(e, pose = {}) {
  const { phase, ampleur, repli, leve, pattes, debout, tangage, virage, regard, eventail, cligne, temps } = { ...ETAT_VOL, ...e };
  const mets = (os, x, y, z) => { const a = (pose[os] ||= [0, 0, 0]); a[0] = x; a[1] = y; a[2] = z; };
  const force = clamp(ampleur / 0.75, 0, 1.25);
  const plane = 1 - lisse(0.02, 0.2, ampleur);
  const haut = (retard) => -Math.sin(phase - retard) * ampleur;
  const descend = Math.cos(phase); // 1 : en plein abaissement ; -1 : en pleine remontée
  const plie = lisse(-0.1, 1, -descend) * Math.min(1, force) * (1 - repli);
  const souffle = Math.sin(temps * 1.7) * 0.012 * plane;
  for (const [c, s] of [['G', 1], ['D', -1]]) {
    // en virage, l'aile intérieure se casse un peu, l'autre s'étire
    const dedans = clamp(virage * -s * 1.2, 0, 1) * plane;
    const p = plie + dedans * 0.35;
    // y : positif, l'os part vers l'arrière ; z : positif, il monte ; x : positif, bord d'attaque vers le bas
    mets(`bras_${c}`, 0.2 * descend * force * 0.6 - 0.12 * leve * (1 - repli), s * (0.3 * p + 0.5 * repli), s * (haut(0) * 0.92 + 0.05 * force + 0.1 * (1 - repli) + leve * 0.72 + souffle));
    mets(`avant_${c}`, 0.1 * descend * force, s * (-0.66 * p - 1.0 * repli), s * (haut(0.55) * 0.42 - 0.14 * plie - 0.06 * plane + leve * 0.16));
    mets(`main_${c}`, 0, s * (0.84 * p + 1.3 * repli), s * (haut(1.0) * 0.36 - 0.12 * plie + 0.03 * plane + leve * 0.1));
    mets(`doigts_${c}`, 0, s * (0.1 * p + 0.3 * repli), s * (0.26 * descend * force + 0.08 * plane + 0.12 * leve));
    mets(`bouts_${c}`, 0, 0, s * (0.34 * descend * force + 0.14 * plane + souffle * 2 + 0.12 * leve));
    mets(`queue_${c}`, 0, -s * (0.34 * eventail - 0.16 * repli), 0);
    // pattes : rentrées, tendues vers la proie ou le sol, ou dressées sous le corps
    const r = (1 - pattes) * (1 - debout);
    const t = pattes * (1 - debout);
    mets(`cuisse_${c}`, 1.2 * r - 0.62 * t - tangage * debout, 0, s * 0.1 * t);
    mets(`tarse_${c}`, 0.5 * r - 0.3 * t, 0, 0);
    mets(`serre_${c}`, 1.0 * r + 0.55 * t, 0, 0);
    pose[`paupiere_${c}`] = PAUPIERE * clamp(cligne, 0, 1);
  }
  // queue : gouvernail en virage, frein quand elle s'ouvre, un temps après les ailes
  mets('queue', -0.1 * haut(1.4) + 0.3 * eventail - tangage * 0.25 - 0.06 * repli, 0, virage * 0.45);
  // le cou garde la tête à l'horizontale et tournée vers la route
  const t = clamp(tangage, -0.6, 0.6);
  mets('cou1', -0.3 * t + 0.05 * haut(0.4) - 0.1 * pattes, regard * 0.25, -virage * 0.2);
  mets('cou2', -0.3 * t - 0.05 * debout, regard * 0.35, -virage * 0.25);
  mets('tete', -0.2 * t - 0.05 * haut(0.7) + 0.16 * pattes, regard * 0.4, -virage * 0.35);
  mets('bec', 0, 0, 0);
  mets('corps', 0, 0, 0);
  return pose;
}

/**
 * Rythme du vol : l'aigle bat des ailes pour se porter. besoin > 0,15 : il pousse sans arrêt (montée, accélération, départ) ; 0 : de
 * longues séries et de courts planés s'il avance (route), l'inverse sur son erre ; < 0 : il plane (piqué, posé).
 * L'abaissement est vif et appuyé, la remontée plus lente (la phase avance plus vite quand l'aile descend). r : { phase, force }.
 */
export const RYTHME = { route: [7, 1.3], erre: [2, 3.2] }; // coups d'aile, puis secondes de plané
const HAUT = (3 * Math.PI) / 2;
export function creerRythme() {
  return { phase: HAUT, force: 0, repos: 0, coups: 0 };
}
export function pasRythme(r, dt, frequence, besoin, route = true) {
  const pousse = besoin > 0.15;
  const [serie, repos] = route ? RYTHME.route : RYTHME.erre;
  if (pousse) { r.repos = 0; r.coups = 0; }
  const bat = pousse || (besoin >= 0 && r.repos <= 0);
  const but = bat ? 1 : 0;
  r.force += (but - r.force) * (1 - Math.exp(-(bat ? 6 : 3.2) * dt));
  if (r.force > 0.02) {
    const tour = (p) => Math.floor((p - HAUT) / (2 * Math.PI)); // un coup est fini quand l'aile repasse en haut
    const avant = r.phase;
    r.phase += frequence * (1 + 0.3 * Math.cos(r.phase)) * dt;
    if (bat && !pousse && tour(r.phase) > tour(avant) && ++r.coups >= serie) { r.coups = 0; r.repos = repos; }
  } else r.phase = Math.PI * 2 * Math.floor(r.phase / (2 * Math.PI)) + Math.PI; // ailes à plat, prêtes à monter
  if (!bat) r.repos = Math.max(0, r.repos - dt);
  return r;
}

/**
 * Effet du battement sur le corps : l'aile qui s'abaisse le porte (il monte de mi-abaissement à mi-remontée), puis il retombe.
 * souleve (m) ; cabre (rad, négatif : bec relevé).
 */
export function portance(phase, ampleur) {
  return { souleve: -Math.cos(phase - 0.3) * ampleur * 0.3, cabre: -Math.cos(phase - 0.2) * ampleur * 0.07 };
}

/** Clignement : bref, toutes les quelques secondes ; rend 0 à 1. */
export function clignement(t) {
  const n = Math.floor(t / 4.3);
  const d = t - n * 4.3 - (0.6 + 2.6 * Math.abs(Math.sin(n * 12.9)));
  return d > 0 && d < 0.22 ? Math.sin((d / 0.22) * Math.PI) : 0;
}
