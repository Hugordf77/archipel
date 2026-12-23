// Navires médiévaux du fleuve (docs/navires-medievaux/PROMPT.md) : sculptés sous Blender (scripts/modeles/navire, « navire.sh jeu »),
// posés et balancés par FlotteFleuve.js. Une coque et trois ports de voiles, chacun en trois niveaux de détail ; tous les navires
// partagent géométries, images et tracés (instances). Repère : proue vers +Z, y = 0 à la flottaison.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { BOUTS, FLOTTE } from './navires.js';

export const PORTS = ['gonflee', 'roulee', 'serree'];
// fin de chaque niveau (m du joueur), et marge pour ne pas aller et venir entre deux
export const NIVEAUX = [60, 250, 2600];
const MARGE = 8;
const OMBRE = 190; // m : au-delà, pas d'ombre portée
const MATS = { misaine: 9.75, artimon: -9.6, grand: 1.5 }; // z des mâts, où tournent les flammes
const SOUFFLE = { gonflee: 0.16, roulee: 0.05, serree: 0 }; // m : respiration de la toile
const BAS = { gonflee: 1, roulee: 0.7 }; // part de l'image où finit la toile qui pend

// niveau à montrer à la distance d, en gardant l'actuel dans la marge
export function niveauA(d, actuel = 0) {
  for (let i = 0; i < NIVEAUX.length; i++) if (d < NIVEAUX[i] + (actuel <= i ? MARGE : 0)) return i;
  return NIVEAUX.length;
}

// morceaux du shader commun (render/shaders/materials.js) adaptés au navire : [attendu, remplacement]
const COULEUR = 'albedo *= texture(uCarteCouleur, vUv).rgb * mix(mix(0.5, 0.72, boisC), 1.0, masqueC.r) * (1.0 + 0.45 * boisC);';
const LUEUR = 'col += lumiereStyle(texture(uCarteLumiere, vUv).rgb * mix(0.8, 1.3, uNight));';
const POSE = 'vec4 wp = m * vec4(transformed, 1.0);';
const DEBUT = 'void main() {';
const teinte = (k) => [COULEUR, `albedo *= texture(uCarteCouleur, vUv).rgb * mix(0.55, 1.0, masqueC.r) * ${k};`];
// bois : l'étalonnage du jeu pousse déjà le jaune ; ramené au brun rosé de l'image de référence
const BOIS = [COULEUR, `vec3 boisN = texture(uCarteCouleur, vUv).rgb;
  albedo *= mix(vec3(dot(boisN, vec3(0.3, 0.59, 0.11))), boisN, 0.74) * vec3(1.24, 1.12, 1.1) * mix(0.55, 1.0, masqueC.r);`];
export const RETOUCHES = {
  // fenêtres : éteintes le jour, chaudes la nuit
  navire: { frag: [BOIS, [LUEUR, 'col += lumiereStyle(texture(uCarteLumiere, vUv).rgb * uNight * 1.1);']] },
  navire_lanterne: { frag: [teinte('1.0'), [LUEUR, 'col += lumiereStyle(texture(uCarteLumiere, vUv).rgb * mix(0.12, 1.9, uNight));']] },
  navire_decor: { frag: [teinte('1.0')] },
  // toile : l'emblème se devine à peine au dos (même place dans la voile nue) et le soleil passe un peu au travers
  navire_toile: {
    vert: [
      [DEBUT, `attribute float aSouffle;\n${DEBUT}`],
      [POSE, `transformed.z += aSouffle * (0.5 + 0.5 * uWindStrength) * (0.65 * sin(uTime * 0.9 + m[3].x * 0.7 + position.z * 0.2) + 0.35 * sin(uTime * 2.1 + position.x * 0.9 + position.y * 0.6));\n  ${POSE}`],
    ],
    frag: [
      [COULEUR, `vec3 toileC = texture(uCarteCouleur, vUv).rgb;
  if (!gl_FrontFacing) toileC = mix(toileC, textureGrad(uCarteCouleur, vec2(mod(vUv.x, 0.5), 0.5 + mod(vUv.y, 0.5)), dFdx(vUv), dFdy(vUv)).rgb, 0.84);
  albedo *= toileC * vec3(1.05, 1.0, 1.03) * mix(0.6, 1.0, masqueC.r);`],
      [LUEUR, `float traversC = max(dot(-N, uSunDir), 0.0) * (1.0 - uNight) * 0.3;
  col += gLineaire > 0.5 ? versLin(albedo) * versLin(uSunColor) * uSunI * traversC : albedo * uSunColor * traversC;`],
    ],
  },
  // flammes des mâts : elles tournent avec le vent et ondulent
  flammes: {
    vert: [
      [DEBUT, `attribute float aPivot;\n${DEBUT}`],
      [POSE, `vec2 hF = vec2(position.x, position.z - aPivot);
  float lF = length(hF);
  vec2 dF = normalize((transpose(mat3(m)) * vec3(uWindDir.x + 1e-4, 0.0, uWindDir.y)).xz);
  vec2 nF = vec2(-dF.y, dF.x);
  float pF = lF * 1.5 - uTime * (3.0 + 2.0 * uWindStrength) + aPivot + m[3].x;
  float aF = 0.09 * lF;
  vec2 cF = dF * lF + nF * sin(pF) * aF;
  transformed = vec3(cF.x, position.y + sin(pF * 0.7 + 1.0) * 0.05 * lF, aPivot + cF.y);
  float coteF = dot(normal.xz, vec2(-hF.y, hF.x)) < 0.0 ? -1.0 : 1.0;
  objectNormal = normalize(vec3(nF.x, 0.0, nF.y) - vec3(dF.x, 0.0, dF.y) * cos(pF) * aF * 1.5) * coteF;
  ${POSE}`],
    ],
    frag: [teinte('1.0')],
  },
};

// aux deux bouts de la route, le navire se fond dans la brume : il se troue peu à peu, point par point
const v2 = ([x, z]) => `vec2(${x.toFixed(1)}, ${z.toFixed(1)})`;
const FONDU = {
  vert: [
    [DEBUT, `varying float vFonduN;\n${DEBUT}`],
    [POSE, `${POSE}
  #ifdef USE_INSTANCING
  vFonduN = min(distance(instanceMatrix[3].xz, ${v2(BOUTS[0])}), distance(instanceMatrix[3].xz, ${v2(BOUTS[1])})) / ${FLOTTE.fondu.toFixed(1)};
  #else
  vFonduN = 1.0;
  #endif`],
  ],
  frag: [
    [DEBUT, `varying float vFonduN;\n${DEBUT}
  if (vFonduN < 1.0 && vFonduN <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;`],
  ],
};

function retoucher(mat, { vert = [], frag = [] }) {
  const poser = (code, l) => l.reduce((c, [a, b]) => {
    if (!c.includes(a)) throw new Error(`navires : morceau de shader introuvable : ${a.slice(0, 50)}`);
    return c.replace(a, () => b);
  }, code);
  mat.vertexShader = poser(mat.vertexShader, [...vert, ...FONDU.vert]);
  mat.fragmentShader = poser(mat.fragmentShader, [...frag, ...FONDU.frag]);
  return mat;
}

// lueur des fenêtres : la case « vitre » de la feuille de matières (blender/atlas.py : 3e carré de 208 pixels, en bas)
function carteLueur() {
  const n = 128;
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d.set(x >= 39 && x < 52 && y >= 115 ? [255, 158, 66, 255] : [0, 0, 0, 255], (y * n + x) * 4);
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

export function matieres(cartes) {
  const noir = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  noir.needsUpdate = true;
  const { bois, decor } = cartes;
  const faire = (nom, c, lumiere, o) => retoucher(toonMaterial({ cartes: { ...c, lumiere }, vertexColors: true, pigment: 0.12, outline: 0.25, rim: 0.4, ...o }), RETOUCHES[nom]);
  return {
    navire: faire('navire', bois, carteLueur()),
    navire_lanterne: faire('navire_lanterne', bois, bois.couleur, { outline: 0 }),
    navire_toile: faire('navire_toile', decor, noir, { side: THREE.DoubleSide, rim: 0.2 }),
    navire_decor: faire('navire_decor', decor, noir, { rim: 0.6 }),
    flammes: faire('flammes', decor, noir, { side: THREE.DoubleSide, rim: 0.2, outline: 0.15 }),
  };
}

// géométrie du fichier (compacte : nombres sur 16 et 8 bits) mise en mètres, avec ce que le shader attend
export function geometrie(o, port) {
  const s = o.geometry;
  const g = new THREE.BufferGeometry();
  const n = s.attributes.position.count;
  const v = new THREE.Vector3();
  const pos = new Float32Array(n * 3);
  const col = new Uint8Array(n * 3);
  const c = s.attributes.color;
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(s.attributes.position, i).applyMatrix4(o.matrixWorld).toArray(pos, i * 3);
    // teinte cuite en valeurs linéaires ; le shader du jeu multiplie des valeurs d'affichage
    for (let k = 0; k < 3; k++) col[i * 3 + k] = Math.round(255 * Math.min(1, c.getComponent(i, k)) ** (1 / 2.2));
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', s.attributes.normal);
  g.setAttribute('uv', s.attributes.uv);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
  g.setIndex(s.index);
  const { uv } = s.attributes;
  if (o.material.name === 'navire_toile') {
    const a = new Float32Array(n);
    // la toile tient à sa vergue, à ses bords et à ses écoutes ; elle bouge au milieu
    if (SOUFFLE[port]) for (let i = 0; i < n; i++) a[i] = SOUFFLE[port] * Math.sin(Math.PI * ((uv.getX(i) % 0.5) * 2)) * Math.sin(Math.PI * Math.min(1, ((uv.getY(i) % 0.5) * 2) / BAS[port]));
    g.setAttribute('aSouffle', new THREE.BufferAttribute(a, 1));
  }
  if (!port && o.material.name === 'navire_decor' && /flammes/.test(o.name)) {
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = pos[i * 3 + 1] > 16.4 ? MATS.grand : pos[i * 3 + 2] > 0 ? MATS.misaine : MATS.artimon;
    g.setAttribute('aPivot', new THREE.BufferAttribute(a, 1));
  }
  g.computeBoundingSphere();
  if (/flammes/.test(o.name)) g.boundingSphere.radius += 8; // elles tournent
  return g;
}

export class NaviresMedievaux {
  constructor({ root, max = 24 }) {
    this.max = max;
    this.groupe = new THREE.Group();
    this.groupe.name = 'navires-medievaux';
    root.add(this.groupe);
    this.lots = []; // { niv, port (null : commun), ombre, m }
    this.pret = false;
    this.demande = null;
    this._m = new THREE.Matrix4();
    this._c = new THREE.Color();
  }

  charger(base = import.meta.env.BASE_URL) {
    this.demande ??= (async () => {
      const dossier = `${base}modeles/navire/`;
      const tl = new THREE.TextureLoader();
      const noms = [['bois', ''], ['decor', 'decor-']].flatMap(([p, f]) => ['couleur', 'relief', 'masques'].map((n) => [p, n, f]));
      const [gltf, ...t] = await Promise.all([new GLTFLoader().loadAsync(`${dossier}navire.glb`), ...noms.map(([, n, f]) => tl.loadAsync(`${dossier}${f}${n}.webp`))]);
      const cartes = { bois: {}, decor: {} };
      t.forEach((x, i) => {
        x.flipY = false;
        x.colorSpace = THREE.NoColorSpace; // le toonMaterial travaille sur les valeurs sRVB telles quelles
        x.anisotropy = 8;
        if (noms[i][0] === 'bois') x.wrapS = THREE.RepeatWrapping; // les planches se suivent en longueur
        cartes[noms[i][0]][noms[i][1]] = x;
      });
      this.installer(gltf.scene, matieres(cartes));
    })().catch((e) => console.warn('[navires]', e));
    return this.demande;
  }

  installer(scene, mats) {
    scene.updateMatrixWorld(true);
    for (const racine of scene.children) {
      const [partie, a, b] = racine.name.split('_');
      const port = b === undefined ? null : a;
      const niv = +(b ?? a);
      racine.traverse((o) => {
        if (!o.isMesh) return;
        const nom = partie === 'flammes' ? 'flammes' : o.material.name;
        if (partie === 'flammes') o.name = `flammes_${niv}`;
        const g = geometrie(o, port);
        this.lot({ niv, port, nom: `${racine.name}-${nom}`, g, mat: mats[nom], teinte: nom === 'navire' });
        // l'ombre portée vient du niveau moyen, même de tout près ; la toile y compte des deux côtés
        if (niv === 1 && partie !== 'flammes') {
          let h = g;
          if (nom === 'navire_toile') {
            h = g.clone();
            const x = Array.from(g.index.array);
            h.setIndex([...x, ...x.slice().reverse()]);
          }
          this.lot({ niv: -1, port, nom: `${racine.name}-ombre`, g: h, mat: mats[nom], ombre: true });
        }
      });
    }
    this.pret = true;
  }

  lot({ niv, port, nom, g, mat, teinte: t = false, ombre = false }) {
    const m = new THREE.InstancedMesh(g, mat, this.max);
    m.name = nom;
    m.count = 0;
    m.visible = false;
    if (t) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3).fill(1), 3);
    if (ombre) m.layers.set(LAYER_SHADOW);
    this.groupe.add(m);
    this.lots.push({ niv, port, m });
  }

  // navires : [{ objet (position, rotation), d (m du joueur), port, teinte, niv, fondu }] ; niv est tenu à jour ici
  update(navires) {
    if (!this.pret) return;
    for (const l of this.lots) l.m.count = 0;
    for (const b of navires) {
      b.niv = niveauA(b.d, b.niv);
      if (b.niv >= NIVEAUX.length) continue;
      b.objet.updateMatrix();
      for (const { niv, port, m } of this.lots) {
        if ((port && port !== b.port) || (niv < 0 ? b.d > OMBRE || b.fondu < 0.6 : niv !== b.niv) || m.count >= this.max) continue;
        m.setMatrixAt(m.count, b.objet.matrix);
        if (m.instanceColor) m.instanceColor.setXYZ(m.count, ...b.teinte);
        m.count++;
      }
    }
    for (const { m } of this.lots) {
      m.visible = m.count > 0;
      if (!m.visible) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }
}
