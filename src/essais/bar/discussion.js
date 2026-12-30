// Guilhem et Barnabé devant l'entrée du bar, dans le monde blanc seulement (demande de l'utilisateur, 24/12/2026) : face à
// face, à droite du perron, hors du chemin de la porte. Chacun parle à son tour avec les mains, l'autre écoute et hoche la
// tête ; ils jettent un œil au joueur qui approche. Le corps, le regard et les clignements sont ceux de PnjSculpte.
import * as THREE from 'three';
import { PnjSculpte } from '../../entities/pnj/PnjSculpte.js';
import { B } from '../../models/personnage/commun.js';
import { GENOME as GUILHEM } from '../../models/pnj/guilhem/genome.js';
import { GENOME as BARNABE } from '../../models/pnj/vieux-villageois/genome.js';
import { addObstacle } from '../../world/navigation.js';
import { PLACES } from './plan.js';

const GENOMES = [GUILHEM, BARNABE];
export const TOUR = [3.2, 6]; // durée d'une prise de parole (s)
const COUP_OEIL = { distance: 3.2, dure: 1.6, pause: 6 };
const { lerp, smoothstep, damp } = THREE.MathUtils;

export class Discussion {
  constructor(scene) {
    this.t = 0;
    this.parle = 0;
    this.reste = TOUR[0];
    this.oeil = -COUP_OEIL.pause; // > 0 : ils regardent le joueur ; < 0 : pas avant
    this.gens = PLACES.map((p, i) => {
      const q = PLACES[1 - i];
      const pnj = new PnjSculpte(GENOMES[i]);
      const face = Math.atan2(q.x - p.x, q.z - p.z);
      pnj.root.position.set(p.x, 0, p.z);
      // cap 0 : vers la rue (+z)
      pnj.root.rotation.y = face - Math.sign(face) * p.ouvert;
      pnj.root.updateMatrixWorld(true);
      scene.add(pnj.root);
      return { ...p, pnj, voix: 0, tete: new THREE.Vector3(p.x, pnj.prop.hauteur * 0.9, p.z), obstacle: addObstacle({ x: p.x, z: p.z, r: p.r }) };
    });
  }

  // un grand bruit : tous deux se tournent vers le joueur, s secondes
  voir(s) {
    this.surpris = s;
  }

  update(dt, joueur) {
    this.surpris = Math.max(0, (this.surpris ?? 0) - dt);
    this.t += dt;
    this.reste -= dt;
    if (this.reste <= 0) {
      this.parle = 1 - this.parle;
      this.reste = lerp(...TOUR, 0.5 + 0.5 * Math.sin(this.t * 12.9));
    }
    const pres = joueur && Math.hypot(joueur.x - (PLACES[0].x + PLACES[1].x) / 2, joueur.z - PLACES[0].z) < COUP_OEIL.distance;
    this.oeil -= dt;
    if (pres && this.oeil < -COUP_OEIL.pause) this.oeil = COUP_OEIL.dure;
    this.gens.forEach((g, i) => {
      const autre = this.gens[1 - i];
      // celui qui écoute regarde le joueur, celui qui parle garde son voisin des yeux
      const voitJoueur = !!joueur && (this.surpris > 0 || (this.oeil > 0 && this.parle !== i));
      g.pnj.regarder(voitJoueur ? _j.set(joueur.x, joueur.y + 1.35, joueur.z) : autre.tete);
      g.pnj.update(dt, 0);
      g.voix = damp(g.voix, this.parle === i && !this.surpris ? 1 : 0, 3, dt);
      gestes(g, this.t + i * 4.7, voitJoueur);
      g.pnj.root.updateMatrixWorld();
    });
  }
}
const _j = new THREE.Vector3();

// ajoutés à la pose que PnjSculpte vient d'écrire ; bras : x négatif, vers l'avant
function gestes({ pnj, voix, main }, t, ailleurs) {
  const b = pnj.bones;
  // les phrases : la main monte, bat la mesure, redescend
  const phrase = voix * smoothstep(Math.sin(t * 0.9) + 0.35 * Math.sin(t * 2.3), -0.5, 0.6);
  const mesure = Math.sin(t * 4.1) * 0.6 + Math.sin(t * 6.7 + 1) * 0.4;
  const second = voix * smoothstep(Math.sin(t * 0.53 + 2), 0.2, 0.9);
  const [bras, avant, poignet] = main > 0 ? [B.ARM_R, B.FORE_R, B.HAND_R] : [B.ARM_L, B.FORE_L, B.HAND_L];
  const [bras2, avant2] = main > 0 ? [B.ARM_L, B.FORE_L] : [B.ARM_R, B.FORE_R];
  b[bras].rotation.x -= phrase * (0.34 + 0.07 * mesure);
  b[avant].rotation.x -= phrase * (1.05 + 0.2 * mesure);
  b[poignet].rotation.x -= phrase * 0.18 * mesure;
  b[bras2].rotation.x -= second * 0.16;
  b[avant2].rotation.x -= second * (0.6 + 0.1 * mesure);
  // la tête accompagne la parole ; celui qui écoute hoche de temps en temps
  const ecoute = (1 - voix) * (ailleurs ? 0 : 1) * smoothstep(Math.sin(t * 0.8 + 1), 0.55, 0.95);
  b[B.HEAD].rotation.x += voix * 0.035 * mesure + ecoute * 0.09 * (0.5 - 0.5 * Math.cos(t * 7));
  b[B.HEAD].rotation.z += voix * 0.04 * Math.sin(t * 1.3);
  b[B.TORSO].rotation.x += voix * 0.03 + 0.012 * mesure * voix;
  b[B.TORSO].rotation.y += voix * 0.05 * Math.sin(t * 0.9 + 0.6);
}
