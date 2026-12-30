// Le vrai rendu du jeu dans le monde blanc (24/12/2026, demande de l'utilisateur : « met le moteur shader du jeu pour voir ») : le cycle
// du jour (daycycle.js), le ciel et ses nuages (sky.js), les réglages du rendu réaliste tels que le jeu les a. Rien n'est recopié ni
// changé dans le jeu. Murs et toit portent leur ombre : le jour n'entre que par les fenêtres et les portes.
// Touche L : rendu du jeu ou lumière blanche neutre (lumiere.js) ; touche T : heure suivante ; ?t=19 : heure au départ ; ?neutre.
import * as THREE from 'three';
import { U, LAYER_SHADOW } from '../../core/globals.js';
import { DayCycle } from '../../world/env/daycycle.js';
import { Sky } from '../../world/env/sky.js';
import { brancherJour, brancherRayons, DANS, J, POUSSIERE, RAYONS, taches } from './jour.js';
import { COTES, SOL } from './plan.js';
import { eclairer, FOND } from './lumiere.js';

export const HEURES = [8.4, 12.5, 17.3, 19, 22];
const DEPART = 17.3; // le soleil passe par la porte, les fenêtres de la rue et du coin
const RUE = (-50 * Math.PI) / 180; // la rue regarde le sud-ouest : le soleil de l'après-midi entre de face
const DEMI = 13; // demi-côté (m) de la carte d'ombre, calée sur le bar : croisillons et doigts nets, rien qui scintille
const PRE = 0x5d6440; // sol du dehors : blanc, il éblouirait au soleil
// bois cuits sombres pour la lumière blanche : sous le ciel bleu du jeu, ils viraient au violet
const CHAUD = [1.24, 1.17, 1.05];
// l'œil s'habitue à la pénombre : exposition de jour dehors (celle du jeu) et dedans
const EXPO = [1.12, 2];
const LAMPE = new THREE.Color(1.0, 0.72, 0.38).multiplyScalar(0.62); // dix lampes se cumulent : plus douces que celles des rues
const BOIS = new THREE.Color(0.55, 0.47, 0.39); // lumière renvoyée par le plancher
// la nuit, le jeu éclaire autour de dix points au plus : comptoir, tables, piste, coin des échecs, entrée
const [xa, xb] = COTES.axes.x;
const [za, zb] = COTES.axes.z;
export const FLAMMES = [
  [xa, 2.3, za], [xb, 2.3, za], [xa, 2.3, zb], [xb, 2.3, zb], [5, 2.1, 1.7], [5, 2.1, 4], [0, 2.4, -3.4], [-6.4, 2.1, -3], [-5.4, 2.2, 1.8], [-0.5, 2.3, 4.6],
].map(([x, y, z]) => [x, SOL + y, z]);

const HAUT = new THREE.Vector3(0, 1, 0);

export class Moteur {
  // depart : réglages du pipeline avant eclairer (reglagesDuJeu)
  constructor({ pipeline, renderer, scene, maquette, sol, depart }) {
    Object.assign(this, { pipeline, scene, sol, depart, actif: false });
    this.murs = maquette.children.filter((m) => /-clair$/.test(m.name));
    this.jour = new DayCycle();
    this.jour.override ??= DEPART;
    this.oeil = 0; // 0 dehors, 1 dedans
    this.teintes = new Set();
    this.centre = new THREE.Vector3(0, SOL + 1.5, 0);
    brancherRayons(pipeline);
    this.ciel = new Sky();
    this.ciel.prepare(renderer);
    FLAMMES.forEach((p, i) => U.uLanternPos.value[i].set(...p));
  }

  // matières à images cuites (murs, sol, meubles), sauf l'enduit ; les meubles arrivent après l'ouverture
  teinter() {
    this.scene.traverse((o) => {
      const c = o.material?.userData?.cuite && o.material.uniforms.uColor.value;
      if (c && c.r === c.b) this.teintes.add(c);
    });
    for (const c of this.teintes) c.setRGB(...(this.actif ? CHAUD : [1, 1, 1]));
  }

  // après l'arrivée de nouveaux objets : teintes et jour de la salle
  accueillir() {
    brancherJour(this.scene);
    this.teinter();
  }

  basculer(actif = !this.actif) {
    this.actif = actif;
    const { pipeline: p, scene, ciel } = this;
    for (const m of this.murs) m.layers[actif ? 'enable' : 'disable'](LAYER_SHADOW);
    this.sol.material.uniforms.uColor.value.set(actif ? PRE : 0xffffff);
    if (actif) {
      Object.assign(p.settings, this.depart.reglages, { quality: 'high' });
      p.R = null;
      U.uLanternColor.value.copy(LAMPE);
      U.uFogRange.value.copy(this.depart.brume);
      p.rebondCible.copy(BOIS);
      U.uBounceColor.value.copy(BOIS);
      p.nuages = ciel.nuages;
      p.aurores = ciel.aurores;
      scene.background = null;
      scene.add(ciel.group);
      this.tourner();
    } else {
      p.nuages = p.aurores = null;
      scene.remove(ciel.group);
      scene.background = FOND;
      U.uNight.value = U.uStars.value = 0;
      U.uNuageSol.value.w = 0;
      p.settings.exposition = null;
      DANS.value = RAYONS.value = 0;
      eclairer(p);
    }
    const c = p.shadow.cam;
    c.left = c.bottom = actif ? -DEMI : -34;
    c.right = c.top = actif ? DEMI : 34;
    c.updateProjectionMatrix();
    J.uSalle.value = actif ? 1 : 0;
    this.accueillir();
    p.forceShadow = true;
    return actif;
  }

  // l'heure du jeu, vue d'une rue tournée vers le sud-ouest
  tourner() {
    const e = this.jour.update();
    for (const u of [U.uSunDir, U.uSunSkyDir]) u.value.applyAxisAngle(HAUT, -RUE);
    taches();
    RAYONS.value = 0.8 * (1 - e.night) * (1 + POUSSIERE.value);
    return e;
  }

  heureSuivante() {
    const h = this.jour.override;
    this.jour.override = HEURES.find((x) => x > h + 0.01) ?? HEURES[0];
    this.pipeline.forceShadow = true;
    return this.jour.override;
  }

  update(dt, camera) {
    if (!this.actif) return;
    const e = this.tourner();
    const S = COTES.salle;
    const pos = camera.position; // c'est la vue qui s'habitue, pas le joueur
    const dedans = pos.x > S.x0 && pos.x < S.x1 && pos.z > S.z0 && pos.z < S.z1 ? 1 : 0;
    this.oeil += (dedans - this.oeil) * (1 - Math.exp(-dt * 2.2));
    DANS.value = this.oeil > 0.98 ? 1 : this.oeil;
    // l'éblouissement des fenêtres : net dehors, plus discret dedans, où il noyait la porte et les croisillons
    this.pipeline.settings.halo = THREE.MathUtils.lerp(this.depart.reglages.halo ?? 1, 0.55, this.oeil);
    const jour = THREE.MathUtils.lerp(EXPO[0], EXPO[1], this.oeil);
    this.pipeline.settings.exposition = THREE.MathUtils.lerp(jour, 1.4, e.night);
    this.ciel.update(camera, dt, e.canon);
  }
}

// à lire avant eclairer() : ce que le jeu a au démarrage
export const reglagesDuJeu = (pipeline) => ({
  reglages: Object.fromEntries(['style', 'brume', 'faisceaux', 'eclats', 'astre', 'flou', 'halo', 'vignette', 'etalonnage', 'nuages', 'aurores', 'contraste'].map((k) => [k, pipeline.settings[k]])),
  brume: U.uFogRange.value.clone(),
});
