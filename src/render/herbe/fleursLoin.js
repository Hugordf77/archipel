// FLEURS BLANCHES AU LOIN (17/12/2026, demande de l'utilisateur : « que toutes les fleurs soient visibles même de loin ») :
// là où s'arrêtent les fleurs du tapis (fleurs.js, 60 à 72 m), de vraies fleurs continuent jusqu'à 750 m, en trois
// niveaux (nappes.js, NIVEAUX_LOIN) : plus espacées avec la distance, et plus grosses, pour rester toujours au-dessus
// du pixel. Semées par le Worker avec le relief à 4 m de chaque section (semerLoin), posées sur les mêmes triangles ;
// ici : un maillage instancié de 5 triangles par bloc, montré selon sa distance.
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { HERBE_COMMUN, herbeFragment } from './materiau.js';
import { fleur } from './fleurs.js';
import { LOIN_XZ, LOIN_Y, NIVEAUX_LOIN, OR_VIF } from './nappes.js';

const loinVert = /* glsl */ `
${HERBE_COMMUN}
attribute vec4 aPlace;
uniform vec4 uPlage;
uniform float uPas;
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (uFleurs < 0.5) return;
  vec4 base = modelMatrix * vec4(aPlace.xyz * vec3(${LOIN_XZ.toFixed(1)}, ${LOIN_Y.toFixed(1)}, ${LOIN_XZ.toFixed(1)}), 1.0);
  float d = length(base.xz - uFocus.xz);
  // le premier niveau prend le relais des anneaux du tapis, à leur rayon du moment (qualité)
  vec2 debut = uPlage.y > 0.0 ? uPlage.xy : vec2(0.5, 0.92) * max(uRings.y, uRings.z);
  float k = smoothstep(debut.x, debut.y, d) * (1.0 - smoothstep(uPlage.z, uPlage.w, d));
  if (k < 0.02) return;
  float r = abs(aPlace.w);
  bool jaune = aPlace.w < 0.0; // bouton d'or (nappes.js, nappeJaune)
  // rayon : au moins 1 à 2 pixels, sans que les fleurs d'un niveau se recouvrent
  float R = clamp(distance(cameraPosition, base.xyz) * 0.0026, 0.19, uPas * 0.62) * (0.7 + 0.6 * r) * k;
  if (jaune) R *= 1.12;
  float a = r * 40.0;
  float ca = cos(a);
  float sa = sin(a);
  vec3 p = vec3(position.x * ca - position.z * sa, position.y * 1.5, position.x * sa + position.z * ca);
  vec3 wp = base.xyz + p * R + vec3(0.0, 0.22 + R * 0.25, 0.0);
  vAlbedo = mix(vec3(0.95, 0.91, 0.78), mix(vec3(0.95, 0.945, 0.91), vec3(0.95, 0.89, 0.90), smoothstep(0.8, 1.0, r)), aInfo.y);
  // jaune sans bleu du tout : au soleil, l'étalonnage tire vers le crème le moindre jaune clair (voir aussi fragmentLoin)
  if (jaune) vAlbedo = mix(vec3(0.95, 0.55, 0.0), mix(vec3(0.90, 0.90, 0.0), vec3(0.95, 0.98, 0.0), r), aInfo.y);
  vT = 0.0;
  vNormalW = normalize(vec3(p.x * 0.35, 1.0, p.z * 0.35));
  vShadow = shadow1(base.xyz + vec3(0.0, 0.4, 0.0));
  vLantern = vec3(0.0);
  vWorldPos = wp;
  vec4 mv = viewMatrix * applyCurve(vec4(wp, 1.0));
  vViewDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`.replace('attribute vec4 aPlace;', 'attribute vec4 aPlace;\nattribute vec2 aInfo;');

// boutons d'or : pétales vernis, ni reflet du ciel ni perte de couleur en plein soleil (« les fleurs jaunes manquent de
// vivacité », 23/12/2026)
function fragmentLoin() {
  const f = herbeFragment(false);
  const cle = 'col = applyFog(col, vViewDist, vWorldPos);';
  if (f.split(cle).length !== 2 || !f.includes('matSpec = 0.35;')) throw new Error('fleursLoin.js : herbeFragment a changé');
  return f.replace('void main() {', `${OR_VIF}void main() {`).replace('matSpec = 0.35;', 'matSpec = vAlbedo.b < 0.02 ? 0.0 : 0.35;').replace(cle, `if (vAlbedo.b < 0.02) {
    col = orVif(col);
  }
  ${cle}`);
}

export class FleursLoin {
  // herbe : HerbeSystem (uniformes du joueur et des anneaux, masque des chemins) ; id : identifiant du terrain (pas de contour)
  constructor({ id, herbe }) {
    this.herbe = herbe;
    // sommets communs aux pétales une seule fois (index) : calculés 7 fois par fleur, pas 15
    const s = [];
    const places = new Map();
    const index = fleur(2).map((v) => {
      const cle = v.join();
      if (!places.has(cle)) places.set(cle, s.push(v) - 1);
      return places.get(cle);
    });
    this.index = new THREE.BufferAttribute(Uint16Array.from(index), 1);
    this.position = new THREE.BufferAttribute(Float32Array.from(s.flatMap((v) => v.slice(0, 3))), 3);
    // part du pétale au sommet (0 : cœur)
    this.info = new THREE.BufferAttribute(Float32Array.from(s.flatMap((v) => [0, v[3] > 0.9 ? 1 : 0])), 2);
    this.sommets = index.length;
    this.materiaux = NIVEAUX_LOIN.map(({ plage, pas }) => new THREE.ShaderMaterial({
      name: 'fleurs-loin',
      glslVersion: THREE.GLSL3,
      uniforms: { ...U, ...herbe.shared, uId: { value: id }, uPlage: { value: new THREE.Vector4(...plage) }, uPas: { value: pas } },
      vertexShader: loinVert,
      fragmentShader: fragmentLoin(),
      side: THREE.DoubleSide,
    }));
    this.blocs = new Set();
    this.stats = { blocs: 0, fleurs: 0 };
  }

  // fleurs d'une île ou section (semerLoin), dans le groupe de son relief à 4 m
  ajouter(group, desc, liste) {
    const G = new THREE.Group();
    G.name = 'fleurs-loin';
    const blocs = [];
    const p = new THREE.Vector3();
    for (const { niveau, data } of liste) {
      const geo = new THREE.InstancedBufferGeometry();
      geo.setIndex(this.index);
      geo.setAttribute('position', this.position);
      geo.setAttribute('aInfo', this.info);
      geo.setAttribute('aPlace', new THREE.InstancedBufferAttribute(data, 4, true));
      geo.instanceCount = data.length / 4;
      const boite = new THREE.Box3();
      for (let q = 0; q < data.length; q += 4) boite.expandByPoint(p.set((data[q] / 32767) * LOIN_XZ, (data[q + 1] / 32767) * LOIN_Y, (data[q + 2] / 32767) * LOIN_XZ));
      boite.expandByScalar(4);
      geo.boundingSphere = boite.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(geo, this.materiaux[niveau]);
      mesh.name = 'fleurs-loin';
      mesh.visible = false;
      mesh.matrixAutoUpdate = false;
      G.add(mesh);
      const b = { mesh, niveau, data, desc, x0: desc.x + boite.min.x, x1: desc.x + boite.max.x, z0: desc.z + boite.min.z, z1: desc.z + boite.max.z };
      this.masquer(b);
      blocs.push(b);
    }
    group.add(G);
    const lot = { group: G, blocs };
    this.blocs.add(lot);
    this.vu = null;
    return lot;
  }

  // fleurs sous un chemin posé (Chemins.js) : retirées du bloc
  masquer(b) {
    const { masque, zone } = this.herbe;
    const { data, desc } = b;
    const at = b.mesh.geometry.attributes.aPlace;
    if (!masque || !zone?.(b.x0, b.z0, b.x1, b.z1)) {
      if (at.array !== data) this.poser(b, data);
      return;
    }
    const garde = [];
    for (let q = 0; q < data.length; q += 4) {
      if (!masque(desc.x + (data[q] / 32767) * LOIN_XZ, desc.z + (data[q + 2] / 32767) * LOIN_XZ)) garde.push(data[q], data[q + 1], data[q + 2], data[q + 3]);
    }
    if (garde.length !== at.array.length) this.poser(b, garde.length === data.length ? data : Int16Array.from(garde));
  }

  // nouvelle géométrie (trois ne redimensionne pas un tampon) ; les attributs communs restent partagés
  poser(b, data) {
    const geo = b.mesh.geometry;
    const neuve = new THREE.InstancedBufferGeometry();
    neuve.setIndex(this.index);
    neuve.setAttribute('position', this.position);
    neuve.setAttribute('aInfo', this.info);
    neuve.setAttribute('aPlace', new THREE.InstancedBufferAttribute(data, 4, true));
    neuve.instanceCount = data.length / 4;
    neuve.boundingSphere = geo.boundingSphere;
    b.mesh.geometry = neuve;
    geo.dispose();
  }

  // chemins changés dans la zone (absolue)
  remasquer(x0, z0, x1, z1) {
    for (const { blocs } of this.blocs) for (const b of blocs) if (b.x0 <= x1 && b.x1 >= x0 && b.z0 <= z1 && b.z1 >= z0) this.masquer(b);
  }

  // retire aussi le dessin : sinon chaque retouche de l'Atelier en laissait un de plus
  retirer(lot) {
    if (!this.blocs.delete(lot)) return;
    lot.group.removeFromParent();
    for (const b of lot.blocs) b.mesh.geometry.dispose();
  }

  // blocs à portée de leur niveau ; px, pz : joueur (absolu). Refait quand il a bougé de 2 m
  update(px, pz) {
    if (this.vu && Math.hypot(px - this.vu[0], pz - this.vu[1]) < 2) return;
    this.vu = [px, pz];
    this.stats.blocs = this.stats.fleurs = 0;
    for (const { blocs } of this.blocs) {
      for (const b of blocs) {
        const [a, , , z] = NIVEAUX_LOIN[b.niveau].plage;
        const pres = Math.hypot(Math.max(b.x0 - px, 0, px - b.x1), Math.max(b.z0 - pz, 0, pz - b.z1));
        const loin = Math.hypot(Math.max(Math.abs(px - b.x0), Math.abs(px - b.x1)), Math.max(Math.abs(pz - b.z0), Math.abs(pz - b.z1)));
        b.mesh.visible = pres < z + 3 && loin > a - 3;
        if (b.mesh.visible) {
          this.stats.blocs++;
          this.stats.fleurs += b.mesh.geometry.instanceCount;
        }
      }
    }
  }
}
