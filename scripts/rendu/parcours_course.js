// Parcours de référence de la course et des virages : le vrai Player (moteur, sol, pas) sur un sol simple, rejoués à
// l'identique pour les mesures (mesure_course.js), les planches d'images (course.js) et les tests (virages.test.js).
import * as THREE from 'three';
import { Player } from '../../src/entities/Player.js';
import { setGroundProvider, setObstacles } from '../../src/world/navigation.js';

export const X0 = 300; // loin de l'île de départ : le sol vient du fournisseur ci-dessous
export const Z0 = 300;
export const SOL = 30; // m : la descente reste loin au-dessus de la mer
const D = Math.PI / 180;

// ordre(t) : { a : cap demandé (rad), m : inclinaison du stick, s : sprint } ; pente : tangente vers +z ; de, a : partie
// mesurée (s)
export const PARCOURS = {
  droit: { dur: 4, de: 1.5, ordre: () => ({ a: 0, m: 1 }) },
  sprint: { dur: 4.5, de: 2.2, ordre: () => ({ a: 0, m: 1, s: true }) },
  marche: { dur: 4, de: 1.5, ordre: () => ({ a: 0, m: 0.5 }) },
  large: { dur: 5, de: 2, ordre: (t) => ({ a: Math.max(0, t - 1.5) * 0.9, m: 1 }) },
  cercle: { dur: 5, de: 2, ordre: (t) => ({ a: Math.max(0, t - 1.5) * 2.2, m: 1 }) },
  largeSprint: { dur: 5.5, de: 2.6, ordre: (t) => ({ a: Math.max(0, t - 2) * 0.9, m: 1, s: true }) },
  serre: { dur: 3, de: 1.5, ordre: (t) => ({ a: t > 1.5 ? 90 * D : 0, m: 1 }) },
  serreSprint: { dur: 3.8, de: 2, ordre: (t) => ({ a: t > 2 ? 90 * D : 0, m: 1, s: true }) },
  diagonale: { dur: 3, de: 1.5, ordre: (t) => ({ a: t > 1.5 ? 45 * D : 0, m: 1 }) },
  demiTour: { dur: 3, de: 1.5, ordre: (t) => ({ a: t > 1.5 ? 180 * D : 0, m: 1 }) },
  demiTourSprint: { dur: 3.8, de: 2, ordre: (t) => ({ a: t > 2 ? 180 * D : 0, m: 1, s: true }) },
  zigzag: { dur: 5, de: 1.5, ordre: (t) => ({ a: t > 1.5 ? (Math.floor((t - 1.5) / 0.55) % 2 ? -45 : 45) * D : 0, m: 1 }) },
  zigzagSprint: { dur: 5.6, de: 2, ordre: (t) => ({ a: t > 2 ? (Math.floor((t - 2) / 0.7) % 2 ? -45 : 45) * D : 0, m: 1, s: true }) },
  departArret: { dur: 3, de: 0.5, ordre: (t) => ({ a: 0, m: t > 0.5 && t < 1.8 ? 1 : 0 }) },
  montee: { dur: 4, de: 1.5, pente: 0.36, ordre: () => ({ a: 0, m: 1 }) },
  descente: { dur: 4, de: 1.5, pente: -0.36, ordre: () => ({ a: 0, m: 1 }) },
  allures: { dur: 6, de: 0.5, ordre: (t) => ({ a: 0, m: t < 1.5 ? 0.5 : 1, s: t > 3.2 }) },
};

const faux = () => ({
  root: { position: new THREE.Vector3(), rotation: { y: 0 } },
  pose: 'idle', busy: false, setPose(p) { this.pose = p; }, update() {}, bounce() {},
});

// Rejoue un parcours ; image(p, t, dt) après chaque image. personnage : un Character, ou rien (mesures sans rendu)
export function rejouer(nom, image, { fps = 60, personnage = null, profil = null } = {}) {
  const P = PARCOURS[nom];
  setObstacles([]);
  setGroundProvider((x, z) => SOL + (P.pente || 0) * (z - Z0));
  const p = new Player(personnage || faux());
  if (profil) p.setProfile(profil);
  p.place(X0, Z0, 0);
  p.sync();
  const intent = { move: new THREE.Vector3(), sprint: false };
  const n = Math.round(P.dur * fps);
  for (let i = 0; i < n; i++) {
    const t = i / fps;
    const o = P.ordre(t);
    intent.move.set(Math.sin(o.a) * o.m, 0, Math.cos(o.a) * o.m);
    intent.sprint = !!o.s;
    p.update(1 / fps, intent);
    image?.(p, t, 1 / fps, o);
  }
  return p;
}
