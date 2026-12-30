// Banc des coups et des esquives : vrai Player et vrai Character sur un sol donné, pilotés image par image.
import * as THREE from 'three';
import { installCanvasStub } from './canvas.js';
import { B, REST, GABARIT } from '../../src/models/personnage/index.js';
import { LAME } from '../../src/entities/character/epeeEnMain.js';

installCanvasStub();
export const X0 = 300;
export const Z0 = 300;
export const SOL = 5;

export async function banc({ fps = 60, sol = () => SOL, obstacles = [], cap = 0 } = {}) {
  const { Player } = await import('../../src/entities/Player.js');
  const { Character } = await import('../../src/entities/character/Character.js');
  const nav = await import('../../src/world/navigation.js');
  nav.setObstacles([...obstacles]);
  nav.setGroundProvider(sol);
  const c = new Character();
  const p = new Player(c);
  p.place(X0, Z0, cap);
  const dt = 1 / fps;
  const b = { p, c, dt, t: 0, events: [] };
  const move = new THREE.Vector3();
  // entrées relatives au cap de départ : dir [côté (+ = sa gauche), avant]
  b.pas = (o = {}) => {
    const [x, z] = o.dir || [0, 0];
    move.set(Math.cos(cap) * x + Math.sin(cap) * z, 0, -Math.sin(cap) * x + Math.cos(cap) * z);
    if (o.att) p.attaquer();
    p.update(dt, { move, jump: !!o.saut, jumpHeld: !!o.saut, roll: !!o.roule, guard: !!o.garde, sprint: !!o.sprint, armed: o.armed, menace: o.menace });
    b.t += dt;
    b.events.push(...p.events.map((e) => ({ ...e, t: b.t })));
    p.events.length = 0;
  };
  // script : { t: entrée ponctuelle }, tenu : entrée permanente ; chaque : appelé à chaque image
  b.jouer = (duree, { tenu = {}, appuis = [], chaque = null } = {}) => {
    const t0 = b.t;
    const reste = [...appuis];
    for (let i = 0; i < Math.round(duree * fps); i++) {
      const o = { ...tenu };
      while (reste.length && b.t - t0 >= reste[0][0] - 1e-9) Object.assign(o, reste.shift()[1]);
      b.pas(o);
      chaque?.(b);
    }
  };
  b.jouer(1);
  b.events.length = 0;
  b.t = 0;
  // avance (m) et côté (m, + = sa gauche) depuis le départ
  b.avance = () => (p.pos.x - X0) * Math.sin(cap) + (p.pos.z - Z0) * Math.cos(cap);
  b.cote = () => (p.pos.x - X0) * Math.cos(cap) - (p.pos.z - Z0) * Math.sin(cap);
  return b;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _l = new THREE.Line3();
const os = (c, i, out) => out.setFromMatrixPosition(c.bones[i].matrixWorld);

// Plus petit jour (m) entre la lame et chaque partie du corps (< 0 : dedans). Tête : crâne sans les mèches.
export function jourLame(c) {
  if (!c.epee.sortie) return null;
  c.root.updateMatrixWorld(true);
  const jour = { tete: Infinity, tronc: Infinity, jambes: Infinity, bras: Infinity };
  const base = new THREE.Vector3();
  const pointe = new THREE.Vector3();
  c.backSword.localToWorld(base.set(0, LAME.talon, 0));
  c.backSword.localToWorld(pointe.set(0, LAME.pointe, 0));
  const centre = c.bones[B.HEAD].localToWorld(new THREE.Vector3(0, GABARIT.HC - REST[B.HEAD][1], 0));
  const capsule = (i, j, r, ajout = null) => {
    _l.set(os(c, i, _a), ajout || os(c, j, _b));
    _l.closestPointToPoint(_p, true, _q);
    return _q.distanceTo(_p) - r;
  };
  for (let k = 0; k <= 12; k++) {
    _p.lerpVectors(base, pointe, k / 12);
    jour.tete = Math.min(jour.tete, _p.distanceTo(centre) - 0.165);
    jour.tronc = Math.min(jour.tronc, capsule(B.HIPS, B.NECK, 0.115));
    for (const [h, g, f] of [[B.THIGH_L, B.SHIN_L, B.FOOT_L], [B.THIGH_R, B.SHIN_R, B.FOOT_R]]) jour.jambes = Math.min(jour.jambes, capsule(h, g, 0.07), capsule(g, f, 0.055));
    jour.bras = Math.min(jour.bras, capsule(B.ARM_L, B.FORE_L, 0.04), capsule(B.FORE_L, B.HAND_L, 0.035));
  }
  return jour;
}

// Avant de chaque pied (là où il appuie), en coordonnées absolues
export function avantPied(c, k, out = new THREE.Vector3()) {
  return c.bones[k > 0 ? B.FOOT_R : B.FOOT_L].localToWorld(out.set(0, -REST[B.FOOT_R][1], 0.085));
}
