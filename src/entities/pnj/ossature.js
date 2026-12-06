// Ossature des PNJ : le squelette du héros (models/personnage/commun.js : B, PARENT, REST), mêmes os, même
// hiérarchie, mêmes animations ; seules changent les échelles d'os. Chaque os reçoit une échelle [x, y, z]
// (y : le long du membre au repos, x et z : l'épaisseur) ; les pivots sont reportés de parent en enfant
// (un enfant s'éloigne de son parent selon l'échelle du parent) et les sommets de chaque os sont portés
// autour de son pivot (remapper). Les rotations des animations (locomotion/pose.js, rig.js applyJoints)
// s'appliquent telles quelles.
//
// Âges (hauteur au sommet du crâne, rapportée à l'adulte = le héros) : enfant 0,62 à tête plus grosse,
// ado 0,85, adulte 1, aîné 0,95 voûté. Corpulences : fine, moyenne, ronde, trapue (largeur du buste,
// épaisseur des membres, ventre, longueur des jambes). Le génome ajoute sa taille (± 6 %) et la voûte.
import { B, PARENT, REST, GABARIT } from '../../models/personnage/commun.js';
import { CORPS_ADULTE, HAUTEUR_ADULTE } from '../../models/personnage/gabarit.js';

// tete : échelle de la tête et des cheveux (uniforme) ; jambes : longueur des jambes en plus de l'échelle
// du corps ; epaules : largeur du buste ; mains, pieds : taille relative ; voute : courbure du dos (rad)
// au maximum de la démarche (genome.demarche.voute = 1)
export const AGES = {
  enfant: { hauteur: 0.62, tete: 0.84, jambes: 0.9, epaules: 0.94, mains: 1.14, pieds: 1.08, voute: 0 },
  ado: { hauteur: 0.85, tete: 0.93, jambes: 1.04, epaules: 0.97, mains: 1.04, pieds: 1.02, voute: 0 },
  adulte: { hauteur: 1, tete: 1, jambes: 1, epaules: 1, mains: 1, pieds: 1, voute: 0.06 },
  aine: { hauteur: 0.95, tete: 0.98, jambes: 0.97, epaules: 0.98, mains: 1, pieds: 1, voute: 0.45 },
};
// largeur : buste et bassin (x) ; membres : épaisseur des bras et des jambes ; ventre : buste en avant
// (z, en part) ; jambes : longueur
export const CORPULENCES = {
  fine: { largeur: 0.88, membres: 0.86, ventre: 0, jambes: 1.02 },
  moyenne: { largeur: 1, membres: 1, ventre: 0, jambes: 1 },
  ronde: { largeur: 1.17, membres: 1.1, ventre: 0.14, jambes: 0.98 },
  trapue: { largeur: 1.1, membres: 1.2, ventre: 0.04, jambes: 0.9 },
};

// os de la tête (échelle de la tête), du buste, des bras et des jambes
const TETE = [B.HEAD, B.HAIR_A, B.HAIR_B, B.HAIR_C, B.HAIR_D];
const BUSTE = [B.TORSO, B.SCARF, B.SCARF_B, B.BAG];
const BRAS = [B.ARM_L, B.FORE_L, B.ARM_R, B.FORE_R];
const JAMBES = [B.THIGH_L, B.SHIN_L, B.THIGH_R, B.SHIN_R];

// Sommet du crâne (sans les cheveux) et point du sol sous le pied, dans les positions du héros (REST)
const HC = GABARIT.HC;
const SOMMET = [0, HC + GABARIT.FACE.R * GABARIT.FACE.SY, 0];
const SOL = [REST[B.FOOT_L][0], 0, REST[B.FOOT_L][2]];
// hauteur d'un adulte : celle du héros d'avant la planche du 06/12/2026 (les PNJ gardent leur taille quand les
// proportions du héros changent ; le chibi garde la sienne)
export const HAUTEUR_HEROS = GABARIT.nom === 'chibi' ? SOMMET[1] : HAUTEUR_ADULTE;

// kc se compte sur le corps du héros ; la foulée (vitesse de marche) sur celui d'un adulte
const FOULEE = GABARIT.nom === 'chibi' ? 1 : GABARIT.corps / CORPS_ADULTE;

// Répartition de la voûte entre le buste, le cou et la tête (la tête se relève pour regarder devant)
export const VOUTE = { torse: 0.75, cou: 0.45, tete: -0.95 };

// échelles d'os pour une échelle du corps kc
function echelles(kc, a, c, taille) {
  const L = c.largeur * a.epaules;
  const M = c.membres;
  const j = a.jambes * c.jambes;
  const S = REST.map(() => [kc, kc, kc]);
  S[B.HIPS] = [kc * L, kc, kc * L * (1 + c.ventre * 0.5)];
  for (const b of BUSTE) S[b] = [kc * L, kc, kc * L * (1 + c.ventre)];
  S[B.NECK] = [kc * M, kc, kc * M];
  for (const b of BRAS) S[b] = [kc * M, kc, kc * M];
  for (const b of [B.HAND_L, B.HAND_R]) S[b] = [kc * M * a.mains, kc * a.mains, kc * M * a.mains];
  for (const b of JAMBES) S[b] = [kc * M, kc * j, kc * M];
  for (const b of [B.FOOT_L, B.FOOT_R]) S[b] = [kc * M * a.pieds, kc * a.pieds, kc * a.pieds];
  S[B.SKIRT] = [kc * L, kc * j, kc * L * (1 + c.ventre * 0.5)];
  const t = a.tete * taille ** 0.3;
  for (const b of TETE) S[b] = [t, t, t];
  return S;
}

// ordre parent avant enfant
const ORDRE = (() => {
  const out = [];
  const vu = new Set();
  const visite = (i) => {
    if (vu.has(i)) return;
    if (PARENT[i] >= 0) visite(PARENT[i]);
    vu.add(i);
    out.push(i);
  };
  REST.forEach((_, i) => visite(i));
  return out;
})();

// un point du repère du héros porté par l'os b
export function porte(b, v, S, P) {
  return [0, 1, 2].map((k) => P[b][k] + S[b][k] * (v[k] - REST[b][k]));
}

// pivots reportés de parent en enfant, puis posés au sol (le point SOL du pied en y = 0)
function pivots(S) {
  const P = REST.map(() => [0, 0, 0]);
  for (const i of ORDRE) {
    const p = PARENT[i];
    P[i] = p < 0 ? [...REST[i]] : [0, 1, 2].map((k) => P[p][k] + S[p][k] * (REST[i][k] - REST[p][k]));
  }
  const sol = porte(B.FOOT_L, SOL, S, P);
  for (const p of P) p[1] -= sol[1];
  return P;
}

// rotation d'un point autour d'un pivot, dans le plan (y, z) : angle > 0 penche vers l'avant (+z)
function tourne([x, y, z], [, py, pz], a) {
  const dy = y - py;
  const dz = z - pz;
  return [x, py + dy * Math.cos(a) - dz * Math.sin(a), pz + dy * Math.sin(a) + dz * Math.cos(a)];
}

// hauteur du sommet du crâne, dos voûté de v (rad) : buste, cou et tête tournés autour de leurs pivots
function hauteur(S, P, v) {
  let top = porte(B.HEAD, SOMMET, S, P);
  if (!v) return top[1];
  const torse = P[B.TORSO];
  let cou = P[B.NECK];
  let tete = P[B.HEAD];
  const at = v * VOUTE.torse;
  cou = tourne(cou, torse, at);
  tete = tourne(tete, torse, at);
  top = tourne(top, torse, at);
  const an = v * VOUTE.cou;
  tete = tourne(tete, cou, an);
  top = tourne(top, cou, an);
  top = tourne(top, tete, v * VOUTE.tete);
  return top[1];
}

// Proportions d'un génome (ou de { age, corpulence, taille, demarche }) : échelles S et pivots P des 24 os,
// échelle du corps kc, foulee (1 pour un adulte moyen) et échelle de la tête, voûte (rad), hauteur obtenue et visée (m, sommet du crâne sans les
// cheveux, dos voûté compris)
export function proportions(g) {
  const a = AGES[g.age] || AGES.adulte;
  const c = CORPULENCES[g.corpulence] || CORPULENCES.moyenne;
  const taille = g.taille ?? 1;
  const voute = a.voute * (g.demarche?.voute ?? (g.age === 'aine' ? 1 : 0));
  const cible = HAUTEUR_HEROS * a.hauteur * taille;
  // l'échelle du corps kc qui donne la hauteur visée (presque linéaire en kc : méthode de la sécante)
  const h = (kc) => {
    const S = echelles(kc, a, c, taille);
    return hauteur(S, pivots(S), voute);
  };
  let k0 = 0.5;
  let k1 = 1;
  let h0 = h(k0);
  let h1 = h(k1);
  for (let i = 0; i < 5 && Math.abs(h1 - cible) > 1e-5; i++) {
    const k2 = k1 + ((cible - h1) * (k1 - k0)) / (h1 - h0);
    k0 = k1;
    h0 = h1;
    k1 = k2;
    h1 = h(k1);
  }
  const S = echelles(k1, a, c, taille);
  const P = pivots(S);
  return { S, P, kc: k1, foulee: k1 * FOULEE, tete: S[B.HEAD][0], voute, hauteur: h1, cible };
}

// Porte une géométrie skinnée (positions du héros, attribut skinIndex) aux proportions : chaque sommet
// suit l'échelle de son os principal autour du pivot ; les normales suivent l'échelle inverse.
export function remapper(geo, prop) {
  const { S, P } = prop;
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const si = geo.attributes.skinIndex;
  for (let i = 0; i < pos.count; i++) {
    const b = si.getX(i);
    const s = S[b];
    const p0 = REST[b];
    const p1 = P[b];
    pos.setXYZ(i, p1[0] + s[0] * (pos.getX(i) - p0[0]), p1[1] + s[1] * (pos.getY(i) - p0[1]), p1[2] + s[2] * (pos.getZ(i) - p0[2]));
    if (nor) {
      const nx = nor.getX(i) / s[0];
      const ny = nor.getY(i) / s[1];
      const nz = nor.getZ(i) / s[2];
      const l = Math.hypot(nx, ny, nz) || 1;
      nor.setXYZ(i, nx / l, ny / l, nz / l);
    }
  }
  pos.needsUpdate = true;
  if (nor) nor.needsUpdate = true;
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}
