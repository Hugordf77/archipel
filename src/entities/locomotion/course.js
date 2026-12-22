// Foulée de course (14/12/2026), d'après la course réelle vue de côté : le pied se pose presque à plat un peu devant le
// bassin, le genou amortit, le pied recule avec le sol puis déroule sur la pointe, les deux pieds quittent le sol
// (envol), le talon remonte vers la fesse, le genou passe devant, la jambe se détend et revient vers le sol.
// Pendant l'appui, la jambe est calculée pour que la semelle touche le sol (deux segments) ; pendant le retour, les
// angles passent par quelques clés, raccordées en valeur et en vitesse aux deux bouts de l'appui.
// Fonctions pures. Angles autour de x, comme les os : cuisse < 0 vers l'avant, genou > 0 plié, pied > 0 pointe en bas ;
// u : place dans le cycle de la jambe (0 pose du pied, 1 pose suivante ; l'autre jambe est à u + 0,5).
import { GABARIT, BODY_Y_K } from '../../models/personnage/gabarit.js';

const R = GABARIT.REST;
const HANCHE = R[7][1]; // hauteur de la hanche, debout
const CUISSE = R[7][1] - R[8][1];
const TIBIA = [R[8][1] - R[16][1], R[16][2] - R[8][2]]; // genou → cheville : vers le bas, vers l'avant
const JAMBE = Math.hypot(...TIBIA);
const BIAIS = Math.atan2(TIBIA[1], TIBIA[0]);
export const CHEVILLE = R[16][1];
const k = GABARIT.corps;
export const POINTE = 0.165 * k; // de la cheville au bout de l'appui (pied d'une pièce : on roule presque sur la pointe)
export const TALON = 0.085 * k;

// course et sprint : part du cycle au sol ; cheville devant et derrière le bassin à la pose et au départ (m), écart égal au
// chemin que fait le corps pendant l'appui (2 · foulée · appui ; le pied ne glisse pas, 22/12/2026) ; hauteur de
// la hanche (part de la hanche debout) et sa course ; pied au départ ; clés du retour [place, cuisse, genou, cheville]
const ALLURES = [
  {
    appui: 0.19, devant: 0.2, derriere: 0.437, haut: 0.955, rebond: 0.03, pousse: 0.8,
    cles: [[0.15, 0.44, 0.95, 0.35], [0.36, -0.04, 1.78, 0.1], [0.57, -0.78, 1.8, -0.25], [0.79, -0.95, 1.02, -0.2]],
  },
  {
    appui: 0.16, devant: 0.21, derriere: 0.503, haut: 0.935, rebond: 0.032, pousse: 0.92,
    cles: [[0.14, 0.48, 1.05, 0.4], [0.35, -0.1, 2.02, 0.12], [0.56, -1.02, 2.05, -0.25], [0.79, -1.2, 1.12, -0.2]],
  },
];
const mix = (a, b, t) => a + (b - a) * t;
const borne = (v, a, b) => (v < a ? a : v > b ? b : v);
const doux = (a, b, x) => {
  const t = borne((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function allure(sp) {
  const [a, b] = ALLURES;
  const o = {};
  for (const n of ['appui', 'devant', 'derriere', 'haut', 'rebond', 'pousse']) o[n] = mix(a[n], b[n], sp);
  o.cles = a.cles.map((c, i) => c.map((v, j) => mix(v, b.cles[i][j], sp)));
  return o;
}

// part du cycle où le pied est au sol (sp : part de sprint)
export const partAppui = (sp) => mix(ALLURES[0].appui, ALLURES[1].appui, sp);

// hauteur de la hanche (m) : au plus bas au milieu de l'appui, au plus haut au milieu de l'envol
export function hauteurHanche(u, A) {
  return HANCHE * A.haut - A.rebond * Math.cos(4 * Math.PI * (u - A.appui * 0.46));
}

// pied pendant l'appui (p de 0 à 1) : inclinaison et place de la cheville (z devant la hanche, y au-dessus du sol)
function pied(p, A) {
  const roule = doux(0.22, 1.3, p) * A.pousse * 1.14; // le talon se lève, la pointe pousse encore en partant
  const inc = -0.14 * (1 - doux(-0.1, 0.35, p)) + roule;
  const bras = inc > 0 ? POINTE : TALON;
  const y = CHEVILLE * Math.cos(inc) + bras * Math.sin(Math.abs(inc));
  // la semelle recule à vitesse constante avec le sol ; la cheville avance quand elle bascule sur la pointe
  const z = mix(A.devant, -A.derriere, p) + (inc > 0 ? POINTE * (1 - Math.cos(inc)) + CHEVILLE * Math.sin(inc) : 0);
  return [inc, z, y];
}

// deux segments : [cuisse (monde), genou] pour une cheville à z devant et h sous la hanche
function plier(z, h) {
  // jambe presque tendue : extension adoucie, sinon le genou claque
  const L = CUISSE + JAMBE;
  const d1 = L * 0.9;
  let d = Math.hypot(z, h);
  if (d > d1) d = d1 + (L * 0.985 - d1) * (1 - Math.exp((d1 - d) / (L * 0.985 - d1)));
  const dir = Math.atan2(-z, h); // > 0 vers l'arrière
  const a = Math.acos(borne((CUISSE ** 2 + d * d - JAMBE ** 2) / (2 * CUISSE * d), -1, 1));
  const g = Math.PI - Math.acos(borne((CUISSE ** 2 + JAMBE ** 2 - d * d) / (2 * CUISSE * JAMBE), -1, 1));
  return [dir - a, g + BIAIS];
}

// jambe à l'appui : angles dans le monde de la cuisse, genou, pied dans le monde
function appui(p, A) {
  const [inc, z, y] = pied(p, A);
  const [cuisse, genou] = plier(z, hauteurHanche(p * A.appui, A) - y);
  return [cuisse, genou, inc - cuisse - genou];
}

// [cuisse (monde), genou, cheville] au point u du cycle
export function jambeCourse(u, A) {
  u -= Math.floor(u);
  if (u <= A.appui) return appui(u / A.appui, A);
  const D = A.appui;
  const E = 1 - D;
  const w = (u - D) / E;
  // vitesses aux deux bouts de l'appui, par unité de w
  const e = 0.02;
  const [f, f0] = [appui(1, A), appui(1 - e, A)];
  const [c, c1] = [appui(0, A), appui(e, A)];
  const K = [[0, ...f], ...A.cles, [1, ...c]];
  const n = K.length - 1;
  let i = 0;
  while (i < n - 1 && w > K[i + 1][0]) i++;
  const [a, b] = [K[i], K[i + 1]];
  const l = b[0] - a[0];
  const t = (w - a[0]) / l;
  const out = [0, 0, 0];
  for (let j = 0; j < 3; j++) {
    const pente = (m) => {
      if (m === 0) return ((f[j] - f0[j]) / (e * D)) * E * 0.45;
      if (m === n) return ((c1[j] - c[j]) / (e * D)) * E * 0.45;
      // tangente de Catmull-Rom à pas inégaux
      const [h0, h1] = [K[m][0] - K[m - 1][0], K[m + 1][0] - K[m][0]];
      const [s0, s1] = [(K[m][j + 1] - K[m - 1][j + 1]) / h0, (K[m + 1][j + 1] - K[m][j + 1]) / h1];
      return (s0 * h1 + s1 * h0) / (h0 + h1);
    };
    const [y0, y1, m0, m1] = [a[j + 1], b[j + 1], pente(i) * l, pente(i + 1) * l];
    out[j] = y0 + t * (m0 + t * (3 * (y1 - y0) - 2 * m0 - m1 + t * (m0 + m1 - 2 * (y1 - y0))));
  }
  return out;
}

// Pose de course complète (valeurs d'articulations de pose.js). ph : phase (0 : le pied gauche se pose) ; sp : part de
// sprint ; lean : penchée du corps ; gain, plie : ampleur des bras et des coudes (effort, fatigue)
export function poseCourse(ph, sp, lean, { gain = 1, plie = 1 } = {}, o = {}) {
  const u = ph / (2 * Math.PI);
  const A = allure(sp);
  const milieu = A.appui * 0.46;
  const c2 = Math.cos(2 * (ph - 2 * Math.PI * milieu)); // 1 au milieu de chaque appui
  o.sy = 1 - 0.011 * c2;
  // décalage vertical du corps : il pivote aux pieds, la hanche descend avec la penchée
  o.bodyY = (hauteurHanche(u, A) - HANCHE * Math.cos(lean) * o.sy) / BODY_Y_K;
  for (const [cote, v] of [['L', u], ['R', u + 0.5]]) {
    const [cuisse, genou, cheville] = jambeCourse(v, A);
    o[`thigh${cote}`] = cuisse - lean;
    o[`shin${cote}`] = genou;
    o[`foot${cote}`] = cheville;
    // bras à l'opposé de la jambe du même côté : devant quand elle pousse, derrière quand le genou monte
    const x = 2 * Math.PI * (v - A.appui - 0.04);
    const av = Math.cos(x) + 0.1 * Math.cos(2 * x); // 1 devant, −1 derrière ; un peu plus vif devant
    const s = cote === 'L' ? -1 : 1;
    o[`arm${cote}X`] = 0.1 + 0.06 * sp - (0.64 + 0.18 * sp) * gain * av - lean * 0.35;
    // coude à l'équerre, plus fermé devant, un peu ouvert derrière ; le poing rentre vers l'axe quand il passe devant
    o[`fore${cote}`] = -(1.38 + 0.14 * sp + (0.3 + 0.05 * sp) * Math.cos(x - 0.35)) * plie;
    o[`ecart${cote}`] = s * (0.1 + 0.03 * sp - 0.05 * av);
    o[`wrist${cote}X`] = -0.06 - 0.08 * Math.sin(x);
  }
  // épaules et bassin en sens contraires : chaque épaule suit son bras, chaque hanche sa cuisse
  const tors = Math.cos(ph - 2 * Math.PI * (A.appui + 0.04));
  o.torsoY = (0.3 + 0.1 * sp) * tors;
  o.hipsY = -(0.06 + 0.04 * sp) * tors;
  // le bassin cède un peu du côté de la jambe en l'air
  o.hipsZ = -0.055 * Math.cos(ph - 2 * Math.PI * milieu);
  // le buste plie un peu à l'amorti, la tête hoche juste après
  o.torsoX = 0.03 + 0.025 * c2;
  o.nod = Math.cos(2 * (ph - 2 * Math.PI * milieu) - 0.7);
  return o;
}

// Cheville du côté c ('L', 'R') pour les articulations T, dans le plan de la foulée (sans l'inclinaison du virage) :
// y au-dessus des pieds du corps, z devant la racine, inc inclinaison du pied (> 0 : pointe en bas)
export function cheville(T, c, o = {}) {
  const a = T.lean + T[`thigh${c}`];
  const b = a + T[`shin${c}`];
  const h = HANCHE * T.sy;
  o.y = T.bodyY * BODY_Y_K + h * Math.cos(T.lean) - (CUISSE * Math.cos(a) + TIBIA[0] * Math.cos(b) + TIBIA[1] * Math.sin(b)) * T.sy;
  o.z = h * Math.sin(T.lean) - (CUISSE * Math.sin(a) + TIBIA[0] * Math.sin(b) - TIBIA[1] * Math.cos(b)) * T.sy;
  o.inc = b + T[`foot${c}`];
  return o;
}

// Profondeur (m) du point de semelle le plus bas sous le sol plat, pour une pose T (mélange marche et course)
export function enfoncement(T) {
  const hanche = T.bodyY * BODY_Y_K + HANCHE * Math.cos(T.lean) * T.sy;
  let bas = Infinity;
  for (const c of ['L', 'R']) {
    const a = T.lean + T[`thigh${c}`];
    const b = a + T[`shin${c}`];
    const p = b + T[`foot${c}`];
    const y = hanche - (CUISSE * Math.cos(a) + TIBIA[0] * Math.cos(b) + TIBIA[1] * Math.sin(b)) * T.sy - CHEVILLE * Math.cos(p);
    bas = Math.min(bas, y - Math.max(POINTE * Math.sin(p), -TALON * Math.sin(p)));
  }
  return Math.max(0, -bas);
}
