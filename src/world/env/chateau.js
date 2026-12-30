// CHÂTEAU-CITÉ DU SOMMET (MON-015), repère central du monde ouvert (demande de l'utilisateur, 24/11/2026 : « qu'il soit le
// point central de l'open world, visible de la montagne »). Dessiné ici en permanence : les lieux des îles ne le sont qu'à
// moins de 600 m. La pose de l'île (archipel.js, v: 2) ne garde que le nom du lieu et l'emprise sans plantes.
// Depuis le 23/12/2026 (« Château-cité », puis « Oui, remplace ») : la cité de docs/chateau/CITE.md sur son éperon
// (scripts/monde/eperon.mjs). Dessin : world/cite/Cite.js ; sols, escaliers et ponts : cite/plan.js ; murs : cite/murs.js.
// Le château d'avant (20/12/2026, public/modeles/chateau.glb) reste dans le dépôt, il n'est plus chargé.
import * as THREE from 'three';
import { ORIGIN, U } from '../../core/globals.js';
import { addObstacles, addPlanchers, setBati } from '../navigation.js';
import { obstacles, plancher } from '../ponts/ponts.js';
import { buildCascade } from '../ciel/cascade.js';
import { Cite } from '../cite/Cite.js';
import { Batisse, chargerMurs } from '../cite/murs.js';
import { CHUTES, CITE, NIVEAUX, PONTS_CITE } from '../cite/plan.js';

export const CHATEAU = { ...CITE, y: NIVEAUX[0], rot: 0 };

// Net et clair, avec sa montagne (23/12/2026 : « rend le château normal, pas flouté ni tordu, avec la montagne claire ») :
// autour de lui, RAYON m sans flou du lointain et presque sans voile d'air (uRepere, core/globals.js)
const RAYON = 900;
const VUE_CHUTES = 2600; // m

export class Chateau {
  constructor(scene, dossier = `${import.meta.env.BASE_URL}modeles/cite/`) {
    this.cite = new Cite();
    this.mesh = this.cite.objet;
    scene.add(this.mesh);
    this.batisse = new Batisse();
    setBati(this.batisse);
    for (const P of PONTS_CITE) {
      addPlanchers([plancher(P)]);
      addObstacles(obstacles(P));
    }
    this.chutes = new THREE.Group();
    CHUTES.forEach((c, i) => {
      const ch = { x: c.u, y: c.y, z: -c.v, dir: Math.atan2(-c.dir[1], c.dir[0]), h: c.y - c.pied, touche: true, sol: c.pied };
      this.chutes.add(buildCascade(ch, { id: c.id, largeur: c.l, debit: c.debit ?? 1.3, bas: 'ecume' }, 31 + i));
    });
    this.mesh.add(this.chutes);
    this.update();
    this.pret = Promise.all([
      this.cite.charger(dossier).then(() => { this.charge = true; }),
      chargerMurs(`${dossier}murs.bin`).then((m) => { this.batisse.murs = m; }),
    ]).catch((e) => console.warn('château :', e));
  }

  // suit l'origine flottante (le monde est décalé pour garder des coordonnées locales petites) ; ombreDe : centre des ombres
  update(camera = null, ombreDe = null, renderer = null) {
    this.mesh.position.set(CITE.x - ORIGIN.x, -ORIGIN.y, CITE.z - ORIGIN.z);
    U.uRepere.value.set(this.mesh.position.x, CHATEAU.y - ORIGIN.y, this.mesh.position.z, RAYON);
    if (!camera) return;
    this.chutes.visible = Math.hypot(camera.position.x - this.mesh.position.x, camera.position.z - this.mesh.position.z) < VUE_CHUTES;
    if (this.charge) this.cite.update(camera, ombreDe, renderer);
  }
}
