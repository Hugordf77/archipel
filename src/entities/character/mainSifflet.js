// Main qui siffle : index et majeur articulés (scripts/modeles/personnage/blender/main_sifflet.py), à la place du poing
// droit le temps du geste. Le poing du modèle est d'un seul bloc ; celle-ci se referme comme lui (doigts à 0), puis
// s'ouvre pendant que la main monte. Bras et orientation : locomotion/sifflet.js.
// Données : n sommets, t triangles, boîte lo…hi (m affichés, pose de liaison), doigts (jointure, deux articulations, bout)
// et d en base64 : positions (u16 × 3), indices (u16 × 3), normales (i8 × 3), occlusion et rougeur (u8 × 2), os (u8 × 4 :
// 0 la main, 1 à 3 l'index, 4 à 6 le majeur), poids (u8 × 4).
import * as THREE from 'three';
import { B, REST } from '../../models/personnage/commun.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import DONNEES from '../../models/personnage/corps/mainSifflet.gen.js';
import { POIGNET } from '../../models/personnage/corps/peauNue.js';
import { teinteModele } from './persoModele.js';

// pli de chaque phalange quand le poing est fermé (rad, vers la paume) ; l'index en premier
const POING = [[0.42, 1.32, 1.25], [0.45, 1.36, 1.25]];
// à la bouche : presque tendus, à peine crochus
const TENDU = [[0.02, 0.03, 0.02], [-0.02, 0.03, 0.04]];
const ROSE = new THREE.Color('#d9694a');

export function lireMain() {
  const { n, t, lo, hi, d } = DONNEES;
  const brut = Uint8Array.from(atob(d), (c) => c.charCodeAt(0)).buffer;
  let o = 0;
  const lire = (T, k) => {
    const a = new T(brut, o, k);
    o += a.byteLength;
    return a;
  };
  const q = lire(Uint16Array, n * 3);
  const idx = lire(Uint16Array, t * 3);
  const nor = lire(Int8Array, n * 3);
  const ton = lire(Uint8Array, n * 2);
  const os = lire(Uint8Array, n * 4);
  const poids = lire(Uint8Array, n * 4);
  return { n, idx, ton, os, nor: Float32Array.from(nor, (v) => v / 127), pos: Float32Array.from(q, (v, i) => lo[i % 3] + (v / 65535) * (hi[i % 3] - lo[i % 3])), poids: Float32Array.from(poids, (v) => v / 255) };
}

// Bras nu : l'avant-bras s'évase pour recouvrir le gros poing (peauNue.js, POIGNET) ; autour de cette main au poignet fin,
// ce serait un bourrelet. Il s'affine le temps du geste et la main en sort. Mêmes hauteurs que POIGNET : demi-largeur,
// demi-profondeur.
const FIN = [[0.0335, 0.0335], [0.0342, 0.035], [0.0348, 0.0375], [0.0335, 0.037], [0.031, 0.035], [0.027, 0.03], [0.018, 0.02]];
// sommets de cet évasement à droite, reconnus à leur place : { i, large, fin }
export function evasement(pos) {
  const out = [];
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i) - 0.157, pos.getY(i), pos.getZ(i)];
    if (y > POIGNET[0][0] || y < POIGNET.at(-1)[0] - 1e-4 || Math.abs(x) > 0.045) continue;
    let k = 0;
    while (k < POIGNET.length - 2 && y < POIGNET[k + 1][0]) k++;
    const t = Math.min(1, (y - POIGNET[k][0]) / (POIGNET[k + 1][0] - POIGNET[k][0]));
    const entre = (T, c) => T[k][c] + (T[k + 1][c] - T[k][c]) * t;
    const [rx, rz, cz] = [entre(POIGNET, 1), entre(POIGNET, 2), entre(POIGNET, 3)];
    if (Math.abs(Math.hypot(x / rx, (z - cz) / rz) - 1) > 0.03) continue;
    out.push({ i, large: [x + 0.157, z], fin: [0.157 + (x / rx) * entre(FIN, 0), cz + ((z - cz) / rz) * entre(FIN, 1)] });
  }
  return out;
}

export class MainSifflet {
  // corps : le maillage du modèle renforcé (Character.poserCorps), dont elle prend la matière ; modele : persoModele.js
  constructor(personnage, modele) {
    this.p = personnage;
    this.modele = modele;
    this.donnees = lireMain();
    const main = personnage.bones[B.HAND_R];
    this.doigts = DONNEES.doigts.map((pts) => {
      let parent = main;
      let avant = REST[B.HAND_R];
      return pts.slice(0, 3).map((p) => {
        const b = new THREE.Bone();
        b.position.set(p[0] - avant[0], p[1] - avant[1], p[2] - avant[2]);
        parent.add(b);
        parent = b;
        avant = p;
        return b;
      });
    });
    this.squelette = new THREE.Skeleton([main, ...this.doigts.flat()]);
    this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), personnage.corps.material);
    this.mesh.name = 'main du sifflet';
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(LAYER_SHADOW);
    this.mesh.visible = false;
    personnage.body.add(this.mesh);
  }

  // q : pièce « Mains » du look (couleur de peau, coupe au poignet) ; defaut : la même du look par défaut
  habiller(q, defaut) {
    const { n, idx, pos, nor, ton, os, poids } = this.donnees;
    // bras nu : le haut du poing est coupé (sculpte.js, mains) ; ici le poignet entier rentre sous la peau du bras
    const nu = !!q.garde && !q.garde(0.157, 0.7, 0);
    this.evase = nu ? evasement(this.p.mesh.geometry.attributes.position) : [];
    this.evaseDans = this.p.mesh.geometry;
    const g = new THREE.BufferGeometry();
    const peau = teinteModele(this.modele.teintes.Mains[0], q.couleur, defaut.couleur);
    const couleur = new Float32Array(n * 3);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const ao = ton[i * 2] / 255;
      c.copy(peau).lerp(ROSE, 0.2 * (ton[i * 2 + 1] / 255));
      // la peau garde du rouge dans ses ombres
      c.setRGB(c.r * ao ** 0.22, c.g * ao ** 0.42, c.b * ao ** 0.45).toArray(couleur, i * 3);
    }
    const plein = (k, ...v) => new THREE.BufferAttribute(new Float32Array(n * k).map((_, i) => v[i % k]), k);
    const uv = this.modele.niveaux[0].get('Mains').uv;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(couleur, 3));
    g.setAttribute('aSeconde', new THREE.BufferAttribute(couleur, 3));
    // + 2 : sans les textures cuites, qui sont celles du poing (persoModele.js, corpsModele)
    g.setAttribute('aCarte', plein(2, uv[0] + 2, uv[1] + 2));
    g.setAttribute('aId', plein(1, q.id));
    g.setAttribute('aSway', plein(1, -Number(q.mat)));
    g.setAttribute('aMetal', plein(1, 0));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(os), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(poids, 4));
    const tri = [];
    for (let i = 0; i < idx.length; i += 3) {
      const m = (k) => (pos[idx[i] * 3 + k] + pos[idx[i + 1] * 3 + k] + pos[idx[i + 2] * 3 + k]) / 3;
      if (nu || !q.garde || q.garde(m(0), m(1), m(2))) tri.push(idx[i], idx[i + 1], idx[i + 2]);
    }
    g.setIndex(tri);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
  }

  // pose de liaison (Character.rebind, os au repos)
  lier(matrice) {
    this.plier(0, true);
    this.p.bones[B.HAND_R].updateMatrixWorld(true);
    this.squelette.calculateInverses();
    this.mesh.bind(this.squelette, matrice);
  }

  // ouverture (0 : poing, 1 : tendus) ; droit : os au repos
  plier(ouverture, droit = false) {
    this.doigts.forEach((os, i) => os.forEach((b, k) => {
      // la deuxième phalange s'ouvre avant la dernière, l'index un peu avant le majeur
      const u = Math.min(1, Math.max(0, ouverture * 1.25 - 0.09 * k - 0.07 * i));
      b.rotation.z = droit ? 0 : -(POING[i][k] + (TENDU[i][k] - POING[i][k]) * u);
    }));
  }

  // montre cette main à la place du poing
  montrer(oui) {
    if (this.mesh.visible === oui) return;
    this.mesh.visible = oui;
    this.cacherPoing();
    if (!this.evase?.length || this.evaseDans !== this.p.mesh.geometry) return;
    const pos = this.evaseDans.attributes.position;
    for (const { i, large, fin } of this.evase) {
      const [x, z] = oui ? fin : large;
      pos.setX(i, x).setZ(i, z);
    }
    pos.needsUpdate = true;
  }

  cacherPoing() {
    for (const g of this.p.corpsGeo ?? []) g.setDrawRange(0, this.mesh.visible ? g.userData.sansMain : Infinity);
  }
}
