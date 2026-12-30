// Dessin du château-cité (docs/chateau/CITE.md) : pièces répétées de public/modeles/cite, deux feuilles d'images partagées par toute
// la cité (scripts/modeles/chateau/blender/cite_ville.py et cite_matieres.py). Posé en jeu par world/env/chateau.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { OmbreCite, OMBRE_GLSL } from './ombre.js';

// morceaux du shader commun adaptés à la pierre (même méthode que src/world/fleuve/NaviresMedievaux.js)
const COULEUR = 'albedo *= texture(uCarteCouleur, vUv).rgb * mix(mix(0.5, 0.72, boisC), 1.0, masqueC.r) * (1.0 + 0.45 * boisC);';
const LUEUR = 'col += lumiereStyle(texture(uCarteLumiere, vUv).rgb * mix(0.8, 1.3, uNight));';
const BRUME = 0.85; // part du voile d'air gardée au loin
// clair, loin, ombre : pierre éclaircie le 23/12/2026 (« incroyable seulement c'est sombre » : remparts à 137 sur 255 contre 244 pour
// la roche). clair : gain de la pierre, l'ardoise n'en prend qu'un quart ; loin : gain de plus passé 600 m, où les joints se fondent en
// gris ; ombre : part gardée de l'ombre cuite aux sommets
export const REGLAGE = { sature: 0.2, teinte: [1.08, 1.1, 1.21], creux: 0.7, jour: 0.62, nuit: 1.5, clair: 1.48, loin: 1.17, ombre: 0.6, toit: [0.17, 0.35, 0.68], toitLoin: [0.1, 0.29, 0.66] };
// sature et teinte : pierre blanche, un peu froide car l'étalonnage du jeu la jaunit (23/12/2026 : « mur plus blanc et bleu mi marine »)
// toits d'ardoise en bleu mi-marine (23/12/2026, après un essai en bleu pastel vif) ; toitLoin : plus dense au loin, où le
// voile d'air le délave. ARDOISE : sa bande dans la feuille 0 (v du haut, BORD de blender/cite_plan.py) et sa clarté moyenne
const ARDOISE = { v: [936 / 2048, 1224 / 2048], clarte: 0.368, large: 8 };
// rangs d'ardoises vus de loin : p (monde), u (m, le long du rang), h (m) hauteur d'un rang ; bas du rang clair, haut dans l'ombre du suivant
const RANGS = `float rangsToit(vec3 p, float u, float h) {
  float n = floor(p.y / h);
  float f = p.y / h - n;
  float v = u / (h * 1.15) + 0.5 * mod(n, 2.0);
  float c = hash12(vec2(floor(v), n));
  float bord = 0.14 * (hash12(vec2(floor(v), n + 57.0)) - 0.5); // chaque ardoise dépasse plus ou moins : le rang n'est pas une ligne droite
  float joint = smoothstep(0.36, 0.47, abs(fract(v) - 0.5));
  return mix(1.2, 0.94, smoothstep(0.0, 0.7, f)) * (1.0 - 0.3 * smoothstep(0.66, 0.9, f + bord)) * (1.0 - 0.16 * joint) * (0.7 + 0.64 * c);
}
`;

// Au loin (150 à 600 m), ce que la réduction de l'image efface est redessiné (23/12/2026 : « de loin je veux voir les détails du
// château ») : creux cuits renforcés, vitraux et baies sombres, assises de pierre de trois à six pixels. nettete : images lues plus fines
export const LOIN = { nettete: -1.1, creux: 0.42, cavite: 0.6, baie: 0.42, vitrail: 0.22, assise: 1 };
const ASSISES = `float assisesLoin(vec2 q, float h) {
  float n = floor(q.y / h);
  float v = q.x / (h * 2.1) + 0.5 * mod(n, 2.0);
  float joint = max(smoothstep(0.4, 0.5, abs(fract(q.y / h) - 0.5)), smoothstep(0.45, 0.5, abs(fract(v) - 0.5)) * 0.7);
  return (0.9 + 0.17 * hash12(vec2(floor(v), n + 13.0))) * (1.0 - 0.13 * joint);
}
`;
const MASQUES = 'vec3 masqueC = texture(uCarteMasques, vUv).rgb;';
const OMBRE_JEU = 'float sh = sampleShadow(vWorldPos, N);';

function retoucher(mat, feuille, ombre) {
  const poser = (a, b) => {
    if (!mat.fragmentShader.includes(a)) throw new Error(`cité : morceau de shader introuvable : ${a.slice(0, 50)}`);
    mat.fragmentShader = mat.fragmentShader.replace(a, () => b);
  };
  const r = REGLAGE;
  Object.assign(mat.uniforms, ombre.uniforms);
  const n = (x) => x.toFixed(3);
  poser(MASQUES, `float loinC = smoothstep(150.0, 600.0, vViewDist);
  float netC = ${n(LOIN.nettete)} * loinC;
  vec3 masqueC = texture(uCarteMasques, vUv, netC).rgb;`);
  poser(OMBRE_JEU, 'float sh = sampleShadow(vWorldPos, N) * ombreCite(vWorldPos, normalize(gl_FrontFacing ? vNormalW : -vNormalW));');
  poser(COULEUR, `vec3 pierreC = texture(uCarteCouleur, vUv, netC).rgb; // l'étalonnage du jeu pousse déjà le jaune : ramenée au blanc ; l'ardoise garde son bleu
  float ardoiseC = smoothstep(0.0, 0.03, pierreC.b - pierreC.r);
  albedo *= mix(${r.clair.toFixed(3)} * mix(1.0, ${r.loin.toFixed(3)}, smoothstep(150.0, 600.0, vViewDist)), ${(1 + (r.clair - 1) / 4).toFixed(3)}, ardoiseC);
  albedo *= mix(vec3(dot(pierreC, vec3(0.3, 0.59, 0.11))), pierreC, mix(${r.sature.toFixed(2)}, 1.25, ardoiseC)) * vec3(${r.teinte.map((x) => x.toFixed(3)).join(', ')}) * mix(mix(${r.creux.toFixed(2)}, ${n(LOIN.creux)}, loinC), 1.0, masqueC.r);
  if (loinC > 0.0) {
    // dessous des corniches, fond des arcades : l'ombre cuite aux sommets, plus franche
    albedo *= mix(1.0, mix(${n(LOIN.cavite)}, 1.0, smoothstep(0.45, 0.92, dot(vColor, vec3(0.3333)))), loinC);
    // baies et vitraux : plus sombres que la pierre
    float clartC = dot(pierreC, vec3(0.3, 0.59, 0.11));
    ${feuille ? `albedo *= mix(1.0, mix(${n(LOIN.baie)}, 1.0, smoothstep(0.2, 0.46, clartC)), loinC);` : ''}
    // assises de pierre, à la taille que l'œil sépare à cette distance
    vec3 pA = vWorldPos + uWorldOffset;
    float murC = (1.0 - smoothstep(0.35, 0.6, abs(N.y))) * (1.0 - ardoiseC) * smoothstep(0.3, 0.5, clartC) * ${n(LOIN.assise)};
    float longA = ${feuille ? 'dot(pA.xz, normalize(vec2(-vNormalW.z, vNormalW.x) + 1e-5))' : `vUv.x * ${ARDOISE.large.toFixed(1)}`};
    float nivA = max(0.0, log2(vViewDist * 0.0026 / 0.8));
    float pas = 0.8 * exp2(floor(nivA));
    float assise = mix(assisesLoin(vec2(longA, pA.y), pas), assisesLoin(vec2(longA, pA.y), pas * 2.0), smoothstep(0.6, 1.0, fract(nivA)));
    // coulures et patine par grandes plages, plus sombres vers le bas des murs
    float patine = 1.0 + 0.2 * (vnoise(vec2((pA.x + pA.z) * 0.11, pA.y * 0.035)) - 0.5);
    albedo *= mix(1.0, assise * patine, murC * loinC);
  }
  ${feuille ? '' : `if (vUv.y > ${ARDOISE.v[0].toFixed(5)} && vUv.y < ${ARDOISE.v[1].toFixed(5)}) {
    // de près : chaque ardoise a sa clarté et sa nuance (azur ou lavande), joints creusés
    float tuileC = dot(pierreC, vec3(0.3, 0.59, 0.11)) / ${ARDOISE.clarte.toFixed(3)};
    float loinT = smoothstep(150.0, 600.0, vViewDist);
    float partR = smoothstep(50.0, 170.0, vViewDist); // part des grands rangs
    vec3 toitC = mix(vec3(${r.toit.map((x) => x.toFixed(3)).join(', ')}), vec3(${r.toitLoin.map((x) => x.toFixed(3)).join(', ')}), loinT);
    toitC *= max(0.35, 1.0 + (tuileC - 1.0) * mix(1.7, 0.7, partR)) * mix(mix(0.42, 0.7, partR), 1.0, masqueC.r);
    toitC *= mix(vec3(1.0), vec3(1.22, 1.02, 0.96), smoothstep(-0.02, 0.05, pierreC.r - pierreC.b + 0.05) * 0.6);
    // de loin, l'ardoise vraie est plus petite qu'un pixel : de grands rangs la relaient, quatre à huit pixels de haut à toute distance
    if (partR > 0.0) {
      vec3 pT = vWorldPos + uWorldOffset;
      float nivR = max(0.0, log2(vViewDist * 0.005 / 0.6));
      float rangs = mix(rangsToit(pT, vUv.x * ${ARDOISE.large.toFixed(1)}, 0.6 * exp2(floor(nivR))), rangsToit(pT, vUv.x * ${ARDOISE.large.toFixed(1)}, 1.2 * exp2(floor(nivR))), smoothstep(0.6, 1.0, fract(nivR)));
      toitC *= mix(1.0, rangs, partR);
      toitC *= 1.0 + 0.22 * (vnoise(vec2(pT.x + pT.z, pT.y) * 0.13) - 0.5) * partR; // patine par grandes plages
    }
    albedo = uColor * vColor * toitC;
  }`}
  albedo = mix(albedo, 1.0 - 0.25 * exp(-(albedo - 0.75) / 0.25), step(0.75, albedo)); // les plus clairs s'arrondissent au lieu de brûler`);
  poser(LUEUR, `col += lumiereStyle(texture(uCarteLumiere, vUv).rgb * mix(mix(${r.jour.toFixed(2)}, ${LOIN.vitrail.toFixed(2)}, loinC), ${r.nuit.toFixed(2)}, uNight));`);
  poser('void main() {', `${OMBRE_GLSL}${ASSISES}${feuille ? '' : RANGS}void main() {`);
  return mat;
}

async function matieres(dossier, ombre) {
  const tl = new THREE.TextureLoader();
  const noms = ['couleur0', 'relief0', 'masques0', 'couleur1', 'relief1', 'masques1', 'lueur1'];
  const t = await Promise.all(noms.map((n) => tl.loadAsync(`${dossier}${n}.webp`)));
  const c = {};
  t.forEach((x, i) => {
    x.flipY = false;
    x.colorSpace = THREE.NoColorSpace;
    x.anisotropy = 8;
    if (noms[i].endsWith('0')) x.wrapS = THREE.RepeatWrapping;
    c[noms[i]] = x;
  });
  const noir = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  noir.needsUpdate = true;
  const faire = (i, lumiere) => retoucher(toonMaterial({ cartes: { couleur: c[`couleur${i}`], relief: c[`relief${i}`], masques: c[`masques${i}`], lumiere }, vertexColors: true, pigment: 0.1, outline: 0.25, rim: 0.4, brume: BRUME }), i, ombre);
  return { cite_mur: faire(0, noir), cite_facade: faire(1, c.lueur1), cite_roche: toonMaterial({ vertexColors: true, terrain: true, paths: false, rim: 0.5, brume: BRUME }) };
}

// pièces du glb : nom -> [version proche, version lointaine], chacune en morceaux { geo, mat }
function pieces(gltf, mats) {
  const out = {};
  gltf.scene.updateMatrixWorld(true);
  // un nœud du fichier = une version d'une pièce ; à plusieurs matières, GLTFLoader en fait un groupe
  for (const o of gltf.scene.children) o.userData.piece = o.name.match(/^(.+)_([01])$/);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const s = o.geometry;
    const n = s.attributes.position.count;
    const pos = new Float32Array(n * 3);
    const col = new Uint8Array(n * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(s.attributes.position, i).applyMatrix4(o.matrixWorld).toArray(pos, i * 3);
      for (let k = 0; k < 3; k++) col[i * 3 + k] = Math.round(255 * (1 - REGLAGE.ombre * (1 - Math.min(1, s.attributes.color.getComponent(i, k)) ** (1 / 1.6))));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', s.attributes.normal);
    g.setAttribute('uv', s.attributes.uv);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
    g.setIndex(s.index);
    g.computeBoundingSphere();
    const nom = o.userData.piece ?? o.parent.userData.piece;
    ((out[nom[1]] ??= [[], []])[+nom[2]]).push({ geo: g, mat: mats[o.material.name] });
  });
  return out;
}

export async function chargerCite(dossier) {
  const [gltf, mats] = await Promise.all([new GLTFLoader().loadAsync(`${dossier}temoin.glb`), matieres(dossier, new OmbreCite())]);
  const niveaux = {};
  for (const [n, l] of pieces(gltf, mats).temoin.entries()) {
    niveaux[n] = l.map(({ geo, mat }) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      m.layers.enable(LAYER_SHADOW);
      return m;
    });
  }
  return { niveaux, mats };
}

// distance (m) en deçà de laquelle une pièce prend sa version proche, et au-delà de laquelle elle disparaît
const PRES = { donjon: 300, palais_haut: 260, aile: 200, tour_carree: 200, chatelet: 200, arche: 170, falaise: 190, maison: 90, lierre: 150, sols: 0, escalier: 150, porte_ville: 200, lanterne: 60 };
const VU = { lierre: 700, banniere: 1500, lanterne: 260 };
const OMBRE = 260;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _e = new THREE.Vector3();
const _c = new THREE.Color();
const Y = new THREE.Vector3(0, 1, 0);

// la cité entière : chaque pièce dessinée en nombre, triée par distance et par champ de la caméra
export class Cite {
  constructor() {
    this.objet = new THREE.Group();
    this.objet.name = 'chateau-cite';
    this.lots = [];
    this.champ = new THREE.Frustum();
    this.boule = new THREE.Sphere();
    this.versions = null; // 0 ou 1 : force la version proche ou lointaine (banc)
  }

  async charger(dossier) {
    this.ombre = new OmbreCite();
    const [gltf, places, mats] = await Promise.all([new GLTFLoader().loadAsync(`${dossier}cite.glb`), fetch(`${dossier}cite.json`).then((r) => r.json()), matieres(dossier, this.ombre)]);
    this.mats = mats;
    const P = pieces(gltf, mats);
    for (const [nom, l] of Object.entries(places)) {
      const genre = nom.replace(/_(\d|[abc])$/, '');
      const rayon = Math.max(...P[nom][0].map((p) => p.geo.boundingSphere.radius));
      const centre = P[nom][0].reduce((a, p) => (p.geo.boundingSphere.radius >= a.radius ? p.geo.boundingSphere : a), { radius: 0 }).center;
      const faire = (morceaux, calque) => morceaux.map(({ geo, mat }) => {
        const o = new THREE.InstancedMesh(geo, mat, l.length);
        o.frustumCulled = false; // tri fait dans update
        o.count = 0;
        o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(l.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
        if (calque != null) o.layers.set(calque);
        this.objet.add(o);
        return o;
      });
      this.lots.push({
        nom, pres: PRES[genre] ?? 130, vu: VU[genre] ?? Infinity,
        niv: [faire(P[nom][0]), faire(P[nom][1])], ombre: genre === 'sols' || genre === 'lierre' ? [] : faire(P[nom][1], LAYER_SHADOW),
        exemplaires: l.map(([x, y, z, a, ex, ey, ez, t]) => {
          const m = new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromAxisAngle(Y, a), _e.set(ex, ey, ez));
          const chaud = (Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1 * 0.035;
          return { m, c: centre.clone().applyMatrix4(m), r: rayon * Math.max(ex, ey, ez), t: [t * (1 + chaud), t, t * (1 - chaud)] };
        }),
      });
    }
    for (const l of this.lots) if (!/^(sols|lierre|lanterne|falaise)/.test(l.nom)) for (const { geo } of P[l.nom][1]) this.ombre.ajouter(geo, l.exemplaires.map((x) => x.m));
    return this;
  }

  // renderer : pour retracer l'ombre de la cité quand l'astre a tourné
  update(camera, ombreDe = null, renderer = null) {
    this.objet.updateWorldMatrix(true, false);
    if (renderer) this.ombre.update(renderer, this.objet);
    const inv = _m.copy(this.objet.matrixWorld).invert();
    const oeil = _v.copy(camera.position).applyMatrix4(inv).clone();
    const om = ombreDe ? _e.copy(ombreDe).applyMatrix4(inv).clone() : oeil;
    camera.updateMatrixWorld();
    this.champ.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.objet.matrixWorld));
    this.triangles = 0;
    for (const l of this.lots) {
      const tous = [...l.niv[0], ...l.niv[1], ...l.ombre];
      for (const o of tous) o.count = 0;
      const mettre = (os, x) => {
        for (const o of os) {
          o.setMatrixAt(o.count, x.m);
          o.instanceColor.array.set(x.t, o.count * 3);
          o.count++;
        }
      };
      for (const x of l.exemplaires) {
        const d = Math.max(0, x.c.distanceTo(oeil) - x.r * 0.6);
        if (d > l.vu) continue;
        if (x.c.distanceTo(om) - x.r < OMBRE) mettre(l.ombre, x);
        this.boule.center.copy(x.c);
        this.boule.radius = x.r + d * 0.04; // la courbure du monde abaisse le lointain
        if (this.champ.intersectsSphere(this.boule)) mettre(l.niv[this.versions ?? (d < l.pres ? 0 : 1)], x);
      }
      for (const o of tous) {
        o.visible = o.count > 0;
        o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true;
        if (!l.ombre.includes(o)) this.triangles += (o.geometry.index.count / 3) * o.count;
      }
    }
  }
}
