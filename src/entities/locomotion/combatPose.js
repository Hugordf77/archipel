// Poses de l'épée et des esquives (pures : ni THREE ni DOM). Chaque geste est une suite de poses clés sur
// notre squelette, en secondes, interpolées sans dépassement involontaire (cubique monotone) : la vitesse est
// nulle aux extrêmes (élan, bout du dépassement) et maximale au milieu de la frappe.
//
// Repère du personnage : avant = +z, SA gauche = +x. L'épée est dans la main de l'os HAND_R, à x > 0 : « côté
// épée » = +x. Lacets positifs : le corps se tourne vers le côté épée (l'épaule de l'épée recule).
//
// Une clé donne (angles en degrés pour les directions, rad pour le corps, m pour les hauteurs) :
//   bassin : [lacet, abaissement, roulis] ; buste : [lacet absolu, tangage, roulis] ; corps : [penché avant, roulis]
//   main : [azimut, élévation, portée] depuis l'épaule de l'épée (azimut 0 = devant, +90 = côté épée ; portée 1 =
//     bras tendu) ; lame : [azimut, élévation] de la pointe ; libre : comme main, pour l'autre bras
// Character.js pose les os du tronc, puis amène les mains, la lame et les pieds (rig.js, cinématique inverse).
import { BASE_TUNING } from './tuning.js';
import { BODY_Y_K } from '../../models/personnage/gabarit.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth01 = (t) => t * t * (3 - 2 * t);
const smooth = (a, b, x) => smooth01(clamp((x - a) / (b - a), 0, 1));
const RAD = Math.PI / 180;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------
// Pistes : cubique monotone (Fritsch-Carlson) par composante
const CANAUX = { bassin: 3, buste: 3, corps: 2, main: 3, lame: 2, libre: 3 };
// Décalage (s) de chaque canal : les hanches partent d'abord, puis le buste, le bras, et la lame fouette
const DECALAGE = { bassin: 0.03, corps: 0.02, buste: 0.015, libre: 0, main: 0, lame: -0.008 };

function piste(cles, canal, n) {
  const pts = cles.filter((c) => c[canal]);
  const x = pts.map((c) => c.t);
  const out = [];
  for (let k = 0; k < n; k++) {
    const y = pts.map((c) => c[canal][k]);
    const N = x.length;
    const d = [];
    for (let i = 0; i < N - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
    const m = new Array(N).fill(0);
    for (let i = 1; i < N - 1; i++) {
      if (d[i - 1] * d[i] <= 0) continue;
      const w1 = 2 * (x[i + 1] - x[i]) + (x[i] - x[i - 1]);
      const w2 = x[i + 1] - x[i] + 2 * (x[i] - x[i - 1]);
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
    out.push({ y, m });
  }
  return { x, out };
}

function lire(p, t, res) {
  const { x, out } = p;
  const N = x.length;
  const s = clamp(t, x[0], x[N - 1]);
  let i = 0;
  while (i < N - 2 && s > x[i + 1]) i++;
  const h = x[i + 1] - x[i];
  const u = (s - x[i]) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  for (let k = 0; k < out.length; k++) {
    const { y, m } = out[k];
    res[k] = y[i] * (2 * u3 - 3 * u2 + 1) + m[i] * h * (u3 - 2 * u2 + u) + y[i + 1] * (3 * u2 - 2 * u3) + m[i + 1] * h * (u3 - u2);
  }
  return res;
}

const creer = (cles) => Object.fromEntries(Object.entries(CANAUX).map(([c, n]) => [c, piste(cles, c, n)]));

// direction (azimut, élévation en degrés) → vecteur ; au-delà de 90° d'élévation, vers l'arrière par le haut
export function direction(az, el, out = [0, 0, 0]) {
  const a = az * RAD;
  const e = el * RAD;
  out[0] = Math.sin(a) * Math.cos(e);
  out[1] = Math.sin(e);
  out[2] = Math.cos(a) * Math.cos(e);
  return out;
}

// ---------------------------------------------------------------------------
// Coups au sol. e, f, r : élan, frappe, retour (tuning.js). `axe` : axe de rotation de la lame, qui oriente son
// tranchant ; `pied` : pied qui avance (+1 côté épée, −1 l'autre).
const BAS = { bassin: [0.05, 0.015, 0], buste: [0.06, 0.03, 0], corps: [0.02, 0], main: [34, -60, 0.88], lame: [18, -22], libre: [-38, -72, 0.9] };
const GESTES = [
  {
    // 1. diagonal : de l'épaule côté épée à la hanche opposée
    axe: [0.76, -0.65, 0],
    pied: 1,
    cles: (e, f, r) => [
      { t: 0, bassin: [0.28, 0.03, 0], buste: [0.5, -0.04, 0], corps: [0, 0], main: [98, 38, 0.8], lame: [120, 62], libre: [-18, -30, 0.7] },
      { t: e, bassin: [0.58, 0.045, 0.04], buste: [1.0, -0.16, -0.12], corps: [-0.05, 0], main: [108, 60, 0.94], lame: [138, 40], libre: [-8, -4, 0.85] },
      { t: e + f * 0.3, main: [62, 50, 1], lame: [78, 52] },
      { t: e + f * 0.62, bassin: [-0.2, 0.085, 0], buste: [-0.1, 0.14, 0], main: [4, 2, 1], lame: [16, 10], libre: [-70, -35, 0.7] },
      { t: e + f, bassin: [-0.42, 0.11, -0.03], buste: [-0.78, 0.28, 0.1], corps: [0.1, 0], main: [-44, -40, 0.97], lame: [-66, -36], libre: [-128, -40, 0.75] },
      { t: e + f + 0.07, bassin: [-0.46, 0.115, -0.03], buste: [-0.92, 0.3, 0.1], corps: [0.11, 0], main: [-58, -48, 0.95], lame: [-104, -30], libre: [-138, -38, 0.8] },
      { t: e + f + 0.12, main: [-56, -49, 0.94], lame: [-101, -31] },
      { t: e + f + r, ...BAS },
    ],
  },
  {
    // 2. latéral : repart du côté opposé, balaie à hauteur de poitrine jusqu'au côté épée
    axe: [0, 1, 0],
    pied: -1,
    cles: (e, f, r) => [
      { t: 0, bassin: [-0.42, 0.09, 0], buste: [-0.8, 0.16, 0], corps: [0.06, 0], main: [-58, -30, 0.9], lame: [-112, -14], libre: [-125, -35, 0.8] },
      { t: e, bassin: [-0.55, 0.075, 0], buste: [-0.98, 0.06, 0.04], corps: [0.02, 0], main: [-60, -8, 0.86], lame: [-138, 8], libre: [-130, -42, 0.8] },
      { t: e + f * 0.32, main: [-34, -5, 0.97], lame: [-84, 5] },
      { t: e + f * 0.62, bassin: [0.2, 0.09, 0], buste: [0.02, 0.1, 0], main: [22, -4, 1], lame: [2, 1], libre: [-108, -34, 0.85] },
      { t: e + f, bassin: [0.4, 0.095, 0], buste: [0.6, 0.06, -0.05], corps: [0.05, 0], main: [78, -5, 1], lame: [86, -2], libre: [-84, -28, 0.9] },
      { t: e + f + 0.08, bassin: [0.44, 0.09, 0], buste: [0.76, 0.04, -0.05], corps: [0.04, 0], main: [98, -9, 0.98], lame: [128, -5], libre: [-78, -30, 0.9] },
      { t: e + f + 0.13, main: [97, -11, 0.97], lame: [126, -7] },
      { t: e + f + r, ...BAS },
    ],
  },
  {
    // 3. diagonal inverse : remonte de la hanche côté épée à l'épaule opposée
    axe: [-0.62, -0.78, 0],
    pied: 1,
    cles: (e, f, r) => [
      { t: 0, bassin: [0.4, 0.1, 0], buste: [0.7, 0.1, 0], corps: [0.05, 0], main: [96, -28, 0.95], lame: [130, -16], libre: [-60, -35, 0.85] },
      { t: e, bassin: [0.46, 0.14, 0.03], buste: [0.82, 0.2, -0.1], corps: [0.08, 0], main: [100, -48, 0.94], lame: [146, -26], libre: [-26, -24, 0.8] },
      { t: e + f * 0.3, main: [60, -38, 1], lame: [82, -36] },
      { t: e + f * 0.62, bassin: [-0.12, 0.08, 0], buste: [0, 0.02, 0], main: [10, 4, 1], lame: [6, 0], libre: [-72, -30, 0.75] },
      { t: e + f, bassin: [-0.3, 0.03, -0.03], buste: [-0.5, -0.12, 0.08], corps: [-0.03, 0], main: [-30, 42, 0.98], lame: [-58, 42], libre: [-122, -35, 0.85] },
      { t: e + f + 0.08, bassin: [-0.34, 0.025, -0.03], buste: [-0.62, -0.15, 0.08], corps: [-0.04, 0], main: [-38, 50, 0.97], lame: [-88, 50], libre: [-130, -32, 0.88] },
      { t: e + f + 0.13, main: [-37, 49, 0.96], lame: [-86, 49] },
      { t: e + f + r * 0.62, main: [6, -10, 0.85], lame: [-24, 34] },
      { t: e + f + r, ...BAS },
    ],
  },
  {
    // 4. latéral ample : tout le corps se détend, genoux pliés, et la lame finit loin derrière
    axe: [0, 1, 0],
    pied: -1,
    cles: (e, f, r) => [
      { t: 0, bassin: [-0.4, 0.04, 0], buste: [-0.75, -0.06, 0], corps: [0, 0], main: [-42, 36, 0.93], lame: [-100, 36], libre: [-128, -32, 0.88] },
      { t: e, bassin: [-0.78, 0.11, 0], buste: [-1.28, 0.1, 0.06], corps: [0.03, 0], main: [-64, -8, 0.84], lame: [-156, 14], libre: [-138, -30, 0.9] },
      { t: e + f * 0.3, main: [-40, -8, 0.98], lame: [-96, 6] },
      { t: e + f * 0.6, bassin: [0.3, 0.12, 0], buste: [0.05, 0.16, 0], main: [24, -8, 1], lame: [0, -2], libre: [-100, -15, 0.95] },
      { t: e + f, bassin: [0.62, 0.14, 0], buste: [0.95, 0.12, -0.08], corps: [0.09, 0], main: [96, -8, 1], lame: [104, -5], libre: [-58, -8, 0.98] },
      { t: e + f + 0.1, bassin: [0.7, 0.14, 0], buste: [1.16, 0.09, -0.08], corps: [0.08, 0], main: [122, -12, 0.98], lame: [160, -8], libre: [-44, -10, 0.98] },
      { t: e + f + 0.19, bassin: [0.69, 0.135, 0], buste: [1.13, 0.09, -0.07], corps: [0.07, 0], main: [120, -14, 0.97], lame: [157, -10], libre: [-45, -14, 0.96] },
      { t: e + f + r, ...BAS },
    ],
  },
];

// Saut vertical : levé (t depuis l'appel), abattu (temps avant le sol), puis impact et retour (t depuis l'impact).
// Les bras sont courts et la tête large : les deux mains tiennent l'épée devant le front, lame dressée au-dessus.
const HAUT = { bassin: [0.02, -0.02, 0], buste: [0.2, -0.3, 0], corps: [-0.12, 0], main: [-26, 60, 1], lame: [0, 111], libre: [40, 40, 1] };
const IMPACT = { bassin: [0.06, 0.21, 0], buste: [0.16, 0.46, 0], corps: [0.16, 0], main: [-24, -40, 1], lame: [-4, -34], libre: [38, -48, 1] };
const leve = creer([
  { t: 0, bassin: [0.1, 0.1, 0], buste: [0.2, 0.2, 0], corps: [0.08, 0], main: [10, -40, 0.8], lame: [0, 20], libre: [20, -45, 0.8] },
  { t: 0.06, bassin: [0.08, 0.14, 0], buste: [0.2, 0.22, 0], corps: [0.08, 0], main: [0, -20, 0.85], lame: [0, 50], libre: [30, -30, 0.9] },
  { t: 0.24, ...HAUT, main: [-25, 58, 1], lame: [0, 100] },
  { t: 0.36, ...HAUT },
]);
const abat = creer([
  { t: 0, ...HAUT },
  { t: 0.35, bassin: [0.04, 0.02, 0], buste: [0.19, -0.02, 0], main: [-25, 42, 1], lame: [-1, 84] },
  { t: 0.7, bassin: [0.05, 0.08, 0], buste: [0.17, 0.24, 0], main: [-24, -4, 1], lame: [-2, 18] },
  { t: 1, ...IMPACT },
]);
const slamPiste = (T) => creer([
  { t: 0, ...IMPACT },
  { t: 0.05, bassin: [0.06, 0.235, 0], buste: [0.15, 0.52, 0], corps: [0.18, 0], main: [-24, -46, 0.98], lame: [-4, -42], libre: [38, -52, 1] },
  { t: 0.13, bassin: [0.06, 0.22, 0], buste: [0.15, 0.49, 0], corps: [0.17, 0], main: [-23, -44, 0.97], lame: [-4, -39], libre: [37, -51, 0.98] },
  { t: T.sautRetour * 0.72, bassin: [0.12, 0.1, 0], buste: [0.18, 0.18, 0], corps: [0.07, 0], main: [8, -48, 0.85], lame: [4, 4], libre: [-5, -50, 0.8] },
  { t: T.sautRetour, ...BAS },
]);

// Garde : de trois quarts, genoux fléchis, lame vers l'avant, main libre devant
export const GARDE = { bassin: [0.26, 0.055, 0], buste: [0.36, 0.1, 0], corps: [0.03, 0], main: [16, -34, 0.78], lame: [-8, 30], libre: [-30, -30, 0.66] };

const caches = new WeakMap();
function pistesDe(T) {
  let c = caches.get(T);
  if (!c) {
    c = { coups: GESTES.map((g, i) => creer(g.cles(T.coups[i].elan, T.coups[i].frappe, T.coups[i].retour))), slam: slamPiste(T) };
    caches.set(T, c);
  }
  return c;
}

// ---------------------------------------------------------------------------
// Valeurs d'un geste : rangées dans T (articulations) et X.arme (mains et lame, directions dans le repère du
// personnage avant le tour du salto)
export const creerArme = () => ({ main: [0, 0, 0], lame: [0, 0, 1], libre: [0, 0, 0], axe: null, deux: 0, bras: 1, brasLibre: 1 });
const V = { bassin: [0, 0, 0], buste: [0, 0, 0], corps: [0, 0], main: [0, 0, 0], lame: [0, 0], libre: [0, 0, 0] };

function poser(T, A) {
  const [by, drop, bz] = V.bassin;
  const [ty, tx, tz] = V.buste;
  // rig.js : lacet du bassin = hipsY − 0,4 · torsoY ; lacet du buste compté depuis le bassin
  T.torsoY = ty - by;
  T.hipsY = by + 0.4 * T.torsoY;
  T.hipsZ = bz;
  T.torsoZ = tz + bz * 0.7;
  T.torsoX = tx;
  T.bodyY = -drop / BODY_Y_K;
  T.lean = V.corps[0];
  T.bodyRoll = V.corps[1];
  // la tête garde la cible : elle défait le lacet et le tangage du buste
  const yaw = clamp(-ty, -1.15, 1.15);
  T.neckY = yaw * 0.35;
  T.headY = yaw * 0.65;
  const pitch = -(tx + T.lean) * 0.85;
  T.neckX = pitch * 0.4;
  T.headX = pitch * 0.6;
  T.neckZ = -tz * 0.4;
  T.headZ = -tz * 0.5;
  direction(V.main[0], V.main[1], A.main);
  direction(V.lame[0], V.lame[1], A.lame);
  direction(V.libre[0], V.libre[1], A.libre);
  for (let i = 0; i < 3; i++) {
    A.main[i] *= V.main[2];
    A.libre[i] *= V.libre[2];
  }
}

function lirePistes(P, t, lead = 1) {
  for (const c in CANAUX) lire(P[c], t + DECALAGE[c] * lead, V[c]);
}

const copier = (cle) => {
  for (const c in CANAUX) for (let i = 0; i < CANAUX[c]; i++) V[c][i] = cle[c][i];
};

// p : instantané du moteur (Player.loco) ; T : articulations au repos ; X : extras (arme, spin, lift, expr)
export function combatPose(p, T, X, famille) {
  const R = p.tuning || BASE_TUNING;
  const A = X.arme;
  A.axe = null;
  A.deux = 0;
  A.bras = A.brasLibre = 1;
  const t = p.t || 0;
  X.combat = true;
  X.expr = 'determine';
  if (famille === 'coup') {
    const n = clamp((p.coup || 1) - 1, 0, 3);
    lirePistes(pistesDe(R).coups[n], t);
    poser(T, A);
    A.axe = GESTES[n].axe;
  } else if (famille === 'saut') {
    const s = 1 - clamp((p.tti ?? 1) / R.sautFrappe, 0, 1);
    if (s > 0) lirePistes(abat, s, 0);
    else lirePistes(leve, p.leapOn && t < 0.06 ? 0.06 + t : t, 0);
    poser(T, A);
    A.axe = [1, 0, 0];
    A.deux = smooth(0.04, 0.18, t);
    // jambes : groupées en montant, tendues vers le sol à la frappe
    const g = smooth(0.06, 0.2, t) * (1 - smooth(0.3, 1, s));
    T.thighL = -0.35 - 0.95 * g;
    T.shinL = 0.5 + 1.1 * g;
    T.thighR = -0.15 - 0.35 * g;
    T.shinR = 0.6 + 1.0 * g;
    T.footL = T.footR = 0.25 * g;
  } else if (famille === 'impact') {
    lirePistes(pistesDe(R).slam, t, 0);
    poser(T, A);
    A.axe = [1, 0, 0];
    A.deux = 1 - smooth(0.16, 0.3, t);
  } else if (famille === 'garde') {
    copier(GARDE);
    const souffle = Math.sin((p.now || 0) * 2.4);
    const v = Math.hypot(p.v || 0, p.vLat || 0);
    const marche = clamp(v / 1.2, 0, 1);
    V.bassin[1] += 0.006 * souffle * (1 - marche) + (0.02 + 0.014 * Math.cos((p.phase || 0) * 2)) * marche;
    V.main[1] += 1.6 * souffle;
    V.lame[1] += 1.4 * Math.sin((p.now || 0) * 2.4 - 0.7);
    // le corps penche un peu vers où il va
    V.corps[0] += clamp((p.v || 0) * 0.035, -0.07, 0.09);
    V.corps[1] -= clamp((p.vLat || 0) * 0.03, -0.08, 0.08);
    poser(T, A);
    X.expr = 'concentre';
  } else if (famille === 'esquive') {
    // bond de côté : poussée, corps ramassé qui penche, réception souple sur la jambe extérieure
    const s = p.cote || 1;
    const D = R.esquiveTemps;
    const pousse = 1 - smooth(0, 0.09, t);
    const vol = smooth(0.03, 0.1, t) * (1 - smooth(0.24, 0.33, t));
    const recu = smooth(0.25, 0.33, t) * (1 - smooth(0.34, D + 0.02, t) * 0.5);
    copier(GARDE);
    V.bassin[1] = 0.055 + 0.07 * pousse * smooth(0, 0.03, t) + 0.015 * vol + 0.12 * recu;
    V.bassin[2] = s * (0.1 * vol - 0.06 * recu);
    V.buste[2] = s * (0.1 * vol - 0.12 * recu);
    V.buste[1] = 0.12 + 0.1 * recu;
    V.corps[1] = -s * (0.17 * smooth(0, 0.08, t) * (1 - smooth(0.16, 0.32, t))) + s * 0.07 * recu;
    V.main[1] += 10 * vol - 8 * recu;
    V.libre[0] -= 45 * vol + 20 * recu;
    V.libre[1] += 22 * vol;
    V.libre[2] = 0.66 + 0.25 * vol;
    poser(T, A);
  } else if (famille === 'salto') {
    const [t0, t1] = R.saltoVol;
    // genoux, impulsion bras levés, groupé, déplié, accroupi
    const appel = smooth(0, 0.06, t) * (1 - smooth(0.07, 0.13, t));
    const detente = smooth(0.06, 0.12, t) * (1 - smooth(0.14, 0.24, t));
    const groupe = smooth(0.13, 0.25, t) * (1 - smooth(t1 - 0.12, t1 - 0.01, t));
    const recu = smooth(t1 - 0.05, t1 + 0.02, t);
    copier(GARDE);
    V.bassin[0] *= 1 - groupe;
    V.bassin[1] = 0.055 * (1 - groupe) + 0.12 * appel - 0.02 * detente + 0.17 * recu;
    V.buste[0] = 0.36 * (1 - groupe);
    V.buste[1] = 0.1 + 0.18 * appel - 0.28 * detente + 0.35 * groupe + 0.22 * recu;
    V.corps[0] = 0.04 * appel - 0.1 * detente + 0.08 * recu;
    // la lame s'écarte du corps et le suit dans son tour
    V.main[0] += 44 * groupe + 14 * detente;
    V.main[1] += 46 * detente - 4 * groupe - 8 * recu;
    V.lame[0] += 78 * groupe + 20 * detente;
    V.lame[1] += 24 * detente - 34 * groupe - 8 * recu;
    V.libre[0] += 34 * groupe - 20 * recu;
    V.libre[1] += 60 * detente - 22 * groupe;
    V.libre[2] = 0.66 + 0.25 * detente + 0.1 * groupe;
    poser(T, A);
    // menton rentré en boule, regard devant à la réception
    T.headX += 0.28 * groupe;
    T.neckX += 0.14 * groupe;
    const lg = groupe;
    T.thighL = T.thighR = -0.35 * (1 - lg) - 1.95 * lg;
    T.shinL = T.shinR = 0.6 * (1 - lg) + 2.1 * lg;
    T.thighR += 0.12 * lg;
    T.footL = T.footR = 0.35 * lg;
    // tour complet en arrière : lancé, rapide groupé, freiné avant les pieds
    const u = clamp((t - (t0 + 0.005)) / (t1 - t0 - 0.02), 0, 1);
    X.spin = -TAU * (0.25 * u + 0.75 * smooth01(u));
    if (u >= 1) X.spin = 0;
    X.lift = 0.62;
    X.expr = 'effort';
  }
}

// ---------------------------------------------------------------------------
// Appuis : chaque pied est posé dans le monde et n'en bouge plus jusqu'à son pas suivant (aucun glissement) ; en
// l'air, il va de son dernier appui (repère du personnage) à l'endroit visé, trajet restant du geste compris.
// Côtés : +1 = pied côté épée (os FOOT_R), −1 = l'autre.
export const PIED = {
  ecart: 0.105, // demi-écart au repos
  garde: { 1: [0.13, -0.15, 0.55], [-1]: [-0.11, 0.13, -0.08], portee: 0.27 }, // x, z, ouverture de la pointe
  portee: 0.4, // m : au-delà, le pied posé se relève et rejoint
};
const pied = () => ({ x: 0, z: 0, yaw: 0, sol: false, u: 1, dur: 0.2, fx: 0, fy: 0, fz: 0, fyaw: 0, lx: 0, ly: 0, lz: 0, lyaw: 0, haut: 0.07, cible: [0, 0, 0] });
export const creerAppuis = () => ({ 1: pied(), [-1]: pied(), poids: 0, actif: false, geste: -1, etat: null, repos: 0 });

const COMBAT = new Set(['SLASH', 'SLAM', 'LEAP', 'GUARD', 'DODGE', 'FLIP']);

// où va chaque pied : [x, z, ouverture] visé (repère du personnage, au bout du geste)
function decoller(f, cible, dur, haut, suit = null) {
  f.suit = suit; // geste dont ce pas anticipe le trajet
  f.sol = false;
  f.u = 0;
  f.dur = Math.max(0.03, dur);
  f.haut = haut;
  f.fx = f.lx;
  f.fy = f.ly;
  f.fz = f.lz;
  f.fyaw = f.lyaw;
  f.cible = cible;
}

/**
 * Avance les appuis d'une image. p : instantané du moteur ; R : racine rendue { x, z, cap } ; mesure(cote, out) :
 * cheville actuelle (repère du personnage, hauteur au-dessus du sol) quand les appuis prennent la main ; sol(x, z) :
 * hauteur du sol sous un point, comptée depuis les pieds (pente). Remplit A[±1] : lx, ly, lz, lyaw ; A.poids.
 */
export function pasAppuis(A, p, R, dt, mesure, sol = () => 0) {
  const T = p.tuning || BASE_TUNING;
  const combat = COMBAT.has(p.state) && !p.swim;
  const air = p.state === 'LEAP' ? !!p.leapOn : p.state === 'FLIP' ? p.t > T.saltoVol[0] + 0.01 && p.t < T.saltoVol[1] - 0.015 : false;
  const v = Math.hypot(p.v || 0, p.vLat || 0);
  // retour au repos, épée en main : les pieds reviennent sous le corps à petits pas, puis l'animation reprend
  const repos = !combat && A.actif && p.state === 'IDLE' && v < 0.15 && A.repos < 0.8;
  const tient = (combat && !air) || repos;
  const c = Math.cos(R.cap);
  const s = Math.sin(R.cap);
  if (tient && !A.actif) {
    for (const k of [1, -1]) {
      const f = A[k];
      mesure(k, M);
      f.lx = M[0];
      f.ly = Math.max(0, M[1]);
      f.lz = M[2];
      f.lyaw = 0.12 * k;
      f.u = 1;
      f.sol = f.ly < 0.05;
      f.x = R.x + c * f.lx + s * f.lz;
      f.z = R.z - s * f.lx + c * f.lz;
      f.yaw = R.cap + f.lyaw;
    }
    A.actif = true;
    A.geste = -1;
    // à la réception d'un saut, les pieds sont déjà à leur place
    if (p.state === 'SLAM' || (p.state === 'FLIP' && p.t > 0.3)) {
      const rest = p.state === 'FLIP' ? -(p.reste || 0) : 0;
      for (const k of [1, -1]) {
        const f = A[k];
        const g = p.state === 'SLAM' ? [k * 0.14, k > 0 ? -0.13 : 0.12, k * 0.2] : [k * 0.125, k > 0 ? -0.05 : 0.07, k * 0.2];
        f.lx = g[0];
        f.lz = g[1] + rest;
        f.ly = 0;
        f.lyaw = g[2];
        f.sol = true;
        f.x = R.x + c * f.lx + s * f.lz;
        f.z = R.z - s * f.lx + c * f.lz;
        f.yaw = R.cap + f.lyaw;
      }
      A.poids = Math.max(A.poids, 0.5);
    }
  }
  const taux = tient ? (p.state === 'SLAM' || p.state === 'FLIP' ? 40 : 26) : air ? 30 : 14;
  A.poids += ((tient ? 1 : 0) - A.poids) * (1 - Math.exp(-taux * dt));
  if (!tient) {
    A.repos = 0;
    if (A.poids < 0.01 || air) {
      if (A.poids < 0.01) A.poids = 0;
      A.actif = false;
    }
  }
  A.repos = repos ? A.repos + dt : 0;
  const nouveau = combat && (A.geste !== p.coupId || A.etat !== p.state);
  A.geste = p.coupId;
  A.etat = p.state;
  const hop = p.hop || 0;
  for (const k of [1, -1]) {
    const f = A[k];
    // pied posé : sa place dans le monde, vue du personnage
    if (f.sol) {
      const dx = f.x - R.x;
      const dz = f.z - R.z;
      f.lx = c * dx - s * dz;
      f.lz = s * dx + c * dz;
      f.lyaw = wrap(f.yaw - R.cap);
      f.ly = sol(f.x, f.z) - hop;
    }
    if (nouveau) f.fait = 0;
    if (!tient) continue;
    plan(A, f, k, p, T, repos, v);
    if (!f.sol) {
      f.u = Math.min(1, f.u + dt / f.dur);
      const e = smooth01(f.u);
      // le pied se pose là où le corps va arriver ; pendant le bond de côté, il reste près du corps et ne va
      // chercher le sol qu'à la fin
      const trajet = f.suit === p.state ? p.reste || 0 : 0;
      f.lx = f.fx + (f.cible[0] - f.fx) * e + (p.state === 'DODGE' ? (p.cote || 0) * trajet * smooth(0.5, 1, f.u) : 0);
      f.lz = f.fz + (f.cible[1] - f.fz) * e + (p.state === 'SLASH' ? trajet * e : 0);
      f.lyaw = f.fyaw + wrap(f.cible[2] - f.fyaw) * e;
      const wx = R.x + c * f.lx + s * f.lz;
      const wz = R.z - s * f.lx + c * f.lz;
      const g = sol(wx, wz) - hop;
      f.ly = f.fy * (1 - e) + g * e + f.haut * Math.sin(Math.PI * Math.pow(f.u, 0.8));
      if (f.u >= 1) {
        f.sol = true;
        f.x = wx;
        f.z = wz;
        f.yaw = R.cap + f.lyaw;
        f.ly = g;
      }
    }
  }
  return A;
}
const M = [0, 0, 0];
const wrap = (a) => a - TAU * Math.round(a / TAU);
const BUT = { 1: [0, 0, 0], [-1]: [0, 0, 0] };

// décide des pas d'un pied selon le geste
function plan(A, f, k, p, T, repos, v) {
  const t = p.t || 0;
  if (p.state === 'SLASH') {
    const n = clamp((p.coup || 1) - 1, 0, 3);
    const C = T.coups[n];
    const ample = n === 3 ? 1.25 : 1;
    if (k === GESTES[n].pied) {
      // le pied qui avance : levé pendant l'élan, posé en pleine frappe
      const a = C.elan * 0.2;
      const b = C.elan + C.frappe * 0.55;
      if (!f.fait && t >= a) {
        f.fait = 1;
        decoller(f, but(k, k * 0.115, 0.19 * ample, k * 0.12), b - t, 0.075, 'SLASH');
      }
    } else {
      // l'autre pousse, puis suit d'un petit pas une fois le poids passé devant
      const a = C.elan + C.frappe * 0.45;
      if (!f.fait && (t >= a || Math.hypot(f.lx - k * 0.1, f.lz) > PIED.portee)) {
        f.fait = 1;
        decoller(f, but(k, k * 0.125, -0.17 * ample, k * 0.4), Math.max(0.09, C.elan + C.frappe + 0.07 - t), 0.045, 'SLASH');
      }
    }
    return;
  }
  if (p.state === 'DODGE') {
    const s = p.cote || 1;
    const fin = T.esquiveVol[1];
    const G = PIED.garde[k];
    if (k === s) {
      // jambe extérieure : va chercher le sol devant, reçoit le poids
      if (!f.fait && t >= 0.015) {
        f.fait = 1;
        decoller(f, but(k, s * 0.19, G[1] * 0.6, G[2]), fin - t, 0.05, 'DODGE');
      }
    } else if (!f.fait && t >= T.esquiveVol[0]) {
      // jambe d'appel : pousse jusqu'au bout, puis rejoint
      f.fait = 1;
      decoller(f, but(k, G[0] * 1.05, G[1], G[2]), T.esquiveTemps - 0.02 - t, 0.06, 'DODGE');
    }
    return;
  }
  if (p.state === 'GUARD') {
    const G = PIED.garde[k];
    if (v > 0.25) {
      // pas réglés sur la distance : appui la moitié du cycle, pied posé en avant du trajet
      const ph = (((p.phase || 0) / TAU + (k > 0 ? 0 : 0.5)) % 1 + 1) % 1;
      if (f.sol && ph < 0.5 && f.phase >= 0.5) f.phase = ph;
      if (f.sol && ph >= 0.5 && !(f.phase >= 0.5)) {
        const S = T.gardePas * 0.5;
        const gx = G[0] * 1.1 + ((p.vLat || 0) / v) * S;
        const gz = G[1] * 0.75 + ((p.v || 0) / v) * S;
        decoller(f, but(k, gx, gz, G[2]), Math.min(0.24, (T.gardePas / v) * 0.92), 0.06);
      }
      f.phase = ph;
      if (f.sol && Math.hypot(f.lx - G[0], f.lz - G[1]) > PIED.garde.portee) decoller(f, but(k, G[0], G[1], G[2]), 0.1, 0.05);
      return;
    }
    f.phase = 0;
    station(A, f, k, G, 0.16);
    return;
  }
  if (repos) station(A, f, k, REPOS[k], 0.17);
}
const REPOS = { 1: [PIED.ecart, 0.029, 0], [-1]: [-PIED.ecart, 0.029, 0] };

// immobile : un pied loin de sa place y va d'un pas, l'autre attend son tour
function station(A, f, k, G, dur) {
  if (!f.sol || !A[-k].sol) return;
  const d = Math.hypot(f.lx - G[0], f.lz - G[1]);
  const autre = A[-k];
  const H = G === REPOS[k] ? REPOS[-k] : PIED.garde[-k];
  if (d > 0.035 && d >= Math.hypot(autre.lx - H[0], autre.lz - H[1]) - 1e-6) decoller(f, but(k, G[0], G[1], G[2]), dur, 0.045);
}

function but(k, x, z, yaw) {
  const b = BUT[k];
  b[0] = x;
  b[1] = z;
  b[2] = yaw;
  return b;
}
