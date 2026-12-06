// Découpage des maillages instanciés du premier plan en cellules de CELLULE m, pour que trois écarte ce qui
// est hors du champ de la caméra (et des cartes d'ombre) et le fasse réapparaître dès qu'il y entre.
// Demande de l'utilisateur, 25/11/2026 : « atteindre 60 fps en enlevant hors champ de caméra les objets ».
// Avant : une espèce d'une île proche = UN InstancedMesh (5 000 arbres dessinés dès qu'un seul est visible).
// Principe, sans rien changer à l'adressage des instances (slotOf, setItemVisible, arbresProches, Gather) :
//   1. trierParCellule : les éléments d'une espèce sont rangés par cellule avant la construction, si bien
//      qu'une cellule occupe des rangs contigus ;
//   2. decouper : le maillage d'origine reste la source de vérité (mêmes rangs, mêmes tableaux) mais n'est
//      plus dessiné ; chaque cellule est un InstancedMesh qui partage sa tranche de mémoire (vue sur le même
//      tableau) et a sa propre sphère englobante ;
//   3. majCellule : une instance modifiée (arbre coupé, remis) ne renvoie que sa cellule à la carte graphique.
import * as THREE from 'three';

export const CELLULE = 96;
// en deçà, pas de découpage (le maillage d'origine est dessiné tel quel)
const MIN_INSTANCES = 48;

// clé entière d'une cellule (coordonnées du repère de l'île, ± 48 km)
export const cleCellule = (x, z) => (Math.floor(z / CELLULE) + 1000) * 2001 + Math.floor(x / CELLULE) + 1000;

// list : indices (k) des éléments d'une espèce dans plan.items ([kind, x, y, z, …] par pas STRIDE)
export function trierParCellule(list, items) {
  list.sort((a, b) => cleCellule(items[a + 1], items[a + 3]) - cleCellule(items[b + 1], items[b + 3]) || a - b);
  return list;
}

// cellules d'un maillage instancié déjà rempli : suites de rangs contigus de même clé (d'après la position
// de chaque instance) ; renvoie les cellules ajoutées à parent
export function decouper(im, parent) {
  if (!im?.isInstancedMesh || im.count < MIN_INSTANCES || im.userData.cellules) return [];
  const a = im.instanceMatrix.array;
  const c = im.instanceColor?.array;
  const cellules = [];
  let debut = 0;
  let cle = cleCellule(a[12], a[14]);
  const fermer = (fin) => {
    const n = fin - debut;
    const cel = new THREE.InstancedMesh(im.geometry, im.material, n);
    // fixe comme le maillage d'origine (transformation locale identité) : pas de matrice recomposée
    cel.matrixAutoUpdate = false;
    // même mémoire que le maillage d'origine : une écriture dans l'un se voit dans l'autre
    cel.instanceMatrix = new THREE.InstancedBufferAttribute(a.subarray(debut * 16, fin * 16), 16);
    if (c) cel.instanceColor = new THREE.InstancedBufferAttribute(c.subarray(debut * 3, fin * 3), 3);
    cel.name = im.name;
    cel.layers.mask = im.layers.mask;
    cel.renderOrder = im.renderOrder;
    cel.castShadow = im.castShadow;
    cel.userData.debut = debut;
    cel.userData.fin = fin;
    cel.computeBoundingSphere();
    parent.add(cel);
    cellules.push(cel);
  };
  for (let i = 1; i < im.count; i++) {
    const k = cleCellule(a[i * 16 + 12], a[i * 16 + 14]);
    if (k === cle) continue;
    fermer(i);
    debut = i;
    cle = k;
  }
  fermer(im.count);
  im.visible = false;
  im.userData.cellules = cellules;
  return cellules;
}

// instance i du maillage d'origine modifiée : sa cellule est renvoyée à la carte graphique (et sa sphère
// englobante refaite : une instance remise à l'échelle 1 peut l'agrandir)
export function majCellule(im, i) {
  const cs = im.userData.cellules;
  if (!cs) return;
  for (const cel of cs) {
    if (i < cel.userData.debut || i >= cel.userData.fin) continue;
    cel.instanceMatrix.needsUpdate = true;
    if (cel.instanceColor) cel.instanceColor.needsUpdate = true;
    cel.computeBoundingSphere();
    return;
  }
}

// Maillages fusionnés d'une île entière (relief au pas de 4 m, végétation lointaine) : un seul maillage
// était dessiné en entier dès qu'un coin entrait dans le champ (sphère englobante de 250 à 400 m). Découpés
// ici en morceaux de cote m (30/11/2026, demande : « masquer graphiquement ce qui est hors champ d'angle
// caméra ») : chaque morceau partage les tampons de sommets du maillage d'origine (aucune copie), n'a que
// son propre index (les triangles dont le centre tombe dans sa case) et sa sphère englobante. Renvoie
// [geometry…] (le maillage d'origine seul s'il est petit ou non indexé).
export function decouperMaillage(geo, cote = 160, minTris = 6000) {
  const I = geo.index?.array;
  if (!I || I.length / 3 < minTris) return [geo];
  const P = geo.attributes.position.array;
  const cases = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3;
    const b = I[t + 1] * 3;
    const c = I[t + 2] * 3;
    const k = cleCellule(((P[a] + P[b] + P[c]) / 3) * (CELLULE / cote), ((P[a + 2] + P[b + 2] + P[c + 2]) / 3) * (CELLULE / cote));
    let l = cases.get(k);
    if (!l) cases.set(k, (l = []));
    l.push(I[t], I[t + 1], I[t + 2]);
  }
  if (cases.size < 2) return [geo];
  const out = [];
  const v = new THREE.Vector3();
  for (const l of cases.values()) {
    const g = new THREE.BufferGeometry();
    for (const [nom, attr] of Object.entries(geo.attributes)) g.setAttribute(nom, attr);
    const idx = P.length / 3 > 65535 ? new Uint32Array(l) : new Uint16Array(l);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    // boîte puis sphère des seuls sommets de ce morceau
    const box = new THREE.Box3();
    for (const i of l) box.expandByPoint(v.fromArray(P, i * 3));
    g.boundingBox = box;
    const centre = box.getCenter(new THREE.Vector3());
    let r2 = 0;
    for (const i of l) r2 = Math.max(r2, centre.distanceToSquared(v.fromArray(P, i * 3)));
    g.boundingSphere = new THREE.Sphere(centre, Math.sqrt(r2));
    out.push(g);
  }
  return out;
}
