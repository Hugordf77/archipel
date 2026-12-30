// ARCHIPEL CÉLESTE (24/12/2026, demande de l'utilisateur : « remets les tas d'îles ») : les autres îles autour de la capitale
// et vers l'horizon, en décor (on ne s'y pose pas). Par familles : une mère, ses filles, ses éclats, tous dans le même vent.
// Sculptures et composition : scripts/modeles/ile-ciel/blender (exporter_iles.py, « familles »). Chaque forme a deux versions, arbres compris, et se dessine en une fois pour toutes ses copies.
import * as THREE from 'three';
import { ORIGIN } from '../../../core/globals.js';
import { construireEaux } from './chutes.js';
import { lire, lireEaux, matiereRoche, pieces } from './Capitale.js';

const PRES = 5500; // m, pour une île à l'échelle 1 : version proche en deçà
const BRUME = 0.42; // part du voile d'air gardée
const PAS = 60; // m parcourus par la caméra avant de revoir les versions

export class Archipel {
  constructor({ root }) {
    this.objet = new THREE.Group();
    this.objet.name = 'archipel-celeste';
    root.add(this.objet);
    this.vu = new THREE.Vector3(Infinity, 0, 0);
    this.pret = Promise.all([lire('archipel.bin'), lireEaux()]).then(([t, eaux]) => this.installer(pieces(t), eaux)).catch((e) => console.warn('archipel :', e));
  }

  installer(P, eaux) {
    const mat = matiereRoche(null, BRUME, 1.14);
    const ville = matiereRoche(null, BRUME, 1.14, true); // fenêtres allumées la nuit
    const Y = new THREE.Vector3(0, 1, 0);
    this.iles = P.iles.map(([type, x, y, z, e, cap]) => ({
      type, e, cap, pos: new THREE.Vector3(x, y, z), matrice: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, cap), new THREE.Vector3().setScalar(e)),
    }));
    this.lots = [];
    for (const type of new Set(this.iles.map((i) => i.type))) {
      const iles = this.iles.filter((i) => i.type === type);
      for (const lod of [0, 1]) for (const nom of [`${type}_${lod}`, `${type}_v${lod}`]) {
        if (!P.geos[nom]) continue;
        const m = new THREE.InstancedMesh(P.geos[nom], nom.includes('_v') ? ville : mat, iles.length);
        m.name = `archipel-${nom}`;
        m.count = 0;
        this.objet.add(m);
        // une forme sans version proche de sa ville garde la lointaine
        this.lots.push({ m, iles, lods: nom === `${type}_v1` && !P.geos[`${type}_v0`] ? [0, 1] : [lod] });
      }
    }
    const ponts = new THREE.Mesh(P.geos.ponts, mat);
    ponts.position.fromArray(P.capitale);
    this.objet.add(ponts);
    // un éclat n'a que ses plus grosses chutes
    this.objet.add(construireEaux(this.iles.flatMap(({ type, e, cap, matrice }) => eaux[type].filter((f) => f.l * e > 0.9).map((f) => ({ f, e, cap, matrice }))), 'archipel-eaux'));
    this.charge = true;
  }

  update(camera) {
    if (!this.charge) return;
    const [x, y, z] = [camera.position.x + ORIGIN.x, camera.position.y, camera.position.z + ORIGIN.z];
    if (Math.hypot(x - this.vu.x, y - this.vu.y, z - this.vu.z) < PAS) return;
    this.vu.set(x, y, z);
    for (const i of this.iles) i.lod = i.pos.distanceTo(this.vu) / i.e < PRES ? 0 : 1;
    for (const { m, iles, lods } of this.lots) {
      m.count = 0;
      for (const i of iles) if (lods.includes(i.lod)) m.setMatrixAt(m.count++, i.matrice);
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.visible) m.computeBoundingSphere();
    }
  }
}
