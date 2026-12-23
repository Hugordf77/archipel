// Les navires médiévaux du fleuve : route, places et variantes dans navires.js, dessin dans NaviresMedievaux.js et Sillages.js.
// Créés et mis à jour par IslandManager. Ici : quand les charger, les faire avancer, les balancer, et déplacer avec eux les
// cercles qui arrêtent un nageur. On ne monte pas à bord.
import * as THREE from 'three';
import { addObstacles, removeObstacles } from '../navigation.js';
import { FLOTTE, NAVIRES, GABARIT, cercles, naviguer } from './navires.js';
import { NaviresMedievaux } from './NaviresMedievaux.js';
import { Sillages } from './Sillages.js';
import { assietteEnMer } from '../env/water.js';

const CHARGER = 2900; // m : les fichiers sont lus avant que le premier navire ne paraisse (2 600 m)
const HOULE = 700; // m : au-delà, le balancement ne se voit pas
const CONTACT = 60; // m : en deçà, le navire a ses cercles

export class FlotteFleuve {
  constructor({ root }) {
    this.t = 0;
    this.route = 0; // s passées en route
    this.allure = 1; // 0 : à l'arrêt (banc de captures)
    this.groupe = new THREE.Group();
    this.groupe.name = 'navires-fleuve';
    root.add(this.groupe);
    const max = Math.max(1, NAVIRES.length);
    this.medievaux = new NaviresMedievaux({ root: this.groupe, max });
    this.sillages = new Sillages({ root: this.groupe, max });
    this.navires = NAVIRES.map((n) => {
      const objet = new THREE.Object3D(); // la pose seulement
      objet.rotation.order = 'YXZ';
      objet.scale.setScalar(n.ech);
      return { n, objet, d: Infinity, niv: 3, port: n.port, teinte: n.teinte, fondu: 1, cercles: null };
    });
  }

  // dt (s), position du joueur (monde)
  update(dt, px, pz) {
    this.t += dt;
    this.route += dt * this.allure;
    let pres = Infinity;
    for (const b of this.navires) {
      const { n, objet } = b;
      naviguer(n, this.route);
      objet.position.set(n.x, 0, n.z);
      objet.rotation.y = n.cap;
      b.fondu = n.fondu;
      b.d = Math.hypot(px - n.x, pz - n.z);
      pres = Math.min(pres, b.d);
      if (b.d < HOULE) this.balancer(b);
      this.toucher(b);
    }
    if (pres < CHARGER) this.medievaux.charger();
    this.medievaux.update(this.navires);
    this.sillages.update(this.navires, this.medievaux.pret ? this.allure : 0);
  }

  // les cercles suivent le navire, tant que le joueur est assez près pour le toucher
  toucher(b) {
    const pres = b.d < CONTACT && b.fondu > 0.5;
    if (b.cercles && !(pres && b.n.mouille)) {
      removeObstacles(b.cercles);
      b.cercles = null;
    }
    if (pres && !b.cercles) addObstacles((b.cercles = cercles(b.n)));
  }

  balancer({ n, objet: m }) {
    const t = this.t + n.phase;
    m.position.y = FLOTTE.houle * Math.sin(t * 0.8);
    m.rotation.z = FLOTTE.roulis * Math.sin(t * 0.55);
    m.rotation.x = FLOTTE.tangage * Math.sin(t * 0.7 + 1);
    // posé sur les vagues dessinées (env/vagues.js), moyennées sur la coque ; reste un peu de son balancement propre
    const a = assietteEnMer(n.x, n.z, n.cap, GABARIT.arriere * n.ech, GABARIT.demi * n.ech);
    if (a) {
      m.position.y = a.y;
      m.rotation.z = a.roulis + m.rotation.z * 0.4;
      m.rotation.x = a.tangage + m.rotation.x * 0.4;
    }
  }
}
