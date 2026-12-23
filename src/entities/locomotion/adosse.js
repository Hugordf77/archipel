// ADOSSÉ À UN ARBRE, PUIS DEBOUT (écran-titre, src/app/Titre.js) : assis par terre, le dos contre la racine, un genou
// relevé où pose le bras, l'autre jambe allongée ; au départ de la partie, il ramène la jambe, pousse sur le genou et sur
// le sol, porte son poids sur ses pieds et se redresse.
// La racine du personnage est entre ses pieds du début à la fin : seul le corps se déplace, rien ne glisse et le moteur le
// reprend sans saut. Calcul pur (tests/adosse.test.js) : Character.js l'applique.
//   adossePose(T, e, t) : articulations ; adosseOs(rig, j, e) : après applyJoints, pieds et mains à leur place.
//   e : { u : 0 assis → 1 debout, pente : inclinaison du dos (rad), assise : sol sous le bassin / sol sous les pieds (m) }
import * as THREE from 'three';
import { B, REST } from '../../models/personnage/commun.js';
import { ANKLE, BODY_Y_K, boneToRoot, reachHand, solveLeg } from './rig.js';

export const JAMBES = 0.32; // m : du bassin assis à la ligne des pieds
export const DUREE = 1.9; // s : pour se relever
const ASSIS = 0.115; // m : du sol au pivot du bassin
const HANCHES = REST[B.HIPS][1];
const PIED = Math.abs(REST[B.FOOT_R][0]);
const PIED_Z = REST[B.FOOT_R][2];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lisse = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const melange = (a, b, k) => a + (b - a) * k;
const cloche = (a, b, x) => Math.sin(clamp((x - a) / (b - a), 0, 1) * Math.PI) ** 2;

export function adossePose(T, e, t = 0) {
  const u = clamp(e.u || 0, 0, 1);
  const assis = 1 - lisse(0.08, 0.42, u); // le dos quitte l'arbre
  const leve = lisse(0.3, 0.92, u); // le bassin monte
  const avance = lisse(0.16, 0.78, u); // et vient au-dessus des pieds (d'abord : c'est ce qui l'allège)
  const souffle = Math.sin((t * Math.PI * 2) / 4.4);
  // dos incliné comme la racine, sans s'y coucher ; en se levant, le buste plonge vers l'avant puis se redresse
  const recul = clamp(e.pente ?? 0.35, 0.1, 0.5);
  const plonge = cloche(0.12, 0.95, u);
  const lean = -recul * 0.45 * assis;
  const hy = melange(ASSIS + (e.assise || 0), HANCHES, leve);
  const hz = melange(-JAMBES, 0, avance);
  T.lean = lean;
  T.bodyY = (hy - HANCHES * Math.cos(lean)) / BODY_Y_K;
  T.bodyZ = hz - HANCHES * Math.sin(lean);
  T.torsoX = -recul * 0.55 * assis + 0.62 * plonge + souffle * 0.012 * assis;
  T.sy = 1 + souffle * 0.006 * assis;
  // la tête reste droite et regarde au loin, de temps en temps ailleurs
  const balade = Math.sin(t * 0.31) * 0.22 + Math.sin(t * 0.13 + 1) * 0.16;
  T.neckX = -T.torsoX * 0.25 - lean * 0.4;
  T.headX = -T.torsoX * 0.45 - lean * 0.6 - 0.04 * assis + Math.sin(t * 0.23 + 2) * 0.04 * assis;
  T.headY = balade * assis;
  T.headZ = Math.sin(t * 0.17) * 0.05 * assis;
  // jambes et bras : la cinématique inverse les place ; ici, de quoi partir du bon côté
  T.thighL = T.thighR = -1.4 * (1 - leve);
  T.shinL = T.shinR = 1.5 * (1 - leve);
  T.armLX = 0.15 * assis - 0.35 * plonge;
  T.armRX = -0.7 * assis - 0.45 * plonge;
  T.foreL = melange(-0.15, -0.35, assis);
  T.foreR = melange(-0.15, -0.6, assis);
  T.armLZ = -0.2 - 0.2 * assis;
  T.armRZ = 0.2;
  return u < 0.04 ? 'content' : u < 0.7 ? 'neutre' : 'content';
}

const _p = new THREE.Vector3();
const _m = new THREE.Matrix4();

/** Pieds plantés, bras sur le genou, main au sol. Rend ce qui manque aux jambes pour atteindre leur place (m). */
export function adosseOs(rig, j, e) {
  const u = clamp(e.u || 0, 0, 1);
  const sol = e.assise || 0;
  let manque = 0;
  // les jambes rendues à l'animation une fois debout (les pieds y sont déjà)
  const w = 1 - lisse(0.9, 1, u);
  // assis, les genoux pointent vers le ciel ; debout, vers l'avant
  const haut = 1.35 * (1 - lisse(0.3, 0.8, u));
  // jambe pliée (côté x > 0) : pied à plat, il ne bouge plus
  manque = Math.max(manque, solveLeg(rig, 1, _p.set(PIED, ANKLE, PIED_Z), 0.12 * w, 0.1 * w, 0, w, 0, haut));
  // jambe allongée : le talon au sol, la pointe en l'air ; elle revient à côté de l'autre d'un petit pas
  const ramene = lisse(0.04, 0.34, u);
  const pas = cloche(0.04, 0.34, u) * 0.05;
  manque = Math.max(manque, solveLeg(rig, -1, _p.set(
    -melange(PIED + 0.05, PIED, ramene),
    melange(0.062 + sol * 0.3, ANKLE, ramene) + pas,
    melange(-JAMBES + 0.485, PIED_Z, ramene),
  ), -0.12 * (1 - ramene), -0.28 * (1 - ramene), -0.95 * (1 - ramene), w, 0, haut));
  // bras sur le genou relevé, puis la main y prend appui
  const genou = 1 - lisse(0.5, 0.84, u);
  if (genou > 0) {
    boneToRoot(rig, B.SHIN_R, _m);
    _p.setFromMatrixPosition(_m);
    _p.x += 0.015;
    _p.y += 0.06;
    _p.z += melange(0.055, -0.02, lisse(0.1, 0.35, u));
    reachHand(rig, j, 1, _p, genou);
  }
  // l'autre main à plat par terre, à côté de lui ; elle pousse, puis quitte le sol
  const terre = 1 - lisse(0.34, 0.6, u);
  if (terre > 0) reachHand(rig, j, -1, _p.set(-0.285, 0.055 + sol, -JAMBES + 0.03), terre);
  return manque;
}
