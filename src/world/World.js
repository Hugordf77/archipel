import * as THREE from 'three';
import { U, ORIGIN } from '../core/globals.js';
import { buildOcean } from './env/water.js';
import { Sky } from './env/sky.js';
import { DayCycle } from './env/daycycle.js';
import { leafAtlas } from '../render/textures.js';

// Socle commun du monde : scène, groupe racine, océan, ciel, cycle du jour et lanternes. Les îles viennent
// d'IslandManager, le mobilier du départ et du port de PlaceDepart.
export class World {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.name = 'archipel';
    // tout le contenu du monde (coordonnées absolues) : décalé de -ORIGIN
    this.root = new THREE.Group();
    this.root.name = 'monde';
    this.scene.add(this.root);

    this.ocean = buildOcean();
    this.scene.add(this.ocean);

    // atlas de feuilles, partagé avec les îles
    this.leafTex = leafAtlas();

    this.sky = new Sky();
    this.scene.add(this.sky.group);

    // lanternes qui éclairent autour d'elles la nuit (U.uLanternPos : dix au plus), positions absolues
    this.lanternes = [];
    this.applyOrigin();

    this.dayCycle = new DayCycle();
    this.rain = 0;
  }

  ajouterLanternes(liste) {
    this.lanternes.push(...liste);
    this.applyOrigin();
  }

  // Après un recentrage de l'origine : tout ce qui est exprimé en local
  applyOrigin() {
    this.root.position.set(-ORIGIN.x, 0, -ORIGIN.z);
    this.root.updateMatrixWorld(true);
    this.lanternes.slice(0, U.uLanternPos.value.length).forEach((p, i) => U.uLanternPos.value[i].set(p.x - ORIGIN.x, p.y, p.z - ORIGIN.z));
  }

  // L'océan suit le joueur (pas aligné sur la grille : les vagues ne glissent pas)
  followOcean(localX, localZ) {
    this.ocean.position.set(Math.round(localX / 4) * 4, 0, Math.round(localZ / 4) * 4);
  }

  update(dt, camera) {
    U.uTime.value += dt;
    const state = this.dayCycle.update(this.rain);
    this.sky.update(camera, dt, state.canon);
    return state;
  }
}
