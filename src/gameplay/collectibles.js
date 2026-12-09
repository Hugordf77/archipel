import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toonMaterial, glowMaterial } from '../render/shaders/materials.js';
import { LAYER_SHADOW } from '../core/globals.js';
import { groundAt, blockedByObstacle, waterDepth, solCharge } from '../world/navigation.js';
import { MOBILIER, PORT } from '../world/depart.js';
import { collectibleMesh } from '../models/objets/index.js';

// Petits trésors qui apparaissent chaque jour (positions tirées selon la date) : sur la plage du port, et deux
// pêches tombées des caisses de l'échoppe
export const KINDS = {
  coquillage: { name: 'coquillage', label: 'Ramasser le coquillage', value: 1 },
  etoile: { name: 'étoile de mer', label: "Ramasser l'étoile de mer", value: 3 },
  verre: { name: 'verre poli', label: 'Ramasser le verre poli', value: 2 },
  perle: { name: 'perle', label: 'Ramasser la perle !', value: 8 },
  peche: { name: 'pêche', label: 'Cueillir la pêche', value: 2 },
};

function seeded(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

// Trésors de la plage du port : neuf au plus, sur le sable sec, à plus de 3 m l'un de l'autre. Chaque essai
// consomme le même nombre de tirages et donne son numéro à l'identifiant : un trésor garde le sien d'un
// chargement à l'autre, même si le décor voisin a changé
export function tresorsPlage(day, B = PORT.plage) {
  const rnd = seeded(`plage-${day}`);
  const list = [];
  for (let k = 0; k < 900 && list.length < 9; k++) {
    const x = B.x0 + rnd() * (B.x1 - B.x0);
    const z = B.z0 + rnd() * (B.z1 - B.z0);
    const roll = rnd();
    if (!solCharge(x, z)) continue;
    const g = groundAt(x, z);
    if (g.deck || g.y < 0.04 || g.y > 0.62 || waterDepth(x, z) > 0 || blockedByObstacle(x, z, 0.4)) continue;
    if (list.some((p) => Math.hypot(p.x - x, p.z - z) < 3)) continue;
    const kind = roll < 0.04 ? 'perle' : roll < 0.55 ? 'coquillage' : roll < 0.78 ? 'verre' : 'etoile';
    list.push({ id: `plage_${k}`, x, z, kind, graine: `${day}-plage-${k}` });
  }
  return list;
}

// Deux pêches au sol près des caisses de l'échoppe
export function pechesEchoppe(day) {
  const rnd = seeded(`peches-${day}`);
  const E = MOBILIER.echoppe;
  return [0, 1].map((i) => {
    const a = (i + rnd()) * Math.PI;
    return { id: `peche_${i}`, x: E.x + 0.3 + Math.cos(a) * 1.3, z: E.z + 2.2 + Math.abs(Math.sin(a)) * 1.2, kind: 'peche', graine: `${day}-peche-${i}` };
  });
}

export class Collectibles {
  constructor(scene, interactions, onPick) {
    this.scene = scene;
    this.interactions = interactions;
    this.onPick = onPick;
    this.items = [];
    this.group = new THREE.Group();
    this.group.name = 'tresors';
    scene.add(this.group);
    // tous les scintillements dans un seul maillage instancié
    this.sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), glowMaterial(0xfff4c2, 0.45), 16);
    this.sparks.frustumCulled = false;
    this.sparks.renderOrder = 12;
    this.sparks.count = 0;
    scene.add(this.sparks);
    this._m = new THREE.Matrix4();
    // trésors posés fusionnés en un seul maillage ; celui qu'on ramasse redevient un objet à part
    this.baked = new THREE.Mesh(new THREE.BufferGeometry(), toonMaterial({ vertexColors: true, aId: true, rim: 1.3 }));
    this.baked.layers.enable(LAYER_SHADOW);
    this.baked.frustumCulled = false;
    this.group.add(this.baked);
    this.t = 0;
  }

  bake() {
    const list = [];
    for (const it of this.items) {
      it.obj.visible = false;
      // repère du groupe (coordonnées absolues) : sans le décalage de l'origine flottante
      it.obj.updateMatrix();
      for (const o of it.obj.children) {
        o.updateMatrix();
        if (o.isMesh) list.push(o.geometry.clone().applyMatrix4(o.matrix).applyMatrix4(it.obj.matrix));
      }
    }
    this.baked.geometry.dispose();
    this.baked.geometry = list.length ? mergeGeometries(list) : new THREE.BufferGeometry();
    this.baked.visible = list.length > 0;
    for (const g of list) g.dispose();
  }

  // (Re)génère les trésors du jour, sans ceux déjà ramassés ; chaque lieu attend que son île soit chargée
  refresh(day, taken = []) {
    for (const it of this.items) {
      this.interactions.remove(it.id);
      this.group.remove(it.obj);
    }
    this.items = [];
    this.attente = [
      { x: PORT.ponton.x, z: PORT.ponton.z0, poser: () => tresorsPlage(day) },
      { x: MOBILIER.echoppe.x, z: MOBILIER.echoppe.z, poser: () => pechesEchoppe(day) },
    ].map((l) => ({ ...l, taken }));
    this.bake();
    this.poserPrets();
  }

  poserPrets() {
    const prets = this.attente.filter((l) => solCharge(l.x, l.z));
    if (!prets.length) return;
    this.attente = this.attente.filter((l) => !prets.includes(l));
    for (const l of prets) for (const p of l.poser()) if (!l.taken.includes(p.id)) this.poser(p);
    this.bake();
  }

  poser({ id, x, z, kind, graine }) {
    const rnd = seeded(graine);
    const obj = new THREE.Group();
    const mesh = collectibleMesh(kind, rnd);
    mesh.rotation.y = rnd() * Math.PI * 2;
    obj.add(mesh);
    const y = groundAt(x, z).y;
    obj.position.set(x, y, z);
    this.group.add(obj);
    const item = { id, kind, obj, phase: rnd() * 10 };
    this.items.push(item);
    this.interactions.add({
      id,
      pos: new THREE.Vector3(x, y + 0.3, z),
      radius: 1.3,
      promptHeight: 0.6,
      label: KINDS[kind].label,
      priority: 0.3,
      action: () => this.onPick?.(item),
    });
  }

  remove(item) {
    this.interactions.remove(item.id);
    this.items = this.items.filter((i) => i !== item);
    this.bake();
    // petit envol vers le joueur puis disparition
    const o = item.obj;
    o.visible = true;
    const start = performance.now();
    const y0 = o.position.y;
    const tick = () => {
      const k = (performance.now() - start) / 450;
      if (k >= 1) {
        this.group.remove(o);
        return;
      }
      o.position.y = y0 + Math.sin(k * Math.PI) * 0.8 + k * 0.4;
      o.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.4 - k * 0.8);
      requestAnimationFrame(tick);
    };
    tick();
  }

  update(dt) {
    this.t += dt;
    this.attenteT = (this.attenteT || 0) - dt;
    if (this.attente?.length && this.attenteT <= 0) {
      this.attenteT = 0.5;
      this.poserPrets();
    }
    const m = this._m;
    let n = 0;
    for (const it of this.items) {
      const s = 0.4 + Math.max(0, Math.sin(this.t * 2.2 + it.phase)) * 0.9;
      if (s <= 0.5 || n >= 16) continue;
      const p = it.obj.position;
      m.makeScale(s, s, s).setPosition(p.x, p.y + 0.25, p.z);
      this.sparks.setMatrixAt(n++, m);
    }
    this.sparks.count = n;
    this.sparks.instanceMatrix.needsUpdate = true;
  }
}
