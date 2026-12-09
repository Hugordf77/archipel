// Mobilier du départ, devant l'entrée sud de la ville (échoppe, pupitre et perchoir du hibou, miroir, banc,
// panneau, lanternes), et port du joueur sur la plage sud (ponton marchable, lanternes) ; positions :
// world/depart.js. Le relief n'est connu qu'une fois l'île chargée : chaque lieu est construit à ce moment-là,
// une seule fois, puis masqué de loin. Coordonnées absolues (groupe racine du monde).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Builder } from '../render/builder.js';
import { nextId, LAYER_SHADOW, U } from '../core/globals.js';
import { toonMaterial, glowMaterial } from '../render/shaders/materials.js';
import { MAT } from '../models/kit/materials.js';
import { ponton } from '../models/ouvrages/ponton/index.js';
import { pupitreHibou, panneauPlace, bancBois, lanterneJardin, miroirPied } from '../models/ouvrages/mobilier-depart/index.js';
import physiqueMobilier from '../models/ouvrages/mobilier-depart/physique.js';
import { echoppe } from '../models/batiments/echoppe/index.js';
import physiqueEchoppe from '../models/batiments/echoppe/physique.js';
import { MOBILIER, PORT } from './depart.js';
import { groundAt, solCharge, addObstacles, addPlanchers } from './navigation.js';

const PORTEE = 420; // m : au-delà, un lieu n'est plus dessiné
const HAUT_LANTERNE = 1.72;

// point (dx, dz) du repère d'un meuble posé en { x, z, rot }, en coordonnées du monde
export function pointDe({ x, z, rot = 0 }, dx, dz) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return { x: x + dx * c + dz * s, z: z - dx * s + dz * c };
}

// Planchers du ponton (format de navigation.addPlanchers) : rampe depuis la plage, puis tablier ; sol : hauteur
// de la plage au pied de la rampe
export function planchersPonton(P, sol) {
  const y = P.h + 0.05;
  return [
    { x0: P.x, z0: P.z0 - 1.4, y0: sol, x1: P.x, z1: P.z0 + 0.1, y1: y, w: P.w + 0.1 },
    { x0: P.x, z0: P.z0 + 0.1, y0: y, x1: P.x, z1: P.z1 + 0.2, y1: y, w: P.w + 0.1 },
  ];
}

// Assemble les pièces d'un lieu : un maillage opaque, un maillage de vitres, les halos des lanternes
class Lieu {
  constructor(nom) {
    this.group = new THREE.Group();
    this.group.name = nom;
    this.solides = [];
    this.vitres = [];
    this.obstacles = [];
    this.lanternes = [];
  }

  // pièce dessinée à l'origine (draw(b, vitres)) puis posée au sol en { x, z, rot } ; renvoie sa hauteur
  poser(draw, lieu, physique = null, y = groundAt(lieu.x, lieu.z).y) {
    const b = new Builder();
    const v = new Builder(this.idVitres ||= nextId());
    draw(b, v);
    const M = new THREE.Matrix4().makeRotationY(lieu.rot || 0).setPosition(lieu.x, y, lieu.z);
    if (b.parts.length) this.solides.push(b.build().applyMatrix4(M));
    if (v.parts.length) this.vitres.push(v.build().applyMatrix4(M));
    for (const [ox, oz, r] of physique?.obstacles || []) this.obstacles.push({ ...pointDe(lieu, ox, oz), r });
    return y;
  }

  lanterne([x, z, hauteur]) {
    const y = this.poser((b, v) => lanterneJardin(b, v, 0, 0, 0), { x, z }, physiqueMobilier.lanterneJardin, hauteur);
    this.lanternes.push(new THREE.Vector3(x, y + HAUT_LANTERNE, z));
  }

  finir() {
    const solide = new THREE.Mesh(mergeGeometries(this.solides, false), toonMaterial({ ...MAT.home }));
    solide.layers.enable(LAYER_SHADOW);
    const vitres = new THREE.Mesh(mergeGeometries(this.vitres, false), toonMaterial({ ...MAT.homeGlass }));
    this.halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), glowMaterial(0xffc27a, 1.6), this.lanternes.length);
    const m = new THREE.Matrix4();
    this.lanternes.forEach((p, i) => this.halo.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
    this.halo.frustumCulled = false;
    this.halo.renderOrder = 10;
    this.group.add(solide, vitres, this.halo);
    addObstacles(this.obstacles);
    return this;
  }
}

export class PlaceDepart {
  // surVille(reperes), surPort(reperes) : appelés une fois, quand le lieu vient d'être posé
  constructor({ world, surVille, surPort }) {
    this.world = world;
    this.lieux = [
      { pret: () => [MOBILIER.echoppe, MOBILIER.hibou, MOBILIER.banc].every((p) => solCharge(p.x, p.z)), x: MOBILIER.echoppe.x, z: MOBILIER.echoppe.z, construire: construireVille, fait: surVille },
      { pret: () => [PORT.ponton.z0 - 1.4, PORT.ponton.z1].every((z) => solCharge(PORT.x, z)), x: PORT.x, z: PORT.z, construire: construirePort, fait: surPort },
    ];
  }

  update(x, z) {
    for (const l of this.lieux) {
      if (!l.lieu) {
        if (!l.pret()) continue;
        const { lieu, reperes } = l.construire();
        l.lieu = lieu;
        this.world.root.add(lieu.group);
        this.world.ajouterLanternes(lieu.lanternes);
        l.fait?.(reperes);
      }
      l.lieu.group.visible = Math.hypot(x - l.x, z - l.z) < PORTEE;
      l.lieu.halo.material.uniforms.uIntensity.value = U.uNight.value * 0.85;
    }
  }
}

export function construireVille() {
  const L = new Lieu('depart-ville');
  const M = MOBILIER;
  const yEchoppe = L.poser((b) => echoppe(b, 0, 0, 0), M.echoppe, physiqueEchoppe);
  const yHibou = L.poser((b) => pupitreHibou(b, { x: 0, z: 0 }, 0), M.hibou, physiqueMobilier.pupitreHibou);
  const yMiroir = L.poser((b) => miroirPied(b), M.miroir, physiqueMobilier.miroirPied);
  const yBanc = L.poser((b) => bancBois(b, 0, 0, 0), M.banc, physiqueMobilier.bancBois);
  L.poser((b) => panneauPlace(b, 0, 0, 0), M.panneau, physiqueMobilier.panneauPlace);
  for (const l of M.lanternes) L.lanterne(l);
  const perchoir = pointDe(M.hibou, 1.0, -0.1);
  // le banc est dessiné tourné de 0,5 rad
  const capBanc = M.banc.rot + 0.5;
  const devant = (d) => ({ x: M.banc.x + Math.sin(capBanc) * d, z: M.banc.z + Math.cos(capBanc) * d });
  return {
    lieu: L.finir(),
    reperes: {
      echoppe: { x: M.echoppe.x, y: yEchoppe, z: M.echoppe.z, devant: pointDe(M.echoppe, -1.5, 0) },
      hibou: { perch: new THREE.Vector3(perchoir.x, yHibou + 1.38, perchoir.z), cap: M.hibou.rot + 0.15, devant: pointDe(M.hibou, 0, 1.2) },
      miroir: { x: M.miroir.x, y: yMiroir, z: M.miroir.z, devant: pointDe(M.miroir, 0, 0.95) },
      banc: { x: M.banc.x, y: yBanc, z: M.banc.z, cap: capBanc, devant: devant(0.9), sortie: devant(1) },
    },
  };
}

export function construirePort() {
  const L = new Lieu('depart-port');
  const P = PORT.ponton;
  L.poser((b) => ponton(b, { ...P, x: 0, z0: P.z0 - P.z1, z1: 0 }), { x: P.x, z: P.z1 }, null, 0);
  // hauteur de la plage lue avant d'y poser la rampe
  const planchers = planchersPonton(P, groundAt(P.x, P.z0 - 1.4).y);
  for (const l of PORT.lanternes) L.lanterne(l);
  addPlanchers(planchers);
  return { lieu: L.finir(), reperes: { ponton: P } };
}
