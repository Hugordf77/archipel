// Vache, mouton, cochon : mouvements en fonctions pures (ni Three.js ni rendu), donc testables. Une vue garde l'état d'une bête
// dessinée de près : cycle du pas, broutage, regard, oreilles, queue, paupières. Angles en radians, dans les axes de la bête (x : vers
// sa gauche, y : en haut, z : devant) ; autour de x, un angle positif envoie la patte vers l'arrière et baisse la tête.
export const PAS = {
  appui: 0.66, // part du cycle où le sabot porte
  // pas à quatre temps : arrière gauche, avant gauche, arrière droit, avant droit
  phases: { hanche_G: 0, epaule_G: 0.25, hanche_D: 0.5, epaule_D: 0.75 },
};
// echelle : taille en jeu ; patte : de la hanche au sol (m, avant l'échelle) ; ampleur : la patte va de +ampleur à −ampleur pendant
// l'appui ; broute : le cou plie en deux temps et s'allonge un peu (etire), la tête se redresse pour présenter le mufle au sol, devant
// les sabots ; essieux : des sabots de devant à ceux de derrière (m) ; oeil : axe en travers de l'œil gauche et angle qui ferme la
// paupière (scripts Blender) ; vif : gestes plus ou moins rapides (oreilles, queue, tête)
export const PROFILS = {
  vache: { echelle: 1.4, patte: 0.5, ampleur: 0.3, vif: 1, broute: { corps: 0.04, cou1: 1.15, cou2: 0.72, tete: -0.93, etire: 0.3 }, essieux: 0.84, tete: 1.25, oeil: { axe: [0.585, 0, -0.811], ferme: 1.12 } },
  mouton: { echelle: 1, patte: 0.35, ampleur: 0.3, vif: 1.15, broute: { corps: 0.08, cou1: 1.1, cou2: 0.9, tete: -0.9, etire: 0.25 }, essieux: 0.46, tete: 0.75, oeil: { axe: [0.702, 0, -0.712], ferme: 1.15 } },
  cochon: { echelle: 1, patte: 0.3, ampleur: 0.34, vif: 1.4, broute: { corps: 0, cou1: 0.7, cou2: 0.45, tete: -0.2, etire: 0 }, essieux: 0.36, tete: 0.6, oeil: { axe: [0.869, 0, -0.494], ferme: 1.15 } },
};
// distance parcourue en un cycle, pour que le sabot posé ne glisse pas
export const foulee = (b) => (2 * b.patte * b.echelle * Math.sin(b.ampleur)) / PAS.appui;
export const REGARD = { portee: 9, lacet: 0.95, tangage: 0.3 };

const TAU = Math.PI * 2;
const lisse = (t) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
const amorti = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const frac = (x) => x - Math.floor(x);
export const ecartAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function creerVue(graine = 0.5, sp = 'vache') {
  return {
    bete: PROFILS[sp],
    t: graine * 97, cycle: graine, allure: 0, vitesse: 0, broute: 0, veutBrouter: graine > 0.35, minuteur: 2 + graine * 7,
    lacet: 0, tangage: 0, clin: 0, prochainClin: 1 + graine * 4, oreille: { G: 0, D: 0 }, prochaineOreille: { G: 1 + graine * 3, D: 2 + graine * 5 },
    fouet: 0, prochainFouet: 3 + graine * 6, sommeil: 0, calin: 0, alea: graine * 1000,
  };
}

// suite pseudo-aléatoire propre à la vue
function tirage(v) {
  v.alea = frac(Math.sin(v.alea * 12.9898 + 78.233) * 43758.5453) * 1000;
  return v.alea / 1000;
}

// Fait vivre la vue pendant dt. c : { vitesse (m/s, réelle), dort, calin, joueur: { lacet, tangage, d } } ; joueur : direction du
// joueur vue de la tête, dans les axes de la vache
export function avancerVue(v, dt, c) {
  v.t += dt;
  v.vitesse = amorti(v.vitesse, c.vitesse, 8, dt);
  v.cycle = frac(v.cycle + (v.vitesse * dt) / foulee(v.bete));
  v.allure = amorti(v.allure, Math.min(1, v.vitesse / 0.3), 5, dt);
  v.sommeil = amorti(v.sommeil, c.dort ? 1 : 0, 1.2, dt);
  v.calin = amorti(v.calin, c.calin ? 1 : 0, 5, dt);
  // broute par longs moments, puis relève la tête et rumine
  v.minuteur -= dt;
  if (v.minuteur <= 0) {
    v.veutBrouter = !v.veutBrouter;
    v.minuteur = v.veutBrouter ? 7 + tirage(v) * 12 : 5 + tirage(v) * 7;
  }
  const attentive = c.joueur && c.joueur.d < REGARD.portee * 0.55;
  const bas = v.veutBrouter && !c.dort && !c.calin && !attentive && v.allure < 0.25;
  v.broute = amorti(v.broute, bas ? 1 : 0, bas ? 1.5 : 2.2, dt);
  // regard : suit le joueur s'il est proche et devant ; sinon balaie lentement le pré
  let l = 0.22 * Math.sin(v.t * 0.23) * Math.sin(v.t * 0.11 + 1);
  let t = 0;
  if (c.joueur && c.joueur.d < REGARD.portee && Math.abs(c.joueur.lacet) < 2.1 && !c.dort) {
    l = Math.max(-REGARD.lacet, Math.min(REGARD.lacet, c.joueur.lacet));
    t = Math.max(-REGARD.tangage, Math.min(REGARD.tangage, c.joueur.tangage));
  }
  v.lacet = amorti(v.lacet, l * (1 - v.broute), 2.4, dt);
  v.tangage = amorti(v.tangage, t * (1 - v.broute), 2.4, dt);
  // clins d'yeux, oreilles qui chassent une mouche, coups de queue
  v.prochainClin -= dt;
  if (v.prochainClin <= 0) { v.clin = 1; v.prochainClin = 2 + tirage(v) * 5; }
  v.clin = Math.max(0, v.clin - dt / 0.26);
  for (const k of ['G', 'D']) {
    v.prochaineOreille[k] -= dt;
    if (v.prochaineOreille[k] <= 0) { v.oreille[k] = 1; v.prochaineOreille[k] = 2.5 + tirage(v) * 7; }
    v.oreille[k] = Math.max(0, v.oreille[k] - dt / 0.55);
  }
  v.prochainFouet -= dt;
  if (v.prochainFouet <= 0) { v.fouet = 1; v.prochainFouet = 4 + tirage(v) * 9; }
  v.fouet = Math.max(0, v.fouet - dt / 1.5);
  return v;
}

// Une patte à la phase p du cycle : balancement de la hanche, pli du genou, relevé du sabot
export function patte(p, avant, ampleur = 0.3) {
  const { appui } = PAS;
  if (p < appui) return { haut: -ampleur + (2 * ampleur * p) / appui, pli: 0, pied: 0, leve: 0 };
  const u = (p - appui) / (1 - appui);
  const leve = Math.sin(Math.PI * u);
  // le sabot quitte le sol, la patte se plie, passe devant puis se tend
  return { haut: ampleur - 2 * ampleur * lisse(u), pli: (avant ? 0.75 : 0.6) * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (u < 0.87 ? 1 : 0), pied: 0.45 * leve, leve };
}

// Angles [x, y, z] de chaque os, et hauteur du corps (m, avant l'échelle)
export function poseBete(v) {
  const o = {};
  const { broute: B, ampleur, vif } = v.bete;
  const a = v.allure;
  let dy = 0;
  for (const nom in PAS.phases) {
    const avant = nom[0] === 'e';
    const c = nom.slice(-1);
    const q = patte(frac(v.cycle + PAS.phases[nom]), avant, ampleur);
    o[nom] = [q.haut * a - (avant ? 0.25 : -0.05) * q.leve * a, 0, 0];
    // genou de devant : le canon part vers l'arrière ; jarret : le canon passe vers l'avant puis se tend
    o[(avant ? 'genou_' : 'jarret_') + c] = [(avant ? q.pli : q.pli * 0.8) * a, 0, 0];
    o[(avant ? 'pied_av_' : 'pied_ar_') + c] = [(q.pied - (q.leve ? 0 : q.haut * 0.85)) * a, 0, 0];
  }
  const deux = v.cycle * TAU;
  dy -= a * (0.012 + 0.006 * Math.cos(deux * 2));
  const souffle = Math.sin(v.t * 1.35);
  o.corps = [a * 0.012 * Math.sin(deux * 2) + B.corps * lisse(v.broute), 0, a * 0.03 * Math.sin(deux)];
  dy += 0.003 * souffle - 0.02 * v.sommeil;
  o.pis = [a * 0.1 * Math.sin(deux * 2 + 1), 0, a * 0.12 * Math.sin(deux + 0.6)];
  // cou et tête : broutage, hochement du pas, regard, sommeil, câlin
  const b = lisse(v.broute);
  const tire = b * (0.05 * Math.sin(v.t * 2.6) + 0.035 * Math.sin(v.t * 5.3)); // petits coups pour arracher l'herbe
  const hoche = a * 0.05 * Math.sin(deux * 2 + 0.8);
  const dodo = 0.34 * v.sommeil;
  const balade = b * 0.16 * Math.sin(v.t * 0.6);
  o.cou1 = [B.cou1 * b + hoche + dodo * 0.6 + 0.012 * souffle, v.lacet * 0.28 + balade, 0];
  o.cou2 = [B.cou2 * b + tire + dodo * 0.5 + v.tangage * 0.3, v.lacet * 0.32 + balade * 0.5, 0];
  o.tete = [B.tete * b - hoche * 0.8 + tire * 0.6 + dodo * 0.3 + v.tangage * 0.7 - 0.12 * v.calin, v.lacet * 0.4, 0.05 * Math.sin(v.t * 0.4) * (1 - b) + 0.2 * v.calin];
  // rumine : la mâchoire tourne, un peu de côté
  const rumine = (1 - v.sommeil) * (0.55 + 0.45 * b) * lisse(Math.sin(v.t * 0.31) * 2 + 1.2);
  o.machoire = [0.055 * (0.5 + 0.5 * Math.sin(v.t * 6.2)) * rumine, 0.07 * Math.sin(v.t * 6.2 + 1.1) * rumine, 0];
  for (const [c, s] of [['G', 1], ['D', -1]]) {
    const k = v.oreille[c];
    const coup = Math.sin(k * Math.PI * 5) * k;
    o[`oreille_${c}`] = [0.1 * Math.sin(v.t * 0.7 + s), s * (0.22 * coup - 0.18 * v.calin), s * (-0.1 - 0.35 * coup - 0.3 * v.sommeil - 0.22 * v.calin - 0.12 * b)];
    o[`paupiere_${c}`] = Math.max(Math.sin(Math.PI * v.clin), v.sommeil, v.calin * 0.95);
  }
  // queue : balance lente, coup de fouet de temps en temps, qui court jusqu'à la houppe
  const f = v.fouet;
  for (let i = 1; i <= 4; i++) {
    const lent = 0.05 * i * Math.sin(v.t * 1.1 * vif - i * 0.5);
    const coup = 0.34 * f * Math.sin((1 - f) * 11 - i * 0.7);
    o[`queue${i}`] = [0.03 * Math.sin(v.t * 0.9 - i * 0.6) + 0.16 * f * (i > 1 ? 1 : 0.4), 0, lent + coup + a * 0.05 * Math.sin(deux - i * 0.5)];
  }
  o.dy = dy;
  o.etire = 1 + B.etire * b;
  return o;
}
